/** Depura la apertura de un p-select: node capturas/depurar.js <ruta> <idx> */
const { BASE, abrirNavegador, esperarCarga, cerrarEmergentes } = require('./comun');
(async () => {
  const [ruta, idx] = process.argv.slice(2);
  const { browser, context } = await abrirNavegador();
  const page = await context.newPage();
  await page.goto(`${BASE}/${ruta}`, { waitUntil: 'domcontentloaded' });
  await esperarCarga(page, 2500);
  await cerrarEmergentes(page);
  const sel = page.locator('.filters-panel p-select');
  console.log('p-select en filtros:', await sel.count());
  await sel.nth(Number(idx)).click();
  await page.waitForTimeout(2000);
  const ops = await page.evaluate(() => [...document.querySelectorAll('li[role=option], .p-select-option, [role=option]')].slice(0, 8).map((e) => `${e.tagName}.${e.className} «${e.innerText.trim()}»`));
  console.log(ops.join('\n') || '(sin opciones)');
  const overlay = await page.evaluate(() => [...document.querySelectorAll('.p-select-overlay, .p-overlay, .p-select-list')].map((e) => `${e.className} ${e.innerText.slice(0, 120)}`));
  console.log(overlay);
  await browser.close();
})();
