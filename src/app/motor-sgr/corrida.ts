/**
 * Orquestador de una corrida decenal del Plan de Recursos.
 *
 * El motor Python de referencia implementa cada regla por separado y solo las
 * encadena en su prueba de integración; este módulo es ese encadenamiento,
 * convertido en una operación de primera clase sobre los insumos normalizados:
 *
 *     tabla 2 → AIR → AIL (por bienio: fórmula, compensación, anualización,
 *     marca ambiental) → AD (agencias) → FAE → FONPET → verificación
 *
 * Supuestos propios de este orquestador (no están en el motor Python y deben
 * validarse con la SDRT; quedan anotados en cada corrida):
 *  - S1. La AIL sin compensar del bienio es Σ_años (participación del año × AIL del año).
 *  - S2. El «bienio anterior» del primer bienio del decenio es el insumo cargado
 *        (apropiación AIL por municipio, de SICODIS); para los bienios
 *        siguientes es la AIL definitiva del bienio previo de la misma corrida.
 *  - S3. Departamentos (código DD000) van al Grupo 1 del FONPET; el resto, al Grupo 2.
 *  - S4–S6. Ver `SUPUESTOS_CORRIDA`: reglas observadas en la distribución 2027-2036
 *        de la SDRT y contrastadas con ella (scripts/motor-sgr/README.md).
 */

import * as C from './conceptos';
import { CERO, Dec, PRECISION_INTERNA, conPrecision, formatear, sumar } from './decimal';
import { anualizar, compensarBienio, participacionSinCompensar, separarMarcaAmbiental } from './ail';
import { aportePorDepartamentoARegion, distribuirAir } from './air';
import { baseDepartamental, distribuirFae } from './fae';
import { GrupoFonpet, distribuirFonpet } from './fonpet';
import { Distribucion, Totales, VariablesAnio } from './modelo';
import { agregar, montosPorAsignacion } from './nivel-asignacion';
import { ParametrosSGR, VIGENTE, conAhorro } from './parametros';
import { Regimen } from './redondeo';
import { DEPARTAMENTOS } from './regiones';
import { ReporteVerificacion, verificarAnio } from './verificacion';

export const VERSION_MOTOR = '0.1.0-ts';
export const MANUAL = 'M-CA-04 versión 12 (DNP, 2025)';

export const SUPUESTOS_CORRIDA: readonly string[] = [
  'S1 · AIL sin compensar del bienio = Σ años (participación del año × AIL del año).',
  'S2 · Bienio anterior: insumo cargado para el primer bienio; AIL definitiva del bienio previo para los siguientes.',
  'S3 · FONPET: departamentos (DD000) en el Grupo 1, demás entidades en el Grupo 2; el peso del Grupo 1 sale del PPNC salvo que se cargue FONPET_GRUPO1.',
  'S4 · AIL: si se cargan categorías municipales, solo participan los municipios listados; San Andrés isla (88001) la recibe la gobernación (88000).',
  'S5 · AIL con recursos insuficientes (paso 8): cada municipio recibe su piso proporcional.',
  'S6 · FAE: las AD de beneficiarios no territoriales (CAR, indeterminados, por distribuir) no entran en la base.',
];

/** Insumos normalizados que alimentan una corrida. */
export interface InsumosCorrida {
  /** Años del Plan de Recursos, en orden (p. ej. 2027…2036). Se agrupan en bienios. */
  anios: number[];
  /** Ingresos corrientes proyectados por año (MME / PR). */
  ingresosCorrientes: Map<number, Dec>;
  /** Variables de los 33 departamentos por año (NBI, población, desempleo, PPNC). */
  variablesDepartamentos: VariablesAnio[];
  /** Variables municipales por año (NBI, población, PPNC). */
  variablesMunicipios: VariablesAnio[];
  /** Referencias nacionales por año. */
  totales: Map<number, Totales>;
  /** Categoría municipal (Ley 617) por código DANE. */
  categorias?: Map<string, number>;
  /** AIL apropiada por municipio en el bienio anterior al primer bienio del decenio. */
  ailBienioAnterior?: Map<string, Dec>;
  /** AD (20% + 5%) por beneficiario y año, remitidas por ANH/ANM. */
  adPorBeneficiario?: Map<number, Map<string, Dec>>;
  /** Reparto FAE/FONPET comunicado por el MHCP (fracciones; por defecto 2,25%/2,25%). */
  ahorro?: { fae: Dec; fonpet: Dec };
  /** Peso del Grupo 1 dentro del FONPET (fracción); si se omite, sale del PPNC. */
  pesoGrupo1Fonpet?: Dec;
}

export interface ResultadoAnioCorrida {
  anio: number;
  ingresosCorrientes: Dec;
  /** Monto máximo por concepto (hojas + agregados + TOTAL_SGR). */
  porConcepto: Map<string, Dec>;
  /** Distribuciones por beneficiario. */
  distribuciones: Map<string, Distribucion>;
  reporte: ReporteVerificacion;
}

export interface TrazaBienio {
  bienio: string;
  compensados: string[];
  iteraciones: number;
  montoCompensado: Dec;
  factible: Dec;
  notas: string[];
}

export type EstadoResultadoCorrida = 'conforme' | 'con_advertencias' | 'con_errores';

export interface ResultadoCorrida {
  version: string;
  manual: string;
  parametros: string;
  supuestos: readonly string[];
  anios: ResultadoAnioCorrida[];
  bienios: TrazaBienio[];
  /** Pasos omitidos o advertencias globales (p. ej. falta un insumo opcional). */
  avisos: string[];
  estado: EstadoResultadoCorrida;
  duracionMs: number;
}

export interface OpcionesCorrida {
  parametros?: ParametrosSGR;
  regimen?: Regimen;
  /** Se invoca al iniciar cada paso, para informar el avance en la interfaz. */
  onProgreso?: (paso: string, porcentaje: number) => void;
}

function bienios(anios: number[]): number[][] {
  const salida: number[][] = [];
  for (let i = 0; i < anios.length; i += 2) { salida.push(anios.slice(i, i + 2)); }
  return salida;
}

function departamentoDe(codigo: string): string {
  return `${codigo.slice(0, 2)}000`;
}

/** Ejecuta una corrida completa sobre insumos ya normalizados. */
export function ejecutarCorrida(insumos: InsumosCorrida, opciones: OpcionesCorrida = {}): ResultadoCorrida {
  const inicio = Date.now();
  const regimen = opciones.regimen ?? Regimen.APROPIACION;
  const base = opciones.parametros ?? VIGENTE;
  const p = insumos.ahorro ? conAhorro(base, insumos.ahorro.fae, insumos.ahorro.fonpet) : base;
  const progreso = opciones.onProgreso ?? (() => undefined);
  const avisos: string[] = [];
  const resultados: ResultadoAnioCorrida[] = [];
  const trazas: TrazaBienio[] = [];

  if (!insumos.anios.length) { throw new Error('La corrida no tiene años para distribuir'); }
  if (insumos.anios.length % 2 !== 0) {
    avisos.push('El número de años no es par: el último bienio queda incompleto y su AIL se compensa con un solo año.');
  }
  if (!insumos.ahorro) {
    avisos.push('Sin comunicación del MHCP sobre el ahorro: se usa el reparto de referencia FAE 2,25% / FONPET 2,25%.');
  }
  if (!insumos.ailBienioAnterior) {
    avisos.push('Sin AIL del bienio anterior: el primer bienio se distribuye sin compensación del 75%.');
  }

  const municipiosDepartamento = new Map<string, string>();
  for (const m of insumos.variablesMunicipios) { municipiosDepartamento.set(m.codigo, departamentoDe(m.codigo)); }
  const grupos = new Map<string, GrupoFonpet>();
  insumos.variablesDepartamentos.forEach(v => grupos.set(v.codigo, GrupoFonpet.UNO));
  insumos.variablesMunicipios.forEach(v => grupos.set(v.codigo, DEPARTAMENTOS.includes(v.codigo) ? GrupoFonpet.UNO : GrupoFonpet.DOS));

  // Universo de la AIL: si se cargaron las categorías municipales, solo los municipios
  // que aparecen en ellas (excluye áreas no municipalizadas y otros códigos sin categoría).
  const categorias = insumos.categorias;
  const universoAil = categorias
    ? insumos.variablesMunicipios.filter(v => categorias.has(v.codigo))
    : insumos.variablesMunicipios;
  if (categorias) {
    const fuera = new Set(insumos.variablesMunicipios.filter(v => !categorias.has(v.codigo)).map(v => v.codigo));
    if (fuera.size) {
      avisos.push(`${fuera.size} código(s) con NBI sin categoría municipal no participan en la AIL (p. ej. ${[...fuera].slice(0, 5).join(', ')}).`);
    }
  }
  if (insumos.pesoGrupo1Fonpet) {
    avisos.push(`FONPET: peso del Grupo 1 comunicado (${insumos.pesoGrupo1Fonpet.times(100).toFixed(4)}%) en lugar del calculado por PPNC.`);
  }

  const totalPasos = insumos.anios.length;
  let anteriorAil: Map<string, Dec> | undefined = insumos.ailBienioAnterior;
  let pasoActual = 0;

  for (const bienio of bienios(insumos.anios)) {
    const etiqueta = bienio.join('-');
    const porAnio = new Map<number, { montos: Map<string, Dec>; reporte: ReporteVerificacion; dists: Map<string, Distribucion>; ingresos: Dec }>();

    // 1. Tabla 2 y AIR por año; participaciones AIL por año.
    const participacionesAil = new Map<number, Map<string, Dec>>();
    for (const anio of bienio) {
      progreso(`${anio} · Tabla 2 y AIR`, Math.round((pasoActual / totalPasos) * 100));
      const ingresos = insumos.ingresosCorrientes.get(anio);
      const reporte = new ReporteVerificacion(anio);
      const dists = new Map<string, Distribucion>();
      if (!ingresos) {
        throw new Error(`Faltan los ingresos corrientes proyectados de ${anio}`);
      }
      const montos = montosPorAsignacion(ingresos, p, regimen);
      const totales = insumos.totales.get(anio);
      if (!totales) { throw new Error(`Faltan los totales nacionales (NBI, población, desempleo) de ${anio}`); }

      const air100 = montos.get(C.AIRD.codigo)!.plus(montos.get(C.AIRR.codigo)!);
      const [dAirD, dAirR] = distribuirAir(air100, insumos.variablesDepartamentos, totales, p, regimen,
        { departamentos: montos.get(C.AIRD.codigo)!, regiones: montos.get(C.AIRR.codigo)! });
      dists.set(dAirD.concepto, dAirD);
      dists.set(dAirR.concepto, dAirR);

      participacionesAil.set(anio, participacionSinCompensar(universoAil, totales, insumos.categorias, p));
      porAnio.set(anio, { montos, reporte, dists, ingresos });
    }

    // 2. AIL del bienio: fórmula (S1), compensación (S2) y anualización.
    progreso(`Bienio ${etiqueta} · AIL y compensación`, Math.round((pasoActual / totalPasos) * 100));
    const ailAnio = new Map<number, Dec>(bienio.map(a => {
      const m = porAnio.get(a)!.montos;
      return [a, m.get(C.AILN.codigo)!.plus(m.get(C.AILA.codigo)!)];
    }));
    const ailBienioTotal = sumar(ailAnio.values());
    const sinCompensar = conPrecision(PRECISION_INTERNA, () => {
      const acumulado = new Map<string, Dec>();
      for (const anio of bienio) {
        for (const [cod, part] of participacionesAil.get(anio)!) {
          acumulado.set(cod, (acumulado.get(cod) ?? CERO).plus(part.times(ailAnio.get(anio)!)));
        }
      }
      return acumulado;
    });

    let definitivaBienio = sinCompensar;
    if (anteriorAil) {
      const comp = compensarBienio(sinCompensar, anteriorAil, p);
      definitivaBienio = comp.montos;
      trazas.push({
        bienio: etiqueta, compensados: comp.compensados, iteraciones: comp.iteraciones,
        montoCompensado: comp.montoCompensado, factible: comp.factible, notas: comp.notas,
      });
    } else {
      trazas.push({ bienio: etiqueta, compensados: [], iteraciones: 0, montoCompensado: CERO, factible: CERO,
        notas: ['Sin compensación: no se cargó la AIL del bienio anterior.'] });
    }

    const ailDefinitivaPorMunicipio = new Map<string, Dec>();
    for (const anio of bienio) {
      const { montos, dists } = porAnio.get(anio)!;
      const anualizada = anualizar(definitivaBienio, ailAnio.get(anio)!, ailBienioTotal);
      const [dAilN, dAilA] = separarMarcaAmbiental(anualizada, montos.get(C.AILA.codigo)!, anio, regimen, montos.get(C.AILN.codigo)!);
      dists.set(dAilN.concepto, dAilN);
      dists.set(dAilA.concepto, dAilA);
      for (const cod of anualizada.keys()) {
        ailDefinitivaPorMunicipio.set(cod, (ailDefinitivaPorMunicipio.get(cod) ?? CERO).plus(dAilN.de(cod)).plus(dAilA.de(cod)));
      }
    }
    anteriorAil = ailDefinitivaPorMunicipio;

    // 3. AD, FAE, FONPET y verificación por año.
    for (const anio of bienio) {
      pasoActual++;
      progreso(`${anio} · FAE, FONPET y verificación`, Math.round((pasoActual / totalPasos) * 100));
      const { montos, dists, reporte, ingresos } = porAnio.get(anio)!;
      const totales = insumos.totales.get(anio)!;

      const ad = insumos.adPorBeneficiario?.get(anio) ?? new Map<string, Dec>();
      const adControl = montos.get(C.ADIR.codigo)!.plus(montos.get(C.ADAN.codigo)!);
      if (ad.size) {
        const adTotal = sumar(ad.values());
        if (!adTotal.eq(adControl)) {
          reporte.agregar('AD_AGENCIAS',
            `Las AD remitidas por las agencias suman ${formatear(adTotal)} y el 25% del año es ${formatear(adControl)}; ` +
            `diferencia de ${formatear(adTotal.minus(adControl))}`, 'num. 3.3.iv', 'advertencia');
        }
      } else {
        reporte.agregar('AD_SIN_INSUMO',
          'No se cargaron las AD de las agencias: la base del FAE no incluye asignaciones directas.', 'num. 3.2.1.1', 'advertencia');
      }

      const dAirD = dists.get(C.AIRD.codigo)!;
      const air100 = montos.get(C.AIRD.codigo)!.plus(montos.get(C.AIRR.codigo)!);
      const aportes = aportePorDepartamentoARegion(air100, insumos.variablesDepartamentos, totales, p);
      const air100PorDpto = new Map(DEPARTAMENTOS.map(cod => [cod, dAirD.de(cod).plus(aportes.get(cod) ?? CERO)]));
      const ailMunicipio = new Map<string, Dec>();
      const dAilN = dists.get(C.AILN.codigo)!;
      const dAilA = dists.get(C.AILA.codigo)!;
      for (const cod of dAilN.montos.keys()) { ailMunicipio.set(cod, dAilN.de(cod).plus(dAilA.de(cod))); }
      // Solo las entidades territoriales entran en la base del FAE (num. 3.2.1.1): se
      // excluyen CAR, «otros por distribuir» e indeterminados (su prefijo no es un
      // departamento del catálogo). Siguen contando en la conciliación de AD.
      const adTerritorial = new Map<string, Dec>();
      let adExcluida = CERO;
      const deptoAd = new Map(municipiosDepartamento);
      for (const [cod, valor] of ad) {
        if (DEPARTAMENTOS.includes(departamentoDe(cod))) {
          adTerritorial.set(cod, valor);
          if (!DEPARTAMENTOS.includes(cod)) { deptoAd.set(cod, departamentoDe(cod)); }
        } else {
          adExcluida = adExcluida.plus(valor);
        }
      }
      if (adExcluida.gt(0)) {
        reporte.agregar('AD_NO_TERRITORIAL',
          `${formatear(adExcluida)} de AD asignadas a beneficiarios no territoriales (CAR, indeterminados, por distribuir) ` +
          'no entran en la base del FAE.', 'num. 3.2.1.1', 'advertencia');
      }
      const baseFae = baseDepartamental(air100PorDpto, ailMunicipio, adTerritorial, deptoAd);
      const dFae = distribuirFae(montos.get(C.AFAE.codigo)!, baseFae, anio, regimen);
      dists.set(dFae.concepto, dFae);

      const dFonpet = distribuirFonpet(
        montos.get(C.FNPT.codigo)!,
        [...insumos.variablesDepartamentos, ...insumos.variablesMunicipios],
        grupos, totales, p, regimen, insumos.pesoGrupo1Fonpet,
      );
      dists.set(dFonpet.concepto, dFonpet);

      const verif = verificarAnio(anio, ingresos, montos, dists.values(), regimen);
      reporte.hallazgos.unshift(...verif.hallazgos);
      Object.assign(reporte.contexto, verif.contexto);

      resultados.push({ anio, ingresosCorrientes: ingresos, porConcepto: agregar(montos), distribuciones: dists, reporte });
    }
  }

  const hayErrores = resultados.some(r => !r.reporte.conforme);
  const hayAdvertencias = avisos.length > 0 || resultados.some(r => r.reporte.advertencias.length > 0);
  progreso('Corrida finalizada', 100);
  return {
    version: VERSION_MOTOR,
    manual: MANUAL,
    parametros: `${p.vigencia} · ${p.norma}`,
    supuestos: SUPUESTOS_CORRIDA,
    anios: resultados,
    bienios: trazas,
    avisos,
    estado: hayErrores ? 'con_errores' : hayAdvertencias ? 'con_advertencias' : 'conforme',
    duracionMs: Date.now() - inicio,
  };
}
