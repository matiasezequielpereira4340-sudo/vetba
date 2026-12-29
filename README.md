# VetBA

Directorio de veterinarias, urgencias 24 h, peluquerías, pet shops y laboratorios de CABA y GBA — https://www.vetba.com.ar

## Cómo está armado

- `index.html` + `data.json` + `assets/` + `media/`: el sitio principal. HTML/CSS/JS vanilla, **sin build**.
  - `assets/vetba.css`: diseño compartido por todas las páginas. `assets/portada.css` y `assets/app.js`: solo la portada.
  - `assets/ciudad.js`: el dibujo de Buenos Aires de noche (portada, mapa por hora, barrios y fichas). `assets/fondo.js` lo usa en las cabeceras con `assets/puntos.json`, que genera `npm run build:seo`.
  - `assets/horario.js`: la única lógica de abierto/cerrado, la usan la portada, los barrios y las fichas. Tiene la lista `FERIADOS` de 2027: **hay que actualizarla cada año**. En feriado, un lugar que no es 24 h nunca figura como abierto.
  - `media/`: fotos y videos, con origen y licencia en `docs/MEDIA.md`.
- `scripts/revisar-24h.mjs`: revisa que los "24 horas" sean veterinarias y no datos dudosos.
- `recordatorios.html`, `terminos.html`, `privacidad.html`: páginas estáticas.
- `vendor/leaflet/`: copia local de Leaflet 1.9.4 para el mapa (si falta, se usa unpkg).
- `scripts/generar-paginas.mjs`: genera las páginas SEO (`/veterinarias/<barrio>`, `/urgencias-24-horas/<zona>`, `/ficha/<slug>`), `sitemap.xml` y `robots.txt`. Vercel lo corre en cada deploy (`npm run build:seo`). Las carpetas generadas no se versionan.
- `scripts/normalizar-data.mjs`: normaliza `data.json` (agrega `barrio` y `horarios`) sin borrar nada. La copia original está en `data.backup.json`.
- `admin-local.html`: herramientas de outreach. **No se publica** (`.vercelignore`).

## Comandos

```bash
npm run normalizar
```

```bash
npm run build:seo
```

```bash
python3 -m http.server 8080
```

## Documentación

- [Esquema de data.json y campos opcionales](docs/DATA_SCHEMA.md)
- [Tracking de contactos y reporte mensual](docs/TRACKING.md)

- [Fotos y videos: origen y licencias](docs/MEDIA.md)

## Configuración

Al principio de `assets/app.js` está el bloque `CONFIG` (WhatsApp, email, Instagram, Facebook). Si Instagram o Facebook quedan vacíos, el ícono no se muestra.
