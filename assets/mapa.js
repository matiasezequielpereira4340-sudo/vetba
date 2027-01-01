/* VetBA: mapa de cada ficha y de las guardias. Se carga recién cuando la persona baja hasta ahí. */
(function () {
  'use strict';
  var m = document.getElementById('mapaFicha') || document.getElementById('mapaGuardias'); if (!m) return;
  var P = m.dataset.puntos ? JSON.parse(m.dataset.puntos) : null; // [lat, lng, nombre, barrio, ficha]
  function cargar() {
    var c = document.createElement('link'); c.rel = 'stylesheet'; c.href = '/vendor/leaflet/leaflet.css'; document.head.appendChild(c);
    var s = document.createElement('script'); s.src = '/vendor/leaflet/leaflet.js';
    s.onload = function () {
      var tactil = matchMedia('(pointer:coarse)').matches, o = L.map(m, { scrollWheelZoom: false, dragging: !tactil, tap: false });
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(o);
      function luz(p) {
        L.circleMarker(p, { radius: 22, stroke: false, fillColor: '#FFC46B', fillOpacity: .28, interactive: false }).addTo(o);
        return L.circleMarker(p, { radius: 9, color: '#060A20', weight: 2, fillColor: '#FFC46B', fillOpacity: 1, interactive: !!P }).addTo(o);
      }
      if (!P) { var p = [+m.dataset.lat, +m.dataset.lng]; o.setView(p, 16); luz(p); return; }
      o.fitBounds(P.map(function (x) { return [x[0], x[1]]; }), { padding: [34, 34], maxZoom: 14 });
      if (tactil) o.on('click zoomend', function () { o.dragging.enable(); }); // con el dedo, el mapa se mueve recién cuando lo tocás: así no traba la página
      P.forEach(function (x) {
        var d = document.createElement('div'), b = document.createElement('b'), a = document.createElement('a');
        b.textContent = x[2]; a.href = '/ficha/' + x[4]; a.textContent = 'Ver teléfono y cómo llegar';
        d.append(b, document.createElement('br'), x[3], document.createElement('br'), a);
        luz([x[0], x[1]]).bindPopup(d).bindTooltip(x[2]);
      });
    };
    s.onerror = function () { m.hidden = true; };
    document.head.appendChild(s);
  }
  new IntersectionObserver(function (en, io) { if (en.some(function (e) { return e.isIntersecting; })) { io.disconnect(); cargar(); } }, { rootMargin: '300px' }).observe(m);
})();
