/* VetBA: ordena las guardias desde tu barrio y filtra las veterinarias de un barrio.
   Todo está en el HTML: sin este archivo la página se lee igual. */
(function () {
  'use strict';
  var $ = function (s) { return document.querySelector(s); }, todos = function (s, d) { return [].slice.call((d || document).querySelectorAll(s)); };

  /* ---------- urgencias: la más cercana primero ---------- */
  var caja = $('#cerca');
  if (caja) {
    var desde = $('#desde'), ubicar = $('#ubicar'), msg = $('#cercaMsg'), orden = $('#orden'), zonas = $('#zonas'), saltos = $('.saltos');
    var tarjetas = todos('.guardia', zonas).map(function (el) { return { el: el, marca: el.parentNode, sigue: el.nextElementSibling }; });
    var km = function (a, b, c, d) { var r = Math.PI / 180, x = (d - b) * r * Math.cos((a + c) / 2 * r), y = (c - a) * r; return 6371 * Math.sqrt(x * x + y * y); };
    var txt = function (d) { return d < 1 ? Math.max(1, Math.round(d * 10)) * 100 + ' m' : d.toFixed(1).replace('.', ',') + ' km'; };
    caja.hidden = false;
    orden.className = 'cards';
    function ordenar(lat, lng, donde) {
      tarjetas.forEach(function (t) { t.d = t.el.dataset.lat ? km(lat, lng, +t.el.dataset.lat, +t.el.dataset.lng) : Infinity; });
      tarjetas.slice().sort(function (a, b) { return a.d - b.d; }).forEach(function (t) {
        var s = t.el.querySelector('.dist'); s.hidden = t.d === Infinity; s.textContent = t.d === Infinity ? '' : 'A ' + txt(t.d);
        orden.appendChild(t.el);
      });
      orden.hidden = false; zonas.hidden = true; if (saltos) saltos.hidden = true;
      msg.innerHTML = '';
      msg.append('Ordenadas desde ' + donde + ', en línea recta. ');
      var b = document.createElement('button'); b.type = 'button'; b.className = 'lnk'; b.textContent = 'Volver a ver por zona'; b.onclick = volver; msg.append(b);
      msg.scrollIntoView({ block: 'start' });
    }
    function volver() {
      tarjetas.slice().reverse().forEach(function (t) { t.el.querySelector('.dist').hidden = true; t.marca.insertBefore(t.el, t.sigue); });
      orden.hidden = true; zonas.hidden = false; if (saltos) saltos.hidden = false; desde.value = '';
      msg.textContent = 'Las ordenamos de la más cercana a la más lejana.'; desde.focus();
    }
    // En la página de una zona faltan guardias de zonas vecinas que pueden quedar más cerca: se ordena en la lista completa.
    var irAOrdenar = function (q) { desde.value = ''; location.href = '/urgencias-24-horas?' + q; };
    desde.addEventListener('change', function () { if (!saltos) { if (desde.value) irAOrdenar('desde=' + encodeURIComponent(desde.options[desde.selectedIndex].text)); return; } if (!desde.value) return orden.hidden ? null : volver(); var p = desde.value.split(','); ordenar(+p[0], +p[1], desde.options[desde.selectedIndex].text); });
    if (!('geolocation' in navigator)) ubicar.hidden = true;
    ubicar.addEventListener('click', function () {
      if (!saltos) return irAOrdenar('ubicar=1');
      msg.textContent = 'Buscando tu ubicación…';
      navigator.geolocation.getCurrentPosition(function (p) { desde.value = ''; ordenar(p.coords.latitude, p.coords.longitude, 'tu ubicación'); },
        function () { msg.textContent = 'No pudimos obtener tu ubicación. Elegí tu barrio de la lista.'; }, { timeout: 10000, maximumAge: 300000 });
    });
    if (saltos) {
      var q = new URLSearchParams(location.search), pedido = q.get('desde');
      if (pedido) { var op = todos('option', desde).filter(function (x) { return x.value && x.text === pedido; })[0]; if (op) { desde.value = op.value; desde.dispatchEvent(new Event('change')); } }
      else if (q.get('ubicar')) ubicar.click();
    }
  }

  /* ---------- barrio: el botón fijo se va cuando la guardia ya está a la vista ---------- */
  var g = $('#guardia'), fab = $('.urg-fab');
  if (g && fab) new IntersectionObserver(function (en) { fab.classList.toggle('oculto', en[0].isIntersecting); }, { rootMargin: '0px 0px -180px' }).observe(g);

  /* ---------- barrio: abiertas ahora, domingos, 24 h ---------- */
  var f = $('#filtros');
  if (f) {
    var cards = todos('.card', f.nextElementSibling), vacio = document.createElement('p');
    vacio.className = 'state'; vacio.hidden = true; f.nextElementSibling.after(vacio);
    var abierta = function (c) { return !!c.querySelector('.st.abierto,.st.pronto,.st.h24'); };
    var ops = [['Todas', function () { return true; }], ['Abiertas ahora', abierta], ['Abren domingo', function (c) { return 'dom' in c.dataset; }], ['24 horas', function (c) { return !!c.querySelector('.st.h24'); }]];
    ops.forEach(function (o, i) {
      var n = cards.filter(o[1]).length; if (i > 1 && !n) return;
      var b = document.createElement('button'); b.type = 'button'; b.className = 'filtro'; b.setAttribute('aria-pressed', i === 0);
      b.innerHTML = o[0] + ' <small>' + n + '</small>';
      b.onclick = function () {
        todos('.filtro', f).forEach(function (x) { x.setAttribute('aria-pressed', x === b); });
        cards.forEach(function (c) { c.hidden = !o[1](c); });
        vacio.hidden = n > 0; vacio.textContent = VB.esFeriado(VB.ahora().fecha) ? 'Hoy es feriado: no sabemos cuáles abren. Llamá para confirmar o mirá la guardia 24 h.' : 'Ninguna de las que publican horario figura abierta en este momento. Mirá la guardia 24 h más cercana.';
      };
      f.appendChild(b);
    });
    f.hidden = false;
  }
})();
