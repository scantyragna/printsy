let shop, me;
let progressLabel, progressBar, progressFill, progressTotal = 0;
let customerThreadTimer;
let activeCustomerThreadId;

const bar = (...kids) => {
  const composer = $('bar');
  composer.hidden = !kids.length;
  composer.replaceChildren(...kids);
  const last = $('main').lastElementChild;
  if (kids.length && last && last.classList.contains('message-row')) {
    last.style.scrollMarginBottom = `${composer.getBoundingClientRect().height + 16}px`;
    requestAnimationFrame(() => last.scrollIntoView({ behavior: 'smooth', block: 'end' }));
  }
};

function say(text, mine = false, className = '') {
  const row = el('div', { className: `message-row${mine ? ' mine' : ''}` });
  if (!mine) row.append(el('img', { className: 'bot-avatar', src: './bot.svg', alt: '', 'aria-hidden': 'true' }));
  const message = el('div', {
    className: `msg${mine ? ' me' : ''}${className ? ` ${className}` : ''}`
  }, text);
  if (!mine) message.setAttribute('aria-live', 'polite');
  row.append(message);
  const composer = $('bar');
  if (!composer.hidden) row.style.scrollMarginBottom = `${composer.getBoundingClientRect().height + 16}px`;
  $('main').append(row);
  message.scrollIntoView({ behavior: 'smooth', block: 'end' });
  return message;
}

function setProgress(step, label) {
  if (!progressBar) return;
  progressLabel.textContent = `${label} · ${step} of ${progressTotal}`;
  progressBar.setAttribute('aria-valuenow', String(step));
  progressFill.style.width = `${Math.round(step / progressTotal * 100)}%`;
}

function startProgress(total) {
  progressTotal = total;
  progressLabel = el('span', { className: 'chat-progress-label' });
  progressFill = el('span', { className: 'chat-progress-fill' });
  progressBar = el('div', {
    className: 'chat-progress-track',
    role: 'progressbar',
  }, progressFill);
  progressBar.setAttribute('aria-label', 'Order setup progress');
  progressBar.setAttribute('aria-valuemin', '0');
  progressBar.setAttribute('aria-valuemax', String(total));
  progressBar.setAttribute('aria-valuenow', '0');
  const initials = shop.name.split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase();
  $('main').replaceChildren(
    el('section', { className: 'customer-shop-heading' },
      el('span', { className: 'shop-avatar', 'aria-hidden': 'true' }, initials),
      el('div', {}, el('h1', {}, shop.name), el('p', {}, 'Send a document to print')),
      el('span', { className: 'shop-online' }, el('span', { className: 'online-dot' }), 'Order online')),
    el('section', { className: 'chat-progress' },
      el('div', { className: 'chat-progress-heading' },
        el('span', { className: 'eyebrow' }, 'YOUR PRINT ORDER'),
        progressLabel),
      progressBar)
  );
}

function ask(question, options = [], type = 'text') {
  say(question);
  return new Promise(resolve => {
    const answer = value => {
      bar();
      say(value, true);
      resolve(value);
    };

    if (options.length) {
      const choices = el('div', { className: 'chips', role: 'group' },
        ...options.map(option => el('button', { type: 'button', onclick: () => answer(option) }, option)));
      choices.setAttribute('aria-label', question);
      return bar(choices);
    }

    const copiesQuestion = /copies|quantity/i.test(question);
    const input = el('input', {
      type: copiesQuestion ? 'number' : type,
      placeholder: copiesQuestion ? '1-20 copies' : type === 'tel' ? 'Your phone number' : 'Type your answer',
      maxLength: 200,
      required: true
    });
    if (copiesQuestion) Object.assign(input, { min: '1', max: '20', step: '1' });
    input.setAttribute('aria-label', question);
    const form = el('form', { className: 'chat-form' }, input, el('button', {}, 'Send'));
    form.onsubmit = event => {
      event.preventDefault();
      if (!input.value.trim()) return input.focus();
      if (!input.checkValidity()) return input.reportValidity();
      answer(input.value.trim());
    };
    bar(form);
    input.focus();
  });
}

function askDocuments() {
  say('Choose one or more documents or photos to print.');
  return new Promise(resolve => {
    const input = el('input', {
      type: 'file',
      multiple: true,
      accept: '.pdf,.jpg,.jpeg,.png,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.rtf'
    });
    input.setAttribute('aria-label', 'Choose documents or photos');
    const hint = el('span', { className: 'file-hint' }, 'PDF, JPG, PNG, Word, Excel, PowerPoint or text · 20 MB per file');
    input.onchange = () => {
      const files = [...(input.files || [])];
      const oversized = files.find(file => file.size > 20 * 1024 * 1024);
      if (oversized) {
        say(`${oversized.name} is over 20 MB. Choose a smaller file.`);
        input.value = '';
        return;
      }
      if (!files.length) return;
      bar();
      say(files.length === 1 ? files[0].name : `${files.length} documents selected`, true);
      resolve(files);
    };
    bar(el('div', { className: 'file-picker' }, input, hint));
  });
}

function orderErrorMessage(error) {
  const detail = error && [error.message || error.error_description, error.details]
    .filter((value, index, values) => value && values.indexOf(value) === index)
    .join(' — ');
  if (/printer_agent_seen_at|orders_add|row-level security.{0,80}(?:orders|order)/i.test(detail || '')) {
    return `The shop could not accept this order. Ask the owner to reconnect PrintDesk Companion, then try again. Details: ${detail}`;
  }
  return `Your order was not sent. ${detail || 'Check your connection and try again.'}`;
}

async function submitOrder(orderId, documents, printItems, name, phone, answers, totalPrice) {
  const { data: shopStatus, error: shopStatusError } = await db.from('shops')
    .select('printers,printer_agent_seen_at')
    .eq('id', shop.id)
    .single();
  if (shopStatusError) throw shopStatusError;
  const printerCheckIn = Date.parse(shopStatus.printer_agent_seen_at);
  if (!Array.isArray(shopStatus.printers) || !shopStatus.printers.length
    || !Number.isFinite(printerCheckIn) || Date.now() - printerCheckIn >= 120000) {
    throw new Error('The shop computer is offline or has no ready printer. Ask the owner to reconnect PrintDesk Companion, then try again.');
  }

  const uploadedItems = [];
  for (let index = 0; index < documents.length; index += 1) {
    const file = documents[index];
    const item = printItems[index];
    const extension = (file.name.split('.').pop() || 'file').toLowerCase();
    const uploadedPath = `${shop.id}/${me}/${orderId}/${index + 1}-${crypto.randomUUID()}.${extension}`;
    const { error: uploadError } = await db.storage.from('files').upload(uploadedPath, file);
    if (uploadError) {
      const alreadyUploaded = uploadError.statusCode === '409' || /already exists|duplicate/i.test(uploadError.message || '');
      if (!alreadyUploaded) throw uploadError;
    }
    uploadedItems.push({ ...item, file_path: uploadedPath, file_name: file.name });
  }

  const primary = uploadedItems[0];
  if (!primary) throw new Error('Add at least one document to continue.');

  const { data, error } = await db.from('orders')
    .insert({
      id: orderId,
      shop_id: shop.id,
      customer: me,
      customer_name: name,
      phone,
      file_path: primary.file_path,
      file_name: primary.file_name,
      print_items: uploadedItems,
      estimated_total: totalPrice,
      answers
    })
    .select('id,customer,shop_id,file_name,print_items,estimated_total,status,created_at')
    .single();
  if (!error && data) return data;

  if (error && error.code === '23505') {
    const { data: existingOrder, error: lookupError } = await db.from('orders')
      .select('id,customer,shop_id,file_path,file_name,print_items,status,created_at')
      .eq('id', orderId)
      .eq('customer', me)
      .eq('shop_id', shop.id)
      .maybeSingle();
    if (!lookupError && existingOrder && existingOrder.print_items?.length === uploadedItems.length) {
      return existingOrder;
    }
  }
  throw error || new Error('The order was not returned after submission.');
}

function updateOrderUrl(orderId) {
  const url = new URL(location.href);
  if (orderId) url.searchParams.set('o', orderId);
  else url.searchParams.delete('o');
  history.replaceState(null, '', url);
}

function resetCustomerConversation() {
  clearTimeout(customerThreadTimer);
  activeCustomerThreadId = null;
  progressLabel = null;
  progressBar = null;
  progressFill = null;
  progressTotal = 0;
  bar();
  $('main').replaceChildren();
}

function orderStatusText(order) {
  const messages = {
    Received: 'Your order is waiting for the shop to review and approve it.',
    Approved: 'The shop approved your order. It is waiting to print.',
    Printing: 'The shop is sending your file to the printer.',
    'Sent to printer': 'Your file was sent to the printer. The shop will check the pages.',
    'Manual print required': 'The shop downloaded your Word file and will print it manually.',
    'Ready for pickup': 'Your order is ready for pickup.',
    Declined: 'The shop could not accept this order. Send a message here if you need more information.'
  };
  return messages[order.status] || `Your order status is ${order.status}.`;
}

function openCustomerThread(orderData) {
  clearTimeout(customerThreadTimer);
  activeCustomerThreadId = orderData.id;
  if (!progressBar) {
    startProgress(1);
    setProgress(1, 'Order sent');
  }
  say(`This chat is just for ${orderData.file_name}. Message the shop here if you have a question.`);
  const trackingMessage = say(orderStatusText(orderData));
  const seenMessages = new Set();
  let latestStatus = orderData.status;
  let polling = false;

  const refreshThread = async () => {
    if (polling || activeCustomerThreadId !== orderData.id) return;
    polling = true;
    try {
      const [{ data: messages, error: messagesError }, { data: order, error: orderError }] = await Promise.all([
        db.from('order_messages')
          .select('id,sender_id,body,created_at')
          .eq('order_id', orderData.id)
          .order('created_at', { ascending: true })
          .limit(100),
        db.from('orders')
          .select('status')
          .eq('id', orderData.id)
          .single()
      ]);
      if (orderError) throw orderError;
      if (order.status !== latestStatus) {
        latestStatus = order.status;
        trackingMessage.textContent = orderStatusText(order);
      }
      if (messagesError) throw messagesError;
      if (activeCustomerThreadId !== orderData.id) return;
      (messages || []).forEach(message => {
        if (seenMessages.has(message.id)) return;
        seenMessages.add(message.id);
        say(message.sender_id === me ? message.body : `Shop: ${message.body}`, message.sender_id === me);
      });
    } catch (error) {
      console.error(`Could not refresh the PrintDesk conversation for order ${orderData.id}:`, error);
    } finally {
      polling = false;
      if (activeCustomerThreadId === orderData.id) {
        customerThreadTimer = setTimeout(refreshThread, document.hidden ? 30000 : 8000);
      }
    }
  };

  const messageInput = el('input', {
    type: 'text',
    maxLength: 2000,
    placeholder: 'Message the shop',
    'aria-label': 'Message the shop'
  });
  const messageForm = el('form', { className: 'chat-form' }, messageInput, el('button', {}, 'Send'));
  messageForm.onsubmit = async event => {
    event.preventDefault();
    const body = messageInput.value.trim();
    if (!body) return messageInput.focus();
    const sendButton = messageForm.querySelector('button');
    sendButton.disabled = true;
    try {
      const { data, error } = await db.from('order_messages')
        .insert({ order_id: orderData.id, body })
        .select('id')
        .single();
      if (error) throw error;
      if (!data) throw new Error('The message was not returned after sending.');
      seenMessages.add(data.id);
      say(body, true);
      messageInput.value = '';
    } catch (error) {
      console.error(`Could not send a PrintDesk message for order ${orderData.id}:`, error);
      say(`Message not sent: ${error.message || 'Check your connection and try again.'}`);
    } finally {
      sendButton.disabled = false;
      messageInput.focus();
    }
  };
  const newOrderButton = el('button', {
    type: 'button',
    className: 'alt',
    onclick: () => {
      updateOrderUrl(null);
      resetCustomerConversation();
      order();
    }
  }, 'Start another order');
  const scanShopButton = el('button', {
    type: 'button',
    className: 'alt',
    onclick: openShopScanner
  }, 'Scan shop');
  bar(messageForm, scanShopButton, newOrderButton);
  refreshThread();
}

async function order() {
  startProgress(5);
  say(`Welcome to ${shop.name}. I’ll help you prepare a print order.`);
  setProgress(1, 'Your name');
  const name = (await ask('What name should we put on the order?')).slice(0, 60);
  setProgress(2, 'Your phone number');
  const phone = (await ask('What phone number can the shop use to contact you?', [], 'tel')).slice(0, 20);
  setProgress(3, 'Choose documents');
  const documents = await askDocuments();
  setProgress(4, 'Document options');

  const sizes = Object.keys(shop.print_settings || {}).length
    ? Object.keys(shop.print_settings)
    : ['A4', 'A5', 'A3'];
  const printItems = documents.map((file, index) => ({
    id: crypto.randomUUID(),
    file_name: file.name,
    size: sizes[0],
    copies: 1,
    color: 'colour',
    pages: '',
    price: Number(shop.print_settings?.[sizes[0]]?.color || 0)
  }));

  let totalPrice = 0;
  $('main').replaceChildren();
  say(`${documents.length === 1 ? 'One document' : `${documents.length} documents`} selected. Configure each document below.`);

  const carousel = el('section', { className: 'document-carousel', 'aria-label': 'Document print settings' });
  const total = el('div', { className: 'print-total' });
  const noteInput = el('textarea', {
    rows: 3,
    maxlength: 2000,
    placeholder: 'Optional instructions'
  });
  const currency = '';

  const refreshTotal = () => {
    totalPrice = printItems.reduce((sum, item) => {
      const priceRule = shop.print_settings?.[item.size];
      const unitPrice = item.color === 'colour'
        ? Number(priceRule?.color || 0)
        : Number(priceRule?.bw || 0);
      item.price = unitPrice * item.copies;
      if (item.cardPrice) item.cardPrice.textContent = `${currency}${item.price.toFixed(2)}`;
      return sum + item.price;
    }, 0);
    total.replaceChildren(
      el('span', {}, 'Estimated total'),
      el('strong', {}, `${currency}${totalPrice.toFixed(2)}`)
    );
  };

  printItems.forEach((item, index) => {
    const sizeButtons = el('div', { className: 'size-options', role: 'group', 'aria-label': `Size for ${item.file_name}` });
    sizes.forEach(size => {
      const button = el('button', {
        type: 'button',
        className: item.size === size ? 'selected' : '',
        onclick: () => {
          item.size = size;
          [...sizeButtons.children].forEach(child => child.classList.remove('selected'));
          button.classList.add('selected');
          refreshTotal();
        }
      }, size);
      sizeButtons.append(button);
    });

    const copies = el('input', {
      type: 'number',
      min: '1',
      max: '20',
      step: '1',
      value: '1',
      'aria-label': `Copies for ${item.file_name}`
    });
    copies.oninput = () => {
      const value = Number(copies.value);
      item.copies = Number.isInteger(value) && value >= 1 ? Math.min(value, 20) : 1;
      refreshTotal();
    };

    const colourButton = el('button', { type: 'button', className: 'selected', onclick: () => {
      item.color = 'colour';
      colourButton.classList.add('selected');
      bwButton.classList.remove('selected');
      refreshTotal();
    } }, 'Colour');
    const bwButton = el('button', { type: 'button', onclick: () => {
      item.color = 'bw';
      bwButton.classList.add('selected');
      colourButton.classList.remove('selected');
      refreshTotal();
    } }, 'Black & white');
    const pageToggle = el('button', { type: 'button', className: 'page-customize-toggle', 'aria-expanded': 'false' }, 'Choose specific pages');
    const pages = el('input', {
      type: 'text',
      placeholder: 'Example: 1-3,5',
      'aria-label': `Pages for ${item.file_name}`,
      hidden: true
    });
    pages.oninput = () => { item.pages = pages.value.trim(); };
    pageToggle.onclick = () => {
      pages.hidden = !pages.hidden;
      pageToggle.setAttribute('aria-expanded', String(!pages.hidden));
      pageToggle.textContent = pages.hidden ? 'Choose specific pages' : 'Print all pages';
      if (pages.hidden) {
        item.pages = '';
        pages.value = '';
      }
    };

    const card = el('article', { className: 'document-config-card' },
      el('div', { className: 'document-config-heading' },
        el('span', { className: 'document-index' }, String(index + 1).padStart(2, '0')),
        el('div', {}, el('strong', {}, item.file_name), el('span', {}, 'Print options'))),
      el('div', { className: 'document-option' },
        el('span', { className: 'document-option-label' }, 'Sheet size'), sizeButtons),
      el('div', { className: 'document-option document-option-inline' },
        el('span', { className: 'document-option-label' }, 'Copies'),
        copies),
      el('div', { className: 'document-option' },
        el('span', { className: 'document-option-label' }, 'Print mode'),
        el('div', { className: 'print-mode-options' }, colourButton, bwButton)),
      el('div', { className: 'document-option' }, pageToggle, pages),
      el('div', { className: 'document-price' }, el('span', {}, 'Document price'), el('strong', {}, `${currency}${item.price.toFixed(2)}`)));
    item.cardPrice = card.querySelector('.document-price strong');
    carousel.append(card);
  });

  refreshTotal();
  carousel.addEventListener('change', refreshTotal);
  const submitDocumentConfig = el('button', { type: 'button' }, 'Review & send order');
  const configForm = el('div', { className: 'document-config-form' },
    carousel,
    el('label', { className: 'document-note' }, el('span', {}, 'Note for the shop'), noteInput),
    total,
    submitDocumentConfig);
  $('main').append(configForm);

  submitDocumentConfig.onclick = async () => {
    printItems.forEach(item => {
      item.price = Number((Number(item.price) || 0).toFixed(2));
    });
    refreshTotal();
    const confirmation = await ask(
      `${documents.length === 1 ? documents[0].name : `${documents.length} documents`} will be sent to ${shop.name}. Estimated total: ${currency}${totalPrice.toFixed(2)}.`,
      ['Confirm & send order', 'Cancel order']
    );
    if (confirmation !== 'Confirm & send order') {
      setProgress(5, 'Order cancelled');
      say('No order was sent.');
      bar(el('button', { type: 'button', onclick: () => { resetCustomerConversation(); order(); } }, 'Start again'));
      return;
    }

  const orderId = crypto.randomUUID();
  setProgress(5, 'Sending your order');

  const statusMessage = say('Uploading documents and sending the order…', false, 'message-pending');
  const retryButton = el('button', { type: 'button', onclick: sendOrder }, 'Try again');
  async function sendOrder() {
    retryButton.disabled = true;
    statusMessage.classList.add('message-pending');
    statusMessage.textContent = 'Uploading documents and sending the order…';
    bar(retryButton);
    try {
      const answers = [
        { q: 'Documents', a: String(documents.length) },
        { q: 'Note', a: noteInput.value.trim() || 'no' }
      ];
      const orderData = await submitOrder(orderId, documents, printItems, name, phone, answers, totalPrice);
      statusMessage.classList.remove('message-pending');
      statusMessage.textContent = `${documents.length === 1 ? documents[0].name : `${documents.length} documents`} were sent to ${shop.name}.`;
      updateOrderUrl(orderData.id);
      setProgress(5, 'Order sent');
      openCustomerThread(orderData);
    } catch (error) {
      console.error('Could not send the PrintDesk order:', error);
      statusMessage.classList.remove('message-pending');
      statusMessage.textContent = orderErrorMessage(error);
      retryButton.disabled = false;
      bar(retryButton);
    }
  }
  await sendOrder();
  };
}

function openShopScanner() {
  if (!('BarcodeDetector' in window)) {
    const link = prompt('Paste another shop QR link:');
    if (link) location.href = link;
    return;
  }
  const dialog = el('dialog', { className: 'shop-scanner-dialog' });
  const video = el('video', { autoplay: true, muted: true, playsInline: true });
  const status = el('p', { 'aria-live': 'polite' }, 'Point the camera at a PrintDesk shop QR code.');
  const close = el('button', { type: 'button', className: 'alt', onclick: () => dialog.close() }, 'Close');
  dialog.append(el('h2', {}, 'Scan another print shop'), video, status, close);
  document.body.append(dialog);
  dialog.addEventListener('close', () => {
    dialog.querySelectorAll('video').forEach(node => {
      node.srcObject?.getTracks().forEach(track => track.stop());
    });
    dialog.remove();
  });
  dialog.showModal();
  navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
    .then(stream => {
      video.srcObject = stream;
      const detector = new BarcodeDetector({ formats: ['qr_code'] });
      const scan = async () => {
        if (!dialog.open) return;
        try {
          const codes = await detector.detect(video);
          const code = codes.find(item => /^https?:\/\//i.test(item.rawValue));
          if (code) {
            try {
              const url = new URL(code.rawValue);
              if (url.searchParams.has('s')) {
                dialog.close();
                location.href = url.href;
                return;
              }
            } catch {}
          }
        } catch (error) {
          status.textContent = error.message || 'Could not read the QR code.';
        }
        requestAnimationFrame(scan);
      };
      video.onloadedmetadata = () => { video.play(); scan(); };
    })
    .catch(error => {
      status.textContent = error.message || 'Camera access was not available.';
    });
}

(async () => {
  $('main').className = 'chat-page';
  $('main').replaceChildren(el('div', { className: 'card loading-card' },
    el('span', { className: 'spinner', 'aria-hidden': 'true' }),
    el('span', {}, 'Connecting to the print shop…')));
  const slug = new URLSearchParams(location.search).get('s');
  if (!slug) {
    $('main').replaceChildren();
    return say('This customer link is missing its shop ID. Scan the customer QR code from the shop owner’s dashboard.');
  }
  let result;
  try {
    result = await db.from('shops')
      .select('id,name,slug,questions,printers,printer_agent_seen_at,print_settings')
      .eq('slug', slug).maybeSingle();
  } catch (error) {
    console.error('Could not connect to the PrintDesk shop:', error);
    $('main').replaceChildren();
    return say('Could not connect to this shop. Check your connection and try again.');
  }

  const { data, error } = result;
  $('main').replaceChildren();
  if (error) {
    console.error('Could not load the PrintDesk shop:', error);
    return say('Could not connect to this shop. Check your connection and try again.');
  }
  shop = data;
  if (!shop) return say('This customer link does not match a shop. Ask the owner to share the customer QR code again.');
  shop.questions = Array.isArray(shop.questions)
    ? shop.questions.filter(question => question && typeof question.q === 'string' && question.q.trim())
      .map(question => ({
        q: question.q.trim(),
        options: Array.isArray(question.options) ? question.options.filter(option => typeof option === 'string' && option.trim()) : []
      }))
    : [];
  shop.print_settings = shop.print_settings && typeof shop.print_settings === 'object'
    ? shop.print_settings
    : {};
  const configuredSizes = Object.keys(shop.print_settings);
  if (configuredSizes.length) {
    shop.questions = shop.questions.map(question => /paper|page|size/i.test(question.q)
      ? { ...question, options: configuredSizes.filter(size => configuredSizes.includes(size)) }
      : question);
  }
  shop.printers = Array.isArray(shop.printers)
    ? [...new Set(shop.printers.filter(printer => typeof printer === 'string' && printer.trim()).map(printer => printer.trim()))]
    : [];
  $('title').textContent = shop.name;
  const printerListFresh = shop.printer_agent_seen_at
    && Date.now() - Date.parse(shop.printer_agent_seen_at) < 120000;
  if (!printerListFresh || !shop.printers.length) {
    say('The shop computer is offline or has no ready printers right now. Please try again in a moment.');
    bar(el('button', { type: 'button', onclick: () => location.reload() }, 'Check again'));
    return;
  }

  let session;
  try {
    const { data: sessionData, error: sessionError } = await db.auth.getSession();
    if (sessionError) throw sessionError;
    session = sessionData.session;
    if (!session) {
      const { data: anonymousData, error: anonymousError } = await db.auth.signInAnonymously();
      if (anonymousError) throw anonymousError;
      session = anonymousData.session;
    }
    if (!session || !session.user || !session.user.id) throw new Error('Customer session did not include a user.');
  } catch (error) {
    console.error('Could not start a PrintDesk customer session:', error);
    if (/anonymous.*(?:disabled|not enabled)|(?:disabled|not enabled).*anonymous/i.test(error.message || '')) {
      return say('Guest ordering is turned off for this PrintDesk project. The project admin must enable anonymous sign-ins in Supabase under Authentication → Sign In / Providers → Anonymous, then refresh this page.');
    }
    return say('Could not start a secure session. Check your connection and refresh the page.');
  }
  me = session.user.id;
  try {
    const profiles = JSON.parse(localStorage.getItem('pdShopProfiles') || '[]');
    const saved = profiles.filter(profile => profile.slug !== shop.slug);
    saved.unshift({ slug: shop.slug, name: shop.name });
    localStorage.setItem('pdShopProfiles', JSON.stringify(saved.slice(0, 20)));
  } catch (error) {
    console.warn('Could not save the PrintDesk shop profile:', error);
  }
  bar(el('button', {
    type: 'button',
    className: 'shop-scanner-button',
    onclick: openShopScanner
  }, 'Scan another print shop'));

  const existingOrderId = new URLSearchParams(location.search).get('o');
  if (existingOrderId && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(existingOrderId)) {
    const { data: existingOrder, error: existingOrderError } = await db.from('orders')
      .select('id,customer,shop_id,customer_name,phone,file_name,print_items,status,created_at')
      .eq('id', existingOrderId)
      .eq('shop_id', shop.id)
      .maybeSingle();
    if (existingOrderError) {
      console.error('Could not reopen the PrintDesk order conversation:', existingOrderError);
      return say('This order conversation could not be reopened. Check your connection and try again.');
    }
    if (existingOrder && existingOrder.customer === me) {
      $('title').textContent = `${existingOrder.customer_name} · ${shop.name}`;
      openCustomerThread(existingOrder);
      return;
    }
    updateOrderUrl(null);
  } else if (existingOrderId) {
    updateOrderUrl(null);
  }
  try {
    localStorage.removeItem('pdCustomer');
  } catch (error) {
    console.warn('PrintDesk could not clear old saved customer details:', error);
  }

  await order();
})();
