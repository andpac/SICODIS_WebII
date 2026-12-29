/**
 * Ahorro pensional territorial — FONPET (manual, num. 3.2.1.2).
 *
 * Puerto de `sgr/reglas/fonpet.py`:
 * 1. El monto se parte entre el Grupo 1 (departamentos y Bogotá) y el Grupo 2
 *    (municipios y demás distritos) según su peso en el PPNC total.
 * 2. Dentro de cada grupo: PPNC (0,8), pobreza (0,1) y población (0,1); los
 *    denominadores de PPNC y población son los del grupo.
 */

import { FNPT } from './conceptos';
import { CERO, D, Dec, DecLike, PRECISION_INTERNA, conPrecision, dec, sumar } from './decimal';
import { distribuirPorParticipacion, participaciones } from './factores';
import { Distribucion, Totales, VariablesAnio } from './modelo';
import { ParametrosSGR, VIGENTE } from './parametros';
import { Regimen, repartir } from './redondeo';

/** Agrupación del art. 2.1.1.2.13 del Decreto 1821 de 2020. */
export enum GrupoFonpet {
  /** Departamentos y Distrito Capital. */
  UNO = 1,
  /** Municipios y demás distritos. */
  DOS = 2,
}

/** Entidades con PPNC certificado positivo en el año. */
export function elegiblesFonpet(variables: Iterable<VariablesAnio>, anio: number): VariablesAnio[] {
  const seleccion = [...variables].filter(v => v.anio === anio && v.ppnc != null && v.ppnc.gt(0));
  if (!seleccion.length) {
    throw new Error(`Ninguna entidad tiene PPNC certificado para ${anio}: no se puede distribuir el FONPET`);
  }
  return seleccion;
}

/** Participación de cada grupo en el PPNC total nacional. */
export function pesoDeGrupos(
  variables: Iterable<VariablesAnio>,
  grupoDe: ReadonlyMap<string, GrupoFonpet>,
  anio: number,
): Map<GrupoFonpet, Dec> {
  const seleccion = elegiblesFonpet(variables, anio);
  const tot = new Map<GrupoFonpet, Dec>([[GrupoFonpet.UNO, CERO], [GrupoFonpet.DOS, CERO]]);
  for (const v of seleccion) {
    const g = grupoDe.get(v.codigo);
    if (g === undefined) {
      throw new Error(`La entidad ${v.codigo} tiene PPNC pero no está asignada a un grupo del FONPET (1 = departamentos, 2 = municipios)`);
    }
    tot.set(g, tot.get(g)!.plus(v.ppnc!));
  }
  const ppncNacional = sumar(tot.values());
  if (ppncNacional.lte(0)) { throw new Error(`El PPNC nacional de ${anio} es cero`); }
  return conPrecision(PRECISION_INTERNA, () =>
    new Map([...tot].map(([g, t]) => [g, t.div(ppncNacional)])));
}

/** Distribuye el FONPET de un año entre las entidades con PPNC. */
export function distribuirFonpet(
  montoFonpet: DecLike,
  variables: Iterable<VariablesAnio>,
  grupoDe: ReadonlyMap<string, GrupoFonpet>,
  totales: Totales,
  parametros: ParametrosSGR = VIGENTE,
  regimen: Regimen = Regimen.APROPIACION,
  pesoGrupo1?: Dec,
): Distribucion {
  const monto = dec(montoFonpet);
  const seleccion = elegiblesFonpet(variables, totales.anio);
  // Extensión del puerto: el peso del Grupo 1 puede venir comunicado (fracción del
  // FONPET); si se omite, se calcula del PPNC como en el motor Python.
  const pesos = pesoGrupo1
    ? new Map<GrupoFonpet, Dec>([[GrupoFonpet.UNO, pesoGrupo1], [GrupoFonpet.DOS, new D(1).minus(pesoGrupo1)]])
    : pesoDeGrupos(seleccion, grupoDe, totales.anio);

  const brutos = conPrecision(PRECISION_INTERNA, () => {
    const salida = new Map<string, Dec>();
    for (const grupo of [GrupoFonpet.UNO, GrupoFonpet.DOS]) {
      const miembros = seleccion.filter(v => grupoDe.get(v.codigo) === grupo);
      if (!miembros.length) { continue; }
      const montoGrupo = monto.times(pesos.get(grupo)!);
      if (montoGrupo.isZero()) { continue; }

      const faltan = miembros.filter(v => v.poblacion == null || v.nbi == null).map(v => v.codigo);
      if (faltan.length) {
        throw new Error(`Faltan población o NBI para el FONPET ${totales.anio} en: ` +
          faltan.slice(0, 5).join(', ') + (faltan.length > 5 ? ' …' : ''));
      }
      const ppncGrupo = sumar(miembros.map(v => v.ppnc!));
      const poblacionGrupo = sumar(miembros.map(v => v.poblacion!));
      if (poblacionGrupo.lte(0)) { throw new Error(`La población del grupo ${grupo} del FONPET es cero`); }

      const datos = new Map(miembros.map(v => [v.codigo, new Map<string, Dec>([
        ['ppnc', v.ppnc!], ['pobreza', v.nbi!], ['poblacion', v.poblacion!],
      ])]));
      const referencias = new Map<string, Dec>([
        ['ppnc', ppncGrupo], ['pobreza', totales.nbiNacional], ['poblacion', poblacionGrupo],
      ]);
      const part = participaciones(datos, referencias, parametros.pondFonpet);
      for (const [k, v] of distribuirPorParticipacion(part, montoGrupo)) { salida.set(k, v); }
    }
    return salida;
  });

  const dist = new Distribucion(FNPT.codigo, totales.anio, repartir(brutos, monto, regimen), monto);
  dist.notas.push(
    `Grupo 1: ${pesos.get(GrupoFonpet.UNO)!.times(100).toFixed(4)}% del PPNC · ` +
    `Grupo 2: ${pesos.get(GrupoFonpet.DOS)!.times(100).toFixed(4)}% · ` +
    'ponderadores PPNC 0,8 · NBI 0,1 · población 0,1 · art. 2.1.1.2.13',
  );
  return dist;
}
