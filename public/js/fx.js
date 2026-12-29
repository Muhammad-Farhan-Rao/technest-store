// js/fx.js - motion effects: scroll reveal, tilt cards, hero parallax and the 3D product ring.
// No libraries. Everything is skipped for visitors who ask for reduced motion.
(function () {
  const FX = (window.FX = {});
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  // ---------- scroll reveal: elements with data-reveal fade in as they appear ----------
  const io = !reduce && 'IntersectionObserver' in window
    ? new IntersectionObserver(entries => {
        entries.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
      }, { threshold: 0.12 })
    : null;
  FX.reveal = root => {
    if (reduce) return;
    (root || document).querySelectorAll('[data-reveal]:not(.reveal)').forEach((el, i) => {
      el.classList.add('reveal');
      el.style.setProperty('--d', i % 8);
      if (io) io.observe(el); else el.classList.add('in');
    });
  };

  // ---------- tilt: cards lean towards the mouse and catch a little light ----------
  if (fine && !reduce) {
    let cur = null;
    const reset = c => { c.classList.remove('tilting'); c.style.transform = ''; };
    document.addEventListener('pointermove', e => {
      const card = e.target.closest ? e.target.closest('.card') : null;
      if (cur && cur !== card) reset(cur);
      cur = card;
      if (!card) return;
      const r = card.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      card.classList.add('tilting');
      card.style.setProperty('--mx', (x * 100).toFixed(1) + '%');
      card.style.setProperty('--my', (y * 100).toFixed(1) + '%');
      card.style.transform = `perspective(800px) rotateX(${((0.5 - y) * 9).toFixed(2)}deg) rotateY(${((x - 0.5) * 11).toFixed(2)}deg) translateZ(6px)`;
    });
    document.addEventListener('pointerout', e => { if (cur && !cur.contains(e.relatedTarget)) { reset(cur); cur = null; } });
  }

  // ---------- hero scene: follows the mouse ----------
  FX.scene = scene => {
    if (!scene || reduce || !fine) return;
    scene.addEventListener('pointermove', e => {
      const r = scene.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
      scene.style.setProperty('--ry', (-22 + x * 34).toFixed(1) + 'deg');
      scene.style.setProperty('--rx', (14 - y * 26).toFixed(1) + 'deg');
    });
    scene.addEventListener('pointerleave', () => { scene.style.removeProperty('--ry'); scene.style.removeProperty('--rx'); });
  };

  // ---------- 3D ring: products on a turning carousel ----------
  // Needs at least 3 items. Buttons always work; it also turns slowly by itself
  // (paused on hover/focus, and never for reduced-motion visitors).
  FX.ring = (wrap, ring, items, prevBtn, nextBtn) => {
    const n = items.length;
    if (n < 3) return false;
    const step = 360 / n;
    const radius = Math.round(105 / Math.tan(Math.PI / n)) + 40;      // item is 210px wide
    ring.style.setProperty('--step', step + 'deg');
    ring.style.setProperty('--r', radius + 'px');
    items.forEach((el, i) => el.style.setProperty('--i', i));

    let angle = 0, target = 0, paused = false, visible = true, last = performance.now(), lastFocus = 0;
    const apply = () => ring.style.setProperty('--a', angle.toFixed(2) + 'deg');
    const front = () => ((Math.round(-target / step) % n) + n) % n;
    // Only the product facing you can be reached with the Tab key.
    const focusable = () => { const f = front(); items.forEach((el, i) => { el.tabIndex = i === f ? 0 : -1; }); };
    const move = dir => { target += dir * step; if (reduce) angle = target; apply(); focusable(); };
    prevBtn.addEventListener('click', () => move(1));
    nextBtn.addEventListener('click', () => move(-1));

    wrap.addEventListener('pointerenter', () => { paused = true; });
    wrap.addEventListener('pointerleave', () => { paused = false; });
    wrap.addEventListener('focusin', () => { paused = true; });
    wrap.addEventListener('focusout', () => { paused = false; });
    if ('IntersectionObserver' in window) new IntersectionObserver(e => { visible = e[0].isIntersecting; }).observe(wrap);

    focusable();
    apply();
    if (reduce) return true;
    const tick = now => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (visible) {
        if (!paused) target -= 6 * dt;                              // slow drift
        angle += (target - angle) * Math.min(1, dt * 8);            // smooth easing
        apply();
        if (now - lastFocus > 300) { focusable(); lastFocus = now; }
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    return true;
  };

  document.addEventListener('DOMContentLoaded', () => FX.reveal());
  if (document.readyState !== 'loading') FX.reveal();
})();
