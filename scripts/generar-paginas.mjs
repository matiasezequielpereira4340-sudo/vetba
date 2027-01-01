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
/* ---------------- guardias de 24 horas ----------------
   La revisión una por una está en sources/guardias-24h.json (scripts/revisar-24h.mjs). */
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const fecha = (iso) => { const [a, m, d] = iso.split('-').map(Number); return d + ' de ' + MESES[m - 1] + ' de ' + a; };
const loDiceElla = (r) => r.h24_fuente === 'web' || r.h24_fuente === 'instagram';
const fuente24 = (r) => (r.h24_fuente === 'web' ? 'Su propia web dice que atiende las 24 horas.' : r.h24_fuente === 'instagram' ? 'Su Instagram dice que atiende las 24 horas.' : 'Figura 24 horas en Google. No encontramos que lo diga en una web propia.');
const GUARDIAS = data.filter(es24);
const REVISADO = GUARDIAS.map((r) => r.h24_visto || '').sort().pop();
const kmTxt = (d) => (d < 1 ? 'a menos de 1 km' : 'a unos ' + Math.round(d) + ' km');
// Las más cercanas a un punto, en línea recta. La que atiende a domicilio no es un lugar al que ir.
const cercanas = (p, rs, n) => rs.filter((r) => typeof r.lat === 'number' && r.a_domicilio !== true).map((r) => [r, km(p, r)]).sort((a, b) => a[1] - b[1]).slice(0, n);
const lugarDe = (r) => { const b = barrioDe(r); return b || r.partido || r.zona; };

/* ---------------- horario en palabras: "lun a vie 9 a 20 · sáb 9 a 13 · dom cerrado" ---------------- */
const DIA3 = { lun: 'lun', mar: 'mar', mie: 'mié', jue: 'jue', vie: 'vie', sab: 'sáb', dom: 'dom' };
const hora = (t) => { const [h, m] = t.split(':'); return +h + (m === '00' ? '' : ':' + m); };
const franjaTxt = (f) => (f === '00:00-24:00' ? '24 h' : f.split('-').map(hora).join(' a '));
function horarioCorto(h) {
  if (!h || h['24h']) return '';
  const g = [];
  for (const d of DIAS) {
    const t = Array.isArray(h[d]) ? (h[d].length ? h[d].map(franjaTxt).join(' y ') : 'cerrado') : 'sin dato';
    const u = g[g.length - 1];
    if (u && u.t === t) u.b = d; else g.push({ a: d, b: d, t });
  }
  return g.map((x) => DIA3[x.a] + (x.a === x.b ? '' : (DIAS.indexOf(x.b) - DIAS.indexOf(x.a) === 1 ? ' y ' : ' a ') + DIA3[x.b]) + ' ' + x.t).join(' · ');
}
const minutos = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
const cierre = (fs) => Math.max(...fs.map((f) => { const [a, b] = f.split('-').map(minutos); return b <= a ? b + 1440 : b; }));
const lista = (a) => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' y ' + a[a.length - 1]);

const serviciosDe = (r) => ARR(r.servicios).filter((x) => x !== '24hs' || es24(r));
function estadoHTML(r) {
  const h = r.horarios;
  if (h && h['24h']) return '<span class="st h24">' + (es24(r) && !loDiceElla(r) ? '24 h según Google' : 'Abierto 24 h') + '</span>';
  if (h) return '<span class="st" data-h="' + esc(JSON.stringify(h)) + '">Ver horario</span>';
  return '<span class="st desconocido">Horario sin confirmar</span>';
}
// Sin JS se ve la tabla; con JS se reemplaza por las barras de la semana.
function semanaTabla(r) {
  const h = r.horarios;
  if (!h) return '<p>No tenemos el horario confirmado. Llamá antes de ir.</p>';
  const filas = h['24h'] ? '<tr><td>Todos los días</td><td>24 horas</td></tr>' : DIAS.filter((d) => Array.isArray(h[d])).map((d) => '<tr><td>' + DIAS_TXT[d] + '</td><td>' + (h[d].length ? esc(h[d].join(' y ').replace(/-/g, ' a ')) : 'Cerrado') + '</td></tr>').join('');
  const fuente = es24(r) ? fuente24(r) + (r.h24_visto ? ' Lo vimos el ' + fecha(r.h24_visto) + '.' : '') + ' Llamá antes de salir.' + (r.nota_urgencia ? ' ' + esc(r.nota_urgencia) : '') : r.horarios_visto ? 'Horario que muestra Google, visto el ' + fecha(r.horarios_visto) + '. En feriados puede cambiar.' : 'Horario tomado de Google u OpenStreetMap en noviembre de 2026. En feriados puede cambiar.';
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

function page({ title, desc, canonical, body, jsonld = [], noindex = false, fab = ['/?urgencia=1', 'Tengo una urgencia'] }) {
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
<header class="top"><div class="wrap"><a class="logo" href="/" aria-label="VetBA, inicio">${LOGO}VetBA</a><nav class="nav" aria-label="Principal"><a href="/#directorio">Buscar</a><a href="/veterinarias">Barrios</a><a href="/urgencias-24-horas">Guardias 24 h</a><a href="/recordatorios">Vacunas</a><a href="/#profesionales">Sumá tu veterinaria</a><a class="b urg" href="/?urgencia=1">Tengo una urgencia</a></nav><a class="b so-movil" href="/#directorio" style="margin-left:auto">Buscar</a></div></header>
<main>
${body}
</main>
${fab ? '<a class="b urg urg-fab" href="' + fab[0] + '">' + fab[1] + '</a>\n' : ''}<footer><div class="wrap">
<p><a href="/">VetBA</a> · <a href="/veterinarias">Veterinarias por barrio</a> · <a href="/urgencias-24-horas">Urgencias 24 horas</a> · <a href="/recordatorios">Recordatorio de vacunas</a> · <a href="/terminos">Términos</a> · <a href="/privacidad">Privacidad</a></p>
<div class="f-bottom"><p>Calificaciones y reseñas: Google. Los datos pueden cambiar, llamá antes de ir.${USA_OSM ? ' Parte de los datos de establecimientos: © <a href="https://www.openstreetmap.org/copyright">colaboradores de OpenStreetMap</a> (licencia ODbL).' : ''}</p><p>Las fotos son ilustrativas y no muestran los locales. <a href="/#creditos">Créditos</a></p></div>
</div></footer>
<script src="/assets/horario.js"></script>
${body.includes("ciudad-fondo") ? '<script defer src="/assets/ciudad.js"></script>\n<script defer src="/assets/fondo.js"></script>\n' : ''}${/id="mapa(Ficha|Guardias)"/.test(body) ? '<script defer src="/assets/mapa.js"></script>\n' : ''}${/id="(cerca|filtros|guardia)"/.test(body) ? '<script defer src="/assets/listas.js"></script>\n' : ''}<script defer src="/assets/contador.js"></script>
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
// o.horario: suma el horario en palabras. o.km: distancia al barrio de la página.
function card(r, origen, o = {}) {
  const b = barrioDe(r), h = o.horario ? horarioCorto(r.horarios) : '', dom = r.horarios && (r.horarios['24h'] || ARR(r.horarios.dom).length);
  return '<article class="card' + (esPago(r) ? ' pro' : '') + '"' + (dom && o.horario ? ' data-dom' : '') + '><div class="tags">' + estadoHTML(r) + '<span class="tag t-' + r.tipo + '">' + esc(TIPO[r.tipo] || r.tipo) + '</span>' + (r.a_domicilio === true ? '<span class="tag">Va a tu casa</span>' : '') + (esPago(r) ? '<span class="tag ver">Verificado</span>' : '') + '</div>' +
    '<h3><a href="/ficha/' + esc(r.slug) + '">' + esc(r.nombre) + '</a></h3>' +
    '<div class="meta">' + esc([r.direccion, b].filter(Boolean).join(', ')) + (o.km != null ? ', ' + kmTxt(o.km) : '') + '</div>' +
    (h ? '<div class="hor">' + esc(h.charAt(0).toUpperCase() + h.slice(1)) + '</div>' : '') +
    (+r.rating > 0 ? '<div class="rating">' + nf1.format(r.rating) + ' ★ <small>' + plural(r['reseñas'] || 0, 'reseña', 'reseñas') + ' en Google</small></div>' : '') +
    actions(r, origen) + '</article>';
}
const telHref = (t) => { const d = e164(t); return d.length === 13 || d.length === 14 ? d : ''; };
const telCorto = (t) => String(t).replace(/^\+54 11 (\d{4})[ -](\d{4})$/, '011 $1-$2');
// Tarjeta de guardia: el teléfono a la vista, de dónde sale el dato y cómo llegar.
function guardia(r) {
  const b = barrioDe(r), casa = r.a_domicilio === true, da = ' data-track="Llamar" data-id="' + r.id + '" data-slug="' + esc(r.slug) + '" data-origen="urgencias"';
  const otros = ARR(r.telefonos_alternativos).filter(telHref);
  return '<article class="card guardia"' + (casa ? ' data-casa' : ' data-lat="' + r.lat + '" data-lng="' + r.lng + '"') + '><div class="tags">' + estadoHTML(r) + (casa ? '<span class="tag">Va a tu casa</span>' : '') + (esPago(r) ? '<span class="tag ver">Verificado</span>' : '') + '<span class="dist" hidden></span></div>' +
    '<h3><a href="/ficha/' + esc(r.slug) + '">' + esc(r.nombre) + '</a></h3>' +
    '<div class="meta">' + (casa ? 'Atiende a domicilio. Zona base: ' + esc(b) : esc([r.direccion, b, r.partido && r.partido !== b ? r.partido : ''].filter(Boolean).join(', '))) + '</div>' +
    '<div class="note">' + fuente24(r) + (r.nota_urgencia ? ' ' + esc(r.nota_urgencia) : '') + '</div>' +
    '<div class="acts">' + (telDe(r) ? '<a class="b call" href="tel:' + telDe(r) + '"' + da + '>Llamar al ' + esc(telCorto(r.telefono)) + '</a>' : '') +
    (casa ? '' : '<a class="b" href="' + esc(mapsHref(r)) + '" target="_blank" rel="noopener" data-track="Como llegar" data-id="' + r.id + '" data-slug="' + esc(r.slug) + '" data-origen="urgencias">Cómo llegar</a>') + '</div>' +
    (otros.length ? '<div class="otro">Otro teléfono: ' + otros.map((t) => '<a href="tel:' + telHref(t) + '"' + da + '>' + esc(telCorto(t)) + '</a>').join(', ') + '</div>' : '') + '</article>';
}
const puntosMapa = (rs) => esc(JSON.stringify(rs.filter((r) => r.a_domicilio !== true).map((r) => [r.lat, r.lng, r.nombre, lugarDe(r), r.slug])));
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

/* ---------------- piezas de las páginas de barrio ---------------- */
const VETS = data.filter((r) => r.tipo === 'veterinaria');
const ZONA = { CABA: 'CABA', 'GBA Norte': 'Zona Norte', 'GBA Sur': 'Zona Sur', 'GBA Oeste': 'Zona Oeste' };
const ficha = (r) => '<a href="/ficha/' + esc(r.slug) + '">' + esc(r.nombre) + '</a>';
const corta = (t, resto) => { const c = t + resto + ' | VetBA'; return c.length <= 68 ? c : (t + resto).length <= 68 ? t + resto : t + ' | VetBA'; };
// Fila de guardia: distancia, quién es y los dos botones.
function filaGuardia(r, d, origen) {
  return '<div class="fg"><div class="fg-d">' + (d == null ? 'En el barrio' : 'A ' + kmTxt(d).replace(/^a /, '')) + '</div><div class="fg-q"><h3>' + ficha(r) + '</h3><div class="meta">' + esc([r.direccion, lugarDe(r)].filter(Boolean).join(', ')) + '</div><div class="note">' + fuente24(r) + (r.nota_urgencia ? ' ' + esc(r.nota_urgencia) : '') + '</div></div>' + actions(r, origen).replace('>Llamar<', '>Llamar al ' + esc(telCorto(r.telefono)) + '<') + '</div>';
}
// Responde "veterinaria 24 horas en <barrio>": las del barrio y, si faltan, las más cercanas.
function bloqueGuardia(lugar, rs, c, origen) {
  const g = rs.filter((r) => es24(r) && r.a_domicilio !== true).sort((a, b) => loDiceElla(b) - loDiceElla(a) || score(b) - score(a));
  const casa = rs.filter((r) => es24(r) && r.a_domicilio === true);
  const filas = [...g.map((r) => [r, null]), ...(g.length < 2 ? cercanas(c, GUARDIAS.filter((r) => !g.includes(r)), 2 - g.length) : [])];
  const z = rs[0].zona, nz = GUARDIAS.filter((r) => r.zona === z).length;
  return '<section class="g24" id="guardia"><h2>' + (g.length ? 'Veterinaria 24 horas en ' + esc(lugar) : '¿Hay veterinaria 24 horas en ' + esc(lugar) + '?') + '</h2><p class="lead">' +
    (g.length === 1 ? 'Hay una guardia en ' + esc(lugar) + '. Debajo está la segunda más cercana.' : g.length ? 'Hay ' + g.length + ' guardias en ' + esc(lugar) + '.' : 'No encontramos ninguna guardia de 24 horas en ' + esc(lugar) + '. Estas son las más cercanas, en línea recta.') +
    (casa.length ? ' ' + casa.map(ficha).join(', ') + ' figura 24 horas y va a tu casa.' : '') + ' <b>Llamá antes de salir.</b></p>' +
    filas.map(([r, d]) => filaGuardia(r, d, origen)).join('') +
    '<p><a href="/urgencias-24-horas/' + ZONA_SLUG(z) + '">Ver las ' + nz + ' guardias de ' + esc(ZONA[z] || z) + '</a></p></section>';
}
// Lo que se puede decir del barrio con los datos cargados. Si no hay dato, no hay renglón.
function datosBarrio(b, vets) {
  const out = [], normal = vets.filter((r) => !es24(r)), con = normal.filter((r) => r.horarios), nh = con.length + (vets.length - normal.length), c = centro.get(b);
  out.push(['Horario publicado', nh === vets.length ? (vets.length === 1 ? 'Sí, lo publica.' : 'Lo publican las ' + nh + '.') : nh ? 'Lo publica' + (nh === 1 ? ' una' : 'n ' + nh) + ' de las ' + vets.length + '. A las demás conviene llamarlas antes de ir.' : vets.length === 1 ? 'No lo encontramos. Llamá antes de ir.' : 'No encontramos el de ninguna. Llamá antes de ir.']);
  const abreDom = (r) => r.horarios && ARR(r.horarios.dom).length, hs = (r, d) => r.horarios[d].map(franjaTxt).join(' y ');
  const dom = con.filter(abreDom);
  if (dom.length) out.push(['Abren los domingos', lista(dom.map((r) => ficha(r) + ' (' + hs(r, 'dom') + ')')) + '.']);
  else {
    const x = cercanas(c, VETS.filter((r) => !es24(r) && abreDom(r)), 1)[0];
    if (x && x[1] <= 12) out.push(['Domingos', (con.length ? 'Ninguna de las que publican horario abre. ' : 'No encontramos ninguna que abra. ') + 'Sin contar las guardias, la más cercana que abre es ' + ficha(x[0]) + ', en ' + esc(lugarDe(x[0])) + ', ' + kmTxt(x[1]) + ' (' + hs(x[0], 'dom') + ').']);
  }
  const sab = con.filter((r) => ARR(r.horarios.sab).length && cierre(r.horarios.sab) > 900).sort((a, d) => cierre(d.horarios.sab) - cierre(a.horarios.sab));
  const hasta = (m) => { const h = Math.floor(m / 60) % 24, x = m % 60; return (h === 1 ? 'la ' : 'las ') + h + (x ? ':' + String(x).padStart(2, '0') : ''); };
  if (sab.length) out.push(['Sábados a la tarde', lista(sab.slice(0, 4).map((r) => ficha(r) + ' (hasta ' + hasta(cierre(r.horarios.sab)) + ')')) + (sab.length > 4 ? '. También otras ' + (sab.length - 4) : '') + '.']);
  const sem = con.map((r) => { const fs = DIAS.slice(0, 5).map((d) => r.horarios[d]); return fs.every((f) => ARR(f).length) ? [r, Math.min(...fs.map(cierre)), Math.max(...fs.map(cierre))] : null; }).filter((x) => x && x[1] === x[2]).sort((a, d) => d[1] - a[1]);
  if (sem.length > 1 && sem[0][1] >= 1170 && sem[0][1] > sem[1][1]) out.push(['La que cierra más tarde', ficha(sem[0][0]) + ', a ' + hasta(sem[0][1]) + ' de lunes a viernes.']);
  const cal = vets.filter((r) => +r.rating > 0 && +r['reseñas'] >= 30), mejor = cal.slice().sort((a, d) => d.rating - a.rating || d['reseñas'] - a['reseñas'])[0], mas = cal.slice().sort((a, d) => d['reseñas'] - a['reseñas'])[0];
  const nota = (r) => nf1.format(r.rating) + ' ★ con ' + nf0.format(r['reseñas']) + ' reseñas';
  if (cal.length > 1) out.push(['Mejor calificada en Google', ficha(mejor) + ', ' + nota(mejor) + ', entre las que tienen 30 reseñas o más.']);
  if (cal.length > 1 && mas !== mejor) out.push(['La que más reseñas tiene', ficha(mas) + ', ' + nota(mas) + '.']);
  return '<dl class="datos">' + out.map(([t, d]) => '<div><dt>' + t + '</dt><dd>' + d + '</dd></div>').join('') + '</dl>';
}

/* ---------------- páginas de barrio ---------------- */
for (const [b, rs] of porBarrio) {
  const s = slugify(b), url = barrioUrl(b), c = centro.get(b);
  const vets = rs.filter((r) => r.tipo === 'veterinaria').sort(orden);
  const otros = rs.filter((r) => r.tipo !== 'veterinaria').sort(orden);
  const n = vets.length, n24 = rs.filter(es24).length, nh = vets.filter((r) => r.horarios).length, nt = vets.filter(telDe).length;
  const zona = zonaDeBarrio(b);
  const cuenta = (l) => lista(Object.entries(l.reduce((m, r) => (m[r.tipo] = (m[r.tipo] || 0) + 1, m), {})).sort((a, d) => d[1] - a[1]).map(([t, k]) => k + ' ' + (k === 1 ? (TIPO[t] || t).toLowerCase() : TIPO_PL[t])));

  const tit = n ? 'Veterinarias en ' + b : 'Servicios para mascotas en ' + b;
  const title = n > 1 ? corta('Veterinarias en ' + b, ': ' + n + ' opciones, ' + (n24 ? 'guardia 24 h' : nh ? 'horarios' : 'direcciones') + (nt ? ' y teléfonos' : ''))
    : n ? corta('Veterinarias en ' + b, ': ' + lista([nt ? 'teléfono' : '', nh ? 'horario' : '', 'guardia 24 h' + (n24 ? '' : ' cercana')].filter(Boolean)))
    : 'Peluquerías y pet shops en ' + b + ' | VetBA';
  const g1 = n24 ? null : cercanas(c, GUARDIAS, 1)[0];
  const desc = (n ? plural(n, 'veterinaria', 'veterinarias') + ' en ' + b : 'Servicios para mascotas en ' + b) + ' (' + ZONA[zona] + ')' + (nh ? ', con dirección, teléfono y horario' : ', con dirección y teléfono') + '. ' +
    (n24 ? plural(n24, 'atiende', 'atienden').replace(/^1 atiende/, 'Una atiende') + ' las 24 horas.' : 'Guardia 24 horas más cercana: ' + g1[0].nombre + ', en ' + lugarDe(g1[0]) + ', ' + kmTxt(g1[1]) + '.');
  checkTitle(title, url);
  const partidoB = rs[0].partido && rs.every((r) => r.partido === rs[0].partido) ? rs[0].partido : null;
  const bc = breadcrumbs(partidoB ? [['Inicio', SITE + '/'], ['Veterinarias', SITE + '/veterinarias'], [partidoB, partidoUrl(partidoB)], [b, null]] : [['Inicio', SITE + '/'], ['Veterinarias', SITE + '/veterinarias'], [b, null]]);
  const itemList = { '@context': 'https://schema.org', '@type': 'ItemList', name: tit, numberOfItems: rs.length, itemListElement: [...vets, ...otros].map((r, i) => ({ '@type': 'ListItem', position: i + 1, url: fichaUrl(r), name: r.nombre })) };
  const otras = n < 5 ? cercanas(c, VETS.filter((r) => !vets.includes(r) && !es24(r)), n ? 4 : 6) : [];
  const cards = (l) => '<div class="cards">' + l.map((r) => card(r, 'barrio', { horario: true })).join('') + '</div>';
  const verGuardia = n24 ? 'Ver guardia 24 h' : 'Guardia 24 h más cercana';
  const body = cuerpo(bc.html +
    h1(tit) +
    '<p class="lead">' + (n ? cuenta(rs).replace(/^./, (x) => x.toUpperCase()) + ' en ' + esc(b) + ' (' + esc(partidoB && partidoB !== b ? partidoB + ', ' + ZONA[zona] : ZONA[zona]) + ').' : 'No tenemos veterinarias cargadas en ' + esc(b) + ' (' + esc(ZONA[zona]) + '): hay ' + cuenta(otros) + '. Más abajo están las veterinarias más cercanas.') +
      (nh && nh < n ? ' ' + (nh === 1 ? 'Una publica' : nh + ' publican') + ' su horario.' : '') + ' Llamá antes de ir.</p>' +
    '<p class="bts"><a class="b urg big" href="#guardia">' + verGuardia + '</a>' + (n ? '<a class="b big" href="#veterinarias">' + (n === 1 ? 'Ver la veterinaria' : 'Ver las ' + n + ' veterinarias') + '</a>' : '') + '</p>',
    bloqueGuardia(b, rs, c, 'barrio') +
    (n ? '<h2 id="veterinarias">' + (n === 1 ? 'La veterinaria de ' : 'Las ' + n + ' veterinarias de ') + esc(b) + '</h2>' + (n > 4 && nh > 1 ? '<div class="filtros" id="filtros" hidden></div>' : '') + cards(vets) +
      '<h2>Para elegir en ' + esc(b) + '</h2>' + datosBarrio(b, vets) : '') +
    (otras.length ? '<h2>' + (n ? 'Otras veterinarias cerca de ' : 'Veterinarias cerca de ') + esc(b) + '</h2><div class="cards">' + otras.map(([r, d]) => card(r, 'barrio', { horario: true, km: d })).join('') + '</div>' : '') +
    (otros.length ? '<h2>' + (n ? 'Peluquerías, pet shops y laboratorios en ' : 'Peluquerías y pet shops en ') + esc(b) + '</h2>' + cards(otros) : '') +
    '<h2>Barrios cercanos</h2><div class="links">' + vecinos(b).map((x) => { const k = porBarrio.get(x).filter((r) => r.tipo === 'veterinaria').length; return '<a href="/veterinarias/' + slugify(x) + '">Veterinarias en ' + esc(x) + (k ? '<small>' + k + '</small>' : '') + '</a>'; }).join('') + '</div>' +
    '<div class="box"><b>¿Tenés una veterinaria en ' + esc(b) + '?</b> <a href="' + esc(waLink(WHATSAPP_CONTACTO, 'Hola VetBA, tengo un negocio en ' + b + ' y quiero sumarlo o reclamar mi ficha.')) + '" target="_blank" rel="noopener">Sumala o reclamá tu ficha gratis</a>.</div>', medio(rs));
  write('veterinarias/' + s + '/index.html', page({ fab: ['#guardia', verGuardia], title, desc, canonical: url, body, jsonld: [bc.ld, itemList] }));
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
    '<p class="lead">En VetBA hay ' + plural(rs.length, 'lugar', 'lugares') + ' para mascotas en ' + esc(p) + ': ' + plural(vets.length, 'veterinaria', 'veterinarias') + (otros.length ? ' y ' + plural(otros.length, 'peluquería o pet shop', 'peluquerías y pet shops') : '') + '.' + ' Llamá antes de ir para confirmar horario.</p>',
    bloqueGuardia(rs.length && porBarrio.has(p) ? 'el partido de ' + p : p, rs, medio(rs), 'partido') +
    (Object.keys(locs).length ? '<h2>Por localidad</h2><div class="links">' + Object.keys(locs).sort((a, c) => a.localeCompare(c, 'es')).map((l) => '<a href="/veterinarias/' + slugify(l) + '">' + esc(l) + '<small>' + locs[l] + '</small></a>').join('') + '</div>' : '') +
    (vets.length ? '<h2>Veterinarias</h2><div class="cards">' + vets.map((r) => card(r, 'partido', { horario: true })).join('') + '</div>' : '') +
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

/* ---------------- urgencias 24 h: índice y zonas ---------------- */
const ordenG = (a, c) => (a.a_domicilio === true) - (c.a_domicilio === true) || loDiceElla(c) - loDiceElla(a) || score(c) - score(a);
const zonas24 = {};
for (const z of ['CABA', 'GBA Norte', 'GBA Oeste', 'GBA Sur']) { const l = GUARDIAS.filter((r) => r.zona === z).sort(ordenG); if (l.length) zonas24[z] = l; }
if (Object.values(zonas24).flat().length !== GUARDIAS.length) throw new Error('Hay guardias en una zona que no tiene página');
const nDicen = (l) => l.filter(loDiceElla).length;
// Elegir barrio o usar la ubicación: ordena las guardias en la misma página (assets/listas.js). Sin JS no aparece.
const barriosOpc = [...centro].sort((a, c) => a[0].localeCompare(c[0], 'es')).map(([b, c]) => '<option value="' + c.lat.toFixed(4) + ',' + c.lng.toFixed(4) + '">' + esc(b) + '</option>').join('');
const buscador = '<div class="cerca" id="cerca" hidden><label for="desde">¿Dónde estás?</label><div class="cerca-c"><select id="desde"><option value="">Elegí tu barrio</option>' + barriosOpc + '</select><button class="b pri" type="button" id="ubicar">Usar mi ubicación</button></div><p class="note" id="cercaMsg" aria-live="polite">Las ordenamos de la más cercana a la más lejana.</p></div><div id="orden" hidden></div>';
const mapaG = (rs) => '<div class="map mapa-g" id="mapaGuardias" role="region" aria-label="Mapa de las guardias de 24 horas" data-puntos="' + puntosMapa(rs) + '"></div>';
// Atienden de noche algunos días: sirven, pero no son guardia permanente.
const parciales = (rs) => {
  const l = rs.filter((r) => r.guardia_parcial); if (!l.length) return '';
  return '<h2>De noche, pero no todos los días</h2><p class="lead">' + (l.length === 1 ? 'Figuraba' : 'Figuraban') + ' como 24 horas, pero el ' + fecha(l[0].horarios_visto) + ' Google mostraba este horario. Fijate el día y llamá antes de ir.</p><div class="cards">' + l.map((r) => card(r, 'urgencias', { horario: true })).join('') + '</div>';
};
const domingos = (rs) => {
  const l = rs.filter((r) => r.tipo === 'veterinaria' && !es24(r) && r.horarios && ARR(r.horarios.dom).length).sort((a, c) => cierre(c.horarios.dom) - cierre(a.horarios.dom)); if (!l.length) return '';
  return '<h2>Abiertas los domingos</h2><p class="lead">Si no es una emergencia, ' + (l.length === 1 ? 'esta veterinaria publica' : 'estas ' + l.length + ' veterinarias publican') + ' horario de domingo. En feriados puede cambiar.</p><ul class="filas">' +
    l.map((r) => '<li><span>' + ficha(r) + '<small>' + esc(lugarDe(r)) + '</small></span><b>' + esc(r.horarios.dom.map(franjaTxt).join(' y ')) + '</b>' + (telDe(r) ? '<a href="tel:' + telDe(r) + '" data-track="Llamar" data-id="' + r.id + '" data-slug="' + esc(r.slug) + '" data-origen="urgencias">' + esc(telCorto(r.telefono)) + '</a>' : '<i></i>') + '</li>').join('') + '</ul>';
};
const antesDeSalir = '<section class="box pasos"><h2>Antes de salir, llamá</h2><ol><li><b>Preguntá si pueden recibirte ahora.</b> Que figure 24 horas no asegura que haya un veterinario libre en ese momento.</li><li><b>Contá qué pasó.</b> Qué animal es, cuánto pesa, qué tiene y desde cuándo.</li><li><b>Si comió algo que no debía,</b> tené a mano el envase o una foto.</li><li><b>Preguntá cuánto sale la guardia</b> y cómo se paga.</li></ol><p class="note">Un accidente, una quemadura, un envenenamiento, una enfermedad repentina o un empeoramiento rápido son urgencias, según el <a href="https://www.msdvetmanual.com/es/temas-especiales-para-mascotas/urgencias/introducci%C3%B3n-a-las-urgencias" target="_blank" rel="noopener">Manual MSD de Veterinaria</a>. Esta página no reemplaza a un veterinario.</p></section>';
const comoArmamos = (rs) => { const d = nDicen(rs), g = rs.length - d; return '<h2>De dónde sale esta lista</h2><div class="texto"><p>El ' + fecha(REVISADO) + ' terminamos de revisar ' + (rs.length === 1 ? 'esta guardia' : 'las ' + rs.length + ' guardias, una por una') + '. ' +
  (d ? (d === 1 ? 'Una dice' : d + ' dicen') + ' en su propia web o en su Instagram que atiende' + (d === 1 ? '' : 'n') + ' las 24 horas. ' : '') + (g ? (d ? (g === 1 ? 'La otra figura' : 'Las otras ' + g + ' figuran') : (g === 1 ? 'Figura' : 'Figuran')) + ' así en Google, y lo aclaramos en cada una. ' : '') +
  'No las llamamos por teléfono, por eso te pedimos que llames antes de salir.</p><p><a href="' + esc(waLink(WHATSAPP_CONTACTO, 'Hola VetBA, quiero avisar un dato de la página de guardias 24 horas: ')) + '" target="_blank" rel="noopener">Avisanos si un dato está mal o si falta una guardia</a>.</p></div>'; };

for (const [z, rs] of Object.entries(zonas24)) {
  const s = ZONA_SLUG(z), url = SITE + '/urgencias-24-horas/' + s, nom = ZONA[z], k = rs.length;
  const title = corta('Veterinarias 24 horas en ' + nom, ': ' + k + ' guardias con teléfono');
  checkTitle(title, url);
  const bc = breadcrumbs([['Inicio', SITE + '/'], ['Guardias 24 horas', SITE + '/urgencias-24-horas'], [nom, null]]);
  const barrios = [...new Set(rs.map(barrioDe).filter(Boolean))];
  const itemList = { '@context': 'https://schema.org', '@type': 'ItemList', name: 'Veterinarias 24 horas en ' + nom, numberOfItems: k, itemListElement: rs.map((r, i) => ({ '@type': 'ListItem', position: i + 1, url: fichaUrl(r), name: r.nombre })) };
  const otras = Object.keys(zonas24).filter((x) => x !== z), deZona = data.filter((r) => r.zona === z);
  const desde = [...porBarrio.keys()].filter((b) => zonaDeBarrio(b) === z).sort((a, c) => a.localeCompare(c, 'es')).map((b) => { const [r, d] = cercanas(centro.get(b), GUARDIAS, 1)[0]; return '<li><a href="/veterinarias/' + slugify(b) + '">' + esc(b) + '</a><span>' + ficha(r) + ', ' + (barrioDe(r) === b ? 'en el barrio' : 'en ' + esc(lugarDe(r)) + ', ' + kmTxt(d)) + '</span></li>'; }).join('');
  const d = nDicen(rs);
  const body = cuerpo(bc.html + h1('Veterinarias 24 horas en ' + nom) +
    '<p class="lead">' + k + ' guardias en ' + esc(lista(barrios)) + ', con teléfono, dirección y cómo llegar. ' + (d === k ? 'Todas lo dicen en su propia web o su Instagram.' : d + ' lo ' + (d === 1 ? 'dice' : 'dicen') + ' en su propia web o su Instagram y ' + (k - d === 1 ? 'una figura' : k - d + ' figuran') + ' así solo en Google.') + ' <b>Llamá antes de salir.</b></p>',
    buscador + '<div id="zonas"><div class="cards">' + rs.map(guardia).join('') + '</div></div>' +
    antesDeSalir + '<h2>La guardia más cercana a cada barrio</h2><p class="lead">Distancias en línea recta desde el centro de los lugares que tenemos cargados en cada barrio.</p><ul class="desde">' + desde + '</ul>' +
    parciales(deZona) + domingos(deZona) + '<h2>En el mapa</h2>' + mapaG(rs) + comoArmamos(rs) +
    (otras.length ? '<h2>Guardias en otras zonas</h2><div class="links">' + otras.map((x) => '<a href="/urgencias-24-horas/' + ZONA_SLUG(x) + '">' + esc(ZONA[x]) + '<small>' + zonas24[x].length + '</small></a>').join('') + '</div>' : ''), 'urgencia');
  write('urgencias-24-horas/' + s + '/index.html', page({ fab: null, title, desc: k + ' veterinarias de guardia las 24 horas en ' + nom + ' (' + lista(barrios.slice(0, 5)) + (barrios.length > 5 ? ' y más' : '') + '): teléfono, dirección y cómo llegar.', canonical: url, body, jsonld: [bc.ld, itemList] }));
  urls.push({ loc: url, pr: '0.9' });
}
{
  const url = SITE + '/urgencias-24-horas', k = GUARDIAS.length, d = nDicen(GUARDIAS), todas = Object.values(zonas24).flat();
  const bc = breadcrumbs([['Inicio', SITE + '/'], ['Guardias 24 horas', null]]);
  const title = 'Veterinarias 24 horas en CABA y GBA: ' + k + ' guardias | VetBA';
  checkTitle(title, url);
  const itemList = { '@context': 'https://schema.org', '@type': 'ItemList', name: 'Veterinarias 24 horas en CABA y Gran Buenos Aires', numberOfItems: k, itemListElement: todas.map((r, i) => ({ '@type': 'ListItem', position: i + 1, url: fichaUrl(r), name: r.nombre })) };
  const body = cuerpo(bc.html + '<h1>Veterinarias 24 horas en CABA y GBA</h1><p class="lead">' + k + ' guardias con teléfono, dirección y cómo llegar. ' + d + ' lo dicen en su propia web o su Instagram y ' + (k - d) + ' figuran así solo en Google. <b>Llamá antes de salir.</b></p>',
    buscador + '<nav class="links saltos" aria-label="Zonas">' + Object.entries(zonas24).map(([z, rs]) => '<a href="#' + ZONA_SLUG(z) + '">' + esc(ZONA[z]) + '<small>' + rs.length + '</small></a>').join('') + '</nav><div id="zonas">' +
    Object.entries(zonas24).map(([z, rs]) => '<section id="' + ZONA_SLUG(z) + '"><h2>Guardias en ' + esc(ZONA[z]) + '</h2><div class="cards">' + rs.map(guardia).join('') + '</div><p class="mas"><a href="/urgencias-24-horas/' + ZONA_SLUG(z) + '">La guardia más cercana a cada barrio de ' + esc(ZONA[z]) + '</a></p></section>').join('') + '</div>' +
    antesDeSalir + parciales(data) + domingos(data) + '<h2>En el mapa</h2>' + mapaG(todas) + comoArmamos(GUARDIAS), 'urgencia');
  write('urgencias-24-horas/index.html', page({ fab: null, title, desc: k + ' veterinarias de guardia las 24 horas en Capital, zona norte, sur y oeste, con teléfono, dirección y cómo llegar. Revisadas el ' + fecha(REVISADO) + '.', canonical: url, body, jsonld: [bc.ld, itemList] }));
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
  const conMapa = typeof r.lat === 'number';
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
    (conMapa ? '<div class="map" id="mapaFicha" role="region" aria-label="Mapa de ' + esc(r.nombre) + '" data-lat="' + r.lat + '" data-lng="' + r.lng + '"></div>' : '') + '</div>' +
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
