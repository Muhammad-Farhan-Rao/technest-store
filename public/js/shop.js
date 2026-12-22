// js/shop.js - the customer-facing store page.
(async function () {
  const $ = id => document.getElementById(id);
  const esc = TN.esc;
  const data = await TN.load();
  const S = data.settings;
  let cat = 'all', query = '', sort = 'featured';

  // ---------- branding from settings ----------
  document.title = S.storeName + ' - ' + S.tagline;
  $('logo').innerHTML = '<span>' + esc(S.storeName) + '</span>';
  $('heroTitle').textContent = S.tagline;
  $('footName').textContent = S.storeName;
  $('footTag').textContent = S.tagline;
  $('footCur').textContent = S.currency;

  // Hero tiles: emojis of featured products.
  const tiles = data.products.filter(p => p.featured).slice(0, 6);
  $('heroArt').innerHTML = tiles.map(p =>
    `<div style="--h:${TN.hue(p.category)}">${esc(p.emoji || '📦')}</div>`).join('');

  // ---------- categories ----------
  function renderChips() {
    const all = [{ id: 'all', name: 'All', emoji: '✨' }].concat(data.categories);
    $('chips').innerHTML = all.map(c =>
      `<button class="chip ${c.id === cat ? 'on' : ''}" data-cat="${esc(c.id)}">${esc(c.emoji || '')} ${esc(c.name)}</button>`).join('');
  }
  $('chips').addEventListener('click', e => {
    const b = e.target.closest('[data-cat]');
    if (!b) return;
    cat = b.dataset.cat;
    renderChips();
    renderGrid();
  });

  // ---------- product grid ----------
  const stars = r => '★'.repeat(Math.round(r)) + '☆'.repeat(5 - Math.round(r));
  const discount = p => (p.oldPrice > p.price ? Math.round((1 - p.price / p.oldPrice) * 100) : 0);
  function stockText(p) {
    if (p.stock <= 0) return '<span class="stock low">Out of stock</span>';
    if (p.stock <= 10) return `<span class="stock low">Only ${p.stock} left</span>`;
    return '<span class="stock in">In stock</span>';
  }

  function visibleProducts() {
    const q = query.trim().toLowerCase();
    let list = data.products.filter(p =>
      (cat === 'all' || p.category === cat) &&
      (!q || (p.name + ' ' + p.desc + ' ' + ((TN.cat(data, p.category) || {}).name || '')).toLowerCase().includes(q)));
    const by = {
      featured: (a, b) => (b.featured - a.featured) || (b.rating - a.rating),
      low: (a, b) => a.price - b.price,
      high: (a, b) => b.price - a.price,
      rating: (a, b) => b.rating - a.rating,
      name: (a, b) => a.name.localeCompare(b.name)
    };
    return list.sort(by[sort]);
  }

  function renderGrid() {
    const list = visibleProducts();
    const c = TN.cat(data, cat);
    $('listTitle').textContent = c ? c.name : 'All products';
    $('empty').classList.toggle('hidden', list.length > 0);
    $('grid').innerHTML = list.map(p => {
      const off = discount(p);
      const cn = (TN.cat(data, p.category) || {}).name || '';
      return `<article class="card">
        <div class="pic-wrap" style="position:relative">${TN.picture(p, data)}
          ${p.badge ? `<span class="badge">${esc(p.badge)}</span>` : ''}
          ${off ? `<span class="off">-${off}%</span>` : ''}</div>
        <div class="body" data-open="${esc(p.id)}">
          <span class="cat">${esc(cn)}</span>
          <h3>${esc(p.name)}</h3>
          <span class="stars" title="${p.rating} out of 5">${stars(p.rating)} <span class="muted">${Number(p.rating).toFixed(1)}</span></span>
          <div class="price">${TN.money(p.price, data)}${off ? `<s>${TN.money(p.oldPrice, data)}</s>` : ''}</div>
          ${stockText(p)}
        </div>
        <div class="foot"><button class="btn" data-add="${esc(p.id)}" ${p.stock <= 0 ? 'disabled' : ''}>${p.stock <= 0 ? 'Sold out' : 'Add to cart'}</button></div>
      </article>`;
    }).join('');
  }
  // The picture container needs position:relative for the badges.
  const fixPic = document.createElement('style');
  fixPic.textContent = '.pic-wrap .pic{aspect-ratio:4/3}.pic-wrap .badge,.pic-wrap .off{z-index:1}';
  document.head.appendChild(fixPic);

  $('grid').addEventListener('click', e => {
    const add = e.target.closest('[data-add]');
    if (add) return addToCart(add.dataset.add);
    const open = e.target.closest('[data-open]');
    if (open) showProduct(open.dataset.open);
  });
  $('search').addEventListener('input', e => { query = e.target.value; renderGrid(); });
  $('sort').addEventListener('change', e => { sort = e.target.value; renderGrid(); });

  // ---------- product dialog ----------
  function showProduct(id) {
    const p = data.products.find(x => x.id === id);
    if (!p) return;
    const off = discount(p);
    $('pbody').innerHTML = `<div class="pic-wrap" style="position:relative">${TN.picture(p, data)}</div>
      <div>
        <span class="cat muted">${esc((TN.cat(data, p.category) || {}).name || '')}</span>
        <h2 style="margin:4px 0">${esc(p.name)}</h2>
        <span class="stars">${stars(p.rating)} <span class="muted">${Number(p.rating).toFixed(1)}</span></span>
        <div class="price" style="font-size:26px;margin:8px 0">${TN.money(p.price, data)}${off ? `<s>${TN.money(p.oldPrice, data)}</s>` : ''}</div>
        <p>${esc(p.desc)}</p>
        <p>${stockText(p)}</p>
        <button class="btn" data-add="${esc(p.id)}" ${p.stock <= 0 ? 'disabled' : ''}>${p.stock <= 0 ? 'Sold out' : 'Add to cart'}</button>
      </div>`;
    $('pdlg').showModal();
  }
  $('pbody').addEventListener('click', e => {
    const add = e.target.closest('[data-add]');
    if (add) { addToCart(add.dataset.add); $('pdlg').close(); }
  });
  $('pclose').addEventListener('click', () => $('pdlg').close());
  $('pdlg').addEventListener('click', e => { if (e.target === $('pdlg')) $('pdlg').close(); });

  // ---------- cart ----------
  function cartLines() {                    // drop products that no longer exist
    return TN.cart.get().map(i => ({ p: data.products.find(p => p.id === i.id), qty: i.qty }))
      .filter(l => l.p && l.p.stock > 0).map(l => ({ p: l.p, qty: Math.min(l.qty, l.p.stock) }));
  }
  function saveLines(lines) { TN.cart.set(lines.map(l => ({ id: l.p.id, qty: l.qty }))); renderCart(); }

  function addToCart(id) {
    const lines = cartLines();
    const hit = lines.find(l => l.p.id === id);
    const p = data.products.find(x => x.id === id);
    if (hit) {
      if (hit.qty >= p.stock) return TN.toast('No more stock for this item');
      hit.qty++;
    } else lines.push({ p, qty: 1 });
    saveLines(lines);
    TN.toast('Added to cart');
  }

  function total(lines) { return lines.reduce((s, l) => s + l.p.price * l.qty, 0); }

  function renderCart() {
    const lines = cartLines();
    const count = lines.reduce((s, l) => s + l.qty, 0);
    $('cartCount').textContent = count;
    $('cartCount').classList.toggle('hidden', count === 0);
    $('checkout').classList.toggle('hidden', lines.length === 0);
    $('cartTotal').textContent = TN.money(total(lines), data);
    $('cartItems').innerHTML = lines.length ? lines.map(l => `<div class="line">
        ${TN.picture(l.p, data)}
        <div><b>${esc(l.p.name)}</b><br><small>${TN.money(l.p.price, data)} each</small>
          <div class="qty"><button data-dec="${esc(l.p.id)}" aria-label="Less">-</button><span>${l.qty}</span><button data-inc="${esc(l.p.id)}" aria-label="More">+</button></div></div>
        <b>${TN.money(l.p.price * l.qty, data)}</b></div>`).join('')
      : '<p class="empty">Your cart is empty.</p>';
  }
  $('cartItems').addEventListener('click', e => {
    const inc = e.target.closest('[data-inc]'), dec = e.target.closest('[data-dec]');
    const id = (inc || dec || {}).dataset ? (inc || dec).dataset[inc ? 'inc' : 'dec'] : null;
    if (!id) return;
    let lines = cartLines();
    const l = lines.find(x => x.p.id === id);
    if (!l) return;
    l.qty += inc ? 1 : -1;
    if (l.qty > l.p.stock) { l.qty = l.p.stock; TN.toast('No more stock for this item'); }
    lines = lines.filter(x => x.qty > 0);
    saveLines(lines);
  });

  const drawer = (on) => { $('drawer').classList.toggle('on', on); $('overlay').classList.toggle('on', on); };
  $('openCart').addEventListener('click', () => drawer(true));
  $('closeCart').addEventListener('click', () => drawer(false));
  $('overlay').addEventListener('click', () => drawer(false));

  // ---------- checkout: send the order on WhatsApp ----------
  function orderText() {
    const lines = cartLines();
    const name = $('cName').value.trim(), phone = $('cPhone').value.trim(), addr = $('cAddr').value.trim();
    if (!lines.length) return null;
    if (!name || !phone || !addr) { TN.toast('Please fill in name, phone and address'); return null; }
    return `New order - ${S.storeName}\n\nName: ${name}\nPhone: ${phone}\nAddress: ${addr}\n\n` +
      lines.map(l => `${l.qty} x ${l.p.name} = ${TN.money(l.p.price * l.qty, data)}`).join('\n') +
      `\n\nTotal: ${TN.money(total(lines), data)}\nPayment: cash on delivery`;
  }
  $('orderBtn').addEventListener('click', () => {
    const text = orderText();
    if (!text) return;
    const number = String(S.whatsapp || '').replace(/\D/g, '');   // digits only
    window.open('https://wa.me/' + number + '?text=' + encodeURIComponent(text), '_blank', 'noopener');
  });
  $('copyBtn').addEventListener('click', async () => {
    const text = orderText();
    if (!text) return;
    try { await navigator.clipboard.writeText(text); TN.toast('Order text copied'); }
    catch (e) { TN.toast('Could not copy. Use the WhatsApp button.'); }
  });

  renderChips();
  renderGrid();
  renderCart();
})();
