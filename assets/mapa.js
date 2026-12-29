/* VetBA: mapa de cada ficha. Se carga recién cuando la persona baja hasta ahí. */
(function () {
  'use strict';
  var m = document.getElementById('mapaFicha'); if (!m) return;
  function cargar() {
    var c = document.createElement('link'); c.rel = 'stylesheet'; c.href = '/vendor/leaflet/leaflet.css'; document.head.appendChild(c);
    var s = document.createElement('script'); s.src = '/vendor/leaflet/leaflet.js';
    s.onload = function () {
      var p = [+m.dataset.lat, +m.dataset.lng], o = L.map(m, { scrollWheelZoom: false, dragging: !matchMedia('(pointer:coarse)').matches, tap: false }).setView(p, 16);
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(o);
      L.circleMarker(p, { radius: 22, stroke: false, fillColor: '#FFC46B', fillOpacity: .28, interactive: false }).addTo(o);
      L.circleMarker(p, { radius: 9, color: '#060A20', weight: 2, fillColor: '#FFC46B', fillOpacity: 1, interactive: false }).addTo(o);
    };
    s.onerror = function () { m.hidden = true; };
    document.head.appendChild(s);
  }
  new IntersectionObserver(function (en, io) { if (en.some(function (e) { return e.isIntersecting; })) { io.disconnect(); cargar(); } }, { rootMargin: '300px' }).observe(m);
})();
