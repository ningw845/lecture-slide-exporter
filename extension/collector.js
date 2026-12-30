(() => {
  const existing = document.querySelector('#lecture-slide-exporter');
  if (existing && globalThis.lecturePanel === existing) {
    existing.dispatchEvent(new Event('lecture-toggle'));
    return;
  }

  const { timestamps, formatTime, visuallySame } = globalThis.LectureSampling;
  const host = document.createElement('div');
  existing?.remove();
  globalThis.lecturePanel = host;
  host.id = 'lecture-slide-exporter';
  const shade = host.attachShadow({ mode: 'closed' });
  const style = new CSSStyleSheet();
  style.replaceSync(`
    :host { all: initial; }
    .layer { position: fixed; z-index: 2147483647; max-width: none; max-height: none; inset: 0; margin: 0; border: 0; padding: 0; width: auto; height: auto; background: transparent; overflow: visible; pointer-events: none; }
    .layer::backdrop { background: transparent; pointer-events: none; }
    section, .selector { pointer-events: auto; }
    * { box-sizing: border-box; }
    [hidden] { display: none !important; }
    section { position: fixed; z-index: 2147483647; right: 16px; top: 16px; width: min(340px, calc(100vw - 32px)); max-height: calc(100vh - 32px); overflow: auto; padding: 16px; border: 1px solid #ccd7de; border-radius: 12px; background: #fff; color: #172838; box-shadow: 0 8px 32px #12223333; font: 14px/1.5 system-ui, sans-serif; }
    h2 { font-size: 17px; margin: 0 auto 0 0; }
    header, .row { display: flex; gap: 8px; align-items: center; }
    label { display: block; margin-top: 11px; }
    .row label { min-width: 0; flex: 1; }
    select, input[type=number] { width: 100%; margin-top: 3px; padding: 5px 7px; border: 1px solid #95a8b3; border-radius: 5px; background: white; color: inherit; font: inherit; }
    button { border: 1px solid #95a8b3; border-radius: 6px; padding: 5px 9px; background: #f8fafb; color: inherit; font: inherit; cursor: pointer; }
    button:disabled { opacity: .48; cursor: default; }
    button.primary { background: #07596c; color: white; border-color: #07596c; }
    .actions { margin-top: 10px; flex-wrap: wrap; }
    p { margin: 8px 0 0; color: #3a5262; }
    progress { display: block; width: 100%; margin-top: 10px; accent-color: #07596c; }
    .selector, .outline { position: fixed; z-index: 2147483646; }
    .selector { inset: 0; background: #10182040; cursor: crosshair; touch-action: none; }
    .hint button { pointer-events: auto; margin-right: 12px; }
    .hint { width: max-content; max-width: 95%; position: absolute; left: 50%; top: 12px; transform: translateX(-50%); color: #fff; background: #153240; border-radius: 5px; padding: 7px 14px; font: 14px system-ui, sans-serif; pointer-events: none; }
    .outline { border: 2px solid #00bad5; box-shadow: 0 0 0 1px #00313a; pointer-events: none; }
    section.reviewing { inset: 16px; margin: auto; width: min(1180px, 100vw - 32px); height: min(900px, 100vh - 32px); padding: 0; }
    .reviewing > :not(#review) { display: none; }
    #review { display: flex; flex-direction: column; height: 100%; }
    #review header, #review footer { padding: 12px 16px; flex-wrap: wrap; }
    #review footer { border-top: 1px solid #d6e1e6; }
    #reviewCount { margin-right: auto; font-variant-numeric: tabular-nums; }
    #grid { flex: 1; min-height: 100px; overflow: auto; overscroll-behavior: contain; padding: 14px;
      background: #edf2f5; display: grid; gap: 14px; align-content: start;
      grid-template-columns: repeat(auto-fill, minmax(min(250px, 100%), 1fr)); }
    #grid.large { grid-template-columns: 1fr; }
    #grid label { margin: 0; padding: 7px; cursor: pointer; border: 2px solid transparent;
      box-shadow: 0 1px 4px #13283820; border-radius: 8px; background: white; }
    #grid label:hover { border-color: #86b7c0; }
    #grid label:has(:checked) { background: #fff1ed; border-color: #ba4029; }
    #grid img { display: block; width: 100%; height: auto; object-fit: contain; background: #edf2f5; }
    #grid span { padding: 7px 2px 0; }
    #grid time { margin-left: auto; color: #476071; font-variant-numeric: tabular-nums; }
    #grid input { width: 17px; height: 17px; accent-color: #ba4029; }
    #remove { background: #a83421; color: white; border-color: #a83421; }
  `);
  shade.adoptedStyleSheets = [style];
  shade.innerHTML = `
    <dialog class="layer" aria-label="录播课件转 PDF">
    <section aria-label="录播课件转 PDF">
      <header><h2>录播课件转 PDF</h2><button id="close" type="button" aria-label="收起">收起</button></header>
      <fieldset style="border:0;margin:0;padding:0;min-width:0">
        <label>视频源<select id="video"></select></label>
        <div class="row actions"><button id="refresh" type="button">重新检测</button><span id="detected" role="status"></span></div>
        <div class="row actions"><button id="fullscreen" class="primary" type="button">电脑端全屏</button><button id="reuse" type="button" hidden>使用上次区域</button></div>
        <div class="row actions"><button id="auto" class="primary" type="button">自动框选</button><button id="select" type="button">手动框选</button></div>
        <div class="row">
          <label>起点（分）<input id="start" type="number" min="0" step="any" value="0"></label>
          <label>终点（分）<input id="end" type="number" min="0" step="any" placeholder="片尾"></label>
          <label>间隔（秒）<input id="interval" type="number" min="2" max="120" step="1" value="12"></label>
        </div>
        <label><input id="dense" type="checkbox" checked> 最后 45 秒加密取帧</label>
        <label><input id="dedupe" type="checkbox" checked> 跳过相似画面</label>
      </fieldset>
      <div class="row actions"><button id="run" class="primary" type="button">开始提取</button><button id="stop" type="button" hidden>停止</button><button id="preview" type="button" disabled>预览删页</button><button id="export" type="button" disabled>导出 PDF</button></div>
      <progress hidden></progress>
      <p id="status" role="status">先让课件画面显示在页面上。</p>
      <div id="review" hidden>
        <header><h2>课件预览</h2><button id="zoom">放大查看</button><button id="back">返回面板</button></header>
        <div id="grid"></div>
        <footer class="row">
          <span id="reviewCount" role="status"></span>
          <button id="clear">取消选择</button><button id="remove">删除所选</button>
          <button id="undo">撤销删除</button><button class="primary" id="savePdf">导出 PDF</button>
        </footer>
      </div>
    </section>
    <div class="selector" hidden><div class="hint"><button id="autoHere" type="button">自动框选</button>或直接拖框 · Esc 取消</div></div>
    <div class="outline" hidden></div></dialog>`;
  document.documentElement.append(host);

  const find = id => shade.getElementById(id);
  const panel = shade.querySelector('section');
  const layer = shade.querySelector('.layer');
  const fields = shade.querySelector('fieldset');
  const selector = shade.querySelector('.selector');
  const outline = shade.querySelector('.outline');
  const progress = shade.querySelector('progress');
  const status = find('status');
  const options = find('video');
  const storageKey = `lecture-settings:${location.origin}`;
  const captureCanvas = document.createElement('canvas');
  const captureContext = captureCanvas.getContext('2d');
  const compareCanvas = document.createElement('canvas');
  compareCanvas.width = 144;
  compareCanvas.height = 108;
  const compareContext = compareCanvas.getContext('2d', { willReadFrequently: true });
  let videos = [];
  let region;
  let savedRegion;
  let pages = [];
  let running = false;
  let stopped = false;
  let fileName = '';
  let dragStart;
  let positionTimer;
  let detecting = false;
  let retryTimer;
  let preferred;
  let focusedSource;
  let entering = false;
  let locating = false;
  let lastCapture = -Infinity;

  async function request(operation, parameters = {}) {
    const reply = await chrome.runtime.sendMessage({ channel: 'lecture-exporter', operation, ...parameters });
    if (!reply || reply.error) throw new Error(reply?.error ?? '扩展暂时无法连接，请重新加载页面。');
    return reply.result;
  }

  const viewport = () => ({ width: innerWidth, height: innerHeight, scrollX, scrollY, scale: devicePixelRatio, fullscreen: !!document.fullscreenElement });
  const sameView = (a, b) => Object.keys(b).every(key => a[key] === b[key]);
  const sameSize = (a, b) => a.width === b.width && a.height === b.height && a.scale === b.scale && !!a.fullscreen === b.fullscreen;

  // Edge makes elements outside a fullscreen iframe inert. A modal dialog
  // remains interactive. Close it when folded or capturing to release the player.
  function syncLayer() {
    const modal = !!document.fullscreenElement;
    find('fullscreen').hidden = modal || !document.fullscreenEnabled;
    const visible = !panel.hidden || !selector.hidden;
    if (layer.open && (!visible || layer.matches(':modal') !== modal)) layer.close();
    if (!visible || layer.open) return;
    if (modal) layer.showModal();
    else layer.show();
  }
  layer.addEventListener('cancel', event => {
    event.preventDefault();
    if (!selector.hidden) finishSelection();
    else if (running) stop();
    else find('close').click();
  });
  document.addEventListener('fullscreenchange', () => {
    if (!document.fullscreenElement && focusedSource) {
      const old = focusedSource;
      focusedSource = undefined;
      options.disabled = false;
      find('refresh').disabled = false;
      request('unfocus', old).catch(() => {});
      if (!running) panel.hidden = false;
    }
    if (focusedSource) {
      if (!entering) syncLayer();
      return;
    }
    const selecting = !selector.hidden;
    if (selecting) finishSelection();
    if (region || selecting) {
      region = undefined;
      outline.hidden = true;
      status.textContent = '全屏状态已变化，请重新框选课件。';
    }
    if (document.fullscreenElement && !running && selector.hidden) {
      panel.hidden = false;
      status.textContent = '已进入全屏，请框选课件。';
      refreshVideos();
    }
    syncLayer();
  }, true);
  syncLayer();

  function checkView(box, sourcePage) {
    if (location.href !== sourcePage || region !== box || !sameView(box.view, viewport())) {
      throw new Error('页面或全屏状态已变化，请重新框选。');
    }
  }

  function showOutline(box) {
    Object.assign(outline.style, { left: `${box.x}px`, top: `${box.y}px`, width: `${box.w}px`, height: `${box.h}px` });
    outline.hidden = false;
  }

  function selectRegion(box) {
    region = { ...box, view: viewport() };
    savedRegion = region;
    showOutline(region);
    clearTimeout(positionTimer);
    positionTimer = setTimeout(() => { outline.hidden = true; }, 2000);
    find('reuse').hidden = false;
    status.textContent = `已框选 ${Math.round(box.w)} × ${Math.round(box.h)}。确认课件可见后可开始提取。`;
    saveSettings();
  }

  function saveSettings() {
    chrome.storage.local.set({ [storageKey]: {
      region: savedRegion,
      interval: find('interval').value,
      dense: find('dense').checked,
      dedupe: find('dedupe').checked,
    } }).catch(() => {});
  }

  function finishSelection() {
    dragStart = undefined;
    selector.hidden = true;
    outline.hidden = true;
    panel.hidden = false;
  }

  function dragBox(event) {
    const x = Math.max(0, Math.min(innerWidth, event.clientX));
    const y = Math.max(0, Math.min(innerHeight, event.clientY));
    return { x: Math.min(x, dragStart.x), y: Math.min(y, dragStart.y), w: Math.abs(x - dragStart.x), h: Math.abs(y - dragStart.y) };
  }

  async function refreshVideos(retries = 15) {
    if (running || detecting || focusedSource) return;
    clearTimeout(retryTimer);
    detecting = true;
    const note = find('detected');
    find('fullscreen').disabled = true;
    find('refresh').disabled = true;
    find('run').disabled = true;
    note.textContent = '检测中…';
    preferred = videos[Number(options.value)] || preferred;
    try {
      // A running Edge worker can still use the previous array response after an update.
      const result = await request('probe');
      const { sources, count, inaccessible } = Array.isArray(result) ? { sources: result } : result;
      videos = sources.sort((a,b) => (b.role === 'screen') - (a.role === 'screen') || b.area - a.area);
      options.replaceChildren(...videos.map((video, i) => new Option(
        `${video.role === 'screen' ? '电脑端' : video.role === 'camera' ? '教室镜头' : `视频 ${i + 1}`} · ${video.width}×${video.height} · ${formatTime(video.duration)}`, i,
      )));
      if (videos.length) {
        const index = videos.findIndex(v => v.frameId === preferred?.frameId && v.index === preferred.index && v.role === preferred.role);
        options.selectedIndex = Math.max(0, index);
        note.textContent = `已找到 ${videos.length} 个视频源`;
        return;
      }
      options.append(new Option('暂未找到可定位的视频'));
      note.textContent = count ? '已找到视频，等待时长加载。' : inaccessible
        ? '无法访问播放器，请检查扩展的网站访问权限。'
        : '未发现视频，请先播放录播。';
      if (retries > 0) {
        note.textContent += ' 正在重试…';
        retryTimer = setTimeout(() => {
          if (!panel.hidden || !selector.hidden) refreshVideos(retries - 1);
        }, 1500);
      }
    } catch (error) {
      videos = [];
      options.replaceChildren(new Option('检测失败'));
      note.textContent = error.message;
    } finally {
      detecting = false;
      find('fullscreen').disabled = false;
      find('refresh').disabled = false;
      find('run').disabled = !videos.length;
    }
  }
  find('refresh').onclick = () => refreshVideos();
  async function autoSelect() {
    if (locating || running || entering) return;
    const source = videos[Number(options.value)];
    const player = source?.frameId === 0 ? globalThis.lectureExporterVideos?.[source.index] :
      [...document.querySelectorAll('iframe')].find(f => source?.slot >= 0 && f.contentWindow === window.frames[source.slot]);
    const rect = document.fullscreenElement ? new DOMRect(0, 0, innerWidth, innerHeight) : player?.getBoundingClientRect();
    finishSelection();
    region = undefined;
    if (!rect || rect.width < 100 || rect.height < 70 || rect.left < -1 || rect.top < -1 ||
        rect.right > innerWidth + 1 || rect.bottom > innerHeight + 1) {
      status.textContent = '请先点「电脑端全屏」显示完整课件，或使用手动框选。';
      return;
    }
    locating = true;
    panel.hidden = true;
    syncLayer();
    const view = viewport();
    let image;
    try {
      // Wait for the selector tint, outline and panel to leave the screenshot.
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      image = await screenshot();
      if (!sameView(view, viewport())) throw new Error('画面尺寸已变化，请重新框选。');
      const sx = image.width / view.width, sy = image.height / view.height;
      const x = Math.max(0, Math.round(rect.left * sx)), y = Math.max(0, Math.round(rect.top * sy));
      const w = Math.min(image.width - x, Math.round(rect.right * sx) - x);
      const h = Math.min(image.height - y, Math.round(rect.bottom * sy) - y);
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(image, -x, -y);
      const box = globalThis.LectureSampling.slideBounds(ctx.getImageData(0, 0, w, h));
      if (!box || box.w / sx < 100 || box.h / sy < 70) {
        throw new Error('未识别到完整的白底课件。请暂停在亮色课件页重试，或点「手动框选」。');
      }
      selectRegion({ x: (x + box.x) / sx, y: (y + box.y) / sy, w: box.w / sx, h: box.h / sy });
      status.textContent = `已自动框选 ${box.w} × ${box.h} 像素。请核对蓝框，必要时手动框选。`;
      clearTimeout(positionTimer);
      positionTimer = setTimeout(() => { outline.hidden = true; }, 5000);
    } catch (error) {
      status.textContent = error.message;
    } finally {
      image?.close();
      locating = false;
      panel.hidden = false;
      syncLayer();
    }
  }
  find('auto').onclick = find('autoHere').onclick = autoSelect;

  async function screenshot() {
    const wait = 650 - (performance.now() - lastCapture);
    if (wait > 0) await new Promise(resolve => setTimeout(resolve, wait));
    lastCapture = performance.now();
    const url = await request('capture');
    const encoded = url.slice(url.indexOf(',') + 1);
    const bytes = Uint8Array.fromBase64 ? Uint8Array.fromBase64(encoded)
      : Uint8Array.from(atob(encoded), byte => byte.charCodeAt(0));
    return createImageBitmap(new Blob([bytes], { type: 'image/png' }));
  }

  async function cropScreenshot(box) {
    const image = await screenshot();
    const scaleX = image.width / box.view.width;
    const scaleY = image.height / box.view.height;
    const width = Math.max(1, Math.round(box.w * scaleX));
    const height = Math.max(1, Math.round(box.h * scaleY));
    try {
      if (captureCanvas.width !== width) captureCanvas.width = width;
      if (captureCanvas.height !== height) captureCanvas.height = height;
      captureContext.drawImage(image, Math.round(box.x * scaleX), Math.round(box.y * scaleY), width, height, 0, 0, width, height);
    } finally {
      image.close();
    }
    compareContext.drawImage(captureCanvas, 0, 0, compareCanvas.width, compareCanvas.height);
    return compareContext.getImageData(0, 0, compareCanvas.width, compareCanvas.height).data;
  }

  async function capturePages(video, points, box, dedupe, sourcePage) {
    let lastRetained;

    let skipped = 0;
    let lastError = '';
    let consecutiveErrors = 0;
    for (const [i, time] of points.entries()) {
      if (stopped) break;
      checkView(box, sourcePage);
      status.textContent = `${formatTime(time)} · ${i + 1}/${points.length} 个取帧点 · 已保留 ${pages.length} 页`;
      let actual;
      try {
        actual = await request('seek', { ...video, time });
        consecutiveErrors = 0;
      } catch (error) {
        skipped++;
        lastError = error.message;
        if (++consecutiveErrors >= 3) throw new Error(`连续跳转失败。${lastError}`);
        continue;
      }
      await new Promise(resolve => setTimeout(resolve, Math.max(160, 650 - (performance.now() - lastCapture))));
      if (stopped) break;
      checkView(box, sourcePage);

      const fingerprint = await cropScreenshot(box);
      checkView(box, sourcePage);
      if (!dedupe || !lastRetained || !visuallySame(lastRetained, fingerprint)) {
        const jpeg = await new Promise(resolve => captureCanvas.toBlob(resolve, 'image/jpeg', 0.94));
        if (!jpeg) throw new Error('课件画面编码失败。');
        pages.push({ jpeg, width: captureCanvas.width, height: captureCanvas.height, time: formatTime(actual + 0.06) });
        lastRetained = fingerprint;
      }
      progress.value = i + 1;
    }
    return { skipped, lastError };
  }

  async function run() {
    if (running || detecting) return;
    const video = videos[Number(options.value)];
    const interval = Number(find('interval').value);
    const start = Number(find('start').value) * 60;
    const end = find('end').value === '' ? video?.duration : Math.min(Number(find('end').value) * 60, video?.duration);
    if (!video || !region || !sameView(region.view, viewport())) {
      status.textContent = '请在录播页面内框选当前可见的课件区域。';
      return;
    }
    if (!Number.isInteger(interval) || interval < 2 || interval > 120 || !Number.isFinite(start) || start < 0 || !Number.isFinite(end) || end <= start) {
      status.textContent = '检查起止时间，取帧间隔须为 2 至 120 秒的整数。';
      return;
    }

    saveSettings();
    const points = timestamps(start, end, interval, find('dense').checked);
    const box = region;
    const dedupe = find('dedupe').checked;
    const sourcePage = location.href;
    fileName = 'lecture-slides.pdf';
    running = true;
    stopped = false;
    pages = [];
    removed.clear();
    undoStack.length = 0;
    find('preview').disabled = true;
    outline.hidden = true;
    fields.disabled = true;
    find('run').disabled = true;
    find('close').disabled = true;
    find('export').disabled = true;
    find('stop').hidden = false;
    find('stop').disabled = false;
    progress.hidden = false;
    progress.max = points.length;
    progress.value = 0;
    // The panel must never cover the selected pixels in the output.
    const bounds = panel.getBoundingClientRect();
    const overlap = box.x < bounds.right && box.x + box.w > bounds.left;
    if (overlap || box.view.fullscreen) panel.hidden = true;
    syncLayer();
    let original;
    try {
      original = await request('begin', video);
      const { skipped, lastError } = await capturePages(video, points, box, dedupe, sourcePage);
      status.textContent = `${stopped ? '已停止' : '提取完成'}，保留 ${pages.length} 页。${skipped ? `有 ${skipped} 个时间点跳转失败。${lastError}` : ''}`;
    } catch (error) {
      status.textContent = `${error.message} 已保留 ${pages.length} 页。`;
    } finally {
      captureCanvas.width = captureCanvas.height = 0;
      if (original) await request('restore', { ...video, time: original.time, wasPlaying: original.playing }).catch(() => {});
      running = false;
      panel.hidden = false;
      syncLayer();
      fields.disabled = false;
      find('run').disabled = false;
      find('close').disabled = false;
      find('stop').hidden = true;
      find('preview').disabled = find('export').disabled = !pages.length;
    }
  }

  function stop() {
    stopped = true;
    find('stop').disabled = true;
    status.textContent = '正在停止并恢复播放位置…';
  }

  find('close').onclick = () => { panel.hidden = true; outline.hidden = true; syncLayer(); };
  find('fullscreen').onclick = async () => {
    if (detecting || running || entering || focusedSource) return;
    const selected = videos[Number(options.value)];
    const source = selected?.role === 'screen' ? selected : videos.find(v => v.role === 'screen');
    if (!source) {
      status.textContent = '没有检测到电脑端。请在播放器「视频源」里切到电脑端，播放几秒后重新检测。';
      return;
    }
    const target = source.frameId === 0 ? document.documentElement :
      [...document.querySelectorAll('iframe')].find(frame => source.slot >= 0 && frame.contentWindow === window.frames[source.slot]);
    if (!target) {
      status.textContent = '无法定位电脑端所在的播放器，请重新检测。';
      return;
    }
    options.selectedIndex = videos.indexOf(source);
    focusedSource = source;
    entering = true;
    region = undefined;
    panel.hidden = outline.hidden = true;
    options.disabled = find('refresh').disabled = true;
    syncLayer();
    try {
      await target.requestFullscreen();
      if (document.fullscreenElement !== target || !await request('focus', source)) throw new Error();
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      if (focusedSource !== source || document.fullscreenElement !== target) throw new Error();
      status.textContent = '电脑端全屏中，拖框选择课件。';
      selector.hidden = false;
    } catch {
      if (document.fullscreenElement === target) await document.exitFullscreen().catch(() => {});
      if (focusedSource) await request('unfocus', source).catch(() => {});
      focusedSource = undefined;
      options.disabled = find('refresh').disabled = false;
      panel.hidden = false;
      status.textContent = '无法单独显示电脑端，请先在播放器选择电脑端，再重新检测。';
    } finally {
      entering = false;
      syncLayer();
    }
  };  panel.addEventListener('keydown', event => event.stopPropagation());
  find('select').onclick = () => { panel.hidden = true; outline.hidden = true; selector.hidden = false; };
  find('reuse').onclick = () => {
    if (!savedRegion || !sameSize(savedRegion.view, viewport())) {
      status.textContent = '窗口尺寸或缩放已变化，请重新框选课件。';
      return;
    }
    selectRegion(savedRegion);
  };
  find('run').onclick = run;
  find('stop').onclick = stop;
  // Keep original JPEGs and timestamps in capture order until the next run.
  const grid = find('grid');
  const removed = new Set();
  const undoStack = [];
  const selected = new Set();
  const retained = () => pages.filter(page => !removed.has(page));

  function updateReview() {
    const count = pages.length - removed.size;
    find('reviewCount').textContent = selected.size === count ? '请至少保留一页' :
      `保留 ${count} 页 · ${selected.size ? '已选 ' + selected.size + ' 页待删除' : '点击图片选择要删除的页'}`;
    find('remove').disabled = !selected.size || selected.size >= count;
    find('clear').disabled = !selected.size;
    find('undo').disabled = !undoStack.length || !!selected.size;
    find('savePdf').disabled = !!selected.size || !count;
  }
  function renderReview() {
    selected.clear();
    let number = 0;
    for (const [index, card] of Array.from(grid.children).entries()) {
      card.hidden = removed.has(pages[index]);
      card.querySelector('input').checked = false;
      if (!card.hidden) card.querySelector('b').textContent = `第 ${++number} 页`;
    }
    updateReview();
  }
  find('preview').onclick = () => {
    if (running || !pages.length) return;
    for (const page of pages) {
      const card = document.createElement('label');
      card.innerHTML = '<img loading="lazy" decoding="async" alt=""><span class="row"><input type="checkbox"><b></b><time></time></span>';
      const image = card.querySelector('img');
      image.width = page.width;
      image.height = page.height;
      image.src = URL.createObjectURL(page.jpeg);
      card.querySelector('time').textContent = page.time;
      card.querySelector('input').onchange = event => {
        if (event.target.checked) selected.add(page);
        else selected.delete(page);
        updateReview();
      };
      grid.append(card);
    }
    panel.classList.add('reviewing');
    find('review').hidden = false;
    renderReview();
    find('back').focus();
  };
  find('zoom').onclick = () => {
    const first = [...grid.children].find(card => !card.hidden && card.getBoundingClientRect().bottom > grid.getBoundingClientRect().top);
    find('zoom').textContent = grid.classList.toggle('large') ? '缩略图' : '放大查看';
    first?.scrollIntoView({ block: 'start' });
  };
  find('clear').onclick = renderReview;
  find('remove').onclick = () => {
    undoStack.push([...selected]);
    for (const page of selected) removed.add(page);
    renderReview();
  };
  find('undo').onclick = () => {
    for (const page of undoStack.pop()) removed.delete(page);
    renderReview();
  };
  function closeReview() {
    for (const image of grid.querySelectorAll('img')) URL.revokeObjectURL(image.src);
    grid.replaceChildren();
    selected.clear();
    find('review').hidden = true;
    panel.classList.remove('reviewing');
    status.textContent = `已提取 ${pages.length} 页，删除 ${removed.size} 页，将导出 ${pages.length - removed.size} 页。`;
    find('preview').focus();
  }
  find('back').onclick = closeReview;
  find('savePdf').onclick = find('export').onclick = () => {
    try {
      const href = URL.createObjectURL(globalThis.LecturePdf.buildPdf(retained()));
      const link = document.createElement('a');
      link.href = href;
      link.download = fileName;
      link.click();
      setTimeout(() => URL.revokeObjectURL(href), 60000);
    } catch (error) {
      (find('review').hidden ? status : find('reviewCount')).textContent = `PDF 生成失败。${error.message}`;
    }
  };
  selector.onpointerdown = event => {
    if (event.button !== 0 || event.target !== selector) return;
    dragStart = { x: event.clientX, y: event.clientY };
    selector.setPointerCapture(event.pointerId);
  };
  selector.onpointermove = event => { if (dragStart) showOutline(dragBox(event)); };
  selector.onpointerup = event => {
    if (!dragStart) return;
    const box = dragBox(event);
    finishSelection();
    if (box.w >= 100 && box.h >= 70) selectRegion(box);
    else status.textContent = '框选区域太小，请重新框选。';
  };
  selector.onpointercancel = finishSelection;
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    if (!find('review').hidden) { event.preventDefault(); closeReview(); return; }
    if (!selector.hidden) finishSelection();
    else if (running) stop();
  }, true);
  host.addEventListener('lecture-toggle', () => {
    if (!find('review').hidden) { closeReview(); return; }
    if (running) { stop(); return; }
    if (!selector.hidden) { finishSelection(); return; }
    panel.hidden = !panel.hidden;
    syncLayer();
    if (!panel.hidden) {
      refreshVideos();
    }
  });

  find('run').disabled = true;
  chrome.storage.local.get(storageKey).then(data => {
    const settings = data[storageKey];
    if (!settings) return;
    find('interval').value = settings.interval;
    find('dense').checked = settings.dense;
    find('dedupe').checked = settings.dedupe;
    savedRegion = settings.region;
    find('reuse').hidden = !savedRegion;
  }).catch(() => {});
  refreshVideos();
})();
