/**
 * Regímenes de redondeo del SGR y reparto de residuos.
 *
 * Puerto de `sgr/redondeo.py`. El manual impone dos regímenes:
 *
 * - **Apropiación presupuestal** (nums. 3.3.v y 5.3.1): cero decimales.
 * - **Comunicación al SPGR** (nums. 4.2.v y 5.1.1.b): dos decimales.
 *
 * Redondear cada beneficiario por separado rompe la cuadratura; el reparto usa
 * el método del residuo mayor con desempate determinístico.
 */

import { CERO, D, Dec, DecLike, compararTexto, cuantizar, cuanto, dec, sumar } from './decimal';

export enum Regimen {
  /** Apropiación presupuestal: cero decimales (PR, desahorro, mayor recaudo). */
  APROPIACION = 0,
  /** Comunicación al SPGR: dos decimales (PBC e IAC). */
  SPGR = 2,
}

export function cuantoDe(regimen: Regimen): Dec {
  return cuanto(regimen);
}

/** Redondea una cifra individual al régimen (half-up). */
export function redondear(valor: DecLike, regimen: Regimen): Dec {
  return cuantizar(dec(valor), regimen, 'half-up');
}

/** Trunca una cifra individual al régimen. */
export function truncar(valor: DecLike, regimen: Regimen): Dec {
  return cuantizar(dec(valor), regimen, 'down');
}

/**
 * Redondea un conjunto de montos garantizando que sumen exactamente `control`.
 *
 * Se redondea hacia abajo y las unidades que faltan se asignan a los
 * beneficiarios con mayor parte fraccionaria, desempatando por mayor monto y
 * luego por clave, de modo que el resultado no depende del orden de entrada.
 *
 * @throws Error si hay montos negativos o no hay beneficiarios para un control distinto de cero.
 */
export function repartir(
  montos: ReadonlyMap<string, Dec>,
  control: DecLike,
  regimen: Regimen = Regimen.APROPIACION,
): Map<string, Dec> {
  const negativos = [...montos].filter(([, v]) => v.isNeg() && !v.isZero()).map(([k]) => k);
  if (negativos.length) {
    throw new Error('No se pueden repartir montos negativos: ' + negativos.sort(compararTexto).join(', '));
  }

  const controlR = redondear(control, regimen);
  if (montos.size === 0) {
    if (!controlR.isZero()) {
      throw new Error(`No hay beneficiarios para repartir un control de ${controlR}`);
    }
    return new Map();
  }

  const piso = new Map<string, Dec>();
  for (const [k, v] of montos) { piso.set(k, truncar(v, regimen)); }
  const residuo = controlR.minus(sumar(piso.values()));
  if (residuo.isZero()) { return piso; }

  const paso = cuantoDe(regimen);
  const unidades = residuo.abs().div(paso).toDecimalPlaces(0, D.ROUND_HALF_EVEN).toNumber();
  const signo = residuo.gt(0) ? 1 : -1;

  // Prioridad: mayor parte fraccionaria, luego mayor monto, luego clave.
  const fraccion = new Map<string, Dec>();
  for (const [k, v] of montos) { fraccion.set(k, v.minus(piso.get(k)!)); }
  const orden = [...montos.keys()].sort((a, b) => {
    const porFraccion = fraccion.get(b)!.cmp(fraccion.get(a)!);
    if (porFraccion !== 0) { return porFraccion; }
    const porMonto = montos.get(b)!.cmp(montos.get(a)!);
    if (porMonto !== 0) { return porMonto; }
    return compararTexto(a, b);
  });
  if (signo < 0) { orden.reverse(); }

  const ajustado = new Map(piso);
  const delta = paso.times(signo);
  for (let i = 0; i < unidades; i++) {
    const clave = orden[i % orden.length];
    ajustado.set(clave, ajustado.get(clave)!.plus(delta));
  }

  if ([...ajustado.values()].some(v => v.lt(CERO))) {
    throw new Error(
      `El reparto del residuo produjo montos negativos; revise el control (${controlR}) ` +
      `frente a la suma de los montos (${sumar(montos.values())})`,
    );
  }
  return ajustado;
}

/** Indica si la suma de `montos` es exactamente `control`. */
export function cuadra(montos: ReadonlyMap<string, Dec>, control: DecLike): boolean {
  return sumar(montos.values()).eq(dec(control));
}
