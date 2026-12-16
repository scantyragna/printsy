let shop;
const show = (...kids) => $('main').replaceChildren(...kids);
let qrCodePromise;

function loadQRCode() {
  if (window.QRCode) return Promise.resolve(window.QRCode);
  if (!qrCodePromise) {
    qrCodePromise = new Promise((resolve, reject) => {
      const script = el('script', { src: 'https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js' });
      script.onload = () => window.QRCode
        ? resolve(window.QRCode)
        : reject(new Error('QR-code library loaded without initializing.'));
      script.onerror = () => reject(new Error('Could not load the QR-code library.'));
      document.head.append(script);
    }).catch(error => {
      qrCodePromise = null;
      throw error;
    });
  }
  return qrCodePromise;
}

function login() {
  $('main').className = 'auth-page auth-wide';
  let mode = 'login';
  const heading = el('h2', {}, '');
  const identifier = el('input', { type: 'text', placeholder: 'Email or username', autocomplete: 'username', required: true });
  const email = el('input', { type: 'email', placeholder: 'Email (optional)', autocomplete: 'email' });
  const username = el('input', { type: 'text', placeholder: 'Username (optional, 3-30 characters)', autocomplete: 'username', minLength: 3, maxLength: 30 });
  const pass = el('input', { type: 'password', placeholder: 'Password (6+ characters)', autocomplete: 'current-password', minLength: 6, required: true });
  const note = el('p');
  const submit = el('button', { type: 'submit' }, '');
  const toggle = el('button', { type: 'button', className: 'alt' }, '');
  const form = el('form', { className: 'card auth-card' }, heading, identifier, email, username, pass, submit, toggle, note);

  const render = () => {
    const signingUp = mode === 'signup';
    heading.textContent = signingUp ? 'Create shop owner account' : 'Shop owner';
    identifier.hidden = signingUp;
    identifier.required = !signingUp;
    email.hidden = !signingUp;
    username.hidden = !signingUp;
    pass.autocomplete = signingUp ? 'new-password' : 'current-password';
    note.textContent = signingUp
      ? 'Enter an email, a username, or both. Username-only accounts require email confirmation to be off and need manual password recovery.'
      : '';
    submit.textContent = signingUp ? 'Create account' : 'Log in';
    toggle.textContent = signingUp ? 'Already have an account? Log in' : 'Create account';
  };

  form.onsubmit = async event => {
    event.preventDefault();
    note.textContent = '';
    submit.disabled = true;
    try {
      if (mode === 'signup') {
        const emailValue = email.value.trim();
        const usernameValue = username.value.trim().toLowerCase();
        if (!emailValue && !usernameValue) {
          throw new Error('Enter an email, a username, or both.');
        }
        if (usernameValue && !/^[a-z0-9_]{3,30}$/.test(usernameValue)) {
          throw new Error('Username must be 3-30 characters using lowercase letters, numbers or underscores.');
        }
        username.value = usernameValue;
        // Supabase Auth requires an email identity; this reserved alias cannot receive mail.
        const authEmail = emailValue || `${usernameValue}.${crypto.randomUUID()}@username-only.invalid`;
        const { data, error } = await db.auth.signUp({
          email: authEmail,
          password: pass.value,
          options: { data: usernameValue ? { username: usernameValue } : {} }
        });
        if (error) throw error;
        if (!data.session) {
          note.textContent = emailValue
            ? 'Account created, but email confirmation is enabled in Supabase. Disable confirmations to sign in immediately.'
            : 'This account has no real email address to receive a confirmation message. Disable email confirmations in Supabase before creating username-only accounts.';
          return;
        }
      } else if (identifier.value.trim().includes('@')) {
        const { error } = await db.auth.signInWithPassword({
          email: identifier.value.trim(),
          password: pass.value
        });
        if (error) throw error;
      } else {
        const response = await fetch(`${SUPABASE_URL}/functions/v1/username-login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', apikey: SUPABASE_KEY },
          body: JSON.stringify({ username: identifier.value.trim(), password: pass.value })
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || 'Invalid username or password.');
        if (!result.access_token || !result.refresh_token) throw new Error('Username sign-in returned an invalid session.');
        const { error } = await db.auth.setSession({
          access_token: result.access_token,
          refresh_token: result.refresh_token
        });
        if (error) throw error;
      }
      await start();
    } catch (error) {
      note.textContent = error.message || 'Could not authenticate. Please try again.';
    } finally {
      submit.disabled = false;
    }
  };

  toggle.onclick = () => {
    mode = mode === 'login' ? 'signup' : 'login';
    note.textContent = '';
    render();
  };
  render();
  const intro = el('section', { className: 'auth-intro' },
    el('span', { className: 'eyebrow' }, 'PRINTDESK · SHOP PORTAL'),
    el('h1', {}, 'Your print shop, in sync.'),
    el('p', {}, 'One calm workspace for incoming orders, connected printers, and pickup-ready jobs.'),
    el('div', { className: 'auth-benefits' },
      el('div', {}, el('span', { className: 'benefit-index' }, '01'), el('span', {}, 'See every order at a glance')),
      el('div', {}, el('span', { className: 'benefit-index' }, '02'), el('span', {}, 'Choose the printer when you approve')),
      el('div', {}, el('span', { className: 'benefit-index' }, '03'), el('span', {}, 'Keep customers updated'))));
  show(el('div', { className: 'auth-layout' }, intro, form));
}
function createShop() {
  $('main').className = 'auth-page';
  const name = el('input', { placeholder: 'Business name', maxLength: 60 });
  show(el('div', { className: 'card auth-card' },
    el('h2', {}, 'Create your shop'),
    el('p', {}, 'Choose the business name customers will see.'),
    name, el('button', { onclick: async () => {
    const slug = (name.value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'shop') + '-' + Math.random().toString(36).slice(2, 6);
    must(await db.from('shops').insert({ name: name.value.trim(), slug }));
    start();
  } }, 'Create my shop')));
}
// one question per line:  Question | option, option
const toText = qs => qs.map(q => q.q + (q.options.length ? ' | ' + q.options.join(', ') : '')).join('\n');
const toList = text => text.split('\n').filter(l => l.trim()).map(l => {
  const [q, opts = ''] = l.split('|');
  return { q: q.trim(), options: opts.split(',').map(s => s.trim()).filter(Boolean) };
});

function printOptions(order) {
  const answers = Array.isArray(order.answers) ? order.answers : [];
  const answerFor = pattern => answers.find(item => pattern.test(item.q || ''))?.a || '';
  const requestedSize = answerFor(/paper|page|size/i);
  const pageSize = ['A3', 'A4', 'A5', 'Letter', 'Legal'].find(size =>
    requestedSize.toLowerCase().includes(size.toLowerCase())) || (requestedSize ? '' : 'A4');
  if (!pageSize) throw new Error('Choose A3, A4, A5, Letter, or Legal for the paper size.');
  const copiesText = answerFor(/copies|quantity/i);
  const copiesMatch = copiesText.match(/^\s*(\d+)(?:\s+copies?)?\s*$/i);
  const copies = copiesMatch ? Number(copiesMatch[1]) : copiesText ? NaN : 1;
  if (!Number.isInteger(copies) || copies < 1 || copies > 20) {
    throw new Error('Enter a whole number from 1 to 20 for the number of copies.');
  }
  const colourAnswer = answerFor(/colour|color/i);
  const color = !/black|mono|gr[ae]y|\bbw\b/i.test(colourAnswer);
  return { pageSize, copies, color };
}

function blobBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1]);
    reader.onerror = () => reject(new Error('Could not read the file for printing.'));
    reader.readAsDataURL(blob);
  });
}

function readyPrinterNames() {
  return Array.isArray(shop.printers)
    ? [...new Set(shop.printers.filter(name => typeof name === 'string' && name.trim()).map(name => name.trim()))]
    : [];
}

function printerListIsFresh() {
  const seenAt = Date.parse(shop.printer_agent_seen_at);
  return Number.isFinite(seenAt) && Date.now() - seenAt < 120000;
}

async function printFile(order) {
  const { data: blob, error } = await db.storage.from('files').download(order.file_path);
  if (error) throw error;
  if (/\.docx?$/i.test(order.file_path)) {
    const url = URL.createObjectURL(blob);
    el('a', { href: url, download: order.file_name }).click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    return { manual: true };
  }
  if (!window.printDeskAgent || !window.printDeskAgent.isDesktop) {
    throw new Error('Open the Windows PrintDesk desktop app to print to the selected printer.');
  }
  const fileTypeByExtension = /\.pdf$/i.test(order.file_path) ? 'application/pdf'
    : /\.png$/i.test(order.file_path) ? 'image/png' : 'image/jpeg';
  const mimeType = ['application/pdf', 'image/jpeg', 'image/png'].includes(blob.type)
    ? blob.type
    : fileTypeByExtension;
  if (!['application/pdf', 'image/jpeg', 'image/png'].includes(mimeType)) {
    throw new Error('This file type is not supported by direct printing.');
  }
  return window.printDeskAgent.printFile({
    base64: await blobBase64(blob),
    mimeType,
    fileName: order.file_name,
    printerName: order.printer_name,
    ...printOptions(order)
  });
}
function card(o, onRender = () => {}) {
  const updateOrder = async (values, expectedStatus = o.status) => {
    let update = db.from('orders').update(values).eq('id', o.id);
    if (expectedStatus) update = update.eq('status', expectedStatus);
    const { data, error } = await update.select('id').maybeSingle();
    if (error) throw error;
    if (!data) throw new Error('This order has already been updated. Refresh the order list.');
    Object.assign(o, values);
    const updatedCard = card(o, onRender);
    box.replaceWith(updatedCard);
    onRender(o, updatedCard);
  };
  const done = ['Ready for pickup', 'Declined'].includes(o.status);
  const canApprove = o.status === 'Received';
  const isWordFile = /\.docx?$/i.test(o.file_path);
  const desktopAgent = Boolean(window.printDeskAgent && window.printDeskAgent.isDesktop);
  const statusClass = {
    'Received': 'review',
    'Approved': 'working',
    'Printing': 'working',
    'Sent to printer': 'printed',
    'Manual print required': 'printed',
    'Ready for pickup': 'ready',
    'Declined': 'declined'
  }[o.status] || 'review';
  const finish = async status => {
    await updateOrder({ status });
    const { error } = await db.storage.from('files').remove([o.file_path]);
    if (error) throw error;
  };
  const feedback = el('p', { className: 'order-feedback', 'aria-live': 'polite' });
  const extension = (o.file_name.split('.').pop() || 'FILE').slice(0, 4).toUpperCase();
  const orderInfo = el('div', { className: 'order-file-name' }, o.file_name);
  const box = el('div', { className: 'card order-card' },
    el('div', { className: 'order-card-heading' },
      el('span', { className: 'file-type-mark', 'aria-hidden': 'true' }, extension),
      el('div', { className: 'order-card-title' }, orderInfo,
        el('span', { className: 'order-customer' }, `${o.customer_name} · ${o.phone}`)),
      el('span', { className: `status-pill status-${statusClass}` }, o.status)),
    el('div', { className: 'order-printer' }, `Printer: ${o.printer_name || 'Choose a printer before approving'}`),
    ...o.answers.map(a => el('div', { className: 'msg me' }, `${a.q} ${a.a}`)),
    ...(o.status === 'Approved' ? [el('p', { className: 'order-feedback' }, 'Approved. Waiting for the shop computer to send this job to the printer.')] : []),
    ...(o.status === 'Printing' ? [el('p', { className: 'order-feedback' }, 'PrintDesk is sending the approved job to the printer…')] : []),
    ...(o.status === 'Sent to printer' ? [el('p', { className: 'order-feedback' }, 'Sent to the printer. Check the output before marking it ready.')] : []),
    ...(o.status === 'Manual print required' ? [el('p', { className: 'order-feedback' }, 'This Word file needs to be printed manually on the shop computer.')] : []),
    ...(done ? [] : [
      ...(canApprove ? [(() => {
        const names = readyPrinterNames();
        const printerSelect = el('select', { 'aria-label': `Choose a printer for ${o.file_name}` },
          el('option', { value: '' }, 'Choose a printer'),
          ...names.map(name => el('option', { value: name }, name)));
        const fresh = printerListIsFresh() && names.length > 0;
        const approveButton = el('button', {
          disabled: !fresh,
          onclick: async event => {
            const button = event.currentTarget;
            button.disabled = true;
            feedback.textContent = '';
            try {
              const printerName = printerSelect.value;
              if (!printerListIsFresh() || !readyPrinterNames().includes(printerName)) {
                throw new Error('The printer list is no longer current. Wait for the shop computer to reconnect.');
              }
              await updateOrder({ printer_name: printerName, status: 'Approved' }, 'Received');
            } catch (error) {
              console.error('Could not approve the PrintDesk order:', error);
              feedback.textContent = error.message || 'Could not approve this order.';
              button.disabled = false;
            }
          }
        }, isWordFile ? 'Approve for manual printing' : 'Approve & print');
        printerSelect.onchange = () => {
          approveButton.disabled = !fresh || !printerSelect.value;
        };
        approveButton.disabled = !fresh || !printerSelect.value;
        return el('div', { className: 'order-approval' }, printerSelect, approveButton);
      })()] : []),
      ...(o.status === 'Manual print required' && desktopAgent ? [el('button', {
        onclick: async () => {
          try {
            await printFile(o);
          } catch (error) {
            console.error('Could not download the PrintDesk Word file:', error);
            feedback.textContent = error.message || 'Could not download the file.';
          }
        }
      }, 'Download Word file again')] : []),
      ...(o.status === 'Sent to printer' || o.status === 'Manual print required' ? [
        el('button', { className: 'alt', onclick: async () => {
          try { await finish('Ready for pickup'); }
          catch (error) { alert(error.message || 'Could not update the order.'); }
        } }, 'Ready for pickup (delete file)')
      ] : []),
      ...(['Received', 'Approved'].includes(o.status) ? [el('button', { className: 'alt', onclick: async () => {
        if (!confirm('Decline and delete this file?')) return;
        try { await finish('Declined'); }
        catch (error) { alert(error.message || 'Could not update the order.'); }
      } }, 'Decline')] : []),
      feedback
    ]));
  return box;
}

let processingApprovedJobs = false;
async function processApprovedJobs() {
  const desktopAgent = Boolean(window.printDeskAgent && window.printDeskAgent.isDesktop);
  if (!desktopAgent || processingApprovedJobs) return;
  processingApprovedJobs = true;
  try {
    const { data: orders, error } = await db.from('orders')
      .select('id,customer_name,phone,file_name,file_path,printer_name,status,answers,created_at')
      .eq('shop_id', shop.id)
      .eq('status', 'Approved')
      .order('created_at', { ascending: true })
      .limit(5);
    if (error) throw error;

    for (const order of orders || []) {
      const { data: reservation, error: reserveError } = await db.from('orders')
        .update({ status: 'Printing' })
        .eq('id', order.id)
        .eq('status', 'Approved')
        .select('id')
        .maybeSingle();
      if (reserveError) throw reserveError;
      if (!reservation) continue;

      let result;
      try {
        result = await printFile(order);
      } catch (printError) {
        console.error(`Could not print PrintDesk order ${order.id}:`, printError);
        const { error: resetError } = await db.from('orders')
          .update({ status: 'Received' })
          .eq('id', order.id)
          .eq('status', 'Printing');
        if (resetError) console.error('Could not restore the failed PrintDesk order:', resetError);
        continue;
      }

      const status = result && result.manual ? 'Manual print required' : 'Sent to printer';
      const { error: completeError } = await db.from('orders')
        .update({ status })
        .eq('id', order.id)
        .eq('status', 'Printing');
      if (completeError) {
        console.error(`PrintDesk sent order ${order.id}, but could not save its status:`, completeError);
      }
    }
  } catch (error) {
    console.error('Could not check the PrintDesk print queue:', error);
  } finally {
    processingApprovedJobs = false;
    setTimeout(processApprovedJobs, 5000);
  }
}

function dashboard() {
  $('main').className = 'dashboard';
  $('title').textContent = shop.name;
  const ownerInboxMode = new URLSearchParams(location.search).get('view') === 'orders';
  const desktopAgent = Boolean(window.printDeskAgent && window.printDeskAgent.isDesktop);
  let savedAppUrl = '';
  if (!PUBLIC_APP_URL && location.protocol === 'file:') {
    try {
      savedAppUrl = localStorage.getItem('printdeskAppUrl') || '';
    } catch (error) {
      console.warn('Could not read the saved PrintDesk app URL:', error);
    }
  }
  const baseUrl = PUBLIC_APP_URL || (location.protocol === 'file:' ? savedAppUrl : location.href);
  let customerLink = '';
  let ownerLink = '';
  if (baseUrl) {
    try {
      customerLink = new URL(`chat.html?s=${encodeURIComponent(shop.slug)}`, baseUrl).href;
      ownerLink = new URL('index.html?view=orders', baseUrl).href;
    } catch (error) {
      console.error('The configured PrintDesk app URL is invalid:', error);
    }
  }
  const customerQr = el('div', { className: 'qr-code', id: 'customer-qr' });
  const ownerQr = el('div', { className: 'qr-code', id: 'owner-qr' });
  const questions = el('textarea', { rows: 6, value: toText(shop.questions) });
  const ordersById = new Map();
  const list = el('div', { className: 'orders-list' });
  const status = el('p', { className: 'orders-status', 'aria-live': 'polite' }, 'Loading your order queue…');
  const empty = el('div', { className: 'card empty-state' },
    el('img', { className: 'empty-bot-avatar', src: './bot.svg', alt: '', 'aria-hidden': 'true' }),
    el('span', { className: 'empty-state-text' }, 'Your queue is clear. New customer orders will appear here.'));
  const searchOrders = el('input', {
    type: 'search',
    className: 'order-search',
    placeholder: 'Search name, file, or phone',
    'aria-label': 'Search orders by customer, file, or phone'
  });
  const orderFilter = el('select', { className: 'order-filter', 'aria-label': 'Filter orders by status' },
    el('option', { value: 'all' }, 'All orders'),
    el('option', { value: 'review' }, 'Needs review'),
    el('option', { value: 'working' }, 'In progress'),
    el('option', { value: 'pickup' }, 'Ready for pickup'),
    el('option', { value: 'closed' }, 'Closed'));
  const metrics = {
    review: el('strong', {}, '0'),
    working: el('strong', {}, '0'),
    pickup: el('strong', {}, '0')
  };
  const metricCard = (key, label, note) => el('article', { className: `metric-card metric-${key}` },
    el('span', { className: 'metric-label' }, label),
    metrics[key],
    el('span', { className: 'metric-note' }, note));
  const metricGrid = el('section', { className: 'metric-grid', 'aria-label': 'Order overview' },
    metricCard('review', 'Needs review', 'Waiting for your approval'),
    metricCard('working', 'In progress', 'Approved or printing now'),
    metricCard('pickup', 'Ready for pickup', 'Finished orders'));
  const refreshOrderView = () => {
    const query = searchOrders.value.trim().toLowerCase();
    const filter = orderFilter.value;
    let visible = 0;
    let reviewCount = 0;
    let workingCount = 0;
    let pickupCount = 0;
    ordersById.forEach(entry => {
      const order = entry.order;
      if (order.status === 'Received') reviewCount += 1;
      if (['Approved', 'Printing'].includes(order.status)) workingCount += 1;
      if (order.status === 'Ready for pickup') pickupCount += 1;
      const category = order.status === 'Received' ? 'review'
        : ['Approved', 'Printing'].includes(order.status) ? 'working'
          : order.status === 'Ready for pickup' ? 'pickup'
            : ['Declined', 'Sent to printer', 'Manual print required'].includes(order.status) ? 'closed' : 'other';
      const matchesQuery = !query
        || [order.customer_name, order.phone, order.file_name, order.printer_name]
          .some(value => typeof value === 'string' && value.toLowerCase().includes(query));
      const matchesFilter = filter === 'all' || filter === category;
      entry.element.hidden = !matchesQuery || !matchesFilter;
      if (!entry.element.hidden) visible += 1;
    });
    metrics.review.textContent = String(reviewCount);
    metrics.working.textContent = String(workingCount);
    metrics.pickup.textContent = String(pickupCount);
    status.textContent = ordersById.size
      ? `Showing ${visible} of ${ordersById.size} recent orders · refreshes automatically`
      : 'Your order queue refreshes automatically.';
    empty.hidden = ordersById.size > 0 && visible > 0;
    empty.querySelector('.empty-state-text').textContent = ordersById.size
      ? 'No orders match these filters. Try a different search or status.'
      : 'Your queue is clear. New customer orders will appear here.';
  };
  searchOrders.addEventListener('input', refreshOrderView);
  orderFilter.addEventListener('change', refreshOrderView);
  const orderToolbar = el('div', { className: 'order-toolbar' }, searchOrders, orderFilter);
  const ordersSection = el('section', { className: 'orders-section' },
    el('div', { className: 'orders-header' },
      el('div', {}, el('span', { className: 'eyebrow' }, 'LIVE QUEUE'), el('h2', {}, ownerInboxMode ? 'Incoming print requests' : 'Orders')),
      el('span', { className: 'queue-live' }, el('span', { 'aria-hidden': 'true' }), 'Live')),
    orderToolbar, status, empty, list);
  const printerStatus = el('p', { className: 'printer-status', 'aria-live': 'polite' });
  const printerList = el('div', { className: 'printer-list' });
  let syncingPrinters = false;
  const drawPrinters = printers => {
    printerList.replaceChildren(...printers.map(printer => {
      const name = typeof printer === 'string' ? printer : printer.name;
      const isDefault = typeof printer === 'object' && printer.isDefault;
      return el('span', { className: 'printer-chip' }, `${name}${isDefault ? ' · Default' : ''}`);
    }));
    if (!printers.length) printerList.append(el('span', { className: 'muted' }, 'No available printers found.'));
  };
  drawPrinters(Array.isArray(shop.printers) ? shop.printers : []);
  const updatePrinterStatus = async () => {
    if (!desktopAgent) {
      printerStatus.textContent = 'The Windows desktop app is required to detect printers and send approved jobs.';
      printerStatus.classList.add('offline');
      return;
    }
    if (syncingPrinters) return;
    syncingPrinters = true;
    try {
      const printers = await window.printDeskAgent.getPrinters();
      const available = printers.filter(printer => printer.available);
      const names = [...new Set(available.map(printer => printer.name))];
      const statusUnknown = available.some(printer => !Number.isFinite(printer.status));
      const printerStates = printers.slice(0, 4).map(printer =>
        `${printer.name}: ${Number.isFinite(printer.status) ? `0x${printer.status.toString(16).toUpperCase()}` : 'unknown status'}`
      ).join('; ');
      const seenAt = new Date().toISOString();
      const { error } = await db.from('shops')
        .update({ printers: names, printer_agent_seen_at: seenAt })
        .eq('id', shop.id);
      if (error) throw error;
      shop.printers = names;
      shop.printer_agent_seen_at = seenAt;
      drawPrinters(available);
      printerStatus.classList.toggle('offline', !available.length);
      printerStatus.textContent = available.length
        ? statusUnknown
          ? `${available.length} printer${available.length === 1 ? '' : 's'} detected. Windows does not report readiness here; confirm printer status in Windows Settings.`
          : `${available.length} printer${available.length === 1 ? '' : 's'} ready on this computer.`
        : printers.length
          ? `Windows listed printers, but none are ready (${printerStates}). Check their status in Windows Settings > Bluetooth & devices > Printers & scanners.`
          : 'Windows returned no printers. Check Windows Settings > Bluetooth & devices > Printers & scanners to confirm a printer is installed.';
    } catch (error) {
      console.error('Could not sync PrintDesk printers:', error);
      printerStatus.classList.add('offline');
      printerStatus.textContent = error.message || 'Could not check printers. Check the desktop app and try again.';
    } finally {
      syncingPrinters = false;
    }
  };
  if (desktopAgent) {
    updatePrinterStatus();
    setInterval(updatePrinterStatus, 45000);
    processApprovedJobs();
  } else {
    const fresh = shop.printer_agent_seen_at && Date.now() - Date.parse(shop.printer_agent_seen_at) < 120000;
    printerStatus.textContent = fresh
      ? 'Printer list last updated by the Windows desktop app.'
      : 'The Windows desktop app is offline. Customers cannot submit orders until it reconnects.';
    printerStatus.classList.toggle('offline', !fresh);
  }
  const dashboardHero = el('section', { className: 'dashboard-hero' },
    el('div', { className: 'dashboard-hero-copy' },
      el('span', { className: 'hero-kicker' }, 'YOUR SHOP, IN MOTION'),
      el('h1', {}, `Good to see you, ${shop.name}.`),
      el('p', {}, 'Stay on top of incoming files, pick the right printer, and keep every job moving.'),
      el('a', { className: 'hero-action', href: '#orders' }, 'View order queue', el('span', { 'aria-hidden': 'true' }, '↘'))),
    el('div', { className: 'hero-paper-stack', 'aria-hidden': 'true' },
      el('span', { className: 'paper-sheet paper-sheet-back' }),
      el('span', { className: 'paper-sheet paper-sheet-mid' }),
      el('span', { className: 'paper-sheet paper-sheet-front' }, el('i'), el('i'), el('i'))));
  const printerCard = el('section', { className: 'card printer-card' },
    el('div', { className: 'section-heading' },
      el('div', {}, el('span', { className: 'eyebrow' }, 'LOCAL PRINTING'), el('h2', {}, 'Available printers')),
      el('span', { className: 'printer-pulse', 'aria-hidden': 'true' })),
    printerStatus, printerList,
    el('p', { className: 'printer-help' }, 'Choose the printer for each order when you approve it. The shop computer sends approved jobs to that printer.'));
  const downloadCard = el('section', { className: 'card companion-download-card' },
    el('div', { className: 'download-icon', 'aria-hidden': 'true' }, '↓'),
    el('div', {}, el('h2', {}, 'Set up the shop computer'),
      el('p', {}, 'Install and open PrintDesk Companion on the Windows computer connected to your printers, then sign in with this shop account. Keep it running to report printers and receive approved jobs.')),
    el('a', { className: 'button-link', href: DESKTOP_DOWNLOAD_URL, download: true }, 'Download Windows companion'));
  const inboxHeader = el('section', { className: 'owner-inbox-header' },
    el('a', { className: 'dashboard-return', href: 'index.html' }, '← Shop dashboard & QR codes'),
    el('div', { className: 'owner-inbox-title' },
      el('img', { src: './bot.svg', alt: '', 'aria-hidden': 'true' }),
      el('div', {}, el('span', { className: 'eyebrow' }, 'PRINTDESK ASSISTANT'),
        el('h1', {}, `${shop.name} order inbox`),
        el('span', { className: 'inbox-presence' }, el('span', { 'aria-hidden': 'true' }), 'Watching for new orders'))));
  const inboxWelcome = el('div', { className: 'inbox-welcome' },
    el('img', { src: './bot.svg', alt: '', 'aria-hidden': 'true' }),
    el('div', { className: 'inbox-welcome-message' },
      el('strong', {}, 'I’m here to help manage your print queue.'),
      el('span', {}, 'When a request arrives, review the file and details, choose a printer, then approve or decline it.')));
  ordersSection.id = 'orders';
  if (ownerInboxMode) {
    $('main').classList.add('owner-inbox-page');
    ordersSection.classList.add('owner-inbox-orders');
    show(inboxHeader, inboxWelcome, printerCard, ordersSection);
  } else {
    show(
      dashboardHero,
      metricGrid,
      printerCard,
    ...(!desktopAgent ? [downloadCard] : []),
      ordersSection,
      el('section', { className: 'card qr-access' },
      el('div', { className: 'section-heading' },
        el('div', {}, el('span', { className: 'eyebrow' }, 'QUICK ACCESS'), el('h2', {}, 'Scan to open PrintDesk'))),
      el('div', { className: 'qr-grid' },
        el('article', { className: 'qr-panel' },
          el('h3', {}, 'Customer orders'),
          el('p', {}, 'Customers scan this code to submit a print request.'),
          ...(customerLink ? [customerQr, el('a', { href: customerLink }, customerLink),
            el('button', { disabled: true, onclick: () => {
              const canvas = customerQr.querySelector('canvas');
              if (canvas) el('a', { href: canvas.toDataURL(), download: shop.slug + '-customers-qr.png' }).click();
            } }, 'Loading QR code…')] : [])),
        el('article', { className: 'qr-panel owner-qr-panel' },
          el('h3', {}, 'Owner phone app'),
          el('p', {}, 'Scan to open your live order inbox. Use the dashboard link there to return to QR codes and shop settings.'),
          ...(ownerLink ? [ownerQr, el('a', { href: ownerLink }, ownerLink),
            el('button', { disabled: true, onclick: () => {
              const canvas = ownerQr.querySelector('canvas');
              if (canvas) el('a', { href: canvas.toDataURL(), download: shop.slug + '-owner-qr.png' }).click();
            } }, 'Loading QR code…')] : []))),
      ...(!customerLink || !ownerLink ? [
        ...(desktopAgent ? [(() => {
          const appUrl = el('input', {
            type: 'url',
            placeholder: 'https://your-site.example/',
            value: savedAppUrl,
            'aria-label': 'Deployed PrintDesk HTTPS base URL'
          });
          const note = el('p', { className: 'printer-help', 'aria-live': 'polite' },
            'Enter the deployed HTTPS base URL (include the trailing slash for a project subpath) to create the two QR codes.');
          const form = el('form', { className: 'app-url-form' }, appUrl,
            el('button', { type: 'submit' }, 'Save site URL and create QR codes'), note);
          form.onsubmit = event => {
            event.preventDefault();
            try {
              const parsed = new URL(appUrl.value.trim());
              if (parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(parsed.hostname))) {
                throw new Error('Use the deployed HTTPS URL so phones can open the PWAs securely.');
              }
              if (parsed.search || parsed.hash) throw new Error('Enter the site base URL without a query or fragment.');
              parsed.pathname = parsed.pathname.endsWith('/') ? parsed.pathname : `${parsed.pathname}/`;
              localStorage.setItem('printdeskAppUrl', parsed.href);
              location.reload();
            } catch (error) {
              note.textContent = error.message || 'Enter a valid site URL.';
            }
          };
          return form;
        })()] : [
          el('p', { className: 'printer-help' }, 'Set PUBLIC_APP_URL in config.js to your deployed HTTPS site before creating QR codes.')
        ])
      ] : [])),
    el('details', { className: 'card' }, el('summary', {}, 'Bot questions'), el('p', {}, 'One per line. For buttons: Question | choice, choice'), questions,
      el('button', { onclick: async () => { shop.questions = toList(questions.value); must(await db.from('shops').update({ questions: shop.questions }).eq('id', shop.id)); alert('Saved'); } }, 'Save')),
      list);
  }
  if (!ownerInboxMode && customerLink && ownerLink) {
    loadQRCode().then(QRCode => {
      new QRCode(customerQr, { text: customerLink, width: 220, height: 220 });
      new QRCode(ownerQr, { text: ownerLink, width: 220, height: 220 });
      document.querySelectorAll('.qr-panel button').forEach(button => {
        button.textContent = 'Download QR';
        button.disabled = false;
      });
    }).catch(error => {
      console.error('Could not load the PrintDesk QR-code library:', error);
      customerQr.textContent = 'QR code unavailable. Share the customer link above instead.';
      ownerQr.textContent = 'QR code unavailable. Open the owner link above on your phone.';
      document.querySelectorAll('.qr-panel button').forEach(button => button.remove());
    });
  }
  const onOrderRender = (order, element) => {
    const existing = ordersById.get(order.id);
    if (!existing) return;
    existing.element = element;
    existing.status = order.status;
    existing.printerName = order.printer_name;
    refreshOrderView();
  };
  if (!desktopAgent) {
    const refreshRemotePrinters = async () => {
      try {
        const { data, error } = await db.from('shops')
          .select('printers,printer_agent_seen_at')
          .eq('id', shop.id)
          .single();
        if (error) throw error;
        const previousNames = readyPrinterNames().join('\n');
        const previousSeenAt = shop.printer_agent_seen_at;
        shop.printers = Array.isArray(data.printers)
          ? [...new Set(data.printers.filter(name => typeof name === 'string' && name.trim()).map(name => name.trim()))]
          : [];
        shop.printer_agent_seen_at = data.printer_agent_seen_at;
        drawPrinters(shop.printers);
        const fresh = printerListIsFresh() && shop.printers.length > 0;
        printerStatus.classList.toggle('offline', !fresh);
        printerStatus.textContent = fresh
          ? `${shop.printers.length} printer${shop.printers.length === 1 ? '' : 's'} reported by the shop computer.`
          : 'No ready printers have checked in. Open PrintDesk Companion on the shop computer, sign in with this shop account, and confirm Windows lists a ready printer.';
        if (previousNames !== readyPrinterNames().join('\n') || previousSeenAt !== shop.printer_agent_seen_at) {
          ordersById.forEach(existing => {
            if (existing.order.status !== 'Received') return;
            const orderCard = card(existing.order, onOrderRender);
            existing.element.replaceWith(orderCard);
            existing.element = orderCard;
          });
          refreshOrderView();
        }
      } catch (error) {
        console.error('Could not refresh the owner PWA printer list:', error);
        printerStatus.classList.add('offline');
        printerStatus.textContent = error.message || 'Could not refresh the printer list.';
      }
    };
    refreshRemotePrinters();
    setInterval(refreshRemotePrinters, 30000);
  }
  (async function poll() {
    try {
      const { data, error } = await db.from('orders')
        .select('id,customer_name,phone,file_name,file_path,printer_name,status,answers,created_at')
        .eq('shop_id', shop.id)
        .order('created_at', { ascending: false })
        .limit(50);
      if (error) throw error;
      (data || []).reverse().forEach(o => {
        const existing = ordersById.get(o.id);
        if (!existing) {
          const orderCard = card(o, onOrderRender);
          ordersById.set(o.id, {
            order: o,
            element: orderCard,
            status: o.status,
            printerName: o.printer_name
          });
          list.append(orderCard);
        } else if (existing.status !== o.status || existing.printerName !== o.printer_name) {
          Object.assign(existing.order, o);
          const orderCard = card(existing.order, onOrderRender);
          existing.element.replaceWith(orderCard);
          existing.element = orderCard;
          existing.status = o.status;
          existing.printerName = o.printer_name;
        }
      });
      refreshOrderView();
    } catch (error) {
      console.error('Could not refresh PrintDesk orders:', error);
      status.textContent = 'Orders could not refresh. Check your connection and try again.';
    }
    setTimeout(poll, document.hidden ? 30000 : 10000);
  })();
}
async function start() {
  $('main').className = 'auth-page';
  show(el('div', { className: 'card auth-card loading-card' },
    el('span', { className: 'spinner', 'aria-hidden': 'true' }),
    el('span', {}, 'Loading your shop…')));
  try {
    const { data: sessionData, error: sessionError } = await db.auth.getSession();
    if (sessionError) throw sessionError;
    const session = sessionData.session;
    if (!session || session.user.is_anonymous) return login();
    const { data, error } = await db.from('shops')
      .select('id,name,slug,questions,printers,printer_agent_seen_at')
      .eq('owner', session.user.id).maybeSingle();
    if (error) throw error;
    shop = data;
  } catch (error) {
    show(el('div', { className: 'card auth-card error-card' },
      el('h2', {}, 'Could not connect'),
      el('p', {}, error.message || 'Check your connection and try again.'),
      el('button', { onclick: start }, 'Try again')));
    return;
  }
  shop ? dashboard() : createShop();
}
start();
