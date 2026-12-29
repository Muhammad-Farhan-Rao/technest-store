// js/dash.js - the Dashboard tab: KPI cards and charts drawn as SVG (no libraries).
// Usage: TNDash.render(element, { orders, data, ready })
(function () {
  const DAY = 86400000;
  const esc = TN.esc;
  const COLORS = { new: '#f59e0b', confirmed: '#3b82f6', shipped: '#8b5cf6', delivered: '#10b981', cancelled: '#f43f5e' };
  const dayStart = t => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };

  // One bucket per day, `days` long, ending `offset` days ago.
  function series(orders, days, offset) {
    const today = dayStart(Date.now());
    const out = [], byDay = new Map();
    for (let i = days - 1; i >= 0; i--) {
      const b = { t: today - (i + offset) * DAY, rev: 0, n: 0 };
      out.push(b); byDay.set(b.t, b);
    }
    orders.forEach(o => {
      const b = byDay.get(dayStart(Date.parse(o.createdAt)));
      if (b) { b.rev += o.total; b.n += 1; }
    });
    return out;
  }
  const sum = (arr, k) => arr.reduce((s, x) => s + x[k], 0);

  function delta(cur, prev) {
    if (!prev) return cur > 0 ? { t: 'New', c: 'up' } : { t: '0%', c: 'flat' };
    const p = Math.round((cur - prev) / prev * 100);
    return { t: (p > 0 ? '+' : '') + p + '%', c: p > 0 ? 'up' : p < 0 ? 'down' : 'flat' };
  }
  const short = n => (n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e3 ? (n / 1e3).toFixed(n >= 1e4 ? 0 : 1) + 'k' : String(Math.round(n)));
  const niceMax = v => { if (v <= 0) return 1; const p = Math.pow(10, Math.floor(Math.log10(v))); return Math.ceil(v / p) * p; };

  function spark(values, id) {
    const W = 200, H = 38, max = Math.max(...values, 1);
    const pts = values.map((v, i) => [i * (W / Math.max(values.length - 1, 1)), H - 4 - (v / max) * (H - 10)]);
    const line = pts.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ');
    return `<svg class="spark-line" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">
      <defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--brand);stop-opacity:.35"/><stop offset="1" style="stop-color:var(--brand);stop-opacity:0"/></linearGradient></defs>
      <polygon points="0,${H} ${line} ${W},${H}" fill="url(#${id})"/>
      <polyline points="${line}" fill="none" style="stroke:var(--brand)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
  }

  function bars(days, data) {
    const W = 560, H = 200, L = 34, B = 22, T = 8;
    const max = niceMax(Math.max(...days.map(d => d.rev)));
    const bw = (W - L - 6) / days.length;
    let g = '';
    [0, 0.5, 1].forEach(f => {
      const y = T + (H - B - T) * (1 - f);
      g += `<line x1="${L}" x2="${W}" y1="${y}" y2="${y}"/><text x="${L - 6}" y="${y + 3}" text-anchor="end">${short(max * f)}</text>`;
    });
    days.forEach((d, i) => {
      const h = (H - B - T) * (d.rev / max);
      const x = L + i * bw + bw * 0.18, w = bw * 0.64;
      const label = new Date(d.t).toLocaleDateString([], { day: 'numeric', month: 'short' });
      g += `<rect class="bar" x="${x.toFixed(1)}" y="${(H - B - h).toFixed(1)}" width="${w.toFixed(1)}" height="${Math.max(h, d.rev ? 2 : 0).toFixed(1)}" rx="4"><title>${esc(label)}: ${esc(TN.money(d.rev, data))} (${d.n} order${d.n === 1 ? '' : 's'})</title></rect>`;
      if (i % 2 === 0 || days.length < 8) g += `<text x="${(x + w / 2).toFixed(1)}" y="${H - 6}" text-anchor="middle">${esc(label)}</text>`;
    });
    return `<svg class="bars" viewBox="0 0 ${W} ${H}" role="img" aria-label="Revenue per day for the last ${days.length} days">
      <defs><linearGradient id="barGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--brand2)"/><stop offset="1" style="stop-color:var(--brand)"/></linearGradient></defs>${g}</svg>`;
  }

  function donut(orders) {
    const R = 52, C = 2 * Math.PI * R, total = orders.length;
    const statuses = Object.keys(COLORS);
    let off = 0, rings = '';
    statuses.forEach(s => {
      const n = orders.filter(o => o.status === s).length;
      if (!n) return;
      const len = n / total * C;
      rings += `<circle cx="70" cy="70" r="${R}" fill="none" stroke="${COLORS[s]}" stroke-width="18" stroke-dasharray="${len.toFixed(2)} ${(C - len).toFixed(2)}" stroke-dashoffset="${(-off).toFixed(2)}" transform="rotate(-90 70 70)"><title>${esc(s)}: ${n}</title></circle>`;
      off += len;
    });
    const legend = statuses.map(s => `<div><i style="background:${COLORS[s]}"></i>${esc(s)} <b>${orders.filter(o => o.status === s).length}</b></div>`).join('');
    return `<div class="donut-wrap"><svg class="donut" viewBox="0 0 140 140" role="img" aria-label="Orders by status">
      <circle cx="70" cy="70" r="${R}" fill="none" style="stroke:var(--line)" stroke-width="18"/>${rings}
      <text class="center" x="70" y="72">${total}</text><text class="center-sub" x="70" y="88">ORDERS</text></svg>
      <div class="legend">${legend}</div></div>`;
  }

  function render(el, o) {
    const data = o.data, orders = o.orders || [];
    const live = orders.filter(x => x.status !== 'cancelled');
    const low = data.products.filter(p => p.stock > 0 && p.stock <= 10).length;
    const out = data.products.filter(p => p.stock <= 0).length;
    const lowList = data.products.filter(p => p.stock <= 10).sort((a, b) => a.stock - b.stock).slice(0, 6);

    const lowHtml = `<div class="cardx"><h3>Stock to watch</h3><p class="sub">Products with 10 or fewer left</p>
      ${lowList.length ? `<table class="mini-table"><tbody>${lowList.map(p =>
        `<tr><td>${esc(p.name)}</td><td style="text-align:right"><b style="color:${p.stock <= 0 ? 'var(--danger)' : 'inherit'}">${p.stock <= 0 ? 'Out' : p.stock + ' left'}</b></td></tr>`).join('')}</tbody></table>`
        : '<p class="empty-note">Everything is well stocked.</p>'}</div>`;

    if (!o.ready) {
      el.innerHTML = `<div class="notice">Orders are not switched on yet, so sales charts are hidden. Add the <b>DATA_KEY</b> secret in Vercel (see README) and redeploy.</div>
        <div class="kpis">${kpi('📦', 'Products', data.products.length, null, [])}${kpi('⚠️', 'Low stock', low, null, [])}${kpi('🚫', 'Out of stock', out, null, [])}</div>${lowHtml}`;
      return;
    }

    const cur = series(live, 14, 0), prev = series(live, 14, 14);
    const revCur = sum(cur, 'rev'), revPrev = sum(prev, 'rev');
    const nCur = sum(cur, 'n'), nPrev = sum(prev, 'n');
    const avg = nCur ? Math.round(revCur / nCur) : 0;
    const pending = orders.filter(x => x.status === 'new').length;

    // Top sellers (all time, not cancelled)
    const sold = new Map();
    live.forEach(ord => ord.lines.forEach(l => sold.set(l.name, (sold.get(l.name) || 0) + l.qty)));
    const top = [...sold.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
    const topMax = top.length ? top[0][1] : 1;
    const recent = orders.slice(0, 5);

    el.innerHTML = `
      <div class="kpis">
        ${kpi('💰', 'Revenue · 14 days', TN.money(revCur, data), delta(revCur, revPrev), cur.map(d => d.rev))}
        ${kpi('🧾', 'Orders · 14 days', nCur, delta(nCur, nPrev), cur.map(d => d.n))}
        ${kpi('🕒', 'Waiting for you', pending, null, [])}
        ${kpi('📉', 'Low / out of stock', low + ' / ' + out, null, [])}
      </div>
      <div class="charts">
        <div class="cardx"><h3>Revenue</h3><p class="sub">Last 14 days · average order ${esc(TN.money(avg, data))}</p>${bars(cur, data)}</div>
        <div class="cardx"><h3>Orders by status</h3><p class="sub">All time</p>${donut(orders)}</div>
      </div>
      <div class="lists">
        <div class="cardx"><h3>Top sellers</h3><p class="sub">Units sold</p>
          ${top.length ? `<ul class="rank">${top.map(t => `<li><div class="row"><span>${esc(t[0])}</span><b>${t[1]}</b></div><div class="track"><div class="fill" style="width:${Math.round(t[1] / topMax * 100)}%"></div></div></li>`).join('')}</ul>` : '<p class="empty-note">No sales yet. Your best sellers will appear here.</p>'}</div>
        <div class="cardx"><h3>Recent orders</h3><p class="sub">Newest first</p>
          ${recent.length ? `<table class="mini-table"><tbody>${recent.map(r => `<tr><td><b>${esc(r.id)}</b><div class="mini">${esc(r.customer.name)}</div></td><td>${esc(TN.money(r.total, data))}</td><td><span class="pill ${esc(r.status)}">${esc(r.status)}</span></td></tr>`).join('')}</tbody></table>` : '<p class="empty-note">No orders yet.</p>'}</div>
        ${lowHtml}
      </div>`;
  }

  let sparkId = 0;
  function kpi(icon, label, value, d, values) {
    return `<div class="kpi"><div class="lbl"><span class="dot" aria-hidden="true">${icon}</span>${esc(label)}</div>
      <div class="val">${esc(value)}</div>
      ${d ? `<span class="delta ${d.c}" title="Compared with the 14 days before">${esc(d.t)} vs previous</span>` : '<span class="mini">&nbsp;</span>'}
      ${values.length ? spark(values, 'sg' + (++sparkId)) : ''}</div>`;
  }

  window.TNDash = { render };
})();
