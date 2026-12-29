/**
 * Fórmula de participación multiplicativa común a la AIL, la AIR y el FONPET.
 *
 * Puerto de `sgr/reglas/factores.py`:
 *
 *     participación_i = Π_c (variable_ci / referencia_c) ^ ponderador_c
 *                       ────────────────────────────────────────────────
 *                       Σ_j Π_c (variable_cj / referencia_c) ^ ponderador_c
 */

import { D, Dec, DecLike, PRECISION_INTERNA, UNO, conPrecision, dec, sumar } from './decimal';
import { Ponderadores } from './parametros';

/** Calcula `(variable / referencia) ** ponderador` con la precisión interna. */
export function factor(variable: DecLike, referencia: DecLike, ponderador: DecLike): Dec {
  const v = dec(variable);
  const r = dec(referencia);
  if (r.isZero()) { throw new Error('La referencia de un factor no puede ser cero'); }
  if (v.lt(0)) { throw new Error(`Variable negativa en un factor: ${v}`); }
  if (v.isZero()) { return new D(0); }
  return conPrecision(PRECISION_INTERNA, () => v.div(r).pow(dec(ponderador)));
}

/** Producto de los factores de un beneficiario para todos los criterios. */
export function productoFactores(
  variables: ReadonlyMap<string, Dec>,
  referencias: ReadonlyMap<string, Dec>,
  ponderadores: Ponderadores,
): Dec {
  const faltantes = [...ponderadores.valores.keys()].filter(c => !variables.has(c));
  if (faltantes.length) {
    throw new Error('Faltan variables para los criterios: ' + faltantes.sort().join(', '));
  }
  return conPrecision(PRECISION_INTERNA, () => {
    let resultado = UNO;
    for (const [criterio, peso] of ponderadores.valores) {
      resultado = resultado.times(factor(variables.get(criterio)!, referencias.get(criterio)!, peso));
    }
    return resultado;
  });
}

/**
 * Participación normalizada de cada entidad (las participaciones suman 1).
 *
 * @throws Error si no hay entidades elegibles o todos los productos son cero.
 */
export function participaciones(
  variablesPorEntidad: ReadonlyMap<string, ReadonlyMap<string, Dec>>,
  referencias: ReadonlyMap<string, Dec>,
  ponderadores: Ponderadores,
): Map<string, Dec> {
  if (variablesPorEntidad.size === 0) {
    throw new Error('No hay entidades elegibles: la fórmula de participación no está definida sobre un conjunto vacío');
  }
  return conPrecision(PRECISION_INTERNA, () => {
    const productos = new Map<string, Dec>();
    for (const [entidad, vars] of variablesPorEntidad) {
      productos.set(entidad, productoFactores(vars, referencias, ponderadores));
    }
    const suma = sumar(productos.values());
    if (suma.isZero()) {
      throw new Error('Todos los productos de factores son cero: revise las variables de entrada, ninguna entidad recibiría recursos');
    }
    const salida = new Map<string, Dec>();
    for (const [entidad, valor] of productos) { salida.set(entidad, valor.div(suma)); }
    return salida;
  });
}

/** Aplica participaciones a un monto, sin redondear todavía. */
export function distribuirPorParticipacion(part: ReadonlyMap<string, Dec>, monto: DecLike): Map<string, Dec> {
  return conPrecision(PRECISION_INTERNA, () => {
    const m = dec(monto);
    const salida = new Map<string, Dec>();
    for (const [k, p] of part) { salida.set(k, m.times(p)); }
    return salida;
  });
}

/** Atajo para construir el mapa de criterios de una entidad. */
export function criterios(valores: Record<string, Dec>): Map<string, Dec> {
  return new Map(Object.entries(valores));
}
