/**
 * Plantilla común para los manuales de SICODIS (Word .docx).
 *
 * Aporta: estilos institucionales (marca PND 2026), encabezado, pie de página
 * (Subdirección a la izquierda; "Página X de Y" a la derecha), portada,
 * control de cambios, tabla de contenido y helpers de contenido.
 */
const fs = require('fs');
const path = require('path');
const {
  Document, Paragraph, TextRun, ImageRun, Table, TableRow, TableCell, WidthType,
  BorderStyle, ShadingType, AlignmentType, VerticalAlign, HeadingLevel, Header, Footer,
  PageNumber, TabStopType, PageOrientation, TableOfContents, PageBreak, LevelFormat,
  TableLayoutType, CharacterSet, Bookmark, InternalHyperlink, SimpleField,
} = require('docx');

// ---------------------------------------------------------------------------
// Rutas y marca
// ---------------------------------------------------------------------------
const RAIZ = path.resolve(__dirname, '..', '..', '..');
const ASSETS = path.join(RAIZ, 'docs', 'manuales', 'assets');
const CAPTURAS = path.join(ASSETS, 'capturas');

const COLOR = {
  ancla: '015787',     // azul petróleo PND
  acento: '02ACBC',    // turquesa
  cian: '44CDD0',
  ambar: 'FDBB02',
  rojo: 'CB0023',
  azulBandera: '0A5CB8',
  tinta: '182430',
  texto: '3A3A3A',
  gris: '6B7280',
  superficie: 'F7F5F5',
  verdeSuave: 'EAF6F1',
  verde: '2E8B57',
  borde: 'D5DCE3',
  celeste: 'E6F4F6',
};

const FUENTE = 'Poppins';
const FUENTE_TITULO = 'Poppins SemiBold';
const FUENTE_CODIGO = 'Consolas';

const SUBDIRECCION = 'Subdirección de Distribución de Recursos Territoriales';
const DIRECCION = 'Dirección de Programación de Inversiones Públicas';

// Carta (DXA: 1440 = 1 pulgada)
const CARTA = { ancho: 12240, alto: 15840 };
const MARGEN = { sup: 1300, inf: 1100, izq: 1080, der: 1080, enc: 450, pie: 450 };

function leer(rel) {
  return fs.readFileSync(path.join(ASSETS, rel));
}

/** Ancho útil de la página según orientación (DXA). */
function anchoUtil(horizontal) {
  const ancho = horizontal ? CARTA.alto : CARTA.ancho;
  return ancho - MARGEN.izq - MARGEN.der;
}

/** Dimensiones (px) de un PNG/JPG para conservar proporción. */
function dimensiones(buffer) {
  // PNG
  if (buffer.readUInt32BE(0) === 0x89504e47) {
    return { w: buffer.readUInt32BE(16), h: buffer.readUInt32BE(20) };
  }
  // JPEG: recorrer marcadores SOF
  let i = 2;
  while (i < buffer.length) {
    const marker = buffer.readUInt16BE(i);
    const len = buffer.readUInt16BE(i + 2);
    if (marker >= 0xffc0 && marker <= 0xffc3) {
      return { h: buffer.readUInt16BE(i + 5), w: buffer.readUInt16BE(i + 7) };
    }
    i += 2 + len;
  }
  return { w: 1, h: 1 };
}

function imagen(rel, anchoPx, opts = {}) {
  const data = typeof rel === 'string' ? leer(rel) : rel;
  const { w, h } = dimensiones(data);
  const alto = opts.altoPx || Math.round((anchoPx * h) / w);
  const ancho = opts.altoPx ? Math.round((opts.altoPx * w) / h) : anchoPx;
  const tipo = data.readUInt32BE(0) === 0x89504e47 ? 'png' : 'jpg';
  return new ImageRun({ type: tipo, data, transformation: { width: ancho, height: alto } });
}

// ---------------------------------------------------------------------------
// Bordes y celdas
// ---------------------------------------------------------------------------
const SIN_BORDE = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
const SIN_BORDES = { top: SIN_BORDE, bottom: SIN_BORDE, left: SIN_BORDE, right: SIN_BORDE };
const borde = (color = COLOR.borde, size = 4) => ({ style: BorderStyle.SINGLE, size, color });
const BORDES = (color) => ({ top: borde(color), bottom: borde(color), left: borde(color), right: borde(color) });

function celda(children, ancho, opts = {}) {
  return new TableCell({
    children: Array.isArray(children) ? children : [children],
    width: { size: ancho, type: WidthType.DXA },
    borders: opts.bordes || BORDES(opts.colorBorde),
    shading: opts.fondo ? { fill: opts.fondo, type: ShadingType.CLEAR, color: 'auto' } : undefined,
    margins: opts.margenes || { top: 70, bottom: 70, left: 110, right: 110 },
    verticalAlign: opts.vAlign || VerticalAlign.TOP,
    columnSpan: opts.span,
    rowSpan: opts.rowSpan,
  });
}

function tablaFija(filas, anchos, opts = {}) {
  const total = anchos.reduce((a, b) => a + b, 0);
  return new Table({
    width: { size: total, type: WidthType.DXA },
    columnWidths: anchos,
    layout: TableLayoutType.FIXED,
    rows: filas,
    alignment: opts.alineacion || AlignmentType.CENTER,
    borders: opts.sinBordes ? { ...SIN_BORDES, insideHorizontal: SIN_BORDE, insideVertical: SIN_BORDE } : undefined,
  });
}

// ---------------------------------------------------------------------------
// Texto
// ---------------------------------------------------------------------------
/**
 * Convierte texto con marcas ligeras en runs:
 *   **negrita**, `código`, _cursiva_
 */
function runs(texto, base = {}) {
  const partes = [];
  const re = /(\*\*[^*]+\*\*|`[^`]+`|(?<![\w/{}.])_[^_\s][^_]*_(?![\w/{}.]))/g;
  let ultimo = 0;
  let m;
  while ((m = re.exec(texto)) !== null) {
    if (m.index > ultimo) partes.push(new TextRun({ text: texto.slice(ultimo, m.index), ...base }));
    const t = m[0];
    if (t.startsWith('**')) partes.push(new TextRun({ text: t.slice(2, -2), bold: true, ...base }));
    else if (t.startsWith('`')) partes.push(new TextRun({ text: t.slice(1, -1), font: FUENTE_CODIGO, size: (base.size || 20) - 2, color: COLOR.ancla, ...omit(base, ['font', 'size', 'color']) }));
    else partes.push(new TextRun({ text: t.slice(1, -1), italics: true, ...base }));
    ultimo = m.index + t.length;
  }
  if (ultimo < texto.length) partes.push(new TextRun({ text: texto.slice(ultimo), ...base }));
  return partes;
}
function omit(o, keys) { const r = { ...o }; keys.forEach((k) => delete r[k]); return r; }

const P = (texto, opts = {}) => new Paragraph({
  children: runs(texto, opts.run || {}),
  alignment: opts.alineacion || AlignmentType.JUSTIFIED,
  spacing: { after: opts.after ?? 120, before: opts.before ?? 0, line: opts.line || 276 },
  keepNext: opts.keepNext,
  indent: opts.indent,
});

const H1 = (t, opts = {}) => new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun(t)], pageBreakBefore: opts.salto !== false });
const H2 = (t, opts = {}) => new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun(t)], pageBreakBefore: !!opts.salto });
const H3 = (t) => new Paragraph({ heading: HeadingLevel.HEADING_3, children: [new TextRun(t)] });

const VINETA = (texto, nivel = 0) => new Paragraph({
  children: runs(texto),
  numbering: { reference: 'vinetas', level: nivel },
  spacing: { after: 60, line: 264 },
});

const NUMERADA = (texto, ref = 'pasos') => new Paragraph({
  children: runs(texto),
  numbering: { reference: ref, level: 0 },
  spacing: { after: 60, line: 264 },
});

/** Subtítulo que no entra a la tabla de contenido. */
const SUBT = (t, opts = {}) => new Paragraph({ style: 'SubtituloPreliminar', children: [new TextRun(t)], pageBreakBefore: !!opts.salto });

const SALTO = () => new Paragraph({ children: [new PageBreak()] });
const ESPACIO = (after = 120) => new Paragraph({ children: [], spacing: { after } });

/** Bloque de código monoespaciado con fondo. */
function CODIGO(texto, ancho) {
  const lineas = texto.replace(/\t/g, '  ').split('\n');
  return tablaFija([
    new TableRow({
      children: [celda(lineas.map((l) => new Paragraph({
        children: [new TextRun({ text: l || ' ', font: FUENTE_CODIGO, size: 17, color: COLOR.tinta })],
        spacing: { after: 0, line: 240 },
      })), ancho, { fondo: 'F3F6F9', colorBorde: COLOR.borde, margenes: { top: 100, bottom: 100, left: 160, right: 160 } })],
    }),
  ], [ancho]);
}

/** Caja de nota / advertencia. */
function NOTA(texto, ancho, tipo = 'nota') {
  const conf = {
    nota: { fondo: COLOR.celeste, borde: COLOR.acento, titulo: 'Nota' },
    importante: { fondo: 'FFF6DA', borde: COLOR.ambar, titulo: 'Importante' },
    tip: { fondo: COLOR.verdeSuave, borde: COLOR.verde, titulo: 'Sugerencia' },
  }[tipo];
  const parrafos = (Array.isArray(texto) ? texto : [texto]).map((t, i) => new Paragraph({
    children: [
      ...(i === 0 ? [new TextRun({ text: `${conf.titulo}: `, bold: true, color: COLOR.tinta })] : []),
      ...runs(t),
    ],
    spacing: { after: 40, line: 264 },
  }));
  return tablaFija([
    new TableRow({
      children: [celda(parrafos, ancho, {
        fondo: conf.fondo,
        bordes: { top: SIN_BORDE, bottom: SIN_BORDE, right: SIN_BORDE, left: { style: BorderStyle.SINGLE, size: 24, color: conf.borde } },
        margenes: { top: 100, bottom: 100, left: 180, right: 160 },
      })],
    }),
  ], [ancho]);
}

/** Tabla de datos con encabezado en color ancla. */
function TABLA(encabezados, filas, anchos, opts = {}) {
  const tam = opts.tam || 18;
  const head = new TableRow({
    tableHeader: true,
    children: encabezados.map((e, i) => celda(new Paragraph({
      children: [new TextRun({ text: e, bold: true, color: 'FFFFFF', size: tam })],
      spacing: { after: 0 },
    }), anchos[i], { fondo: COLOR.ancla, colorBorde: COLOR.ancla })),
  });
  const cuerpo = filas.map((f, r) => new TableRow({
    cantSplit: true,
    children: f.map((v, i) => celda(
      String(v).split('\n').map((linea) => new Paragraph({ children: runs(linea, { size: tam }), spacing: { after: 20, line: 252 } })),
      anchos[i],
      { fondo: r % 2 === 1 ? 'F5F8FA' : undefined },
    )),
  }));
  return tablaFija([head, ...cuerpo], anchos);
}

// ---------------------------------------------------------------------------
// Figuras (capturas)
// ---------------------------------------------------------------------------
/**
 * Inserta una captura si existe en docs/manuales/assets/capturas/<id>.png;
 * de lo contrario, un recuadro "Captura pendiente" (para completar luego).
 */
function FIGURA(id, leyenda, anchoDxa, opts = {}) {
  const archivo = ['png', 'jpg'].map((e) => path.join(CAPTURAS, `${id}.${e}`)).find((f) => fs.existsSync(f));
  const anchoPx = Math.round((anchoDxa / 1440) * 96);
  const bloques = [];
  if (archivo) {
    const data = fs.readFileSync(archivo);
    const { w, h } = dimensiones(data);
    let ancho = anchoPx;
    let alto = Math.round((ancho * h) / w);
    const altoMax = opts.altoMaxPx || 470;
    if (alto > altoMax) { alto = altoMax; ancho = Math.round((alto * w) / h); }
    bloques.push(new Paragraph({
      alignment: AlignmentType.CENTER,
      keepNext: true,
      spacing: { after: 60 },
      children: [new ImageRun({ type: archivo.endsWith('png') ? 'png' : 'jpg', data, transformation: { width: ancho, height: alto } })],
    }));
  } else {
    bloques.push(tablaFija([
      new TableRow({
        height: { value: opts.altoPendiente || 3200, rule: 'atLeast' },
        children: [celda([
          new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 900, after: 60 }, children: [new TextRun({ text: 'Captura pendiente', bold: true, color: COLOR.gris, size: 22 })] }),
          new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: `${id}.png`, font: FUENTE_CODIGO, color: COLOR.gris, size: 16 })] }),
        ], anchoDxa, { fondo: 'F4F6F8', bordes: { top: { style: BorderStyle.DASHED, size: 6, color: 'B8C2CC' }, bottom: { style: BorderStyle.DASHED, size: 6, color: 'B8C2CC' }, left: { style: BorderStyle.DASHED, size: 6, color: 'B8C2CC' }, right: { style: BorderStyle.DASHED, size: 6, color: 'B8C2CC' } }, vAlign: VerticalAlign.CENTER })],
      }),
    ], [anchoDxa]));
  }
  bloques.push(LEYENDA(leyenda));
  return bloques;
}

/** Pie de figura numerado (campo SEQ para que Word lo pueda listar). */
function LEYENDA(texto) {
  return new Paragraph({
    style: 'Caption',
    alignment: AlignmentType.CENTER,
    children: [
      new TextRun({ text: 'Figura ' }),
      new SimpleField('SEQ Figura \\* ARABIC', '1'),
      new TextRun({ text: `. ${texto}` }),
    ],
  });
}

// ---------------------------------------------------------------------------
// Encabezado y pie de página
// ---------------------------------------------------------------------------
function encabezado(meta, horizontal) {
  const ancho = anchoUtil(horizontal);
  const c1 = 1900;
  const c3 = 1900;
  const c2 = ancho - c1 - c3;
  const fila = new TableRow({
    children: [
      celda(new Paragraph({ children: [imagen('logo-dnp.png', 92)], spacing: { after: 0 } }), c1, { bordes: { ...SIN_BORDES, right: borde('C9D1D9', 6) }, vAlign: VerticalAlign.CENTER, margenes: { top: 0, bottom: 0, left: 0, right: 120 } }),
      celda(new Paragraph({
        spacing: { after: 0 },
        children: [
          new TextRun({ text: meta.tituloCorto, color: COLOR.tinta, size: 18 }),
          new TextRun({ text: '   ' }),
          imagen('logo-sicodis.png', 82),
        ],
      }), c2, { bordes: SIN_BORDES, vAlign: VerticalAlign.CENTER, margenes: { top: 0, bottom: 0, left: 200, right: 0 } }),
      celda(new Paragraph({
        alignment: AlignmentType.RIGHT,
        spacing: { after: 0 },
        children: [new TextRun({ text: `Versión ${meta.version}`, bold: true, color: COLOR.ancla, size: 18 })],
      }), c3, { bordes: SIN_BORDES, vAlign: VerticalAlign.CENTER, margenes: { top: 0, bottom: 0, left: 0, right: 0 } }),
    ],
  });
  return new Header({
    children: [
      tablaFija([fila], [c1, c2, c3], { sinBordes: true }),
      new Paragraph({
        spacing: { before: 60, after: 0 },
        border: { bottom: { style: BorderStyle.SINGLE, size: 8, color: COLOR.acento, space: 1 } },
        children: [],
      }),
    ],
  });
}

function pie(horizontal) {
  const ancho = anchoUtil(horizontal);
  return new Footer({
    children: [
      new Paragraph({
        border: { top: { style: BorderStyle.SINGLE, size: 4, color: COLOR.borde, space: 4 } },
        tabStops: [{ type: TabStopType.RIGHT, position: ancho }],
        spacing: { before: 0, after: 0 },
        children: [
          new TextRun({ text: SUBDIRECCION, size: 16, color: COLOR.gris }),
          new TextRun({ text: '\t', size: 16 }),
          new TextRun({ children: ['Página ', PageNumber.CURRENT, ' de ', PageNumber.TOTAL_PAGES], size: 16, color: COLOR.gris }),
        ],
      }),
    ],
  });
}

// ---------------------------------------------------------------------------
// Portada
// ---------------------------------------------------------------------------
function franjaTricolor(anchoTotal) {
  const a = Math.round(anchoTotal / 2);
  const b = Math.round(anchoTotal / 4);
  const c = anchoTotal - a - b;
  const seg = (w, color) => celda(new Paragraph({ children: [], spacing: { after: 0 } }), w, { fondo: color, bordes: SIN_BORDES, margenes: { top: 0, bottom: 0, left: 0, right: 0 } });
  return tablaFija([new TableRow({ height: { value: 70, rule: 'exact' }, children: [seg(a, COLOR.ambar), seg(b, COLOR.azulBandera), seg(c, COLOR.rojo)] })], [a, b, c], { alineacion: AlignmentType.LEFT });
}

/**
 * Portada. meta: { titulo, subtitulo, descripcion, version, fecha, ilustracion, indice[] }
 */
function portada(meta, horizontal) {
  const ancho = anchoUtil(horizontal);
  const bloques = [];
  const logos = new Paragraph({
    spacing: { after: 80 },
    children: [imagen('logo-dnp.png', 130), new TextRun({ text: '      ' }), imagen('logo-sicodis.png', 140)],
  });
  const dependencia = [
    new Paragraph({ spacing: { after: 0 }, children: [new TextRun({ text: DIRECCION, size: 17, color: COLOR.texto })] }),
    new Paragraph({ spacing: { after: 200 }, children: [new TextRun({ text: SUBDIRECCION, size: 17, color: COLOR.texto })] }),
  ];
  const titulo = meta.titulo.split('\n').map((l, i, arr) => new Paragraph({
    spacing: { after: i === arr.length - 1 ? 160 : 0, line: 240 },
    children: [new TextRun({ text: l, font: FUENTE_TITULO, size: horizontal ? 72 : 72, color: COLOR.ancla })],
  }));
  const textoSistema = [
    new Paragraph({
      spacing: { before: 240, after: 160 },
      children: [
        new TextRun({ text: 'Sistema de Información y Consulta de Distribuciones de Recursos ', size: 24, color: COLOR.tinta }),
        new TextRun({ text: '(SICODIS)', size: 24, bold: true, color: COLOR.ancla }),
      ],
    }),
    new Paragraph({
      spacing: { after: 200 },
      border: { left: { style: BorderStyle.SINGLE, size: 24, color: COLOR.ambar, space: 8 } },
      shading: { fill: COLOR.celeste, type: ShadingType.CLEAR, color: 'auto' },
      indent: { left: 160 },
      children: [new TextRun({ text: meta.subtitulo, size: 20, color: COLOR.texto })],
    }),
    new Paragraph({
      spacing: { after: 0 },
      children: [
        new TextRun({ text: `Versión ${meta.version}`, bold: true, color: COLOR.ancla, size: 20 }),
        new TextRun({ text: `   ·   ${meta.fecha}`, color: COLOR.gris, size: 20 }),
      ],
    }),
  ];

  if (horizontal) {
    const izq = Math.round(ancho * 0.58);
    const der = ancho - izq;
    const colIzq = [logos, ...dependencia, ...titulo, franjaTricolor(4600), ...textoSistema];
    if (meta.ilustracion) {
      colIzq.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 120 }, children: [imagen(meta.ilustracion, 215)] }));
    }
    const colDer = [
      new Paragraph({
        alignment: AlignmentType.CENTER,
        shading: { fill: COLOR.ancla, type: ShadingType.CLEAR, color: 'auto' },
        spacing: { before: 200, after: 200 },
        children: [new TextRun({ text: 'CONTENIDO DEL MANUAL', bold: true, color: 'FFFFFF', size: 22 })],
      }),
      ...(meta.indice || []).map((item) => tablaFija([
        new TableRow({
          children: [celda([
            new Paragraph({ spacing: { after: 20 }, children: [new TextRun({ text: item.titulo, bold: true, color: COLOR.tinta, size: 21 })] }),
            new Paragraph({ spacing: { after: 0 }, children: [new TextRun({ text: item.detalle, color: COLOR.texto, size: 16 })] }),
          ], der - 300, {
            fondo: item.fondo,
            bordes: { top: borde(item.borde, 8), bottom: borde(item.borde, 8), right: borde(item.borde, 8), left: { style: BorderStyle.SINGLE, size: 36, color: item.borde } },
            margenes: { top: 110, bottom: 110, left: 200, right: 160 },
          })],
        }),
      ], [der - 300])).flatMap((t) => [t, new Paragraph({ children: [], spacing: { after: 90 } })]),
    ];
    bloques.push(tablaFija([
      new TableRow({ children: [celda(colIzq, izq, { bordes: SIN_BORDES, margenes: { top: 0, bottom: 0, left: 0, right: 300 } }), celda(colDer, der, { bordes: SIN_BORDES, fondo: 'FBFAF7', margenes: { top: 0, bottom: 200, left: 150, right: 150 } })] }),
    ], [izq, der], { sinBordes: true }));
  } else {
    bloques.push(logos, ...dependencia, new Paragraph({ children: [], spacing: { after: 1400 } }), ...titulo, franjaTricolor(5200), ...textoSistema);
    if (meta.ilustracion) {
      bloques.push(new Paragraph({ alignment: AlignmentType.RIGHT, spacing: { before: 400 }, children: [imagen(meta.ilustracion, 360)] }));
    }
    if (meta.publico) {
      bloques.push(new Paragraph({ spacing: { before: 600 }, children: [new TextRun({ text: meta.publico, size: 18, color: COLOR.gris, italics: true })] }));
    }
  }
  return bloques;
}

// ---------------------------------------------------------------------------
// Control de cambios, firmas y tabla de contenido
// ---------------------------------------------------------------------------
function tituloSinNumero(texto) {
  // Título de sección preliminar: no entra a la TOC (no usa HeadingLevel).
  return new Paragraph({
    style: 'TituloPreliminar',
    children: [new TextRun(texto)],
  });
}

function controlCambios(cambios, horizontal) {
  const ancho = anchoUtil(horizontal);
  const anchos = horizontal ? [1300, 1600, ancho - 1300 - 1600 - 2600, 2600] : [1100, 1400, ancho - 1100 - 1400 - 2200, 2200];
  return [
    tituloSinNumero('Control de cambios'),
    TABLA(['Versión', 'Fecha', 'Descripción del cambio', 'Responsable'], cambios.map((c) => [c.version, c.fecha, c.descripcion, c.responsable || '']), anchos, { tam: 18 }),
    ESPACIO(200),
  ];
}

function firmas(grupos, horizontal) {
  const ancho = anchoUtil(horizontal);
  const anchos = horizontal ? [1800, 4200, ancho - 6000] : [1500, 3600, ancho - 5100];
  const filas = [];
  grupos.forEach((g) => {
    g.personas.forEach((p, i) => {
      filas.push([i === 0 ? g.rol : '', `**${p.nombre}**`, p.cargo]);
    });
  });
  return [
    new Paragraph({ style: 'SubtituloPreliminar', children: [new TextRun('Elaboración, revisión y aprobación')] }),
    TABLA(['Rol', 'Nombre', 'Cargo'], filas, anchos, { tam: 18 }),
  ];
}

function tablaContenido() {
  return [
    tituloSinNumero('Tabla de contenido'),
    new Paragraph({
      spacing: { after: 160 },
      children: [new TextRun({ text: 'Si la tabla aparece vacía o desactualizada, haga clic derecho sobre ella y seleccione «Actualizar campos» (F9).', italics: true, size: 16, color: COLOR.gris })],
    }),
    new TableOfContents('Tabla de contenido', { hyperlink: true, headingStyleRange: '1-3' }),
  ];
}

// ---------------------------------------------------------------------------
// Documento
// ---------------------------------------------------------------------------
function estilos(horizontal) {
  return {
    default: {
      document: { run: { font: FUENTE, size: 20, color: COLOR.texto }, paragraph: { spacing: { line: 276 } } },
      heading1: {
        run: { font: FUENTE_TITULO, size: 34, color: COLOR.ancla },
        paragraph: { spacing: { before: 120, after: 200 }, keepNext: true, keepLines: true, border: { bottom: { style: BorderStyle.SINGLE, size: 12, color: COLOR.acento, space: 4 } } },
      },
      heading2: { run: { font: FUENTE_TITULO, size: 27, color: COLOR.ancla }, paragraph: { spacing: { before: 280, after: 120 }, keepNext: true, keepLines: true } },
      heading3: { run: { font: FUENTE_TITULO, size: 22, color: COLOR.tinta }, paragraph: { spacing: { before: 200, after: 80 }, keepNext: true, keepLines: true } },
    },
    paragraphStyles: [
      { id: 'Caption', name: 'Caption', basedOn: 'Normal', next: 'Normal', run: { size: 16, italics: true, color: COLOR.gris }, paragraph: { spacing: { before: 40, after: 200 } } },
      { id: 'TituloPreliminar', name: 'Título preliminar', basedOn: 'Normal', next: 'Normal', run: { font: FUENTE_TITULO, size: 34, color: COLOR.ancla }, paragraph: { spacing: { before: 120, after: 240 }, keepNext: true, border: { bottom: { style: BorderStyle.SINGLE, size: 12, color: COLOR.acento, space: 4 } } } },
      { id: 'SubtituloPreliminar', name: 'Subtítulo preliminar', basedOn: 'Normal', next: 'Normal', run: { font: FUENTE_TITULO, size: 24, color: COLOR.ancla }, paragraph: { spacing: { before: 240, after: 120 }, keepNext: true } },
      { id: 'TOC1', name: 'toc 1', basedOn: 'Normal', next: 'Normal', run: { bold: true, color: COLOR.ancla }, paragraph: { spacing: { before: 120, after: 40 } } },
      { id: 'TOC2', name: 'toc 2', basedOn: 'Normal', next: 'Normal', paragraph: { indent: { left: 300 }, spacing: { after: 20 } } },
      { id: 'TOC3', name: 'toc 3', basedOn: 'Normal', next: 'Normal', run: { size: 18 }, paragraph: { indent: { left: 600 }, spacing: { after: 20 } } },
    ],
  };
}

function numeracion() {
  return {
    config: [
      {
        reference: 'vinetas',
        levels: [
          { level: 0, format: LevelFormat.BULLET, text: '●', alignment: AlignmentType.LEFT, style: { run: { color: COLOR.acento, size: 14 }, paragraph: { indent: { left: 400, hanging: 260 } } } },
          { level: 1, format: LevelFormat.BULLET, text: '○', alignment: AlignmentType.LEFT, style: { run: { color: COLOR.ancla, size: 14 }, paragraph: { indent: { left: 800, hanging: 260 } } } },
        ],
      },
      ...Array.from({ length: 40 }, (_, i) => ({
        reference: i === 0 ? 'pasos' : `pasos${i}`,
        levels: [{ level: 0, format: LevelFormat.DECIMAL, text: '%1.', alignment: AlignmentType.LEFT, style: { run: { bold: true, color: COLOR.ancla }, paragraph: { indent: { left: 420, hanging: 300 } } } }],
      })),
    ],
  };
}

/** Lista numerada independiente (reinicia en 1). */
let contadorListas = 0;
function PASOS(items) {
  contadorListas += 1;
  const ref = `pasos${contadorListas}`;
  return items.map((t) => NUMERADA(t, ref));
}

/**
 * Construye el documento completo.
 * @param {object} cfg { meta, horizontal, cambios, firmas, contenido[] }
 */
function construirDocumento(cfg) {
  const horizontal = !!cfg.horizontal;
  const fuentes = [
    { name: 'Poppins', data: leer('Poppins-regular.ttf'), characterSet: CharacterSet.ANSI },
    { name: 'Poppins SemiBold', data: leer('Poppins-semibold.ttf'), characterSet: CharacterSet.ANSI },
  ];
  return new Document({
    creator: SUBDIRECCION,
    title: `${cfg.meta.titulo.replace(/\n/g, ' ')} – SICODIS`,
    description: cfg.meta.subtitulo,
    features: { updateFields: true },
    fonts: fuentes,
    styles: estilos(horizontal),
    numbering: numeracion(),
    sections: [
      {
        properties: {
          titlePage: true,
          page: {
            size: { width: CARTA.ancho, height: CARTA.alto, orientation: horizontal ? PageOrientation.LANDSCAPE : PageOrientation.PORTRAIT },
            margin: { top: MARGEN.sup, bottom: MARGEN.inf, left: MARGEN.izq, right: MARGEN.der, header: MARGEN.enc, footer: MARGEN.pie },
          },
        },
        headers: { default: encabezado(cfg.meta, horizontal), first: new Header({ children: [new Paragraph({ children: [] })] }) },
        footers: { default: pie(horizontal), first: new Footer({ children: [new Paragraph({ children: [] })] }) },
        children: [
          ...portada(cfg.meta, horizontal),
          SALTO(),
          ...controlCambios(cfg.cambios, horizontal),
          ...(cfg.firmas ? firmas(cfg.firmas, horizontal) : []),
          SALTO(),
          ...tablaContenido(),
          ...cfg.contenido,
        ],
      },
    ],
  });
}

module.exports = {
  COLOR, FUENTE, FUENTE_TITULO, SUBDIRECCION, DIRECCION, ASSETS, CAPTURAS,
  anchoUtil, imagen, celda, tablaFija, runs, P, H1, H2, H3, SUBT, VINETA, NUMERADA, PASOS, SALTO, ESPACIO,
  CODIGO, NOTA, TABLA, FIGURA, LEYENDA, construirDocumento, SIN_BORDES, borde, BORDES,
  docx: require('docx'),
};
