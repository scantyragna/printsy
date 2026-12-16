const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const test = require('node:test');
const { PDFDocument, PageSizes } = require('pdf-lib');
const imageToPdf = require('./image-to-pdf.cjs');

test('embeds a PNG on the selected printable paper size', async () => {
  const imageData = await fs.readFile(path.join(__dirname, '..', 'icon-192.png'));
  const pdfData = await imageToPdf(imageData, 'image/png', 'A4');
  const document = await PDFDocument.load(pdfData);
  const [width, height] = PageSizes.A4;

  assert.equal(document.getPageCount(), 1);
  assert.ok(pdfData.subarray(0, 5).equals(Buffer.from('%PDF-')));
  assert.ok(pdfData.includes(Buffer.from('/Subtype /Image')));
  assert.deepEqual(document.getPage(0).getSize(), { width, height });
});
