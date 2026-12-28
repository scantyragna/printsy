const { app, BrowserWindow, ipcMain, Menu, nativeImage, Notification, shell, Tray } = require('electron');
const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { fileURLToPath } = require('node:url');
const { print: printToPrinter } = require('pdf-to-printer');
const imageToPdf = require('./image-to-pdf.cjs');
const normalizePdf = require('./normalize-pdf.cjs');
const { saveOrderFile } = require('./order-file.cjs');

const appRoot = path.resolve(__dirname, '..');
const trustedPages = new Set([
  path.resolve(appRoot, 'index.html'),
  path.resolve(appRoot, 'chat.html')
]);
const blockedPrinterStatus = 0x0001 | 0x0002 | 0x0004 | 0x0008 | 0x0010 | 0x0020 | 0x0040 | 0x0080 | 0x1000;
const allowedPaperSizes = new Set(['A3', 'A4', 'A5', 'Letter', 'Legal']);
let mainWindow;
let tray;
let isQuitting = false;

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });
  app.whenReady().then(() => {
    if (process.platform === 'win32' && app.isPackaged) {
      app.setLoginItemSettings({ openAtLogin: true });
    }
    createTray();
    createWindow();
  });
  app.on('before-quit', () => {
    isQuitting = true;
  });
}

function isTrustedPage(event) {
  try {
    const url = new URL(event.senderFrame.url);
    if (url.protocol !== 'file:') return false;
    url.search = '';
    url.hash = '';
    return trustedPages.has(path.resolve(fileURLToPath(url)));
  } catch {
    return false;
  }
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1160,
    height: 820,
    minWidth: 720,
    minHeight: 600,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: '#f2f5f6',
    icon: path.join(appRoot, 'icon-512.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false
    }
  });

  mainWindow.once('ready-to-show', () => mainWindow.show());
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    try {
      const target = new URL(url);
      if (target.protocol === 'https:' || target.protocol === 'http:') shell.openExternal(target.href);
    } catch (error) {
      console.error('Could not open the PrintDesk link:', error);
    }
    return { action: 'deny' };
  });
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (url.startsWith('file:')) return;
    event.preventDefault();
    try {
      const target = new URL(url);
      if (target.protocol === 'https:' || target.protocol === 'http:') shell.openExternal(target.href);
    } catch (error) {
      console.error('Could not open the PrintDesk link:', error);
    }
  });
  mainWindow.on('closed', () => {
    mainWindow = null;
  });
  mainWindow.on('close', event => {
    if (!isQuitting) {
      event.preventDefault();
      mainWindow.hide();
    }
  });
  mainWindow.loadFile(path.join(appRoot, 'index.html'));
}

function createTray() {
  const image = nativeImage.createFromPath(path.join(appRoot, 'icon-192.png')).resize({ width: 16, height: 16 });
  tray = new Tray(image);
  tray.setToolTip('PrintDesk printer agent');
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Open PrintDesk', click: () => mainWindow && mainWindow.show() },
    { type: 'separator' },
    { label: 'Quit PrintDesk', click: () => app.quit() }
  ]));
  tray.on('double-click', () => mainWindow && mainWindow.show());
}

function getPrinterStatus(printer) {
  return typeof printer.status === 'number' && Number.isFinite(printer.status)
    ? printer.status
    : null;
}

function isPrinterAvailable(printer) {
  const status = getPrinterStatus(printer);
  return status === null || (status & blockedPrinterStatus) === 0;
}

ipcMain.handle('printers:list', async event => {
  if (!isTrustedPage(event)) throw new Error('Printer access is only available to the PrintDesk desktop app.');
  const printers = await event.sender.getPrintersAsync();
  return printers.map(printer => {
    const status = getPrinterStatus(printer);
    return {
      name: printer.name,
      displayName: printer.displayName || printer.name,
      isDefault: Boolean(printer.isDefault),
      status,
      available: isPrinterAvailable(printer)
    };
  }).filter(printer => printer.name);
});

ipcMain.handle('orders:notify', async (event, order) => {
  if (!isTrustedPage(event)) throw new Error('Order notifications are only available to the PrintDesk desktop app.');
  if (!order || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(order.id || '')) {
    throw new Error('The order notification is invalid.');
  }
  if (!Notification.isSupported()) return { shown: false };
  const notification = new Notification({
    title: `New order · ${String(order.shopName || 'PrintDesk').slice(0, 80)}`,
    body: `${String(order.customerName || 'Customer').slice(0, 80)} sent ${String(order.fileName || 'a file').slice(0, 120)}`,
    icon: path.join(appRoot, 'icon-192.png')
  });
  notification.on('click', () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
    mainWindow.webContents.send('orders:open-chat', order.id);
  });
  notification.show();
  return { shown: true };
});

ipcMain.handle('file:save-order', async (event, request) => {
  if (!isTrustedPage(event)) throw new Error('Saving order files is only available to the PrintDesk desktop app.');
  const allowedTypes = new Set([
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ]);
  if (!request || !allowedTypes.has(request.mimeType)) {
    throw new Error('Only Word documents can be saved with this action.');
  }
  if (typeof request.base64 !== 'string' || request.base64.length > 28_000_000) {
    throw new Error('The order file is missing or larger than 20 MB.');
  }
  const base64 = request.base64.replace(/^data:[^,]*,/, '');
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(base64)) {
    throw new Error('The order file is invalid or larger than 20 MB.');
  }
  const fileData = Buffer.from(base64, 'base64');
  if (!fileData.length || fileData.length > 20 * 1024 * 1024 || fileData.toString('base64') !== base64) {
    throw new Error('The order file is invalid or larger than 20 MB.');
  }
  const isDocx = /\.docx$/i.test(request.fileName || '');
  const signatureMatches = isDocx
    ? fileData.subarray(0, 4).equals(Buffer.from([0x50, 0x4b, 0x03, 0x04]))
    : /\.doc$/i.test(request.fileName || '')
      && fileData.subarray(0, 4).equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0]));
  if (!signatureMatches) throw new Error('The Word document contents do not match its file type.');
  const downloadPath = await saveOrderFile(app.getPath('downloads'), request.orderId, request.fileName, fileData);
  return { ok: true, downloadPath };
});

ipcMain.handle('print:file', async (event, request) => {
  if (!isTrustedPage(event)) throw new Error('Printing is only available to the PrintDesk desktop app.');
  if (!request || !['application/pdf', 'image/jpeg', 'image/png'].includes(request.mimeType)) {
    throw new Error('Only PDF, JPG, and PNG files can be printed directly.');
  }
  if (typeof request.base64 !== 'string' || request.base64.length > 28_000_000) {
    throw new Error('The print file is missing or larger than 20 MB.');
  }
  if (typeof request.printerName !== 'string' || !request.printerName.trim()) {
    throw new Error('Choose a printer before approving this job.');
  }

  const printers = await event.sender.getPrintersAsync();
  const printer = printers.find(item => item.name === request.printerName);
  if (!printer || !isPrinterAvailable(printer)) {
    throw new Error('That printer is no longer available. Refresh the printer list and ask the customer to choose again.');
  }

  if (!allowedPaperSizes.has(request.pageSize)) {
    throw new Error('Choose A3, A4, A5, Letter, or Legal for the paper size.');
  }
  if (!Number.isInteger(request.copies) || request.copies < 1 || request.copies > 20) {
    throw new Error('Choose between 1 and 20 copies.');
  }
  if (request.pages !== undefined && request.pages !== '' &&
    (typeof request.pages !== 'string' || request.pages.length > 200 || !/^[0-9,\-\s]+$/.test(request.pages))) {
    throw new Error('Use a page range such as 1-3,5.');
  }
  const paperSize = request.pageSize === 'Letter' ? 'letter'
    : request.pageSize === 'Legal' ? 'legal' : request.pageSize;
  const copies = request.copies;
  const base64 = request.base64.replace(/^data:[^,]*,/, '');
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(base64)) {
    throw new Error('The print file is invalid or larger than 20 MB.');
  }
  const fileData = Buffer.from(base64, 'base64');
  if (!fileData.length || fileData.length > 20 * 1024 * 1024 || fileData.toString('base64') !== base64) {
    throw new Error('The print file is invalid or larger than 20 MB.');
  }
  const signatureMatches = request.mimeType === 'application/pdf'
    ? fileData.subarray(0, 5).toString('ascii') === '%PDF-'
    : request.mimeType === 'image/png'
      ? fileData.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
      : fileData[0] === 0xff && fileData[1] === 0xd8 && fileData[2] === 0xff;
  if (!signatureMatches) throw new Error('The file contents do not match its file type.');

  const downloadPath = await saveOrderFile(app.getPath('downloads'), request.orderId, request.fileName, fileData);
  const tempFile = path.join(app.getPath('temp'), `printdesk-${randomUUID()}.pdf`);
  let printError;
  let tempFileCreated = false;

  try {
    let printData = request.mimeType === 'application/pdf'
      ? await normalizePdf(fileData)
      : await imageToPdf(fileData, request.mimeType, request.pageSize);
    await fs.writeFile(tempFile, printData, { flag: 'wx' });
    tempFileCreated = true;
    await printToPrinter(tempFile, {
      printer: printer.name,
      copies,
      paperSize,
      monochrome: request.color === false,
      scale: 'fit',
      ...(request.pages ? { pages: request.pages } : {}),
      silent: true
    });
    return { ok: true, downloadPath };
  } catch (error) {
    printError = error;
    throw new Error(`${error.message || 'Windows could not send the file to this printer.'} The original file is saved in Downloads\\${downloadPath}.`);
  } finally {
    if (tempFileCreated) {
      try {
        await fs.unlink(tempFile);
      } catch (cleanupError) {
        if (printError) {
          console.error('Could not remove the temporary PrintDesk print file:', cleanupError);
        } else {
          console.error('The print job was sent, but its temporary file could not be removed:', cleanupError);
        }
      }
    }
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
