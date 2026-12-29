/** Sondea selectores en una ruta: node capturas/sondear.js <ruta> "<sel1>" "<sel2>" ... */
const { BASE, abrirNavegador, esperarCarga, cerrarEmergentes } = require('./comun');
(async () => {
  const [ruta, ...sels] = process.argv.slice(2);
  const { browser, context } = await abrirNavegador({ conSesion: true });
  const page = await context.newPage();
  await page.goto(`${BASE}/${ruta}`, { waitUntil: 'domcontentloaded' });
  await esperarCarga(page, 2500);
  await cerrarEmergentes(page);
  for (const s of sels) {
    const r = await page.evaluate((s) => [...document.querySelectorAll(s)].slice(0, 8).map((el) => {
      const b = el.getBoundingClientRect();
      return `${el.tagName.toLowerCase()}.${[...el.classList].slice(0, 4).join('.')} [${Math.round(b.x)},${Math.round(b.y + scrollY)},${Math.round(b.width)},${Math.round(b.height)}] «${(el.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 70)}»`;
    }), s);
    console.log(`## ${s}\n  ${r.join('\n  ') || '(nada)'}`);
  }
  await browser.close();
})();
