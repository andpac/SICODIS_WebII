/**
 * Utilidades comunes para tomar capturas de SICODIS con Chrome (playwright-core).
 */
const { chromium } = require('playwright-core');

const BASE = process.env.SICODIS_URL || 'http://localhost:4200';
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const ANCHO = 1440;
const ALTO = 900;

/** Sesión de prueba para las pantallas de Administración (solo en el navegador de captura). */
function sesionPrueba() {
  return {
    usuario: 'usuario.prueba',
    nombre: 'Usuario de prueba',
    roles: ['ADMINISTRADOR'],
    permisos: [
      'ADMIN_CONFIGURACION:VER', 'SGR_CARGA_INSUMOS:VER', 'SGR_EJECUCION_DISTRIBUCION:VER',
      'SGR_PARAMETROS_DISTRIBUCION:VER', 'SGR_IAC:VER',
    ],
    token: 'token-de-captura',
    expiraEn: Date.now() + 2 * 3600 * 1000,
  };
}

async function abrirNavegador({ conSesion = false, headless = true } = {}) {
  const browser = await chromium.launch({ executablePath: CHROME, headless, args: ['--lang=es-CO'] });
  const context = await browser.newContext({ viewport: { width: ANCHO, height: ALTO }, deviceScaleFactor: 1.5, locale: 'es-CO' });
  // Evitar que el banner emergente tape las pantallas (se captura aparte).
  await context.addInitScript(({ sesion }) => {
    try {
      if (sesion) sessionStorage.setItem('sicodis_sesion_usuario', JSON.stringify(sesion));
    } catch (e) { /* noop */ }
  }, { sesion: conSesion ? sesionPrueba() : null });
  return { browser, context };
}

/** Espera a que la página quede quieta: red ociosa + sin spinners/skeletons visibles. */
async function esperarCarga(page, extraMs = 1500) {
  try { await page.waitForLoadState('networkidle', { timeout: 30000 }); } catch (e) { /* sigue */ }
  try {
    await page.waitForFunction(() => {
      const sel = '.p-progress-spinner, p-progressspinner, .p-skeleton, p-skeleton, .spinner, .loading-overlay';
      return [...document.querySelectorAll(sel)].every((el) => !(el.offsetWidth || el.offsetHeight));
    }, null, { timeout: 25000 });
  } catch (e) { /* sigue */ }
  await page.waitForTimeout(extraMs);
}

/** Cierra diálogos/banners emergentes si están abiertos. */
async function cerrarEmergentes(page) {
  for (let i = 0; i < 3; i++) {
    const cerrar = page.locator('.p-dialog-header-close, .p-dialog .p-dialog-close-button, button[aria-label="Close"], button[aria-label="Cerrar"]').first();
    if (await cerrar.isVisible().catch(() => false)) {
      await cerrar.click().catch(() => {});
      await page.waitForTimeout(500);
    } else break;
  }
}

module.exports = { BASE, ANCHO, ALTO, abrirNavegador, esperarCarga, cerrarEmergentes };
