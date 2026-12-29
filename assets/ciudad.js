/* VetBA: Buenos Aires de noche. Dibuja la ciudad en perspectiva o vista desde arriba.
   Cada luz ámbar es una veterinaria real que está abierta a la hora elegida.
   Las calles, la costa y las luces frías de fondo son ilustrativas. */
(function (w) {
  'use strict';
  var RAD = Math.PI / 180, LNG0 = -58.44, LAT0 = -34.6, KX = 111.32 * Math.cos(34.6 * RAD), KY = 110.95;
  var km = function (g, t) { return [(g - LNG0) * KX, (t - LAT0) * KY]; };
  var QUIETO = w.matchMedia && matchMedia('(prefers-reduced-motion:reduce)').matches;
  var COSTA = [[-58.75, -34.33], [-58.62, -34.385], [-58.555, -34.42], [-58.503, -34.462], [-58.474, -34.503], [-58.456, -34.53], [-58.436, -34.541], [-58.405, -34.556], [-58.372, -34.577], [-58.35, -34.6], [-58.338, -34.622], [-58.342, -34.637], [-58.31, -34.652], [-58.255, -34.69], [-58.215, -34.72], [-58.15, -34.752], [-58.02, -34.80], [-57.92, -34.845], [-57.72, -34.91]].map(function (p) { return km(p[0], p[1]); });
  var TIERRA = COSTA.concat([[90, -60], [40, -90], [-90, -80], [-90, 60]]);
  var AVENIDAS = [
    [[-58.371, -34.608], [-58.41, -34.61], [-58.46, -34.628], [-58.53, -34.639], [-58.62, -34.651], [-58.73, -34.655]],
    [[-58.375, -34.592], [-58.42, -34.58], [-58.455, -34.56], [-58.47, -34.54], [-58.49, -34.5], [-58.512, -34.468], [-58.56, -34.44]],
    [[-58.456, -34.535], [-58.49, -34.55], [-58.515, -34.585], [-58.531, -34.615], [-58.528, -34.655], [-58.49, -34.69], [-58.462, -34.706]],
    [[-58.365, -34.625], [-58.44, -34.63], [-58.5, -34.632], [-58.56, -34.625], [-58.66, -34.63]],
    [[-58.47, -34.54], [-58.52, -34.51], [-58.565, -34.49], [-58.63, -34.46], [-58.73, -34.42]],
    [[-58.381, -34.592], [-58.379, -34.625], [-58.37, -34.655], [-58.36, -34.7], [-58.39, -34.76], [-58.4, -34.82]],
    [[-58.36, -34.64], [-58.31, -34.68], [-58.25, -34.725], [-58.2, -34.765], [-58.06, -34.85], [-57.95, -34.92]],
    [[-58.42, -34.6], [-58.46, -34.59], [-58.51, -34.585], [-58.56, -34.565], [-58.62, -34.55], [-58.7, -34.54]],
    [[-58.45, -34.66], [-58.5, -34.7], [-58.54, -34.76], [-58.58, -34.83]]
  ];
  function azar(s) { return function () { s = (s * 16807) % 2147483647; return s / 2147483647; }; }
  function dentro(p, pol) { var c = false, i, j; for (i = 0, j = pol.length - 1; i < pol.length; j = i++) if ((pol[i][1] > p[1]) !== (pol[j][1] > p[1]) && p[0] < (pol[j][0] - pol[i][0]) * (p[1] - pol[i][1]) / (pol[j][1] - pol[i][1]) + pol[i][0]) c = !c; return c; }

  // Alumbrado: filas de luces en cuadrícula, más densas hacia el centro. Sale siempre igual.
  function alumbrado(n) {
    var r = azar(4127), out = [], i, k;
    for (i = 0; i < n; i++) {
      var ang = r() * 6.283, d = Math.pow(r(), .72) * 34, x = Math.cos(ang) * d, y = Math.sin(ang) * d, giro = (Math.floor(x / 7) * 13 + Math.floor(y / 7) * 29) % 5 * 9 * RAD + .35, dir = giro + (r() < .5 ? 0 : 1.5708), largo = 6 + Math.floor(r() * 16), brillo = (.35 + r() * .65) * (1 - d / 46);
      for (k = 0; k < largo; k++) { var p = [x + Math.cos(dir) * k * .13, y + Math.sin(dir) * k * .13]; if (dentro(p, TIERRA)) out.push(p[0], p[1], brillo); }
    }
    AVENIDAS.forEach(function (a) {
      a = a.map(function (p) { return km(p[0], p[1]); });
      for (i = 1; i < a.length; i++) { var dx = a[i][0] - a[i - 1][0], dy = a[i][1] - a[i - 1][1], L = Math.hypot(dx, dy), m = Math.round(L / .2); for (k = 0; k < m; k++) out.push(a[i - 1][0] + dx * k / m, a[i - 1][1] + dy * k / m, 1.35); }
    });
    return new Float32Array(out);
  }

  var CIELO = [ // minuto, cielo arriba, horizonte, suelo
    [0, '#04071A', '#141F52', '#050920'], [330, '#04071A', '#141F52', '#050920'], [390, '#0A1238', '#8A4A46', '#081030'], [480, '#0C2450', '#C08A62', '#0A1A3E'],
    [600, '#0D2C5E', '#4D86B8', '#0B2148'], [1020, '#0D2C5E', '#5A8FBC', '#0B2148'], [1170, '#0C2150', '#D08A50', '#0A1A3E'], [1230, '#0A1440', '#B4553C', '#081132'], [1290, '#060A26', '#33285E', '#060B26'], [1440, '#04071A', '#141F52', '#050920']
  ].map(function (c) { return [c[0]].concat(c.slice(1).map(function (h) { return [1, 3, 5].map(function (i) { return parseInt(h.substr(i, 2), 16); }); })); });
  function cielo(min) {
    for (var i = 1; i < CIELO.length; i++) if (min <= CIELO[i][0]) break;
    i = Math.min(i, CIELO.length - 1); var a = CIELO[i - 1], b = CIELO[i], t = (min - a[0]) / (b[0] - a[0]);
    return [1, 2, 3].map(function (k) { return a[k].map(function (v, j) { return Math.round(v + (b[k][j] - v) * t); }); });
  }
  var css = function (c, a) { return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + (a == null ? 1 : a) + ')'; };
  function brillo(px, stops) { var c = document.createElement('canvas'); c.width = c.height = px; var x = c.getContext('2d'), g = x.createRadialGradient(px / 2, px / 2, 0, px / 2, px / 2, px / 2); stops.forEach(function (s) { g.addColorStop(s[0], s[1]); }); x.fillStyle = g; x.fillRect(0, 0, px, px); return c; }
  var suave = function (t) { return t * t * (3 - 2 * t); }, mez = function (a, b, t) { return a + (b - a) * t; };

  /* op: {camaras:[{x,y,d|ancho,t,g,cy}, ...], libre:bool, lugares:[[texto,lng,lat]]}. El estado se cambia con .set() */
  w.Ciudad = function (cv, op) {
    var x = cv.getContext('2d'), W = 0, H = 0, dpr = 1, S = { s: 0, min: 1260, pts: [], user: null, cerca: [], pick: null, polis: null }, U = 0, mx = 0, mxT = 0, visto = false, raf = 0, ult = 0;
    var chico = w.innerWidth < 700, polvo = alumbrado(chico ? 190 : 330);
    var LUZ = brillo(96, [[0, 'rgba(255,226,170,1)'], [.09, 'rgba(255,205,122,.95)'], [.24, 'rgba(255,176,72,.38)'], [.55, 'rgba(255,150,50,.1)'], [1, 'rgba(255,140,40,0)']]);
    var AZUL = brillo(96, [[0, 'rgba(255,255,255,1)'], [.12, 'rgba(205,226,255,.95)'], [.3, 'rgba(120,170,255,.4)'], [1, 'rgba(90,140,255,0)']]);
    var C = {};
    function camara() {
      var A = op.camaras[0](W, H), B = op.camaras[1] ? op.camaras[1](W, H, S) : A, e = suave(S.s);
      if (S.user && op.camaras[1]) { var far = Math.max.apply(null, [1.2].concat(S.cerca.map(function (p) { return Math.hypot(p.k[0] - S.user.k[0], p.k[1] - S.user.k[1]); }))), cer = { x: S.user.k[0], y: S.user.k[1], d: 0, t: B.t, g: B.g, cy: B.cy, f: B.f }; cer.d = B.f / (Math.min(W, H) * .3 / Math.min(far * 1.15, 14)); ['x', 'y', 'd'].forEach(function (k) { B[k] = mez(B[k], cer[k], suave(U)); }); }
      ['x', 'y', 't', 'g', 'cy', 'f'].forEach(function (k) { C[k] = mez(A[k], B[k], e); }); C.d = Math.exp(mez(Math.log(A.d), Math.log(B.d), e));
      var vaiven = QUIETO ? 0 : mx * 6 * (1 - e), g = (C.g + vaiven) * RAD;
      C.sg = Math.sin(g); C.cg = Math.cos(g); C.st = Math.sin(C.t * RAD); C.ct = Math.cos(C.t * RAD); C.hor = C.ct > .999 ? -1e4 : C.cy - C.f * C.ct / Math.max(.001, C.st); C.cx = W * (A.cx == null ? .5 : mez(A.cx, B.cx == null ? .5 : B.cx, e));
    }
    var P = [0, 0, 0];
    function pro(px, py, h) {
      var a = px - C.x, b = py - C.y, rx = a * C.cg - b * C.sg, ry = a * C.sg + b * C.cg, z = C.d + ry * C.st - (h || 0) * C.ct;
      if (z < C.d * .08) return false; var k = C.f / z; P[0] = C.cx + rx * k; P[1] = C.cy - (ry * C.ct + (h || 0) * C.st) * k; P[2] = k; return true;
    }
    function linea(x, l, cierra) { var on = false; x.beginPath(); for (var i = 0; i < l.length; i++) { if (!pro(l[i][0], l[i][1])) { on = false; continue; } on ? x.lineTo(P[0], P[1]) : x.moveTo(P[0], P[1]); on = true; } if (cierra) x.closePath(); }
    var costaFina = []; COSTA.forEach(function (p, i) { if (!i) return; for (var k = 0; k < 8; k++) costaFina.push([mez(COSTA[i - 1][0], p[0], k / 8), mez(COSTA[i - 1][1], p[1], k / 8)]); });

    // El fondo (cielo, calles, barrios) solo se vuelve a dibujar cuando cambia la cámara o la hora.
    var capa = document.createElement('canvas'), fx = capa.getContext('2d'), clave = '';
    function fondo(e) {
      var k = [C.x, C.y, C.d, C.t, C.sg, C.cy, C.f, C.cx, S.min, W, H, dpr, S.polis ? 1 : 0].join(); if (k === clave) return; clave = k;
      if (capa.width !== cv.width || capa.height !== cv.height) { capa.width = cv.width; capa.height = cv.height; }
      var x = fx;
      var c = cielo(S.min), dia = Math.max(0, Math.sin((S.min - 400) / 820 * Math.PI)), i;
      x.setTransform(dpr, 0, 0, dpr, 0, 0); x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1;
      x.fillStyle = css(c[2]); x.fillRect(0, 0, W, H);
      var hor = C.hor;
      if (hor > -40) {
        var g = x.createLinearGradient(0, 0, 0, Math.max(1, hor)); g.addColorStop(0, css(c[0])); g.addColorStop(1, css(c[1])); x.fillStyle = g; x.fillRect(0, 0, W, hor + 1);
        g = x.createLinearGradient(0, hor, 0, hor + H * .26); g.addColorStop(0, css(c[1], .72)); g.addColorStop(.35, css(c[1], .2)); g.addColorStop(1, css(c[1], 0)); x.fillStyle = g; x.fillRect(0, hor, W, H * .26);
        if (dia < .35) { var r = azar(77); x.fillStyle = '#DCE6FF'; for (i = 0; i < 70; i++) { var ex = r() * W, ey = r() * hor * .8, a = r(); x.globalAlpha = (.35 - dia) * a * 1.5; x.fillRect(ex, ey, a > .85 ? 1.6 : 1, a > .85 ? 1.6 : 1); } x.globalAlpha = 1; }
      }
      if (S.polis) { x.lineWidth = 1; x.strokeStyle = 'rgba(150,180,255,' + (.07 + e * .13) + ')'; x.fillStyle = 'rgba(120,155,255,' + (.035 + e * .035) + ')'; S.polis.forEach(function (q) { linea(x, q, true); x.fill(); x.stroke(); }); }
      x.strokeStyle = 'rgba(160,190,255,' + (.18 + e * .16) + ')'; x.lineWidth = 1.2; linea(x, costaFina); x.stroke();
      // alumbrado
      var k0 = C.f / C.d, tam = 1.05; x.globalCompositeOperation = 'lighter';
      for (var pas = 0; pas < 3; pas++) {
        x.fillStyle = pas === 0 ? 'rgba(118,148,235,.42)' : pas === 1 ? 'rgba(175,196,255,.6)' : 'rgba(255,214,160,.66)'; x.globalAlpha = (1 - dia * .45) * (1 - e * .3);
        for (i = 0; i < polvo.length; i += 3) { var b = polvo[i + 2]; if ((b < .42 ? 0 : b < 1.2 ? 1 : 2) !== pas) continue; if (!pro(polvo[i], polvo[i + 1])) continue; if (P[0] < 0 || P[0] > W || P[1] < 0 || P[1] > H) continue; var q = Math.max(.7, Math.min(2.6, tam * Math.pow(P[2] / k0, .8))); x.fillRect(P[0], P[1], q, q); }
      }
      x.globalAlpha = 1;
    }
    function dibujar() {
      if (!W || !H) return; camara(); var e = suave(S.s), i, p, k0 = C.f / C.d, c2 = cielo(S.min)[2]; fondo(e);
      x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; x.drawImage(capa, 0, 0); x.setTransform(dpr, 0, 0, dpr, 0, 0);
      // veterinarias
      var base = op.tam ? op.tam(W, H, e) : 1, ahora = performance.now();
      x.globalCompositeOperation = 'source-over'; x.fillStyle = 'rgba(170,190,240,.55)';
      for (i = 0; i < S.pts.length; i++) { p = S.pts[i]; p.x = null; if (!pro(p.k[0], p.k[1])) continue; if (P[0] < -30 || P[0] > W + 30 || P[1] < -30 || P[1] > H + 60) continue; p.x = P[0]; p.y = P[1]; p.z = P[2] / k0; if (p.luz < .5 && (e > .3 || op.apagadas)) { x.globalAlpha = op.apagadas ? .55 : (e - .3) * 1.1; x.beginPath(); x.arc(p.x, p.y, 1.9 * base, 0, 7); x.fill(); } }
      x.globalAlpha = 1; x.globalCompositeOperation = 'lighter';
      for (i = 0; i < S.pts.length; i++) {
        p = S.pts[i]; if (p.x == null || p.luz <= .02) continue;
        var esc = Math.pow(Math.min(5, p.z), .85) * base, tit = QUIETO ? 1 : 1 + Math.sin(ahora / 900 + i * 2.1) * .07, R = 46 * esc * p.luz * tit, alto = 0;
        if (C.st > .2) { pro(p.k[0], p.k[1], .95 * p.luz); alto = p.y - P[1]; if (alto > 3) { var gr = x.createLinearGradient(0, p.y, 0, p.y - alto); gr.addColorStop(0, 'rgba(255,196,107,' + .75 * p.luz + ')'); gr.addColorStop(1, 'rgba(255,196,107,0)'); x.fillStyle = gr; var an = Math.max(1, 1.5 * esc); x.fillRect(p.x - an / 2, p.y - alto, an, alto); } }
        x.globalAlpha = Math.min(1, p.luz); x.drawImage(LUZ, p.x - R / 2, p.y - R / 2, R, R);
      }
      x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
      if (op.lugares && e > .5) {
        x.font = '500 13px Archivo,sans-serif'; x.textAlign = 'center'; x.lineJoin = 'round'; x.lineWidth = 4; x.strokeStyle = css(c2, .85); x.fillStyle = 'rgba(214,224,250,' + (e - .5) * 1.5 + ')'; x.globalAlpha = (e - .5) * 2;
        op.lugares.forEach(function (l) { var q = km(l[1], l[2]); if (pro(q[0], q[1]) && P[0] > 44 && P[0] < W - 44 && P[1] > (W < 900 ? 190 : 120) && P[1] < H - (W < 900 ? 250 : 220)) { x.strokeText(l[0], P[0], P[1]); x.fillText(l[0], P[0], P[1]); } }); x.globalAlpha = 1;
      }
      if (S.user && e > .4 && pro(S.user.k[0], S.user.k[1])) {
        var ux = P[0], uy = P[1]; x.lineWidth = 1.6; x.strokeStyle = 'rgba(200,220,255,.75)'; x.setLineDash([2, 6]); x.lineCap = 'round';
        S.cerca.forEach(function (n) { if (n.x == null) return; x.beginPath(); x.moveTo(ux, uy); x.quadraticCurveTo((ux + n.x) / 2, Math.min(uy, n.y) - 26, n.x, n.y); x.stroke(); }); x.setLineDash([]);
        x.drawImage(AZUL, ux - 26, uy - 26, 52, 52);
      }
      if (S.pick && S.pick.x != null) { x.strokeStyle = '#FFF3DC'; x.lineWidth = 2; x.beginPath(); x.arc(S.pick.x, S.pick.y, 15, 0, 7); x.stroke(); }
    }
    function paso(t) {
      raf = 0; if (!visto || document.hidden) return; var mueve = false, i, p, v;
      for (i = 0; i < S.pts.length; i++) { p = S.pts[i]; v = p.on ? 1 : 0; if (Math.abs(p.luz - v) > .015) { p.luz = QUIETO ? v : p.luz + (v - p.luz) * .13; mueve = true; } else p.luz = v; }
      if (Math.abs(mxT - mx) > .002) { mx += (mxT - mx) * .06; mueve = true; }
      var ut = S.user ? 1 : 0; if (Math.abs(U - ut) > .004) { U = QUIETO ? ut : U + (ut - U) * .07; mueve = true; } else U = ut;
      if (mueve || sucio || (!QUIETO && t - ult > 66)) { dibujar(); ult = t; sucio = false; }
      if (!QUIETO || mueve) pedir();
    }
    var sucio = true; function pedir() { if (!raf && visto) raf = requestAnimationFrame(paso); }
    function medir() { var nw = cv.clientWidth, nh = cv.clientHeight; if (!nw || !nh) return; W = nw; H = nh; dpr = Math.min(chico ? 2 : 1.5, w.devicePixelRatio || 1); cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); sucio = true; dibujar(); pedir(); }
    if ('ResizeObserver' in w) new ResizeObserver(medir).observe(cv); else w.addEventListener('resize', medir);
    new IntersectionObserver(function (en) { visto = en[en.length - 1].isIntersecting; if (visto) { sucio = true; pedir(); } }).observe(cv);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) { sucio = true; pedir(); } });
    if (op.libre !== false && matchMedia('(hover:hover)').matches) w.addEventListener('pointermove', function (ev) { mxT = ev.clientX / w.innerWidth - .5; pedir(); }, { passive: true });
    medir();
    return {
      set: function (o) { for (var k in o) S[k] = o[k]; sucio = true; pedir(); }, estado: S, dibujar: dibujar,
      tocar: function (cx, cy) { var q = cv.getBoundingClientRect(), a = cx - q.left, b = cy - q.top, m = 30 * 30, sel = null; S.pts.forEach(function (p) { if (p.x == null) return; var d = (p.x - a) * (p.x - a) + (p.y - b) * (p.y - b) - (p.on ? 160 : 0); if (d < m) { m = d; sel = p; } }); return sel; }
    };
  };
  w.Ciudad.km = km;
  w.Ciudad.cargarBarrios = function (c) { fetch('/assets/caba.json').then(function (r) { return r.json(); }).then(function (g) { c.set({ polis: g.map(function (p) { return p.map(function (q) { return km(q[0], q[1]); }); }) }); }).catch(function () {}); };
})(window);
