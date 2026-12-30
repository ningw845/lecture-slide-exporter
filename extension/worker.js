chrome.action.onClicked.addListener(async (tab) => {
  if (!tab.id) return;
  try {
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ['pdf.js', 'sampling.js', 'collector.js'],
    });
    await chrome.action.setBadgeText({ tabId: tab.id, text: '' });
  } catch {
    await chrome.action.setBadgeText({ tabId: tab.id, text: '!' });
    await chrome.action.setTitle({ tabId: tab.id, title: '请在普通网页的录播标签页中使用' });
  }
});

// Runs in the player frame. Its return value contains no media URL or credentials.
async function videoOperation(operation, index, time, wasPlaying) {
  const role = video => {
    const name = [video.id, video.getAttribute('aria-label'), video.title].join(' ');
    if (/instructor|camera|教室|教师镜头/i.test(name)) return 'camera';
    return /encoder|screen|slides|desktop|电脑端|课件/i.test(name) ? 'screen' : '';
  };
  if (operation === 'unfocus') {
    globalThis.lectureFocus?.restore();
    return true;
  }
  if (operation === 'probe') {
    const videos = [];
    function scan(root) {
      videos.push(...root.querySelectorAll('video'));
      for (const node of root.querySelectorAll('*')) if (node.shadowRoot) scan(node.shadowRoot);
    }
    scan(document);
    globalThis.lectureExporterVideos = videos;
    const sources = videos.flatMap((video, index) => {
      const rect = video.getBoundingClientRect();
      if (!Number.isFinite(video.duration) || video.duration <= 0) return [];
      return [{ index, role: role(video), width: video.videoWidth, height: video.videoHeight, area: rect.width * rect.height, duration: video.duration }];
    });
    let slot = -1;
    if (parent === top && self !== top) {
      for (let i = 0; i < parent.length; i++) if (parent[i] === self) slot = i;
    }
    return { sources, count: videos.length, slot };
  }

  const video = globalThis.lectureExporterVideos?.[index];
  if (!video?.isConnected) throw new Error('播放器已变化，请重新打开扩展。');
  if (operation === 'focus') {
    if (role(video) !== 'screen' || video.hasAttribute('popover')) return false;
    // Keep the original media element connected so MSE playback and seeking survive.
    const changes = [];
    function set(node, property, value) {
      const old = node.style.getPropertyValue(property);
      const priority = node.style.getPropertyPriority(property);
      changes.push(() => node.style.setProperty(property, old, priority));
      node.style.setProperty(property, value, 'important');
    }
    const restore = () => {
      if (video.matches(':popover-open')) video.hidePopover();
      video.removeAttribute('popover');
      for (const undo of changes.reverse()) undo();
      delete globalThis.lectureFocus;
    };
    try {
      for (let node = video.parentElement; node; node = node.parentElement) {
        if (getComputedStyle(node).display === 'none') set(node, 'display', 'block');
      }
      video.popover = 'manual';
      const styles = {
        position: 'fixed', inset: '0', margin: '0', padding: '0', border: '0',
        width: '100vw', height: '100vh', 'max-width': 'none', 'max-height': 'none',
        display: 'block', visibility: 'visible', opacity: '1', transform: 'none',
        'object-fit': 'contain', 'object-position': 'center', 'background-color': 'black',
      };
      for (const [prop,value] of Object.entries(styles)) set(video, prop, value);
      video.showPopover();
      if (!video.getBoundingClientRect().width) throw new Error('课件不可见');
      globalThis.lectureFocus = { video, restore };
      return true;
    } catch {
      restore();
      return false;
    }
  }
  const focused = globalThis.lectureFocus;
  if (focused && operation !== 'restore' && (video !== focused.video || !video.matches(':popover-open'))) {
    throw new Error('课件画面已变化，请退出全屏并重新检测。');
  }
  if (operation === 'begin') {
    const state = { time: video.currentTime, playing: !video.paused };
    video.pause();
    return state;
  }
  if (operation === 'restore') {
    video.currentTime = time;
    if (wasPlaying) await video.play().catch(() => {});
    return true;
  }

  video.pause();
  video.currentTime = Math.min(time, video.duration - 0.05);
  const expires = performance.now() + 6000;
  while (video.seeking || video.readyState < 2) {
    if (performance.now() > expires || video.error) throw new Error('跳转超时，播放器未返回画面。');
    await new Promise(resolve => setTimeout(resolve, 60));
  }
  if (Math.abs(video.currentTime - time) > 1.5) throw new Error('播放器未跳到指定时间。');
  return video.currentTime;
}

function inject(tabId, operation, message) {
  return chrome.scripting.executeScript({
    target: { tabId, frameIds: [message.frameId] }, func: videoOperation,
    args: [operation, message.index ?? 0, message.time ?? 0, message.wasPlaying ?? false],
  });
}

async function ensureActive(tab) {
  const [active] = await chrome.tabs.query({ windowId: tab.windowId, active: true });
  if (active?.id !== tab.id) throw new Error('采集中切换了标签页，请返回录播页后重试。');
}

async function handle(message, tab) {
  if (message.operation === 'probe') {
    const frames = await chrome.webNavigation.getAllFrames({ tabId: tab.id });
    const origin = new URL(frames?.find(frame => frame.frameId === 0)?.url || tab.url).origin;
    // Limit discovery to the current origin and explicitly configured HTTPS origins.
    const allowed = new Set([origin]);
    for (const pattern of chrome.runtime.getManifest().host_permissions ?? []) {
      if (/^https:\/\/[^/*]+\/\*$/.test(pattern)) allowed.add(new URL(pattern).origin);
    }
    const candidates = (frames ?? []).filter(frame => frame.frameId === 0 ||
      allowed.has(new URL(frame.url).origin));
    const results = await Promise.allSettled(candidates.map(frame => inject(tab.id, 'probe', frame)));
    const sources = [];
    let count = 0;
    let inaccessible = false;
    for (const entry of results) {
      const frame = entry.status === 'fulfilled' && entry.value[0];
      if (!frame?.result) { inaccessible = true; continue; }
      count += frame.result.count;
      for (const video of frame.result.sources) sources.push({ ...video, frameId: frame.frameId, slot: frame.result.slot });
    }
    return { sources, count, inaccessible };
  }
  if (message.operation === 'capture') {
    await ensureActive(tab);
    const screenshot = await chrome.tabs.captureVisibleTab(tab.windowId, { format: 'png' });
    await ensureActive(tab);
    return screenshot;
  }
  if (['begin', 'seek', 'restore', 'focus', 'unfocus'].includes(message.operation)) {
    if (!['restore', 'unfocus'].includes(message.operation)) await ensureActive(tab);
    const [frame] = await inject(tab.id, message.operation, message);
    if (frame?.error || frame?.result === undefined) throw new Error('播放器操作失败，请检查视频是否仍可播放。');
    return frame.result;
  }
  throw new Error('未知操作。');
}

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (message?.channel !== 'lecture-exporter' || !sender.tab || sender.frameId !== 0) return;
  handle(message, sender.tab).then(result => respond({ result }), error => respond({ error: error.message }));
  return true;
});
