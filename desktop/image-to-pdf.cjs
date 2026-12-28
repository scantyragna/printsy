const { PDFDocument, PageSizes } = require('pdf-lib');

async function imageToPdf(imageData, mimeType, paperSize) {
  const document = await PDFDocument.create();
  const image = mimeType === 'image/png'
    ? await document.embedPng(imageData)
    : mimeType === 'image/jpeg'
      ? await document.embedJpg(imageData)
      : null;
  if (!image) throw new Error('Only PNG and JPEG images can be converted for printing.');

  const paper = PageSizes[paperSize];
  if (!paper) throw new Error('Choose a supported paper size before printing.');
  const landscape = image.width > image.height;
  const width = landscape ? paper[1] : paper[0];
  const height = landscape ? paper[0] : paper[1];
  const margin = 18;
  const printableWidth = width - margin * 2;
  const printableHeight = height - margin * 2;
  const scale = Math.min(printableWidth / image.width, printableHeight / image.height);
  const imageWidth = image.width * scale;
  const imageHeight = image.height * scale;
  const page = document.addPage([width, height]);

  page.drawImage(image, {
    x: (width - imageWidth) / 2,
    y: (height - imageHeight) / 2,
    width: imageWidth,
    height: imageHeight
  });

  return Buffer.from(await document.save());
}

module.exports = imageToPdf;
