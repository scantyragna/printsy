const assert = require('node:assert/strict');
const test = require('node:test');
const { PDFDocument } = require('pdf-lib');
const normalizePdf = require('./normalize-pdf.cjs');

test('normalizes a PDF with at least one page', async () => {
  const document = await PDFDocument.create();
  document.addPage([612, 792]);
  const original = await document.save();

  const normalized = await normalizePdf(Buffer.from(original));
  const reloaded = await PDFDocument.load(normalized);

  assert.equal(reloaded.getPageCount(), 1);
  assert.ok(normalized.subarray(0, 5).equals(Buffer.from('%PDF-')));
});

test('rejects malformed PDF data', async () => {
  await assert.rejects(normalizePdf(Buffer.from('not a pdf')), /PDF could not be opened/i);
});
