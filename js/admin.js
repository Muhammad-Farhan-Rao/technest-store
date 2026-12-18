// js/admin.js - add / edit products and categories, change settings.
// Everything is saved in this browser (localStorage). Use "Publish & Backup"
// to download store.js and put it in data/store.js so customers see it.
(function () {
  const $ = id => document.getElementById(id);
  const esc = TN.esc;
  let data = TN.load();
  let editingProduct = null;      // product id, or null when adding
  let editingCat = null;          // category id, or null when adding
  let image = '';                 // photo being edited in the product form

  function persist() {
    if (!TN.save(data)) TN.toast('Browser storage is full. Use a smaller photo or an image link.');
    renderAll();
  }

  // ---------- tabs, stats, notice ----------
  $('tabs').addEventListener('click', e => {
    const b = e.target.closest('[data-tab]');
    if (!b) return;
    document.querySelectorAll('.tab').forEach(t => t.classList.toggle('on', t === b));
    ['products', 'categories', 'settings', 'backup'].forEach(n =>
      $('tab-' + n).classList.toggle('hidden', n !== b.dataset.tab));
  });

  function renderTop() {
    const low = data.products.filter(p => p.stock > 0 && p.stock <= 10).length;
    const out = data.products.filter(p => p.stock <= 0).length;
    $('stats').innerHTML = [['Products', data.products.length], ['Categories', data.categories.length],
      ['Low stock', low], ['Out of stock', out]]
      .map(s => `<div class="stat"><b>${s[1]}</b><span class="muted">${s[0]}</span></div>`).join('');
    $('notice').innerHTML = TN.hasLocalChanges()
      ? '<b>You have unpublished changes.</b> They are saved in this browser only. Open <b>Publish &amp; Backup</b> to put them live.'
      : 'Showing the published store. Any change you make is saved in this browser until you publish it (see <b>Publish &amp; Backup</b>).';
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
      return `<tr>
        <td><div class="thumb" style="--h:${TN.hue(p.category)}">${p.image ? `<img src="${esc(p.image)}" alt="">` : esc(p.emoji || '📦')}</div></td>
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
    $('fPrev').innerHTML = image ? `<img src="${esc(image)}" alt="">` : esc($('fEmoji').value || '📦');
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
    $('fRating').value = p ? p.rating : 4.5;
    $('fDesc').value = p ? p.desc : '';
    $('fFeat').checked = p ? !!p.featured : false;
    image = p ? p.image : '';
    $('fImgUrl').value = image.startsWith('data:') ? '' : image;
    $('fImgFile').value = '';
    showPreview();
    $('pDlg').showModal();
  }
  $('addProduct').addEventListener('click', () => openProduct(null));
  $('pCancel').addEventListener('click', () => $('pDlg').close());
  $('fEmoji').addEventListener('input', showPreview);
  $('fImgUrl').addEventListener('input', e => { image = e.target.value.trim(); showPreview(); });
  $('fImgClear').addEventListener('click', () => { image = ''; $('fImgUrl').value = ''; $('fImgFile').value = ''; showPreview(); });

  // Shrink uploaded photos so they fit in browser storage.
  $('fImgFile').addEventListener('change', e => {
    const file = e.target.files[0];
    if (!file) return;
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const scale = Math.min(1, 600 / Math.max(img.width, img.height));
      const cv = document.createElement('canvas');
      cv.width = Math.round(img.width * scale);
      cv.height = Math.round(img.height * scale);
      cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
      image = cv.toDataURL('image/jpeg', 0.8);
      $('fImgUrl').value = '';
      URL.revokeObjectURL(url);
      showPreview();
    };
    img.onerror = () => TN.toast('Could not read that image');
    img.src = url;
  });

  $('pForm').addEventListener('submit', e => {
    e.preventDefault();
    const num = (id, fallback) => { const v = parseFloat($(id).value); return isNaN(v) ? fallback : v; };
    const item = {
      id: editingProduct || TN.id('p'),
      name: $('fName').value.trim(),
      category: $('fCat').value,
      price: Math.max(0, num('fPrice', 0)),
      oldPrice: Math.max(0, num('fOld', 0)),
      stock: Math.max(0, Math.floor(num('fStock', 0))),
      emoji: $('fEmoji').value.trim(),
      image: image,
      rating: Math.min(5, Math.max(0, num('fRating', 4.5))),
      badge: $('fBadge').value.trim(),
      featured: $('fFeat').checked,
      desc: $('fDesc').value.trim()
    };
    if (!item.name) return TN.toast('Please enter a name');
    const i = data.products.findIndex(p => p.id === item.id);
    if (i >= 0) data.products[i] = item; else data.products.unshift(item);
    $('pDlg').close();
    persist();
    TN.toast('Product saved');
  });

  $('pRows').addEventListener('click', e => {
    const ed = e.target.closest('[data-edit]'), del = e.target.closest('[data-del]');
    if (ed) openProduct(ed.dataset.edit);
    if (del && confirm('Delete this product?')) {
      data.products = data.products.filter(p => p.id !== del.dataset.del);
      persist();
      TN.toast('Product deleted');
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
  $('cForm').addEventListener('submit', e => {
    e.preventDefault();
    const name = $('gName').value.trim();
    if (!name) return TN.toast('Please enter a name');
    if (editingCat) {
      const c = TN.cat(data, editingCat);
      c.name = name;
      c.emoji = $('gEmoji').value.trim();
    } else {
      let id = TN.slug(name) || TN.id('c');
      while (TN.cat(data, id)) id += '-2';              // keep ids unique
      data.categories.push({ id: id, name: name, emoji: $('gEmoji').value.trim() });
    }
    $('cDlg').close();
    persist();
    TN.toast('Category saved');
  });
  $('cRows').addEventListener('click', e => {
    const ed = e.target.closest('[data-cedit]'), del = e.target.closest('[data-cdel]');
    if (ed) openCat(ed.dataset.cedit);
    if (del) {
      const n = data.products.filter(p => p.category === del.dataset.cdel).length;
      if (n) return TN.toast('Move or delete its ' + n + ' product(s) first');
      if (confirm('Delete this category?')) {
        data.categories = data.categories.filter(c => c.id !== del.dataset.cdel);
        persist();
      }
    }
  });

  // ---------- settings ----------
  function fillSettings() {
    $('sName').value = data.settings.storeName;
    $('sCur').value = data.settings.currency;
    $('sTag').value = data.settings.tagline;
    $('sWa').value = data.settings.whatsapp;
  }
  $('saveSettings').addEventListener('click', () => {
    data.settings.storeName = $('sName').value.trim() || 'My Store';
    data.settings.currency = $('sCur').value.trim() || 'Rs';
    data.settings.tagline = $('sTag').value.trim();
    data.settings.whatsapp = $('sWa').value.replace(/\D/g, '');
    persist();
    TN.toast('Settings saved');
  });

  // ---------- publish & backup ----------
  $('exportBtn').addEventListener('click', () => {
    const text = '// Store data. Replace data/store.js in your project with this file.\n' +
      'window.TN_DEFAULT = ' + JSON.stringify(data, null, 2) + ';\n';
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'text/javascript' }));
    a.download = 'store.js';
    a.click();
    URL.revokeObjectURL(a.href);
  });

  $('importFile').addEventListener('change', e => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        let text = String(reader.result);
        const start = text.indexOf('{'), end = text.lastIndexOf('}');   // works for .js and .json
        const d = JSON.parse(text.slice(start, end + 1));
        if (!d.settings || !Array.isArray(d.categories) || !Array.isArray(d.products)) throw new Error('shape');
        data = d;
        persist();
        fillSettings();
        TN.toast('Imported');
      } catch (err) { TN.toast('That file is not a valid store file'); }
      $('importFile').value = '';
    };
    reader.readAsText(file);
  });

  $('resetBtn').addEventListener('click', () => {
    if (!confirm('Discard all changes made in this browser and go back to the published store?')) return;
    TN.resetLocal();
    data = TN.published();
    fillSettings();
    renderAll();
    TN.toast('Back to the published store');
  });

  function renderAll() { renderTop(); renderProducts(); renderCats(); }
  fillSettings();
  renderAll();
})();
