/* VetBA: reglas de horario, compartidas por la portada, las fichas y las páginas de barrio.
   Regla de oro: nada figura "Abierto" si no hay un horario cargado para ese día.
   Formato de `horarios` en docs/DATA_SCHEMA.md. */
(function (w) {
  'use strict';
  var DIAS = ['dom', 'lun', 'mar', 'mie', 'jue', 'vie', 'sab'];
  var TXT = { dom: 'domingo', lun: 'lunes', mar: 'martes', mie: 'miércoles', jue: 'jueves', vie: 'viernes', sab: 'sábado' };

  /* Feriados nacionales y días no laborables. Un horario semanal no dice qué pasa un feriado,
     así que esos días solo cuentan como abiertas las que figuran 24 h.
     Actualizar una vez por año con el calendario oficial. El 20/11/2027 puede trasladarse. */
  var FERIADOS = ['2026-12-25', '2027-01-01', '2027-02-08', '2027-02-09', '2027-03-24', '2027-03-25', '2027-03-26', '2027-04-02', '2027-05-01', '2027-05-25', '2027-06-20', '2027-06-21', '2027-07-09', '2027-08-16', '2027-10-11', '2027-11-20', '2027-12-08', '2027-12-25', '2028-01-01'];
  var VISPERAS = ['12-24', '12-31']; // desde las 13 h muchos cierran antes

  function ahora(d) {
    var p = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Buenos_Aires', year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(d || new Date());
    var g = function (t) { return (p.find(function (x) { return x.type === t; }) || {}).value; };
    return { dia: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(g('weekday')), min: (parseInt(g('hour'), 10) % 24) * 60 + parseInt(g('minute'), 10), fecha: g('year') + '-' + g('month') + '-' + g('day') };
  }
  function hhmm(m) { m = ((m % 1440) + 1440) % 1440; return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); }
  function esFeriado(f) { return !!f && FERIADOS.indexOf(f) >= 0; }
  function esVispera(n) { return !!n.fecha && VISPERAS.indexOf(n.fecha.slice(5)) >= 0 && n.min >= 780; }

  // null = no informado · [] = cerrado · [[ini, fin], ...] en minutos (fin puede pasar 1440)
  function franjas(h, dia) {
    var v = h[DIAS[dia]];
    if (!Array.isArray(v)) return null;
    return v.map(function (f) {
      var m = /^(\d{1,2}):(\d{2})\s*-\s*(\d{1,2}):(\d{2})$/.exec(String(f));
      if (!m) return null;
      var a = +m[1] * 60 + +m[2], b = +m[3] * 60 + +m[4];
      if (b <= a) b += 1440;
      return [a, b];
    }).filter(Boolean).sort(function (x, y) { return x[0] - y[0]; });
  }
  function abierto(cierra, now) {
    var falta = cierra - now.min;
    return falta <= 30 ? { k: 'pronto', txt: 'Cierra en ' + falta + ' min', abierto: true, falta: falta } : { k: 'abierto', txt: 'Abierto, cierra ' + hhmm(cierra), abierto: true, falta: falta };
  }
  function estado(h, now) {
    if (!h || typeof h !== 'object') return { k: 'desconocido', txt: 'Horario sin confirmar' };
    if (h['24h']) return { k: 'h24', txt: 'Abierto 24 h', abierto: true };
    now = now || ahora();
    if (esFeriado(now.fecha)) return { k: 'feriado', txt: 'Feriado: llamá para confirmar' };
    var hoy = franjas(h, now.dia), ayer = franjas(h, (now.dia + 6) % 7), i, f, d;
    if (ayer) for (i = 0; i < ayer.length; i++) if (ayer[i][1] > 1440 && now.min < ayer[i][1] - 1440) return abierto(ayer[i][1] - 1440, now);
    if (hoy) for (i = 0; i < hoy.length; i++) if (now.min >= hoy[i][0] && now.min < hoy[i][1]) return esVispera(now) ? { k: 'feriado', txt: 'Víspera de feriado: llamá antes' } : abierto(hoy[i][1], now);
    if (!hoy) return { k: 'desconocido', txt: 'Horario de hoy sin confirmar' };
    for (i = 0; i < hoy.length; i++) if (hoy[i][0] > now.min) return { k: 'cerrado', txt: 'Abre a las ' + hhmm(hoy[i][0]) };
    for (i = 1; i <= 7; i++) {
      d = (now.dia + i) % 7; f = franjas(h, d);
      if (!f) return { k: 'cerrado', txt: 'Cerrado ahora' };
      if (f.length) return { k: 'cerrado', txt: 'Abre ' + (i === 1 ? 'mañana' : 'el ' + TXT[DIAS[d]]) + ' a las ' + hhmm(f[0][0]) };
    }
    return { k: 'cerrado', txt: 'Cerrado ahora' };
  }

  // Semana en barras de 0 a 24 h. Sirve en la ficha y en su página.
  function semanaHTML(h, now) {
    if (!h) return '';
    now = now || ahora();
    var out = '';
    for (var i = 1; i <= 7; i++) {
      var d = i % 7, f = h['24h'] ? [[0, 1440]] : franjas(h, d), hoy = d === now.dia, txt, barras = '';
      if (f === null) txt = 'Sin dato';
      else if (!f.length) txt = 'Cerrado';
      else if (f.length === 1 && f[0][0] === 0 && f[0][1] >= 1440) txt = '24 h';
      else txt = f.map(function (x) { return hhmm(x[0]) + ' a ' + hhmm(x[1]); }).join(' y ');
      (f || []).forEach(function (x) { var a = x[0] / 14.4, b = Math.min(x[1], 1440) / 14.4; barras += '<i style="left:' + a.toFixed(2) + '%;width:' + (b - a).toFixed(2) + '%"></i>'; });
      out += '<li class="' + (hoy ? 'hoy' : '') + '"><b>' + TXT[DIAS[d]] + '</b><span class="barra" aria-hidden="true">' + barras + (hoy ? '<em style="left:' + (now.min / 14.4).toFixed(2) + '%"></em>' : '') + '</span><span class="hs-t">' + txt + '</span></li>';
    }
    return '<ul class="semana">' + out + '</ul>';
  }
  w.VB = { DIAS: DIAS, DIAS_TXT: TXT, ahora: ahora, hhmm: hhmm, franjas: franjas, estado: estado, esFeriado: esFeriado, esVispera: esVispera, semanaHTML: semanaHTML };

  // Páginas estáticas: completa los horarios en vivo y mide los contactos.
  w.va = w.va || function () { (w.vaq = w.vaq || []).push(arguments); };
  if (w.document && document.documentElement.dataset.estatica) {
    document.querySelectorAll('[data-h]').forEach(function (el) {
      try { var h = JSON.parse(el.getAttribute('data-h')), e = estado(h); el.className = 'st ' + e.k; el.textContent = e.txt; } catch (x) {}
    });
    document.querySelectorAll('[data-semana]').forEach(function (el) { try { el.innerHTML = semanaHTML(JSON.parse(el.getAttribute('data-semana'))); } catch (x) {} });
    document.addEventListener('click', function (e) {
      var t = e.target.closest('[data-track]');
      if (t && !/^(Llamar|WhatsApp|Como llegar)$/.test(t.dataset.track)) { try { w.va('event', { name: t.dataset.track, data: { ficha: t.dataset.id + ':' + t.dataset.slug, origen: t.dataset.origen || 'seo' } }); } catch (x) {} }
    });
  }
})(typeof window === 'undefined' ? globalThis : window);
