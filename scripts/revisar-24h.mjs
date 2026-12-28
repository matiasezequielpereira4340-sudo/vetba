#!/usr/bin/env node
// VetBA: revisión de los "24 horas" (diciembre 2026). Se puede correr más de una vez.
//   node scripts/revisar-24h.mjs
// 1. Una peluquería o un pet shop que en Google figura "abierto 24 horas" casi seguro es un error de carga:
//    el horario pasa a `horarios_dudosos` y el sitio muestra "Horario sin confirmar".
// 2. Los que atienden a domicilio (lo dice su nombre) llevan `a_domicilio`: en una urgencia no se
//    ofrece "Cómo llegar", porque la dirección no es un consultorio.
// 3. `h24_fuente: "web"`: su propia web dice que atienden 24 horas. El resto sale de Google.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { leerJSON, escribirData, norm } from './lib/datos.mjs';
const P = path.join(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), 'data.json');
const WEB_24H = { 469: 'hvhospitalveterinario.com, visto el 28/12/2026', 721: 'hospi-vet.com, visto el 28/12/2026' };
const data = leerJSON(P);
let dudosos = 0, dom = 0, web = 0;
for (const r of data) {
  const h = r.horarios;
  if (h && r.tipo !== 'veterinaria' && (h['24h'] || Object.values(h).some((d) => Array.isArray(d) && d.includes('00:00-24:00')))) {
    r.horarios_dudosos = h; delete r.horarios; dudosos++; console.log('  dudoso #' + r.id + ' ' + r.nombre + ' (' + r.tipo + ')');
  }
  if (/a domicilio/.test(norm(r.nombre)) && r.a_domicilio !== true) { r.a_domicilio = true; dom++; }
  if (WEB_24H[r.id] && r.horarios && r.horarios['24h'] && r.h24_fuente !== 'web') { r.h24_fuente = 'web'; r.h24_detalle = WEB_24H[r.id]; web++; }
}
escribirData(P, data);
console.log(`Horarios dudosos: ${dudosos} | a domicilio: ${dom} | 24 h confirmado en su web: ${web} | veterinarias 24 h: ${data.filter((r) => r.tipo === 'veterinaria' && r.horarios && r.horarios['24h']).length}`);
