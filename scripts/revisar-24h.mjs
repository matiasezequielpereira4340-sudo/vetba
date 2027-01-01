#!/usr/bin/env node
// VetBA: revisión de los "24 horas". Se puede correr más de una vez.
//   node scripts/revisar-24h.mjs && node scripts/slugs.mjs
// 1. Una peluquería o un pet shop que en Google figura "abierto 24 horas" casi seguro es un error de carga:
//    el horario pasa a `horarios_dudosos` y el sitio muestra "Horario sin confirmar".
// 2. Los que atienden a domicilio (lo dice su nombre) llevan `a_domicilio`: en una urgencia no se
//    ofrece "Cómo llegar", porque la dirección no es un consultorio.
// 3. sources/guardias-24h.json guarda la revisión una por una: quién dice 24 h en su web o su Instagram,
//    quién figura así solo en Google, quién dejó de atender 24 h y qué guardias se sumaron.
//    Para repetir la revisión se edita ese archivo (con la fecha nueva en `visto`) y se corre este script.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { leerJSON, escribirData, leerBajas, estaDeBaja, normalizarTelefono, norm } from './lib/datos.mjs';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const P = path.join(ROOT, 'data.json');
const G = leerJSON(path.join(ROOT, 'sources', 'guardias-24h.json'));
const bajas = leerBajas(path.join(ROOT, 'sources', 'bajas.json'));
const data = leerJSON(P);
const porId = new Map(data.map((r) => [r.id, r]));
const buscar = (id) => { const r = porId.get(id); if (!r) throw new Error('No existe la ficha ' + id); return r; };
const telefono = (r) => { const t = normalizarTelefono(r.telefono); if (!t.valido) throw new Error('Teléfono inválido en ' + r.id + ': ' + t.motivo); r.telefono_e164 = t.e164; };
function marcar(r, x) {
  Object.assign(r, x.cambios || {});
  if (x.cambios && x.cambios.telefono) telefono(r);
  delete r.h24_detalle; delete r.h24_sitio;
  r.h24_fuente = x.fuente; r.h24_visto = x.visto || G.visto;
  if (x.sitio) r.h24_sitio = x.sitio;
}
let dudosos = 0, dom = 0, nuevas = 0;
for (const r of data) {
  const h = r.horarios;
  if (h && r.tipo !== 'veterinaria' && (h['24h'] || Object.values(h).some((d) => Array.isArray(d) && d.includes('00:00-24:00')))) {
    r.horarios_dudosos = h; delete r.horarios; dudosos++; console.log('  dudoso #' + r.id + ' ' + r.nombre + ' (' + r.tipo + ')');
  }
  if (/a domicilio/.test(norm(r.nombre)) && r.a_domicilio !== true) { r.a_domicilio = true; dom++; }
}
for (const x of G.lugares) marcar(buscar(x.id), x);
for (const x of G.ya_no_24h) {
  const r = buscar(x.id);
  Object.assign(r, x.cambios || {}, { horarios: x.horarios, horarios_visto: G.visto, guardia_parcial: true });
  delete r.horario; delete r.h24_fuente; delete r.h24_detalle; delete r.h24_sitio; delete r.h24_visto;
}
for (const { sitio, ...n } of G.nuevas) {
  if (estaDeBaja(n, bajas)) continue;
  let r = porId.get(n.id);
  if (r && r.placeId !== n.placeId) throw new Error('El id ' + n.id + ' ya es de otra ficha: ' + r.nombre);
  if (!r) { if (data.some((d) => d.placeId === n.placeId)) throw new Error('Ya está cargada: ' + n.nombre); r = { ...n }; data.push(r); porId.set(r.id, r); nuevas++; }
  Object.assign(r, n, { horarios: { '24h': true } }); telefono(r);
  marcar(r, { fuente: 'web', sitio });
}
const g = data.filter((r) => r.tipo === 'veterinaria' && r.horarios && r.horarios['24h']);
const sinRevisar = g.filter((r) => !r.h24_fuente);
if (sinRevisar.length) console.log('Figuran 24 h y no están en sources/guardias-24h.json: ' + sinRevisar.map((r) => '#' + r.id + ' ' + r.nombre).join(', '));
escribirData(P, data);
const n = (f) => g.filter((r) => r.h24_fuente === f).length;
console.log(`Horarios dudosos: ${dudosos} | a domicilio: ${dom} | nuevas: ${nuevas} | veterinarias 24 h: ${g.length} (web ${n('web')}, Instagram ${n('instagram')}, solo Google ${n('google')})`);
