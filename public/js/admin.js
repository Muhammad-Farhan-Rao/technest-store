// js/admin.js - sign in, then manage products, orders and settings.
// Everything goes through the server API, which re-checks the login and the data.
(async function () {
  const $ = id => document.getElementById(id);
  const esc = TN.esc;
  let data = null;                     // { rev, settings, categories, products }
  let session = {};                    // what /api/session said
  let orders = [];
  let seedNeeded = false;              // server has nothing saved yet
  const stockDirty = new Set();        // products whose stock the admin typed in
  let editingProduct = null, editingCat = null, image = '';

  // ---------- talking to the server ----------
  async function api(path, method, body) {
    try {
      const r = await fetch(path, {
        method: method || 'GET',
        headers: { 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body)
      });
      let json = null;
      try { json = await r.json(); } catch (e) { /* no body */ }
      if (r.status === 401 && path !== '/api/login') showLogin('Your session ended. Please sign in again.');
      return { ok: r.ok, status: r.status, body: json };
    } catch (e) {
      return { ok: false, status: 0, body: { error: 'Cannot reach the server' } };
    }
  }

  async function loadStore() {
    const r = await api('/api/store');
    seedNeeded = !(r.ok && TN.isValid(r.body));
    data = seedNeeded ? Object.assign(TN.published(), { rev: 0 }) : r.body;
    data.rev = data.rev || 0;
  }

  // Stock is changed by customer orders, so only send a stock number the admin typed.
  function payload() {
    const products = data.products.map(p => {
      const copy = Object.assign({}, p);
      if (!seedNeeded && !stockDirty.has(p.id)) delete copy.stock;
      return copy;
    });
    return { rev: data.rev || 0, data: { settings: data.settings, categories: data.categories, products } };
  }

  async function persist(message) {
    const r = await api('/api/store', 'PUT', payload());
    if (r.ok) {
      data = r.body;
      seedNeeded = false;
      stockDirty.clear();
      fillSettings();
      renderAll();
      TN.toast(message || 'Saved');
      return true;
    }
    TN.toast((r.body && r.body.error) || 'Could not save');
    if (r.status !== 401) { await loadStore(); fillSettings(); renderAll(); }
    return false;
  }

  // ---------- sign in / out ----------
  function showLogin(message) {
    $('app').classList.add('hidden');
    $('logoutBtn').classList.add('hidden');
    $('login').classList.remove('hidden');
    $('codeBox').classList.toggle('hidden', !session.totp);
    $('loginMsg').textContent = message || '';
    $('lpass').value = '';
    $('lcode').value = '';
  }
  async function showApp() {
    await loadStore();
    $('login').classList.add('hidden');
    $('app').classList.remove('hidden');
    $('logoutBtn').classList.remove('hidden');
    fillSettings();
    renderAll();
    if (seedNeeded) await persist('Store set up with the sample products');   // first time only
    loadOrders();
  }
  async function submitLogin() {
    $('loginBtn').disabled = true;
    const r = await api('/api/login', 'POST', { password: $('lpass').value, code: $('lcode').value });
    $('loginBtn').disabled = false;
    if (r.ok) { session.authenticated = true; return showApp(); }
    $('loginMsg').textContent = (r.body && r.body.error) || 'Sign in failed';
    $('lpass').value = '';
    $('lcode').value = '';
  }
  $('loginBtn').addEventListener('click', submitLogin);
  ['lpass', 'lcode'].forEach(id => $(id).addEventListener('keydown', e => { if (e.key === 'Enter') submitLogin(); }));
  $('logoutBtn').addEventListener('click', async () => { await api('/api/logout', 'POST', {}); showLogin('You are signed out.'); });

  // ---------- tabs ----------
  const TABS = ['dashboard', 'products', 'orders', 'categories', 'settings', 'activity', 'backup'];
  $('tabs').addEventListener('click', e => {
    const b = e.target.closest('[data-tab]');
    if (!b) return;
    document.querySelectorAll('.tab').forEach(t => t.classList.toggle('on', t === b));
    TABS.forEach(n => $('tab-' + n).classList.toggle('hidden', n !== b.dataset.tab));
    if (b.dataset.tab === 'dashboard') renderDash();
    if (b.dataset.tab === 'orders') loadOrders();
    if (b.dataset.tab === 'activity') loadActivity();
  });

  function renderTop() {
    const low = data.products.filter(p => p.stock > 0 && p.stock <= 10).length;
    const out = data.products.filter(p => p.stock <= 0).length;
    $('stats').innerHTML = [['Products', data.products.length], ['Categories', data.categories.length],
      ['Low stock', low], ['Out of stock', out]]
      .map(s => `<div class="stat"><b>${s[1]}</b><span class="muted">${s[0]}</span></div>`).join('');
    $('notice').textContent = 'Changes you save here go live for all customers within about a minute. Stock goes down automatically when orders are placed.';
  }

  // ---------- products ----------
  function catOptions(sel, withAll) {
    return (withAll ? '<option value="all">All categories</option>' : '') +
      data.categories.map(c => `<option value="${esc(c.id)}" ${c.id === sel ? 'selected' : ''}>${esc(c.emoji || '')} ${esc(c.name)}</option>`).join('');
  }

  function renderProducts() {
    const keep = $('pCat').value || 'all';
    $('pCat').innerHTML = catOptions(keep, true);
    const q = $('pSearch').value.trim().toLowerCase();
    const list = data.products.filter(p =>
      ($('pCat').value === 'all' || p.category === $('pCat').value) && (!q || p.name.toLowerCase().includes(q)));
    $('pEmpty').classList.toggle('hidden', list.length > 0);
    $('pRows').innerHTML = list.map(p => {
      const c = TN.cat(data, p.category);
      const img = TN.safeUrl(p.image);
      return `<tr>
        <td><div class="thumb" style="--h:${TN.hue(p.category)}">${img ? `<img src="${esc(img)}" alt="">` : esc(p.emoji || '📦')}</div></td>
        <td><b>${esc(p.name)}</b>${p.featured ? ' <span class="muted">★ featured</span>' : ''}</td>
        <td>${esc(c ? c.name : 'Unknown')}</td>
        <td>${TN.money(p.price, data)}</td>
        <td>${p.stock <= 0 ? '<b style="color:var(--danger)">Out</b>' : p.stock}</td>
        <td><div class="actions"><button class="btn ghost small" data-edit="${esc(p.id)}">Edit</button>
          <button class="btn danger small" data-del="${esc(p.id)}">Delete</button></div></td></tr>`;
    }).join('');
  }
  $('pSearch').addEventListener('input', renderProducts);
  $('pCat').addEventListener('change', renderProducts);

  function showPreview() {
    const img = TN.safeUrl(image);
    $('fPrev').innerHTML = img ? `<img src="${esc(img)}" alt="">` : esc($('fEmoji').value || '📦');
  }

  function openProduct(id) {
    if (!data.categories.length) return TN.toast('Add a category first');
    const p = id ? data.products.find(x => x.id === id) : null;
    editingProduct = id;
    $('pTitle').textContent = p ? 'Edit product' : 'Add product';
    $('fCat').innerHTML = catOptions(p ? p.category : data.categories[0].id, false);
    $('fName').value = p ? p.name : '';
    $('fBadge').value = p ? p.badge : '';
    $('fPrice').value = p ? p.price : '';
    $('fOld').value = p && p.oldPrice ? p.oldPrice : '';
    $('fStock').value = p ? p.stock : 10;
    $('fEmoji').value = p ? p.emoji : '';
    $('fDesc').value = p ? p.desc : '';
    $('fFeat').checked = p ? !!p.featured : false;
    image = p ? p.image : '';
    $('fImgUrl').value = image;
    $('fImgFile').value = '';
    $('fImgMsg').textContent = '';
    showPreview();
    $('pDlg').showModal();
  }
  $('addProduct').addEventListener('click', () => openProduct(null));
  $('pCancel').addEventListener('click', () => $('pDlg').close());
  $('fEmoji').addEventListener('input', showPreview);
  $('fImgUrl').addEventListener('input', e => { image = e.target.value.trim(); showPreview(); });
  $('fImgClear').addEventListener('click', () => { image = ''; $('fImgUrl').value = ''; $('fImgFile').value = ''; $('fImgMsg').textContent = ''; showPreview(); });

  // Shrink the photo in the browser, then upload it as a real file.
  $('fImgFile').addEventListener('change', e => {
    const file = e.target.files[0];
    if (!file) return;
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onerror = () => { $('fImgMsg').textContent = 'Could not read that image'; };
    img.onload = async () => {
      URL.revokeObjectURL(url);
      const scale = Math.min(1, 800 / Math.max(img.width, img.height));
      const cv = document.createElement('canvas');
      cv.width = Math.round(img.width * scale);
      cv.height = Math.round(img.height * scale);
      cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
      let quality = 0.85, dataUrl = cv.toDataURL('image/jpeg', quality);
      while (dataUrl.length * 0.75 > 440 * 1024 && quality > 0.4) { quality -= 0.1; dataUrl = cv.toDataURL('image/jpeg', quality); }
      $('fImgMsg').textContent = 'Uploading...';
      const r = await api('/api/upload', 'POST', { image: dataUrl });
      if (r.ok) { image = r.body.url; $('fImgUrl').value = image; $('fImgMsg').textContent = 'Photo uploaded'; showPreview(); }
      else $('fImgMsg').textContent = (r.body && r.body.error) || 'Upload failed';
    };
    img.src = url;
  });

  $('pForm').addEventListener('submit', async e => {
    e.preventDefault();
    const num = (id, fallback) => { const v = parseFloat($(id).value); return isNaN(v) ? fallback : v; };
    const old = editingProduct ? data.products.find(p => p.id === editingProduct) : null;
    const item = {
      id: editingProduct || TN.id('p'),
      name: $('fName').value.trim(),
      category: $('fCat').value,
      price: Math.max(0, num('fPrice', 0)),
      oldPrice: Math.max(0, num('fOld', 0)),
      stock: Math.max(0, Math.floor(num('fStock', 0))),
      emoji: $('fEmoji').value.trim(),
      image: image,
      rating: old ? old.rating : 0,
      badge: $('fBadge').value.trim(),
      featured: $('fFeat').checked,
      desc: $('fDesc').value.trim()
    };
    if (!item.name) return TN.toast('Please enter a name');
    if (!old || old.stock !== item.stock) stockDirty.add(item.id);      // admin changed the stock
    const i = data.products.findIndex(p => p.id === item.id);
    if (i >= 0) data.products[i] = item; else data.products.unshift(item);
    if (await persist('Product saved')) $('pDlg').close();
  });

  $('pRows').addEventListener('click', async e => {
    const ed = e.target.closest('[data-edit]'), del = e.target.closest('[data-del]');
    if (ed) openProduct(ed.dataset.edit);
    if (del && confirm('Delete this product?')) {
      data.products = data.products.filter(p => p.id !== del.dataset.del);
      await persist('Product deleted');
    }
  });

  // ---------- categories ----------
  function renderCats() {
    $('cRows').innerHTML = data.categories.map(c => {
      const n = data.products.filter(p => p.category === c.id).length;
      return `<tr><td style="font-size:24px">${esc(c.emoji || '')}</td><td><b>${esc(c.name)}</b></td>
        <td><code>${esc(c.id)}</code></td><td>${n}</td>
        <td><div class="actions"><button class="btn ghost small" data-cedit="${esc(c.id)}">Edit</button>
        <button class="btn danger small" data-cdel="${esc(c.id)}">Delete</button></div></td></tr>`;
    }).join('');
  }
  function openCat(id) {
    const c = id ? TN.cat(data, id) : null;
    editingCat = id;
    $('cTitle').textContent = c ? 'Edit category' : 'Add category';
    $('gName').value = c ? c.name : '';
    $('gEmoji').value = c ? c.emoji : '';
    $('cDlg').showModal();
  }
  $('addCat').addEventListener('click', () => openCat(null));
  $('cCancel').addEventListener('click', () => $('cDlg').close());
  $('cForm').addEventListener('submit', async e => {
    e.preventDefault();
    const name = $('gName').value.trim();
    if (!name) return TN.toast('Please enter a name');
    if (editingCat) {
      const c = TN.cat(data, editingCat);
      c.name = name;
      c.emoji = $('gEmoji').value.trim();
    } else {
      let id = TN.slug(name) || TN.id('c').toLowerCase();
      while (TN.cat(data, id)) id += '-2';
      data.categories.push({ id: id, name: name, emoji: $('gEmoji').value.trim() });
    }
    if (await persist('Category saved')) $('cDlg').close();
  });
  $('cRows').addEventListener('click', async e => {
    const ed = e.target.closest('[data-cedit]'), del = e.target.closest('[data-cdel]');
    if (ed) openCat(ed.dataset.cedit);
    if (del) {
      const n = data.products.filter(p => p.category === del.dataset.cdel).length;
      if (n) return TN.toast('Move or delete its ' + n + ' product(s) first');
      if (confirm('Delete this category?')) {
        data.categories = data.categories.filter(c => c.id !== del.dataset.cdel);
        await persist('Category deleted');
      }
    }
  });

  // ---------- orders ----------
  const when = iso => new Date(iso).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });

  async function loadOrders() {
    if (!session.ordersReady) {
      $('oMsg').textContent = 'Orders are not switched on yet. Add the DATA_KEY secret in Vercel (see README), then redeploy.';
      $('oRows').innerHTML = '';
      return;
    }
    const r = await api('/api/orders');
    if (!r.ok) { $('oMsg').textContent = (r.body && r.body.error) || 'Could not load orders'; return; }
    orders = r.body.orders;
    renderOrders();
    renderDash();
  }
  function renderOrders() {
    const f = $('oFilter').value;
    const list = orders.filter(o => f === 'all' || o.status === f);
    const fresh = orders.filter(o => o.status === 'new').length;
    $('newCount').textContent = fresh ? `(${fresh})` : '';
    $('oMsg').textContent = orders.length ? '' : 'No orders yet.';
    $('oRows').innerHTML = list.map(o => `<tr>
      <td><b>${esc(o.id)}</b><div class="mini">${esc(when(o.createdAt))}</div></td>
      <td><div class="stack"><b>${esc(o.customer.name)}</b><span class="mini">${esc(o.customer.phone)}</span></div></td>
      <td class="mini">${esc(o.lines.map(l => l.qty + ' x ' + l.name).join(', ').slice(0, 90))}</td>
      <td>${TN.money(o.total, data)}</td>
      <td><span class="pill ${esc(o.status)}">${esc(o.status)}</span> <button class="btn ghost small" data-order="${esc(o.id)}">Open</button></td></tr>`).join('');
  }
  $('oFilter').addEventListener('change', renderOrders);
  $('oRefresh').addEventListener('click', loadOrders);
  $('oRows').addEventListener('click', e => {
    const b = e.target.closest('[data-order]');
    if (b) openOrder(b.dataset.order);
  });
  $('oClose').addEventListener('click', () => $('oDlg').close());

  function openOrder(id) {
    const o = orders.find(x => x.id === id);
    if (!o) return;
    $('oTitle').textContent = 'Order ' + o.id;
    const phone = o.customer.phone.replace(/[^\d+]/g, '');
    $('oBody').innerHTML = `
      <p class="mini">${esc(when(o.createdAt))}</p>
      <p><b>${esc(o.customer.name)}</b><br><a href="tel:${esc(phone)}">${esc(o.customer.phone)}</a><br>
        ${esc(o.customer.address)}${o.customer.city ? ', ' + esc(o.customer.city) : ''}</p>
      ${o.customer.note ? `<p><b>Note:</b> ${esc(o.customer.note)}</p>` : ''}
      <table><tbody>${o.lines.map(l => `<tr><td>${l.qty} x ${esc(l.name)}</td><td style="text-align:right">${TN.money(l.price * l.qty, data)}</td></tr>`).join('')}
        <tr><td class="mini">Subtotal</td><td style="text-align:right">${TN.money(o.subtotal, data)}</td></tr>
        <tr><td class="mini">Delivery</td><td style="text-align:right">${o.delivery ? TN.money(o.delivery, data) : 'Free'}</td></tr>
        <tr><td><b>Total (cash on delivery)</b></td><td style="text-align:right"><b>${TN.money(o.total, data)}</b></td></tr></tbody></table>
      <label for="oStatus">Status</label>
      <select id="oStatus" ${o.status === 'cancelled' ? 'disabled' : ''}>
        ${['new', 'confirmed', 'shipped', 'delivered', 'cancelled'].map(s => `<option value="${s}" ${s === o.status ? 'selected' : ''}>${s}</option>`).join('')}
      </select>
      <p class="mini">Cancelling puts the items back in stock. A cancelled order cannot be reopened.</p>
      <button class="btn" id="oSave" ${o.status === 'cancelled' ? 'disabled' : ''}>Update status</button>`;
    $('oSave').addEventListener('click', async () => {
      const status = $('oStatus').value;
      if (status === 'cancelled' && !confirm('Cancel this order and return the items to stock?')) return;
      const r = await api('/api/orders', 'PATCH', { id: o.id, status });
      if (r.ok) { orders = r.body.orders; renderOrders(); $('oDlg').close(); TN.toast('Order updated'); await loadStore(); renderAll(); }
      else TN.toast((r.body && r.body.error) || 'Could not update');
    });
    $('oDlg').showModal();
  }

  // ---------- dashboard ----------
  function renderDash() {
    if (window.TNDash && data) TNDash.render($('dashBody'), { orders: orders, data: data, ready: !!session.ordersReady });
  }

  // ---------- store templates (themes) ----------
  const THEME_LIST = [
    { id: 'aurora', name: 'Aurora', note: 'Indigo and cyan. Follows light or dark.', colors: ['#f5f6fb', '#4f46e5', '#06b6d4'] },
    { id: 'midnight', name: 'Midnight', note: 'Dark with neon accents.', colors: ['#070b1a', '#6d45f0', '#00e5ff'] },
    { id: 'sunrise', name: 'Sunrise', note: 'Warm orange and pink.', colors: ['#fff7ed', '#c2410c', '#ec4899'] },
    { id: 'mint', name: 'Mint', note: 'Fresh green and blue.', colors: ['#f0fdf8', '#047857', '#0ea5e9'] }
  ];
  let chosenTheme = 'aurora';
  function renderThemes() {
    $('themePick').innerHTML = THEME_LIST.map(t => `<button type="button" class="theme" role="radio" aria-checked="${t.id === chosenTheme}" data-theme-id="${t.id}">
      <div class="sw">${t.colors.map(c => `<i style="background:${c}"></i>`).join('')}</div><b>${esc(t.name)}</b><small>${esc(t.note)}</small></button>`).join('');
  }
  $('themePick').addEventListener('click', e => {
    const b = e.target.closest('[data-theme-id]');
    if (!b) return;
    chosenTheme = b.dataset.themeId;
    TN.applyTheme({ theme: chosenTheme });            // live preview in this admin
    renderThemes();
  });

  // ---------- settings ----------
  function fillSettings() {
    const s = data.settings;
    $('sName').value = s.storeName;
    $('sCur').value = s.currency;
    $('sTag').value = s.tagline;
    $('sWa').value = s.whatsapp;
    $('sFee').value = s.deliveryFee || 0;
    $('sFree').value = s.freeDeliveryOver || 0;
    $('sCode').value = s.currencyCode || 'PKR';
    chosenTheme = s.theme || 'aurora';
    TN.applyTheme({ theme: chosenTheme });
    renderThemes();
    $('sHero').value = s.heroStyle || 'split';
    $('sPromo').value = s.promo === undefined ? 'Order on WhatsApp - cash on delivery' : s.promo;
  }
  $('saveSettings').addEventListener('click', async () => {
    Object.assign(data.settings, {
      storeName: $('sName').value.trim() || 'My Store',
      currency: $('sCur').value.trim() || 'Rs',
      tagline: $('sTag').value.trim(),
      whatsapp: $('sWa').value.replace(/\D/g, ''),
      deliveryFee: Math.max(0, parseInt($('sFee').value, 10) || 0),
      freeDeliveryOver: Math.max(0, parseInt($('sFree').value, 10) || 0),
      currencyCode: ($('sCode').value.trim().toUpperCase() || 'PKR'),
      theme: chosenTheme,
      heroStyle: $('sHero').value,
      promo: $('sPromo').value.trim()
    });
    await persist('Settings saved');
  });

  // ---------- activity ----------
  async function loadActivity() {
    if (!session.ordersReady) { $('aMsg').textContent = 'Add the DATA_KEY secret in Vercel to switch on the activity log.'; return; }
    const r = await api('/api/activity');
    if (!r.ok) { $('aMsg').textContent = (r.body && r.body.error) || 'Could not load'; return; }
    $('aMsg').textContent = r.body.entries.length ? 'Recent admin actions (newest first).' : 'Nothing yet.';
    $('aRows').innerHTML = r.body.entries.map(a =>
      `<tr><td class="mini">${esc(when(a.at))}</td><td>${esc(a.action)}</td><td class="mini">${esc(a.detail)}</td></tr>`).join('');
  }

  // ---------- backup, reset, CSV import ----------
  function download(name, type, text) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type }));
    a.download = name;
    a.click();
    URL.revokeObjectURL(a.href);
  }
  $('exportBtn').addEventListener('click', () => download('technest-backup.json', 'application/json', JSON.stringify(data, null, 2)));

  function markAllStock() { data.products.forEach(p => stockDirty.add(p.id)); }

  $('importFile').addEventListener('change', e => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      let d = null;
      try {
        const text = String(reader.result);
        d = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));
      } catch (err) { /* handled below */ }
      if (!TN.isValid(d)) TN.toast('That file is not a valid backup');
      else { d.rev = data.rev; data = d; markAllStock(); await persist('Backup restored'); }
      $('importFile').value = '';
    };
    reader.readAsText(file);
  });

  $('resetBtn').addEventListener('click', async () => {
    if (!confirm('Replace everything with the sample products? Your current products will be lost.')) return;
    data = Object.assign(TN.published(), { rev: data.rev });
    markAllStock();
    await persist('Reset to sample products');
  });

  function parseCsv(text) {
    const rows = [];
    let row = [], cur = '', quoted = false;
    text = text.replace(/^\uFEFF/, '');
    const endRow = () => { row.push(cur); cur = ''; if (row.some(x => x.trim() !== '')) rows.push(row); row = []; };
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (quoted) {
        if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else quoted = false; } else cur += c;
      } else if (c === '"') quoted = true;
      else if (c === ',') { row.push(cur); cur = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; endRow(); }
      else cur += c;
    }
    endRow();
    return rows;
  }

  $('csvSample').addEventListener('click', () => download('products-sample.csv', 'text/csv',
    'name,category,price,oldPrice,stock,description,image,emoji,badge\n' +
    'Wireless Earbuds,Earbuds & Headphones,3499,4999,25,"Bluetooth 5, charging case",,🎧,New\n' +
    'Webcam 1080p,Webcams,4500,0,10,Full HD webcam with mic,,📷,\n'));

  $('csvFile').addEventListener('change', async e => {
    const file = e.target.files[0];
    if (!file) return;
    const rows = parseCsv(await file.text());
    $('csvFile').value = '';
    if (rows.length < 2) return TN.toast('The CSV has no product rows');
    if (rows.length > 201) return TN.toast('Please import at most 200 rows at a time');
    const head = rows[0].map(h => h.trim().toLowerCase());
    const col = n => head.indexOf(n);
    if (col('name') < 0 || col('category') < 0 || col('price') < 0) return TN.toast('The CSV needs name, category and price columns');
    const get = (r, n) => (col(n) >= 0 ? String(r[col(n)] || '').trim() : '');
    let added = 0;
    for (const r of rows.slice(1)) {
      const name = get(r, 'name');
      const catText = get(r, 'category');
      if (!name || !catText) continue;
      let c = data.categories.find(x => x.id === catText.toLowerCase() || x.name.toLowerCase() === catText.toLowerCase());
      if (!c) {
        let id = TN.slug(catText) || TN.id('c').toLowerCase();
        while (TN.cat(data, id)) id += '-2';
        c = { id, name: catText.slice(0, 40), emoji: '📦' };
        data.categories.push(c);
      }
      const n = v => Math.max(0, Math.round(parseFloat(String(v).replace(/,/g, '')) || 0));
      const id = TN.id('p');
      data.products.unshift({
        id, name, category: c.id, price: n(get(r, 'price')), oldPrice: n(get(r, 'oldprice')), stock: n(get(r, 'stock')),
        emoji: get(r, 'emoji'), image: get(r, 'image'), rating: 0, badge: get(r, 'badge'), featured: false,
        desc: get(r, 'description') || get(r, 'desc')
      });
      stockDirty.add(id);
      added++;
    }
    if (!added) return TN.toast('No valid rows found');
    await persist(added + ' products imported');
  });

  function renderAll() { renderTop(); renderProducts(); renderCats(); renderOrders(); renderDash(); }

  // ---------- start ----------
  const s = await api('/api/session');
  session = s.body || {};
  if (!s.ok) showLogin('Cannot reach the server. Open this page on your live site (or run "vercel dev").');
  else if (!session.configured) showLogin('Admin login is not set up yet. Add ADMIN_PASSWORD_HASH and SESSION_SECRET in Vercel (see README).');
  else if (session.authenticated) showApp();
  else showLogin('');
})();
