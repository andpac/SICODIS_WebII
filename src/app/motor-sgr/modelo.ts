/**
 * Modelo de dominio: variables de distribución, totales y resultados.
 *
 * Puerto de `sgr/modelo.py`.
 */

import { CERO, Dec, DecLike, dec, sumar } from './decimal';

/**
 * Normaliza un código DANE a cinco dígitos.
 *
 * Los archivos pueden perder el cero inicial de Antioquia (05) y Atlántico (08)
 * al pasar por Excel (manual, num. 8.2). Este es el único punto donde se
 * resuelve esa ambigüedad.
 */
export function normalizarDane(codigo: string | number): string {
  const texto = String(codigo).trim().replace('.0', '');
  if (!/^\d+$/.test(texto)) {
    throw new Error(`Código DANE no numérico: '${codigo}'`);
  }
  if (texto.length > 5) {
    throw new Error(`Código DANE de más de cinco dígitos: '${codigo}'`);
  }
  return texto.padStart(5, '0');
}

/** Variables socioeconómicas de un beneficiario para un año del PR. */
export interface VariablesAnio {
  readonly codigo: string;
  readonly anio: number;
  readonly poblacion?: Dec | null;
  readonly nbi?: Dec | null;
  readonly desempleo?: Dec | null;
  readonly ppnc?: Dec | null;
}

export interface VariablesEntrada {
  codigo: string | number;
  anio: number;
  poblacion?: DecLike | null;
  nbi?: DecLike | null;
  desempleo?: DecLike | null;
  ppnc?: DecLike | null;
}

/** Construye y valida las variables de un beneficiario (no se admiten negativos). */
export function variables(entrada: VariablesEntrada): VariablesAnio {
  const codigo = normalizarDane(entrada.codigo);
  const convertir = (campo: 'poblacion' | 'nbi' | 'desempleo' | 'ppnc'): Dec | null => {
    const valor = entrada[campo];
    if (valor === null || valor === undefined || valor === '') { return null; }
    const d = dec(valor);
    if (d.lt(0)) {
      throw new Error(`${campo} negativo para ${codigo} en ${entrada.anio}: ${valor}`);
    }
    return d;
  };
  return {
    codigo, anio: entrada.anio,
    poblacion: convertir('poblacion'), nbi: convertir('nbi'),
    desempleo: convertir('desempleo'), ppnc: convertir('ppnc'),
  };
}

/** Valores de referencia nacionales de un año (denominadores de las fórmulas). */
export interface Totales {
  readonly anio: number;
  readonly nbiNacional: Dec;
  readonly desempleoNacional?: Dec | null;
  readonly poblacionNacional?: Dec | null;
  readonly ppncNacional?: Dec | null;
}

export function totales(entrada: {
  anio: number; nbiNacional: DecLike;
  desempleoNacional?: DecLike | null; poblacionNacional?: DecLike | null; ppncNacional?: DecLike | null;
}): Totales {
  const nbi = dec(entrada.nbiNacional);
  if (nbi.lte(0)) {
    throw new Error(`El NBI nacional de ${entrada.anio} debe ser positivo: ${nbi}`);
  }
  const opt = (v: DecLike | null | undefined) => (v === null || v === undefined ? null : dec(v));
  return {
    anio: entrada.anio, nbiNacional: nbi,
    desempleoNacional: opt(entrada.desempleoNacional),
    poblacionNacional: opt(entrada.poblacionNacional),
    ppncNacional: opt(entrada.ppncNacional),
  };
}

/** Resultado de distribuir una asignación entre beneficiarios en un año. */
export class Distribucion {
  readonly notas: string[] = [];

  constructor(
    readonly concepto: string,
    readonly anio: number,
    public montos: Map<string, Dec> = new Map(),
    /** Monto máximo a distribuir, que la suma de `montos` debe reproducir. */
    readonly control: Dec = CERO,
  ) {}

  get total(): Dec { return sumar(this.montos.values()); }
  get diferencia(): Dec { return this.total.minus(this.control); }
  get cuadra(): boolean { return this.diferencia.isZero(); }

  /** Monto de un beneficiario (0 si no aparece). */
  de(codigo: string): Dec {
    const clave = /^RE\d{3}$/.test(codigo) ? codigo : normalizarDane(codigo);
    return this.montos.get(clave) ?? CERO;
  }

  get size(): number { return this.montos.size; }

  sinCeros(): Map<string, Dec> {
    return new Map([...this.montos].filter(([, v]) => !v.isZero()));
  }
}

/** Indexa variables por (código DANE, año) detectando duplicados. */
export function indexar(lista: Iterable<VariablesAnio>): Map<string, VariablesAnio> {
  const indice = new Map<string, VariablesAnio>();
  for (const v of lista) {
    const clave = `${v.codigo}|${v.anio}`;
    if (indice.has(clave)) {
      throw new Error(
        `Variables duplicadas para ${v.codigo} en ${v.anio}: cada beneficiario debe aparecer una sola vez por año`,
      );
    }
    indice.set(clave, v);
  }
  return indice;
}
