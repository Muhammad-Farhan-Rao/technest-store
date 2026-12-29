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
  // Last two words of the headline get the gradient
  const words = S.tagline.split(' ');
  const cut = Math.max(0, words.length - 2);
  $('heroTitle').innerHTML = esc(words.slice(0, cut).join(' ')) + (cut ? ' ' : '') + '<span class="grad">' + esc(words.slice(cut).join(' ')) + '</span>';
  $('footName').textContent = S.storeName;
  $('footTag').textContent = S.tagline;
  $('footCur').textContent = S.currency;

  TN.applyTheme(S);
  if (S.promo) $('promo').textContent = S.promo; else $('promo').classList.add('hidden');
  if (S.heroStyle === 'center') document.querySelector('.hero').classList.add('hero-center');
  document.querySelectorAll('.feature, .sec-head').forEach(el => el.setAttribute('data-reveal', ''));

  // 3D hero scene: product emojis on floating slabs
  const hot = data.products.filter(p => p.featured);
  $('stage').innerHTML = (hot.length >= 4 ? hot : data.products).slice(0, 4).map((p, i) =>
    `<div class="slab s${i + 1}" style="--h:${TN.hue(p.category)}">${esc(p.emoji || '📦')}</div>`).join('');
  if (window.FX) FX.scene($('scene'));

  // Trending ring (needs at least 3 products)
  const ringProducts = (hot.length >= 3 ? hot : data.products).slice(0, 8);
  if (window.FX && ringProducts.length >= 3) {
    $('ring').innerHTML = ringProducts.map(p =>
      `<a class="ring-item" href="${esc(TN.productUrl(p))}" aria-label="${esc(p.name)}, ${esc(TN.money(p.price, data))}">${TN.picture(p, data)}<div class="meta"><b>${esc(p.name)}</b><span class="p">${TN.money(p.price, data)}</span></div></a>`).join('');
    if (FX.ring($('ringWrap'), $('ring'), [...$('ring').children], $('ringPrev'), $('ringNext')))
      $('trending').classList.remove('hidden');
  }

  // ---------- categories ----------
  const wanted = new URLSearchParams(location.search).get('cat');
  if (wanted && TN.cat(data, wanted)) cat = wanted;

  function renderChips() {
    const all = [{ id: 'all', name: 'All', emoji: '✨' }].concat(data.categories);
    $('chips').innerHTML = all.map(c =>
      `<button class="chip ${c.id === cat ? 'on' : ''}" data-cat="${esc(c.id)}" aria-pressed="${c.id === cat}">${esc(c.emoji || '')} ${esc(c.name)}</button>`).join('');
  }
  $('chips').addEventListener('click', e => {
    const b = e.target.closest('[data-cat]');
    if (!b) return;
    cat = b.dataset.cat;
    renderChips();
    renderGrid();
  });

  // ---------- product grid ----------
  const discount = p => (p.oldPrice > p.price ? Math.round((1 - p.price / p.oldPrice) * 100) : 0);
  function stockText(p) {
    if (p.stock <= 0) return '<span class="stock low">Out of stock</span>';
    if (p.stock <= 10) return `<span class="stock low">Only ${p.stock} left</span>`;
    return '<span class="stock in">In stock</span>';
  }

  function visibleProducts() {
    const q = query.trim().toLowerCase();
    const list = data.products.filter(p =>
      (cat === 'all' || p.category === cat) &&
      (!q || (p.name + ' ' + p.desc + ' ' + ((TN.cat(data, p.category) || {}).name || '')).toLowerCase().includes(q)));
    const by = {
      featured: (a, b) => (b.featured - a.featured) || a.name.localeCompare(b.name),
      low: (a, b) => a.price - b.price,
      high: (a, b) => b.price - a.price,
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
      return `<article class="card" data-reveal>
        <div class="pic-wrap" style="position:relative">${TN.picture(p, data)}
          ${p.badge ? `<span class="badge">${esc(p.badge)}</span>` : ''}
          ${off ? `<span class="off">-${off}%</span>` : ''}</div>
        <div class="body">
          <span class="cat">${esc(cn)}</span>
          <h3><a class="plink" href="${esc(TN.productUrl(p))}">${esc(p.name)}</a></h3>
          <div class="price">${TN.money(p.price, data)}${off ? `<s>${TN.money(p.oldPrice, data)}</s>` : ''}</div>
          ${stockText(p)}
        </div>
        <div class="foot"><button class="btn" data-add="${esc(p.id)}" ${p.stock <= 0 ? 'disabled' : ''} aria-label="Add ${esc(p.name)} to cart">${p.stock <= 0 ? 'Sold out' : 'Add to cart'}</button></div>
      </article>`;
    }).join('');
    if (window.FX) FX.reveal($('grid'));
  }
  const fixPic = document.createElement('style');
  fixPic.textContent = '.pic-wrap .pic{aspect-ratio:4/3}.pic-wrap .badge,.pic-wrap .off{z-index:1}';
  document.head.appendChild(fixPic);

  $('grid').addEventListener('click', e => {
    const add = e.target.closest('[data-add]');
    if (add) addToCart(add.dataset.add);
  });
  $('search').addEventListener('input', e => { query = e.target.value; renderGrid(); });
  $('sort').addEventListener('change', e => { sort = e.target.value; renderGrid(); });

  // ---------- cart ----------
  function cartLines() {                    // drop products that no longer exist or sold out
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

  const subtotal = lines => lines.reduce((s, l) => s + l.p.price * l.qty, 0);
  // Estimate only. The server works out the real delivery fee and total.
  const deliveryFor = sub => (S.freeDeliveryOver > 0 && sub >= S.freeDeliveryOver ? 0 : (S.deliveryFee || 0));

  function renderCart() {
    const lines = cartLines();
    const count = lines.reduce((s, l) => s + l.qty, 0);
    const sub = subtotal(lines), del = deliveryFor(sub);
    $('cartCount').textContent = count;
    $('cartCount').classList.toggle('hidden', count === 0);
    $('checkout').classList.toggle('hidden', lines.length === 0 || !$('done').classList.contains('hidden'));
    $('cartSub').textContent = TN.money(sub, data);
    $('cartDel').textContent = del ? TN.money(del, data) : 'Free';
    $('cartTotal').textContent = TN.money(sub + del, data);
    if (!$('done').classList.contains('hidden')) { $('cartItems').innerHTML = ''; return; }
    $('cartItems').innerHTML = lines.length ? lines.map(l => `<div class="line">
        ${TN.picture(l.p, data)}
        <div><b>${esc(l.p.name)}</b><br><small>${TN.money(l.p.price, data)} each</small>
          <div class="qty"><button data-dec="${esc(l.p.id)}" aria-label="One less ${esc(l.p.name)}">-</button><span>${l.qty}</span><button data-inc="${esc(l.p.id)}" aria-label="One more ${esc(l.p.name)}">+</button></div></div>
        <b>${TN.money(l.p.price * l.qty, data)}</b></div>`).join('')
      : '<p class="empty">Your cart is empty.</p>';
  }
  $('cartItems').addEventListener('click', e => {
    const inc = e.target.closest('[data-inc]'), dec = e.target.closest('[data-dec]');
    const id = inc ? inc.dataset.inc : dec ? dec.dataset.dec : null;
    if (!id) return;
    let lines = cartLines();
    const l = lines.find(x => x.p.id === id);
    if (!l) return;
    l.qty += inc ? 1 : -1;
    if (l.qty > l.p.stock) { l.qty = l.p.stock; TN.toast('No more stock for this item'); }
    lines = lines.filter(x => x.qty > 0);
    saveLines(lines);
  });

  // ---------- drawer: keyboard friendly (focus moves in, Tab stays inside, Esc closes) ----------
  let lastFocus = null;
  const drawer = $('drawer');
  drawer.inert = true;
  function openDrawer() {
    lastFocus = document.activeElement;
    drawer.inert = false;
    drawer.setAttribute('aria-hidden', 'false');
    drawer.classList.add('on');
    $('overlay').classList.add('on');
    $('closeCart').focus();
  }
  function closeDrawer() {
    drawer.classList.remove('on');
    $('overlay').classList.remove('on');
    drawer.setAttribute('aria-hidden', 'true');
    drawer.inert = true;
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  $('openCart').addEventListener('click', openDrawer);
  $('closeCart').addEventListener('click', closeDrawer);
  $('overlay').addEventListener('click', closeDrawer);
  document.addEventListener('keydown', e => {
    if (!drawer.classList.contains('on')) return;
    if (e.key === 'Escape') return closeDrawer();
    if (e.key !== 'Tab') return;
    const f = [...drawer.querySelectorAll('button, input, textarea, a[href], select')].filter(x => !x.disabled && x.offsetParent !== null);
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });

  // ---------- checkout: the SERVER prices the order and keeps the stock ----------
  let lastMessage = '';
  $('checkout').addEventListener('submit', async e => {
    e.preventDefault();
    const lines = cartLines();
    $('cErr').textContent = '';
    if (!lines.length) return;
    $('orderBtn').disabled = true;
    $('orderBtn').textContent = 'Placing order...';
    let r = null, body = null;
    try {
      r = await fetch('/api/order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: $('cName').value, phone: $('cPhone').value, city: $('cCity').value, address: $('cAddr').value,
          website: $('cWeb').value,
          items: lines.map(l => ({ id: l.p.id, qty: l.qty }))
        })
      });
      body = await r.json();
    } catch (err) { /* handled below */ }
    $('orderBtn').disabled = false;
    $('orderBtn').textContent = 'Place order';
    if (!r) { $('cErr').textContent = 'Could not reach the shop. Check your internet and try again.'; return; }
    if (!r.ok) { $('cErr').textContent = (body && body.error) || 'Could not place the order.'; return; }

    lastMessage = body.message || '';
    const number = String(body.whatsapp || '').replace(/\D/g, '');
    $('doneId').textContent = body.orderId;
    $('waBtn').href = 'https://wa.me/' + number + '?text=' + encodeURIComponent(lastMessage);
    TN.cart.set([]);
    $('done').classList.remove('hidden');
    $('checkout').classList.add('hidden');
    renderCart();
    $('waBtn').focus();
  });
  $('copyBtn').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(lastMessage); TN.toast('Order text copied'); }
    catch (err) { TN.toast('Could not copy. Use the WhatsApp button.'); }
  });
  $('againBtn').addEventListener('click', () => {
    $('done').classList.add('hidden');
    renderCart();
    closeDrawer();
    location.reload();                       // refresh stock numbers
  });

  renderChips();
  renderGrid();
  renderCart();
  if (new URLSearchParams(location.search).get('cart') === '1') openDrawer();
})();
