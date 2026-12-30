globalThis.LectureSampling = (() => {
  function timestamps(start, end, interval, denseTail) {
    const result = new Set([start, end]);
    for (let time = start + interval; time < end; time += interval) result.add(time);
    if (denseTail) {
      for (let time = Math.max(start, Math.ceil(end - 45)); time < end; time++) result.add(time);
    }
    return [...result].sort((a, b) => a - b);
  }

  function formatTime(seconds) {
    const total = Math.floor(seconds);
    const pad = value => String(value).padStart(2, '0');
    return `${pad(Math.floor(total / 3600))}:${pad(Math.floor(total / 60) % 60)}:${pad(total % 60)}`;
  }

  function visuallySame(previous, next) {
    let changed = 0;
    let difference = 0;
    for (let offset = 0; offset < previous.length; offset += 4) {
      const delta = Math.max(
        Math.abs(previous[offset] - next[offset]),
        Math.abs(previous[offset + 1] - next[offset + 1]),
        Math.abs(previous[offset + 2] - next[offset + 2]),
      );
      if (delta > 36) changed++;
      difference += delta;
    }
    const pixels = previous.length / 4;
    return changed / pixels < 0.004 && difference / pixels < 2.2;
  }

  // Work in screenshot pixels. Text, diagrams and watermarks interrupt the paper,
  // so measure the light fraction of each line rather than tracing a contour.
  function slideBounds({ data, width, height }) {
    const rows = new Uint32Array(height);
    const cols = new Uint32Array(width);
    const paper = new Uint8Array(width * height);
    const darkRows = new Uint32Array(height);
    const darkCols = new Uint32Array(width);
    for (let y = 0, i = 0; y < height; y++) {
      for (let x = 0; x < width; x++, i += 4) {
        const r = data[i], g = data[i + 1], b = data[i + 2];
        const low = Math.min(r, g, b);
        const high = Math.max(r, g, b);
        if (high < 65) {
          darkRows[y]++;
          darkCols[x]++;
        }
        if (low >= 145 && high - low <= 54) {
          paper[i / 4] = 1;
          rows[y]++;
          cols[x]++;
        }
      }
    }
    function band(lines, dark, span, threshold) {
      // A dark diagram can split the white background. Only separate bands
      // at a nearly solid black gutter, never at colored diagrams or text.
      let start = 0, last = -1, left = 0, right = 0;
      let gutter = 0;
      for (let i = 0; i < lines.length; i++) {
        gutter = dark[i] > span * 0.96 ? gutter + 1 : 0;
        if (gutter >= Math.max(3, lines.length * 0.006)) last = -1;
        if (lines[i] < threshold) continue;
        if (last < 0) start = i;
        last = i;
        if (i + 1 - start > right - left) [left, right] = [start, i + 1];
      }
      return [left, right];
    }
    let [x, endX] = band(cols, darkCols, height, height * 0.26);
    let [y, endY] = band(rows, darkRows, width, width * 0.22);
    if (endX - x < width * 0.35 || endY - y < height * 0.35) return null;
    // Reject weak edges (e.g. a player toolbar or a narrow patch of white).
    const minRow = (endX - x) * 0.48, minCol = (endY - y) * 0.48;
    while (x < endX && cols[x] < minCol) x++;
    while (endX > x && cols[endX - 1] < minCol) endX--;
    while (y < endY && rows[y] < minRow) y++;
    while (endY > y && rows[endY - 1] < minRow) endY--;
    const w = endX - x, h = endY - y;
    if (w < 100 || h < 70 || w / h < 0.8 || w / h > 2.3) return null;
    let light = 0;
    for (let row = y; row < endY; row++) {
      for (let i = row * width + x; i < row * width + endX; i++) light += paper[i];
    }
    if (light < w * h * 0.46) return null;
    return { x, y, w, h };
  }

  return { timestamps, formatTime, visuallySame, slideBounds };
})();
