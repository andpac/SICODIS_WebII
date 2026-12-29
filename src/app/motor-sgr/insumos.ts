/**
 * Insumos de la distribución: plantillas SICODIS, validación y normalización.
 *
 * Sigue el patrón del sistema anterior (`ValidacionIAC.LeerHojasExcel*` y
 * `CargueRecursosFuncionamiento.ValidarFilas`): cada insumo se describe con una
 * plantilla declarativa —columnas, tipo, obligatoriedad, llave única— y un único
 * validador la aplica. Agregar un insumo es agregar una definición, no código.
 *
 * Las plantillas son de formato largo con llave DIVIPOLA a 5 dígitos (el mismo
 * esquema canónico de `scripts/insumos_pr`). `00000` identifica el total nacional.
 *
 * Este módulo es puro (sin Angular ni ExcelJS): recibe la hoja ya leída como
 * matriz de celdas, para poder ejecutarse en el hilo principal o en el worker.
 */

import { D, Dec } from './decimal';
import { InsumosCorrida } from './corrida';
import { normalizarDane, totales as crearTotales, variables as crearVariables, VariablesAnio, Totales } from './modelo';
import { DEPARTAMENTOS } from './regiones';

export const CODIGO_NACIONAL = '00000';

/**
 * Territorios sin municipio cuya AIL recibe otra entidad. San Andrés isla (88001)
 * no es un municipio: su AIL la recibe la gobernación del Archipiélago (88000),
 * como en la distribución de la SDRT.
 */
export const BENEFICIARIO_AIL_SUSTITUTO: ReadonlyMap<string, string> = new Map([['88001', '88000']]);
const MAX_HALLAZGOS = 200;

export type TipoColumna = 'dane' | 'anio' | 'entero' | 'decimal' | 'texto' | 'categoria';

export interface ColumnaPlantilla {
  clave: string;
  titulo: string;
  tipo: TipoColumna;
  obligatorio: boolean;
  descripcion: string;
}

export interface PlantillaInsumo {
  insumoId: string;
  titulo: string;
  /** Uso del insumo dentro del motor (se muestra al usuario). */
  usoMotor: string;
  /** Si el motor no puede correr sin este insumo. */
  requerido: boolean;
  columnas: ColumnaPlantilla[];
  /** Columnas que identifican una fila de forma única. */
  claveUnica: string[];
  /** Filas de ejemplo para la plantilla descargable. */
  ejemplo: (string | number | null)[][];
  /** Reglas de contenido propias del insumo, después de las de forma. */
  reglas?: (filas: FilaInsumo[]) => HallazgoInsumo[];
}

/** Fila normalizada: valores JSON-seguros (los montos van como texto decimal exacto). */
export type FilaInsumo = Record<string, string | number | null>;

export interface HallazgoInsumo {
  severidad: 'error' | 'advertencia';
  /** Línea del archivo (1 = encabezado); 0 si es un hallazgo del insumo completo. */
  linea: number;
  columna?: string;
  mensaje: string;
}

export interface ResultadoLectura {
  filas: FilaInsumo[];
  hallazgos: HallazgoInsumo[];
  errores: number;
  advertencias: number;
}

/** Insumo cargado y validado, tal como se persiste en el navegador. */
export interface InsumoNormalizado {
  insumoId: string;
  idBienio: number;
  version: number;
  nombreArchivo: string;
  fechaCarga: string;
  filas: FilaInsumo[];
  hallazgos: HallazgoInsumo[];
}

// ---------------------------------------------------------------------------
// Definiciones
// ---------------------------------------------------------------------------

const col = (clave: string, titulo: string, tipo: TipoColumna, obligatorio: boolean, descripcion: string): ColumnaPlantilla =>
  ({ clave, titulo, tipo, obligatorio, descripcion });

const COD = col('codigo_dane', 'codigo_dane', 'dane', true, 'Código DIVIPOLA a 5 dígitos (departamento DD000, municipio DDMMM, nacional 00000).');
const NOMBRE = col('nombre', 'nombre', 'texto', false, 'Nombre de la entidad (informativo).');
const ANIO = col('anio', 'anio', 'anio', true, 'Año de la vigencia (p. ej. 2027).');

export const PLANTILLAS: readonly PlantillaInsumo[] = [
  {
    insumoId: 'proyecciones', titulo: 'Proyecciones de ingresos corrientes (MME / PR)', requerido: true,
    usoMotor: 'Base de la tabla 2: ingresos corrientes proyectados de cada año del Plan de Recursos.',
    columnas: [ANIO, col('ingresos_corrientes', 'ingresos_corrientes', 'decimal', true, 'Ingresos corrientes proyectados del año, en pesos.')],
    claveUnica: ['anio'],
    ejemplo: [[2027, 10494962083559], [2028, 10322145000000]],
    reglas: filas => filas.length < 2
      ? [{ severidad: 'advertencia', linea: 0, mensaje: 'Solo hay un año de proyección: la AIL se compensa por bienio y requiere dos años.' }]
      : [],
  },
  {
    insumoId: 'poblacion', titulo: 'Población (DANE)', requerido: true,
    usoMotor: 'Factor de población de la AIL (0,4), la AIR (0,4) y el FONPET (0,1). Incluya la fila nacional 00000 de cada año.',
    columnas: [COD, NOMBRE, ANIO, col('poblacion', 'poblacion', 'entero', true, 'Población total proyectada.')],
    claveUnica: ['codigo_dane', 'anio'],
    ejemplo: [['00000', 'Total nacional', 2027, 53110609], ['05000', 'Antioquia', 2027, 6994792], ['05001', 'Medellín', 2027, 2653729]],
    reglas: filas => exigirNacionalPorAnio(filas, 'poblacion'),
  },
  {
    insumoId: 'nbi', titulo: 'Necesidades Básicas Insatisfechas (DANE)', requerido: true,
    usoMotor: 'Factor de pobreza de la AIL (0,6), la AIR (0,5) y el FONPET (0,1), y elegibilidad de la AIL. Incluya la fila nacional 00000.',
    columnas: [COD, NOMBRE, col('anio', 'anio', 'anio', false, 'Opcional: si se omite, el NBI aplica a todos los años.'),
      col('nbi', 'nbi', 'decimal', true, 'NBI total en porcentaje (p. ej. 14,28).')],
    claveUnica: ['codigo_dane', 'anio'],
    ejemplo: [['00000', 'Total nacional', null, 14.28], ['05000', 'Antioquia', null, 10.67], ['05001', 'Medellín', null, 5.6]],
    reglas: filas => filas.some(f => f['codigo_dane'] === CODIGO_NACIONAL)
      ? [] : [{ severidad: 'error', linea: 0, mensaje: 'Falta la fila nacional (00000): el NBI nacional es el denominador de las fórmulas.' }],
  },
  {
    insumoId: 'desempleo', titulo: 'Tasa de desempleo (DANE / DDS)', requerido: true,
    usoMotor: 'Factor de desempleo de la AIR (0,1). Departamentos (DD000) y fila nacional 00000 por año.',
    columnas: [COD, NOMBRE, ANIO, col('tasa_desempleo', 'tasa_desempleo', 'decimal', true, 'Tasa de desempleo en porcentaje.')],
    claveUnica: ['codigo_dane', 'anio'],
    ejemplo: [['00000', 'Total nacional', 2027, 10.69], ['05000', 'Antioquia', 2027, 10.1]],
    reglas: filas => [
      ...exigirNacionalPorAnio(filas, 'tasa de desempleo'),
      ...filas.filter(f => f['codigo_dane'] !== CODIGO_NACIONAL && !DEPARTAMENTOS.includes(String(f['codigo_dane'])))
        .slice(0, 5).map(f => ({ severidad: 'advertencia' as const, linea: Number(f['_linea']),
          mensaje: `${f['codigo_dane']} no es un departamento: la AIR solo usa el desempleo departamental.` })),
    ],
  },
  {
    insumoId: 'ppnc', titulo: 'Pasivo pensional no cubierto — PPNC (MHCP)', requerido: true,
    usoMotor: 'Factor principal del FONPET (0,8). Solo participan las entidades con PPNC certificado positivo.',
    columnas: [COD, NOMBRE, col('ppnc', 'ppnc', 'decimal', true, 'PPNC certificado por la DGRESS, en pesos.')],
    claveUnica: ['codigo_dane'],
    ejemplo: [['05000', 'Antioquia', 1250000000000], ['05001', 'Medellín', 480000000000]],
  },
  {
    insumoId: 'porcentaje-fae-fonpet', titulo: 'Reparto del ahorro FAE / FONPET (MHCP)', requerido: false,
    usoMotor: 'Porcentaje del SGR para FAE y FONPET. Si no se carga, se usa la referencia 2,25% / 2,25%. Fila opcional FONPET_GRUPO1: % del FONPET para departamentos y Bogotá (si se omite, sale del PPNC).',
    columnas: [col('concepto', 'concepto', 'texto', true, 'FAE, FONPET u (opcional) FONPET_GRUPO1.'),
      col('porcentaje', 'porcentaje', 'decimal', true, 'FAE y FONPET: % del total del SGR (suman 4,5). FONPET_GRUPO1: % del FONPET para el Grupo 1.')],
    claveUnica: ['concepto'],
    ejemplo: [['FAE', 2.25], ['FONPET', 2.25]],
    reglas: reglasAhorro,
  },
  {
    insumoId: 'ad-beneficiario', titulo: 'Asignaciones Directas por beneficiario (ANH / ANM)', requerido: false,
    usoMotor: 'Base del FAE (junto con AIR y AIL) y conciliación con el 25% de AD de la tabla 2 (num. 3.3.iv).',
    columnas: [COD, NOMBRE, ANIO, col('ad_20', 'ad_20', 'decimal', true, 'AD 20% en pesos.'), col('ad_5', 'ad_5', 'decimal', false, 'AD 5% anticipadas en pesos.')],
    claveUnica: ['codigo_dane', 'anio'],
    ejemplo: [['50000', 'Meta', 2027, 85000000000, 21000000000], ['85001', 'Yopal', 2027, 12000000000, 3000000000]],
  },
  {
    insumoId: 'categorias-municipales', titulo: 'Categorías municipales (SGP)', requerido: false,
    usoMotor: 'Elegibilidad de la AIL: categorías 4, 5 y 6 son elegibles aunque su NBI sea bajo. Especial = E o 0.',
    columnas: [COD, NOMBRE, col('categoria', 'categoria', 'categoria', true, 'E (especial) o 1 a 6.')],
    claveUnica: ['codigo_dane'],
    ejemplo: [['05001', 'Medellín', 'E'], ['05002', 'Abejorral', 6]],
  },
  {
    insumoId: 'ail-bienio-anterior', titulo: 'AIL apropiada en el bienio anterior (SICODIS)', requerido: false,
    usoMotor: 'Piso de la compensación del 75% de la AIL (num. 3.1.1.2.2). Sin él, el primer bienio no se compensa.',
    columnas: [COD, NOMBRE, col('ail_bienio_anterior', 'ail_bienio_anterior', 'decimal', true, 'AIL de ingresos corrientes apropiada en el bienio anterior, en pesos.')],
    claveUnica: ['codigo_dane'],
    ejemplo: [['05002', 'Abejorral', 4500000000]],
  },
];

export const PLANTILLA_POR_INSUMO: ReadonlyMap<string, PlantillaInsumo> = new Map(PLANTILLAS.map(p => [p.insumoId, p]));

function exigirNacionalPorAnio(filas: FilaInsumo[], variable: string): HallazgoInsumo[] {
  const anios = new Set(filas.map(f => f['anio']));
  const conNacional = new Set(filas.filter(f => f['codigo_dane'] === CODIGO_NACIONAL).map(f => f['anio']));
  const faltan = [...anios].filter(a => !conNacional.has(a)).sort();
  return faltan.length
    ? [{ severidad: 'error', linea: 0, mensaje: `Falta la fila nacional (00000) de ${variable} para: ${faltan.join(', ')}.` }]
    : [];
}

function reglasAhorro(filas: FilaInsumo[]): HallazgoInsumo[] {
  const hallazgos: HallazgoInsumo[] = [];
  const por = new Map(filas.map(f => [String(f['concepto']).toUpperCase(), f['porcentaje']]));
  for (const c of ['FAE', 'FONPET']) {
    if (!por.has(c)) { hallazgos.push({ severidad: 'error', linea: 0, mensaje: `Falta la fila ${c}.` }); }
  }
  const otros = [...por.keys()].filter(k => k !== 'FAE' && k !== 'FONPET' && k !== 'FONPET_GRUPO1');
  if (otros.length) { hallazgos.push({ severidad: 'error', linea: 0, mensaje: `Conceptos no reconocidos: ${otros.join(', ')} (use FAE, FONPET y opcionalmente FONPET_GRUPO1).` }); }
  if (por.has('FONPET_GRUPO1') && new D(String(por.get('FONPET_GRUPO1'))).gt(100)) {
    hallazgos.push({ severidad: 'error', linea: 0, mensaje: 'FONPET_GRUPO1 debe estar entre 0 y 100.' });
  }
  if (por.has('FAE') && por.has('FONPET')) {
    const suma = new D(String(por.get('FAE'))).plus(new D(String(por.get('FONPET'))));
    if (!suma.eq('4.5')) { hallazgos.push({ severidad: 'error', linea: 0, mensaje: `FAE + FONPET suman ${suma.toString()}%; deben sumar 4,5% (art. 22 Ley 2056).` }); }
    if (new D(String(por.get('FAE'))).lt('2.25')) { hallazgos.push({ severidad: 'error', linea: 0, mensaje: 'El FAE no puede ser inferior al 50% del ahorro (num. 9 art. 22).' }); }
  }
  return hallazgos;
}

// ---------------------------------------------------------------------------
// Validación y normalización
// ---------------------------------------------------------------------------

/** Quita tildes, espacios y mayúsculas para comparar encabezados. */
function normalizarEncabezado(texto: unknown): string {
  const t = String(texto ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase().replace(/[\s.]+/g, '_');
  return t === 'ano' ? 'anio' : t; // «Año» sin tilde queda «ano»
}

/**
 * Convierte el contenido de una celda numérica a texto decimal exacto.
 * Acepta números de Excel y texto con formato colombiano ("1.234.567,89") o
 * internacional ("1234567.89"). Devuelve null si no es numérico.
 */
export function aDecimal(valor: unknown): string | null {
  if (valor === null || valor === undefined || valor === '') { return null; }
  if (typeof valor === 'number') { return Number.isFinite(valor) ? new D(valor).toString() : null; }
  let texto = String(valor).trim().replace(/[$\s]/g, '');
  if (!texto) { return null; }
  if (texto.includes(',') && texto.includes('.')) {
    texto = texto.lastIndexOf(',') > texto.lastIndexOf('.') ? texto.replace(/\./g, '').replace(',', '.') : texto.replace(/,/g, '');
  } else if (texto.includes(',')) {
    texto = texto.replace(',', '.');
  } else if ((texto.match(/\./g) ?? []).length > 1) {
    texto = texto.replace(/\./g, '');
  }
  if (!/^-?\d+(\.\d+)?$/.test(texto)) { return null; }
  return new D(texto).toString();
}

/** Valor de celda de ExcelJS aplanado (resultado de fórmula, texto enriquecido, hipervínculo). */
export function valorCelda(valor: unknown): unknown {
  if (valor && typeof valor === 'object') {
    const v = valor as Record<string, unknown>;
    if ('result' in v) { return v['result']; }
    if ('richText' in v && Array.isArray(v['richText'])) { return (v['richText'] as { text: string }[]).map(t => t.text).join(''); }
    if ('text' in v) { return v['text']; }
    if (v instanceof Date) { return v; }
  }
  return valor;
}

/**
 * Valida una hoja contra la plantilla del insumo y la normaliza.
 *
 * @param matriz Filas de la hoja; la primera es el encabezado.
 */
export function validarInsumo(plantilla: PlantillaInsumo, matriz: unknown[][]): ResultadoLectura {
  const hallazgos: HallazgoInsumo[] = [];
  const agregar = (h: HallazgoInsumo) => { if (hallazgos.length < MAX_HALLAZGOS) { hallazgos.push(h); } };

  if (!matriz.length) {
    return resumir([], [{ severidad: 'error', linea: 0, mensaje: 'La hoja está vacía.' }]);
  }

  const encabezado = matriz[0].map(normalizarEncabezado);
  const posicion = new Map<string, number>();
  for (const c of plantilla.columnas) {
    const i = encabezado.indexOf(normalizarEncabezado(c.titulo));
    if (i >= 0) { posicion.set(c.clave, i); } else if (c.obligatorio) {
      agregar({ severidad: 'error', linea: 1, columna: c.titulo, mensaje: `Falta la columna obligatoria «${c.titulo}».` });
    }
  }
  if (hallazgos.some(h => h.severidad === 'error')) { return resumir([], hallazgos); }

  const filas: FilaInsumo[] = [];
  const vistos = new Map<string, number>();
  for (let r = 1; r < matriz.length; r++) {
    const celdas = matriz[r] ?? [];
    const linea = r + 1;
    if (celdas.every(v => valorCelda(v) === null || valorCelda(v) === undefined || String(valorCelda(v)).trim() === '')) { continue; }

    const fila: FilaInsumo = { _linea: linea };
    let filaValida = true;
    for (const c of plantilla.columnas) {
      const i = posicion.get(c.clave);
      const bruto = i === undefined ? null : valorCelda(celdas[i]);
      const vacio = bruto === null || bruto === undefined || String(bruto).trim() === '';
      if (vacio) {
        if (c.obligatorio) { agregar({ severidad: 'error', linea, columna: c.titulo, mensaje: 'Valor vacío en campo obligatorio.' }); filaValida = false; }
        fila[c.clave] = null;
        continue;
      }
      const convertido = convertir(c, bruto);
      if (convertido.error) {
        agregar({ severidad: 'error', linea, columna: c.titulo, mensaje: convertido.error });
        filaValida = false;
      } else {
        fila[c.clave] = convertido.valor ?? null;
      }
    }
    if (!filaValida) { continue; }

    const clave = plantilla.claveUnica.map(k => String(fila[k] ?? '')).join('|');
    if (vistos.has(clave)) {
      agregar({ severidad: 'error', linea, mensaje: `Registro duplicado (${plantilla.claveUnica.join(' + ')} = ${clave}); ya aparece en la línea ${vistos.get(clave)}.` });
      continue;
    }
    vistos.set(clave, linea);
    filas.push(fila);
  }

  if (!filas.length) {
    agregar({ severidad: 'error', linea: 0, mensaje: 'El archivo no tiene registros válidos de detalle.' });
  } else if (plantilla.reglas) {
    plantilla.reglas(filas).forEach(agregar);
  }
  return resumir(filas, hallazgos);
}

function convertir(c: ColumnaPlantilla, bruto: unknown): { valor?: string | number | null; error?: string } {
  switch (c.tipo) {
    case 'texto':
      return { valor: String(bruto).trim() };
    case 'dane': {
      try {
        return { valor: normalizarDane(typeof bruto === 'number' ? Math.trunc(bruto) : String(bruto)) };
      } catch (e) {
        return { error: (e as Error).message };
      }
    }
    case 'anio': {
      const n = Number(aDecimal(bruto));
      return Number.isInteger(n) && n >= 1993 && n <= 2100 ? { valor: n } : { error: `Año no válido: ${bruto} (rango permitido 1993–2100).` };
    }
    case 'categoria': {
      const t = String(bruto).trim().toUpperCase();
      if (t === 'E' || t === 'ESPECIAL') { return { valor: 0 }; }
      const n = Number(t);
      return Number.isInteger(n) && n >= 0 && n <= 6 ? { valor: n } : { error: `Categoría no válida: ${bruto} (use E o 1 a 6).` };
    }
    case 'entero':
    case 'decimal': {
      const d = aDecimal(bruto);
      if (d === null) { return { error: `El valor «${bruto}» no es numérico.` }; }
      if (d.startsWith('-')) { return { error: `Valor negativo no permitido: ${bruto}.` }; }
      if (c.tipo === 'entero' && !new D(d).isInteger()) { return { error: `Se esperaba un número entero: ${bruto}.` }; }
      return { valor: d };
    }
  }
}

function resumir(filas: FilaInsumo[], hallazgos: HallazgoInsumo[]): ResultadoLectura {
  return {
    filas, hallazgos,
    errores: hallazgos.filter(h => h.severidad === 'error').length,
    advertencias: hallazgos.filter(h => h.severidad === 'advertencia').length,
  };
}

// ---------------------------------------------------------------------------
// De insumos normalizados a la entrada del motor
// ---------------------------------------------------------------------------

export interface PreparacionCorrida {
  insumos: InsumosCorrida;
  avisos: string[];
}

/** Insumos obligatorios que faltan para poder ejecutar. */
export function insumosFaltantes(cargados: Iterable<string>): PlantillaInsumo[] {
  const ids = new Set(cargados);
  return PLANTILLAS.filter(p => p.requerido && !ids.has(p.insumoId));
}

/**
 * Construye la entrada del motor a partir de los insumos cargados.
 *
 * @param anioInicial Primer año del bienio seleccionado; la corrida cubre hasta
 *   diez años desde él, según las proyecciones disponibles.
 */
export function prepararCorrida(cargados: InsumoNormalizado[], anioInicial: number): PreparacionCorrida {
  const por = new Map(cargados.map(i => [i.insumoId, i.filas]));
  const faltan = insumosFaltantes(por.keys());
  if (faltan.length) {
    throw new Error('Faltan insumos obligatorios: ' + faltan.map(p => p.titulo).join(', '));
  }
  const avisos: string[] = [];
  const txt = (f: FilaInsumo, k: string) => String(f[k]);

  const ingresos = new Map<number, Dec>();
  for (const f of por.get('proyecciones')!) {
    const a = Number(f['anio']);
    if (a >= anioInicial && a < anioInicial + 10) { ingresos.set(a, new D(txt(f, 'ingresos_corrientes'))); }
  }
  const anios = [...ingresos.keys()].sort((a, b) => a - b);
  if (!anios.length) { throw new Error(`Las proyecciones no tienen años desde ${anioInicial}.`); }

  // Índices por código y año.
  const poblacion = new Map<string, Map<number, string>>();
  for (const f of por.get('poblacion')!) {
    const m = poblacion.get(txt(f, 'codigo_dane')) ?? new Map<number, string>();
    m.set(Number(f['anio']), txt(f, 'poblacion'));
    poblacion.set(txt(f, 'codigo_dane'), m);
  }
  const nbiFijo = new Map<string, string>();
  const nbiAnual = new Map<string, Map<number, string>>();
  for (const f of por.get('nbi')!) {
    if (f['anio'] === null) { nbiFijo.set(txt(f, 'codigo_dane'), txt(f, 'nbi')); } else {
      const m = nbiAnual.get(txt(f, 'codigo_dane')) ?? new Map<number, string>();
      m.set(Number(f['anio']), txt(f, 'nbi'));
      nbiAnual.set(txt(f, 'codigo_dane'), m);
    }
  }
  const desempleo = new Map<string, Map<number, string>>();
  for (const f of por.get('desempleo')!) {
    const m = desempleo.get(txt(f, 'codigo_dane')) ?? new Map<number, string>();
    m.set(Number(f['anio']), txt(f, 'tasa_desempleo'));
    desempleo.set(txt(f, 'codigo_dane'), m);
  }
  const ppnc = new Map(por.get('ppnc')!.map(f => [txt(f, 'codigo_dane'), txt(f, 'ppnc')]));

  /** Valor del año o, en su defecto, el último año anterior disponible. */
  const usados = new Set<string>();
  const delAnio = (serie: Map<number, string> | undefined, anio: number, etiqueta: string): string | null => {
    if (!serie) { return null; }
    if (serie.has(anio)) { return serie.get(anio)!; }
    const previos = [...serie.keys()].filter(a => a < anio).sort((a, b) => b - a);
    if (previos.length) {
      usados.add(`${etiqueta}: ${anio} usa el dato de ${previos[0]}`);
      return serie.get(previos[0])!;
    }
    return null;
  };
  const nbiDe = (cod: string, anio: number) => delAnio(nbiAnual.get(cod), anio, 'NBI') ?? nbiFijo.get(cod) ?? null;

  // Municipios: entidades no departamentales con NBI. Las que solo traen población
  // (p. ej. áreas no municipalizadas) no pueden evaluarse para la AIL y se excluyen.
  const conNbi = new Set<string>([...nbiFijo.keys(), ...nbiAnual.keys()]);
  const esMunicipio = (c: string) => c !== CODIGO_NACIONAL && !DEPARTAMENTOS.includes(c);
  const municipios = [...conNbi].filter(esMunicipio).sort();
  const sinNbi = [...poblacion.keys()].filter(c => esMunicipio(c) && !conNbi.has(c)).sort();
  if (sinNbi.length) {
    avisos.push(`${sinNbi.length} entidad(es) con población pero sin NBI quedan fuera de la AIL y del FONPET: ` +
      sinNbi.slice(0, 5).join(', ') + (sinNbi.length > 5 ? ' …' : '') + '.');
  }

  const variablesDepartamentos: VariablesAnio[] = [];
  const variablesMunicipios: VariablesAnio[] = [];
  const totales = new Map<number, Totales>();

  for (const anio of anios) {
    for (const cod of DEPARTAMENTOS) {
      variablesDepartamentos.push(crearVariables({
        codigo: cod, anio,
        poblacion: delAnio(poblacion.get(cod), anio, 'Población'),
        nbi: nbiDe(cod, anio),
        desempleo: delAnio(desempleo.get(cod), anio, 'Desempleo'),
        ppnc: ppnc.get(cod) ?? null,
      }));
    }
    for (const cod of municipios) {
      const sustituto = BENEFICIARIO_AIL_SUSTITUTO.get(cod);
      variablesMunicipios.push(crearVariables({
        codigo: sustituto ?? cod, anio,
        poblacion: delAnio(poblacion.get(cod), anio, 'Población'),
        nbi: nbiDe(cod, anio),
        // El PPNC del sustituto ya está en su registro departamental: no se duplica.
        ppnc: sustituto ? null : ppnc.get(cod) ?? null,
      }));
    }
    const nbiNacional = nbiDe(CODIGO_NACIONAL, anio);
    if (!nbiNacional) { throw new Error(`No hay NBI nacional (00000) para ${anio}.`); }
    totales.set(anio, crearTotales({
      anio, nbiNacional,
      poblacionNacional: delAnio(poblacion.get(CODIGO_NACIONAL), anio, 'Población nacional'),
      desempleoNacional: delAnio(desempleo.get(CODIGO_NACIONAL), anio, 'Desempleo nacional'),
    }));
  }
  if (usados.size) {
    avisos.push(`Se completaron ${usados.size} series con el último año disponible (p. ej. ${[...usados][0]}).`);
  }

  const insumos: InsumosCorrida = { anios, ingresosCorrientes: ingresos, variablesDepartamentos, variablesMunicipios, totales };

  const categorias = por.get('categorias-municipales');
  if (categorias) {
    insumos.categorias = new Map(categorias.map(f => [BENEFICIARIO_AIL_SUSTITUTO.get(txt(f, 'codigo_dane')) ?? txt(f, 'codigo_dane'), Number(f['categoria'])]));
  } else {
    avisos.push('Sin categorías municipales: la elegibilidad de la AIL se evalúa solo por NBI.');
  }
  const anterior = por.get('ail-bienio-anterior');
  if (anterior) { insumos.ailBienioAnterior = new Map(anterior.map(f => [txt(f, 'codigo_dane'), new D(txt(f, 'ail_bienio_anterior'))])); }

  const ad = por.get('ad-beneficiario');
  if (ad) {
    insumos.adPorBeneficiario = new Map();
    for (const f of ad) {
      const anio = Number(f['anio']);
      const m = insumos.adPorBeneficiario.get(anio) ?? new Map<string, Dec>();
      const valor = new D(txt(f, 'ad_20')).plus(f['ad_5'] === null ? 0 : new D(txt(f, 'ad_5')));
      m.set(txt(f, 'codigo_dane'), (m.get(txt(f, 'codigo_dane')) ?? new D(0)).plus(valor));
      insumos.adPorBeneficiario.set(anio, m);
    }
  }
  const ahorro = por.get('porcentaje-fae-fonpet');
  if (ahorro) {
    const pctDe = (c: string) => new D(String(ahorro.find(f => String(f['concepto']).toUpperCase() === c)!['porcentaje'])).div(100);
    insumos.ahorro = { fae: pctDe('FAE'), fonpet: pctDe('FONPET') };
    if (ahorro.some(f => String(f['concepto']).toUpperCase() === 'FONPET_GRUPO1')) { insumos.pesoGrupo1Fonpet = pctDe('FONPET_GRUPO1'); }
  }
  return { insumos, avisos };
}
