/* VetBA: cuenta los toques en Llamar, WhatsApp y Cómo llegar de cada ficha.
   No manda datos de quien toca. Si algo falla, los botones siguen funcionando igual. */
(function () {
  'use strict';
  var URL_TOQUE = 'https://qglieqpcmmffgxijbysb.supabase.co/rest/v1/rpc/vetba_toque?apikey=sb_publishable__LvGauGTXdwY8sfRs5pNcQ_tmtavQlf';
  var BOTONES = { 'Llamar': 'llamar', 'WhatsApp': 'whatsapp', 'Como llegar': 'como_llegar' };

  // De dónde vino la visita, en cinco grupos. Se recuerda hasta que se cierra la pestaña.
  function fuente() {
    var p = new URLSearchParams(location.search), g = function (k) { return (p.get(k) || '').toLowerCase(); }, pago = /^(cpc|ppc|paid)/.test(g('utm_medium')), v = '', r = '';
    if (p.has('gclid') || p.has('gbraid') || p.has('wbraid') || (pago && /google/.test(g('utm_source')))) v = 'google_ads';
    else if (p.has('fbclid') || /facebook|instagram|meta|tiktok|whatsapp/.test(g('utm_source'))) v = 'redes';
    var antes = sessionStorage.getItem('vetba_fuente');
    if (!v && antes) return antes;
    if (!v) {
      try { r = new URL(document.referrer).hostname; } catch (e) {}
      v = !r || r === location.hostname ? 'directo' : /(^|\.)google\./.test(r) ? 'google' : /(^|\.)(facebook|instagram|tiktok|youtube|whatsapp|t|x|twitter)\.(com|co)$/.test(r) ? 'redes' : 'otro';
    }
    sessionStorage.setItem('vetba_fuente', v);
    return v;
  }
  var F = 'otro';
  try { F = fuente(); } catch (e) {}

  document.addEventListener('click', function (e) {
    try {
      var t = e.target.closest && e.target.closest('[data-track]');
      if (!t || !e.isTrusted || navigator.webdriver) return;
      var b = BOTONES[t.dataset.track], id = t.dataset.id;
      if (!b || !/^[1-9]\d{0,5}$/.test(id || '')) return;
      fetch(URL_TOQUE, { method: 'POST', mode: 'no-cors', credentials: 'omit', keepalive: true, headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ f: +id, b: b, o: t.dataset.origen || 'recordatorios', s: F }) }).catch(function () {});
    } catch (x) {}
  }, true);
})();
