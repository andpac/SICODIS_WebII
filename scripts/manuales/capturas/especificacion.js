/**
 * Especificación de las capturas del Manual de Usuario.
 * Cada captura: { id, ruta, sesion?, prep?(page, h), anotar: [ { n, sel, texto?, idx?, sube?, union? } ], incluir? }
 *   sel     selector CSS de los candidatos
 *   texto   (opcional) el candidato debe contener este texto (sin distinguir mayúsculas)
 *   idx     (opcional) índice entre los candidatos que cumplen (por defecto 0)
 *   sube    (opcional) selector del ancestro que se resalta (closest)
 *   union   (opcional) lista de especificaciones cuyo rectángulo se une
 * Los números `n` corresponden a los «ELEMENTOS DEL MÓDULO» del manual.
 */
const FILTROS = { sel: '.filters-panel, .filters-section' };
const NOTAS = { notas: true };
const DICC = { union: [{ sel: 'button', texto: 'Diccionario' }, { sel: 'button', texto: 'Siglas' }] };

module.exports = [
  // ---------------------------------------------------------------- Inicio
  {
    id: 'u-inicio-principal-1', ruta: '',
    anotar: [
      { n: 1, sel: 'p-menubar' },
      { n: 2, sel: '.gradient-banner' },
      { n: 3, sel: 'section', idx: 1, recorte: 'izq' },
      { n: 4, sel: 'section', idx: 1, recorte: 'der' },
    ],
    incluir: [{ sel: 'app-header' }],
  },
  {
    id: 'u-inicio-principal-2', ruta: '',
    anotar: [
      { n: 5, sel: 'h2', texto: 'Presupuesto General de la Nación - PGN', sube: '.card, mat-card, [class*=card]:not(.card-header)' },
      { n: 6, sel: 'section', idx: 2 },
      { n: 7, sel: 'section', idx: 3 },
      { n: 8, sel: 'footer' },
    ],
  },
  {
    id: 'u-elementos-comunes-1', ruta: 'sgr-presupuesto-y-recaudo', esperaSel: 'p-treetable tbody tr',
    anotar: [
      { n: 1, sel: '.gradient-banner, [class*=banner], [class*=hero]' },
      { n: 2, ...FILTROS },
      { n: 3, union: [{ sel: '.donut-card', idx: 0 }, { sel: '.donut-card', idx: 1 }] },
      { n: 4, sel: '.chart-container', idx: 0 },
      { n: 5, sel: '.table-section' },
    ],
  },
  {
    id: 'u-elementos-comunes-2', ruta: 'sgr-presupuesto-y-recaudo', esperaSel: 'p-treetable tbody tr',
    anotar: [{ n: 6, union: [{ ...NOTAS }, { sel: 'button', texto: 'Exportar' }] }],
    incluir: [{ sel: '.table-section' }],
  },
  {
    id: 'u-banner-alertas', ruta: 'admin-config', sesion: true,
    prep: async (page, h) => {
      await page.locator('[role=tab], .p-tab').filter({ hasText: 'Banner' }).first().click();
      await h.esperar(page, 1500);
      const diseno = page.locator('p-select, p-dropdown').filter({ hasText: /tradicional|dise/i }).first();
      if (await diseno.isVisible().catch(() => false)) {
        await diseno.click();
        await page.locator('li[role=option]').filter({ hasText: /Alertas de Caja/i }).first().click().catch(() => {});
        await page.waitForTimeout(800);
      }
      await h.clic(page, 'Vista Previa');
      await page.waitForTimeout(2500);
    },
    anotar: [],
    incluir: [{ sel: '.p-dialog', idx: -1 }],
  },
  // ---------------------------------------------------------------- Geovisor
  {
    id: 'u-geovisor-1', ruta: 'mapa-recursos',
    anotar: [
      { n: 1, union: [{ sel: '.seccion-panel', texto: 'Vigencia' }, { sel: '.seccion-panel', texto: 'Aplicar filtro' }] },
      { n: 2, sel: '.seccion-panel', texto: 'Consulta de recursos' },
      { n: 3, sel: '.leaflet-container' },
    ],
  },
  {
    id: 'u-geovisor-2', ruta: 'mapa-recursos',
    prep: async (page, h) => {
      await page.locator('path.leaflet-interactive').nth(14).click({ force: true }).catch(() => {});
      await h.esperar(page, 4000);
    },
    anotar: [
      { n: 4, sel: '.tarjetas-resumen' },
      { n: 5, sel: '.leaflet-popup-content-wrapper, .leaflet-popup' },
      { n: 6, union: [{ sel: '.leaflet-control-zoom' }, { sel: '.mapa-controles' }] },
    ],
    incluir: [{ sel: '.leaflet-container' }],
  },
  // ---------------------------------------------------------------- SGP
  {
    id: 'u-sgp-resumen', ruta: 'sgp-inicio',
    anotar: [
      { n: 1, sel: '.resumen-card' },
      { n: 2, notas: true },
      { n: 3, sel: '.herramientas-recursos-section' },
    ],
  },
  {
    id: 'u-sgp-documentos-anexos', ruta: 'sgp-documentos-anexos',
    anotar: [
      { n: 1, ...FILTROS },
      { n: 2, union: [{ sel: '.section-title', texto: 'Distribución del presupuesto' }, { sel: '.chart-container' }, { sel: 'p-treetable' }] },
      { n: 3, notas: true },
      { n: 4, sel: 'p-table', sube: '.card, p-card, [class*=card], [class*=section]' },
    ],
  },
  {
    id: 'u-sgp-detalle-presupuestal-1', ruta: 'sgp-detalle-presupuestal',
    anotar: [
      { n: 1, ...FILTROS },
      { n: 2, union: [{ sel: 'div', texto: 'Última Doceava', excluye: 'Once', min: 60 }, { sel: 'div', texto: 'Total Asignado', excluye: 'Once', min: 60 }] },
      { n: 3, sel: 'h3', texto: 'Asignación SGP', sube: '.card' },
    ],
  },
  {
    id: 'u-sgp-detalle-presupuestal-2', ruta: 'sgp-detalle-presupuestal',
    anotar: [{ n: 4, notas: true }],
    incluir: [{ sel: 'h3', texto: 'Asignación SGP', sube: '.card' }],
  },
  {
    id: 'u-sgp-tablero-comparativo-1', ruta: 'sgp-comparativa',
    prep: async (page, h) => {
      await h.elegir(page, 0, '2026');
      await h.elegir(page, 1, 'Antioquia');
      await h.elegir(page, 2, 'Medell');
      await h.elegir(page, 3, 'Cundinamarca');
      await h.elegir(page, 4, 'Zipaquir');
      await h.clic(page, 'Aplicar');
      await page.locator('p-treetable, p-table').first().waitFor({ state: 'visible', timeout: 60000 }).catch(() => console.warn('   ⚠ sin gráficas en el comparativo'));
      await h.esperar(page, 2500);
    },
    anotar: [
      { n: 1, union: [{ sel: '[class*=tab], .p-tablist, p-tabs', texto: 'Recursos', idx: 0 }, { ...FILTROS }] },
      { n: 2, union: [{ sel: 'canvas', idx: 0, sube: 'p-card' }, { sel: 'canvas', idx: 1, sube: 'p-card' }] },
      { n: 3, union: [{ sel: 'p-treetable, p-table', idx: 0, sube: 'p-card, .p-card, [class*=card]' }, { sel: 'p-treetable, p-table', idx: 1, sube: 'p-card, .p-card, [class*=card]' }] },
    ],
  },
  {
    id: 'u-sgp-tablero-comparativo-2', ruta: 'sgp-comparativa',
    prep: async (page, h) => {
      await h.elegir(page, 0, '2026');
      await h.elegir(page, 1, 'Antioquia');
      await h.elegir(page, 2, 'Medell');
      await h.elegir(page, 3, 'Cundinamarca');
      await h.elegir(page, 4, 'Zipaquir');
      await h.clic(page, 'Aplicar');
      await page.locator('p-treetable, p-table').first().waitFor({ state: 'visible', timeout: 60000 }).catch(() => {});
      await h.esperar(page, 2000);
      await h.clic(page, 'Variables Comparadas');
      await h.esperar(page, 3000);
    },
    anotar: [{ n: 4, sel: 'p-table, table', sube: '[class*=card], p-card, [class*=section], [class*=variables]' }],
    incluir: [FILTROS],
  },
  {
    id: 'u-sgp-resguardos-1', ruta: 'sgp-resguardos',
    anotar: [
      { n: 1, ...FILTROS },
      { n: 2, sel: '.card-info', texto: 'Presupuesto distribuido', sube: '[class*=card]:not(.card-info)' },
      { n: 3, sel: '.card-info', texto: 'Población certificada', sube: '[class*=card]:not(.card-info)' },
      { n: 4, union: [{ sel: '.comparativo-card', idx: 0 }, { sel: '.comparativo-card', idx: 1 }] },
    ],
  },
  {
    id: 'u-sgp-resguardos-2', ruta: 'sgp-resguardos',
    anotar: [
      { n: 5, union: [{ sel: '.resguardos-card' }, { sel: '.poblacion-card' }] },
      { n: 6, union: [{ sel: 'button', texto: 'Descargar Histórico' }, { sel: 'button', texto: 'Exportar Consulta' }] },
      { n: 6, sel: 'div', texto: 'ENLACES DE INTERÉS', excluye: 'POBLACIÓN INDÍGENA', min: 120 },
    ],
  },
  {
    id: 'u-sgp-historico-1', ruta: 'sgp-historico',
    anotar: [
      { n: 1, ...FILTROS },
      { n: 2, sel: 'p-treetable', sube: '.card' },
      { n: 3, sel: 'h3', texto: 'Evolución histórica por participaciones', sube: 'p-card, .p-card' },
      { n: 4, union: [{ sel: 'h2', texto: 'Precios corrientes', sube: 'p-card, .p-card' }, { sel: 'h2', texto: 'Precios constantes', sube: 'p-card, .p-card' }] },
    ],
  },
  {
    id: 'u-sgp-historico-2', ruta: 'sgp-historico',
    anotar: [{ n: 5, notas: true }],
    incluir: [{ sel: 'h2', texto: 'Precios constantes', sube: 'p-card, .p-card' }],
  },
  {
    id: 'u-sgp-eficiencias', ruta: 'sgp-eficiencias',
    prep: async (page, h) => {
      await h.elegir(page, 0, '20');
      await h.elegir(page, 1, 'Antioquia');
      await h.elegir(page, 2, 'Medell');
      await h.clic(page, 'Aplicar');
    },
    anotar: [
      { n: 1, ...FILTROS },
      { n: 2, sel: '[class*=section], [class*=card]', texto: 'Eficiencia Fiscal', idx: 0 },
      { n: 3, sel: '[class*=section], [class*=card]', texto: 'Eficiencia Administrativa', idx: 0, excluye: 'Eficiencia Fiscal' },
      { n: 4, sel: 'div, p-accordion-panel, p-accordionpanel', texto: 'Once Doceavas', excluye: 'Restricción', min: 30 },
    ],
  },
  {
    id: 'u-sgp-ficha', ruta: 'sgp-ficha',
    prep: async (page, h) => {
      await h.elegir(page, 0, 'Antioquia');
      await h.elegir(page, 1, 'Medell');
      await h.clic(page, 'Aplicar');
      await h.esperar(page, 3000);
    },
    anotar: [
      { n: 1, ...FILTROS },
      { n: 2, sel: '[class*=card], [class*=general], [class*=datos]', texto: 'Código DANE', idx: 0 },
      { n: 3, sel: '[class*=card], [class*=section]', texto: 'Participación para Educación', idx: 0, excluye: 'Código DANE' },
      { n: 4, sel: '[class*=card], [class*=section]', texto: 'Salud', idx: 0, excluye: 'Participación para Educación' },
      { n: 5, sel: 'button', texto: 'Descargar' },
    ],
    alto: 1750,
  },
  // ---------------------------------------------------------------- SGR
  {
    id: 'u-sgr-resumen', ruta: 'sgr-inicio',
    anotar: [
      { n: 1, sel: '.resumen-card' },
      { n: 2, notas: true },
      { n: 3, sel: '.herramientas-recursos-section' },
    ],
  },
  {
    id: 'u-sgr-recaudo-mensual-1', ruta: 'sgr-recaudo-mensual',
    anotar: [
      { n: 1, union: [{ sel: 'button', texto: 'Sector' }, { sel: 'button', texto: 'Recaudo', idx: 0 }] },
      { n: 2, ...FILTROS },
      { n: 3, ...DICC },
    ],
    incluir: [{ sel: '.chart-card', idx: 0 }],
  },
  {
    id: 'u-sgr-recaudo-mensual-2', ruta: 'sgr-recaudo-mensual',
    anotar: [
      { n: 4, union: [{ sel: '.chart-card', idx: 0 }, { sel: '.chart-card', idx: 1 }] },
      { n: 5, sel: '.table-section' },
      { n: 6, ...NOTAS },
    ],
  },
  {
    id: 'u-sgr-recaudo-directas-1', ruta: 'sgr-recaudo-directas',
    anotar: [
      { n: 1, ...FILTROS },
      { n: 2, ...DICC },
      { n: 3, sel: '.graphics-section' },
    ],
  },
  {
    id: 'u-sgr-recaudo-directas-2', ruta: 'sgr-recaudo-directas', esperaSel: '.table-section tbody tr',
    anotar: [{ n: 4, sel: '.table-section' }, { n: 5, ...NOTAS }],
  },
  {
    id: 'u-sgr-presupuesto-recaudo-1', ruta: 'sgr-presupuesto-y-recaudo', esperaSel: 'p-treetable tbody tr',
    anotar: [
      { n: 1, ...FILTROS },
      { n: 2, ...DICC },
      { n: 3, union: [{ sel: 'h2', texto: 'Resumen Presupuesto y Recaudo' }, { sel: '.chart-container', idx: 0 }, { sel: '.donut-card', idx: 1 }] },
    ],
  },
  {
    id: 'u-sgr-presupuesto-recaudo-2', ruta: 'sgr-presupuesto-y-recaudo', esperaSel: 'p-treetable tbody tr',
    anotar: [{ n: 4, sel: '.table-section' }, { n: 5, ...NOTAS }],
  },
  {
    id: 'u-sgr-funcionamiento-1', ruta: 'reporte-funcionamiento',
    anotar: [
      { n: 1, ...FILTROS },
      { n: 2, ...DICC },
      { n: 3, sel: '[class*=card], [class*=section]', texto: 'Presupuesto', idx: 0, excluye: 'Ejecución Presupuestal' },
    ],
  },
  {
    id: 'u-sgr-funcionamiento-2', ruta: 'reporte-funcionamiento',
    anotar: [
      { n: 4, sel: '[class*=card], [class*=section]', texto: 'Ejecución Presupuestal', idx: 0, excluye: 'Situación de Caja' },
      { n: 5, sel: '[class*=card], [class*=section]', texto: 'Situación de Caja', idx: 0, excluye: 'Avance del recaudo' },
      { n: 6, sel: '[class*=card], [class*=section]', texto: 'Avance del recaudo de ingresos corrientes', idx: 0, excluye: 'Situación de Caja' },
      { n: 7, union: [{ sel: 'button', texto: 'Gestión Financiera' }, { sel: 'button', texto: 'Informe Trimestral' }] },
    ],
  },
  {
    id: 'u-sgr-plan-recursos-1', ruta: 'sgr-plan-recursos',
    anotar: [{ n: 1, ...FILTROS }, { n: 2, ...DICC }, { n: 3, sel: '.chart-card' }],
  },
  {
    id: 'u-sgr-plan-recursos-2', ruta: 'sgr-plan-recursos',
    anotar: [{ n: 4, sel: '.table-section' }, { n: 5, ...NOTAS }],
  },
  {
    id: 'u-sgr-plan-bienal-caja-1', ruta: 'sgr-plan-bienal-de-caja',
    anotar: [{ n: 1, ...FILTROS }, { n: 2, ...DICC }, { n: 3, sel: '.chart-card' }, { n: 4, sel: '.table-section', excluyeSel: '.notes-section' }],
  },
  {
    id: 'u-sgr-plan-bienal-caja-2', ruta: 'sgr-plan-bienal-de-caja',
    anotar: [{ n: 5, ...NOTAS }],
    incluir: [{ sel: 'p-treetable' }],
  },
  {
    id: 'u-sgr-comparativo-1', ruta: 'sgr-comparativo',
    prep: async (page, h) => {
      await h.elegir(page, 1, 'Antioquia');
      await h.elegir(page, 2, 'Medell');
      await h.elegir(page, 3, 'Meta');
      await h.elegir(page, 4, 'Villavicencio');
      await h.esperar(page, 4000);
    },
    anotar: [
      { n: 1, ...FILTROS },
      { n: 2, ...DICC },
      { n: 3, union: [{ sel: 'canvas', idx: 0, sube: 'p-card, [class*=card]' }, { sel: 'canvas', idx: 1, sube: 'p-card, [class*=card]' }] },
    ],
  },
  {
    id: 'u-sgr-comparativo-2', ruta: 'sgr-comparativo',
    prep: async (page, h) => {
      await h.elegir(page, 1, 'Antioquia');
      await h.elegir(page, 2, 'Medell');
      await h.elegir(page, 3, 'Meta');
      await h.elegir(page, 4, 'Villavicencio');
      await h.esperar(page, 4000);
    },
    anotar: [
      { n: 4, sel: 'p-treetable, p-table', idx: 0, sube: 'p-card, [class*=card], [class*=section]' },
      { n: 5, sel: 'p-treetable, p-table', idx: -1, sube: 'p-card, [class*=card], [class*=section]' },
    ],
  },
  // ---------------------------------------------------------------- PGN
  ...[['u-pgn-programacion', 'pgn-regionalizacion'], ['u-pgn-seguimiento', 'pgn-seguimiento'], ['u-pgn-inversion-sector', 'pgn-inversion-por-sector']].map(([id, ruta]) => ({
    id, ruta,
    anotar: [
      { n: 1, ...FILTROS },
      { n: 2, sel: 'canvas', idx: 0, sube: 'mat-card, [class*=card]' },
      { n: 3, sel: 'p-table', idx: -1, sube: 'mat-card, [class*=card]' },
    ],
  })),
  // ---------------------------------------------------------------- Administración
  {
    id: 'u-admin-login', ruta: 'autenticacion', sesion: false,
    anotar: [],
    incluir: [{ sel: 'form, [class*=login], p-card', idx: 0 }],
    margen: 60,
  },
  {
    id: 'u-admin-config-1', ruta: 'admin-config', sesion: true,
    prep: async (page, h) => { await page.locator('text=SGR - Vigencia Actual').first().click().catch(() => {}); await h.esperar(page, 1200); },
    anotar: [
      { n: 1, sel: '[role=tab], .p-tabview-nav li, .p-tab', texto: 'Fechas' },
      { n: 2, sel: '[role=tab], .p-tabview-nav li, .p-tab', texto: 'Banner' },
      { n: 3, sel: '[role=tab], .p-tabview-nav li, .p-tab', texto: 'Paletas' },
      { n: 4, sel: '[role=tab], .p-tabview-nav li, .p-tab', texto: 'URL' },
    ],
    incluir: [{ sel: '[role=tabpanel]', idx: 0 }],
    alto: 800,
  },
  {
    id: 'u-admin-config-2', ruta: 'admin-config', sesion: true,
    prep: async (page, h) => { await page.locator('[role=tab], .p-tab').filter({ hasText: 'Todas' }).first().click(); await h.esperar(page, 1200); },
    anotar: [
      { n: 5, sel: '[role=tab], .p-tabview-nav li, .p-tab', texto: 'Todas' },
      { n: 6, sel: '[role=tab], .p-tabview-nav li, .p-tab', texto: 'Ayuda' },
    ],
    incluir: [{ sel: 'p-table', idx: 0 }],
  },
  {
    id: 'u-admin-carga-insumos-1', ruta: 'sgr-carga-insumos', sesion: true,
    anotar: [
      { n: 1, ...FILTROS },
      { n: 2, sel: '[class*=avance], [class*=progress]', texto: 'Avance de la carga', idx: 0 },
      { n: 3, sel: 'p-table', idx: 0, sube: 'p-card, .p-card' },
      { n: 4, ...DICC },
    ],
  },
  {
    id: 'u-admin-carga-insumos-2', ruta: 'sgr-carga-insumos', sesion: true,
    anotar: [{ n: 5, notas: true, idx: -1 }],
    incluir: [{ sel: 'p-table', idx: -1, sube: 'p-card, .p-card' }],
  },
  {
    id: 'u-admin-parametros', ruta: 'sgr-parametros-distribucion', sesion: true,
    anotar: [
      { n: 1, ...FILTROS },
      { n: 2, sel: 'p-table', idx: 0, sube: 'p-card, .p-card' },
      { n: 3, sel: '[class*=valid], p-card, .p-card', texto: 'Validación', idx: 0, excluye: 'A · Porcentajes' },
    ],
    alto: 1250,
  },
  {
    id: 'u-admin-ejecucion', ruta: 'sgr-ejecucion-distribucion', sesion: true,
    anotar: [
      { n: 1, union: [{ ...FILTROS }, { sel: '[class*=seccion], [class*=insumo], [class*=estado]', texto: 'Sección I', idx: 0 }] },
      { n: 2, sel: 'button', texto: 'Ejecutar cálculo' },
      { n: 3, sel: '.historial-section' },
      { n: 4, sel: '[role=tab], .p-tab, button, a, li', texto: 'Parámetros', excluye: 'Administrar', min: 8 },
    ],
  },
  {
    id: 'u-admin-iac-1', ruta: 'sgr-iac', sesion: true,
    anotar: [
      { n: 1, ...FILTROS },
      { n: 2, sel: '.listado-panel' },
      { n: 3, sel: 'button', texto: 'Nueva IAC' },
    ],
  },
  {
    id: 'u-admin-iac-2', ruta: 'sgr-iac', sesion: true,
    prep: async (page, h) => {
      await page.locator('.listado-panel button[ptooltip="Ver detalle"], .listado-panel button:has(.pi-eye)').first().click().catch(() => {});
      await h.esperar(page, 3000);
    },
    anotar: [{ n: 4, sel: 'main, .container, [class*=detalle]', idx: 0 }],
    alto: 1100,
  },
  // ---------------------------------------------------------------- Uso de filtros y gráficas
  {
    id: 'u-filtros-buscador', ruta: 'sgp-eficiencias', altoVentana: 1300,
    prep: async (page, h) => {
      await page.locator('.filters-panel p-select').nth(1).click();
      await page.waitForTimeout(500);
      await page.locator('.p-select-filter').first().fill('an');
      await page.waitForTimeout(800);
    },
    anotar: [
      { n: 1, sel: '.filters-panel p-select', idx: 1 },
      { n: 2, sel: '.p-select-filter' },
      { n: 3, sel: '.p-select-list-container, .p-select-list', idx: 0 },
    ],
    incluir: [{ sel: '.filters-panel' }],
  },
  {
    id: 'u-filtros-multiple', ruta: 'sgp-historico', altoVentana: 1300,
    prep: async (page) => {
      await page.locator('.filters-panel p-multiselect').first().click();
      await page.waitForTimeout(900);
    },
    anotar: [
      { n: 1, sel: '.filters-panel p-multiselect' },
      { n: 2, sel: '.p-multiselect-header' },
      { n: 3, sel: '.p-multiselect-list-container, .p-multiselect-list', idx: 0 },
    ],
    incluir: [{ sel: '.filters-panel' }],
  },
  {
    id: 'u-grafica-leyenda', ruta: 'sgp-historico',
    prep: async (page, h) => {
      await page.locator('canvas').first().scrollIntoViewIfNeeded();
      await h.grafica(page, 0, { ocultar: ['Educación'], tooltip: { serie: 'Salud', indice: -1 } });
    },
    anotar: [
      { n: 1, global: '__leyenda' },
      { n: 2, sel: 'canvas', idx: 0 },
      { n: 3, global: '__tooltip' },
    ],
    incluir: [{ sel: 'h3', texto: 'Evolución histórica por participaciones', sube: 'p-card, .p-card' }],
  },
  {
    id: 'u-ejemplo-comparativo', ruta: 'sgp-comparativa',
    prep: async (page, h) => {
      await h.elegir(page, 0, '2026');
      await h.elegir(page, 1, 'Antioquia');
      await h.elegir(page, 2, 'Medell');
      await h.elegir(page, 3, 'Cundinamarca');
      await h.elegir(page, 4, 'Zipaquir');
      await h.clic(page, 'Aplicar');
      await page.locator('p-treetable, p-table').first().waitFor({ state: 'visible', timeout: 60000 }).catch(() => {});
      await h.esperar(page, 2500);
    },
    anotar: [
      { n: 1, ...FILTROS },
      { n: 2, union: [{ sel: 'canvas', idx: 0, sube: 'p-card' }, { sel: 'canvas', idx: 1, sube: 'p-card' }] },
      { n: 3, sel: 'tr', texto: 'Total General', idx: 0 },
      { n: 3, sel: 'tr', texto: 'Total General', idx: 1 },
      { n: 4, sel: '[role=tab], .p-tab, button', texto: 'Variables Comparadas', min: 8 },
    ],
    alto: 1250,
  },
  {
    id: 'u-ejemplo-historico', ruta: 'sgp-historico',
    prep: async (page, h) => {
      await h.elegir(page, 0, 'Antioquia');
      await h.elegir(page, 1, 'Medell');
      await h.esperar(page, 2500);
      await page.locator('canvas').first().scrollIntoViewIfNeeded();
      await h.grafica(page, 0, { solo: ['Educación'], tooltip: { serie: 'Educación', indice: -1 } });
    },
    anotar: [
      { n: 1, ...FILTROS },
      { n: 2, global: '__leyenda' },
      { n: 3, global: '__tooltip' },
      { n: 4, sel: 'p-treetable tr', texto: 'Educación', idx: 0 },
    ],
  },
  {
    id: 'u-ejemplo-directas', ruta: 'sgr-recaudo-directas',
    prep: async (page, h) => {
      await h.elegir(page, 1, 'Meta');
      await h.elegir(page, 2, 'Puerto Gait');
      await h.clic(page, 'Aplicar');
      await h.esperar(page, 3000);
      await page.locator('button').filter({ hasText: /meses transcurridos/i }).first().click().catch(() => console.warn('   ⚠ sin botón «Ver meses transcurridos»'));
      await h.esperar(page, 1500);
    },
    anotar: [
      { n: 1, ...FILTROS },
      { n: 2, sel: '.toggle-meses-btn', idx: 0 },
      { n: 3, sel: '.graphics-section' },
      { n: 4, sel: '.table-section' },
    ],
    alto: 1300,
  },
  // ---------------------------------------------------------------- Ayuda
  {
    id: 'u-ayuda-faq', ruta: 'faq',
    anotar: [],
    incluir: [{ sel: 'app-faq' }],
    alto: 1000,
  },
];
