#!/usr/bin/env node
// VetBA — generador de páginas estáticas SEO (sin dependencias).
//
//   node scripts/generar-paginas.mjs        (o: npm run build:seo)
//
// Lee data.json y genera:
//   /veterinarias/index.html                      índice de barrios
//   /veterinarias/<barrio>/index.html             una por barrio/localidad con registros
//   /urgencias-24-horas/index.html                índice
//   /urgencias-24-horas/<zona>/index.html         una por zona con lugares 24 h
//   /ficha/<slug>/index.html                      una por establecimiento
//   /sitemap.xml y /robots.txt
//
// Todo el contenido va renderizado en el HTML (no depende de JS). Las carpetas
// generadas están en .gitignore: en Vercel se crean en cada deploy (buildCommand).
// El sitio principal (index.html + data.json) funciona igual sin correr este script.

import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = process.env.VETBA_ROOT || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE = 'https://www.vetba.com.ar';
const WHATSAPP_CONTACTO = '5491160374306';
const HOY = new Date().toISOString().slice(0, 10);

// Las calificaciones de data.json son de Google, no recolectadas por VetBA.
// Las directrices de Google para fragmentos de reseñas no permiten marcar reseñas
// tomadas de otro sitio: activarlo puede generar una acción manual. Encendelo solo
// cuando VetBA tenga reseñas propias.
const INCLUIR_AGGREGATE_RATING = false;

const data = JSON.parse(readFileSync(path.join(ROOT, 'data.json'), 'utf8'));

/* ---------------- utilidades ---------------- */
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const slugify = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const barrioDe = (r) => (r.barrio !== undefined ? r.barrio : r.localidad) || null;
// Solo veterinarias: una peluquería con "24 h" en Google no sirve para una urgencia.
const es24 = (r) => r.tipo === 'veterinaria' && !!(r.horarios && r.horarios['24h']);
const esPago = (r) => r.plan === 'pro' || r.plan === 'premium';
const nf1 = new Intl.NumberFormat('es-AR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const nf0 = new Intl.NumberFormat('es-AR');
const score = (r) => { const v = +r['reseñas'] || 0, R = +r.rating || 0; return R ? (v * R + 20 * 4.4) / (v + 20) : 0; };
const orden = (a, b) => ((b.plan === 'premium' ? 2 : b.plan === 'pro' ? 1 : 0) - (a.plan === 'premium' ? 2 : a.plan === 'pro' ? 1 : 0)) || score(b) - score(a);
const VALIDADO = data.some((r) => r.telefono_e164);
const USA_OSM = data.some((r) => (r.fuente || []).includes('osm'));
// Teléfono para tel:/schema. Con data validada, un teléfono inválido no se publica como link.
const e164 = (t) => { const d = String(t || '').replace(/\D/g, ''); if (!d) return ''; return d.startsWith('54') ? '+' + d : '+54' + d.replace(/^0/, ''); };
const telDe = (r) => r.telefono_e164 || (VALIDADO ? '' : e164(r.telefono));
const mapsHref = (r) => 'https://www.google.com/maps/dir/?api=1&destination=' + r.lat + ',' + r.lng + (r.placeId ? '&destination_place_id=' + encodeURIComponent(r.placeId) : '');
const waLink = (num, msg) => 'https://wa.me/' + String(num).replace(/\D/g, '') + (msg ? '?text=' + encodeURIComponent(msg) : '');
const km = (a, b) => { const R = 6371, rad = Math.PI / 180, dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad; const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); };
const plural = (n, s, p) => nf0.format(n) + ' ' + (n === 1 ? s : p);

const TIPO = { veterinaria: 'Veterinaria', peluqueria: 'Peluquería canina', petshop: 'Pet shop', laboratorio: 'Laboratorio veterinario' };
const TIPO_PL = { veterinaria: 'veterinarias', peluqueria: 'peluquerías caninas', petshop: 'pet shops', laboratorio: 'laboratorios veterinarios' };
const SERV = { consultas: 'Consultas', vacunacion: 'Vacunación', '24hs': '24 horas', urgencias: 'Urgencias', internacion: 'Internación', peluqueria: 'Peluquería', bano: 'Baño', alimentos: 'Alimentos', accesorios: 'Accesorios', petshop: 'Pet shop', laboratorio: 'Laboratorio', analisis: 'Análisis' };
const servLabel = (s) => SERV[s] || s.charAt(0).toUpperCase() + s.slice(1).replace(/_/g, ' ');
const SCHEMA_TYPE = { veterinaria: 'VeterinaryCare', petshop: 'PetStore', peluqueria: 'LocalBusiness', laboratorio: 'MedicalBusiness' };
const DIAS = ['lun', 'mar', 'mie', 'jue', 'vie', 'sab', 'dom'];
const DIAS_SCHEMA = { lun: 'Monday', mar: 'Tuesday', mie: 'Wednesday', jue: 'Thursday', vie: 'Friday', sab: 'Saturday', dom: 'Sunday' };
const DIAS_TXT = { lun: 'Lunes', mar: 'Martes', mie: 'Miércoles', jue: 'Jueves', vie: 'Viernes', sab: 'Sábado', dom: 'Domingo' };
const ZONA_SLUG = (z) => slugify(z);
const REGION = (z) => (z === 'CABA' ? 'Ciudad Autónoma de Buenos Aires' : 'Buenos Aires');

const fichaUrl = (r) => SITE + '/ficha/' + r.slug;
const barrioUrl = (b) => SITE + '/veterinarias/' + slugify(b);
const partidoUrl = (p) => SITE + '/veterinarias/partido/' + slugify(p);

const ARR = (a) => (Array.isArray(a) ? a : []);

/* ---------------- horarios ---------------- */
function openingHoursSpec(r) {
  const h = r.horarios;
  if (!h) return undefined;
  if (h['24h']) return [{ '@type': 'OpeningHoursSpecification', dayOfWeek: Object.values(DIAS_SCHEMA), opens: '00:00', closes: '23:59' }];
  const out = [];
  for (const d of DIAS) {
    if (!Array.isArray(h[d])) continue;
    for (const f of h[d]) {
      const m = /^(\d{2}:\d{2})-(\d{2}:\d{2})$/.exec(f);
      if (m) out.push({ '@type': 'OpeningHoursSpecification', dayOfWeek: DIAS_SCHEMA[d], opens: m[1], closes: m[2] === '24:00' ? '23:59' : m[2] });
    }
  }
  return out.length ? out : undefined;
}
const serviciosDe = (r) => ARR(r.servicios).filter((x) => x !== '24hs' || es24(r));
function estadoHTML(r) {
  const h = r.horarios;
  if (h && h['24h']) return '<span class="st h24">Abierto 24 h</span>';
  if (h) return '<span class="st" data-h="' + esc(JSON.stringify(h)) + '">Ver horario</span>';
  return '<span class="st desconocido">Horario sin confirmar</span>';
}
// Sin JS se ve la tabla; con JS se reemplaza por las barras de la semana.
function semanaTabla(r) {
  const h = r.horarios;
  if (!h) return '<p>No tenemos el horario confirmado. Llamá antes de ir.</p>';
  const filas = h['24h'] ? '<tr><td>Todos los días</td><td>24 horas</td></tr>' : DIAS.filter((d) => Array.isArray(h[d])).map((d) => '<tr><td>' + DIAS_TXT[d] + '</td><td>' + (h[d].length ? esc(h[d].join(' y ').replace(/-/g, ' a ')) : 'Cerrado') + '</td></tr>').join('');
  const fuente = es24(r) ? (r.h24_fuente === 'web' ? 'Su propia web dice que atienden las 24 horas.' : 'Figura 24 horas en Google (noviembre de 2026). Llamá antes de salir.') : 'Horario tomado de Google u OpenStreetMap en noviembre de 2026. En feriados puede cambiar.';
  return '<div data-semana="' + esc(JSON.stringify(h)) + '"><table class="prices">' + filas + '</table></div><p class="note">' + fuente + '</p>';
}

/* ---------------- plantilla ---------------- */
const LOGO = '<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="32" fill="#FFC46B"/><g fill="#060A20"><ellipse cx="22.5" cy="22" rx="4.8" ry="6.3"/><ellipse cx="41.5" cy="22" rx="4.8" ry="6.3"/><ellipse cx="13.6" cy="33" rx="4.2" ry="5.4"/><ellipse cx="50.4" cy="33" rx="4.2" ry="5.4"/><path d="M32 31c-7.6 0-13.4 8.6-13.4 13.4 0 3.800 2.900 5.700 6.700 5.700 2.900 0 4.300-1.400 6.700-1.400s3.800 1.400 6.700 1.400c3.800 0 6.700-1.900 6.700-5.700C45.400 39.600 39.600 31 32 31z"/></g></svg>';
// Cabecera: la ciudad de noche centrada en el barrio o en la ficha, con las luces reales de ese momento (assets/fondo.js).
// En urgencias va una foto de archivo, nunca de un local: por eso alt vacío y el aviso.
const ciudadDe = (lat, lng, ancho, yo) => ({ lat, lng, ancho, yo });
const cabecera = (html, f) => '<section class="cab">' + (f === 'urgencia'
  ? '<div class="fondo"><picture><source media="(max-width:899px)" srcset="/media/urgencia-m.webp"><img src="/media/urgencia.webp" alt="" width="1500" height="1000" fetchpriority="high"></picture></div><p class="ilus">Foto ilustrativa</p>'
  : '<div class="ciudad-fondo" data-lat="' + f.lat.toFixed(5) + '" data-lng="' + f.lng.toFixed(5) + '" data-ancho="' + f.ancho.toFixed(1) + '"' + (f.yo ? ' data-yo="' + esc(f.yo.horarios ? JSON.stringify(f.yo.horarios) : '') + '"' : '') + '><canvas aria-hidden="true"></canvas></div>') + '<div class="wrap">' + html + '</div></section>';
const cuerpo = (cab, resto, f) => cabecera(cab, f) + '<div class="wrap pagina">' + resto + '</div>';
const h1 = (t) => '<h1' + (t.length > 34 ? ' class="largo"' : '') + '>' + esc(t) + '</h1>';
const medio = (rs) => { const g = rs.filter((r) => typeof r.lat === 'number'), lat = g.reduce((a, r) => a + r.lat, 0) / g.length, lng = g.reduce((a, r) => a + r.lng, 0) / g.length; return ciudadDe(lat, lng, Math.min(16, Math.max(4, 2.6 * Math.max(...g.map((r) => km({ lat, lng }, r)))))); };

function page({ title, desc, canonical, body, jsonld = [], noindex = false }) {
  return `<!DOCTYPE html>
<html lang="es-AR" data-estatica="1">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${canonical}">
${noindex ? '<meta name="robots" content="noindex,follow">\n' : ''}<meta name="theme-color" content="#060A20">
<meta property="og:type" content="website">
<meta property="og:site_name" content="VetBA">
<meta property="og:locale" content="es_AR">
<meta property="og:url" content="${canonical}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:image" content="${SITE}/og.jpg">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(desc)}">
<meta name="twitter:image" content="${SITE}/og.jpg">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="icon" href="/favicon-32.png" sizes="32x32" type="image/png">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="preload" href="/assets/fonts/caslon.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/assets/vetba.css">
${jsonld.map((o) => '<script type="application/ld+json">' + JSON.stringify(o).replace(/</g, '\\u003c') + '</script>').join('\n')}
</head>
<body>
<header class="top"><div class="wrap"><a class="logo" href="/" aria-label="VetBA, inicio">${LOGO}VetBA</a><nav class="nav" aria-label="Principal"><a href="/#directorio">Buscar</a><a href="/veterinarias">Barrios</a><a href="/recordatorios">Vacunas</a><a href="/#profesionales">Sumá tu veterinaria</a><a class="b urg" href="/?urgencia=1">Tengo una urgencia</a></nav><a class="b so-movil" href="/#directorio" style="margin-left:auto">Buscar</a></div></header>
<main>
${body}
</main>
<a class="b urg urg-fab" href="/?urgencia=1">Tengo una urgencia</a>
<footer><div class="wrap">
<p><a href="/">VetBA</a> · <a href="/veterinarias">Veterinarias por barrio</a> · <a href="/urgencias-24-horas">Urgencias 24 horas</a> · <a href="/recordatorios">Recordatorio de vacunas</a> · <a href="/terminos">Términos</a> · <a href="/privacidad">Privacidad</a></p>
<div class="f-bottom"><p>Calificaciones y reseñas: Google. Los datos pueden cambiar, llamá antes de ir.${USA_OSM ? ' Parte de los datos de establecimientos: © <a href="https://www.openstreetmap.org/copyright">colaboradores de OpenStreetMap</a> (licencia ODbL).' : ''}</p><p>Las fotos son ilustrativas y no muestran los locales. <a href="/#creditos">Créditos</a></p></div>
</div></footer>
<script src="/assets/horario.js"></script>
${body.includes("ciudad-fondo") ? '<script defer src="/assets/ciudad.js"></script>\n<script defer src="/assets/fondo.js"></script>\n' : ''}<script defer src="/assets/contador.js"></script>
<script defer src="/_vercel/insights/script.js"></script>
</body>
</html>
`;
}
function breadcrumbs(items) { // [[nombre, url|null], ...]
  const html = '<nav class="bc" aria-label="Migas de pan"><ol>' + items.map(([n, u]) => '<li>' + (u ? '<a href="' + (u.replace(SITE, '') || '/') + '">' + esc(n) + '</a>' : '<span aria-current="page">' + esc(n) + '</span>') + '</li>').join('') + '</ol></nav>';
  const ld = { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: items.map(([n, u], i) => Object.assign({ '@type': 'ListItem', position: i + 1, name: n }, u ? { item: u } : {})) };
  return { html, ld };
}
function actions(r, origen) {
  const da = ' data-id="' + r.id + '" data-slug="' + esc(r.slug) + '" data-origen="' + origen + '"';
  const tel = telDe(r);
  return '<div class="acts">' +
    (tel ? '<a class="b call" href="tel:' + tel + '" data-track="Llamar"' + da + '>Llamar</a>' : '') +
    (r.whatsapp ? '<a class="b wa" href="' + esc(waLink(r.whatsapp, 'Hola, los encontré en VetBA, quería hacer una consulta')) + '" target="_blank" rel="noopener" data-track="WhatsApp"' + da + '>WhatsApp</a>' : '') +
    (r.a_domicilio === true ? '' : '<a class="b" href="' + esc(mapsHref(r)) + '" target="_blank" rel="noopener" data-track="Como llegar"' + da + '>Cómo llegar</a>') + '</div>';
}
function card(r, origen) {
  const b = barrioDe(r);
  return '<article class="card' + (esPago(r) ? ' pro' : '') + '"><div class="tags">' + estadoHTML(r) + '<span class="tag t-' + r.tipo + '">' + esc(TIPO[r.tipo] || r.tipo) + '</span>' + (r.a_domicilio === true ? '<span class="tag">Va a tu casa</span>' : '') + (esPago(r) ? '<span class="tag ver">Verificado</span>' : '') + '</div>' +
    '<h3><a href="/ficha/' + esc(r.slug) + '">' + esc(r.nombre) + '</a></h3>' +
    '<div class="meta">' + esc([r.direccion, b].filter(Boolean).join(', ')) + '</div>' +
    (+r.rating > 0 ? '<div class="rating">' + nf1.format(r.rating) + ' ★ <small>' + nf0.format(r['reseñas'] || 0) + ' reseñas en Google</small></div>' : '') +
    actions(r, origen) + '</article>';
}
function businessLD(r) {
  const b = barrioDe(r);
  const o = {
    '@context': 'https://schema.org',
    '@type': SCHEMA_TYPE[r.tipo] || 'LocalBusiness',
    '@id': fichaUrl(r) + '#negocio',
    name: r.nombre,
    url: fichaUrl(r),
    address: { '@type': 'PostalAddress', streetAddress: r.direccion, addressLocality: b || r.zona, addressRegion: REGION(r.zona), addressCountry: 'AR' }
  };
  if (telDe(r)) o.telephone = telDe(r);
  if (typeof r.lat === 'number') o.geo = { '@type': 'GeoCoordinates', latitude: r.lat, longitude: r.lng };
  if (r.placeId) o.hasMap = 'https://www.google.com/maps/place/?q=place_id:' + r.placeId;
  const oh = openingHoursSpec(r); if (oh) o.openingHoursSpecification = oh;
  if (INCLUIR_AGGREGATE_RATING && +r.rating > 0 && +r['reseñas'] > 0) o.aggregateRating = { '@type': 'AggregateRating', ratingValue: r.rating, reviewCount: r['reseñas'], bestRating: 5, worstRating: 1 };
  return o;
}
function write(rel, html) {
  const file = path.join(ROOT, rel);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, html);
}

/* ---------------- preparar datos ---------------- */
for (const dir of ['veterinarias', 'urgencias-24-horas', 'ficha']) rmSync(path.join(ROOT, dir), { recursive: true, force: true });

// Una localidad con el mismo nombre en dos partidos (p. ej. Loma Hermosa) tiene una página por partido.
const partidosDe = {};
for (const r of data) { const b = barrioDe(r); if (b) (partidosDe[b] = partidosDe[b] || new Set()).add(r.partido || r.zona); }
const claveBarrio = (r) => { const b = barrioDe(r); if (!b) return null; return partidosDe[b].size > 1 ? b + ' (' + (r.partido || r.zona) + ')' : b; };
const porBarrio = new Map();
for (const r of data) { const b = claveBarrio(r); if (!b) continue; if (!porBarrio.has(b)) porBarrio.set(b, []); porBarrio.get(b).push(r); }
const slugsBarrio = new Map();
for (const b of porBarrio.keys()) { const s = slugify(b); if (slugsBarrio.has(s)) throw new Error('Slug de barrio duplicado: ' + s); slugsBarrio.set(s, b); }
const centro = new Map([...porBarrio].map(([b, rs]) => { const g = rs.filter((r) => typeof r.lat === 'number'); return [b, { lat: g.reduce((a, r) => a + r.lat, 0) / g.length, lng: g.reduce((a, r) => a + r.lng, 0) / g.length }]; }));
const vecinos = (b, n = 6) => [...centro.keys()].filter((x) => x !== b).map((x) => [x, km(centro.get(b), centro.get(x))]).sort((a, c) => a[1] - c[1]).slice(0, n).map(([x]) => x);
const zonaDeBarrio = (b) => porBarrio.get(b)[0].zona;

const urls = [{ loc: SITE + '/', pr: '1.0' }, { loc: SITE + '/recordatorios', pr: '0.7' }, { loc: SITE + '/veterinarias', pr: '0.8' }, { loc: SITE + '/urgencias-24-horas', pr: '0.8' }];
const titulos = new Map();
const checkTitle = (t, u) => { if (titulos.has(t)) throw new Error('Title duplicado: "' + t + '" en ' + u + ' y ' + titulos.get(t)); titulos.set(t, u); };

/* ---------------- páginas de barrio ---------------- */
for (const [b, rs] of porBarrio) {
  const s = slugify(b), url = barrioUrl(b);
  const vets = rs.filter((r) => r.tipo === 'veterinaria').sort(orden);
  const otros = rs.filter((r) => r.tipo !== 'veterinaria').sort(orden);
  const n24 = rs.filter(es24).length;
  const zona = zonaDeBarrio(b);
  const cuenta = Object.entries(rs.reduce((m, r) => (m[r.tipo] = (m[r.tipo] || 0) + 1, m), {})).sort((a, c) => c[1] - a[1]).map(([t, n]) => n + ' ' + (n === 1 ? (TIPO[t] || t).toLowerCase() : TIPO_PL[t])).join(', ');
  const top = vets.filter((r) => +r.rating > 0)[0];

  const tit = vets.length ? 'Veterinarias en ' + b : 'Servicios para mascotas en ' + b;
  const title = (vets.length ? 'Veterinarias en ' + b : 'Peluquerías y pet shops en ' + b) + (n24 ? ' — urgencias 24 h' : '') + ' | VetBA';
  const desc = (vets.length ? plural(vets.length, 'veterinaria', 'veterinarias') + ' en ' + b : 'Servicios para mascotas en ' + b) + ' (' + zona + ')' + (n24 ? ', ' + n24 + ' con atención 24 horas' : '') + '. Teléfonos, direcciones, horarios y cómo llegar.' + (otros.length ? ' También peluquerías y pet shops.' : '');
  checkTitle(title, url);
  const partidoB = rs[0].partido && rs.every((r) => r.partido === rs[0].partido) ? rs[0].partido : null;
  const bc = breadcrumbs(partidoB ? [['Inicio', SITE + '/'], ['Veterinarias', SITE + '/veterinarias'], [partidoB, partidoUrl(partidoB)], [b, null]] : [['Inicio', SITE + '/'], ['Veterinarias', SITE + '/veterinarias'], [b, null]]);
  const lista = vets.length ? vets : otros;
  const itemList = { '@context': 'https://schema.org', '@type': 'ItemList', name: tit, numberOfItems: rs.length, itemListElement: [...vets, ...otros].map((r, i) => ({ '@type': 'ListItem', position: i + 1, url: fichaUrl(r), name: r.nombre })) };
  const body = cuerpo(bc.html +
    h1(tit) +
    '<p class="lead">En VetBA hay ' + plural(rs.length, 'lugar', 'lugares') + ' para mascotas en ' + esc(b) + ' (' + esc(zona) + '): ' + esc(cuenta) + '.' +
      (n24 ? ' <b>' + plural(n24, 'figura', 'figuran') + ' como 24 horas.</b>' : '') +
      (top ? ' La mejor calificada en Google es <a href="/ficha/' + esc(top.slug) + '">' + esc(top.nombre) + '</a> (' + nf1.format(top.rating) + ' ★, ' + nf0.format(top['reseñas'] || 0) + ' reseñas).' : '') +
      ' Llamá antes de ir para confirmar horario.</p>' +
    (n24 ? '<p><a class="b urg big" href="/urgencias-24-horas/' + ZONA_SLUG(zona) + '">Ver urgencias 24 h en ' + esc(zona) + '</a></p>' : ''),
    '<div class="cards">' + lista.map((r) => card(r, 'barrio')).join('') + '</div>' +
    (vets.length && otros.length ? '<h2>Peluquerías, pet shops y laboratorios en ' + esc(b) + '</h2><div class="cards">' + otros.map((r) => card(r, 'barrio')).join('') + '</div>' : '') +
    '<h2>Barrios cercanos</h2><div class="links">' + vecinos(b).map((x) => '<a href="/veterinarias/' + slugify(x) + '">Veterinarias en ' + esc(x) + '</a>').join('') + '</div>' +
    '<div class="box"><b>¿Tenés una veterinaria en ' + esc(b) + '?</b> <a href="' + esc(waLink(WHATSAPP_CONTACTO, 'Hola VetBA, tengo un negocio en ' + b + ' y quiero sumarlo o reclamar mi ficha.')) + '" target="_blank" rel="noopener">Sumala o reclamá tu ficha gratis</a>.</div>', medio(rs));
  write('veterinarias/' + s + '/index.html', page({ title, desc, canonical: url, body, jsonld: [bc.ld, itemList] }));
  urls.push({ loc: url, pr: '0.8' });
}

/* ---------------- páginas por partido (GBA) ---------------- */
const porPartido = new Map();
for (const r of data) if (r.partido) { if (!porPartido.has(r.partido)) porPartido.set(r.partido, []); porPartido.get(r.partido).push(r); }
for (const [p, rs] of porPartido) {
  const url = partidoUrl(p);
  const vets = rs.filter((r) => r.tipo === 'veterinaria').sort(orden), otros = rs.filter((r) => r.tipo !== 'veterinaria').sort(orden);
  const n24 = rs.filter(es24).length;
  const locs = {}; for (const r of rs) { const k = claveBarrio(r); if (k) locs[k] = (locs[k] || 0) + 1; }
  const title = 'Veterinarias en el partido de ' + p + (n24 ? ' — urgencias 24 h' : '') + ' | VetBA';
  checkTitle(title, url);
  const bc = breadcrumbs([['Inicio', SITE + '/'], ['Veterinarias', SITE + '/veterinarias'], ['Partido de ' + p, null]]);
  const itemList = { '@context': 'https://schema.org', '@type': 'ItemList', name: 'Veterinarias en ' + p, numberOfItems: rs.length, itemListElement: [...vets, ...otros].map((r, i) => ({ '@type': 'ListItem', position: i + 1, url: fichaUrl(r), name: r.nombre })) };
  const body = cuerpo(bc.html + h1('Veterinarias en el partido de ' + p) +
    '<p class="lead">En VetBA hay ' + plural(rs.length, 'lugar', 'lugares') + ' para mascotas en ' + esc(p) + ': ' + plural(vets.length, 'veterinaria', 'veterinarias') + (otros.length ? ' y ' + plural(otros.length, 'peluquería o pet shop', 'peluquerías y pet shops') : '') + '.' + (n24 ? ' <b>' + plural(n24, 'figura', 'figuran') + ' como 24 horas.</b>' : '') + ' Llamá antes de ir para confirmar horario.</p>',
    (Object.keys(locs).length ? '<h2>Por localidad</h2><div class="links">' + Object.keys(locs).sort((a, c) => a.localeCompare(c, 'es')).map((l) => '<a href="/veterinarias/' + slugify(l) + '">' + esc(l) + '<small>' + locs[l] + '</small></a>').join('') + '</div>' : '') +
    (vets.length ? '<h2>Veterinarias</h2><div class="cards">' + vets.map((r) => card(r, 'partido')).join('') + '</div>' : '') +
    (otros.length ? '<h2>Peluquerías, pet shops y laboratorios</h2><div class="cards">' + otros.map((r) => card(r, 'partido')).join('') + '</div>' : '') +
    '<h2>Otros partidos</h2><div class="links">' + [...porPartido.keys()].filter((x) => x !== p).map((x) => '<a href="/veterinarias/partido/' + slugify(x) + '">' + esc(x) + '</a>').join('') + '</div>', medio(rs));
  write('veterinarias/partido/' + slugify(p) + '/index.html', page({ title, desc: plural(rs.length, 'lugar', 'lugares') + ' para mascotas en el partido de ' + p + ': veterinarias' + (n24 ? ' (' + n24 + ' de 24 horas)' : '') + ', peluquerías y pet shops con teléfono, horario y cómo llegar.', canonical: url, body, jsonld: [bc.ld, itemList] }));
  urls.push({ loc: url, pr: '0.8' });
}

/* ---------------- índice de barrios ---------------- */
{
  const url = SITE + '/veterinarias';
  const bc = breadcrumbs([['Inicio', SITE + '/'], ['Veterinarias por barrio', null]]);
  const porZona = {};
  for (const b of [...porBarrio.keys()].sort((a, c) => a.localeCompare(c, 'es'))) (porZona[zonaDeBarrio(b)] = porZona[zonaDeBarrio(b)] || []).push(b);
  const body = cuerpo(bc.html + '<h1>Veterinarias por barrio en CABA y GBA</h1><p class="lead">Elegí tu barrio o localidad para ver veterinarias, peluquerías y pet shops con teléfono, dirección y cómo llegar.</p>',
    (porPartido.size ? '<h2>Por partido</h2><div class="links">' + [...porPartido.keys()].sort((a, c) => a.localeCompare(c, 'es')).map((p) => '<a href="/veterinarias/partido/' + slugify(p) + '">' + esc(p) + '<small>' + porPartido.get(p).length + '</small></a>').join('') + '</div>' : '') +
    Object.keys(porZona).sort().map((z) => '<h2>' + esc(z) + '</h2><div class="links">' + porZona[z].map((b) => '<a href="/veterinarias/' + slugify(b) + '">' + esc(b) + '<small>' + porBarrio.get(b).length + '</small></a>').join('') + '</div>').join(''), ciudadDe(-34.6, -58.46, 26));
  write('veterinarias/index.html', page({ title: 'Veterinarias por barrio en CABA y GBA | VetBA', desc: 'Listado de veterinarias por barrio y localidad de CABA y GBA: ' + porBarrio.size + ' barrios con teléfono, dirección y horarios.', canonical: url, body, jsonld: [bc.ld] }));
}

/* ---------------- urgencias 24 h por zona ---------------- */
const zonas24 = {};
for (const r of data.filter(es24)) (zonas24[r.zona] = zonas24[r.zona] || []).push(r);
for (const [z, rs] of Object.entries(zonas24)) {
  const s = ZONA_SLUG(z), url = SITE + '/urgencias-24-horas/' + s;
  rs.sort((a, c) => score(c) - score(a));
  const title = 'Veterinarias 24 horas en ' + z + ' — urgencias | VetBA';
  checkTitle(title, url);
  const bc = breadcrumbs([['Inicio', SITE + '/'], ['Urgencias 24 horas', SITE + '/urgencias-24-horas'], [z, null]]);
  const barrios = [...new Set(rs.map(barrioDe).filter(Boolean))];
  const itemList = { '@context': 'https://schema.org', '@type': 'ItemList', name: 'Veterinarias 24 horas en ' + z, numberOfItems: rs.length, itemListElement: rs.map((r, i) => ({ '@type': 'ListItem', position: i + 1, url: fichaUrl(r), name: r.nombre })) };
  const otras = Object.keys(zonas24).filter((x) => x !== z);
  const body = cuerpo(bc.html + '<h1>Veterinarias 24 horas en ' + esc(z) + '</h1>' +
    '<p class="lead">' + plural(rs.length, 'veterinaria atiende', 'veterinarias atienden') + ' las 24 horas en ' + esc(z) + ', según Google o su propia web' + (barrios.length ? ' (' + esc(barrios.join(', ')) + ')' : '') + '. <b>Llamá antes de ir para confirmar disponibilidad.</b></p>' +
    '<p><a class="b urg big" href="/?urgencia=1">Ordenar por cercanía a mi ubicación</a></p>',
    '<div class="cards">' + rs.map((r) => card(r, 'urgencias')).join('') + '</div>' +
    (otras.length ? '<h2>Urgencias 24 horas en otras zonas</h2><div class="links">' + otras.map((x) => '<a href="/urgencias-24-horas/' + ZONA_SLUG(x) + '">' + esc(x) + '<small>' + zonas24[x].length + '</small></a>').join('') + '</div>' : '') +
    '<h2>Veterinarias por barrio</h2><div class="links">' + barrios.map((b) => '<a href="/veterinarias/' + slugify(b) + '">' + esc(b) + '</a>').join('') + '</div>', 'urgencia');
  write('urgencias-24-horas/' + s + '/index.html', page({ title, desc: plural(rs.length, 'veterinaria 24 horas', 'veterinarias 24 horas') + ' en ' + z + ' para urgencias: teléfono, dirección y cómo llegar. Llamá antes de ir.', canonical: url, body, jsonld: [bc.ld, itemList] }));
  urls.push({ loc: url, pr: '0.9' });
}
{
  const url = SITE + '/urgencias-24-horas';
  const bc = breadcrumbs([['Inicio', SITE + '/'], ['Urgencias 24 horas', null]]);
  const total = data.filter(es24).length;
  const body = cuerpo(bc.html + '<h1>Veterinarias 24 horas para urgencias en CABA y GBA</h1><p class="lead">' + plural(total, 'veterinaria figura', 'veterinarias figuran') + ' como 24 horas en Google o en su propia web. Llamá antes de salir. Elegí tu zona o usá el modo urgencia para ordenarlas por distancia.</p>' +
    '<p><a class="b urg big" href="/?urgencia=1">Ordenar por cercanía a mi ubicación</a></p>', '<h2>Elegí tu zona</h2><div class="links">' +
    Object.entries(zonas24).map(([z, rs]) => '<a href="/urgencias-24-horas/' + ZONA_SLUG(z) + '">' + esc(z) + '<small>' + rs.length + '</small></a>').join('') + '</div>', 'urgencia');
  write('urgencias-24-horas/index.html', page({ title: 'Veterinarias 24 horas en CABA y GBA — urgencias | VetBA', desc: total + ' veterinarias de urgencia 24 horas en CABA y GBA con teléfono y cómo llegar.', canonical: url, body, jsonld: [bc.ld] }));
}

/* ---------------- fichas ---------------- */
const PREC = { consulta: 'Consulta', antirrabica: 'Vacuna antirrábica', castracion_gato: 'Castración gato', castracion_perro: 'Castración perro' };
for (const r of data) {
  const b = claveBarrio(r), url = fichaUrl(r);
  const lugar = b || r.zona;
  let title = r.nombre + ' — ' + (TIPO[r.tipo] || r.tipo) + ' en ' + lugar + ' | VetBA';
  if (titulos.has(title)) title = r.nombre + ' (' + r.direccion + ') — ' + (TIPO[r.tipo] || r.tipo) + ' en ' + lugar + ' | VetBA';
  checkTitle(title, url);
  const desc = r.nombre + ': ' + (TIPO[r.tipo] || r.tipo).toLowerCase() + ' en ' + r.direccion + ', ' + lugar + '.' + (es24(r) ? ' Figura como 24 horas.' : '') + (r.telefono ? ' Teléfono ' + r.telefono + ',' : '') + ' horario y cómo llegar.' + (+r.rating > 0 ? ' ' + nf1.format(r.rating) + ' ★ en Google.' : '');
  const bc = breadcrumbs(b ? [['Inicio', SITE + '/'], ['Veterinarias en ' + b, barrioUrl(b)], [r.nombre, null]] : [['Inicio', SITE + '/'], ['Veterinarias', SITE + '/veterinarias'], [r.nombre, null]]);
  const p = r.precios && typeof r.precios === 'object' ? r.precios : null;
  const f = p && /^(\d{4})-(\d{2})-(\d{2})$/.exec(p.fecha_actualizacion || '');
  const filasPrecio = p ? Object.keys(PREC).filter((k) => typeof p[k] === 'number').map((k) => '<tr><td>' + PREC[k] + '</td><td>$' + nf0.format(p[k]) + '</td></tr>').join('') : '';
  const cerca = (b ? porBarrio.get(b) : data.filter((x) => x.zona === r.zona)).filter((x) => x.id !== r.id).map((x) => [x, km(r, x)]).sort((a, c) => a[1] - c[1]).slice(0, 4).map(([x]) => x);
  const chips = (arr, fn) => arr.map((x) => '<span class="tag">' + esc(fn(x)) + '</span>').join('');
  const lab = (s) => s.charAt(0).toUpperCase() + s.slice(1).replace(/_/g, ' ');
  const osm = typeof r.lat === 'number' ? 'https://www.openstreetmap.org/export/embed.html?bbox=' + (r.lng - 0.006) + '%2C' + (r.lat - 0.004) + '%2C' + (r.lng + 0.006) + '%2C' + (r.lat + 0.004) + '&layer=mapnik&marker=' + r.lat + '%2C' + r.lng : '';
  const claim = 'Hola VetBA, soy el dueño/encargado de "' + r.nombre + '" (ficha #' + r.id + ', ' + r.slug + ') y quiero reclamar la ficha.';
  const cab = bc.html +
    h1(r.nombre) +
    '<div class="tags">' + estadoHTML(r) + '<span class="tag t-' + r.tipo + '">' + esc(TIPO[r.tipo] || r.tipo) + '</span>' + (esPago(r) ? '<span class="tag ver">Verificado</span>' : '') + (r.a_domicilio === true ? '<span class="tag">Va a tu casa</span>' : '') + '</div>' +
    '<p class="lead" style="margin:16px 0 0">' + esc(TIPO[r.tipo] || r.tipo) + (r.direccion ? ' en <b>' + esc(r.direccion) + '</b>' : '') + (b ? ', ' + esc(b) : '') + ' (' + esc(r.zona) + ').' +
      (telDe(r) ? ' Teléfono: <a href="tel:' + telDe(r) + '" data-track="Llamar" data-id="' + r.id + '" data-slug="' + esc(r.slug) + '" data-origen="ficha-seo">' + esc(r.telefono) + '</a>.' : '') + '</p>' +
    (+r.rating > 0 ? '<p class="rating" style="margin-top:10px">' + nf1.format(r.rating) + ' ★ <small>' + nf0.format(r['reseñas'] || 0) + ' reseñas en Google</small></p>' : '') +
    actions(r, 'ficha-seo');
  const galeria = esPago(r) && ARR(r.galeria).length ? '<h2>Fotos</h2><div class="gal">' + r.galeria.slice(0, 9).map((u) => '<img loading="lazy" src="' + esc(u) + '" alt="Foto de ' + esc(r.nombre) + '">').join('') + '</div>' : '';
  const resto =
    '<div class="duo"><section class="box"><h2>Horario</h2>' + semanaTabla(r) +
      (!r.horarios && r.horario && !/horario comercial|24\s*horas/i.test(r.horario) ? '<p class="note">Referencia sin confirmar: ' + esc(r.horario) + '.</p>' : '') + '</section>' +
    (osm ? '<iframe class="map" loading="lazy" title="Mapa de ' + esc(r.nombre) + '" src="' + osm + '"></iframe>' : '') + '</div>' +
    galeria +
    (serviciosDe(r).length ? '<h2>Servicios</h2><div class="tags">' + chips(serviciosDe(r), servLabel) + '</div>' : '') +
    (ARR(r.especialidades).length ? '<h2>Especialidades</h2><div class="tags">' + chips(ARR(r.especialidades), lab) + '</div>' : '') +
    (r.exoticos === true ? '<div class="tags" style="margin-top:10px"><span class="tag">Animales exóticos</span></div>' : '') +
    (ARR(r.medios_pago).length ? '<h2>Medios de pago</h2><div class="tags">' + chips(ARR(r.medios_pago), lab) + '</div>' : '') +
    (filasPrecio && f ? '<h2>Precios de referencia</h2><table class="prices">' + filasPrecio + '</table><p class="note">Precio informado por el establecimiento el ' + f[3] + '/' + f[2] + '/' + f[1] + '. Consultá antes de ir.</p>' : '') +
    (cerca.length ? '<h2>' + (b ? 'Otros lugares en ' + esc(b) : 'Otros lugares cerca') + '</h2><div class="cards">' + cerca.map((x) => card(x, 'ficha-relacionada')).join('') + '</div>' : '') +
    '<div class="box"><h3>¿Es tu negocio?</h3><p style="margin:6px 0 14px">Reclamá la ficha gratis para corregir datos y sumar tu WhatsApp y tus horarios.</p><div><a class="b" href="' + esc(waLink(WHATSAPP_CONTACTO, claim)) + '" target="_blank" rel="noopener" data-track="Reclamar ficha" data-id="' + r.id + '" data-slug="' + esc(r.slug) + '" data-origen="ficha-seo">Reclamá esta ficha</a></div></div>' +
    (b ? '<p><a href="/veterinarias/' + slugify(b) + '">Ver todas las veterinarias en ' + esc(b) + '</a></p>' : '');
  const body = cuerpo(cab, resto, typeof r.lat === 'number' ? ciudadDe(r.lat, r.lng, 5, r) : ciudadDe(-34.6, -58.46, 26));
  write('ficha/' + r.slug + '/index.html', page({ title, desc, canonical: url, body, jsonld: [bc.ld, businessLD(r)] }));
  urls.push({ loc: url, pr: '0.6' });
}

/* ---------------- luces de las cabeceras: [lng, lat, horarios] de cada veterinaria ---------------- */
writeFileSync(path.join(ROOT, 'assets/puntos.json'), JSON.stringify(data.filter((r) => r.tipo === 'veterinaria' && typeof r.lat === 'number').map((r) => [+r.lng.toFixed(5), +r.lat.toFixed(5)].concat(r.horarios ? [r.horarios] : []))));

/* ---------------- sitemap y robots ---------------- */
writeFileSync(path.join(ROOT, 'sitemap.xml'), '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
  urls.map((u) => '<url><loc>' + u.loc + '</loc><lastmod>' + HOY + '</lastmod><priority>' + u.pr + '</priority></url>').join('\n') + '\n</urlset>\n');
writeFileSync(path.join(ROOT, 'robots.txt'), 'User-agent: *\nAllow: /\nDisallow: /scripts/\n\nSitemap: ' + SITE + '/sitemap.xml\n');

const nB = porBarrio.size, nZ = Object.keys(zonas24).length, nF = data.length, nP = porPartido.size;
console.log(`Páginas generadas: ${nB} barrios + ${nP} partidos + ${nZ} zonas de urgencia + ${nF} fichas + 2 índices = ${nB + nP + nZ + nF + 2}`);
console.log(`sitemap.xml: ${urls.length} URLs`);
const sinBarrio = data.filter((r) => !barrioDe(r)).length;
if (sinBarrio) console.log(`Aviso: ${sinBarrio} registros sin barrio (tienen ficha, pero no aparecen en páginas de barrio). Ver: node scripts/normalizar-data.mjs --check`);
