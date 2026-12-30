globalThis.LecturePdf = (() => {
  function buildPdf(pages) {
    if (!pages.length) throw new Error('没有可导出的页面。');
    const encoder = new TextEncoder();
    const chunks = [];
    const offsets = [0];
    let length = 0;

    function write(data) {
      const bytes = typeof data === 'string' ? encoder.encode(data) : data;
      chunks.push(bytes);
      length += bytes.size ?? bytes.byteLength;
    }

    function object(id, body, stream) {
      offsets[id] = length;
      write(`${id} 0 obj\n${body}\n`);
      if (stream) {
        write('stream\n');
        write(stream);
        write('\nendstream\n');
      }
      write('endobj\n');
    }

    write('%PDF-1.4\n%');
    write(Uint8Array.of(226, 227, 207, 211, 10));
    object(1, '<< /Type /Catalog /Pages 2 0 R >>');
    const kids = pages.map((_, index) => `${4 + index * 3} 0 R`).join(' ');
    object(2, `<< /Type /Pages /Count ${pages.length} /Kids [${kids}] >>`);
    object(3, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');

    for (const [index, page] of pages.entries()) {
      const id = 4 + index * 3;
      const factor = 748 / Math.max(page.width, page.height);
      const width = (page.width * factor).toFixed(3);
      const height = (page.height * factor).toFixed(3);
      const label = /^\d{2,}:\d{2}:\d{2}$/.test(page.time) ? page.time : '';
      const commands = encoder.encode(`q ${width} 0 0 ${height} 14 32 cm /Slide Do Q\nBT /F1 10 Tf 0.2 0.28 0.32 rg 14 13 Td (Video ${label}   |   Page ${index + 1} / ${pages.length}) Tj ET\n`);
      object(id, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${Number(width) + 28} ${Number(height) + 46}] /Resources << /Font << /F1 3 0 R >> /XObject << /Slide ${id + 1} 0 R >> >> /Contents ${id + 2} 0 R >>`);
      object(id + 1, `<< /Type /XObject /Subtype /Image /Width ${page.width} /Height ${page.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${page.jpeg.size ?? page.jpeg.byteLength} >>`, page.jpeg);
      object(id + 2, `<< /Length ${commands.length} >>`, commands);
    }

    const start = length;
    write(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);
    for (const offset of offsets.slice(1)) write(`${String(offset).padStart(10, '0')} 00000 n \n`);
    write(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF\n`);
    return new Blob(chunks, { type: 'application/pdf' });
  }

  return { buildPdf };
})();
