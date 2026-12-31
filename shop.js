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
  $('main').className = 'auth-page';
  let mode = 'login';
  const heading = el('h2', {}, '');
  const identifier = el('input', { type: 'text', placeholder: 'Email or username', autocomplete: 'username', required: true });
  const email = el('input', { type: 'email', placeholder: 'Email (optional)', autocomplete: 'email' });
  const username = el('input', { type: 'text', placeholder: 'Username (optional, 3-30 characters)', autocomplete: 'username', minLength: 3, maxLength: 30 });
  const pass = el('input', { type: 'password', placeholder: 'Password (6+ characters)', autocomplete: 'current-password', minLength: 6, required: true });
  const identifierField = el('label', { className: 'form-field', htmlFor: 'owner-identifier' },
    el('span', {}, 'Email or username'));
  identifier.id = 'owner-identifier';
  identifierField.append(identifier);
  const emailField = el('label', { className: 'form-field', htmlFor: 'owner-email' }, el('span', {}, 'Email address'));
  email.id = 'owner-email';
  emailField.append(email);
  const usernameField = el('label', { className: 'form-field', htmlFor: 'owner-username' }, el('span', {}, 'Username'));
  username.id = 'owner-username';
  usernameField.append(username);
  const passwordField = el('label', { className: 'form-field', htmlFor: 'owner-password' }, el('span', {}, 'Password'));
  pass.id = 'owner-password';
  passwordField.append(pass);
  const note = el('p', { className: 'auth-note', 'aria-live': 'polite' });
  const submit = el('button', { type: 'submit' }, '');
  const toggle = el('button', { type: 'button', className: 'alt' }, '');
  const form = el('form', { className: 'card auth-card' },
    heading,
    el('div', { className: 'auth-fields' }, identifierField, emailField, usernameField, passwordField),
    submit, toggle, note);

  const render = () => {
    const signingUp = mode === 'signup';
    heading.textContent = signingUp ? 'Create shop owner account' : 'Shop owner';
    identifier.hidden = signingUp;
    identifierField.hidden = signingUp;
    identifier.required = !signingUp;
    email.hidden = !signingUp;
    emailField.hidden = !signingUp;
    username.hidden = !signingUp;
    usernameField.hidden = !signingUp;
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
  show(form);
}
function createShop() {
  $('main').className = 'auth-page';
  const name = el('input', { placeholder: 'For example, City Print Shop', maxLength: 60 });
  show(el('div', { className: 'card auth-card' },
    el('h2', {}, 'Set up your shop'),
    el('p', { className: 'auth-form-copy' }, 'Choose the name customers will see when they place an order.'),
    el('label', { className: 'form-field', htmlFor: 'shop-name' }, el('span', {}, 'Business name'),
      Object.assign(name, { id: 'shop-name' })),
    el('button', { onclick: async () => {
    if (!name.value.trim()) {
      alert('Enter a business name.');
      return;
    }
    const slug = (name.value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'shop') + '-' + Math.random().toString(36).slice(2, 6);
    const { data, error } = await db.from('shops').insert({ name: name.value.trim(), slug }).select('*').single();
    if (error) {
      alert(error.message);
      return;
    }
    shop = data;
    shopOnboarding();
  } }, 'Create my shop')));
}

const supportedSheetSizes = ['A3', 'A4', 'A5', 'Letter', 'Legal'];

function shopOnboarding() {
  $('main').className = 'auth-page';
  $('main').style.width = 'min(100% - 32px, 760px)';
  const name = el('input', {
    id: 'onboarding-shop-name',
    value: shop.name || '',
    maxLength: 60,
    required: true
  });
  const currentSettings = shop.print_settings && typeof shop.print_settings === 'object'
    ? shop.print_settings
    : {};
  const selected = new Set(Object.keys(currentSettings));
  const logoInput = el('input', {
    type: 'file',
    accept: 'image/jpeg,image/png,image/webp'
  });
  logoInput.setAttribute('aria-label', 'Upload shop logo');
  const logoPreview = el('div', { className: 'shop-logo-preview' });
  let previewUrl = '';
  if (shop.logo_path) {
    const { data } = db.storage.from('shop-logos').getPublicUrl(shop.logo_path);
    logoPreview.append(el('img', { src: data.publicUrl, alt: `${shop.name} logo` }));
  } else {
    logoPreview.append(el('span', {}, 'Logo'));
  }
  logoInput.onchange = () => {
    const file = logoInput.files && logoInput.files[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      alert('Choose a logo smaller than 5 MB.');
      logoInput.value = '';
      return;
    }
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = URL.createObjectURL(file);
    logoPreview.replaceChildren(el('img', { src: previewUrl, alt: 'New shop logo preview' }));
  };
  const minutes = el('input', {
    type: 'number',
    min: '1',
    max: '240',
    step: '1',
    value: String(shop.minutes_per_order || 5),
    required: true
  });
  const sizeCards = [];
  const sizeGrid = el('div', { className: 'sheet-size-grid', role: 'group', 'aria-label': 'Available sheet sizes' });

  supportedSheetSizes.forEach(size => {
    const configured = currentSettings[size] || {};
    const bw = el('input', {
      type: 'number',
      min: '0',
      max: '999999',
      step: '0.01',
      value: configured.bw != null ? String(configured.bw) : '',
      placeholder: '0.00',
      required: true
    });
    const color = el('input', {
      type: 'number',
      min: '0',
      max: '999999',
      step: '0.01',
      value: configured.color != null ? String(configured.color) : '',
      placeholder: '0.00',
      required: true
    });
    const priceFields = el('div', { className: 'sheet-price-fields' },
      el('label', { className: 'form-field' }, el('span', {}, 'Black & white'),
        bw),
      el('label', { className: 'form-field' }, el('span', {}, 'Colour'),
        color));
    const checkbox = el('input', { type: 'checkbox', checked: selected.has(size) });
    checkbox.setAttribute('aria-label', `Print ${size} sheets`);
    const card = el('article', { className: `sheet-size-card${selected.has(size) ? ' selected' : ''}` },
      el('label', { className: 'sheet-size-heading' },
        checkbox,
        el('strong', {}, size),
        el('span', {}, 'Sheet')),
      priceFields);
    if (!selected.has(size)) priceFields.hidden = true;
    checkbox.onchange = () => {
      card.classList.toggle('selected', checkbox.checked);
      priceFields.hidden = !checkbox.checked;
      bw.required = checkbox.checked;
      color.required = checkbox.checked;
    };
    bw.required = checkbox.checked;
    color.required = checkbox.checked;
    sizeCards.push({ size, checkbox, bw, color });
    sizeGrid.append(card);
  });

  const note = el('p', { className: 'auth-note', 'aria-live': 'polite' });
  const form = el('form', { className: 'card shop-onboarding-card' },
    el('div', { className: 'onboarding-heading' },
      el('span', { className: 'eyebrow' }, 'SHOP SETUP'),
      el('h2', {}, 'Prepare your print menu'),
      el('p', {}, 'Choose the sheet sizes you print and set the price for each option.')),
    el('div', { className: 'shop-profile-fields' },
      el('label', { className: 'form-field', htmlFor: 'onboarding-shop-name' }, el('span', {}, 'Shop name'), name),
      el('div', { className: 'shop-logo-field' },
        el('span', {}, 'Shop logo'),
        el('div', { className: 'shop-logo-upload' }, logoPreview, logoInput))),
    el('div', { className: 'section-heading' },
      el('div', {}, el('span', { className: 'eyebrow' }, 'PRICES'), el('h3', {}, 'Available sheet sizes'))),
    sizeGrid,
    el('label', { className: 'form-field queue-time-field' },
      el('span', {}, 'Average minutes per order'),
      minutes,
      el('small', {}, 'Used to estimate how long a new order will wait in the queue.')),
    el('button', { type: 'submit' }, 'Save setup'),
    note);

  form.onsubmit = async event => {
    event.preventDefault();
    const submit = form.querySelector('button[type="submit"]');
    note.textContent = '';
    const activeSizes = sizeCards.filter(item => item.checkbox.checked);
    if (!name.value.trim()) {
      note.textContent = 'Enter a shop name.';
      name.focus();
      return;
    }
    if (!activeSizes.length) {
      note.textContent = 'Select at least one sheet size.';
      return;
    }
    for (const item of activeSizes) {
      if (item.bw.value === '' || item.color.value === '') {
        note.textContent = `Enter black & white and colour prices for ${item.size}.`;
        return;
      }
    }
    submit.disabled = true;
    submit.textContent = 'Saving setup…';
    try {
      let logoPath = shop.logo_path || null;
      const file = logoInput.files && logoInput.files[0];
      if (file) {
        const extension = file.type === 'image/png' ? 'png'
          : file.type === 'image/webp' ? 'webp' : 'jpg';
        logoPath = `${shop.id}/logo.${extension}`;
        const { error: uploadError } = await db.storage.from('shop-logos').upload(logoPath, file, {
          upsert: true,
          contentType: file.type
        });
        if (uploadError) throw uploadError;
      }
      const printSettings = {};
      activeSizes.forEach(item => {
        printSettings[item.size] = {
          bw: Number(item.bw.value),
          color: Number(item.color.value)
        };
      });
      const minutesPerOrder = Number(minutes.value);
      if (!Number.isInteger(minutesPerOrder) || minutesPerOrder < 1 || minutesPerOrder > 240) {
        throw new Error('Enter between 1 and 240 minutes per order.');
      }
      const questions = [
        { q: 'What size?', options: activeSizes.map(item => item.size) },
        { q: 'Colour or black and white?', options: ['Colour', 'Black and white'] },
        { q: 'How many copies?', options: [] }
      ];
      const { data, error } = await db.from('shops').update({
        name: name.value.trim(),
        logo_path: logoPath,
        print_settings: printSettings,
        minutes_per_order: minutesPerOrder,
        questions,
        onboarding_completed: true
      }).eq('id', shop.id).select('*').single();
      if (error) throw error;
      shop = data;
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      dashboard();
    } catch (error) {
      console.error('Could not save the PrintDesk shop setup:', error);
      note.textContent = error.message || 'Could not save the setup. Try again.';
      submit.disabled = false;
      submit.textContent = 'Save setup';
    }
  };

  show(form);
}
// one question per line:  Question | option, option
const toText = qs => qs.map(q => q.q + (q.options.length ? ' | ' + q.options.join(', ') : '')).join('\n');
const toList = text => text.split('\n').filter(l => l.trim()).map(l => {
  const [q, opts = ''] = l.split('|');
  return { q: q.trim(), options: opts.split(',').map(s => s.trim()).filter(Boolean) };
});

function printOptions(order) {
  if (order.print_item) {
    const item = order.print_item;
    return {
      pageSize: item.size || 'A4',
      copies: Number(item.copies) || 1,
      color: item.color !== 'bw',
      pages: item.pages || ''
    };
  }
  const answers = Array.isArray(order.answers) ? order.answers : [];
  const answerFor = pattern => answers.find(item => pattern.test(item.q || ''))?.a || '';
  const requestedSize = answerFor(/paper|page|size/i);
  const configuredSizes = Object.keys(shop.print_settings || {});
  const allowedSizes = configuredSizes.length
    ? configuredSizes
    : ['A3', 'A4', 'A5', 'Letter', 'Legal'];
  const pageSize = allowedSizes.find(size =>
    requestedSize.toLowerCase().includes(size.toLowerCase())) || (requestedSize ? '' : allowedSizes[0]);
  if (!pageSize) throw new Error(`Choose one of this shop's available sizes: ${allowedSizes.join(', ')}.`);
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

const localOrderFiles = new Map();

async function printFile(order) {
  const { data: blob, error } = await db.storage.from('files').download(order.file_path);
  if (error) throw error;
  if (/\.(?:xls[x]?|pptx?|rtf|txt)$/i.test(order.file_path)) {
    const url = URL.createObjectURL(blob);
    el('a', { href: url, download: order.file_name }).click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    return { manual: true };
  }
  if (/\.docx?$/i.test(order.file_path)) {
    if (window.printDeskAgent && window.printDeskAgent.isDesktop) {
      const saved = await window.printDeskAgent.saveOrderFile({
        orderId: order.id,
        base64: await blobBase64(blob),
        mimeType: /\.docx$/i.test(order.file_path)
          ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
          : 'application/msword',
        fileName: order.file_name
      });
      localOrderFiles.set(order.id, saved.downloadPath);
      return { manual: true, downloadPath: saved.downloadPath };
    }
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
  const result = await window.printDeskAgent.printFile({
    orderId: order.id,
    base64: await blobBase64(blob),
    mimeType,
    fileName: order.file_name,
    printerName: order.printer_name,
    pages: order.print_item?.pages || '',
    ...printOptions(order)
  });
  if (result && result.downloadPath) localOrderFiles.set(order.id, result.downloadPath);
  return result;
}
function makeChatIcon() {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const outline = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  outline.setAttribute('d', 'M20 11.5a7.5 7.5 0 0 1-7.5 7.5H6l-3 2 1-4.1A7.5 7.5 0 1 1 20 11.5Z');
  outline.setAttribute('fill', 'none');
  outline.setAttribute('stroke', 'currentColor');
  outline.setAttribute('stroke-width', '1.8');
  outline.setAttribute('stroke-linecap', 'round');
  outline.setAttribute('stroke-linejoin', 'round');
  svg.append(outline);
  return svg;
}

function createOwnerThreadPanel(shopName, ownerId, onClose) {
  const panel = el('section', { className: 'order-chat-panel', 'aria-labelledby': 'order-chat-title', hidden: true });
  const title = el('h2', { id: 'order-chat-title' });
  const orderDetails = el('p', { className: 'order-chat-details' });
  const messages = el('div', { className: 'order-chat-messages', role: 'log', 'aria-live': 'polite' });
  const feedback = el('p', { className: 'order-chat-feedback', 'aria-live': 'polite' });
  const input = el('input', { type: 'text', maxLength: 2000, placeholder: 'Message the customer', 'aria-label': 'Message the customer' });
  const form = el('form', { className: 'order-chat-compose' }, input, el('button', {}, 'Send'));
  const close = el('button', {
    type: 'button',
    className: 'order-chat-close alt',
    'aria-label': 'Close conversation',
    onclick: onClose
  }, 'Back to orders');
  panel.setAttribute('aria-labelledby', title.id);
  close.setAttribute('aria-label', 'Back to orders');
  messages.setAttribute('role', 'log');
  messages.setAttribute('aria-live', 'polite');
  feedback.setAttribute('aria-live', 'polite');
  input.setAttribute('aria-label', 'Message the customer');
  let activeOrder;
  let refreshTimer;
  let refreshing = false;
  let seenMessages = new Set();

  panel.append(
    el('header', { className: 'order-chat-header' },
      el('div', {}, title, orderDetails),
      close),
    messages,
    feedback,
    form
  );
  const renderMessage = message => {
    if (seenMessages.has(message.id)) return false;
    seenMessages.add(message.id);
    messages.querySelector('.order-chat-empty')?.remove();
    const sentByOwner = message.sender_id === ownerId;
    messages.append(el('article', { className: `order-chat-message${sentByOwner ? ' sent' : ''}` },
      el('span', { className: 'order-chat-sender' }, sentByOwner ? 'You' : activeOrder.customer_name),
      el('p', {}, message.body),
      el('time', {}, new Date(message.created_at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }))));
    return true;
  };

  const refresh = async () => {
    if (!activeOrder || panel.hidden || refreshing) return;
    const threadOrder = activeOrder;
    refreshing = true;
    try {
      const { data, error } = await db.from('order_messages')
        .select('id,sender_id,body,created_at')
        .eq('order_id', threadOrder.id)
        .order('created_at', { ascending: true })
        .limit(100);
      if (error) throw error;
      if (activeOrder !== threadOrder) return;
      const newMessages = (data || []).reduce((count, message) => count + (renderMessage(message) ? 1 : 0), 0);
      if (!messages.children.length) {
        messages.append(el('p', { className: 'order-chat-empty' }, 'This conversation is ready. Send a message to the customer.'));
      } else {
        messages.querySelector('.order-chat-empty')?.remove();
      }
      if (newMessages) messages.scrollTop = messages.scrollHeight;
      feedback.textContent = '';
    } catch (error) {
      console.error(`Could not load the PrintDesk conversation for order ${threadOrder.id}:`, error);
      feedback.textContent = error.message || 'Could not load this conversation.';
    } finally {
      refreshing = false;
      if (activeOrder && !panel.hidden) refreshTimer = setTimeout(refresh, document.hidden ? 15000 : 6000);
    }
  };

  form.onsubmit = async event => {
    event.preventDefault();
    const body = input.value.trim();
    if (!body || !activeOrder) return input.focus();
    const threadOrder = activeOrder;
    const submit = form.querySelector('button');
    submit.disabled = true;
    feedback.textContent = '';
    try {
      const { data, error } = await db.from('order_messages')
        .insert({ order_id: threadOrder.id, body })
        .select('id,sender_id,body,created_at')
        .single();
      if (error) throw error;
      if (!data) throw new Error('The message was not returned after sending.');
      if (activeOrder !== threadOrder) return;
      renderMessage(data);
      messages.scrollTop = messages.scrollHeight;
      input.value = '';
    } catch (error) {
      console.error(`Could not send a PrintDesk message for order ${threadOrder.id}:`, error);
      feedback.textContent = error.message || 'Message could not be sent. Try again.';
    } finally {
      submit.disabled = false;
      input.focus();
    }
  };

  return {
    element: panel,
    open(order) {
      activeOrder = order;
      seenMessages = new Set();
      messages.replaceChildren();
      title.textContent = `Chat with ${order.customer_name}`;
      orderDetails.textContent = `${order.file_name} · ${order.phone} · ${shopName}`;
      feedback.textContent = '';
      panel.hidden = false;
      clearTimeout(refreshTimer);
      refresh();
      input.focus();
    },
    close() {
      activeOrder = null;
      clearTimeout(refreshTimer);
      panel.hidden = true;
    }
  };
}

function card(o, onRender = () => {}, openConversation = () => {}) {
  const updateOrder = async (values, expectedStatus = o.status) => {
    let update = db.from('orders').update(values).eq('id', o.id);
    if (expectedStatus) update = update.eq('status', expectedStatus);
    const { data, error } = await update.select('id').maybeSingle();
    if (error) throw error;
    if (!data) throw new Error('This order has already been updated. Refresh the order list.');
    Object.assign(o, values);
    const updatedCard = card(o, onRender, openConversation);
    box.replaceWith(updatedCard);
    onRender(o, updatedCard);
  };
  const done = ['Ready for pickup', 'Declined'].includes(o.status);
  const canApprove = o.status === 'Received';
  const isWordFile = /\.docx?$/i.test(o.file_path);
  const desktopAgent = Boolean(window.printDeskAgent && window.printDeskAgent.isDesktop);
  const localFilePath = localOrderFiles.get(o.id)
    || (desktopAgent && ['Sent to printer', 'Manual print required'].includes(o.status)
      ? `PrintDesk\\Orders\\${o.id}`
      : '');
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
    await updateOrder({ status, print_error: null });
    const filePaths = Array.isArray(o.print_items) && o.print_items.length
      ? [...new Set(o.print_items.map(item => item.file_path).filter(Boolean))]
      : [o.file_path];
    const { error } = await db.storage.from('files').remove(filePaths);
    if (error) throw error;
  };
  const feedback = el('p', { className: 'order-feedback', 'aria-live': 'polite' });
  const extension = (o.file_name.split('.').pop() || 'FILE').slice(0, 4).toUpperCase();
  const orderInfo = el('div', { className: 'order-file-name' }, o.file_name);
  const printItems = Array.isArray(o.print_items) ? o.print_items : [];
  const box = el('div', { className: 'card order-card' },
    el('div', { className: 'order-card-heading' },
      el('span', { className: 'file-type-mark', 'aria-hidden': 'true' }, extension),
      el('div', { className: 'order-card-title' }, orderInfo,
        el('span', { className: 'order-customer' }, `${o.customer_name} · ${o.phone}`)),
      el('span', { className: `status-pill status-${statusClass}` }, o.status),
      el('button', {
        type: 'button',
        className: 'order-chat-button',
        'aria-label': `Open chat with ${o.customer_name} about ${o.file_name}`,
        onclick: () => openConversation(o)
      }, makeChatIcon(), el('span', {}, 'Chat'))),
    el('div', { className: 'order-printer' }, `Printer: ${o.printer_name || 'Choose a printer before approving'}`),
    ...(printItems.length ? [
      el('div', { className: 'order-document-list' },
        ...printItems.map(item => el('div', { className: 'order-document-item' },
          el('strong', {}, item.file_name),
          el('span', {}, `${item.size || 'A4'} · ${item.copies || 1} copy${Number(item.copies) === 1 ? '' : 'ies'} · ${item.color === 'bw' ? 'Black & white' : 'Colour'}${item.pages ? ` · Pages ${item.pages}` : ''}`))))
    ] : []),
    ...(Number(o.estimated_total) > 0
      ? [el('div', { className: 'order-estimated-total' }, `Estimated total: ${Number(o.estimated_total).toFixed(2)}`)]
      : []),
    ...o.answers.map(a => el('div', { className: 'msg me' }, `${a.q} ${a.a}`)),
    ...(o.print_error ? [el('p', { className: 'order-print-error', role: 'alert' }, `Print failed: ${o.print_error}`)] : []),
    ...(localFilePath ? [el('p', { className: 'order-local-file' }, `Local copy saved: Downloads\\${localFilePath}`)] : []),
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
              await updateOrder({ printer_name: printerName, status: 'Approved', print_error: null }, 'Received');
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
            const saved = await printFile(o);
            feedback.textContent = saved.downloadPath
              ? `Downloaded to Downloads\\${saved.downloadPath}. Open the file in Word to print it.`
              : 'File downloaded.';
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
      .select('id,customer_name,phone,file_name,file_path,printer_name,status,answers,print_items,created_at')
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
        const printItems = Array.isArray(order.print_items) && order.print_items.length
          ? order.print_items
          : [{ file_path: order.file_path, file_name: order.file_name }];
        result = { manual: false };
        for (const item of printItems) {
          const itemResult = await printFile({
            ...order,
            file_path: item.file_path,
            file_name: item.file_name,
            print_item: item
          });
          if (itemResult && itemResult.manual) result.manual = true;
        }
      } catch (printError) {
        console.error(`Could not print PrintDesk order ${order.id}:`, printError);
        const { error: resetError } = await db.from('orders')
          .update({ status: 'Received', print_error: String(printError.message || printError).slice(0, 500) })
          .eq('id', order.id)
          .eq('status', 'Printing');
        if (resetError) console.error('Could not restore the failed PrintDesk order:', resetError);
        continue;
      }

      const status = result && result.manual ? 'Manual print required' : 'Sent to printer';
      const { error: completeError } = await db.from('orders')
        .update({ status, print_error: null })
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
  $('main').style.width = '';
  $('title').textContent = shop.name;
  const legacyInboxMode = new URLSearchParams(location.search).get('view') === 'orders';
  const desktopAgent = Boolean(window.printDeskAgent && window.printDeskAgent.isDesktop);
  let routeTo = () => {};
  let clearOrderSelection = () => {};
  let openOrderConversation = () => {};
  const threadPanel = createOwnerThreadPanel(shop.name, shop.owner, () => clearOrderSelection());
  const notificationButton = el('button', { type: 'button', className: 'order-notification-enable' }, 'Enable alerts');
  const notificationStatus = el('span', { className: 'order-notification-status', 'aria-live': 'polite' });
  if (desktopAgent && window.printDeskAgent.notifyOrder) {
    notificationButton.textContent = 'Windows alerts on';
    notificationButton.disabled = true;
    notificationStatus.textContent = 'Windows will notify you about new orders while PrintDesk is running.';
  } else if (!('Notification' in window)) notificationButton.hidden = true;
  else if (Notification.permission === 'granted') {
    notificationButton.textContent = 'Alerts enabled';
    notificationStatus.textContent = 'New orders can notify this device.';
  }
  notificationButton.onclick = async () => {
    try {
      const permission = await Notification.requestPermission();
      notificationButton.textContent = permission === 'granted' ? 'Alerts enabled' : 'Allow alerts in browser settings';
      notificationStatus.textContent = permission === 'granted'
        ? 'New orders can notify this device.'
        : 'In-app order alerts will still appear while this page is open.';
    } catch (error) {
      console.error('Could not enable PrintDesk notifications:', error);
      notificationStatus.textContent = error.message || 'Could not enable notifications.';
    }
  };
  const alertTitle = el('strong', {});
  const alertDetails = el('span', {});
  const alertOpenButton = el('button', { type: 'button', className: 'order-alert-open' }, makeChatIcon(), 'Open order chat');
  const alertDismissButton = el('button', {
    type: 'button',
    className: 'order-alert-dismiss',
    'aria-label': 'Dismiss new order alert',
    onclick: () => { orderAlert.hidden = true; }
  }, '×');
  const orderAlert = el('aside', { className: 'new-order-alert', role: 'alert', 'aria-live': 'assertive', hidden: true },
    el('span', { className: 'order-alert-icon', 'aria-hidden': 'true' }, makeChatIcon()),
    el('div', { className: 'order-alert-copy' }, alertTitle, alertDetails),
    alertOpenButton,
    alertDismissButton);
  let latestAlertOrder;
  alertOpenButton.onclick = () => {
    if (!latestAlertOrder) return;
    orderAlert.hidden = true;
    openOrderConversation(latestAlertOrder);
  };
  document.body.append(orderAlert);
  const notifyNewOrder = (order, count = 1) => {
    latestAlertOrder = order;
    alertTitle.textContent = count > 1 ? `${count} new print orders` : `New order from ${order.customer_name}`;
    alertDetails.textContent = count > 1
      ? `Latest: ${order.customer_name} · ${order.file_name}`
      : `${order.file_name} · ${order.phone}`;
    orderAlert.hidden = false;
    if (desktopAgent && window.printDeskAgent.notifyOrder) {
      window.printDeskAgent.notifyOrder({
        id: order.id,
        shopName: shop.name,
        customerName: count > 1 ? `${count} new orders` : order.customer_name,
        fileName: count > 1 ? `Latest: ${order.file_name}` : order.file_name
      }).catch(error => {
        console.error('Could not show a Windows PrintDesk order notification:', error);
      });
    } else if ('Notification' in window && Notification.permission === 'granted') {
      try {
        const systemNotification = new Notification(`New order · ${shop.name}`, {
          body: count > 1
            ? `${count} new orders. Latest: ${order.customer_name} sent ${order.file_name}`
            : `${order.customer_name} sent ${order.file_name}`,
          icon: './icon-192.png',
          tag: `printdesk-order-${order.id}`
        });
        systemNotification.onclick = () => {
          window.focus();
          openOrderConversation(order);
        };
      } catch (error) {
        console.error('Could not show a PrintDesk system notification:', error);
      }
    }
  };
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
      ownerLink = new URL('index.html#orders', baseUrl).href;
    } catch (error) {
      console.error('The configured PrintDesk app URL is invalid:', error);
    }
  }
  const customerQr = el('div', { className: 'qr-code', id: 'customer-qr' });
  const ownerQr = el('div', { className: 'qr-code', id: 'owner-qr' });
  const questions = el('textarea', { rows: 6, value: toText(shop.questions) });
  const ordersById = new Map();
  let selectedOrderId = '';
  let initialOrderLoadComplete = false;
  const list = el('div', { className: 'conversation-list', 'aria-label': 'Customer orders' });
  list.setAttribute('aria-label', 'Customer orders');
  const status = el('p', { className: 'orders-status', 'aria-live': 'polite' }, 'Loading your order queue…');
  const empty = el('div', { className: 'card empty-state' },
    el('img', { className: 'empty-bot-avatar', src: './bot.svg', alt: '', 'aria-hidden': 'true' }),
    el('span', { className: 'empty-state-text' }, 'Your queue is clear. New customer orders will appear here.'));
  list.append(empty);
  const selectedOrderCard = el('div', { className: 'selected-order-card', hidden: true });
  const conversationPlaceholder = el('div', { className: 'conversation-placeholder' },
    el('span', { className: 'conversation-placeholder-icon', 'aria-hidden': 'true' }, '↗'),
    el('strong', {}, 'Select an order'),
    el('span', {}, 'Choose a customer from the list to review their print request and conversation.'));
  const conversationPane = el('div', { className: 'conversation-detail' },
    selectedOrderCard, conversationPlaceholder, threadPanel.element);
  const conversationListPane = el('section', { className: 'conversation-list-pane', 'aria-label': 'Order conversations' },
    el('h3', {}, 'Recent orders'), list);
  conversationListPane.setAttribute('aria-label', 'Order conversations');
  const queueLayout = el('div', { className: 'queue-conversations' },
    conversationListPane, conversationPane);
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
  const conversationItem = entry => {
    const order = entry.order;
    const statusClass = {
      'Received': 'review',
      'Approved': 'working',
      'Printing': 'working',
      'Sent to printer': 'printed',
      'Manual print required': 'printed',
      'Ready for pickup': 'ready',
      'Declined': 'declined'
    }[order.status] || 'review';
    const time = new Date(order.created_at);
    const timeLabel = Number.isNaN(time.getTime())
      ? ''
      : time.toLocaleDateString([], { month: 'short', day: 'numeric' });
    const item = el('button', {
      type: 'button',
      className: 'conversation-item',
      'aria-pressed': String(order.id === selectedOrderId),
      onclick: () => selectOrder(order.id)
    },
    el('span', { className: 'conversation-avatar', 'aria-hidden': 'true' },
      (order.customer_name || '?').trim().slice(0, 1).toUpperCase()),
    el('span', { className: 'conversation-item-copy' },
      el('span', { className: 'conversation-item-heading' },
        el('strong', {}, order.customer_name || 'Customer'),
        el('time', {}, timeLabel)),
      el('span', { className: 'conversation-item-preview' }, order.file_name || 'Print request'),
      el('span', { className: `conversation-item-status status-${statusClass}` }, order.status)));
    item.setAttribute('aria-pressed', String(order.id === selectedOrderId));
    item.classList.toggle('selected', order.id === selectedOrderId);
    item.hidden = entry.hiddenByFilter;
    return item;
  };
  const refreshConversationItem = entry => {
    const item = conversationItem(entry);
    if (entry.listItem && entry.listItem.isConnected) entry.listItem.replaceWith(item);
    else list.append(item);
    entry.listItem = item;
  };
  const selectOrder = orderId => {
    const entry = ordersById.get(orderId);
    if (!entry) return;
    selectedOrderId = orderId;
    queueLayout.classList.add('has-selection');
    list.querySelectorAll('.conversation-item').forEach(item => {
      const selected = item === entry.listItem;
      item.classList.toggle('selected', selected);
      item.setAttribute('aria-pressed', String(selected));
    });
    selectedOrderCard.replaceChildren(entry.element);
    selectedOrderCard.hidden = false;
    conversationPlaceholder.hidden = true;
    threadPanel.open(entry.order);
  };
  clearOrderSelection = () => {
    selectedOrderId = '';
    threadPanel.close();
    selectedOrderCard.replaceChildren();
    selectedOrderCard.hidden = true;
    conversationPlaceholder.hidden = false;
    queueLayout.classList.remove('has-selection');
    list.querySelectorAll('.conversation-item').forEach(item => {
      item.classList.remove('selected');
      item.setAttribute('aria-pressed', 'false');
    });
  };
  openOrderConversation = order => {
    routeTo('orders');
    selectOrder(order.id);
  };
  if (desktopAgent && window.printDeskAgent.onOpenOrderChat) {
    window.printDeskAgent.onOpenOrderChat(orderId => {
      const entry = ordersById.get(orderId);
      if (entry) openOrderConversation(entry.order);
    });
  }
  const metrics = {
    review: el('strong', {}, '0'),
    working: el('strong', {}, '0'),
    pickup: el('strong', {}, '0'),
    queue: el('strong', {}, '0'),
    wait: el('strong', {}, '0 min')
  };
  const metricCard = (key, label, note) => el('article', { className: `metric-card metric-${key}` },
    el('span', { className: 'metric-label' }, label),
    metrics[key],
    el('span', { className: 'metric-note' }, note));
  const metricGrid = el('section', { className: 'metric-grid', 'aria-label': 'Order overview' },
    metricCard('review', 'Needs review', 'Waiting for your approval'),
    metricCard('working', 'In progress', 'Approved or printing now'),
    metricCard('pickup', 'Ready for pickup', 'Finished orders'),
    metricCard('queue', 'In the queue', 'Waiting or being processed'),
    metricCard('wait', 'Estimated wait', 'Based on the shop average'));
  const refreshOrderView = () => {
    const query = searchOrders.value.trim().toLowerCase();
    const filter = orderFilter.value;
    let visible = 0;
    let reviewCount = 0;
    let workingCount = 0;
    let pickupCount = 0;
    let queueCount = 0;
    ordersById.forEach(entry => {
      const order = entry.order;
      if (order.status === 'Received') reviewCount += 1;
      if (['Approved', 'Printing'].includes(order.status)) workingCount += 1;
      if (order.status === 'Ready for pickup') pickupCount += 1;
      if (['Received', 'Approved', 'Printing', 'Sent to printer'].includes(order.status)) queueCount += 1;
      const category = order.status === 'Received' ? 'review'
        : ['Approved', 'Printing'].includes(order.status) ? 'working'
          : order.status === 'Ready for pickup' ? 'pickup'
            : ['Declined', 'Sent to printer', 'Manual print required'].includes(order.status) ? 'closed' : 'other';
      const matchesQuery = !query
        || [order.customer_name, order.phone, order.file_name, order.printer_name]
          .some(value => typeof value === 'string' && value.toLowerCase().includes(query));
      const matchesFilter = filter === 'all' || filter === category;
      entry.hiddenByFilter = !matchesQuery || !matchesFilter;
      entry.listItem.hidden = entry.hiddenByFilter;
      if (!entry.hiddenByFilter) visible += 1;
    });
    metrics.review.textContent = String(reviewCount);
    metrics.working.textContent = String(workingCount);
    metrics.pickup.textContent = String(pickupCount);
    metrics.queue.textContent = String(queueCount);
    const averageMinutes = Number(shop.minutes_per_order) || 5;
    metrics.wait.textContent = queueCount ? `${Math.max(averageMinutes, queueCount * averageMinutes)} min` : 'No wait';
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
  const orderHeaderActions = el('div', { className: 'order-header-actions' },
    notificationButton,
    el('span', { className: 'queue-live' }, el('span', { 'aria-hidden': 'true' }), 'Live'));
  const ordersSection = el('section', { className: 'orders-section' },
    el('div', { className: 'orders-header' },
      el('div', {}, el('span', { className: 'eyebrow' }, 'LIVE QUEUE'), el('h2', {}, 'Order queue')),
      orderHeaderActions),
    notificationStatus,
    orderToolbar, status, queueLayout);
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
  const dashboardHero = el('section', { className: 'dashboard-hero', id: 'overview' },
    el('div', { className: 'dashboard-hero-copy' },
      el('span', { className: 'hero-kicker' }, 'YOUR SHOP, IN MOTION'),
      el('h1', {}, `Good to see you, ${shop.name}.`),
      el('p', {}, 'Stay on top of incoming files, pick the right printer, and keep every job moving.'),
      el('a', { className: 'hero-action', href: '#orders' }, 'View order queue', el('span', { 'aria-hidden': 'true' }, '↘'))),
    el('div', { className: 'hero-paper-stack', 'aria-hidden': 'true' },
      el('span', { className: 'paper-sheet paper-sheet-back' }),
      el('span', { className: 'paper-sheet paper-sheet-mid' }),
      el('span', { className: 'paper-sheet paper-sheet-front' }, el('i'), el('i'), el('i'))));
  const printerCard = el('section', { className: 'card printer-card', id: 'printers' },
    el('div', { className: 'section-heading' },
      el('div', {}, el('span', { className: 'eyebrow' }, 'LOCAL PRINTING'), el('h2', {}, 'Available printers')),
      el('span', { className: 'printer-pulse', 'aria-hidden': 'true' })),
    printerStatus, printerList,
    el('p', { className: 'printer-help' }, 'Choose the printer for each order when you approve it. The shop computer sends approved jobs to that printer.'));
  let shopLogoUrl = '';
  if (shop.logo_path) {
    const { data } = db.storage.from('shop-logos').getPublicUrl(shop.logo_path);
    shopLogoUrl = data.publicUrl;
  }
  const settingsCard = el('section', { className: 'card shop-settings-card', id: 'shop-settings' },
    el('div', { className: 'shop-settings-profile' },
      shopLogoUrl
        ? el('img', { className: 'shop-settings-logo', src: shopLogoUrl, alt: `${shop.name} logo` })
        : el('span', { className: 'shop-settings-logo shop-settings-logo-empty' }, shop.name.slice(0, 1).toUpperCase()),
      el('div', {},
        el('span', { className: 'eyebrow' }, 'SHOP PROFILE'),
        el('h2', {}, shop.name),
        el('p', {}, `${Object.keys(shop.print_settings || {}).length} sheet size${Object.keys(shop.print_settings || {}).length === 1 ? '' : 's'} configured · ${shop.minutes_per_order || 5} min average`))),
    el('div', { className: 'shop-settings-sizes' },
      ...Object.entries(shop.print_settings || {}).map(([size, prices]) =>
        el('span', { className: 'settings-size-chip' }, `${size} · B&W ${prices.bw} · Colour ${prices.color}`))),
    el('button', { type: 'button', className: 'alt', onclick: shopOnboarding }, 'Edit shop setup'));
  const downloadCard = el('section', { className: 'card companion-download-card' },
    el('div', { className: 'download-icon', 'aria-hidden': 'true' }, '↓'),
    el('div', {}, el('h2', {}, 'Set up the shop computer'),
      el('p', {}, 'Install and open PrintDesk Companion on the Windows computer connected to your printers, then sign in with this shop account. Keep it running to report printers and receive approved jobs.')),
    el('a', { className: 'button-link', href: DESKTOP_DOWNLOAD_URL, download: true }, 'Download Windows companion'));
  const qrAccess = el('section', { className: 'card qr-access', id: 'qr-access' },
    el('div', { className: 'section-heading' },
      el('div', {}, el('span', { className: 'eyebrow' }, 'QUICK ACCESS'), el('h2', {}, 'Customer links & QR codes'))),
    el('div', { className: 'qr-grid' },
      el('article', { className: 'qr-panel' },
        el('h3', {}, 'Customer orders'),
        el('p', {}, 'Share this link or QR code so customers can send print requests to your shop.'),
        ...(customerLink ? [customerQr, el('a', { href: customerLink }, customerLink),
          el('button', { disabled: true, onclick: () => {
            const canvas = customerQr.querySelector('canvas');
            if (canvas) el('a', { href: canvas.toDataURL(), download: shop.slug + '-customers-qr.png' }).click();
          } }, 'Loading QR code…')] : [])),
      el('article', { className: 'qr-panel owner-qr-panel' },
        el('h3', {}, 'Owner order queue'),
        el('p', {}, 'Open your live order queue on a phone or another device.'),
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
    ] : []));
  const questionsSection = el('details', { className: 'card' },
    el('summary', {}, 'Customer order questions'),
    el('p', {}, 'One per line. For buttons: Question | choice, choice'),
    questions,
    el('button', { onclick: async () => {
      try {
        const nextQuestions = toList(questions.value);
        const { error } = await db.from('shops').update({ questions: nextQuestions }).eq('id', shop.id);
        if (error) throw error;
        shop.questions = nextQuestions;
        alert('Order questions saved.');
      } catch (error) {
        console.error('Could not save PrintDesk order questions:', error);
        alert(error.message || 'Could not save order questions.');
      }
    } }, 'Save questions'));
  const page = (pageId, ...children) => {
    const node = el('section', { className: 'dashboard-page', hidden: true }, ...children);
    node.dataset.dashboardPage = pageId;
    return node;
  };
  const overviewPage = page('overview', dashboardHero, metricGrid);
  const queuePage = page('orders', ordersSection);
  const printerPage = page('printers', printerCard, ...(!desktopAgent ? [downloadCard] : []));
  const settingsPage = page('settings', settingsCard, questionsSection);
  const customerPage = page('customers', qrAccess);
  const pages = new Map([
    ['overview', overviewPage],
    ['orders', queuePage],
    ['customers', customerPage],
    ['printers', printerPage],
    ['settings', settingsPage]
  ]);
  const pageAliases = { 'qr-access': 'customers', 'shop-settings': 'settings' };
  const currentPage = () => {
    const pageId = location.hash.slice(1);
    const normalized = pageAliases[pageId] || pageId;
    return pages.has(normalized) ? normalized : 'overview';
  };
  const renderPage = pageId => {
    const normalized = pageAliases[pageId] || pageId;
    const target = pages.has(normalized) ? normalized : 'overview';
    pages.forEach((node, key) => { node.hidden = key !== target; });
    navigation.querySelectorAll('a').forEach(link => {
      if ((pageAliases[link.dataset.pageLink] || link.dataset.pageLink) === target) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });
    $('main').dataset.activePage = target;
  };
  routeTo = pageId => {
    const normalized = pageAliases[pageId] || pageId;
    const target = pages.has(normalized) ? normalized : 'overview';
    if (currentPage() === target && !new URLSearchParams(location.search).has('view')) {
      renderPage(target);
      return;
    }
    const nextUrl = new URL(location.href);
    nextUrl.searchParams.delete('view');
    nextUrl.hash = target;
    history.pushState(null, '', nextUrl);
    renderPage(target);
  };
  const navigationLink = (pageId, label) => {
    const link = el('a', { href: `#${pageId}` }, label);
    link.dataset.pageLink = pageId;
    return link;
  };
  const navigation = el('nav', { className: 'dashboard-nav', 'aria-label': 'Shop dashboard' },
    navigationLink('overview', 'Overview'),
    navigationLink('orders', 'Order queue'),
    navigationLink('customers', 'Customer links'),
    navigationLink('printers', 'Printers'),
    navigationLink('settings', 'Shop settings'));
  dashboardHero.querySelector('.hero-action').dataset.pageLink = 'orders';
  const dashboardContent = el('div', { className: 'dashboard-content' },
    overviewPage, queuePage, customerPage, printerPage, settingsPage);
  const dashboardLayout = el('div', { className: 'dashboard-layout' },
    el('aside', { className: 'dashboard-sidebar' },
      el('a', { className: 'dashboard-side-brand', href: 'index.html#overview' },
        el('img', { src: 'icon.svg', alt: '' }), 'PrintDesk'),
      el('span', { className: 'dashboard-side-caption' }, 'SHOP WORKSPACE'),
      navigation,
      el('div', { className: 'dashboard-side-account' },
        el('span', {}, 'SHOP ACCOUNT'),
        el('strong', {}, shop.name))),
    dashboardContent);
  navigation.addEventListener('click', event => {
    const link = event.target.closest('[data-page-link]');
    if (!link) return;
    event.preventDefault();
    routeTo(link.dataset.pageLink);
  });
  dashboardContent.addEventListener('click', event => {
    const link = event.target.closest('[data-page-link]');
    if (!link) return;
    event.preventDefault();
    routeTo(link.dataset.pageLink);
  });
  window.addEventListener('popstate', () => renderPage(currentPage()));
  window.addEventListener('hashchange', () => renderPage(currentPage()));
  if (legacyInboxMode) {
    const nextUrl = new URL(location.href);
    nextUrl.searchParams.delete('view');
    nextUrl.hash = 'orders';
    history.replaceState(null, '', nextUrl);
  }
  renderPage(currentPage());
  show(dashboardLayout);
  if (customerLink && ownerLink) {
    loadQRCode().then(QRCode => {
      new QRCode(customerQr, { text: customerLink, width: 220, height: 220 });
      new QRCode(ownerQr, { text: ownerLink, width: 220, height: 220 });
      qrAccess.querySelectorAll('.qr-panel button').forEach(button => {
        button.textContent = 'Download QR';
        button.disabled = false;
      });
    }).catch(error => {
      console.error('Could not load the PrintDesk QR-code library:', error);
      customerQr.textContent = 'QR code unavailable. Share the customer link above instead.';
      ownerQr.textContent = 'QR code unavailable. Open the owner link above on your phone.';
      qrAccess.querySelectorAll('.qr-panel button').forEach(button => button.remove());
    });
  }
  const onOrderRender = (order, element) => {
    const existing = ordersById.get(order.id);
    if (!existing) return;
    existing.element = element;
    existing.status = order.status;
    existing.printerName = order.printer_name;
    existing.printError = order.print_error;
    refreshConversationItem(existing);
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
            const orderCard = card(existing.order, onOrderRender, openOrderConversation);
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
        .select('id,customer,customer_name,phone,file_name,file_path,printer_name,status,print_error,answers,print_items,estimated_total,created_at')
        .eq('shop_id', shop.id)
        .order('created_at', { ascending: false })
        .limit(50);
      if (error) throw error;
      const newOrders = [];
      (data || []).slice().reverse().forEach(o => {
        const existing = ordersById.get(o.id);
        if (!existing) {
          const entry = {
            order: o,
            status: o.status,
            printerName: o.printer_name,
            printError: o.print_error,
            hiddenByFilter: false
          };
          ordersById.set(o.id, entry);
          entry.element = card(o, onOrderRender, openOrderConversation);
          entry.listItem = conversationItem(entry);
          list.prepend(entry.listItem);
          if (initialOrderLoadComplete) newOrders.push(o);
        } else if (existing.status !== o.status || existing.printerName !== o.printer_name || existing.printError !== o.print_error) {
          Object.assign(existing.order, o);
          const orderCard = card(existing.order, onOrderRender, openOrderConversation);
          existing.element.replaceWith(orderCard);
          existing.element = orderCard;
          existing.status = o.status;
          existing.printerName = o.printer_name;
          existing.printError = o.print_error;
        }
      });
      if (initialOrderLoadComplete && newOrders.length) notifyNewOrder(newOrders[newOrders.length - 1], newOrders.length);
      initialOrderLoadComplete = true;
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
      .select('id,owner,name,slug,questions,printers,printer_agent_seen_at,print_settings,logo_path,onboarding_completed,minutes_per_order')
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
  if (!shop) createShop();
  else if (!shop.onboarding_completed || !shop.print_settings || !Object.keys(shop.print_settings).length) shopOnboarding();
  else dashboard();
}
start();
