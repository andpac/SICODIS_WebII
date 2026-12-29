/**
 * Contenido del Manual de Usuario de SICODIS – Versión 4.
 * Base: Manual de Usuario v3 (sep-2026, Subdirección de Distribución de Recursos Territoriales),
 * actualizado con los módulos y el capítulo de Administración disponibles a diciembre de 2026.
 *
 * Patrón de cada módulo (heredado de la v3): «Sistema / Módulo» + propósito → captura anotada →
 * ELEMENTOS DEL MÓDULO (numerados, correspondientes a los números de la captura).
 */
const T = require('../lib/plantilla');
const { P, H1, H2, H3, VINETA, PASOS, NOTA, TABLA, FIGURA, ESPACIO, COLOR, anchoUtil, celda, tablaFija, runs, docx } = T;
const { Paragraph, TextRun, TableRow, AlignmentType, VerticalAlign, BorderStyle, ShadingType } = docx;

const HORIZONTAL = true;
const ANCHO = anchoUtil(HORIZONTAL); // ≈ 11880 DXA

// ---------------------------------------------------------------------------
// Helpers propios del manual de usuario
// ---------------------------------------------------------------------------
function insignia(n, color = COLOR.verde) {
  return new TextRun({ text: ` ${n} `, bold: true, color: 'FFFFFF', size: 18, shading: { fill: color, type: ShadingType.CLEAR, color: 'auto' } });
}

/** Líneas aproximadas que ocupa un elemento en la columna derecha (≈46 caracteres por línea a 9 pt). */
function lineasElemento(e) {
  const textos = (Array.isArray(e.texto) ? e.texto : [e.texto]).filter(Boolean);
  const lt = textos.reduce((a, t) => a + Math.ceil(t.replace(/\*\*|`/g, '').length / 46), 0);
  const li = (e.items || []).reduce((a, t) => a + Math.ceil(t.replace(/\*\*|`/g, '').length / 42), 0);
  return 1.6 + lt + li;
}

/** Agrupa elementos en tramos según la capacidad (líneas) de cada página. */
function repartir(elementos, capacidades) {
  const tramos = [[]];
  let usado = 2; // banda «ELEMENTOS DEL MÓDULO»
  elementos.forEach((e) => {
    const l = lineasElemento(e);
    const cap = capacidades[Math.min(tramos.length - 1, capacidades.length - 1)];
    if (!e.nota && usado + l > cap && tramos[tramos.length - 1].length) {
      tramos.push([]);
      usado = 2;
    }
    tramos[tramos.length - 1].push(e);
    usado += l;
  });
  return tramos;
}

/** Lista «ELEMENTOS DEL MÓDULO» (columna derecha). */
function elementosModulo(elementos, ancho, rotulo = 'ELEMENTOS DEL MÓDULO') {
  const hijos = [
    new Paragraph({
      alignment: AlignmentType.CENTER,
      shading: { fill: COLOR.ancla, type: ShadingType.CLEAR, color: 'auto' },
      spacing: { after: 140 },
      children: [new TextRun({ text: rotulo, bold: true, color: 'FFFFFF', size: 20 })],
    }),
  ];
  elementos.forEach((e, i) => {
    if (e.nota) {
      hijos.push(new Paragraph({
        spacing: { before: 160, after: 30 },
        border: { top: { style: BorderStyle.SINGLE, size: 4, color: 'B9D8C8', space: 6 } },
        children: [new TextRun({ text: 'Notas', bold: true, color: COLOR.tinta, size: 17 })],
      }));
      e.texto.forEach((t) => hijos.push(new Paragraph({ children: runs(t, { size: 16, italics: true }), spacing: { after: 30, line: 240 }, alignment: AlignmentType.JUSTIFIED })));
      return;
    }
    hijos.push(new Paragraph({
      keepNext: true,
      spacing: { before: i === 0 ? 0 : 140, after: 50 },
      children: [insignia(e.n ?? i + 1), new TextRun({ text: `  ${e.titulo}`, bold: true, color: COLOR.ancla, size: 20 })],
    }));
    (Array.isArray(e.texto) ? e.texto : [e.texto]).filter(Boolean).forEach((t) => hijos.push(new Paragraph({
      children: runs(t, { size: 18 }), spacing: { after: 40, line: 252 }, alignment: AlignmentType.JUSTIFIED,
    })));
    (e.items || []).forEach((it) => hijos.push(new Paragraph({
      children: runs(it, { size: 18 }), numbering: { reference: 'vinetas', level: 0 }, spacing: { after: 20, line: 252 },
    })));
  });
  return celda(hijos, ancho, { fondo: COLOR.verdeSuave, bordes: T.BORDES('CFE6DA'), margenes: { top: 140, bottom: 140, left: 200, right: 200 } });
}

/**
 * Ficha de módulo: encabezado «Sistema / Módulo», propósito, acceso, captura + elementos.
 * cfg: { sistema, titulo, proposito, menu, ruta, captura, leyenda, elementos[], notas[], pasos[], extra[] , salto }
 */
function modulo(cfg) {
  const bloques = [];
  bloques.push(H2(cfg.titulo, { salto: cfg.salto !== false }));
  bloques.push(P(cfg.proposito, { after: 80 }));
  if (cfg.menu) {
    bloques.push(new Paragraph({
      spacing: { after: 160 },
      children: [
        new TextRun({ text: 'Acceso: ', bold: true, color: COLOR.tinta, size: 18 }),
        new TextRun({ text: cfg.menu, size: 18 }),
        ...(cfg.ruta ? [new TextRun({ text: '   ·   Dirección: ', bold: true, color: COLOR.tinta, size: 18 }), new TextRun({ text: `sicodis.dnp.gov.co/${cfg.ruta}`, size: 18, color: COLOR.ancla })] : []),
      ],
    }));
  }
  const izq = Math.round(ANCHO * 0.56);
  const der = ANCHO - izq;
  // Reparte los elementos en «páginas» que quepan junto a la captura (como la v3):
  // la primera tiene menos espacio por el título y el propósito.
  const largoProp = cfg.proposito.length;
  const conNotas = cfg.notas && cfg.notas.length ? [...cfg.elementos, { nota: true, titulo: 'Notas', texto: cfg.notas }] : cfg.elementos;
  const tramos = repartir(conNotas, [29 - Math.ceil(largoProp / 130), 36]);
  let n = 0;
  tramos.forEach((tramo, k) => {
    const elementos = tramo.map((e) => (e.nota ? e : { ...e, n: e.n ?? (n += 1) }));
    if (k > 0) bloques.push(T.SUBT(`${cfg.titulo} (continuación)`, { salto: true }));
    const id = tramos.length > 1 ? `${cfg.captura}-${k + 1}` : cfg.captura;
    const leyenda = `${cfg.leyenda || `${cfg.sistema} / ${cfg.titulo}`}${tramos.length > 1 ? ` (${k + 1} de ${tramos.length})` : ''}`;
    registroCapturas.push({ id, ruta: cfg.ruta ?? null, titulo: cfg.titulo, parte: k + 1, partes: tramos.length, elementos: elementos.filter((e) => !e.nota).map((e) => ({ n: e.n, titulo: e.titulo })) });
    const altoMax = k === 0 ? 410 - Math.ceil(largoProp / 140) * 16 : 470;
    const figura = FIGURA(id, leyenda, izq - 200, { altoMaxPx: altoMax, altoPendiente: 5000 });
    bloques.push(tablaFija([
      new TableRow({
        cantSplit: true,
        children: [
          celda(figura, izq, { bordes: T.SIN_BORDES, margenes: { top: 0, bottom: 0, left: 0, right: 200 } }),
          elementosModulo(elementos, der, cfg.rotulo),
        ],
      }),
    ], [izq, der], { sinBordes: true }));
  });
  if (cfg.pasos && cfg.pasos.length) {
    bloques.push(T.SUBT('Paso a paso'));
    bloques.push(...PASOS(cfg.pasos));
  }
  (cfg.extra || []).forEach((b) => bloques.push(b));
  return bloques;
}

/** Portadilla de sistema (SGP / SGR / PGN / Administración / Ayuda). */
function portadilla(titulo, descripcion, submodulos, color) {
  const bloques = [H1(titulo), P(descripcion, { after: 200 })];
  const porFila = 3;
  const anchoC = Math.floor(ANCHO / porFila);
  const filas = [];
  for (let i = 0; i < submodulos.length; i += porFila) {
    const grupo = submodulos.slice(i, i + porFila);
    while (grupo.length < porFila) grupo.push(null);
    filas.push(new TableRow({
      children: grupo.map((s) => celda(s ? [
        new Paragraph({ spacing: { after: 40 }, children: [new TextRun({ text: s[0], bold: true, color: COLOR.ancla, size: 20 })] }),
        new Paragraph({ spacing: { after: 0 }, children: runs(s[1], { size: 17 }) }),
      ] : [new Paragraph({ children: [] })], anchoC, s ? {
        fondo: 'FFFFFF',
        bordes: { top: T.borde(COLOR.borde, 6), bottom: T.borde(COLOR.borde, 6), right: T.borde(COLOR.borde, 6), left: { style: BorderStyle.SINGLE, size: 30, color: color || COLOR.acento } },
        margenes: { top: 120, bottom: 120, left: 180, right: 140 },
      } : { bordes: T.SIN_BORDES })),
    }));
  }
  bloques.push(tablaFija(filas, Array(porFila).fill(anchoC)));
  return bloques;
}

// Elementos recurrentes
const FILTROS = (campos, extra = ['**Limpiar filtros:** restablece los valores iniciales de búsqueda.']) => ({
  titulo: 'Filtros de consulta',
  texto: 'Permite seleccionar los criterios de búsqueda. Puede filtrar la información por:',
  items: [...campos, ...extra],
});
const NOTAS_ACL = (texto = 'Contiene observaciones y precisiones técnicas relacionadas con la información presentada.') => ({ titulo: 'Notas aclaratorias', texto });
const COMPLEMENTARIA = { titulo: 'Información complementaria', texto: 'Accesos de apoyo para facilitar la interpretación de la información presentada:', items: ['**Diccionario:** definición de los conceptos del reporte.', '**Siglas:** significado de las abreviaturas utilizadas.'] };

// ---------------------------------------------------------------------------
// Contenido
// ---------------------------------------------------------------------------
const registroCapturas = [];
const contenido = [];
const add = (...b) => b.flat().forEach((x) => contenido.push(x));

// 1. INTRODUCCIÓN ------------------------------------------------------------
add(
  H1('Introducción'),
  H2('¡Bienvenido a SICODIS!', { salto: false }),
  P('El Sistema de Información y Consulta de Distribuciones de Recursos (SICODIS) es una herramienta desarrollada por el Departamento Nacional de Planeación (DNP) que facilita la consulta de la distribución de recursos de las principales fuentes de financiamiento territorial: el Sistema General de Participaciones (SGP), el Sistema General de Regalías (SGR) y el Presupuesto General de la Nación (PGN).'),
  P('Este manual explica cómo:'),
  VINETA('Navegar fácilmente por el sistema.'),
  VINETA('Consultar la distribución de recursos del Sistema General de Participaciones (SGP).'),
  VINETA('Consultar la distribución, el presupuesto y el recaudo del Sistema General de Regalías (SGR).'),
  VINETA('Consultar la regionalización del Presupuesto General de la Nación (PGN).'),
  VINETA('Usar los filtros y las gráficas, con ejemplos de comparación de datos.'),
  VINETA('Usar el Geovisor de recursos y el módulo de Ayuda.'),
  VINETA('Ingresar y operar los módulos de Administración (usuarios autorizados).'),
  H2('Objetivo'),
  P('El presente manual tiene como propósito orientar a los usuarios en el uso de SICODIS, proporcionando una guía sobre la navegación, la estructura y las funcionalidades disponibles en cada uno de los módulos.'),
  P('Asimismo, describe el proceso para consultar la información actual e histórica relacionada con la distribución de recursos del SGP, el SGR y la regionalización del PGN. **La consulta de información es pública: no requiere usuario ni clave.** Solo los módulos de Administración exigen inicio de sesión.'),
  H2('Alcance'),
  P('Este manual comprende la descripción de la estructura general de SICODIS, la navegación por la página principal y el funcionamiento de los módulos disponibles. En particular, incluye:'),
  VINETA('Descripción de la página principal y sus componentes.'),
  VINETA('Funcionamiento de los filtros y de las gráficas, ejemplos prácticos y guía de filtros representativos.'),
  VINETA('Uso del Geovisor de recursos.'),
  VINETA('Navegación por los módulos del SGP, del SGR y de regionalización del PGN.'),
  VINETA('Inicio de sesión y módulos de Administración: configuración, carga de insumos, parámetros y ejecución de la distribución del SGR, e Instrucción de Abono a Cuenta (IAC).'),
  VINETA('Uso del módulo de Ayuda y glosario de términos.'),
  H2('Público objetivo'),
  P('Este documento está dirigido a servidores públicos, entidades territoriales, organismos de control, ciudadanía y demás usuarios interesados en consultar la información publicada en SICODIS. El capítulo de Administración está dirigido a los funcionarios del DNP con perfil autorizado.'),
  H2('Requisitos y convenciones', { salto: true }),
  TABLA(['Aspecto', 'Detalle'], [
    ['Navegador', 'Versión reciente de Google Chrome, Microsoft Edge o Mozilla Firefox, con JavaScript habilitado.'],
    ['Resolución sugerida', '1366 × 768 píxeles o superior. El sitio se adapta a tabletas y teléfonos, aunque las tablas extensas se consultan mejor en computador.'],
    ['Descargas', 'Los reportes se descargan en formato Excel (.xlsx) o PDF. Se requiere un programa compatible para abrirlos.'],
    ['Cifras', 'Salvo que la nota del reporte indique otra cosa, las cifras se expresan en pesos corrientes, con punto (.) como separador de miles.'],
    ['Números en las capturas', 'Los círculos numerados de cada captura corresponden a los elementos descritos en el recuadro «ELEMENTOS DEL MÓDULO».'],
  ], [2600, ANCHO - 2600]),
);

// 2. ESTRUCTURA Y NAVEGACIÓN --------------------------------------------------
add(
  H1('Estructura general y navegación'),
  P('SICODIS está organizado en tres módulos temáticos que corresponden a las principales fuentes de financiamiento territorial. Adicionalmente, cuenta con el Geovisor de recursos, un módulo de Ayuda para la orientación de los usuarios y una sección de Administración para usuarios autorizados.'),
  H2('Estructura general', { salto: false }),
  TABLA(['Módulo', 'Contenido'], [
    ['SGP', 'Distribución de los recursos del Sistema General de Participaciones por vigencia, participación y entidad territorial.'],
    ['SGR', 'Distribución por bienio, recaudo, concepto de gasto, asignación y beneficiario del Sistema General de Regalías.'],
    ['PGN', 'Regionalización del Presupuesto General de la Nación de inversión por vigencia y territorio.'],
    ['Geovisor', 'Mapa interactivo con la información presupuestal y de recaudo por departamento y municipio.'],
    ['Ayuda', 'Preguntas frecuentes, guía rápida y manual de usuario.'],
    ['Administración', 'Configuración del sistema y procesos de distribución del SGR (requiere inicio de sesión).'],
  ], [2600, ANCHO - 2600]),
  H2('Flujo de navegación'),
  P('La consulta en SICODIS sigue cuatro pasos:'),
  ...PASOS([
    '**Página principal:** punto de partida con el resumen de las fuentes de financiación.',
    '**Selección del módulo:** desde el menú superior (SGP, SGR, PGN o Ayuda) o desde las tarjetas de la página principal.',
    '**Consulta de información:** aplique los filtros (vigencia o bienio, departamento, municipio, etc.) para ver tablas y gráficas.',
    '**Descarga de información:** exporte los resultados en Excel o PDF cuando el reporte lo permita.',
  ]),
);
add(modulo({
  sistema: 'Inicio', titulo: 'Página principal', captura: 'u-inicio-principal',
  proposito: 'Vista general de la página principal y de los módulos de SICODIS.',
  menu: 'Menú «Inicio»', ruta: '',
  elementos: [
    { titulo: 'Menú de navegación', texto: 'Desde esta barra se accede rápidamente a la información del SGP, el SGR, el PGN y a la opción de Ayuda. Los usuarios autenticados ven además el menú «Administración».' },
    { titulo: 'Banner de bienvenida', texto: 'Presenta el alcance de SICODIS y orienta al usuario sobre la información disponible.' },
    { titulo: 'Módulo SGP', texto: 'Reúne las principales consultas y reportes de esta fuente de financiación.', items: ['Documentos y anexos', 'Tablero comparativo', 'Detalle presupuestal', 'Resguardos indígenas', 'Variables certificadas'] },
    { titulo: 'Módulo SGR', texto: 'Reúne las principales consultas y reportes:', items: ['Recaudo directas', 'Recaudo mensual', 'Recaudo frente a presupuesto', 'Administración y Sistema de Seguimiento'] },
    { titulo: 'Módulo PGN', texto: 'Permite acceder a la información de la regionalización del PGN.' },
    { titulo: 'Tarjetas', texto: 'Presentan el presupuesto y el avance de la distribución por participación (SGP) y por concepto de gasto (SGR), con una gráfica comparativa del avance de cada fuente. Sus botones redirigen a la consulta detallada.' },
    { titulo: 'Bloques', texto: 'Reúnen contenidos destacados, novedades y recursos útiles. Cada bloque funciona como acceso rápido a información complementaria.' },
    { titulo: 'Footer (pie de página)', texto: 'Contiene la información institucional del DNP, los datos de contacto, las redes sociales, las políticas del sitio y el enlace al Mapa del sitio.' },
  ],
}));
add(modulo({
  sistema: 'Inicio', titulo: 'Elementos comunes de las consultas', captura: 'u-elementos-comunes', salto: true,
  proposito: 'La mayoría de los reportes de SICODIS comparten los mismos componentes. Conocerlos facilita el uso de cualquier módulo.',
  elementos: [
    { titulo: 'Encabezado del reporte', texto: 'Título del módulo, descripción breve y, cuando aplica, la fecha de actualización y la fecha de corte de la información.' },
    { titulo: 'Filtros en cascada', texto: 'Los filtros dependen unos de otros: al elegir un departamento se cargan sus municipios. La opción «Todos» muestra el consolidado.', items: ['**Aplicar:** ejecuta la consulta.', '**Limpiar:** restablece los valores iniciales.'] },
    { titulo: 'Tarjetas e indicadores', texto: 'Cifras resumen (presupuesto, recaudo, avance) y velocímetros que muestran el porcentaje de avance.' },
    { titulo: 'Gráficas', texto: 'Al pasar el cursor sobre una barra, línea o porción se muestra el valor exacto. Las leyendas permiten ocultar o mostrar series.' },
    { titulo: 'Tablas', texto: 'Algunas tablas son jerárquicas: use los botones de expandir (▸) y contraer (▾) para ver el detalle. Las barras de desplazamiento (scroll) permiten recorrer filas y columnas.' },
    { titulo: 'Descargas y notas', texto: 'El botón **Exportar / Descargar Excel** descarga la información consultada. Las notas aclaratorias explican el alcance y las fuentes de las cifras.' },
  ],
}));
add(
  H2('Banner de alertas'),
  P('Al ingresar al sitio puede aparecer una ventana emergente (banner) con información de interés, por ejemplo las **alertas de caja del SGR**, que presentan el panorama del recaudo frente a los proyectos aprobados y las acciones sugeridas a las entidades. El banner se cierra con el botón «Cerrar» o haciendo clic fuera de él; su frecuencia de aparición la define el administrador (ver el capítulo de Administración).'),
  ...FIGURA('u-banner-alertas', 'Banner de alertas de caja del SGR', Math.round(ANCHO * 0.6), { altoPendiente: 3600 }),
  H2('Mapa del sitio'),
  P('Disponible en el pie de página, el Mapa del sitio presenta en una sola vista todos los reportes de SICODIS agrupados por sistema (SGP, SGR, PGN) y las páginas generales (Inicio, Preguntas frecuentes, Herramientas y Geovisor). Cada nombre es un enlace directo al reporte.'),
);

// 3. GEOVISOR -----------------------------------------------------------------
// 3. USO DE FILTROS Y GRÁFICAS --------------------------------------------------
add(
  H1('Uso de filtros y gráficas'),
  P('Cómo funcionan los filtros y las gráficas de SICODIS, con una guía para escoger filtros representativos y ejemplos prácticos de comparación de datos.'),
  H2('Cómo funcionan los filtros', { salto: false }),
  P('Los filtros delimitan el periodo (vigencia, bienio o meses), el territorio (departamento, municipio o entidad) y, según el reporte, la fuente, el sector, el beneficiario o la asignación. Tarjetas, gráficas, tablas y descargas corresponden siempre a la combinación seleccionada.'),
  H3('Tipos de filtro'),
  TABLA(['Tipo', 'Cómo se usa', 'Dónde se encuentra'], [
    ['Lista desplegable', 'Haga clic en el campo y seleccione una opción; con la lista abierta, escriba las primeras letras para ubicarla.', 'Vigencia, bienio, departamento, municipio, fuente.'],
    ['Lista con buscador', 'Escriba parte del nombre en el cuadro de búsqueda; la lista muestra solo las coincidencias.', 'SGP Eficiencias (departamento y municipio) y Resguardos indígenas (resguardo).'],
    ['Selección múltiple', 'Marque las casillas de interés; la del encabezado marca o quita todas. El campo resume la selección («6 vigencias seleccionadas»).', 'SGP Histórico (vigencias) y SGR Administración y SSEC (asignaciones, conceptos).'],
    ['Rango de periodo', 'Indique el periodo inicial (Desde) y el final (Hasta).', 'SGR Recaudo mensual.'],
    ['Filtro obligatorio', 'Marcado con asterisco (*); sin él la consulta no se ejecuta.', 'SGP Ficha municipal.'],
  ], [2300, 5600, ANCHO - 7900]),
  H3('Filtros en cascada'),
  P('Los filtros territoriales dependen unos de otros: la lista de municipios solo se habilita y se carga después de elegir un departamento, y contiene únicamente los municipios de ese departamento. Si cambia el departamento, el municipio vuelve a «Todos». En los reportes comparativos la cascada se repite para cada entidad (Departamento 1 → Municipio 1, Departamento 2 → Municipio 2).'),
  VINETA('**«Todos»** muestra el consolidado del nivel superior: con departamento y municipio en «Todos», el reporte presenta el total nacional; con un departamento y municipio en «Todos», el total del departamento.'),
  VINETA('En algunos reportes la lista de municipios incluye la gobernación del departamento como primera opción, para consultar los recursos asignados al departamento como entidad.'),
  VINETA('**Limpiar filtros** restablece los valores iniciales del reporte (por lo general, la vigencia más reciente y el consolidado nacional).'),
  H3('Cuándo se actualiza la consulta'),
  P('Según el reporte, la información se actualiza en cuanto se cambia un filtro o solo cuando se confirma la selección con un botón:'),
  TABLA(['Comportamiento', 'Reportes'], [
    ['**Inmediato:** la página se actualiza al cambiar cualquier filtro.', 'SGP Resumen, Documentos y anexos, Detalle presupuestal e Histórico; SGR Resumen, Administración y SSEC y Comparativo.'],
    ['**Con botón Aplicar / Aplicar filtros:** puede ajustar varios filtros y luego confirmar.', 'SGP Tablero comparativo, Resguardos indígenas, Eficiencias y Ficha municipal; SGR Recaudo mensual, Recaudo directas, Recaudo frente a presupuesto, Plan de recursos y Plan bienal de caja; Geovisor (Aplicar filtro).'],
    ['**Con botón Actualizar.**', 'PGN Regionalización programación, Regionalización seguimiento e Inversión por sector, entidad y proyecto.'],
  ], [4300, ANCHO - 4300]),
  ESPACIO(100),
  NOTA(['En los reportes con botón **Aplicar**, si cambia un filtro y no confirma, la información en pantalla sigue correspondiendo a la consulta anterior. Verifique siempre que los valores de los filtros coincidan con lo que muestran las gráficas y tablas.', 'Revise la **fecha de actualización** y la **fecha de corte** que aparecen bajo el encabezado de cada reporte: indican hasta cuándo está cargada la información.'], ANCHO, 'importante'),
);
add(modulo({
  sistema: 'Filtros', titulo: 'Lista con buscador', captura: 'u-filtros-buscador',
  proposito: 'Las listas largas (departamentos, municipios o resguardos) incluyen un cuadro de búsqueda para encontrar rápidamente la opción deseada. El ejemplo corresponde al filtro Departamento de SGP Eficiencias.',
  elementos: [
    { titulo: 'Campo del filtro', texto: 'Haga clic sobre el campo para desplegar la lista de opciones.' },
    { titulo: 'Cuadro de búsqueda', texto: 'Escriba parte del nombre. En el ejemplo, al escribir «an» la lista se reduce a Antioquia, Atlántico, Casanare, Norte de Santander y San Andrés y Providencia.' },
    { titulo: 'Opciones filtradas', texto: 'Seleccione la opción con un clic. Para volver a ver todas las opciones, borre el texto del cuadro de búsqueda.' },
  ],
}));
add(modulo({
  sistema: 'Filtros', titulo: 'Selección múltiple', captura: 'u-filtros-multiple',
  proposito: 'Algunos filtros permiten escoger varias opciones a la vez, por ejemplo las vigencias que se comparan en SGP Histórico. La gráfica y la tabla muestran solo las opciones marcadas.',
  elementos: [
    { titulo: 'Resumen de la selección', texto: 'El campo indica cuántas opciones están marcadas (por ejemplo, «6 vigencias seleccionadas»). Haga clic para abrir la lista.' },
    { titulo: 'Encabezado de la lista', texto: 'La casilla del encabezado marca o desmarca todas las opciones; el cuadro de búsqueda filtra la lista.' },
    { titulo: 'Casillas por opción', texto: 'Marque o desmarque cada vigencia. Para comparar pocos años, deje marcados solo los de interés; para ver tendencias, marque un periodo continuo.' },
  ],
}));
add(
  H2('Interacción con las gráficas y tablas', { salto: true }),
  P('Las gráficas permiten consultar el dato exacto de cada barra o punto y ocultar series para enfocar el análisis.'),
  TABLA(['Acción', 'Cómo hacerlo', 'Para qué sirve'], [
    ['Ver el valor exacto', 'Pase el cursor sobre una barra, punto o porción (en pantallas táctiles, tóquela).', 'Un recuadro emergente muestra serie, periodo y valor; en gráficas apiladas, cada componente.'],
    ['Ocultar o mostrar una serie', 'Haga clic en su nombre en la leyenda: la serie desaparece y el nombre queda tachado; otro clic la muestra.', 'Aislar una participación o sector; el eje se ajusta a las series visibles.'],
    ['Etiquetas y velocímetros', 'Algunas gráficas muestran el valor sobre cada barra; los velocímetros, el porcentaje de avance frente al total.', 'Leer magnitudes y niveles de avance de un vistazo.'],
    ['Ver meses transcurridos', 'En SGR Recaudo directas, el botón alterna entre «Ver meses transcurridos» y «Ver todos los meses».', 'Limitar la gráfica al periodo con recaudo disponible.'],
    ['Navegar el mapa', 'En el Geovisor: rueda del mouse o botones + y − para acercar; arrastre para desplazarse; clic en un departamento para ver su detalle.', 'Explorar la información territorial.'],
  ], [2400, 4900, ANCHO - 7300]),
  ESPACIO(100),
  TABLA(['Acción en tablas', 'Cómo hacerlo'], [
    ['Expandir o contraer', 'Use el botón ▸ / ▾ de la fila para ver u ocultar el detalle (por ejemplo, las asignaciones de un concepto de gasto).'],
    ['Desplazarse y paginar', 'Use las barras de desplazamiento vertical y horizontal y, en tablas paginadas (Recaudo mensual, documentos de distribución), los controles de página.'],
  ], [2600, ANCHO - 2600]),
  ESPACIO(100),
  NOTA('**Exportar / Descargar Excel** descarga la consulta según los filtros aplicados. Ocultar series solo cambia la visualización: no altera filtros, tablas ni descargas, y al cambiar los filtros la gráfica vuelve a mostrar todas las series.', ANCHO, 'nota'),
);
add(modulo({
  sistema: 'Gráficas', titulo: 'Ocultar series y consultar valores', captura: 'u-grafica-leyenda',
  proposito: 'Ejemplo en la gráfica «Evolución histórica por participaciones» de SGP Histórico: se ocultó la participación de Educación para observar mejor las demás y se consultó el valor de 2026.',
  elementos: [
    { titulo: 'Leyenda', texto: 'Cada nombre corresponde a una serie. Al hacer clic sobre «Educación» la serie se oculta y su nombre aparece tachado; un nuevo clic la muestra otra vez.' },
    { titulo: 'Gráfica ajustada', texto: 'Al ocultar la serie de mayor valor, el eje vertical se ajusta y las demás participaciones (salud, agua potable, propósito general y asignaciones especiales) se aprecian con mayor detalle.' },
    { titulo: 'Valor emergente', texto: 'Al pasar el cursor sobre la barra de 2026 se muestra el valor de cada participación visible en esa vigencia.' },
  ],
}));
add(
  H2('Selección de filtros representativos', { salto: true }),
  P('La siguiente guía orienta sobre qué reporte consultar y qué filtros seleccionar según la pregunta que se quiera responder.'),
  TABLA(['Pregunta', 'Reporte', 'Filtros sugeridos'], [
    ['¿Cuánto asignó el SGP a mi municipio?', 'SGP / Documentos y anexos', 'Vigencia actual, departamento y municipio.'],
    ['¿Cuánto se le ha girado al municipio?', 'SGP / Detalle presupuestal', 'Vigencia, departamento y municipio.'],
    ['¿Cómo ha evolucionado su SGP?', 'SGP / Histórico', 'Vigencias continuas, departamento y municipio.'],
    ['¿Cómo se compara con otro municipio?', 'SGP / Tablero comparativo', 'Vigencia y dos municipios de categoría similar.'],
    ['¿Qué explica su asignación?', 'SGP / Ficha municipal', 'Departamento y municipio.'],
    ['¿Cuánto recibe un resguardo indígena?', 'SGP / Resguardos indígenas', 'Vigencia, departamento, municipio y resguardo.'],
    ['¿Cómo va el recaudo del SGR?', 'SGR / Recaudo frente a presupuesto', 'Bienio actual; «Todos» o la entidad de interés.'],
    ['¿Cómo va el recaudo de directas?', 'SGR / Recaudo directas', 'Bienio, departamento y municipio productor.'],
    ['¿Cuánto SGR se proyecta a diez años?', 'SGR / Plan de recursos', 'Periodo vigente, beneficiarios y departamento.'],
    ['¿Cómo se comparan dos entidades del SGR?', 'SGR / Comparativo', 'Bienio y dos entidades beneficiarias.'],
    ['¿Cuánta inversión del PGN se regionalizó?', 'PGN / Regionalización programación', 'Vigencia y departamento.'],
    ['¿Cuánto se ha comprometido del PGN?', 'PGN / Regionalización seguimiento', 'Vigencia, región o departamento.'],
    ['¿Cómo se distribuyen en el territorio?', 'Geovisor', 'Vigencia y fuentes de interés.'],
  ], [3700, 3700, ANCHO - 7400], { tam: 17 }),
  ESPACIO(100),
  NOTA([
    'Empiece por el consolidado nacional («Todos») y luego acote al departamento o municipio.',
    'Para comparar en el tiempo, use vigencias completas y, en SGP Histórico, los precios constantes.',
    'Para comparar entidades, elija municipios de categoría similar y revise las variables comparadas.',
  ], ANCHO, 'tip'),
);
add(modulo({
  sistema: 'Ejemplo', titulo: 'Ejemplo 1: comparar el SGP de dos municipios', captura: 'u-ejemplo-comparativo', rotulo: 'PASO A PASO',
  proposito: 'Se compara la distribución del SGP 2026 de Medellín (Antioquia) y Zipaquirá (Cundinamarca) en SGP / Tablero comparativo.',
  elementos: [
    { titulo: 'Seleccione los filtros', texto: 'Vigencia 2026; Departamento Antioquia y Municipio Medellín; Departamento 2 Cundinamarca y Municipio 2 Zipaquirá. Luego haga clic en **Aplicar**.' },
    { titulo: 'Compare la composición', texto: 'Las gráficas muestran la distribución por concepto de cada municipio. Fíjese en la proporción entre conceptos más que en el monto, porque las escalas de los ejes son distintas.' },
    { titulo: 'Lea la fila Total General', texto: 'Muestra el total de cada vigencia y la variación en pesos y en porcentaje frente a la vigencia anterior. Así se compara el ritmo de crecimiento de los dos municipios aunque sus montos sean muy diferentes.' },
    { titulo: 'Revise las variables', texto: 'La pestaña **Variables comparadas** presenta las variables de distribución (población, pobreza, matrícula, entre otras) que ayudan a explicar las diferencias.' },
  ],
}));
add(modulo({
  sistema: 'Ejemplo', titulo: 'Ejemplo 2: aislar una participación en el histórico', captura: 'u-ejemplo-historico', rotulo: 'PASO A PASO',
  proposito: 'Se analiza la evolución de la participación para Educación de Medellín en SGP / Histórico, ocultando las demás participaciones de la gráfica.',
  elementos: [
    { titulo: 'Seleccione los filtros', texto: 'Mantenga las vigencias de interés en el selector múltiple y escoja Departamento Antioquia y Municipio Medellín. La consulta se actualiza de inmediato.' },
    { titulo: 'Oculte las demás series', texto: 'En la leyenda, haga clic sobre Salud, Agua Potable, Propósito General y Asignaciones Especiales. Quedan tachadas y la gráfica muestra solo Educación.' },
    { titulo: 'Consulte el valor', texto: 'Pase el cursor sobre la barra de la vigencia de interés para ver el valor exacto.' },
    { titulo: 'Confirme en la tabla', texto: 'La fila Educación de la tabla presenta los mismos valores por vigencia, que se pueden descargar en Excel.' },
  ],
}));
add(modulo({
  sistema: 'Ejemplo', titulo: 'Ejemplo 3: recaudo de asignaciones directas frente al PBC', captura: 'u-ejemplo-directas', rotulo: 'PASO A PASO',
  proposito: 'Se revisa el recaudo de asignaciones directas de Puerto Gaitán (Meta), municipio productor de hidrocarburos, frente a lo proyectado en el Plan Bienal de Caja, en SGR / Recaudo directas.',
  elementos: [
    { titulo: 'Seleccione los filtros', texto: 'Bienio 2025 - 2026, Departamento Meta y Municipio Puerto Gaitán; haga clic en **Aplicar filtros**.' },
    { titulo: 'Limite el periodo', texto: 'Use **Ver meses transcurridos** para ver solo los meses con recaudo; el botón cambia a «Ver todos los meses» para volver a la vista completa.' },
    { titulo: 'Compare recaudo y PBC', texto: 'Cada gráfica (minería e hidrocarburos) muestra la línea del PBC frente a la del recaudo. Un recaudo por debajo de la proyección indica menores ingresos que los previstos; en el ejemplo, el municipio recibe recursos principalmente por hidrocarburos.' },
    { titulo: 'Revise el detalle mensual', texto: 'La tabla presenta, mes a mes, el PBC y el recaudo por sector para el 20 % de asignaciones directas y el 5 % de asignaciones directas anticipadas; descárguela con **Descargar Excel**.' },
  ],
}));

// 4. GEOVISOR ----------------------------------------------------------------
add(H1('Geovisor de recursos'));
add(modulo({
  sistema: 'Geovisor', titulo: 'Geovisor de recursos', captura: 'u-geovisor', salto: false,
  proposito: 'Mapa interactivo de Colombia para consultar y comparar la información presupuestal y de recaudo del SGR, la distribución del SGP y la regionalización del PGN por departamento y municipio.',
  menu: 'Página principal → Geovisor de recursos', ruta: 'mapa-recursos',
  elementos: [
    { titulo: 'Panel de consulta', texto: 'Permite seleccionar los criterios del mapa:', items: ['**Vigencia**', '**Consulta especial** (por ejemplo, Resguardos indígenas)', '**Visualización** del indicador a representar', '**Aplicar filtro / Limpiar filtro**'] },
    { titulo: 'Árbol de asignaciones', texto: 'Lista desplegable con casillas de verificación para seleccionar una o varias fuentes y asignaciones (SGR, SGP, PGN). El mapa y los totales se recalculan con la selección.' },
    { titulo: 'Mapa', texto: 'Los colores representan el valor de los recursos (de menor a mayor) y los círculos son proporcionales al valor. Haga clic en un departamento para ver su detalle municipal. El control de **opacidad** ajusta la transparencia de las capas.' },
    { titulo: 'Tarjetas de cobertura', texto: 'Cifras en miles de millones de pesos: presupuesto total, presupuesto corriente y otros, recaudo, distribución, compromisos y obligaciones, según la fuente.' },
    { titulo: 'Panel de detalle', texto: 'Al seleccionar un territorio muestra la composición por sistema mediante gráficas de dona y, para un municipio, una ventana emergente con las asignaciones seleccionadas.' },
    { titulo: 'Herramientas del mapa', texto: 'Botones de Inicio (vista nacional), Mi ubicación, Ayuda / Manual de usuario y Volver al nivel departamental.' },
  ],
  notas: [
    'El PGN se regionaliza a nivel departamental; al consultar un municipio se muestra «Sin información a nivel de municipio» (N/A).',
    'Las cifras del Geovisor se expresan en miles de millones de pesos.',
  ],
}));

// 4. SGP ----------------------------------------------------------------------
add(portadilla('Sistema General de Participaciones (SGP)',
  'Consulta la distribución de los recursos del SGP por vigencia, participación y entidad territorial. El menú SGP agrupa los siguientes reportes y descargas:',
  [
    ['Resumen', 'Estado general de la distribución por participación.'],
    ['Documentos y anexos', 'Distribuciones desde 2002 con sus documentos de soporte.'],
    ['Detalle presupuestal', 'Última doceava de la vigencia anterior más once doceavas.'],
    ['Tablero comparativo', 'Comparación entre dos entidades territoriales.'],
    ['Resguardos indígenas', 'Asignación Especial para Resguardos Indígenas (AESGPRI).'],
    ['Variables certificadas', 'Descarga de la información base para la distribución.'],
    ['Histórico', 'Distribuciones desde 2002 en precios corrientes y constantes.'],
    ['Eficiencias', 'Indicadores de eficiencia fiscal y administrativa de propósito general.'],
    ['Ficha municipal', 'Ficha descargable en PDF con el resumen del SGP del municipio.'],
    ['Proyecciones', 'Herramienta de simulación de escenarios de programación.'],
    ['Situado Fiscal', 'Consulta histórica 1994–2001 (sitio externo).'],
  ], '2E8B57'));
add(modulo({
  sistema: 'SGP', titulo: 'Resumen', captura: 'u-sgp-resumen',
  proposito: 'Presenta el estado general de la distribución de los recursos del SGP por participación para la vigencia seleccionada.',
  menu: 'SGP → Resumen', ruta: 'sgp-inicio',
  elementos: [
    { titulo: 'Detalle de la distribución', texto: 'Muestra el detalle de la distribución presupuestal:', items: ['Concepto de distribución', 'Presupuesto asignado', 'Valor distribuido', 'Recursos pendientes por distribuir', 'Estado de avance porcentual'] },
    { titulo: 'Notas', texto: 'Observaciones y precisiones relacionadas con la información de la tabla resumen. Los indicadores visuales permiten identificar el porcentaje de distribución de cada participación.' },
    { titulo: 'Accesos a los reportes', texto: 'Tarjetas que redirigen a Documentos y anexos, Detalle presupuestal, Tablero comparativo, Resguardos indígenas, Variables certificadas, Histórico, Proyecciones y Eficiencias de propósito general.' },
  ],
}));
add(modulo({
  sistema: 'SGP', titulo: 'Documentos y anexos', captura: 'u-sgp-documentos-anexos',
  proposito: 'Permite consultar la información detallada por entidad territorial de las distribuciones del SGP desde el año 2002 hasta la fecha, incluyendo los documentos y anexos que respaldan la asignación de los recursos en cada vigencia.',
  menu: 'SGP → Documentos y anexos', ruta: 'sgp-documentos-anexos',
  elementos: [
    FILTROS(['Vigencia', 'Departamento', 'Municipio']),
    { titulo: 'Distribución del presupuesto', texto: 'Presenta de manera gráfica y tabular la distribución de los recursos del SGP para la vigencia seleccionada:', items: ['Valores distribuidos por participación', 'Comparativo gráfico de la distribución'] },
    { titulo: 'Notas aclaratorias', texto: 'Observaciones y precisiones técnicas relacionadas con la distribución. Incluye el botón para **descargar en Excel** la información consultada.' },
    { titulo: 'Documentos de distribución', texto: 'Pone a disposición para descarga los documentos asociados a las distribuciones realizadas en la vigencia seleccionada.' },
  ],
}));
add(modulo({
  sistema: 'SGP', titulo: 'Detalle presupuestal', captura: 'u-sgp-detalle-presupuestal',
  proposito: 'Presenta los recursos asignados por entidad territorial, desagregados en la última doceava de la vigencia anterior más las once doceavas de la vigencia (excepto educación, que corresponde a doce doceavas). Corresponde a los recursos efectivamente girados por los ministerios competentes e incorporados en los presupuestos de las entidades territoriales.',
  menu: 'SGP → Detalle presupuestal', ruta: 'sgp-detalle-presupuestal',
  elementos: [
    FILTROS(['Vigencia', 'Departamento', 'Municipio']),
    { titulo: 'Distribución del presupuesto', texto: 'Total de la distribución presupuestal discriminada por última doceava de la vigencia anterior, once doceavas de la vigencia y total asignado.' },
    { titulo: 'Asignación SGP', texto: 'Detalle de la asignación de recursos por participación con la misma discriminación. Cada concepto cuenta con una lista desplegable donde se desagrega cada criterio.' },
    NOTAS_ACL('Observaciones y precisiones técnicas relacionadas con la distribución presentada. Incluye el botón para **descargar en Excel** la información consultada.'),
  ],
}));
add(modulo({
  sistema: 'SGP', titulo: 'Tablero comparativo', captura: 'u-sgp-tablero-comparativo',
  proposito: 'Facilita el análisis comparativo de la distribución del SGP entre una o dos entidades territoriales en la vigencia seleccionada frente a la vigencia anterior.',
  menu: 'SGP → Tablero comparativo', ruta: 'sgp-comparativa',
  elementos: [
    FILTROS(['Vigencia', 'Departamento 1 y Municipio 1', 'Departamento 2 y Municipio 2'], ['**Aplicar:** ejecuta la consulta con los filtros seleccionados.', '**Limpiar:** restablece los valores iniciales.']),
    { titulo: 'Comparativo gráfico', texto: 'Dos tarjetas con gráficas de barras que muestran la distribución por conceptos principales para cada entidad seleccionada.' },
    { titulo: 'Comparativo histórico', texto: 'Cambios en los recursos distribuidos entre vigencias para cada participación:', items: ['Valor distribuido por vigencia', 'Variación en valores absolutos', 'Variación porcentual'] },
    { titulo: 'Variables comparadas', texto: 'Variables certificadas de distribución de cada entidad (población, pobreza, matrícula, entre otras) para las dos vigencias, con su variación. Cuando una variable no tiene dato se muestra «Sin dato».' },
  ],
}));
add(modulo({
  sistema: 'SGP', titulo: 'Resguardos indígenas', captura: 'u-sgp-resguardos',
  proposito: 'Consulta de la Asignación Especial del SGP para Resguardos Indígenas (AESGPRI), desagregada por entidad territorial, resguardo y población certificada por el DANE.',
  menu: 'SGP → Resguardos indígenas', ruta: 'sgp-resguardos',
  elementos: [
    FILTROS(['Vigencia', 'Departamento', 'Municipio', 'Resguardo indígena'], ['**Aplicar / Limpiar**']),
    { titulo: 'Resultados de la consulta', texto: 'Presupuesto distribuido para la vigencia seleccionada y gráfica de barras de las **últimas tres vigencias**.' },
    { titulo: 'Población certificada', texto: 'Personas certificadas por el DANE como residentes en los resguardos, por vigencia.' },
    { titulo: 'Comparativo últimas dos vigencias', texto: 'Presupuesto y población de las dos últimas vigencias con su variación en pesos y en porcentaje; los aumentos se indican con ▲ (verde) y las disminuciones con ▼ (rojo).' },
    { titulo: 'Indicadores nacionales', texto: 'Resguardos con población certificada y población indígena resguardada a nivel nacional.' },
    { titulo: 'Descargas y enlaces', texto: 'Botones **Descargar histórico nacional**, **Exportar consulta** y **Detalle antes de 2015** (anexo CONPES), además de enlaces de interés.' },
  ],
  notas: ['Cifras en pesos corrientes. No incluye comunidades no resguardadas, parcialidades, reservas ni territorios de ocupación ancestral.'],
}));
add(
  H2('Variables certificadas', { salto: true }),
  P('Permite descargar en Excel la información certificada que sirve de base para la distribución del SGP. Al seleccionar **SGP → Variables certificadas** el archivo se descarga directamente.'),
  H2('Proyecciones'),
  P('Al seleccionar **SGP → Proyecciones** se descarga la herramienta en Excel para la simulación de escenarios de programación de recursos del SGP de la vigencia.'),
  H2('Situado Fiscal'),
  P('El submenú **SGP → Situado Fiscal** abre en una pestaña nueva las consultas históricas del periodo 1994–2001 (Resumen e Histórico por entidad y fuente), alojadas en el sitio de reportes anterior de SICODIS.'),
);
add(modulo({
  sistema: 'SGP', titulo: 'Histórico', captura: 'u-sgp-historico',
  proposito: 'Presenta las distribuciones del SGP realizadas desde la vigencia 2002 hasta la vigencia actual, desagregadas por entidad territorial y concepto.',
  menu: 'SGP → Histórico', ruta: 'sgp-historico',
  elementos: [
    FILTROS(['Vigencias', 'Departamento', 'Municipio']),
    { titulo: 'Evolución histórica por participación – tabla', texto: 'Valores distribuidos en cada vigencia por participación, con scroll vertical y botón de descarga.' },
    { titulo: 'Evolución histórica por participación – gráfica', texto: 'Distribución presupuestal histórica desagregada por participación, según las vigencias seleccionadas.' },
    { titulo: 'Evolución histórica del SGP – precios corrientes y constantes', texto: 'Gráficas que combinan barras y línea para analizar la distribución por año, la variación anual y la tendencia de crecimiento del SGP.' },
    NOTAS_ACL(),
  ],
}));
add(modulo({
  sistema: 'SGP', titulo: 'Eficiencias de propósito general', captura: 'u-sgp-eficiencias',
  proposito: 'Consulta de los indicadores de eficiencia fiscal y eficiencia administrativa que intervienen en la distribución de la participación de Propósito General.',
  menu: 'SGP → Eficiencias', ruta: 'sgp-eficiencias',
  elementos: [
    FILTROS(['Vigencia', 'Departamento', 'Municipio'], ['**Aplicar / Limpiar**']),
    { titulo: 'Eficiencia fiscal', texto: 'Crecimiento promedio de los ingresos tributarios per cápita: año refrendado, ingresos, población, per cápita y crecimiento, para ambas vigencias (rezago de dos años; miles de pesos).' },
    { titulo: 'Eficiencia administrativa', texto: 'Incentivo por cumplir los límites de gasto de la Ley 617 de 2000: año certificado, ICLD, gastos de funcionamiento (GF), razón GF/ICLD y holgura. «N/C»: no certificado por la Contraloría.' },
    { titulo: 'Once doceavas', texto: 'Variables y valores de la distribución por las bolsas del 17 % y del 83 %.' },
  ],
}));
add(modulo({
  sistema: 'SGP', titulo: 'Ficha municipal', captura: 'u-sgp-ficha',
  proposito: 'Genera una ficha con el resumen del SGP del municipio: datos generales, recursos asignados, variación y los factores que determinaron la asignación de cada participación. La ficha se puede descargar en PDF.',
  menu: 'SGP → Ficha municipal', ruta: 'sgp-ficha',
  elementos: [
    FILTROS(['Departamento (obligatorio)', 'Municipio (obligatorio)'], ['**Aplicar / Limpiar**']),
    { titulo: 'Datos generales', texto: 'Código DANE, población, pobreza (NBI) y total de recursos del SGP en millones de pesos con su variación frente a la vigencia anterior.' },
    { titulo: 'Participación para educación', texto: 'Asignación por prestación de servicios y calidad (gratuidad y matrícula oficial) y explicación de los factores que determinaron la variación.' },
    { titulo: 'Demás participaciones', texto: 'Secciones equivalentes para salud, agua potable, propósito general y asignaciones especiales.' },
    { titulo: 'Descarga en PDF', texto: 'Genera el documento PDF de la ficha para compartir o imprimir.' },
  ],
}));

// 5. SGR ----------------------------------------------------------------------
add(portadilla('Sistema General de Regalías (SGR)',
  'Consulta la distribución del presupuesto y el recaudo por asignación, beneficiario y concepto de gasto (inversión, ahorro, administración). El menú SGR agrupa los siguientes reportes:',
  [
    ['Resumen', 'Presupuesto, recaudo y avance por concepto de gasto.'],
    ['Recaudo mensual', 'Recaudo efectivo mensual por bienio.'],
    ['Recaudo directas', 'Asignaciones directas frente al Plan Bienal de Caja.'],
    ['Recaudo frente a presupuesto', 'Avance del recaudo frente al presupuesto del bienio.'],
    ['Administración y SSEC', 'Funcionamiento, fiscalización y Sistema de Seguimiento, Evaluación y Control.'],
    ['Plan de recursos', 'Proyección a diez años por asignación y beneficiario.'],
    ['Plan bienal de caja', 'Proyección mensual durante el bienio.'],
    ['Comparativo', 'Comparación entre dos entidades beneficiarias.'],
  ], 'E0A800'));
add(modulo({
  sistema: 'SGR', titulo: 'Resumen', captura: 'u-sgr-resumen',
  proposito: 'Permite consultar el resumen de la distribución del presupuesto y el recaudo de los recursos del SGR, así como acceder a las herramientas disponibles para su análisis y consulta detallada.',
  menu: 'SGR → Resumen', ruta: 'sgr-inicio',
  elementos: [
    { titulo: 'Resumen de la distribución', texto: 'Presupuesto, recaudo y porcentaje de avance desagregado por concepto de gasto. La tabla permite:', items: ['Seleccionar la vigencia de consulta.', 'Consultar el recaudo de inversión, ahorro, administración y los ingresos que superan el presupuesto (recaudo no aforado).', 'Visualizar el total consolidado.'] },
    NOTAS_ACL('Precisiones técnicas sobre la información, junto con la fecha de actualización y la fecha de corte de recaudo.'),
    { titulo: 'Herramientas y recursos', texto: 'Accesos directos a Plan de recursos, Plan bienal de caja, Recaudo mensual, Recaudo directas, Recaudo frente a presupuesto, Administración y SSEC, Comparativo y Geovisor.' },
  ],
}));
add(modulo({
  sistema: 'SGR', titulo: 'Recaudo mensual', captura: 'u-sgr-recaudo-mensual',
  proposito: 'Consulta del recaudo mensual efectivo del SGR por bienio, frente a la proyección del Plan Bienal de Caja (PBC).',
  menu: 'SGR → Recaudo mensual', ruta: 'sgr-recaudo-mensual',
  elementos: [
    { titulo: 'Selector del tipo de consulta', texto: 'Permite alternar entre:', items: ['**Sector:** proyección frente al recaudo efectivo de minería e hidrocarburos.', '**Recaudo:** distribución del recaudo por inversión, ahorro y administración, por tipo de ingreso (corriente y otros) y mes.'] },
    FILTROS(['Periodo desde', 'Periodo hasta'], ['**Limpiar:** restablece los valores iniciales.']),
    COMPLEMENTARIA,
    { titulo: 'Gráficas de recaudo y PBC', texto: 'Por sector (minería, hidrocarburos), recaudo de los últimos cinco meses frente al PBC: comportamiento del recaudo efectivo frente al proyectado, comparación entre periodos y variación por sector.' },
    { titulo: 'Comparativo de recaudo y PBC', texto: 'Tabla con el mes de recaudo, el PBC y el recaudo efectivo por minería, hidrocarburos y total, y la variación porcentual. Incluye scroll y descarga en Excel.' },
    NOTAS_ACL(),
  ],
  notas: ['En la vista **Recaudo** se presentan además las gráficas del PBC frente al recaudo por concepto de gasto y la tabla de comportamiento del recaudo (inversión, ahorro, administración y SSEC, no aforado y total).'],
}));
add(modulo({
  sistema: 'SGR', titulo: 'Recaudo directas', captura: 'u-sgr-recaudo-directas',
  proposito: 'Consulta del recaudo efectivo de las asignaciones directas frente a la proyección del Plan Bienal de Caja (PBC).',
  menu: 'SGR → Recaudo directas', ruta: 'sgr-recaudo-directas',
  elementos: [
    FILTROS(['Bienio', 'Departamento', 'Municipio']),
    COMPLEMENTARIA,
    { titulo: 'Comparativo de recaudo frente al PBC', texto: 'Gráficas del PBC frente al recaudo efectivo de asignaciones directas por minería e hidrocarburos (las entidades pueden recibir recursos de los dos sectores o de uno solo). La opción **«Ver meses transcurridos»** ajusta la visualización al periodo con recaudo disponible.' },
    { titulo: 'Detalle mensual', texto: 'Recaudo de las asignaciones directas por sector frente a la proyección mensual del PBC según el avance del bienio. Incluye scroll y botón de descarga.' },
    NOTAS_ACL('Precisiones técnicas; por ejemplo, la información de recaudo solo se visualiza hasta la apropiación presupuestal.'),
  ],
}));
add(modulo({
  sistema: 'SGR', titulo: 'Recaudo frente a presupuesto', captura: 'u-sgr-presupuesto-recaudo',
  proposito: 'Consulta del avance del recaudo frente al presupuesto del SGR por asignación y por concepto de gasto (inversión, ahorro y administración) para el bienio seleccionado.',
  menu: 'SGR → Recaudo frente a presupuesto', ruta: 'sgr-presupuesto-y-recaudo',
  elementos: [
    FILTROS(['Bienio', 'Departamento', 'Municipio'], ['**Aplicar:** genera la consulta.', '**Limpiar:** restablece los valores iniciales.']),
    COMPLEMENTARIA,
    { titulo: 'Resumen de presupuesto y recaudo', texto: 'Tarjetas con cifras agregadas, velocímetros del avance del recaudo de ingresos corrientes y de otros ingresos frente al presupuesto, y gráfica de barras del avance.' },
    { titulo: 'Detalle presupuesto frente a recaudo', texto: 'Tabla organizada por concepto de gasto, con ingresos corrientes y otros ingresos.', items: ['**Expandir / contraer:** detalle de las asignaciones.', '**Scroll vertical:** recorre todos los registros.', '**Exportar Excel:** descarga la consulta.', '**Informes de recaudo:** acceso a los informes detallados del recaudo del SGR.'] },
    NOTAS_ACL(),
  ],
}));
add(modulo({
  sistema: 'SGR', titulo: 'Administración y Sistema de Seguimiento (SSEC)', captura: 'u-sgr-funcionamiento',
  proposito: 'Consulta de la distribución, ejecución, recaudo y saldos indicativos de cada entidad beneficiaria de recursos de funcionamiento, fiscalización y del Sistema de Seguimiento, Evaluación y Control (SSEC) del SGR.',
  menu: 'SGR → Administración y Sistema de Seguimiento (SSEC)', ruta: 'reporte-funcionamiento',
  elementos: [
    FILTROS(['Bienio', 'Asignaciones', 'Conceptos']),
    COMPLEMENTARIA,
    { titulo: 'Presupuesto', texto: 'Presupuesto asignado, disponibilidad inicial, recursos bloqueados y presupuesto disponible, con un velocímetro del porcentaje de ejecución (comprometido frente al restante).' },
    { titulo: 'Ejecución presupuestal', texto: 'CDP, compromisos, pagos, saldo por comprometer y saldo sin afectación, con gráfica comparativa.' },
    { titulo: 'Situación de caja', texto: 'Disponibilidad inicial, recaudo total, caja total y caja disponible, con gráfica de pagos frente a caja disponible.' },
    { titulo: 'Avance del recaudo de ingresos corrientes', texto: 'Porcentaje de avance del recaudo acumulado frente al presupuesto corriente del bienio.' },
    { titulo: 'Opciones de descarga', texto: 'Archivos de gestión financiera, recaudo e informe trimestral de gestión financiera (último informe; el histórico y el resumen redirigen a la página web del DNP).' },
  ],
}));
add(modulo({
  sistema: 'SGR', titulo: 'Plan de recursos', captura: 'u-sgr-plan-recursos',
  proposito: 'Permite consultar la proyección de los recursos del SGR en un horizonte de diez años, por asignación y beneficiario.',
  menu: 'SGR → Plan de recursos', ruta: 'sgr-plan-recursos',
  elementos: [
    FILTROS(['Vigencia: periodo de diez años de la proyección elaborada durante la programación presupuestal', 'Beneficiarios (por defecto «Todos»)', 'Departamento'], ['**Aplicar:** establece los valores de búsqueda.', '**Limpiar:** restablece los valores iniciales.']),
    COMPLEMENTARIA,
    { titulo: 'Gráfica del plan de recursos', texto: 'Proyecciones para el periodo seleccionado que permiten comparar las asignaciones del SGR. Las asignaciones sin recursos para la entidad no se grafican.' },
    { titulo: 'Tabla del plan de recursos', texto: 'Recursos proyectados para cada año por concepto de distribución (inversión, ahorro y administración), con scroll y botón **Descargar Excel**.' },
    NOTAS_ACL('Precisiones técnicas, incluida la norma que sustenta el plan, que cambia según el bienio consultado.'),
  ],
}));
add(modulo({
  sistema: 'SGR', titulo: 'Plan bienal de caja', captura: 'u-sgr-plan-bienal-caja',
  proposito: 'Permite consultar la proyección mensual de los recursos del SGR por asignación y beneficiario durante el bienio.',
  menu: 'SGR → Plan bienal de caja', ruta: 'sgr-plan-bienal-de-caja',
  elementos: [
    FILTROS(['Vigencia (bienio)', 'Beneficiarios', 'Departamento'], ['**Aplicar:** establece los valores de búsqueda.', '**Limpiar:** restablece los valores iniciales.']),
    COMPLEMENTARIA,
    { titulo: 'Gráfica del plan bienal de caja', texto: 'Comportamiento estimado por mes del total de los recursos durante el bienio seleccionado.' },
    { titulo: 'Tabla del plan bienal de caja', texto: 'Recursos proyectados para cada mes por concepto de gasto (inversión, ahorro y administración), con scroll y botón **Descargar Excel**.' },
    NOTAS_ACL('Precisiones técnicas, incluida la norma que sustenta el plan según el bienio.'),
  ],
}));
add(modulo({
  sistema: 'SGR', titulo: 'Comparativo', captura: 'u-sgr-comparativo',
  proposito: 'Permite comparar la información presupuestal y de recaudo entre dos entidades territoriales beneficiarias del SGR para el bienio seleccionado.',
  menu: 'SGR → Comparativo', ruta: 'sgr-comparativo',
  elementos: [
    FILTROS(['**Bienio:** periodo presupuestal', '**Departamento y Entidad:** primera entidad', '**Departamento 2 y Entidad 2:** entidad objeto de comparación']),
    { titulo: 'Información complementaria', texto: 'Diccionario (aclara, entre otros, qué son los ingresos corrientes y otros ingresos) y Siglas.' },
    { titulo: 'Resultados de la consulta', texto: 'Gráficas comparativas:', items: ['**Avance del recaudo frente al presupuesto del bienio:** asignaciones directas, inversión local y FONPET.', '**Detalle de inversión de ingresos corrientes:** gráficos de dona del presupuesto y el recaudo.'] },
    { titulo: 'Tablas individuales', texto: 'Información de cada entidad de manera independiente.' },
    { titulo: 'Tablas consolidadas', texto: 'Información de las dos entidades en una misma tabla, con expansión de conceptos, barras de desplazamiento y **Descargar Excel**.' },
  ],
}));

// 6. PGN ----------------------------------------------------------------------
add(portadilla('Presupuesto General de la Nación (PGN)',
  'Consulta la programación y la ejecución regionalizada del PGN de inversión por vigencia y territorio. El menú PGN agrupa:',
  [
    ['Regionalización programación', 'Distribución regionalizada del presupuesto de inversión.'],
    ['Regionalización seguimiento', 'Ejecución regionalizada: compromisos, obligaciones y pagos.'],
    ['Inversión por sector, entidad y proyecto', 'Ejecución regionalizada por programa, proyecto y fuente.'],
  ], '7B4FB3'));
add(modulo({
  sistema: 'PGN', titulo: 'Regionalización presupuesto – programación', captura: 'u-pgn-programacion',
  proposito: 'Visualización y consulta de la regionalización del presupuesto de inversión del PGN.',
  menu: 'PGN → Regionalización Programación', ruta: 'pgn-regionalizacion',
  elementos: [
    FILTROS(['Vigencia', 'Periodo', 'Departamento', 'Fuente'], ['**Actualizar:** ejecuta la consulta.', '**Limpiar filtros:** restablece los valores iniciales.']),
    { titulo: 'Resumen de distribución', texto: 'Panel gráfico con la participación regionalizada, la participación nacional, los recursos por regionalizar, el total del presupuesto y el porcentaje de cada categoría.' },
    { titulo: 'Distribución por departamento', texto: 'Tabla con departamento, valor asignado y valor per cápita, y botón **Exportar Excel**.' },
  ],
}));
add(modulo({
  sistema: 'PGN', titulo: 'Regionalización presupuesto – seguimiento', captura: 'u-pgn-seguimiento',
  proposito: 'Visualización y consulta de la ejecución regionalizada del presupuesto de inversión del PGN.',
  menu: 'PGN → Regionalización Seguimiento', ruta: 'pgn-seguimiento',
  elementos: [
    FILTROS(['Vigencia: hasta 2024 la información tiene corte a diciembre; desde 2025 es mensual', 'Región', 'Departamento', 'Fuente'], ['**Actualizar / Limpiar filtros**']),
    { titulo: 'Resumen de distribución', texto: 'Compromisos, obligaciones, pagos y total de la apropiación vigente.' },
    { titulo: 'Distribución por departamento', texto: 'Apropiación vigente, compromisos, obligaciones y pagos por región o entidad territorial, con **Exportar Excel**.' },
  ],
}));
add(modulo({
  sistema: 'PGN', titulo: 'Inversión por programa, proyecto y fuente', captura: 'u-pgn-inversion-sector',
  proposito: 'Visualización y consulta de la ejecución regionalizada del PGN por sector, entidad, programa, proyecto y fuente.',
  menu: 'PGN → Inversión por sector, entidad y proyecto', ruta: 'pgn-inversion-por-sector',
  elementos: [
    FILTROS(['Vigencia (hasta 2024 con corte a diciembre; desde 2025, mensual)', 'Sector', 'Entidad', 'Proyecto', 'Fuente'], ['**Actualizar / Limpiar filtros**']),
    { titulo: 'Resumen de distribución', texto: 'Compromisos, obligaciones, pagos y total de la apropiación vigente.' },
    { titulo: 'Distribución por departamento', texto: 'Apropiación vigente, compromisos, obligaciones y pagos por departamento, con **Exportar Excel**.' },
  ],
}));

// 7. ADMINISTRACIÓN -----------------------------------------------------------
add(portadilla('Administración',
  'Sección reservada a los funcionarios del DNP con perfil autorizado. Agrupa la configuración del sitio y los procesos de programación y cálculo de la distribución del SGR. El menú «Administración» (con ícono de candado) solo es visible después de iniciar sesión, y cada opción se muestra según los permisos del usuario.',
  [
    ['Inicio de sesión', 'Ingreso con usuario y contraseña institucionales.'],
    ['Configuración', 'Fechas de actualización, banner y alertas, colores y URL.'],
    ['Carga de insumos', 'Cargue de las plantillas de insumos de la distribución del SGR.'],
    ['Parámetros de la distribución', 'Porcentajes, ponderadores, umbrales y redondeo versionados.'],
    ['Ejecución de la distribución', 'Cálculo de la distribución con historial de versiones.'],
    ['Instrucción de Abono a Cuenta', 'Registro de insumos, validación y cálculo de la IAC.'],
  ], COLOR.ancla));
add(
  H2('Inicio y cierre de sesión', { salto: true }),
  P('El inicio de sesión se realiza en la página **Autenticación** (`sicodis.dnp.gov.co/autenticacion`). Al intentar abrir una página protegida sin sesión activa, el sistema redirige automáticamente a esta página y, después de autenticarse, regresa a la página solicitada.'),
  ...PASOS([
    'Ingrese a la página de autenticación.',
    'Escriba su **Usuario** y su **Contraseña** institucionales.',
    'Haga clic en **Ingresar**. Si los datos son correctos, aparece el menú **Administración** en la barra superior.',
    'Para salir, use el botón **Cerrar sesión**. La sesión también finaliza al cerrar el navegador o cuando vence por inactividad.',
  ]),
  ...FIGURA('u-admin-login', 'Página de inicio de sesión', Math.round(ANCHO * 0.55), { altoPendiente: 3600 }),
  H3('Permisos y mensajes de acceso'),
  P('Cada página de Administración exige un permiso específico. Si el usuario no lo tiene, el sistema muestra una de estas páginas:'),
  TABLA(['Página', 'Cuándo aparece', 'Qué hacer'], [
    ['Acceso limitado', 'El usuario inició sesión, pero su perfil no incluye la página solicitada.', 'Solicitar el permiso al administrador del sistema o volver al inicio.'],
    ['Acceso no autorizado', 'Se intentó ingresar a una página protegida sin una sesión válida.', 'Iniciar sesión nuevamente.'],
  ], [2400, 4900, ANCHO - 7300]),
  ESPACIO(),
  TABLA(['Opción del menú', 'Permiso requerido'], [
    ['Configuración', '`ADMIN_CONFIGURACION:VER`'],
    ['SGR – Programación → Carga de insumos', '`SGR_CARGA_INSUMOS:VER`'],
    ['SGR – Programación → Ejecución de la distribución', '`SGR_EJECUCION_DISTRIBUCION:VER`'],
    ['SGR – Programación → Parámetros de la distribución', '`SGR_PARAMETROS_DISTRIBUCION:VER`'],
    ['SGR – Cálculo → Instrucción de Abono a Cuenta', '`SGR_IAC:VER`'],
  ], [6500, ANCHO - 6500]),
  H3('Tema visual'),
  P('Desde **Administración → Tema** el usuario puede alternar entre la imagen **Clásica** y la imagen **PND 2026–2030**. La preferencia se guarda en el navegador.'),
);
add(modulo({
  sistema: 'Administración', titulo: 'Configuración', captura: 'u-admin-config',
  proposito: 'Panel para gestionar las configuraciones del sitio sin modificar el código: fechas de actualización, banner de alertas, paletas de colores de las gráficas y URL externas.',
  menu: 'Administración → Configuración', ruta: 'admin-config',
  elementos: [
    { titulo: 'Fechas y vigencias', texto: 'Formularios por reporte para registrar la fecha de actualización y la fecha de corte que se muestran al público:', items: ['SGR – Vigencia actual', 'SGR – Plan bienal', 'SGP – Reporte de eficiencias', 'SGP – Resguardos indígenas', 'SGR – Reporte de funcionamiento (diccionario de fechas por vigencia)'] },
    { titulo: 'Banner y alertas', texto: 'Configuración del banner emergente: activación, tipo, título, contenido, diseño (tradicional o Alertas de caja SGR), imagen, botón, rango de fechas y control de frecuencia.' },
    { titulo: 'Paletas de colores', texto: 'Colores utilizados en las gráficas del sistema.' },
    { titulo: 'URL externas', texto: 'Direcciones de los documentos y sitios externos enlazados desde SICODIS.' },
    { titulo: 'Todas las configuraciones', texto: 'Vista en tabla de todas las claves (categoría, clave, descripción, valor, estado y versión), con opción **Recargar**.' },
    { titulo: 'Ayuda', texto: 'Explica el uso del panel, la persistencia de los datos y el funcionamiento del banner.' },
  ],
  pasos: [
    'Seleccione la pestaña correspondiente (por ejemplo, **Fechas y vigencias**).',
    'Diligencie los campos respetando el formato indicado en la ayuda del campo (por ejemplo, «mayo 30 de 2025»).',
    'Haga clic en **Guardar configuración**. El sistema confirma con el mensaje «Configuración guardada exitosamente».',
    'Para el banner, use **Vista previa** antes de guardar y **Resetear tracking** si necesita que vuelva a mostrarse a los usuarios.',
  ],
  notas: ['Actualmente las configuraciones se guardan en el navegador del administrador (localStorage): los cambios son inmediatos y locales, y se pierden si se borra la caché. Está prevista su migración a base de datos para sincronizarlas entre usuarios.'],
}));
add(
  H3('Control de frecuencia del banner'),
  TABLA(['Parámetro', 'Descripción'], [
    ['Banner activo', 'Si está desactivado, el banner nunca se muestra.'],
    ['Rango de fechas', 'El banner solo se muestra entre la fecha de inicio y la fecha de fin.'],
    ['Frecuencia diaria', 'Número de veces que se muestra el banner por día a un mismo usuario.'],
    ['Días consecutivos', 'Máximo de días seguidos en que se muestra.'],
    ['Reset automático', 'Al cambiar la configuración, el conteo (tracking) se reinicia.'],
  ], [3200, ANCHO - 3200]),
);
add(modulo({
  sistema: 'Administración', titulo: 'Carga de insumos de la distribución del SGR', captura: 'u-admin-carga-insumos',
  proposito: 'Permite cargar las plantillas de los insumos requeridos para el cálculo de la distribución del SGR, conforme al Manual M-CA-04 del DNP, y hacer seguimiento al avance de la carga por bienio.',
  menu: 'Administración → SGR – Programación → Carga de insumos', ruta: 'sgr-carga-insumos',
  elementos: [
    { titulo: 'Bienio y referencia normativa', texto: 'Selector del bienio y referencia a la norma base (Manual M-CA-04) y al ejercicio de referencia (Plan de recursos).' },
    { titulo: 'Avance de la carga', texto: 'Indicador del número de insumos cargados frente al total requerido.' },
    { titulo: 'Tabla de insumos', texto: 'Por cada insumo: nombre, fase, formato, estado, archivo y acciones.', items: ['**Descargar plantilla:** obtiene el formato normalizado en Excel.', '**Cargar archivo:** sube la plantilla diligenciada.', '**Quitar archivo:** retira el archivo cargado.'] },
    COMPLEMENTARIA,
    NOTAS_ACL('Recomendaciones de diligenciamiento de las plantillas.'),
  ],
  pasos: [
    'Seleccione el **bienio**.',
    'Descargue la **plantilla** de cada insumo y diligénciela sin modificar su estructura.',
    'Cargue el archivo diligenciado y verifique que el estado cambie a «Cargado».',
    'Cuando el avance esté completo, continúe con la **Ejecución de la distribución**.',
  ],
  notas: ['Los códigos DANE deben tener siempre cinco dígitos, conservando el cero inicial (por ejemplo, Antioquia y Atlántico).', 'Los insumos de la Sección III (Factor K, población étnica y acreditación étnica) alimentan el cálculo indicativo étnico.'],
}));
add(modulo({
  sistema: 'Administración', titulo: 'Parámetros de la distribución del SGR', captura: 'u-admin-parametros',
  proposito: 'Pantalla para administrar y versionar los porcentajes, ponderadores, umbrales y reglas de redondeo del cálculo de la distribución del SGR. Cada guardado crea una nueva versión con vigencia y auditoría; las versiones anteriores no se modifican.',
  menu: 'Administración → SGR – Programación → Parámetros de la distribución', ruta: 'sgr-parametros-distribucion',
  elementos: [
    { titulo: 'Bienio', texto: 'Selector del bienio al que aplican los parámetros. Muestra la versión vigente.' },
    { titulo: 'Secciones de parámetros', texto: 'Tablas editables organizadas en cuatro secciones:', items: ['**A · Porcentajes (tabla 2):** porcentajes de distribución por asignación.', '**B · Ponderadores de fórmula:** pesos de las variables de las fórmulas.', '**C · Umbrales y banderas:** límites y reglas que activan o desactivan comportamientos del cálculo.', '**D · Redondeo por tipo de salida:** decimales y modo de redondeo por salida.'] },
    { titulo: 'Validación y guardado', texto: 'El sistema valida los valores (por ejemplo, que los porcentajes sumen lo esperado) antes de permitir **Guardar nueva versión**. **Restaurar vigente** descarta los cambios.' },
  ],
  pasos: [
    'Seleccione el bienio y revise la versión vigente.',
    'Modifique los valores requeridos en las secciones A a D (desplácese hacia abajo para ver las secciones B, C y D).',
    'Verifique que no haya mensajes de validación en rojo.',
    'Escriba el **motivo del cambio** (mínimo cinco caracteres), por ejemplo la reforma o el ajuste que lo origina.',
    'Haga clic en **Guardar nueva versión**. Esta pasa a ser la versión vigente del bienio.',
  ],
}));
add(modulo({
  sistema: 'Administración', titulo: 'Ejecución de la distribución del SGR', captura: 'u-admin-ejecucion',
  proposito: 'Permite ejecutar el cálculo de la distribución del SGR y consultar el historial de corridas. Cada ejecución se guarda como una versión inmutable identificada por su fecha de ejecución.',
  menu: 'Administración → SGR – Programación → Ejecución de la distribución', ruta: 'sgr-ejecucion-distribucion',
  elementos: [
    { titulo: 'Bienio y estado de los insumos', texto: 'Selector del bienio y avance de los insumos de la Sección I (Programación) y la Sección III (Étnicas), con acceso a **Ver / cargar insumos**.' },
    { titulo: 'Ejecutar cálculo', texto: 'Inicia la corrida; durante el proceso se muestra la fase actual (Tabla 2 → AIL → AIR → FAE → FONPET → SSEC → Bolsas).' },
    { titulo: 'Historial de ejecuciones', texto: 'Versión, fecha, usuario, insumos, hash, verificación y estado de cada corrida. Recalcular no sobrescribe: cada ejecución es una nueva versión.', items: ['**Ver detalle y descargas:** resultados en Excel, XML y reporte.', '**Marcar como oficial:** define la versión oficial del bienio.'] },
    { titulo: 'Pestaña Parámetros', texto: 'Consulta en solo lectura de los parámetros vigentes aplicados, con acceso a **Administrar parámetros**.' },
  ],
  pasos: [
    'Seleccione el bienio y confirme que los insumos requeridos estén completos.',
    'Haga clic en **Ejecutar cálculo** y espere a que finalicen todas las fases.',
    'Revise el resultado en el historial con **Ver detalle** y descargue los archivos.',
    'Cuando la corrida sea validada, use **Marcar como oficial**.',
  ],
}));
add(modulo({
  sistema: 'Administración', titulo: 'Instrucción de Abono a Cuenta (IAC)', captura: 'u-admin-iac',
  proposito: 'Permite registrar los insumos de los participantes del proceso, validar las determinaciones y calcular la Instrucción de Abono a Cuenta del SGR.',
  menu: 'Administración → SGR – Cálculo → Instrucción de Abono a Cuenta', ruta: 'sgr-iac',
  elementos: [
    FILTROS(['Vigencia (bienio)', 'Periodo de recaudo', 'Estado']),
    { titulo: 'Instrucciones registradas', texto: 'Listado con descripción, vigencia, periodo, ingresos de hidrocarburos, ingresos de minería y total de ingresos.', items: ['**Ver detalle**', '**Cargar insumos**', '**Calcular IAC**'] },
    { titulo: 'Nueva IAC', texto: 'Crea una instrucción indicando vigencia, periodo de recaudo, tipo de IAC y nombre descriptivo.' },
    { titulo: 'Detalle de la IAC', texto: 'Avance de los insumos por participante (MHCP, ANH, ANM, MME, Funcionamiento y Fiscalización), secciones de la IAC, cálculo, resumen por entidad, avance frente al presupuesto, variaciones, notificaciones, parámetros aplicados y archivos descargables.' },
  ],
  pasos: [
    'Haga clic en **Nueva IAC**, diligencie los datos y seleccione **Crear**.',
    'Desde el detalle, cargue los insumos de cada participante.',
    'Cuando los insumos obligatorios estén completos, seleccione **Validar y calcular IAC**.',
    'Revise el resumen por entidad y las variaciones, y descargue los archivos de la IAC calculada.',
  ],
  notas: [
    'El cálculo se habilita cuando están completos los insumos de MHCP, ANH, ANM y MME; los de Funcionamiento y Fiscalización son opcionales.',
    'Cada cargue de determinaciones queda registrado en el histórico, aunque su validación tenga errores.',
    'El envío a validación es irreversible: después de enviarla, la IAC no admite cambios en los insumos.',
  ],
}));

// 8. AYUDA --------------------------------------------------------------------
add(
  H1('Ayuda'),
  P('El menú **Ayuda** reúne los recursos de apoyo para orientar a los usuarios en el uso de SICODIS.'),
  H2('Preguntas frecuentes', { salto: false }),
  P('Consulta de preguntas y respuestas rápidas sobre el Sistema General de Participaciones, el Sistema General de Regalías y el Presupuesto General de la Nación, organizadas por fuente de financiación. Al seleccionar una pregunta se despliega su respuesta.'),
  ...FIGURA('u-ayuda-faq', 'Ayuda / Preguntas frecuentes', Math.round(ANCHO * 0.6), { altoPendiente: 3600 }),
  H2('Guía rápida y manual de usuario'),
  P('Proporciona acceso a la guía oficial del sistema, donde se describen las funcionalidades, la navegación por los módulos y el uso de las herramientas disponibles. El botón **Ayuda / Manual de usuario** también está disponible en el Geovisor.'),
  H2('Canales de atención'),
  TABLA(['Canal', 'Datos'], [
    ['Dirección', 'Calle 26 # 13-19, piso 1 – Edificio ENTerritorio, Bogotá D.C., Colombia. Código postal 110311.'],
    ['Horario de atención', 'Lunes a viernes de 8:00 a.m. a 4:30 p.m., jornada continua.'],
    ['Teléfono conmutador', '+57 601 381 50 00'],
    ['Línea de servicio a la ciudadanía', '01 8000 121221'],
    ['Correo electrónico', 'servicioalciudadano@dnp.gov.co'],
    ['Peticiones (PQRSD)', 'https://pqrsd.dnp.gov.co'],
  ], [3600, ANCHO - 3600]),
);

// 9. GLOSARIO -----------------------------------------------------------------
add(
  H1('Glosario'),
  P('Principales términos y siglas empleados en SICODIS para facilitar la comprensión de la información y la navegación en el sistema.'),
  TABLA(['Término o sigla', 'Definición'], [
    ['AESGPRI', 'Asignación Especial del Sistema General de Participaciones para Resguardos Indígenas.'],
    ['ANH', 'Agencia Nacional de Hidrocarburos.'],
    ['ANM', 'Agencia Nacional de Minería.'],
    ['Avance recaudo corriente', 'Porcentaje de avance del recaudo acumulado respecto al presupuesto corriente del bienio.'],
    ['Bienio', 'Periodo presupuestal de dos años del SGR.'],
    ['Caja disponible', 'Recursos en caja disponibles para efectuar pagos de bienes o servicios adquiridos.'],
    ['Caja total', 'Recursos efectivos sobre los cuales la entidad realiza sus pagos.'],
    ['CDP', 'Certificado de Disponibilidad Presupuestal: recursos del presupuesto disponible afectados con certificado de disponibilidad.'],
    ['Compromisos', 'Recursos destinados a la adquisición de bienes o servicios amparados con registro presupuestal.'],
    ['DANE', 'Departamento Administrativo Nacional de Estadística.'],
    ['Disponibilidad inicial', 'Recursos del bienio anterior libres de afectación y compromisos pendientes de pago, incorporados por la entidad.'],
    ['FONPET', 'Fondo Nacional de Pensiones de las Entidades Territoriales.'],
    ['Footer', 'Sección ubicada al final de una página web que se repite en todo el sitio.'],
    ['IAC', 'Instrucción de Abono a Cuenta del SGR.'],
    ['ICLD', 'Ingresos Corrientes de Libre Destinación.'],
    ['MHCP', 'Ministerio de Hacienda y Crédito Público.'],
    ['MME', 'Ministerio de Minas y Energía.'],
    ['NBI', 'Necesidades Básicas Insatisfechas.'],
    ['OCAD', 'Órgano Colegiado de Administración y Decisión.'],
    ['Pagos', 'Recursos que han sido objeto de pago de los bienes o servicios adquiridos.'],
    ['PBC', 'Plan Bienal de Caja.'],
    ['PGN', 'Presupuesto General de la Nación.'],
    ['Presupuesto disponible', 'Presupuesto del bienio disponible para su ejecución (presupuesto vigente menos recursos bloqueados).'],
    ['Presupuesto vigente', 'Presupuesto total del bienio.'],
    ['Recaudo corriente', 'Recursos recaudados del presupuesto corriente informados mensualmente por la ANH y la ANM y comunicados al MHCP.'],
    ['Recaudo otros', 'Recursos recaudados por otros ingresos (multas, sanciones, reintegros, saldos, etc.).'],
    ['Recaudo total', 'Valor total de los recursos recaudados del presupuesto corriente y otros ingresos.'],
    ['Recursos bloqueados', 'Recursos bloqueados como medida preventiva del recaudo, de conformidad con el artículo 2.1.1.5.2 del Decreto 1821 de 2020.'],
    ['Saldo disponible a pagos', 'Recursos que pasarán al siguiente bienio como disponibilidad inicial.'],
    ['Saldo por comprometer', 'Recursos disponibles para la adquisición de bienes o servicios.'],
    ['Saldo sin afectación', 'Recursos del presupuesto disponible que no han sido objeto de afectación presupuestal.'],
    ['Scroll', 'Acción de desplazar el contenido de una pantalla hacia arriba, abajo o a los lados para ver la información que no es visible.'],
    ['SGP', 'Sistema General de Participaciones.'],
    ['SGR', 'Sistema General de Regalías.'],
    ['SSEC', 'Sistema de Seguimiento, Evaluación y Control del SGR.'],
  ], [3400, ANCHO - 3400]),
);

module.exports = {
  horizontal: HORIZONTAL,
  archivo: 'SICODIS_Manual_de_Usuario_v4.docx',
  meta: {
    titulo: 'MANUAL DE\nUSUARIO',
    tituloCorto: 'Manual de usuario',
    subtitulo: 'Herramienta de consulta para la navegación y el uso de las funcionalidades disponibles en SICODIS.',
    version: '4',
    fecha: 'Diciembre de 2026',
    ilustracion: 'ilustracion-portada.png',
    indice: [
      { titulo: 'Inicio y Geovisor', detalle: 'Página principal, navegación y mapa de recursos.', fondo: 'EEF4FB', borde: '5B8FD6' },
      { titulo: 'Sistema General de Participaciones (SGP)', detalle: 'Resumen, distribuciones, comparativos, resguardos, eficiencias y ficha municipal.', fondo: 'EAF6EF', borde: '2E8B57' },
      { titulo: 'Sistema General de Regalías (SGR)', detalle: 'Recaudo, presupuesto, planes de recursos y de caja, comparativo.', fondo: 'FDF4E3', borde: 'E0A800' },
      { titulo: 'Presupuesto General de la Nación (PGN)', detalle: 'Regionalización: programación, seguimiento e inversión.', fondo: 'F4EEFA', borde: '7B4FB3' },
      { titulo: 'Administración', detalle: 'Configuración y procesos de distribución del SGR.', fondo: 'E6F0F5', borde: COLOR.ancla },
      { titulo: 'Ayuda', detalle: 'Preguntas frecuentes, canales de atención y glosario.', fondo: 'FBEDEF', borde: 'CB0023' },
    ],
  },
  cambios: [
    { version: '2', fecha: '18-08-2026', descripcion: 'Se modifica según la nueva versión del sistema SICODIS.', responsable: 'Subdirección de Distribución de Recursos Territoriales' },
    { version: '3', fecha: '09-2026', descripcion: 'Se incluyen en el módulo SGR los subtemas Comparativo y Resumen; se actualizan colores y diagramación.', responsable: 'Subdirección de Distribución de Recursos Territoriales' },
    { version: '4', fecha: '12-2026', descripcion: 'Se rehace el documento con portada, control de cambios, tabla de contenido, encabezado y pie institucionales. Se incorporan el capítulo «Uso de filtros y gráficas» (tipos de filtro, cascada, interacción con gráficas, guía de filtros representativos y tres ejemplos prácticos), Geovisor, Resguardos indígenas, Eficiencias, Ficha municipal, Variables comparadas, Mapa del sitio, banner de alertas y el capítulo de Administración (inicio de sesión, configuración, carga de insumos, parámetros y ejecución de la distribución del SGR e IAC). Se actualizan Plan de recursos y Plan bienal de caja (descarga Excel, nota por bienio) y se incorporan capturas anotadas de todos los módulos.', responsable: 'Subdirección de Distribución de Recursos Territoriales' },
  ],
  firmas: [
    { rol: 'Elaboró', personas: [{ nombre: 'Johanna Gutiérrez', cargo: 'Profesional Especializado' }] },
    {
      rol: 'Revisó',
      personas: [
        { nombre: 'Nidia Carreño', cargo: 'Profesional Especializado' },
        { nombre: 'Javier Orjuela', cargo: 'Profesional Especializado' },
        { nombre: 'Camilo Rodríguez', cargo: 'Profesional Especializado' },
        { nombre: 'Alejandro Guzmán', cargo: 'Profesional Especializado' },
        { nombre: 'Sebastián Rojas', cargo: 'Profesional Universitario' },
        { nombre: 'Andrés Corredor', cargo: 'Asesor' },
        { nombre: 'Yenny Camargo', cargo: 'Contratista' },
        { nombre: 'Ivonne Serrano', cargo: 'Contratista' },
        { nombre: 'Jorge Eduardo Martínez', cargo: 'Subdirector de Distribución de Recursos Territoriales' },
      ],
    },
    { rol: 'Aprobó', personas: [{ nombre: 'Jacqueline Andrade', cargo: 'Directora de Programación de Inversiones Públicas' }] },
  ],
  contenido,
  registroCapturas,
};
