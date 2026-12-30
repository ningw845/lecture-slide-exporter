const test = require('node:test');
const assert = require('node:assert/strict');
require('../extension/sampling.js');
require('../extension/pdf.js');
const { timestamps, visuallySame, slideBounds } = globalThis.LectureSampling;

test('sampling includes both endpoints without duplicates', () => {
  assert.deepEqual(timestamps(2, 10, 4, false), [2, 6, 10]);
  assert.deepEqual(timestamps(1, 5, 3, true), [1, 2, 3, 4, 5]);
});

test('black bars are excluded and a black frame is rejected', () => {
  const frame = {width: 320, height: 240, data: new Uint8Array(320 * 240 * 4)};
  assert.equal(slideBounds(frame), null);
  for (let y = 30; y < 210; y++) frame.data.fill(255, 4 * (320*y + 40), 4 * (320*y + 280));
  assert.deepEqual(slideBounds(frame), {x:40, y:30, w:240, h:180});
});

test('distinguishes identical and changed slides', () => {
  const a = new Uint8Array(144 * 108 * 4);
  assert.ok(visuallySame(a, a.slice()));
  assert.ok(!visuallySame(a, a.slice().fill(255)));
});

test('PDF keeps timestamps and re-numbers retained pages', async () => {
  const pages = ['00:00:12', '00:00:36'].map(time => ({
    time, width: 320, height: 240, jpeg: new Blob([Uint8Array.of(255,216,255,217)])
  }));
  const pdf = await globalThis.LecturePdf.buildPdf(pages).text();
  assert.ok(pdf.includes('00:00:12   |   Page 1 / 2'));
  assert.ok(pdf.includes('00:00:36   |   Page 2 / 2'));
  assert.throws(() => globalThis.LecturePdf.buildPdf([]));
});
