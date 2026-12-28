/* VetBA: panel privado de toques por ficha. Los datos solo salen con la clave del dueño. */
'use strict';
const API = 'https://qglieqpcmmffgxijbysb.supabase.co/rest/v1/rpc/', KEY = 'sb_publishable__LvGauGTXdwY8sfRs5pNcQ_tmtavQlf';
const EN_VIVO = /^(www\.)?vetba\.com\.ar$/.test(location.hostname);
const EJEMPLO = !EN_VIVO && new URLSearchParams(location.search).has('ejemplo');
const BOT = [['llamar', 'Llamar'], ['whatsapp', 'WhatsApp'], ['como_llegar', 'Cómo llegar']];
const FUE = { google_ads: 'Anuncio de Google', google: 'Buscador de Google', redes: 'Redes', directo: 'Entrada directa', otro: 'Otros sitios' };
const ORI = { listado: 'Buscador del sitio', destacadas: 'Mejor calificadas', ficha: 'Ficha', 'ficha-seo': 'Página de la ficha', 'ficha-relacionada': 'Otra ficha', urgencia: 'Modo urgencia', urgencias: 'Página de urgencias', barrio: 'Página del barrio', recordatorios: 'Recordatorio de vacunas', otro: 'Otra parte' };
const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const nf = new Intl.NumberFormat('es-AR'), veces = (n) => nf.format(n) + (n === 1 ? ' vez' : ' veces'), toques = (n) => nf.format(n) + (n === 1 ? ' toque' : ' toques');
const D = (s) => new Date(s + 'T12:00:00Z'), iso = (d) => d.toISOString().slice(0, 10), mas = (s, n) => { const d = D(s); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
const dif = (a, b) => Math.round((D(b) - D(a)) / 864e5);
const fecha = (s, o) => new Intl.DateTimeFormat('es-AR', Object.assign({ timeZone: 'UTC', day: 'numeric', month: 'long' }, o)).format(D(s));
const hoyAR = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' }).format(new Date());
const guarda = { get: () => { try { return localStorage.getItem('vetba_panel'); } catch (e) { return null; } }, set: (v) => { try { v ? localStorage.setItem('vetba_panel', v) : localStorage.removeItem('vetba_panel'); } catch (e) {} } };
let sesion = guarda.get(), LUG = new Map(), TODO = [], DATO = { filas: [], antes: [], descartes: {} }, R = null, per = '30', ver = 25, pedido = 0;

async function rpc(fn, cuerpo) {
  const r = await fetch(API + fn, { method: 'POST', credentials: 'omit', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) });
  if (!r.ok) throw new Error(r.status);
  return r.status === 204 ? null : r.json();
}

/* ---------- entrada ---------- */
let alta = (/^#alta=([0-9a-f]{20,80})$/.exec(location.hash) || [])[1] || '';
if (alta) history.replaceState(null, '', location.pathname + location.search);
function puerta(msg) {
  $('#panel').hidden = true; $('#salir').hidden = true; $('#puerta').hidden = false; $('#claveE').textContent = msg || '';
  $('#puertaT').textContent = alta ? 'Creá tu clave' : 'Entrá a tu panel';
  $('#puertaP').textContent = alta ? 'Elegí una clave de 8 caracteres o más. Es solo para este panel y nadie más la ve.' : 'Acá ves cuántas veces tocaron los botones de cada ficha.';
  $('#otra').hidden = !alta; $('#clave').autocomplete = alta ? 'new-password' : 'current-password'; $('#claveB').textContent = alta ? 'Crear y entrar' : 'Entrar';
}
const MOT = { clave: 'La clave no es esa.', espera: 'Hubo muchos intentos. Probá de nuevo en 15 minutos.', corta: 'La clave tiene que tener 8 caracteres o más.', enlace: 'Este enlace ya se usó o venció. Pedime otro.' };
$('#fClave').addEventListener('submit', async (e) => {
  e.preventDefault(); const c = $('#clave').value, er = $('#claveE'); er.textContent = '';
  if (alta && c.length < 8) { er.textContent = MOT.corta; return; }
  if (alta && c !== $('#clave2').value) { er.textContent = 'Las dos claves no coinciden.'; return; }
  $('#claveB').disabled = true;
  try {
    const r = alta ? await rpc('vetba_crear_clave', { p_enlace: alta, p_clave: c }) : await rpc('vetba_entrar', { p_clave: c });
    if (!r.ok) er.textContent = MOT[r.motivo] || 'No se pudo entrar.';
    else { sesion = r.sesion; guarda.set(sesion); alta = ''; $('#fClave').reset(); cargar(); }
  } catch (x) { er.textContent = 'No pude conectar. Revisá tu internet y probá de nuevo.'; }
  $('#claveB').disabled = false;
});
$('#salir').addEventListener('click', () => { if (sesion) rpc('vetba_salir', { p_sesion: sesion }).catch(() => {}); sesion = null; guarda.set(null); puerta(); });

/* ---------- datos ---------- */
function rango() {
  const h = hoyAR(), m = h.slice(0, 8) + '01';
  if (per === 'mes') { const n = dif(m, h), a = mas(m, -1).slice(0, 8) + '01', fin = mas(a, n), tope = mas(m, -1); return { d: m, h, ad: a, ah: fin > tope ? tope : fin }; }
  if (per === 'pasado') { const f = mas(m, -1), d = f.slice(0, 8) + '01', af = mas(d, -1); return { d, h: f, ad: af.slice(0, 8) + '01', ah: af }; }
  let d, hh = h;
  if (per === 'fechas') { d = $('#desde').value; hh = $('#hasta').value; } else d = mas(h, 1 - +per);
  const n = dif(d, hh); return { d, h: hh, ad: mas(d, -n - 1), ah: mas(d, -1) };
}
function inventar(d, h) { // solo para el ejemplo de la vista previa
  let s = 7; const az = () => (s = (s * 16807) % 2147483647) / 2147483647, l = TODO.filter((x) => x.telefono_e164).slice(0, 60), f = [];
  for (let x = d; x <= h; x = mas(x, 1)) { const n = 3 + Math.floor(az() * 9); for (let i = 0; i < n; i++) { const r = l[Math.floor(az() * az() * l.length)], b = az(); f.push([x, r.id, b < .55 ? 'llamar' : b < .7 && r.whatsapp ? 'whatsapp' : 'como_llegar', ['ficha-seo', 'listado', 'urgencia', 'barrio'][Math.floor(az() * 4)], ['google', 'google', 'google', 'directo', 'redes'][Math.floor(az() * 5)], 1]); } }
  return { ok: true, primero: d, filas: f, descartes: { repetido: 14, robot: 6 } };
}
async function cargar() {
  const yo = ++pedido, r = rango(); $('#panelE').textContent = '';
  if (!r.d || !r.h || r.h < r.d || dif(r.ad, r.h) > 800) { $('#panelE').textContent = 'Revisá las fechas: "Desde" va antes que "Hasta", con un año como máximo.'; return; }
  try {
    if (!TODO.length) { TODO = await (await fetch('/data.json')).json(); LUG = new Map(TODO.map((x) => [x.id, x])); }
    const x = EJEMPLO ? inventar(r.ad, r.h) : await rpc('vetba_panel', { p_sesion: sesion, p_desde: r.ad, p_hasta: r.h, p_prueba: !EN_VIVO });
    if (yo !== pedido) return;
    if (!x.ok) { if (x.motivo === 'sesion') { sesion = null; guarda.set(null); puerta('Tu sesión venció. Entrá de nuevo.'); } else $('#panelE').textContent = 'No pude leer esas fechas.'; return; }
    R = r; DATO = { filas: x.filas.filter((f) => f[0] >= r.d), antes: x.filas.filter((f) => f[0] >= r.ad && f[0] <= r.ah), descartes: x.descartes || {}, primero: x.primero };
    $('#puerta').hidden = true; $('#panel').hidden = false; $('#salir').hidden = EJEMPLO; pintar();
  } catch (e) { if (sesion || EJEMPLO) { $('#puerta').hidden = true; $('#panel').hidden = false; $('#panelE').textContent = 'No pude cargar los datos. Revisá tu internet y probá de nuevo.'; } }
}
const suma = (l, i) => { const o = {}; l.forEach((f) => { o[f[i]] = (o[f[i]] || 0) + f[5]; }); return o; }, total = (l) => l.reduce((a, f) => a + f[5], 0);

/* ---------- dibujo ---------- */
function columnas(filas, d, h, alto) {
  const dias = []; for (let x = d; x <= h; x = mas(x, 1)) dias.push(x);
  const paso = dias.length > 100 ? 7 : 1, g = []; for (let i = 0; i < dias.length; i += paso) g.push({ a: dias[i], b: dias[Math.min(i + paso, dias.length) - 1], v: {} });
  filas.forEach((f) => { const c = g[Math.floor(dif(d, f[0]) / paso)]; if (c) c.v[f[2]] = (c.v[f[2]] || 0) + f[5]; });
  const W = Math.min(1160, Math.max(320, ($('main').clientWidth || 360) - (alto < 200 ? 0 : 0))), w = alto < 200 ? Math.min(W, 590) : W, H = alto, izq = 30, pie = 24, tot = (c) => BOT.reduce((a, [k]) => a + (c.v[k] || 0), 0);
  const max = Math.max(1, ...g.map(tot)), esc1 = [1, 2, 4, 5, 10, 20, 40, 50, 100, 200, 400, 500, 1000, 2000, 5000].find((x) => x * 2 >= max) || Math.ceil(max / 2), top = esc1 * 2, y = (n) => 8 + (H - pie - 8) * (1 - n / top), an = (w - izq) / g.length, b = Math.min(24, Math.max(2, an - 2));
  let s = [0, esc1, top].map((n) => '<line x1="' + izq + '" x2="' + w + '" y1="' + y(n) + '" y2="' + y(n) + '" stroke="rgba(158,200,232,.16)"/><text x="' + (izq - 8) + '" y="' + (y(n) + 4) + '" text-anchor="end">' + nf.format(n) + '</text>').join('');
  const cada = Math.ceil(g.length / Math.max(2, Math.floor((w - izq) / 74)));
  g.forEach((c, i) => {
    const x = izq + an * i + (an - b) / 2; let base = 0, m = ''; const con = BOT.filter(([k]) => c.v[k]);
    con.forEach(([k], j) => { const y0 = y(base), y1 = y(base + c.v[k]), hh = Math.max(1, y0 - y1 - (j < con.length - 1 ? 2 : 0)), r = j === con.length - 1 ? Math.min(4, b / 2, hh) : 0, yy = y0 - hh; m += '<path fill="var(--' + k + ')" d="M' + x + ' ' + y0 + 'V' + (yy + r) + 'q0 ' + -r + ' ' + r + ' ' + -r + 'h' + (b - 2 * r) + 'q' + r + ' 0 ' + r + ' ' + r + 'V' + y0 + 'z"/>'; base += c.v[k]; });
    const cuando = c.a === c.b ? fecha(c.a, { weekday: 'long' }) : 'Del ' + fecha(c.a) + ' al ' + fecha(c.b), t = cuando + ': ' + toques(tot(c)) + (con.length ? '. ' + con.map(([k, n]) => n + ' ' + c.v[k]).join(', ') : '');
    s += '<g class="d" tabindex="0" role="img" aria-label="' + esc(t) + '" data-tip="' + esc(t) + '"><rect class="banda" x="' + (izq + an * i) + '" y="0" width="' + an + '" height="' + (H - pie) + '"/>' + m + '</g>';
    if (i % cada === 0 && izq + an * i + an / 2 < w - 18) s += '<text x="' + (izq + an * i + an / 2) + '" y="' + (H - 5) + '" text-anchor="middle">' + (+c.a.slice(8)) + '/' + (+c.a.slice(5, 7)) + '</text>';
  });
  return '<svg viewBox="0 0 ' + w + ' ' + H + '" style="max-width:' + w + 'px">' + s + '</svg>';
}
function barras(o, nombres) {
  const l = Object.entries(o).sort((a, b) => b[1] - a[1]), m = Math.max(1, ...l.map((x) => x[1]));
  return l.length ? l.map(([k, n]) => '<div><span>' + esc(nombres[k] || k) + '</span><u style="width:' + (100 * n / m).toFixed(1) + '%"></u><b>' + nf.format(n) + '</b></div>').join('') : '<p class="vacio">Todavía no hay toques en este período.</p>';
}
const enRango = () => (R.d === R.h ? 'El ' + fecha(R.d) : 'Del ' + fecha(R.d) + ' al ' + fecha(R.h, { year: 'numeric' }));
function pintar() {
  const t = total(DATO.filas), a = total(DATO.antes), b = suma(DATO.filas, 2);
  $$('#periodos .chip').forEach((c) => c.setAttribute('aria-pressed', c.dataset.p === per));
  $('#rango').textContent = enRango(); $('#nTotal').textContent = nf.format(t); $('#tTotal').textContent = t === 1 ? 'toque' : 'toques';
  $('#cambio').textContent = DATO.primero && DATO.primero <= R.ad ? (a === t ? 'Igual que en el período anterior.' : nf.format(Math.abs(t - a)) + (t > a ? ' más' : ' menos') + ' que en el período anterior (' + nf.format(a) + ').') : DATO.primero ? 'El contador empezó el ' + fecha(DATO.primero) + ', así que todavía no hay con qué comparar.' : 'Cuando alguien toque un botón de contacto, aparece acá.';
  $('#tres').innerHTML = BOT.map(([k, n]) => '<div><i class="k" style="background:var(--' + k + ')"></i><span>' + n + '</span><span style="display:flex;gap:10px;align-items:baseline"><b>' + nf.format(b[k] || 0) + '</b><small>' + (t ? Math.round(100 * (b[k] || 0) / t) : 0) + '%</small></span></div>').join('');
  $('#leyenda').innerHTML = BOT.map(([k, n]) => '<span><i class="k" style="background:var(--' + k + ')"></i>' + n + '</span>').join('');
  $('#dias').innerHTML = columnas(DATO.filas, R.d, R.h, 230); $('#fuentes').innerHTML = barras(suma(DATO.filas, 4), FUE);
  const de = DATO.descartes; $('#pie').textContent = 'Un toque no prueba que la llamada o el viaje se hayan hecho. El mismo botón de la misma ficha cuenta una sola vez cada 30 minutos por persona. En estas fechas y las anteriores que se comparan dejamos afuera ' + nf.format(de.repetido || 0) + ' repetidos, ' + nf.format(de.robot || 0) + ' de robots y ' + nf.format(de.tope || 0) + ' por exceso.';
  ver = 25; lista();
}
function filtradas() {
  const por = new Map(); DATO.filas.forEach((f) => { const o = por.get(f[1]) || { n: 0 }; o.n += f[5]; o[f[2]] = (o[f[2]] || 0) + f[5]; por.set(f[1], o); });
  const q = norm($('#q').value.trim()), ti = $('#tipo').value, zo = $('#zona').value, ids = q ? [...new Set([...por.keys(), ...LUG.keys()])] : [...por.keys()];
  return ids.map((id) => ({ id, r: LUG.get(id) || { nombre: 'Ficha dada de baja (' + id + ')' }, o: por.get(id) || { n: 0 } }))
    .filter(({ r }) => (!q || norm([r.nombre, r.barrio, r.localidad].join(' ')).includes(q)) && (!ti || norm(r.tipo).replace(/[^a-z]/g, '').startsWith(ti)) && (!zo || r.zona === zo))
    .sort((x, y) => y.o.n - x.o.n || String(x.r.nombre).localeCompare(y.r.nombre, 'es'));
}
function lista() {
  const l = filtradas(), con = l.filter((x) => x.o.n).length, max = Math.max(1, ...l.map((x) => x.o.n));
  $('#cuantas').textContent = con === 1 ? '1 lugar con toques.' : nf.format(con) + ' lugares con toques.';
  $('#fichas').innerHTML = l.slice(0, ver).map(({ id, r, o }) => '<li><button type="button" data-f="' + id + '"><strong>' + esc(r.nombre) + '</strong><small>' + esc([r.barrio || r.localidad, r.zona].filter((x, i, a) => x && a.indexOf(x) === i).join(', ')) + '</small><span class="n">' + nf.format(o.n) + '</span>' + (o.n ? '<span class="p" style="width:' + Math.max(6, 100 * o.n / max).toFixed(1) + '%" aria-hidden="true">' + BOT.filter(([k]) => o[k]).map(([k]) => '<u style="flex:' + o[k] + ';background:var(--' + k + ')"></u>').join('') + '</span>' : '') + '</button></li>').join('') || '<li class="vacio">No hay fichas con toques para esa búsqueda.</li>';
  $('#mas').hidden = l.length <= ver;
}
function detalle(id) {
  const r = LUG.get(id) || { nombre: 'Ficha ' + id }, f = DATO.filas.filter((x) => x[1] === id), n = total(f), b = suma(f, 2);
  const partes = BOT.filter(([k]) => b[k]).map(([k, t]) => b[k] + ' en ' + t), junto = partes.length > 1 ? partes.slice(0, -1).join(', ') + ' y ' + partes[partes.length - 1] : partes[0];
  const txt = 'Hola, te escribo de VetBA (vetba.com.ar).\n\n' + (n ? enRango() + ', tocaron ' + veces(n) + ' los botones de contacto de la ficha de ' + r.nombre + ': ' + junto + '.' : 'La ficha de ' + r.nombre + ' ya está publicada en VetBA.') + '\n\nSi querés, te ayudo a completarla con tus horarios, tu WhatsApp y tus fotos.';
  $('#detT').textContent = r.nombre;
  $('#detB').innerHTML = '<p class="lead" style="margin-top:6px">' + esc(enRango()) + ': ' + toques(n) + '.</p><div class="tres" style="margin-top:14px">' + BOT.map(([k, t]) => '<div><i class="k" style="background:var(--' + k + ')"></i><span>' + t + '</span><b>' + nf.format(b[k] || 0) + '</b></div>').join('') + '</div>' + (n ? '<h3>Día por día</h3><div class="plot">' + columnas(f, R.d, R.h, 160) + '</div><h3>Dónde tocaron</h3><div class="barras">' + barras(suma(f, 3), ORI) + '</div>' : '') +
    '<h3>Mensaje para mandarle</h3><textarea class="msj" id="msj" aria-label="Mensaje para la veterinaria">' + esc(txt) + '</textarea><p style="margin-top:12px;display:flex;gap:10px;flex-wrap:wrap"><button class="b call" type="button" id="copiar">Copiar mensaje</button>' + (r.slug ? '<a class="b" href="/ficha/' + esc(r.slug) + '" target="_blank" rel="noopener">Ver la ficha</a>' : '') + '</p>';
  $('#det').showModal(); $('#det').scrollTop = 0;
  $('#copiar').addEventListener('click', async (e) => { const m = $('#msj'); try { await navigator.clipboard.writeText(m.value); } catch (x) { m.select(); document.execCommand('copy'); } e.target.textContent = 'Copiado'; });
}
function planilla() {
  const c = (v) => { v = String(v == null ? '' : v); if (/^[=+\-@]/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; };
  const l = [['Ficha', 'Rubro', 'Barrio', 'Zona', 'Llamar', 'WhatsApp', 'Cómo llegar', 'Total']].concat(filtradas().filter((x) => x.o.n).map(({ r, o }) => [r.nombre, r.tipo, r.barrio || r.localidad, r.zona, o.llamar || 0, o.whatsapp || 0, o.como_llegar || 0, o.n]));
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + l.map((f) => f.map(c).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' })); a.download = 'vetba-toques-' + R.d + '-a-' + R.h + (EN_VIVO ? '' : '-prueba') + '.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

/* ---------- eventos ---------- */
$('#periodos').addEventListener('click', (e) => { const c = e.target.closest('[data-p]'); if (!c) return; per = c.dataset.p; const f = per === 'fechas'; $('#fechas').hidden = !f; if (f) { $$('#periodos .chip').forEach((x) => x.setAttribute('aria-pressed', x === c)); $('#hasta').value = $('#hasta').value || hoyAR(); $('#desde').value = $('#desde').value || mas(hoyAR(), -13); return; } cargar(); });
$('#verFechas').addEventListener('click', cargar);
['#q', '#tipo', '#zona'].forEach((s) => $(s).addEventListener('input', () => { ver = 25; lista(); }));
$('#mas').addEventListener('click', () => { ver += 50; lista(); }); $('#csv').addEventListener('click', planilla);
$('#fichas').addEventListener('click', (e) => { const b = e.target.closest('[data-f]'); if (b) detalle(+b.dataset.f); });
$('#detX').addEventListener('click', () => $('#det').close()); $('#det').addEventListener('click', (e) => { if (e.target === $('#det')) $('#det').close(); });
const tip = (e) => { const g = e.target.closest && e.target.closest('[data-tip]'), t = $('#tip'); if (!g) { t.hidden = true; return; } t.textContent = g.dataset.tip; (g.closest('dialog') || document.body).append(t); t.hidden = false; const r = g.getBoundingClientRect(), w = t.offsetWidth; t.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + 'px'; t.style.top = Math.max(8, r.top - t.offsetHeight - 6) + 'px'; };
['pointerover', 'focusin', 'click'].forEach((n) => document.addEventListener(n, tip)); addEventListener('scroll', () => { $('#tip').hidden = true; }, true);
let ancho = innerWidth; addEventListener('resize', () => { if (R && innerWidth !== ancho) { ancho = innerWidth; $('#dias').innerHTML = columnas(DATO.filas, R.d, R.h, 230); } });

if (!EN_VIVO) { const a = $('#aviso'); a.hidden = false; a.textContent = EJEMPLO ? 'Ejemplo con números inventados, para que veas cómo queda. No son toques reales.' : 'Vista previa: solo cuenta los toques que se hacen en esta versión de prueba.'; }
if (EJEMPLO || (sesion && !alta)) cargar(); else puerta();
