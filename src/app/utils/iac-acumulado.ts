/** Lectura del Funcionamiento distribuido en el bienio antes de la IAC. */

import { FilaAcumuladoIac } from '../models/sgr-iac.models';
import { D } from '../motor-sgr/decimal';
import { normalizarEntidad } from '../motor-sgr/iac';
import { aDecimal, valorCelda } from '../motor-sgr/insumos';
import { leerHoja, texto } from './iac-presupuesto';

export const HOJA_ACUMULADO = 'Acumulado';
export const COLUMNAS_ACUMULADO = ['codigo_entidad', 'entidad', 'acumulado'] as const;

const MAX_ERRORES = 100;

export interface LecturaAcumulado {
  filas: FilaAcumuladoIac[];
  errores: string[];
}

/** Valida la matriz de la hoja (la primera fila es el encabezado). */
export function validarAcumulado(matriz: unknown[][]): LecturaAcumulado {
  const encabezado = (matriz[0] ?? []).map(c => texto(c).toLowerCase());
  const [iCodigo, iEntidad, iValor] = COLUMNAS_ACUMULADO.map(c => encabezado.indexOf(c));
  if (iCodigo < 0 || iValor < 0) {
    return { filas: [], errores: ['El archivo debe tener las columnas codigo_entidad y acumulado. No cambie los encabezados de la plantilla.'] };
  }

  const errores: string[] = [];
  const filas: FilaAcumuladoIac[] = [];
  const vistos = new Map<string, number>();
  for (let i = 1; i < matriz.length; i++) {
    const celdas = matriz[i] ?? [];
    const linea = i + 1;
    if (celdas.every(c => texto(c) === '')) { continue; }
    let codigoEntidad: string;
    try {
      codigoEntidad = normalizarEntidad(texto(celdas[iCodigo]));
    } catch (e) {
      errores.push(`Línea ${linea}: ${(e as Error).message}.`);
      continue;
    }
    const valor = aDecimal(valorCelda(celdas[iValor]));
    if (valor === null || new D(valor).lt(0)) {
      errores.push(`Línea ${linea}: el acumulado «${texto(celdas[iValor])}» de ${codigoEntidad} debe ser un número mayor o igual a cero. Si no ha recibido recursos, escriba 0.`);
      continue;
    }
    if (vistos.has(codigoEntidad)) {
      errores.push(`Línea ${linea}: ${codigoEntidad} está repetida; ya aparece en la línea ${vistos.get(codigoEntidad)}.`);
      continue;
    }
    vistos.set(codigoEntidad, linea);
    filas.push({ codigoEntidad, entidad: iEntidad < 0 ? '' : texto(celdas[iEntidad]), valor });
  }
  if (!filas.length && !errores.length) { errores.push('El archivo no tiene entidades.'); }
  if (errores.length > MAX_ERRORES) {
    errores.splice(MAX_ERRORES, Infinity, `… y ${errores.length - MAX_ERRORES} hallazgos más.`);
  }
  return { filas, errores };
}

/** Lee el acumulado de un libro `.xlsx`. */
export async function leerAcumulado(archivo: File): Promise<LecturaAcumulado> {
  const matriz = await leerHoja(archivo, HOJA_ACUMULADO);
  return matriz ? validarAcumulado(matriz) : { filas: [], errores: [`El archivo no contiene la hoja «${HOJA_ACUMULADO}».`] };
}
