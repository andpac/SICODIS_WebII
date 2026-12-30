/**
 * Instrucción de Abono a Cuenta (IAC) mensual del SGR.
 *
 * Replica `sp_SGR_IAC_CA_CalcularIAC` (DIFP_SICODIS, versión del 2026-10-08):
 *
 *  1. Por fórmula: recaudo × % del concepto × (presupuesto entidad / presupuesto concepto).
 *  2. Asignaciones Directas: no se calculan; son las determinaciones del MME.
 *  3. FAE, FONPET, Funcionamiento, SSEC y Fiscalización cierran su residuo de
 *     redondeo en su última entidad, según el orden de `SGR_IAC_CA_EntidadesOrden`.
 *  4. La diferencia restante contra el recaudo se lleva a la AIL (concepto 69).
 *
 * Diferencias deliberadas con el procedimiento, que nunca cambian una cifra en silencio:
 *  - Aritmética decimal exacta en lugar de FLOAT, y cruces comparados al centavo.
 *  - Una determinación del MME para una entidad sin presupuesto se incluye y se
 *    advierte; el procedimiento la descarta y carga su valor a la AIL.
 *  - Un cierre mayor que el explicable por redondeo es un error, no un ajuste normal.
 */

import { D, Dec, DecLike, PRECISION_INTERNA, conPrecision, cuantizar, dec, formatear, sumar } from './decimal';
import { Severidad } from './verificacion';

export type OrigenIac = 'formula' | 'mme';

export interface ConceptoIac {
  /** Identificador en la tabla `Conceptos` de SICODIS. */
  readonly id: number;
  readonly nombre: string;
  /** Porcentaje del recaudo; `null` en los conceptos no aforados, que no tienen. */
  readonly porcentaje: string | null;
  readonly origen: OrigenIac;
  /** Cierra su propio residuo de redondeo antes del cierre general. */
  readonly cierrePropio: boolean;
}

function concepto(id: number, nombre: string, porcentaje: string | null, origen: OrigenIac = 'formula', cierrePropio = false): ConceptoIac {
  return { id, nombre, porcentaje, origen, cierrePropio };
}

/** Conceptos de la IAC, con los porcentajes de `SGR_IAC_CA_AsignacionParticipacionPorcentual`. */
export const CONCEPTOS_IAC: readonly ConceptoIac[] = [
  concepto(56, 'Asignaciones Directas (20%)', '20', 'mme'),
  concepto(57, 'Asignaciones Directas Anticipadas (5%)', '5', 'mme'),
  concepto(60, 'Inversión Regional - Departamentos', '20.4'),
  concepto(61, 'Inversión Regional - Regiones', '13.6'),
  concepto(62, 'Inversión Local - Pueblos Indígenas - Ambiente', '0.133333333333333'),
  concepto(63, 'Inversión Local - Pueblos Indígenas', '0.866666666666667'),
  concepto(64, 'Inversión Local - NARP - Ambiente', '0.146666666666667'),
  concepto(65, 'Inversión Local - NARP', '0.953333333333333'),
  concepto(66, 'Inversión Local - Rrom - Ambiente', '0.029333333333333'),
  concepto(67, 'Inversión Local - Rrom', '0.190666666666667'),
  concepto(68, 'Inversión Local - Municipios - Ambiente', '1.69066666666667'),
  concepto(69, 'Inversión Local - Municipios (NBI y categorías 4 a 6)', '10.9893333333333'),
  concepto(71, 'Ciencia, Tecnología e Innovación - Ambiente', '2'),
  concepto(73, 'Ciencia, Tecnología e Innovación', '8'),
  concepto(74, 'Asignación Ambiental', '1'),
  concepto(75, 'Fondo de Ahorro y Estabilización (FAE)', '2.25', 'formula', true),
  concepto(76, 'FONPET', '2.25', 'formula', true),
  concepto(77, 'Funcionamiento', '1', 'formula', true),
  concepto(78, 'Seguimiento, Evaluación y Control (SSEC)', '1', 'formula', true),
  concepto(79, 'Municipios Río Magdalena y Canal del Dique', '0.5'),
  concepto(80, 'Asignación para la Paz', '7'),
  concepto(84, 'Fiscalización', '1', 'formula', true),
  concepto(115, 'Asignaciones Directas (20%) - No aforadas', null, 'mme'),
  concepto(116, 'Asignaciones Directas Anticipadas (5%) - No aforadas', null, 'mme'),
];

/** Concepto que absorbe la diferencia final contra el recaudo. */
export const CONCEPTO_CIERRE_IAC = 69;

export const CONCEPTO_FUNCIONAMIENTO = 77;
/** «Funcionamiento (Recursos por distribuir)»: recibe lo que supera el presupuesto de las demás. */
export const ENTIDAD_POR_DISTRIBUIR = 'FU043';

export interface ValorEntidadIac {
  /** Código de cinco caracteres: DANE (`05001`) o de fondo o entidad (`FI005`). */
  readonly codigoEntidad: string;
  readonly idConcepto: number;
  readonly valor: DecLike;
}

export interface InsumosIac {
  /** Total a distribuir del mes reportado por el MHCP (ANH + ANM). */
  readonly recaudo: DecLike;
  /** Presupuesto del bienio por entidad y concepto. */
  readonly presupuesto: readonly ValorEntidadIac[];
  /** Determinaciones del MME: conceptos 56, 57, 115 y 116. */
  readonly determinacionesMme: readonly ValorEntidadIac[];
  /** Códigos en el orden de `SGR_IAC_CA_EntidadesOrden`, del primero al último. */
  readonly ordenEntidades: readonly string[];
  /** Totales de Directas de ANH + ANM, para cruzarlos con el MME. */
  readonly totalesAgencias?: { readonly ad20: DecLike; readonly ad5: DecLike };
  readonly conceptos?: readonly ConceptoIac[];
  /**
   * Funcionamiento ya distribuido en el bienio, antes de este mes. Limita a cada
   * entidad al saldo de su presupuesto; sin este insumo no se aplica el tope.
   */
  readonly acumuladoFuncionamiento?: readonly { readonly codigoEntidad: string; readonly valor: DecLike }[];
}

export interface TopeIac {
  readonly codigoEntidad: string;
  /** Lo que le correspondía por fórmula. */
  readonly calculado: Dec;
  /** Saldo de su presupuesto, que es lo que recibe. */
  readonly saldo: Dec;
}

/** Resultado de limitar Funcionamiento al presupuesto. */
export interface TopeFuncionamiento {
  readonly topes: readonly TopeIac[];
  /** Total que pasa a `FU043`. */
  readonly excedente: Dec;
  /** Entidades con Funcionamiento que no están en el acumulado; se toman en cero. */
  readonly sinAcumulado: readonly string[];
}

export interface FilaIac {
  readonly codigoEntidad: string;
  readonly idConcepto: number;
  /** Valor antes de redondear. */
  readonly calculado: Dec;
  /** Valor a dos decimales, con el ajuste de cierre si le corresponde. */
  readonly valor: Dec;
}

export interface AjusteIac {
  readonly idConcepto: number;
  readonly codigoEntidad: string;
  readonly diferencia: Dec;
  readonly tipo: 'concepto' | 'cierre-general';
}

export interface HallazgoIac {
  readonly codigo: string;
  readonly severidad: Severidad;
  readonly mensaje: string;
}

export interface ResultadoIac {
  readonly recaudo: Dec;
  readonly filas: readonly FilaIac[];
  readonly totalPorConcepto: ReadonlyMap<number, Dec>;
  readonly total: Dec;
  readonly ajustes: readonly AjusteIac[];
  readonly hallazgos: readonly HallazgoIac[];
  /** `null` si no se entregó el acumulado de Funcionamiento. */
  readonly topeFuncionamiento: TopeFuncionamiento | null;
  /** El total iguala al recaudo y no hay hallazgos de severidad `error`. */
  readonly conforme: boolean;
}

/** Normaliza el código de una entidad y recupera el cero inicial que pierde Excel. */
export function normalizarEntidad(codigo: string): string {
  const texto = codigo.trim().toUpperCase();
  const clave = /^\d{4}$/.test(texto) ? `0${texto}` : texto;
  if (!/^[A-Z0-9]{5}$/.test(clave)) {
    throw new Error(`Código de entidad inválido: '${codigo}'`);
  }
  return clave;
}

/** Lista hasta diez códigos y resume el resto. */
export function listar(codigos: readonly string[]): string {
  const resto = codigos.length - 10;
  return codigos.slice(0, 10).join(', ') + (resto > 0 ? ` y ${resto} más` : '');
}

const centavos = (valor: Dec): Dec => cuantizar(valor, 2, 'half-up');

/** Agrupa por concepto y rechaza conceptos ajenos, valores inválidos y entidades repetidas. */
function agrupar(
  valores: readonly ValorEntidadIac[],
  permitidos: ReadonlySet<number>,
  insumo: string,
): Map<number, Map<string, Dec>> {
  const grupos = new Map<number, Map<string, Dec>>();
  for (const v of valores) {
    if (!permitidos.has(v.idConcepto)) {
      throw new Error(`${insumo}: el concepto ${v.idConcepto} no corresponde a este insumo`);
    }
    const codigo = normalizarEntidad(v.codigoEntidad);
    const valor = dec(v.valor);
    if (!valor.isFinite()) {
      throw new Error(`${insumo}: valor inválido para ${codigo} en el concepto ${v.idConcepto}`);
    }
    const grupo = grupos.get(v.idConcepto) ?? new Map<string, Dec>();
    if (grupo.has(codigo)) {
      throw new Error(`${insumo}: la entidad ${codigo} está repetida en el concepto ${v.idConcepto}`);
    }
    grupo.set(codigo, valor);
    grupos.set(v.idConcepto, grupo);
  }
  return grupos;
}

function validarConceptos(conceptos: readonly ConceptoIac[]): void {
  if (new Set(conceptos.map(c => c.id)).size !== conceptos.length) {
    throw new Error('Hay conceptos repetidos en los porcentajes de la IAC: verifique que sean de una sola vigencia');
  }
  // Los porcentajes de la base están truncados a 15 dígitos: no suman 100 exacto.
  const suma = sumar(conceptos.map(c => dec(c.porcentaje ?? 0)));
  if (suma.minus(100).abs().gt('1e-9')) {
    throw new Error(`Los porcentajes de la IAC suman ${formatear(suma)} y deben sumar 100`);
  }
}

/** Entidad del grupo con el mayor orden; `null` si ninguna está en la lista. */
function ultimaEntidad(codigos: Iterable<string>, orden: ReadonlyMap<string, number>): string | null {
  let ultima: string | null = null;
  let mayor = -1;
  for (const codigo of codigos) {
    const posicion = orden.get(codigo) ?? -1;
    if (posicion > mayor) {
      mayor = posicion;
      ultima = codigo;
    }
  }
  return ultima;
}

interface Celda { calculado: Dec; valor: Dec; }

/**
 * Limita cada entidad al saldo de su presupuesto y pasa el excedente a `FU043`.
 *
 * SICODIS no lo hace en `sp_SGR_IAC_CA_CalcularIAC`: es un ajuste posterior,
 * visible en la IAC oficial de noviembre de 2026.
 */
function aplicarTopeFuncionamiento(
  grupo: Map<string, Celda>,
  presupuesto: ReadonlyMap<string, Dec>,
  acumulado: ReadonlyMap<string, Dec>,
): TopeFuncionamiento {
  const topes: TopeIac[] = [];
  const sinAcumulado: string[] = [];
  let excedente = dec(0);
  for (const [codigoEntidad, celda] of [...grupo]) {
    if (codigoEntidad === ENTIDAD_POR_DISTRIBUIR) { continue; }
    const previo = acumulado.get(codigoEntidad);
    if (!previo) { sinAcumulado.push(codigoEntidad); }
    const disponible = (presupuesto.get(codigoEntidad) ?? dec(0)).minus(previo ?? 0);
    const saldo = D.max(disponible, 0).toDecimalPlaces(2, D.ROUND_DOWN);
    if (celda.valor.lte(saldo)) { continue; }
    topes.push({ codigoEntidad, calculado: celda.valor, saldo });
    excedente = excedente.plus(celda.valor).minus(saldo);
    if (saldo.isZero()) { grupo.delete(codigoEntidad); } else { celda.valor = saldo; }
  }
  if (!excedente.isZero()) {
    const receptora = grupo.get(ENTIDAD_POR_DISTRIBUIR) ?? { calculado: dec(0), valor: dec(0) };
    receptora.valor = receptora.valor.plus(excedente);
    grupo.set(ENTIDAD_POR_DISTRIBUIR, receptora);
  }
  return { topes, excedente, sinAcumulado: sinAcumulado.sort() };
}

/** Calcula la IAC de un mes. Lanza un error si los insumos no permiten calcularla. */
export function calcularIac(insumos: InsumosIac): ResultadoIac {
  const conceptos = insumos.conceptos ?? CONCEPTOS_IAC;
  validarConceptos(conceptos);
  const recaudo = dec(insumos.recaudo);
  if (!recaudo.isFinite() || recaudo.lte(0)) {
    throw new Error('El recaudo del mes debe ser mayor que cero');
  }
  if (!recaudo.eq(centavos(recaudo))) {
    throw new Error('El recaudo del mes no puede tener más de dos decimales');
  }

  const idsMme = new Set(conceptos.filter(c => c.origen === 'mme').map(c => c.id));
  const presupuesto = agrupar(insumos.presupuesto, new Set(conceptos.map(c => c.id)), 'Presupuesto');
  const mme = agrupar(insumos.determinacionesMme, idsMme, 'Determinaciones del MME');
  const acumulado = insumos.acumuladoFuncionamiento && (agrupar(
    insumos.acumuladoFuncionamiento.map(a => ({ ...a, idConcepto: CONCEPTO_FUNCIONAMIENTO })),
    new Set([CONCEPTO_FUNCIONAMIENTO]), 'Acumulado de Funcionamiento',
  ).get(CONCEPTO_FUNCIONAMIENTO) ?? new Map<string, Dec>());
  const orden = new Map(insumos.ordenEntidades.map((codigo, i) => [normalizarEntidad(codigo), i]));

  const celdas = new Map<number, Map<string, Celda>>();
  const ajustes: AjusteIac[] = [];
  const hallazgos: HallazgoIac[] = [];
  const hallar = (codigo: string, severidad: Severidad, mensaje: string): void => {
    hallazgos.push({ codigo, severidad, mensaje });
  };
  const ajustar = (idConcepto: number, diferencia: Dec, tipo: AjusteIac['tipo']): void => {
    const grupo = celdas.get(idConcepto) ?? new Map<string, Celda>();
    const codigoEntidad = ultimaEntidad(grupo.keys(), orden);
    if (codigoEntidad === null) {
      hallar('SIN_ENTIDAD_AJUSTE', 'error',
        `Ninguna entidad del concepto ${idConcepto} está en el orden de entidades; quedan sin ajustar $${formatear(diferencia)}`);
      return;
    }
    const celda = grupo.get(codigoEntidad)!;
    celda.valor = celda.valor.plus(diferencia);
    ajustes.push({ idConcepto, codigoEntidad, diferencia, tipo });
  };

  let topeFuncionamiento: TopeFuncionamiento | null = null;
  for (const c of conceptos) {
    const grupo = new Map<string, Celda>();
    celdas.set(c.id, grupo);
    if (c.origen === 'mme') {
      for (const [codigo, valor] of mme.get(c.id) ?? []) {
        if (valor.isZero()) { continue; }
        grupo.set(codigo, { calculado: valor, valor });
        if (c.porcentaje !== null && !presupuesto.get(c.id)?.has(codigo)) {
          hallar('MME_SIN_PRESUPUESTO', 'advertencia',
            `${codigo} tiene determinación del MME en el concepto ${c.id} pero no presupuesto: SICODIS la omitiría y aquí se incluye`);
        }
      }
      continue;
    }

    const partidas = presupuesto.get(c.id) ?? new Map<string, Dec>();
    const totalConcepto = sumar(partidas.values());
    if (totalConcepto.lte(0)) {
      throw new Error(`El concepto ${c.id} (${c.nombre}) no tiene presupuesto para distribuir`);
    }
    conPrecision(PRECISION_INTERNA, () => {
      const monto = recaudo.times(c.porcentaje!).div(100);
      for (const [codigo, valor] of partidas) {
        const calculado = valor.times(monto).div(totalConcepto);
        if (!calculado.isZero()) {
          grupo.set(codigo, { calculado, valor: centavos(calculado) });
        }
      }
    });
    if (c.cierrePropio) {
      const diferencia = conPrecision(PRECISION_INTERNA, () => centavos(
        sumar([...grupo.values()].map(x => x.calculado)).minus(sumar([...grupo.values()].map(x => x.valor)))));
      if (!diferencia.isZero()) { ajustar(c.id, diferencia, 'concepto'); }
    }
    if (c.id === CONCEPTO_FUNCIONAMIENTO && acumulado) {
      topeFuncionamiento = aplicarTopeFuncionamiento(grupo, partidas, acumulado);
      const { topes, excedente, sinAcumulado } = topeFuncionamiento;
      if (topes.length) {
        hallar('TOPE_FUNCIONAMIENTO', 'advertencia',
          `Funcionamiento: ${topes.length} entidades completan su presupuesto y $${formatear(excedente)} pasan a ${ENTIDAD_POR_DISTRIBUIR}`);
      }
      if (sinAcumulado.length) {
        hallar('FUNCIONAMIENTO_INCOMPLETO', 'advertencia',
          `Entidades sin acumulado de Funcionamiento, tomadas en cero: ${listar(sinAcumulado)}`);
      }
    }
  }

  const totalDe = (id: number): Dec => sumar([...(celdas.get(id)?.values() ?? [])].map(x => x.valor));
  const mme20 = totalDe(56).plus(totalDe(115));
  const mme5 = totalDe(57).plus(totalDe(116));
  const cruzar = (codigo: string, etiqueta: string, esperado: Dec, reportado: Dec): void => {
    const diferencia = centavos(esperado).minus(centavos(reportado));
    if (!diferencia.isZero()) {
      hallar(codigo, 'advertencia', `${etiqueta} difiere de lo reportado por el MME en $${formatear(diferencia)}`);
    }
  };
  cruzar('MHCP_MME_AD20', 'El 20% de Directas sobre el recaudo del MHCP', recaudo.times('0.2'), mme20);
  cruzar('MHCP_MME_AD5', 'El 5% de Directas sobre el recaudo del MHCP', recaudo.times('0.05'), mme5);
  if (insumos.totalesAgencias) {
    cruzar('AGENCIAS_MME_AD20', 'El 20% de Directas de ANH y ANM', dec(insumos.totalesAgencias.ad20), mme20);
    cruzar('AGENCIAS_MME_AD5', 'El 5% de Directas de ANH y ANM', dec(insumos.totalesAgencias.ad5), mme5);
  }

  const sumarTodo = (): Dec => sumar(conceptos.map(c => totalDe(c.id)));
  const cierre = recaudo.minus(sumarTodo());
  if (!cierre.isZero()) {
    ajustar(CONCEPTO_CIERRE_IAC, cierre, 'cierre-general');
    // Cada fila redondeada aporta a lo sumo medio centavo al residuo.
    const numeroFilas = [...celdas.values()].reduce((n, g) => n + g.size, 0);
    const maximo = new D('0.005').times(numeroFilas).plus('0.01');
    if (cierre.abs().gt(maximo)) {
      hallar('CIERRE_EXCESIVO', 'error',
        `El cierre de $${formatear(cierre)} sobre la AIL no se explica por redondeo (máximo $${formatear(maximo)}): revise los insumos`);
    }
  }

  const filas: FilaIac[] = [];
  for (const [idConcepto, grupo] of celdas) {
    for (const [codigoEntidad, celda] of grupo) {
      filas.push({ codigoEntidad, idConcepto, ...celda });
    }
  }
  const total = sumarTodo();
  return {
    recaudo,
    filas,
    totalPorConcepto: new Map(conceptos.map(c => [c.id, totalDe(c.id)])),
    total,
    ajustes,
    hallazgos,
    topeFuncionamiento,
    conforme: total.eq(recaudo) && !hallazgos.some(h => h.severidad === 'error'),
  };
}
