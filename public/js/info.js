// js/info.js - fills the store name and WhatsApp link on the help page.
(async function () {
  const data = await TN.load();
  const S = data.settings;
  TN.applyTheme(S);
  document.querySelectorAll('.storeName').forEach(el => { el.textContent = S.storeName; });
  document.getElementById('logo').innerHTML = '<span>' + TN.esc(S.storeName) + '</span>';
  const number = String(S.whatsapp || '').replace(/\D/g, '');
  const link = document.getElementById('waLink');
  if (number) {
    link.href = 'https://wa.me/' + number;
    document.getElementById('contactLine').textContent = 'WhatsApp: +' + number;
  } else {
    link.classList.add('hidden');
    document.getElementById('contactLine').textContent = 'Contact details are coming soon.';
  }
})();
