const { PDFDocument } = require('pdf-lib');

async function normalizePdf(fileData) {
  if (!Buffer.isBuffer(fileData) || !fileData.length) {
    throw new Error('The PDF file is empty.');
  }

  let document;
  try {
    document = await PDFDocument.load(fileData, { updateMetadata: false });
  } catch (error) {
    throw new Error(`The PDF could not be opened. ${error.message || 'Choose a valid PDF and try again.'}`);
  }

  if (document.getPageCount() < 1) {
    throw new Error('The PDF contains no printable pages.');
  }

  return Buffer.from(await document.save({ useObjectStreams: false }));
}

module.exports = normalizePdf;
