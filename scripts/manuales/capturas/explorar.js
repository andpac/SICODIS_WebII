/**
 * Explora una o varias rutas y lista los bloques visibles (títulos, tarjetas, tablas, gráficas)
 * con su posición, y guarda una captura de página completa para elegir las anotaciones.
 *   node capturas/explorar.js sgp-inicio sgr-inicio ...
 */
const path = require('path');
const fs = require('fs');
const { BASE, abrirNavegador, esperarCarga, cerrarEmergentes } = require('./comun');

const SALIDA = process.env.EXPLORAR_DIR || path.join(__dirname, '..', '..', '..', 'tmp-explorar');

(async () => {
  fs.mkdirSync(SALIDA, { recursive: true });
  const rutas = process.argv.slice(2);
  const { browser, context } = await abrirNavegador({ conSesion: true });
  const page = await context.newPage();
  for (const ruta of rutas) {
    await page.goto(`${BASE}/${ruta}`, { waitUntil: 'domcontentloaded' });
    await esperarCarga(page, 2500);
    await cerrarEmergentes(page);
    const info = await page.evaluate(() => {
      const out = [];
      const vis = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
      const pos = (el) => { const r = el.getBoundingClientRect(); return [Math.round(r.x), Math.round(r.y + scrollY), Math.round(r.width), Math.round(r.height)]; };
      document.querySelectorAll('h1,h2,h3,h4,h5,.p-card-title,.titulo,.title,canvas,table,p-dropdown,p-select,p-multiselect,p-treetable,p-table,button,.p-tabview-nav li,.p-tablist-tab-list *[role=tab]').forEach((el) => {
        if (!vis(el)) return;
        const t = (el.innerText || el.getAttribute('aria-label') || el.tagName).trim().replace(/\s+/g, ' ').slice(0, 60);
        const card = el.closest('[class*=card],[class*=panel],section,fieldset,[class*=container],[class*=box],[class*=seccion],[class*=section]');
        out.push(`${el.tagName.toLowerCase().padEnd(13)} ${JSON.stringify(pos(el))} «${t}»  ⟵ ${card ? (card.tagName.toLowerCase() + '.' + [...card.classList].slice(0, 3).join('.')) : '-'} ${card ? JSON.stringify(pos(card)) : ''}`);
      });
      return { alto: document.documentElement.scrollHeight, items: out };
    });
    const nombre = ruta.replace(/[\/]/g, '_') || 'inicio';
    await page.screenshot({ path: path.join(SALIDA, `${nombre}.png`), fullPage: true });
    fs.writeFileSync(path.join(SALIDA, `${nombre}.txt`), `${ruta} alto=${info.alto}\n${info.items.join('\n')}\n`);
    console.log(`✔ ${ruta} (alto ${info.alto}, ${info.items.length} elementos)`);
  }
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
