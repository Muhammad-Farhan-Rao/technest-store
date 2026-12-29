// js/theme-boot.js - runs first, so the chosen theme shows with no colour flash.
(function () {
  try {
    var t = localStorage.getItem('technest-theme');
    if (t && /^(aurora|midnight|sunrise|mint)$/.test(t)) document.documentElement.setAttribute('data-theme', t);
  } catch (e) { /* storage blocked: the default theme is used */ }
})();
