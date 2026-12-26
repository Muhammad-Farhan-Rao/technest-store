// js/product.js - the "Add to cart" button on a product page.
(function () {
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-add]');
    if (!b || b.disabled) return;
    const id = b.dataset.add, stock = Number(b.dataset.stock) || 0;
    const items = TN.cart.get();
    const hit = items.find(i => i.id === id);
    if (hit) {
      if (hit.qty >= stock) return TN.toast('No more stock for this item');
      hit.qty += 1;
    } else items.push({ id: id, qty: 1 });
    TN.cart.set(items);
    TN.toast('Added to cart');
  });
})();
