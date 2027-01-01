/* VetBA: portada. Lee /data.json. Las reglas de horario están en /assets/horario.js. */
'use strict';
/* CONFIG: editá estos valores. Si INSTAGRAM o FACEBOOK quedan vacíos, el ícono no se muestra. */
const CONFIG = {
  WHATSAPP_CONTACTO: '5491160374306',
  EMAIL_CONTACTO: 'contacto@vetba.com.ar',
  INSTAGRAM: '',
  FACEBOOK: '',
  DATA_URL: '/data.json',
  PAGE_SIZE: innerWidth < 700 ? 6 : 12,
  DEBUG_TRACKING: /[?&]debug=1/.test(location.search)
};

/* ---------- utilidades ---------- */
function trackEvent(name, data) {
  try { window.va('event', { name: name, data: data || {} }); } catch (e) {}
  if (CONFIG.DEBUG_TRACKING) console.log('[track]', name, data);
}
const $ = (s, el) => (el || document).querySelector(s);
const $$ = (s, el) => Array.from((el || document).querySelectorAll(s));
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const slugify = (s) => norm(s).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const svg = (id) => '<svg class="ico" aria-hidden="true"><use href="#i-' + id + '"/></svg>';
const nf1 = new Intl.NumberFormat('es-AR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const nf0 = new Intl.NumberFormat('es-AR');
const plural = (n, s, p) => nf0.format(n) + ' ' + (n === 1 ? s : p);
const waLink = (num, msg) => 'https://wa.me/' + String(num).replace(/\D/g, '') + (msg ? '?text=' + encodeURIComponent(msg) : '');
const mailLink = (subject) => 'mailto:' + CONFIG.EMAIL_CONTACTO + (subject ? '?subject=' + encodeURIComponent(subject) : '');
const pasa = (sel) => (b) => b.setAttribute('aria-pressed', sel(b) ? 'true' : 'false');
const QUIETO = matchMedia('(prefers-reduced-motion:reduce)').matches;

// Un teléfono que no pasó la validación (sin telefono_e164) no se ofrece como botón Llamar.
const telDe = (r) => r.telefono_e164 ? 'tel:' + r.telefono_e164 : '';
const waHref = (r, msg) => r.whatsapp ? waLink(r.whatsapp, msg) : '';
const mapsHref = (r) => 'https://www.google.com/maps/dir/?api=1&destination=' + r.lat + ',' + r.lng + (r.placeId ? '&destination_place_id=' + encodeURIComponent(r.placeId) : '');
function km(a, b) {
  const R = 6371, rad = Math.PI / 180, dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
const fmtKm = (d) => d < 1 ? Math.max(50, Math.round(d * 20) * 50) + ' m' : nf1.format(d) + ' km';

const TIPOS = { veterinaria: 'Veterinaria', peluqueria: 'Peluquería', petshop: 'Pet shop', laboratorio: 'Laboratorio' };
const TIPOS_PL = { veterinaria: 'Veterinarias', peluqueria: 'Peluquerías', petshop: 'Pet shops', laboratorio: 'Laboratorios' };
const COLORS = { veterinaria: '#FFC46B', peluqueria: '#FF9DB8', petshop: '#86A8FF', laboratorio: '#C9BEFF' };
const SERV = { consultas: 'Consultas', vacunacion: 'Vacunación', '24hs': '24 horas', urgencias: 'Urgencias', internacion: 'Internación', peluqueria: 'Peluquería', bano: 'Baño', alimentos: 'Alimentos', accesorios: 'Accesorios', petshop: 'Pet shop', laboratorio: 'Laboratorio', analisis: 'Análisis', cirugias: 'Cirugías', ecografia: 'Ecografía' };
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1).replace(/_/g, ' ');
const servLabel = (s) => SERV[s] || cap(s);
const PAGOS = { efectivo: 'Efectivo', debito: 'Débito', credito: 'Crédito', mercadopago: 'Mercado Pago', transferencia: 'Transferencia' };
const label = (s) => PAGOS[s] || cap(s);
const barrioDe = (r) => r.barrio !== undefined ? r.barrio : r.localidad;
const esPago = (r) => r.plan === 'pro' || r.plan === 'premium';
const es24 = (r) => r.tipo === 'veterinaria' && !!(r.horarios && r.horarios['24h']);
const loDiceElla = (r) => r.h24_fuente === 'web' || r.h24_fuente === 'instagram';
const serviciosDe = (r) => (r.servicios || []).filter((s) => s !== '24hs' || es24(r));
const estado = (r, now) => VB.estado(r.horarios, now);
const badge = (r) => { const e = estado(r); return '<span class="st ' + e.k + '">' + esc(e.txt) + '</span>'; };
const donde = (r) => { const b = barrioDe(r); return [r.direccion, b, r.partido && r.partido !== b ? r.partido : ''].filter(Boolean).map(esc).join(', '); };
function fuenteHorario(r) {
  if (!r.horarios) return 'No tenemos el horario confirmado. Llamá antes de ir.';
  if (es24(r)) return (r.h24_fuente === 'web' ? 'Su propia web dice que atiende las 24 horas.' : r.h24_fuente === 'instagram' ? 'Su Instagram dice que atiende las 24 horas.' : 'Figura 24 horas en Google. No encontramos que lo diga en una web propia.') + (r.nota_urgencia ? ' ' + esc(r.nota_urgencia) : '');
  if (r.horarios_visto) return 'Horario que muestra Google, visto el ' + r.horarios_visto.split('-').map(Number).reverse().join('/') + '. En feriados puede cambiar.';
  return 'Horario publicado en Google u OpenStreetMap (noviembre de 2026). En feriados puede cambiar.';
}

/* ---------- estado ---------- */
let DATA = [];
const VACIO = { q: '', tipo: '', zona: '', partido: '', barrio: '', servicio: '', abierto: false, h24: false, cerca: false, especialidad: '', pago: '', extra: '' };
const F = Object.assign({}, VACIO);
let USER = null, shown = CONFIG.PAGE_SIZE, lastList = [], CENT = [], SOLO24 = false;

const score = (r) => { const v = +r['reseñas'] || 0, R = +r.rating || 0; return R ? (v * R + 20 * 4.4) / (v + 20) : 0; };
const planRank = (r) => r.plan === 'premium' ? 2 : r.plan === 'pro' ? 1 : 0;
// En el listado, a igual calificación van primero los que se pueden usar: con horario y con teléfono.
const util = (r) => score(r) + (r.horarios ? .5 : 0) + (r.telefono_e164 ? .5 : 0);
const uniq = (a) => Array.from(new Set(a.filter(Boolean)));
const count = (a) => a.reduce((m, v) => (m[v] = (m[v] || 0) + 1, m), {});

/* ---------- carga ---------- */
function load() {
  fetch(CONFIG.DATA_URL, { cache: 'no-cache' })
    .then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
    .then((d) => { if (!Array.isArray(d)) throw new Error('formato'); DATA = d.filter((r) => r && r.nombre); init(); })
    .catch((e) => {
      console.error('VetBA: no se pudo cargar data.json', e);
      const html = '<div class="state">No pudimos cargar el directorio. Revisá tu conexión.<br><button class="b" type="button" data-retry>Reintentar</button></div>';
      ['#cards', '#gLista'].forEach((s) => { $(s).innerHTML = html; });
      $('#count').textContent = '';
    });
}
let iniciado = false;
function init() {
  if (iniciado) return; iniciado = true;
  CENT = centroides();
  buildFilters(); buildBarrios(); renderVivo(); renderGuardia(); renderQue(); renderZonas(); renderFooterBarrios(); initPro();
  $('#osmAttr').hidden = !DATA.some((r) => (r.fuente || []).includes('osm'));
  applyURL(); render(); initCiudad();
}

/* ---------- portada: qué hay abierto en este momento ---------- */
const DIA_LARGO = (n) => VB.DIAS_TXT[VB.DIAS[n.dia]];
const abiertas = (now) => DATA.filter((r) => r.tipo === 'veterinaria' && estado(r, now).abierto);
let contado = false;
function renderVivo() {
  const now = VB.ahora(), fer = VB.esFeriado(now.fecha), n = abiertas(now).length, h = $('#hNum');
  $('#vivo').textContent = cap(DIA_LARGO(now)) + ', ' + VB.hhmm(now.min) + (fer ? ', feriado' : '');
  $('#hTxt').textContent = (n === 1 ? 'veterinaria' : 'veterinarias') + (fer ? ' que figuran 24 h en Buenos Aires' : (n === 1 ? ' abierta' : ' abiertas') + ' ahora en Buenos Aires');
  if (contado || QUIETO || document.hidden) { h.textContent = n; contado = true; return; }
  contado = true; const t0 = performance.now();
  const paso = (t) => { const p = Math.min(1, Math.max(0, (t - t0) / 1100)); h.textContent = Math.round(n * (1 - Math.pow(1 - p, 3))); if (p < 1) requestAnimationFrame(paso); };
  h.textContent = 0; requestAnimationFrame(paso);
}

/* ---------- buscador con sugerencias ---------- */
let sugI = -1;
function sugerir(q) {
  const box = $('#sug'), k = norm(q).trim(); sugI = -1;
  if (k.length < 2 || !DATA.length) { cerrarSug(); return; }
  const c = count(DATA.map(barrioDe).filter(Boolean));
  const empieza = (t) => norm(t).startsWith(k) ? 0 : 1;
  const bs = Object.keys(c).filter((b) => norm(b).includes(k)).sort((a, b) => empieza(a) - empieza(b) || c[b] - c[a]).slice(0, 4);
  const ls = DATA.filter((r) => norm(r.nombre).includes(k)).sort((a, b) => empieza(a.nombre) - empieza(b.nombre) || util(b) - util(a)).slice(0, 4);
  if (!bs.length && !ls.length) { cerrarSug(); return; }
  box.innerHTML = bs.map((b) => '<li role="option" aria-selected="false" data-b="' + esc(b) + '">' + esc(b) + '<span>' + plural(c[b], 'lugar', 'lugares') + '</span></li>').join('') +
    ls.map((r) => '<li role="option" aria-selected="false" data-r="' + r.id + '">' + esc(r.nombre) + '<span>' + esc(barrioDe(r) || '') + '</span></li>').join('');
  $$('li', box).forEach((li, i) => { li.id = 'sug' + i; });
  box.hidden = false; $('#heroQ').setAttribute('aria-expanded', 'true');
}
function cerrarSug() { $('#sug').hidden = true; $('#heroQ').setAttribute('aria-expanded', 'false'); $('#heroQ').removeAttribute('aria-activedescendant'); }
function elegirSug(li) {
  cerrarSug();
  if (li.dataset.r) { abrirId(li.dataset.r); return; }
  Object.assign(F, VACIO, { barrio: li.dataset.b }); $('#heroQ').value = li.dataset.b; fillBarrios(); update(); irDirectorio();
}
const irDirectorio = () => $('#directorio').scrollIntoView();
$('#heroQ').addEventListener('input', (e) => sugerir(e.target.value));
$('#heroQ').addEventListener('keydown', (e) => {
  const li = $$('#sug li'); if ($('#sug').hidden || !li.length) return;
  if (e.key === 'Escape') { cerrarSug(); return; }
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault(); sugI = (sugI + (e.key === 'ArrowDown' ? 1 : -1) + li.length) % li.length;
    li.forEach((x, i) => x.setAttribute('aria-selected', i === sugI)); li[sugI].scrollIntoView({ block: 'nearest' }); $('#heroQ').setAttribute('aria-activedescendant', li[sugI].id);
  } else if (e.key === 'Enter' && sugI >= 0) { e.preventDefault(); elegirSug(li[sugI]); }
});
$('#sug').addEventListener('mousedown', (e) => { e.preventDefault(); const li = e.target.closest('li'); if (li) elegirSug(li); });
$('#heroQ').addEventListener('blur', () => setTimeout(cerrarSug, 120));
$('#heroForm').addEventListener('submit', (e) => {
  e.preventDefault(); cerrarSug(); const q = $('#heroQ').value.trim();
  const b = CENT.find((c) => norm(c.barrio) === norm(q));
  Object.assign(F, VACIO, b ? { barrio: b.barrio } : { q: q }); fillBarrios(); update(); $('#heroQ').blur(); irDirectorio();
});

/* ---------- urgencias ---------- */
function centroides() {
  const acc = {};
  DATA.forEach((r) => { const b = barrioDe(r); if (!b || typeof r.lat !== 'number') return; const a = acc[b] = acc[b] || { lat: 0, lng: 0, n: 0 }; a.lat += r.lat; a.lng += r.lng; a.n++; });
  return Object.keys(acc).map((b) => ({ barrio: b, lat: acc[b].lat / acc[b].n, lng: acc[b].lng / acc[b].n })).sort((a, b) => a.barrio.localeCompare(b.barrio, 'es'));
}
function buildBarrios() {
  const o = CENT.map((c, i) => '<option value="' + i + '">' + esc(c.barrio) + '</option>').join('');
  ['#urgBarrio', '#gBarrio'].forEach((s) => $(s).insertAdjacentHTML('beforeend', o));
}
// Orden SIEMPRE por distancia. Un plan pago se marca, pero nunca pasa adelante de una más cercana.
// Las que no tienen teléfono van después: en una urgencia hay que poder confirmar antes de salir.
function listaUrgencia(solo24) {
  const now = VB.ahora();
  const l = abiertas(now).filter((r) => !solo24 || es24(r)).map((r) => ({ r: r, d: USER ? km(USER, r) : null, e: estado(r, now) }));
  const sinTel = (x) => x.r.telefono_e164 || x.r.whatsapp ? 0 : 1;
  return l.sort((a, b) => sinTel(a) - sinTel(b) || (USER ? a.d - b.d : (loDiceElla(b.r) - loDiceElla(a.r)) || (es24(b.r) - es24(a.r)) || score(b.r) - score(a.r)));
}
function urgCard(x, origen) {
  const r = x.r;
  return '<article class="uc' + (r.plan === 'premium' ? ' pro' : '') + '"><div class="uc-top"><h3><button type="button" data-ficha="' + r.id + '">' + esc(r.nombre) + '</button></h3>' + (x.d != null ? '<span class="uc-d">' + fmtKm(x.d) + '</span>' : '') + '</div>' +
    '<div class="tags"><span class="st ' + x.e.k + '">' + esc(x.e.txt) + '</span>' + (r.a_domicilio === true ? '<span class="tag">Va a tu casa</span>' : '') + (r.plan === 'premium' ? '<span class="tag ver">Destacada</span>' : '') + '</div>' +
    '<div class="meta">' + (r.a_domicilio === true ? 'Atiende a domicilio. Zona base: ' + esc(barrioDe(r) || r.zona) : donde(r)) + '</div>' +
    (es24(r) ? '<div class="note">' + fuenteHorario(r) + '</div>' : '') + (telDe(r) || r.whatsapp ? '' : '<div class="note">No tenemos un teléfono para confirmar.</div>') +
    actionsHTML(r, origen) + '</article>';
}
function renderGuardia() {
  const l = listaUrgencia(false);
  $('#gLista').innerHTML = l.length ? l.slice(0, 3).map((x) => urgCard(x, 'guardia')).join('') + '<button class="b" type="button" data-urgencia>Ver las ' + l.length + ' abiertas ahora</button>' : '<div class="state">No hay veterinarias con horario publicado abiertas en este momento.</div>';
}
function renderUrg() {
  const l = listaUrgencia(SOLO24);
  $$('[data-urg]').forEach(pasa((b) => (b.dataset.urg === 'h24') === SOLO24));
  $('#urgMsg').innerHTML = USER ? plural(l.length, 'veterinaria abierta', 'veterinarias abiertas') + ', de más cerca a más lejos de <b>' + esc(USER.label) + '</b> (en línea recta).' : 'Usá tu ubicación o elegí tu barrio para ver primero las más cercanas. ' + plural(l.length, 'abierta', 'abiertas') + ' ahora.';
  $('#urgList').innerHTML = l.length ? l.slice(0, 30).map((x) => urgCard(x, 'urgencia')).join('') : '<div class="state">No hay veterinarias con horario publicado abiertas en este momento.</div>';
}
function openUrg() {
  trackEvent('Urgencia abierta', { origen: 'boton' });
  const d = $('#urgDlg'); if (!d.open) d.showModal(); d.scrollTop = 0;
  if (DATA.length) renderUrg(); else $('#urgList').innerHTML = '<div class="state">Cargando…</div>';
}
function setUser(u) {
  USER = u; renderGuardia(); luzUsuario(); if ($('#urgDlg').open) renderUrg();
  const i = CENT.findIndex((c) => c.barrio === u.label);
  ['#urgBarrio', '#gBarrio'].forEach((s) => { $(s).value = i >= 0 ? i : ''; });
}
function pedirUbicacion(ok, fail) {
  if (!('geolocation' in navigator)) { fail('Tu navegador no comparte la ubicación. Elegí tu barrio.'); return; }
  navigator.geolocation.getCurrentPosition((p) => { setUser({ lat: p.coords.latitude, lng: p.coords.longitude, label: 'tu ubicación' }); if (ok) ok(); },
    () => fail('No pudimos obtener tu ubicación. Elegí tu barrio.'), { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 });
}
['#urgBarrio', '#gBarrio'].forEach((s) => $(s).addEventListener('change', (e) => { const c = CENT[e.target.value]; if (c) setUser({ lat: c.lat, lng: c.lng, label: c.barrio }); }));
$('#urgGeo').addEventListener('click', () => { $('#urgMsg').textContent = 'Buscando tu ubicación…'; pedirUbicacion(null, (m) => { $('#urgMsg').textContent = m; }); });
$('#gGeo').addEventListener('click', (e) => { const b = e.currentTarget, t = b.innerHTML; b.textContent = 'Buscando…'; pedirUbicacion(() => { b.innerHTML = t; }, (m) => { b.innerHTML = t; $('#gBarrio').options[0].textContent = m; $('#gBarrio').focus(); }); });
$$('[data-urg]').forEach((b) => b.addEventListener('click', () => { SOLO24 = b.dataset.urg === 'h24'; renderUrg(); }));

/* ---------- la ciudad: portada en perspectiva que, al bajar, se vuelve mapa por hora ---------- */
const C = { dia: 'hoy', min: 0, pts: [], curvas: {}, mapa: null, s: -1 };
const CHICO = innerWidth < 900;
function diaElegido() {
  const now = VB.ahora();
  // Sábado y domingo son "un día típico": sin fecha, así no aplica la regla de feriados.
  return C.dia === 'hoy' ? { dia: now.dia, fecha: now.fecha } : { dia: +C.dia, fecha: '' };
}
function initCiudad() {
  C.min = Math.floor(VB.ahora().min / 15) * 15; $('#cRango').value = C.min;
  C.pts = DATA.filter((r) => r.tipo === 'veterinaria' && typeof r.lat === 'number').map((r) => ({ r: r, k: Ciudad.km(r.lng, r.lat), on: false, luz: 0 }));
  const con = C.pts.filter((p) => p.r.horarios).length;
  $('#cNota').innerHTML = 'Tocá un punto para ver cuál es. <span class="largo">Con luz, las que publican su horario y están abiertas: ' + con + ' de ' + C.pts.length + ' lo publican.</span>';
  C.mapa = Ciudad($('#noche'), {
    camaras: [
      (W, H) => W < 900 ? { x: -1.2, y: -.6, d: 22, t: 71, g: 40, cy: H * .47, f: H * .95 } : { x: -1.5, y: -.5, d: 20, t: 71, g: 40, cy: H * .62, f: H * 1.25, cx: .5 },
      (W, H) => W < 900 ? { x: -2.5, y: -.4, d: 40, t: 0, g: 0, cy: H * .45, f: 40 * W / 27 } : { x: -2, y: -1, d: 40, t: 0, g: 0, cy: H * .44, f: 40 * Math.min(H / 27, W / 40), cx: .52 }
    ],
    tam: (W, H, e) => W < 900 ? 1.25 - e * .62 : 1.5 - e * .62,
    lugares: [['San Isidro', -58.53, -34.462], ['San Martín', -58.565, -34.565], ['Morón', -58.625, -34.676], ['Avellaneda', -58.335, -34.682], ['Quilmes', -58.262, -34.743], ['Río de la Plata', -58.32, -34.52], ['Palermo', -58.425, -34.583], ['Caballito', -58.44, -34.626], ['Tigre', -58.585, -34.42], ['La Matanza', -58.6, -34.74]]
  });
  C.mapa.set({ pts: C.pts }); Ciudad.cargarBarrios(C.mapa);
  $('#cRango').addEventListener('input', (e) => { C.min = +e.target.value; pintarCiudad(); });
  $$('[data-dia]').forEach((b) => b.addEventListener('click', () => { C.dia = b.dataset.dia; $$('[data-dia]').forEach(pasa((x) => x === b)); pintarCiudad(); }));
  $('#hora').addEventListener('click', tocarMapa); $('#noche').addEventListener('click', tocarMapa);
  addEventListener('scroll', alBajar, { passive: true }); addEventListener('resize', alBajar);
  alBajar(); pintarCiudad(); luzUsuario();
}
function tocarMapa(e) {
  if (C.s < .8 || e.target.closest('button,input,.curva')) return;
  const p = C.mapa.tocar(e.clientX, e.clientY), b = $('#cPick'); C.mapa.set({ pick: p }); b.hidden = !p;
  if (p) { b.dataset.ficha = p.r.id; b.textContent = p.r.nombre + (barrioDe(p.r) ? ', ' + barrioDe(p.r) : '') + '. Ver ficha'; }
}
const entre = (v) => Math.max(0, Math.min(1, v));
function alBajar() {
  const es = $('#escena'), r = es.getBoundingClientRect(), p = entre(-r.top / Math.max(1, r.height - innerHeight));
  $('#top').classList.toggle('fija', r.bottom < innerHeight * .9);
  if (p === C.s_) return; C.s_ = p;
  const s = entre(p / .58), hora = s > .8; es.style.setProperty('--p', entre(p / .42).toFixed(4));
  if (s !== C.s) {
    C.s = s; if (C.mapa) C.mapa.set({ s: s });
    $('#hora').classList.toggle('on', hora); $('#hora').inert = !hora; $('#portada').inert = p > .3; $('#animal').style.visibility = p > .24 ? 'hidden' : '';
    // En la portada la ciudad está a la hora real; en el mapa, a la que elija la persona.
    if (hora !== C.enHora) { C.enHora = hora; pintarCiudad(); }
  }
}
function curvaDelDia() {
  const n = diaElegido(), k = C.dia + n.fecha + n.dia; if (C.curvas[k]) return C.curvas[k];
  const con = C.pts.filter((p) => p.r.horarios).map((p) => p.r.horarios), out = [];
  for (let m = 0; m <= 1440; m += 15) { const t = { dia: n.dia, min: Math.min(m, 1439), fecha: n.fecha }; let c = 0; con.forEach((h) => { if (VB.estado(h, t).abierto) c++; }); out.push(c); }
  return C.curvas[k] = out;
}
function pintarCiudad() {
  const d = diaElegido(), real = VB.ahora(), n = C.enHora ? { dia: d.dia, min: C.min, fecha: d.fecha } : real;
  let c = 0; C.pts.forEach((p) => { p.on = !!estado(p.r, n).abierto; if (p.on) c++; });
  C.mapa.set({ min: n.min, cerca: cercanas() });
  if (!C.enHora) return;
  $('#cNum').textContent = c; $('#cTxt').textContent = c === 1 ? 'abierta' : 'abiertas'; $('#cHora').textContent = VB.hhmm(C.min);
  $('#cRango').setAttribute('aria-valuetext', VB.hhmm(C.min) + ', ' + c + ' abiertas');
  const cv = curvaDelDia(), max = Math.max(20, Math.max.apply(null, cv)), pt = cv.map((v, i) => [i * 10, 96 - v / max * 88]);
  const l = pt.map((q, i) => (i ? 'L' : 'M') + q[0] + ' ' + q[1].toFixed(1)).join('');
  $('#cvL').setAttribute('d', l); $('#cvA').setAttribute('d', l + 'L960 100L0 100Z'); $('#cvB').setAttribute('d', l + 'L960 100L0 100Z');
  const x = C.min / 1440, a = $('#aguja'), W = $('#curva').clientWidth; $('#ccR').setAttribute('width', x * 960); a.style.left = x * 100 + '%';
  a.style.setProperty('--cor', (Math.max(0, 36 - x * W) - Math.max(0, 36 - (1 - x) * W)) + 'px');
}
const cercanas = () => USER ? C.pts.filter((p) => p.on).sort((a, b) => km(USER, a.r) - km(USER, b.r)).slice(0, 3) : [];
function luzUsuario() { if (C.mapa && USER) C.mapa.set({ user: { k: Ciudad.km(USER.lng, USER.lat) }, cerca: cercanas() }); }

/* perro o gato: cambia la portada y el mensaje de urgencia por WhatsApp */
let ANIMAL = 'mascota';
$$('[data-an]').forEach((b) => b.addEventListener('click', () => {
  const a = ANIMAL = b.dataset.an, img = $('#animal .gato'); $$('[data-an]').forEach(pasa((x) => x === b));
  const ya = () => { if (ANIMAL === a) $('#animal').dataset.animal = a; };
  if (a === 'gato' && img.dataset.src) { img.onload = ya; img.srcset = img.dataset.srcset; img.src = img.dataset.src; delete img.dataset.src; } else ya();
  if (DATA.length) renderGuardia();
}));

/* ---------- rubros: paneles que se abren, con las tres mejor calificadas ---------- */
const QUE = [['veterinaria', 'Una veterinaria', 'veterinaria', 1], ['peluqueria', 'Baño y corte', 'peluqueria', 0], ['petshop', 'Alimento y accesorios', 'petshop', 1]];
function renderQue() {
  const c = count(DATA.map((r) => r.tipo));
  $('#que').innerHTML = QUE.map(([t, n, f, v], i) => {
    const l = DATA.filter((r) => r.tipo === t && r.horarios && r.telefono_e164 && r.rating && r.a_domicilio !== true).sort((a, b) => score(b) - score(a)).slice(0, 3);
    return '<div class="panel' + (i ? '' : ' on') + '" data-p="' + t + '"' + (v ? ' data-video="' + f + '"' : '') + '><img src="/media/' + f + '.webp" alt="" loading="lazy" width="900" height="900"><button class="panel-b" type="button" aria-expanded="' + !i + '"><b>' + n + '</b><span>' + plural(c[t], TIPOS[t].toLowerCase(), TIPOS_PL[t].toLowerCase()) + '</span></button>' +
      '<div class="panel-l"><ol aria-label="Las mejor calificadas en Google">' + l.map((r) => '<li><button type="button" data-ficha="' + r.id + '">' + esc(r.nombre) + '</button><span>' + nf1.format(r.rating) + ' ★ <small>(' + nf0.format(r['reseñas'] || 0) + ')</small></span></li>').join('') + '</ol><button class="b pri" type="button" data-ir="' + t + '">Ver todas</button></div></div>';
  }).join('');
  $('#que').addEventListener('click', (e) => { const b = e.target.closest('.panel-b'); if (b) abrirPanel(b.parentNode); });
  if (matchMedia('(hover:hover) and (min-width:900px)').matches) $$('.panel').forEach((p) => { let t; p.addEventListener('pointerenter', () => { t = setTimeout(() => abrirPanel(p), 140); }); p.addEventListener('pointerleave', () => clearTimeout(t)); });
  videos();
}
function abrirPanel(p) { $$('.panel').forEach((x) => { const si = x === p; x.classList.toggle('on', si); $('.panel-b', x).setAttribute('aria-expanded', si); const v = $('video', x); if (v) { if (si && x.dataset.vista) { const q = v.play(); if (q) q.catch(() => {}); } else v.pause(); } }); }
// Los videos arrancan cuando se ven, sin sonido. Con "reducir movimiento" o ahorro de datos queda la foto.
function videos() {
  if (QUIETO || (navigator.connection && navigator.connection.saveData)) return;
  $$('[data-video]').forEach((box) => {
    const v = document.createElement('video'); v.muted = true; v.loop = true; v.playsInline = true; v.preload = 'none'; v.setAttribute('muted', ''); v.setAttribute('aria-hidden', 'true'); v.tabIndex = -1;
    v.src = '/media/' + box.dataset.video + '.mp4'; v.addEventListener('playing', () => v.classList.add('on')); $('img', box).after(v);
    new IntersectionObserver((en) => { en.forEach((x) => { if (x.isIntersecting) { box.dataset.vista = 1; if (box.classList.contains('on')) { const p = v.play(); if (p) p.catch(() => {}); } } else { delete box.dataset.vista; v.pause(); } }); }, { threshold: .15 }).observe(box);
  });
}

/* ---------- filtros ---------- */
const opts = (sel, values, fmt) => $(sel).insertAdjacentHTML('beforeend', values.map((v) => '<option value="' + esc(v) + '">' + esc(fmt ? fmt(v) : v) + '</option>').join(''));
function buildFilters() {
  const tipos = count(DATA.map((r) => r.tipo));
  $('#tipoChips').innerHTML = Object.keys(TIPOS).filter((t) => tipos[t]).map((t) => '<button class="chip" type="button" aria-pressed="false" data-tipo="' + t + '">' + TIPOS_PL[t] + ' <small>' + tipos[t] + '</small></button>').join('');
  opts('#fZona', uniq(DATA.map((r) => r.zona)).sort());
  opts('#fPartido', uniq(DATA.map((r) => r.partido)).sort((a, b) => a.localeCompare(b, 'es'))); $('#fPartido').hidden = false;
  fillBarrios();
  const servs = count(DATA.flatMap((r) => (r.servicios || []).filter((s) => s !== '24hs'))); // las 24 h tienen su propio filtro
  opts('#fServicio', Object.keys(servs).sort((a, b) => servs[b] - servs[a]), (s) => servLabel(s) + ' (' + servs[s] + ')');
  const esp = uniq(DATA.flatMap((r) => r.especialidades || [])).sort(); if (esp.length) { opts('#fEspecialidad', esp, label); $('#fEspecialidad').hidden = false; }
  const pagos = uniq(DATA.flatMap((r) => r.medios_pago || [])).sort(); if (pagos.length) { opts('#fPago', pagos, label); $('#fPago').hidden = false; }
  const extras = [['a_domicilio', 'Atención a domicilio'], ['exoticos', 'Animales exóticos']].filter(([k]) => DATA.some((r) => r[k] === true));
  if (extras.length) { opts('#fExtra', extras.map((e) => e[0]), (v) => extras.find((e) => e[0] === v)[1]); $('#fExtra').hidden = false; }
  $('#filters').addEventListener('click', (e) => {
    const c = e.target.closest('.chip'); if (!c) return;
    if (c.dataset.tipo) F.tipo = F.tipo === c.dataset.tipo ? '' : c.dataset.tipo;
    else if (c.dataset.f === 'cerca' && !F.cerca && !USER) { c.textContent = 'Buscando…'; const fin = () => { c.textContent = 'Cerca mío'; }; pedirUbicacion(() => { fin(); F.cerca = true; update(); }, (m) => { fin(); $('#count').textContent = m; }); return; }
    else F[c.dataset.f] = !F[c.dataset.f];
    update();
  });
  const bind = (sel, key) => $(sel).addEventListener('change', (e) => { F[key] = e.target.value; if (key === 'zona' || key === 'partido') { F.barrio = ''; fillBarrios(); } update(); });
  bind('#fZona', 'zona'); bind('#fPartido', 'partido'); bind('#fBarrio', 'barrio'); bind('#fServicio', 'servicio'); bind('#fEspecialidad', 'especialidad'); bind('#fPago', 'pago'); bind('#fExtra', 'extra');
  $('#clearF').addEventListener('click', limpiar);
  $('#masF').addEventListener('click', (e) => { const o = $('.f-more').classList.toggle('todo'); e.target.setAttribute('aria-expanded', o); e.target.textContent = o ? 'Menos filtros' : 'Más filtros'; });
  $('#moreBtn').addEventListener('click', () => { shown += CONFIG.PAGE_SIZE; render(false); });
}
function limpiar() { Object.assign(F, VACIO); $('#heroQ').value = ''; fillBarrios(); update(); }
function fillBarrios() {
  const c = count(DATA.filter((r) => (!F.zona || r.zona === F.zona) && (!F.partido || r.partido === F.partido)).map(barrioDe).filter(Boolean));
  $('#fBarrio').innerHTML = '<option value="">Barrio</option>' + Object.keys(c).sort((a, b) => a.localeCompare(b, 'es')).map((b) => '<option value="' + esc(b) + '">' + esc(b) + ' (' + c[b] + ')</option>').join('');
  $('#fBarrio').value = F.barrio;
}
function filtered() {
  const words = norm(F.q).trim().split(/\s+/).filter(Boolean), now = VB.ahora();
  const list = DATA.filter((r) => {
    if ((F.tipo && r.tipo !== F.tipo) || (F.zona && r.zona !== F.zona) || (F.partido && r.partido !== F.partido) || (F.barrio && barrioDe(r) !== F.barrio)) return false;
    if ((F.servicio && !(r.servicios || []).includes(F.servicio)) || (F.especialidad && !(r.especialidades || []).includes(F.especialidad)) || (F.pago && !(r.medios_pago || []).includes(F.pago)) || (F.extra && r[F.extra] !== true)) return false;
    if ((F.h24 && !es24(r)) || (F.abierto && !estado(r, now).abierto)) return false;
    if (!words.length) return true;
    const hay = norm([r.nombre, r.direccion, barrioDe(r), r.partido, r.zona, TIPOS[r.tipo], serviciosDe(r).map(servLabel).join(' ')].join(' '));
    return words.every((w) => hay.includes(w));
  });
  const cerca = F.cerca && USER;
  list.forEach((r) => { r._d = cerca ? km(USER, r) : null; });
  return list.sort((a, b) => cerca ? a._d - b._d : planRank(b) - planRank(a) || util(b) - util(a));
}
function syncFilterUI() {
  $$('#filters .chip').forEach(pasa((c) => c.dataset.tipo ? F.tipo === c.dataset.tipo : F[c.dataset.f]));
  [['#fZona', 'zona'], ['#fPartido', 'partido'], ['#fBarrio', 'barrio'], ['#fServicio', 'servicio'], ['#fEspecialidad', 'especialidad'], ['#fPago', 'pago'], ['#fExtra', 'extra']].forEach(([s, k]) => { $(s).value = F[k]; });
  $('#clearF').hidden = !Object.values(F).some(Boolean);
}
function update() { shown = CONFIG.PAGE_SIZE; render(); writeURL(); }

/* ---------- dirección (?q=&tipo=&barrio=&abierto=1&ficha=slug&urgencia=1) ---------- */
const CLAVES = ['q', 'tipo', 'zona', 'partido', 'barrio', 'servicio'];
function applyURL() {
  const p = new URLSearchParams(location.search);
  CLAVES.forEach((k) => { if (p.get(k)) F[k] = p.get(k); });
  if (p.get('abierto') === '1') F.abierto = true;
  if (p.get('h24') === '1') F.h24 = true;
  if (F.q) $('#heroQ').value = F.q;
  fillBarrios();
  const slug = p.get('ficha') || p.get('reclamar');
  if (slug) { const r = DATA.find((x) => x.slug === slug) || DATA.find((x) => (x.slugs_anteriores || []).includes(slug)); if (r) openFicha(r, { reclamar: !!p.get('reclamar') }); }
  if (p.get('urgencia') === '1') openUrg();
}
function writeURL() {
  const p = new URLSearchParams(); CLAVES.forEach((k) => { if (F[k]) p.set(k, F[k]); });
  if (F.abierto) p.set('abierto', '1'); if (F.h24) p.set('h24', '1');
  const s = p.toString(); history.replaceState(null, '', location.pathname + (s ? '?' + s : '') + location.hash);
}

/* ---------- tarjetas ---------- */
function actionsHTML(r, origen, big) {
  const cls = big ? ' big' : '', t = telDe(r), urg = origen === 'urgencia' || origen === 'guardia';
  const w = waHref(r, 'Hola, los encontré en VetBA, ' + (urg ? 'tengo una urgencia con mi ' + ANIMAL : 'quería hacer una consulta'));
  const da = ' data-id="' + r.id + '" data-slug="' + esc(r.slug) + '" data-origen="' + origen + '"';
  return '<div class="acts">' +
    (t ? '<a class="b call' + cls + '" href="' + t + '" data-track="Llamar"' + da + '>' + svg('phone') + '<span>Llamar</span></a>' : '') +
    (w ? '<a class="b wa' + cls + '" href="' + w + '" target="_blank" rel="noopener" data-track="WhatsApp"' + da + '>' + svg('wa') + '<span>WhatsApp</span></a>' : '') +
    (r.a_domicilio === true ? '' : '<a class="b' + cls + '" href="' + mapsHref(r) + '" target="_blank" rel="noopener" data-track="Como llegar"' + da + '>' + svg('nav') + '<span>Cómo llegar</span></a>') + '</div>';
}
const ratingHTML = (r) => +r.rating > 0 ? '<div class="rating">' + nf1.format(r.rating) + ' ★ <small>' + plural(r['reseñas'] || 0, 'reseña', 'reseñas') + ' en Google</small></div>' : '';
function cardHTML(r, origen) {
  return '<article class="card' + (esPago(r) ? ' pro' : '') + '"><div class="tags">' + badge(r) + '<span class="tag t-' + esc(r.tipo) + '">' + esc(TIPOS[r.tipo] || r.tipo) + '</span>' + (r.a_domicilio === true ? '<span class="tag">Va a tu casa</span>' : '') + (esPago(r) ? '<span class="tag ver">Verificado</span>' : '') + '</div>' +
    '<h3><button type="button" data-ficha="' + r.id + '">' + esc(r.nombre) + '</button></h3><div class="meta">' + (r._d != null && origen === 'listado' ? '<b>A ' + fmtKm(r._d) + '.</b> ' : '') + donde(r) + '</div>' + ratingHTML(r) + actionsHTML(r, origen) + '</article>';
}
function render(resetMap) {
  syncFilterUI();
  const list = lastList = filtered(), n = list.length;
  $('#count').textContent = plural(n, 'lugar', 'lugares');
  $('#cards').innerHTML = n ? list.slice(0, shown).map((r) => cardHTML(r, 'listado')).join('') : '<div class="state">No encontramos lugares con esos filtros.' + (F.abierto ? '<br>"Abierto ahora" solo incluye los que publican su horario.' : '') + '<br><button class="b" type="button" data-limpiar>Limpiar filtros</button></div>';
  $('#moreBtn').hidden = n <= shown; $('#moreBtn').textContent = 'Mostrar más (quedan ' + nf0.format(Math.max(0, n - shown)) + ')';
  if (resetMap !== false) updateMap();
}

/* ---------- ficha ---------- */
const PREC = { consulta: 'Consulta', antirrabica: 'Vacuna antirrábica', castracion_gato: 'Castración gato', castracion_perro: 'Castración perro' };
function openFicha(r, opt) {
  const reclamar = !!(opt && opt.reclamar), p = r.precios;
  let precios = '';
  if (p && typeof p === 'object') {
    const rows = Object.keys(PREC).filter((k) => typeof p[k] === 'number').map((k) => '<tr><td>' + PREC[k] + '</td><td>$' + nf0.format(p[k]) + '</td></tr>').join(''), f = /^(\d{4})-(\d{2})-(\d{2})$/.exec(p.fecha_actualizacion || '');
    if (rows && f) precios = '<div><h3>Precios de referencia</h3><table class="prices">' + rows + '</table><p class="note">Informado por el establecimiento el ' + f[3] + '/' + f[2] + '/' + f[1] + '. Consultá antes de ir.</p></div>';
  }
  const chips = (t, a, fmt) => a && a.length ? '<div><h3>' + t + '</h3><div class="tags">' + a.map((s) => '<span class="tag">' + esc(fmt(s)) + '</span>').join('') + '</div></div>' : '';
  const gal = esPago(r) && Array.isArray(r.galeria) && r.galeria.length ? '<div class="gal">' + r.galeria.slice(0, 9).map((u) => '<img loading="lazy" src="' + esc(u) + '" alt="Foto de ' + esc(r.nombre) + '">').join('') + '</div>' : '';
  const claim = 'Hola VetBA, soy el dueño/encargado de "' + r.nombre + '" (ficha #' + r.id + ', ' + r.slug + ') y quiero reclamar la ficha.';
  $('#fichaTitle').textContent = r.nombre;
  $('#fichaBody').innerHTML = (reclamar ? '<p class="alert">Te compartieron este link para que reclames la ficha de tu negocio. Es gratis.</p>' : '') +
    '<div class="tags">' + badge(r) + '<span class="tag t-' + esc(r.tipo) + '">' + esc(TIPOS[r.tipo] || r.tipo) + '</span>' + (r.a_domicilio === true ? '<span class="tag">Va a tu casa</span>' : '') + (r.exoticos === true ? '<span class="tag">Animales exóticos</span>' : '') + (esPago(r) ? '<span class="tag ver">Verificado</span>' : '') + '</div>' +
    '<div class="kv"><div>' + svg('pin') + '<span>' + donde(r) + ' (' + esc(r.zona) + ')</span></div>' + (telDe(r) ? '<div>' + svg('phone') + '<span>' + esc(r.telefono) + '</span></div>' : '') + '</div>' + ratingHTML(r) + actionsHTML(r, 'ficha', true) + gal +
    '<div><h3>Horario</h3>' + VB.semanaHTML(r.horarios) + '<p class="note" style="margin-top:8px">' + fuenteHorario(r) + '</p></div>' +
    chips('Servicios', serviciosDe(r), servLabel) + chips('Especialidades', r.especialidades, label) + chips('Medios de pago', r.medios_pago, label) + precios +
    '<a class="b" href="/ficha/' + encodeURIComponent(r.slug) + '">Ver la página completa</a>' +
    '<a class="b' + (reclamar ? ' flash' : '') + '" href="' + waLink(CONFIG.WHATSAPP_CONTACTO, claim) + '" target="_blank" rel="noopener" data-track="Reclamar ficha" data-id="' + r.id + '" data-slug="' + esc(r.slug) + '" data-origen="ficha">Es mi negocio: reclamar la ficha</a>' +
    '<p class="note">¿Algún dato está mal? <a href="' + waLink(CONFIG.WHATSAPP_CONTACTO, 'Hola VetBA, quiero reportar un dato incorrecto en "' + r.nombre + '" (ficha #' + r.id + ').') + '" target="_blank" rel="noopener">Avisanos</a>.</p>';
  const dlg = $('#fichaDlg'); if (!dlg.open) dlg.showModal(); dlg.scrollTop = 0;
  const q = new URLSearchParams(location.search); q.set('ficha', r.slug); q.delete('reclamar'); history.replaceState(null, '', location.pathname + '?' + q);
}
const abrirId = (id) => { const r = DATA.find((x) => String(x.id) === String(id)); if (r) openFicha(r); };
$('#fichaDlg').addEventListener('close', () => { const p = new URLSearchParams(location.search); p.delete('ficha'); p.delete('reclamar'); const s = p.toString(); history.replaceState(null, '', location.pathname + (s ? '?' + s : '')); });

/* ---------- clics ---------- */
document.addEventListener('click', (e) => {
  const c = (s) => e.target.closest(s); let x;
  if ((x = c('[data-ficha]'))) { abrirId(x.dataset.ficha); return; }
  if ((x = c('[data-track]')) && !/^(Llamar|WhatsApp|Como llegar)$/.test(x.dataset.track)) trackEvent(x.dataset.track, { ficha: (x.dataset.id || '') + ':' + (x.dataset.slug || ''), origen: x.dataset.origen || '' });
  if (c('[data-retry]')) load();
  if (c('[data-limpiar]')) limpiar();
  if ((x = c('[data-close]'))) x.closest('dialog').close();
  if (c('[data-urgencia]')) openUrg();
  if ((x = c('[data-ir]'))) { Object.assign(F, VACIO, { tipo: x.dataset.ir }); fillBarrios(); update(); irDirectorio(); }
  if ((x = c('[data-muestra]'))) { const r = DATA.find((y) => String(y.id) === x.dataset.muestra); if (r) { pintarMuestra(r); $('#muestra').scrollIntoView({ block: 'center' }); } }
  if ((x = c('[data-zona]'))) renderZonas(x.dataset.zona);
});
$$('dialog').forEach((d) => d.addEventListener('click', (e) => { if (e.target === d) d.close(); }));

/* ---------- mapa del directorio (Leaflet + OpenStreetMap, se carga recién al verse) ---------- */
function setView(v) {
  $$('[data-view]').forEach(pasa((b) => b.dataset.view === v)); $('#mapWrap').classList.toggle('on', v === 'mapa');
  $('#list').hidden = v === 'mapa' && matchMedia('(max-width:999px)').matches; if (v === 'mapa') ensureMap();
}
$$('[data-view]').forEach((b) => b.addEventListener('click', () => setView(b.dataset.view)));
let MAP = null, LAYER = null, leaflet = null;
function loadLeaflet() {
  return leaflet = leaflet || new Promise((res, rej) => {
    const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = '/vendor/leaflet/leaflet.css'; document.head.appendChild(css);
    const s = document.createElement('script'); s.src = '/vendor/leaflet/leaflet.js'; s.onload = res; s.onerror = rej; document.head.appendChild(s);
  });
}
function ensureMap() {
  if (MAP) { setTimeout(() => MAP.invalidateSize(), 50); return; }
  loadLeaflet().then(() => {
    if (MAP) return;
    MAP = L.map('map', { scrollWheelZoom: false }).setView([-34.61, -58.44], 11);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(MAP);
    LAYER = L.layerGroup().addTo(MAP);
    $('#legend').innerHTML = Object.keys(TIPOS).map((t) => '<span><i style="background:' + COLORS[t] + '"></i>' + TIPOS_PL[t] + '</span>').join('');
    updateMap();
  }).catch(() => { $('#map').innerHTML = '<div class="state" style="margin:16px">No se pudo cargar el mapa.</div>'; });
}
function updateMap() {
  if (!MAP) return; LAYER.clearLayers(); const pts = [];
  lastList.forEach((r) => {
    if (typeof r.lat !== 'number') return;
    L.circleMarker([r.lat, r.lng], { radius: esPago(r) ? 9 : 7, color: '#060A20', weight: 2, fillColor: COLORS[r.tipo], fillOpacity: 1 }).bindPopup(() => '<b>' + esc(r.nombre) + '</b><span>' + donde(r) + '</span><span>' + badge(r) + '</span><button class="b" type="button" data-ficha="' + r.id + '">Ver ficha</button>').addTo(LAYER);
    pts.push([r.lat, r.lng]);
  });
  if (USER && F.cerca) { L.circleMarker([USER.lat, USER.lng], { radius: 9, color: '#060A20', weight: 3, fillColor: '#fff', fillOpacity: 1 }).bindPopup('Tu ubicación').addTo(LAYER); MAP.setView([USER.lat, USER.lng], 14); return; }
  // Con muchos resultados repartidos se encuadra donde está la mayoría, no el punto más lejano.
  if (pts.length > 150) { MAP.setView([-34.565, -58.5], 11); return; }
  if (pts.length) MAP.fitBounds(pts, { padding: [30, 30], maxZoom: 15 });
}
new IntersectionObserver((en, io) => { if (en.some((x) => x.isIntersecting) && getComputedStyle($('#mapWrap')).display !== 'none') { ensureMap(); io.disconnect(); } }, { rootMargin: '200px' }).observe($('#mapWrap'));

/* ---------- barrios por zona ---------- */
// Si un barrio figura en dos partidos, su página lleva el partido en la dirección.
function paginaBarrio(b) { const ps = uniq(DATA.filter((r) => barrioDe(r) === b).map((r) => r.partido || r.zona)); return ps.length > 1 ? null : '/veterinarias/' + slugify(b); }
function renderZonas(z) {
  const zonas = uniq(DATA.map((r) => r.zona)).sort(); z = z || zonas[0];
  $('#zonaSeg').innerHTML = zonas.map((x) => '<button type="button" data-zona="' + esc(x) + '" aria-pressed="' + (x === z) + '">' + esc(x) + '</button>').join('');
  const c = count(DATA.filter((r) => r.zona === z).map(barrioDe).filter(Boolean));
  const max = Math.max.apply(null, Object.values(c)), top = Object.keys(c).filter(paginaBarrio).sort((a, b) => c[b] - c[a]).slice(0, CHICO ? 18 : 30);
  // El tamaño de cada nombre sale de cuántos lugares hay; el orden es alfabético para encontrarlo rápido.
  $('#zonaBarrios').innerHTML = top.sort((a, b) => a.localeCompare(b, 'es')).map((b) => '<a style="--n:' + Math.pow(c[b] / max, .8).toFixed(3) + '" href="' + paginaBarrio(b) + '">' + esc(b) + '<small>' + c[b] + '</small></a>').join('');
}
function renderFooterBarrios() {
  const c = count(DATA.filter((r) => r.tipo === 'veterinaria').map(barrioDe).filter(Boolean));
  $('#fBarrios').innerHTML = Object.keys(c).filter(paginaBarrio).sort((a, b) => c[b] - c[a]).slice(0, 14).map((b) => '<a href="' + paginaBarrio(b) + '">' + esc(b) + '</a>').join('');
}

/* ---------- vacunas ---------- */
$('#vacForm').addEventListener('submit', (e) => {
  e.preventDefault(); const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec($('#vacFecha').value), o = $('#vacRes'); if (!m) return;
  const ult = new Date(+m[1], +m[2] - 1, +m[3]), hoy = new Date(); hoy.setHours(0, 0, 0, 0); $('#sello').classList.remove('on');
  if (ult > hoy) { o.textContent = 'Esa fecha todavía no pasó. Revisala.'; return; }
  const fin = new Date(+m[1] + 1, +m[2], 0).getDate(), prox = new Date(+m[1] + 1, +m[2] - 1, Math.min(+m[3], fin)), t = prox.toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  o.innerHTML = prox < hoy ? '<b>Está atrasada</b>Tocaba el ' + t + '. Sacá turno con tu veterinario.' : '<b>' + cap(t) + '</b>Es orientativo, con refuerzo anual. El calendario lo define tu veterinario.';
  const se = $('#sello'); se.innerHTML = prox < hoy ? 'Sacá<br>turno' : 'Al día'; setTimeout(() => se.classList.add('on'), 60);
});

/* ---------- profesionales: buscar mi ficha ---------- */
$('#proForm').addEventListener('submit', (e) => e.preventDefault());
$('#proQ').addEventListener('input', (e) => {
  const k = norm(e.target.value).trim(), o = $('#proRes'); if (k.length < 3) { o.innerHTML = ''; return; }
  const l = DATA.filter((r) => k.split(/\s+/).every((w) => norm(r.nombre + ' ' + (r.direccion || '') + ' ' + (barrioDe(r) || '')).includes(w))).slice(0, 4);
  o.innerHTML = l.map((r) => '<div class="pr"><button type="button" data-muestra="' + r.id + '">' + esc(r.nombre) + '<small>' + donde(r) + '</small></button><a class="b pri" href="' + waLink(CONFIG.WHATSAPP_CONTACTO, 'Hola VetBA, soy el dueño/encargado de "' + r.nombre + '" (ficha #' + r.id + ', ' + r.slug + ') y quiero reclamar la ficha.') + '" target="_blank" rel="noopener" data-track="Reclamar ficha" data-id="' + r.id + '" data-slug="' + esc(r.slug) + '" data-origen="profesionales">Es mía</a></div>').join('') ||
    '<div class="pr"><button type="button" disabled>No la encontramos<small>Sumala gratis por WhatsApp</small></button><a class="b pri" href="' + waLink(CONFIG.WHATSAPP_CONTACTO, 'Hola VetBA, quiero sumar mi negocio: ' + e.target.value.trim()) + '" target="_blank" rel="noopener">Sumarla</a></div>';
  if (l.length) pintarMuestra(l[0]);
});

/* la muestra de ficha cambia con el plan y con el negocio que se busca */
const M = { plan: 'pro', r: null, mapa: null, pt: null };
function initPro() {
  const v = DATA.filter((r) => r.tipo === 'veterinaria'), ap = v.filter((r) => !r.horarios).length;
  $('#proApagadas').innerHTML = 'De las ' + v.length + ' veterinarias del mapa, <b>' + ap + ' están apagadas</b> porque no publican su horario. Si una es la tuya, prendela gratis.';
  $$('[data-plan]').forEach((b, i, l) => {
    b.addEventListener('click', () => elegirPlan(b.dataset.plan));
    b.addEventListener('keydown', (e) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { const o = l[(i + d + l.length) % l.length]; o.focus(); elegirPlan(o.dataset.plan); } });
  });
  $('#mock').innerHTML = '<div class="mk-foto"><canvas aria-hidden="true"></canvas></div><div class="mk-c"></div>';
  elegirPlan('pro');
  new IntersectionObserver((en, io) => { if (!en.some((x) => x.isIntersecting)) return; io.disconnect(); M.mapa = Ciudad($('#mock canvas'), { libre: false, tam: () => 1.5, camaras: [(W, H) => ({ x: M.pt ? M.pt.k[0] : -2, y: M.pt ? M.pt.k[1] : 0, d: 5, t: 68, g: 30, cy: H * .68, f: 300 })] }); luzMuestra(); }, { rootMargin: '300px' }).observe($('#muestra'));
}
function elegirPlan(p) {
  M.plan = p; $$('[data-plan]').forEach((b) => { const si = b.dataset.plan === p; b.setAttribute('aria-selected', si); b.tabIndex = si ? 0 : -1; $('#plan-' + b.dataset.plan).hidden = !si; }); pintarMuestra(M.r);
}
function luzMuestra() {
  if (!M.mapa) return; const r = M.r;
  M.pt = { k: r ? Ciudad.km(r.lng, r.lat) : Ciudad.km(-58.47, -34.59), on: true, luz: 0 };
  M.mapa.set({ min: 1290, pts: C.pts.filter((p) => p.r !== r).map((p) => ({ k: p.k, on: !!p.r.horarios, luz: p.r.horarios ? .45 : 0 })).filter((p) => !p.on || Math.hypot(p.k[0] - M.pt.k[0], p.k[1] - M.pt.k[1]) > .5).concat(M.pt) });
}
function pintarMuestra(r) {
  const nuevo = r !== M.r; M.r = r; const pro = M.plan !== 'gratis', sv = r ? serviciosDe(r).slice(0, 6).map(servLabel) : ['Consultas', 'Vacunación', 'Cirugías', 'Ecografía', 'Internación', 'Análisis'];
  $('#mock .mk-c').innerHTML = '<div class="tags"><span class="st abierto">Abierto</span>' + (pro ? '<span class="tag ver">Verificado</span>' : '') + '</div><h4>' + (r ? esc(r.nombre) : 'El nombre de tu veterinaria') + '</h4><div class="meta">' + (r ? donde(r) : 'Tu dirección, tu barrio') + '</div>' +
    '<div class="b call">' + svg('phone') + 'Llamar</div>' + (pro ? '<div class="mk-x"><div class="b wa">' + svg('wa') + 'WhatsApp</div>' + (M.plan === 'premium' ? '<div class="mk-p"><span>En el modo urgencia</span><b>Destacada</b></div>' : '') + '<div class="mk-gal"><i>Tu foto</i><i>Tu foto</i><i>Tu foto</i></div><div class="meta">' + esc(sv.join(', ')) + '</div><div class="mk-p"><span>Consulta</span><b>Tu precio</b></div></div>' : '<div class="mk-p"><span>Lunes a viernes</span><b>Tu horario</b></div><div class="mk-p"><span>Sábado</span><b>Tu horario</b></div>');
  $('#mockCap').textContent = r ? 'Muestra: así se vería tu ficha con el plan ' + cap(M.plan) + '.' : 'Muestra de una ficha con el plan ' + cap(M.plan) + '. Buscá tu negocio arriba para verla con tus datos.';
  if (nuevo) luzMuestra();
}

/* ---------- contacto y menú ---------- */
(function () {
  const w = $('#fWa'); w.href = waLink(CONFIG.WHATSAPP_CONTACTO, 'Hola VetBA, tengo una consulta.'); w.target = '_blank'; w.rel = 'noopener';
  $('#fMail').href = mailLink('Contacto VetBA');
  const ad = $('#adLink'); ad.href = waLink(CONFIG.WHATSAPP_CONTACTO, 'Hola VetBA, me interesa publicitar mi marca en el sitio.'); ad.target = '_blank'; ad.rel = 'noopener';
  $$('[data-wa-plan]').forEach((a) => { a.href = waLink(CONFIG.WHATSAPP_CONTACTO, 'Hola VetBA, me interesa el plan ' + a.dataset.waPlan + ' para mi negocio.'); a.target = '_blank'; a.rel = 'noopener'; });
  const soc = [];
  if (CONFIG.INSTAGRAM) soc.push('<a href="' + esc(CONFIG.INSTAGRAM) + '" target="_blank" rel="noopener" aria-label="Instagram">' + svg('ig') + '</a>');
  if (CONFIG.FACEBOOK) soc.push('<a href="' + esc(CONFIG.FACEBOOK) + '" target="_blank" rel="noopener" aria-label="Facebook">' + svg('fb') + '</a>');
  soc.push('<a href="' + waLink(CONFIG.WHATSAPP_CONTACTO) + '" target="_blank" rel="noopener" aria-label="WhatsApp">' + svg('wa') + '</a>', '<a href="' + mailLink() + '" aria-label="Email">' + svg('mail') + '</a>');
  $('#social').innerHTML = soc.join(''); $('#year').textContent = new Date().getFullYear();
  $('#vacFecha').max = new Date().toISOString().slice(0, 10);
  const menu = (o) => { $('#mnav').classList.toggle('open', o); $('#menuBtn').setAttribute('aria-expanded', o); };
  $('#menuBtn').addEventListener('click', () => menu(!$('#mnav').classList.contains('open')));
  $$('#mnav a').forEach((a) => a.addEventListener('click', () => menu(false)));
  if (location.hash === '#creditos') $('#creditos').open = true;
})();

// Los horarios se refrescan solos cada minuto.
setInterval(() => { if (!DATA.length || document.hidden) return; renderVivo(); renderGuardia(); render(false); if (!C.enHora) pintarCiudad(); if ($('#urgDlg').open) renderUrg(); }, 60000);
load();

/* el botón fijo de urgencia aparece cuando ya pasaste la portada y las guardias, que tienen el suyo */
{
  const vistas = new Set();
  const io = new IntersectionObserver((en) => {
    en.forEach((e) => (e.isIntersecting ? vistas.add(e.target) : vistas.delete(e.target)));
    $('#urgFab').classList.toggle('oculto', vistas.size > 0);
  }, { rootMargin: '-20% 0px 0px 0px' });
  ['.escena', '.guardia', 'body>footer'].forEach((q) => { const e = $(q); if (e) io.observe(e); });
}
