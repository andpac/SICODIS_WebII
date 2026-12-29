/**
 * Fondo de Ahorro y Estabilización — FAE (manual, num. 3.2.1.1).
 *
 * Puerto de `sgr/reglas/fae.py`. Se distribuye entre los departamentos en
 * proporción a la AIR al 100% + la AIL compensada definitiva (agregada por
 * departamento) + las AD del departamento y sus municipios.
 */

import { AFAE } from './conceptos';
import { CERO, Dec, DecLike, PRECISION_INTERNA, conPrecision, dec, sumar } from './decimal';
import { Distribucion, normalizarDane } from './modelo';
import { Regimen, repartir } from './redondeo';
import { DEPARTAMENTOS } from './regiones';

/** Agrega por departamento la base de reparto del FAE. */
export function baseDepartamental(
  air100PorDepartamento: ReadonlyMap<string, DecLike>,
  ailPorMunicipio: ReadonlyMap<string, DecLike>,
  adPorBeneficiario: ReadonlyMap<string, DecLike>,
  departamentoDe: ReadonlyMap<string, string>,
): Map<string, Dec> {
  const base = new Map<string, Dec>(DEPARTAMENTOS.map(cod => [cod, CERO]));

  for (const [cod, valor] of air100PorDepartamento) {
    const clave = normalizarDane(cod);
    if (!base.has(clave)) { throw new Error(`${clave} no es un departamento del catálogo del SGR`); }
    base.set(clave, base.get(clave)!.plus(dec(valor)));
  }

  const mapa = new Map([...departamentoDe].map(([k, v]) => [normalizarDane(k), normalizarDane(v)]));
  const departamento = (codigo: string): string => {
    const clave = normalizarDane(codigo);
    if (base.has(clave)) { return clave; }
    const d = mapa.get(clave);
    if (d) { return d; }
    throw new Error(`El beneficiario ${clave} no tiene departamento asignado: no puede entrar en la base del FAE`);
  };

  for (const origen of [ailPorMunicipio, adPorBeneficiario]) {
    for (const [cod, valor] of origen) {
      const v = dec(valor);
      if (v.isZero()) { continue; }
      const d = departamento(cod);
      base.set(d, base.get(d)!.plus(v));
    }
  }
  return base;
}

/** Distribuye el FAE de un año: proporción simple sobre la base agregada. */
export function distribuirFae(
  montoFae: DecLike,
  basePorDepartamento: ReadonlyMap<string, DecLike>,
  anio: number,
  regimen: Regimen = Regimen.APROPIACION,
): Distribucion {
  const totalBase = sumar([...basePorDepartamento.values()].map(v => dec(v)));
  if (totalBase.lte(0)) {
    throw new Error(`La base de reparto del FAE de ${anio} es cero: verifique que la AIR, la AIL y las AD ya estén calculadas`);
  }
  const monto = dec(montoFae);
  const brutos = conPrecision(PRECISION_INTERNA, () =>
    new Map([...basePorDepartamento].map(([cod, v]) => [cod, dec(v).div(totalBase).times(monto)])));
  const dist = new Distribucion(AFAE.codigo, anio, repartir(brutos, monto, regimen), monto);
  dist.notas.push('Proporcional a AIR 100% + AIL compensada definitiva + AD (20% y 5%) por departamento · art. 113 Ley 2056 y art. 2.1.1.2.7 Decreto 1821');
  return dist;
}
