/* VetBA: cabecera de las páginas de barrio y de cada ficha. La misma ciudad de la portada,
   centrada en ese lugar, con las veterinarias que están abiertas en este momento. */
(function () {
  'use strict';
  var box = document.querySelector('.ciudad-fondo'); if (!box || !window.Ciudad) return;
  var D = box.dataset, k = Ciudad.km(+D.lng, +D.lat), ancho = +D.ancho, now = VB.ahora();
  var c = Ciudad(box.querySelector('canvas'), {
    apagadas: true,
    tam: function (W) { return W < 900 ? .95 : 1.2; },
    camaras: [function (W, H) { var ch = W < 900, f = H * 1.1; return { x: k[0], y: k[1], d: f * ancho / (ch ? W : W * .5), t: 58, g: 24, cy: H * (ch ? .27 : .52), f: f, cx: ch ? .5 : .72 }; }]
  });
  Ciudad.cargarBarrios(c);
  fetch('/assets/puntos.json').then(function (r) { return r.json(); }).then(function (l) {
    var pts = l.map(function (p) { return { k: Ciudad.km(p[0], p[1]), on: !!VB.estado(p[2], now).abierto, luz: 0 }; }), yo = null;
    if (D.yo != null) {
      yo = { k: k, on: !!(D.yo && VB.estado(JSON.parse(D.yo), now).abierto), luz: 0 };
      pts = pts.filter(function (p) { return Math.hypot(p.k[0] - k[0], p.k[1] - k[1]) > .02; }).concat(yo);
    }
    c.set({ min: now.min, pts: pts, pick: yo });
  }).catch(function () {});
})();
