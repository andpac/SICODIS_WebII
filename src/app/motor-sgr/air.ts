/**
 * Asignación para la Inversión Regional — AIR, 34% (manual, num. 3.1.1.3).
 *
 * Puerto de `sgr/reglas/air.py`:
 * 1. Reparto entre los 33 departamentos con NBI (0,5), población (0,4) y
 *    desempleo (0,1), normalizados contra los valores nacionales.
 * 2. Del resultado, 60% al departamento (AIRD) y 40% a su región (AIRR).
 */

import { AIRD, AIRR } from './conceptos';
import { CERO, Dec, DecLike, compararTexto, dec } from './decimal';
import { distribuirPorParticipacion, participaciones } from './factores';
import { Distribucion, Totales, VariablesAnio } from './modelo';
import { ParametrosSGR, VIGENTE } from './parametros';
import { Regimen, repartir } from './redondeo';
import { DEPARTAMENTOS, REGIONES, regionDe, validarCatalogo } from './regiones';

/** Participación de cada departamento en el 100% de la AIR. */
export function participacionDepartamentos(
  variables: Iterable<VariablesAnio>,
  totales: Totales,
  parametros: ParametrosSGR = VIGENTE,
): Map<string, Dec> {
  if (!totales.poblacionNacional || !totales.desempleoNacional) {
    throw new Error('La AIR requiere población y tasa de desempleo nacionales en Totales');
  }
  const datos = new Map<string, Map<string, Dec>>();
  for (const v of variables) {
    if (v.anio !== totales.anio) { continue; }
    const faltan = (['nbi', 'poblacion', 'desempleo'] as const).filter(c => v[c] === null || v[c] === undefined);
    if (faltan.length) {
      throw new Error(`Al departamento ${v.codigo} le faltan variables para la AIR ${totales.anio}: ${faltan.join(', ')}`);
    }
    datos.set(v.codigo, new Map([['pobreza', v.nbi!], ['poblacion', v.poblacion!], ['desempleo', v.desempleo!]]));
  }

  const esperados = new Set(DEPARTAMENTOS);
  const sobran = [...datos.keys()].filter(k => !esperados.has(k)).sort(compararTexto);
  if (sobran.length) {
    throw new Error('Hay entidades que no son departamentos en el insumo de la AIR: ' + sobran.join(', '));
  }
  const faltan = DEPARTAMENTOS.filter(d => !datos.has(d));
  if (faltan.length) {
    throw new Error(`Faltan departamentos en el insumo de la AIR ${totales.anio}: ` + faltan.join(', '));
  }

  const referencias = new Map<string, Dec>([
    ['pobreza', totales.nbiNacional],
    ['poblacion', totales.poblacionNacional],
    ['desempleo', totales.desempleoNacional],
  ]);
  return participaciones(datos, referencias, parametros.pondAir);
}

/**
 * Distribuye el 100% de la AIR de un año.
 *
 * @param montoAir 34% de los ingresos corrientes del año (AIR al 100%).
 * @param controles Montos AIRD/AIRR ya redondeados por la tabla 2. Extensión
 *   del puerto: el motor Python usa `montoAir × 0,6` y `× 0,4`, que no son
 *   enteros cuando la AIR es impar y dejan la distribución descuadrada en
 *   fracciones de peso. Si se omite, se conserva el comportamiento Python.
 * @returns `[departamentos, regiones]`: AIRD por código DANE y AIRR por región.
 */
export function distribuirAir(
  montoAir: DecLike,
  variables: Iterable<VariablesAnio>,
  totales: Totales,
  parametros: ParametrosSGR = VIGENTE,
  regimen: Regimen = Regimen.APROPIACION,
  controles?: { departamentos: Dec; regiones: Dec },
): [Distribucion, Distribucion] {
  validarCatalogo();
  const monto = dec(montoAir);
  const part = participacionDepartamentos(variables, totales, parametros);
  const air100 = distribuirPorParticipacion(part, monto);

  const pDpto = parametros.airParticipacionDepartamento;
  const pRegion = parametros.airParticipacionRegion;
  const controlDpto = controles?.departamentos ?? monto.times(pDpto);
  const controlRegion = controles?.regiones ?? monto.times(pRegion);

  const montosDpto = new Map<string, Dec>();
  for (const [cod, valor] of air100) { montosDpto.set(cod, valor.times(pDpto)); }
  const distDpto = new Distribucion(AIRD.codigo, totales.anio, repartir(montosDpto, controlDpto, regimen), controlDpto);

  const montosRegion = new Map<string, Dec>(REGIONES.map(r => [r.codigo, CERO]));
  for (const [cod, valor] of air100) {
    const r = regionDe(cod).codigo;
    montosRegion.set(r, montosRegion.get(r)!.plus(valor.times(pRegion)));
  }
  const distRegion = new Distribucion(AIRR.codigo, totales.anio, repartir(montosRegion, controlRegion, regimen), controlRegion);

  distDpto.notas.push(`${montosDpto.size} departamentos · ponderadores NBI 0,5 · población 0,4 · desempleo 0,1 · art. 44 Ley 2056`);
  distRegion.notas.push(`${REGIONES.length} regiones · 40% del AIR departamental agregado por región · art. 45 Ley 2056`);
  return [distDpto, distRegion];
}

/**
 * Aporte de cada departamento a su región (40% de su AIR al 100%), sin redondear.
 * Se usa para la base del FAE y la trazabilidad del cálculo.
 */
export function aportePorDepartamentoARegion(
  montoAir: DecLike,
  variables: Iterable<VariablesAnio>,
  totales: Totales,
  parametros: ParametrosSGR = VIGENTE,
): Map<string, Dec> {
  const part = participacionDepartamentos(variables, totales, parametros);
  const air100 = distribuirPorParticipacion(part, dec(montoAir));
  const salida = new Map<string, Dec>();
  for (const [cod, valor] of air100) { salida.set(cod, valor.times(parametros.airParticipacionRegion)); }
  return salida;
}
