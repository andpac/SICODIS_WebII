/**
 * Aritmética decimal exacta del motor de distribución del SGR.
 *
 * Reproduce el contexto `decimal` de Python que usa el motor de referencia
 * (`sgr-distribucion` v0.1.0): precisión de 28 dígitos significativos por
 * defecto, 40 dentro de los bloques `localcontext()` del cálculo intermedio, y
 * redondeo a la mitad par (ROUND_HALF_EVEN) en las operaciones aritméticas.
 * Mantener los mismos contextos es lo que permite que el puerto produzca las
 * mismas cifras, al peso, que la implementación Python.
 *
 * Nunca use `number` para montos: las cifras del SGR llegan a trece dígitos en
 * pesos y en punto flotante binario la cuadratura fallaría de forma intermitente.
 */

import DecimalBase from 'decimal.js';

/** Precisión por defecto (la del contexto de Python). */
export const PRECISION_DEFECTO = 28;

/** Precisión del cálculo intermedio (`PRECISION_INTERNA` del motor Python). */
export const PRECISION_INTERNA = 40;

/** Constructor decimal propio del motor, aislado de cualquier otro uso de decimal.js. */
export const D = DecimalBase.clone({
  precision: PRECISION_DEFECTO,
  rounding: DecimalBase.ROUND_HALF_EVEN,
  toExpNeg: -40,
  toExpPos: 40,
});

export type Dec = InstanceType<typeof D>;

/** Valor aceptado donde se espera un decimal. */
export type DecLike = Dec | string | number;

export const CERO: Dec = new D(0);
export const UNO: Dec = new D(1);

/** Convierte a decimal sin redondear (equivale a `Decimal(x)` de Python). */
export function dec(valor: DecLike): Dec {
  return valor instanceof D ? valor : new D(valor);
}

/**
 * Ejecuta `fn` con la precisión indicada y la restaura al terminar.
 * Equivale a `with localcontext() as ctx: ctx.prec = precision`.
 */
export function conPrecision<T>(precision: number, fn: () => T): T {
  const anterior = D.precision;
  D.set({ precision });
  try {
    return fn();
  } finally {
    D.set({ precision: anterior });
  }
}

/** Suma con la precisión vigente, en el orden de iteración (como `sum(..., D(0))`). */
export function sumar(valores: Iterable<Dec>): Dec {
  let total = CERO;
  for (const v of valores) {
    total = total.plus(v);
  }
  return total;
}

/** Cuanto de un régimen: 1 para cero decimales, 0.01 para dos. */
export function cuanto(decimales: number): Dec {
  return new D(1).div(new D(10).pow(decimales));
}

/** `quantize` con redondeo explícito, sin depender de la precisión vigente. */
export function cuantizar(valor: Dec, decimales: number, modo: 'half-up' | 'down' | 'half-even'): Dec {
  const rounding = modo === 'half-up'
    ? D.ROUND_HALF_UP
    : modo === 'down' ? D.ROUND_DOWN : D.ROUND_HALF_EVEN;
  return valor.toDecimalPlaces(decimales, rounding);
}

/** Formato legible para mensajes: separador de miles con punto, coma decimal. */
export function formatear(valor: Dec): string {
  const [entero, fraccion] = valor.toFixed().split('.');
  const signo = entero.startsWith('-') ? '-' : '';
  const digitos = signo ? entero.slice(1) : entero;
  const conMiles = digitos.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return signo + conMiles + (fraccion ? ',' + fraccion : '');
}

/** Comparación de cadenas por punto de código, como `str < str` en Python. */
export function compararTexto(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}
