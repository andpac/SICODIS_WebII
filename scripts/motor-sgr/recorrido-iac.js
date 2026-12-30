// Recorre las pantallas de la IAC mensual con los datos ficticios y compara el
// resultado con el esperado. Guion manual equivalente: docs/guias/GUION_PRUEBAS_IAC.md
//
// Uso (una vez: npm ci --ignore-scripts en scripts/manuales):
//   npx ng build
//   node scripts/motor-sgr/recorrido-iac.js [carpeta-browser-del-build] [carpeta-capturas]
//
// Sirve el build en local, usa una sesión de prueba y simula la API: no llega a producción.
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { chromium } = require('../manuales/node_modules/playwright-core');
const ExcelJS = require('../../node_modules/exceljs/dist/exceljs.min.js');

const RAIZ = path.join(__dirname, '../..');
const DIST = path.resolve(process.argv[2] || path.join(RAIZ, 'dist/sicodis/browser'));
const CAPTURAS = path.resolve(process.argv[3] || path.join(os.tmpdir(), 'recorrido-iac'));
const DATOS = path.join(RAIZ, 'docs/guias/datos-prueba-iac');
const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const TIPOS = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.svg': 'image/svg+xml', '.json': 'application/json' };

const servidor = http.createServer((peticion, respuesta) => {
  let archivo = path.join(DIST, decodeURIComponent(peticion.url.split('?')[0]));
  if (!archivo.startsWith(DIST) || !fs.existsSync(archivo) || fs.statSync(archivo).isDirectory()) { archivo = path.join(DIST, 'index.html'); }
  respuesta.setHeader('content-type', TIPOS[path.extname(archivo)] || 'application/octet-stream');
  fs.createReadStream(archivo).pipe(respuesta);
});

let fallos = 0;
function comprobar(caso, condicion, detalle = '') {
  if (!condicion) { fallos++; }
  console.log(`${condicion ? 'OK   ' : 'FALLA'} ${caso}${condicion || !detalle ? '' : ` → ${detalle}`}`);
}

async function leerDetalle(archivo, columnas) {
  const libro = new ExcelJS.Workbook();
  await libro.xlsx.load(fs.readFileSync(archivo));
  const filas = new Map();
  libro.getWorksheet('Detalle').eachRow((fila, i) => {
    if (i > 1) { filas.set(columnas.slice(0, 2).map(c => fila.getCell(c).value).join('|'), Math.round(fila.getCell(columnas[2]).value * 100)); }
  });
  return filas;
}

async function main() {
  fs.mkdirSync(CAPTURAS, { recursive: true });
  await new Promise((listo, error) => servidor.once('error', error).listen(0, '127.0.0.1', listo));
  const base = `http://127.0.0.1:${servidor.address().port}`;
  const navegador = await chromium.launch({ executablePath: CHROME, headless: true });
  const contexto = await navegador.newContext({ viewport: { width: 1360, height: 1000 }, locale: 'es-CO' });
  await contexto.addInitScript(() => sessionStorage.setItem('sicodis_sesion_usuario', JSON.stringify({
    token: 'prueba', usuario: 'usuario.prueba', nombre: 'Usuario de prueba', roles: [], permisos: ['SGR_IAC:VER'], expiraEn: Date.now() + 3_600_000,
  })));
  await contexto.route(url => url.origin !== base, ruta => /sicodis\.dnp\.gov\.co/.test(ruta.request().url())
    ? ruta.fulfill({ json: { resultado: 'OK', token: 'prueba', access_token: 'prueba', expires_in: 1800 }, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' } })
    : ruta.abort());

  const p = await contexto.newPage();
  p.setDefaultTimeout(8000);
  const erroresJs = [];
  p.on('pageerror', e => erroresJs.push(e.message));

  const boton = nombre => p.getByRole('button', { name: nombre }).first();
  const seccion = nombre => p.locator('button.tab', { hasText: nombre }).click();
  const paso = nombre => p.locator('.paso-boton', { hasText: nombre }).click();
  const texto = selector => p.locator(selector).allInnerTexts().then(t => t.join(' '));
  const elegir = archivo => p.locator('app-selector-archivo input[type=file]').first().setInputFiles(path.join(DATOS, archivo));
  const captura = nombre => p.screenshot({ path: path.join(CAPTURAS, `${nombre}.png`), fullPage: true });
  const aviso = async mensaje => { await p.locator('.p-toast-message', { hasText: mensaje }).last().waitFor(); };
  const cerrarAvisos = async () => {
    for (const b of await p.locator('.p-toast-close-button').all()) { await b.click({ timeout: 1000 }).catch(() => {}); }
    await p.locator('.p-toast-message').first().waitFor({ state: 'detached' });
  };

  async function cargar(participante, archivo, reemplaza = false) {
    await paso(participante);
    // El paso termina de consultar cuando muestra el cargue activo o su ausencia.
    await p.locator(reemplaza ? '.cargue-activo' : '.sin-cargue').first().waitFor();
    await elegir(archivo);
    await p.locator('.resultado-ok').waitFor();
    await boton('Cargar determinaciones').click();
    if (reemplaza) { await boton('Reemplazar').click(); }
    await aviso('se validaron y cargaron');
    await cerrarAvisos();
  }

  async function cargarAcumulado(archivo) {
    await paso('Presupuesto');
    await p.locator('app-paso-acumulado input[type=file]').setInputFiles(path.join(DATOS, archivo));
    await aviso('El acumulado de Funcionamiento');
    await cerrarAvisos();
  }

  async function descargarXml(caso) {
    const [xml] = await Promise.all([p.waitForEvent('download'), boton('Descargar XML SPGR').click()]);
    const archivo = path.join(CAPTURAS, `${caso}.xml`);
    await xml.saveAs(archivo);
    return { nombre: xml.suggestedFilename(), contenido: fs.readFileSync(archivo, 'utf8') };
  }

  async function registrarMhcp(radicado, fecha, anh, anm) {
    await paso('MHCP');
    await p.fill('#noRadicado', radicado);
    await p.click('#fechaRadicado');
    await p.keyboard.type(fecha);   // el calendario solo interpreta pulsaciones reales
    await p.keyboard.press('Escape');
    for (const [id, valor] of [['#ingresosAnh', anh], ['#ingresosAnm', anm]]) {
      await p.click(id);
      await p.keyboard.type(valor);
      await p.keyboard.press('Tab');
    }
    await elegir('soporte_mhcp.pdf');
    await boton('Guardar').click();
    await aviso('MHCP se guardó');
    await cerrarAvisos();
  }

  async function calcular(mensaje) {
    await seccion('Cálculo');
    await boton('Validar y calcular IAC').click();
    await aviso(mensaje);
    await cerrarAvisos();
    return texto('.hallazgos-calculo');
  }

  async function compararExcel(caso, esperado) {
    const [descarga] = await Promise.all([p.waitForEvent('download'), boton('Descargar Excel').click()]);
    const archivo = path.join(CAPTURAS, `${caso}.xlsx`);
    await descarga.saveAs(archivo);
    const obtenidas = await leerDetalle(archivo, [3, 1, 5]);
    const esperadas = await leerDetalle(path.join(DATOS, esperado), [1, 2, 4]);
    const distintas = [...esperadas].filter(([k, v]) => obtenidas.get(k) !== v).map(([k, v]) => `${k}: ${v} ≠ ${obtenidas.get(k)}`);
    comprobar(`${caso}: Excel igual al esperado (${esperadas.size} filas)`,
      esperadas.size > 0 && obtenidas.size === esperadas.size && !distintas.length, `${obtenidas.size} filas; ${distintas.slice(0, 3)}`);
  }

  try {
    await p.goto(`${base}/sgr-iac/1`);
    await p.locator('.paso-boton').first().waitFor();

    // 1. Mes completo, con los rechazos de cada insumo
    await registrarMhcp('1-2026-000801', '15/08/2026', '700000000,25', '300000000,12');
    await paso('ANH');
    await p.locator('.sin-cargue').first().waitFor();
    await elegir('error_ANH.xlsx');
    await p.locator('.resultado-error').waitFor();
    const hallazgos = await texto('.hallazgos');
    comprobar('1.2 ANH con errores: rechaza repetido, negativo, no numérico y código inválido',
      ['repetido', 'negativo', 'no es numérico', 'forma válida'].every(t => hallazgos.includes(t)), hallazgos);
    comprobar('1.2 ANH con errores: no deja cargar', await boton('Cargar determinaciones').isDisabled());
    await captura('error_ANH');
    await cargar('ANH', 'agosto_ANH.xlsx');

    await paso('ANM');
    await p.locator('.sin-cargue').first().waitFor();
    await elegir('agosto_ANH.xlsx');
    await p.locator('.resultado-error').waitFor();
    comprobar('1.4 Archivo de ANH en el paso ANM: pide la hoja AD_ANM', (await texto('.hallazgos')).includes('"AD_ANM"'));
    await cargar('ANM', 'agosto_ANM.xlsx');
    await cargar('MME', 'agosto_MME.xlsx');

    await seccion('Cálculo');
    comprobar('1.7 Sin presupuesto no se puede calcular', await boton('Validar y calcular IAC').isDisabled());
    await paso('Presupuesto');
    await p.locator('.sin-cargue').first().waitFor();
    await elegir('error_presupuesto.xlsx');
    await p.locator('.resultado-error').waitFor();
    const errores = await texto('.hallazgos');
    comprobar('1.8 Presupuesto con errores: concepto ajeno, repetido, negativo y concepto faltante',
      ['no hace parte', 'repetida', 'mayor o igual a cero', 'Asignación para la Paz'].every(t => errores.includes(t)), errores);
    await elegir('presupuesto.xlsx');
    await aviso('El presupuesto');
    await cerrarAvisos();

    await cargarAcumulado('agosto_acumulado.xlsx');

    let avisos = await calcular('cierra con el recaudo');
    comprobar('1.10 Agosto cierra sin advertencias', avisos === '', avisos);
    comprobar('1.10 Agosto distribuye 1.000.000.000,37', (await texto('.resumen-datos .destacado')).includes('1.000.000.000,37'));
    await captura('agosto');
    await compararExcel('agosto', 'agosto_resultado_esperado.xlsx');
    const { nombre, contenido } = await descargarXml('agosto');
    const suma = [...contenido.matchAll(/<valor(?:NoAforado)?>([^<]*)/g)]
      .reduce((a, [, v]) => { const [e, c = ''] = v.split('.'); return a + BigInt(e + c.padEnd(2, '0')); }, 0n);
    comprobar('1.13 El XML del SPGR es definitivo y suma 1.000.000.000,37',
      suma === 100000000037n && /^DNPIAC\d+\.xml$/.test(nombre), `${nombre}: ${suma}`);
    await captura('xml');
    await cerrarAvisos();
    await p.reload();
    await seccion('Cálculo');
    await p.getByText('Conforme', { exact: true }).waitFor();
    comprobar('1.12 El cálculo se conserva al recargar', true);

    // 2. Casos que afectan el cálculo
    await cargar('MME', 'error_MME_descuadre.xlsx', true);
    avisos = await calcular('la verificación encontró errores');
    comprobar('2.1 MME descuadrado en $1.000: error de cierre', avisos.includes('no se explica por redondeo'), avisos);
    comprobar('2.1 MME descuadrado: no permite enviar a validación', await boton('Enviar a validación').isDisabled());
    await captura('descuadre');
    await cargar('MME', 'aviso_MME_sin_presupuesto.xlsx', true);
    avisos = await calcular('cierra con el recaudo');
    comprobar('2.2 Entidad sin presupuesto: solo advierte', avisos.includes('15001') && !avisos.includes('Error'), avisos);
    await cargar('MME', 'agosto_MME.xlsx', true);
    await paso('Fun&Fis');
    await p.locator('#funfisSi').click();
    await cargar('Fun&Fis', 'agosto_FUNFIS.xlsx');
    avisos = await calcular('cierra con el recaudo');
    comprobar('2.3 Fun&Fis cargado: advierte que no se usa', avisos.includes('Fun&Fis no se usan'), avisos);
    await compararExcel('agosto_con_funfis', 'agosto_resultado_esperado.xlsx');

    // 3. Segundo mes y variaciones
    await p.goto(`${base}/sgr-iac`);
    await boton('Nueva IAC').click();
    for (const [campo, opcion] of [['nuevaVigencia', '2025 - 2026'], ['nuevoPeriodo', '2026-09'], ['nuevoTipo', 'IAC Corriente']]) {
      await p.locator(`p-select#${campo}`).click();
      await p.getByRole('option', { name: opcion, exact: true }).click();
    }
    await boton('Crear').click();
    await p.waitForURL(/sgr-iac\/\d+/).catch(async () => {
      await p.locator('tr', { hasText: '2026-09' }).getByRole('button').nth(1).click();
    });
    await p.locator('.paso-boton').first().waitFor();
    await cerrarAvisos();
    await registrarMhcp('1-2026-000901', '15/09/2026', '612345678,90', '270000000,33');
    for (const x of ['ANH', 'ANM', 'MME']) { await cargar(x, `septiembre_${x}.xlsx`); }
    comprobar('3.4 El presupuesto del bienio ya está cargado', await p.locator('.paso-item.completo', { hasText: 'Presupuesto' }).count() === 1);
    avisos = await calcular('cierra con el recaudo');
    comprobar('3.5 Sin acumulado: advierte y el XML es un borrador',
      avisos.includes('cargue el acumulado') && (await descargarXml('septiembre_sin_acumulado')).nombre.endsWith('_BORRADOR.xml'), avisos);
    await cerrarAvisos();
    await cargarAcumulado('septiembre_acumulado.xlsx');
    await captura('acumulado');
    avisos = await calcular('cierra con el recaudo');
    comprobar('3.6 Tope: dos entidades completan su presupuesto', avisos.includes('2 entidades') && avisos.includes('FU043'), avisos);
    const septiembre = await descargarXml('septiembre');
    comprobar('3.7 XML definitivo, con el descuento de Cesar una sola vez',
      /^DNPIAC\d+\.xml$/.test(septiembre.nombre)
      && [...septiembre.contenido.matchAll(/<itemDescuento>\s*<codConceptoDescuento>6<\/codConceptoDescuento>\s*<valor>1234567\.89</g)].length === 1, septiembre.nombre);
    await cerrarAvisos();
    await compararExcel('septiembre', 'septiembre_resultado_esperado.xlsx');
    await seccion('Variaciones');
    await p.getByText('Variación por concepto').waitFor();
    const variaciones = await texto('.variaciones');
    comprobar('3.9 Variaciones compara con agosto: −117.654.321', /117\.654\.321/.test(variaciones) && variaciones.includes('2026-08'), variaciones.slice(0, 500));
    await captura('variaciones');

    // 4. Envío
    await boton('Enviar a validación').click();
    await p.locator('.p-confirmdialog').getByRole('button', { name: 'Enviar a validación' }).click();
    await aviso('se envió a validación');
    await seccion('Cálculo');
    comprobar('4.1 Enviada: no admite un nuevo cálculo', await boton('Validar y calcular IAC').isDisabled());
  } catch (e) {
    comprobar('Recorrido completo', false, e.message.slice(0, 600));
    await captura('fallo');
  }
  comprobar('Sin errores de JavaScript', !erroresJs.length, erroresJs.join(' | '));
  console.log(`\n${fallos ? `${fallos} comprobaciones fallaron` : 'Todo correcto'}. Capturas: ${CAPTURAS}`);
  await navegador.close();
  servidor.close();
  process.exitCode = fallos ? 1 : 0;
}
main();
