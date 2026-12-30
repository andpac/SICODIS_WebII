/** Lectura del presupuesto del bienio que usa el cálculo local de la IAC. */

import { FilaPresupuestoIac } from '../models/sgr-iac.models';
import { D } from '../motor-sgr/decimal';
import { CONCEPTOS_IAC, normalizarEntidad } from '../motor-sgr/iac';
import { aDecimal, valorCelda } from '../motor-sgr/insumos';
import { cargarWorkbook } from './exceljs-loader';

export const HOJA_PRESUPUESTO = 'Presupuesto';
export const COLUMNAS_PRESUPUESTO = ['codigo_entidad', 'entidad', 'id_concepto', 'valor'] as const;

/** Conceptos con presupuesto: todos menos los no aforados. */
export const CONCEPTOS_PRESUPUESTO = CONCEPTOS_IAC.filter(c => c.porcentaje !== null);

const MAX_ERRORES = 100;

export interface LecturaPresupuesto {
  filas: FilaPresupuestoIac[];
  errores: string[];
}

export const texto = (celda: unknown): string => String(valorCelda(celda) ?? '').trim();

/** Valida la matriz de la hoja (la primera fila es el encabezado). */
export function validarPresupuesto(matriz: unknown[][]): LecturaPresupuesto {
  const errores: string[] = [];
  let omitidos = 0;
  const error = (mensaje: string): void => {
    if (errores.length < MAX_ERRORES) { errores.push(mensaje); } else { omitidos++; }
  };

  const encabezado = (matriz[0] ?? []).map(c => texto(c).toLowerCase());
  const [iCodigo, iEntidad, iConcepto, iValor] = COLUMNAS_PRESUPUESTO.map(c => encabezado.indexOf(c));
  const faltan = COLUMNAS_PRESUPUESTO.filter((c, i) => c !== 'entidad' && [iCodigo, iEntidad, iConcepto, iValor][i] < 0);
  if (faltan.length) {
    return { filas: [], errores: [`Faltan las columnas: ${faltan.join(', ')}. No cambie los encabezados de la plantilla.`] };
  }

  const permitidos = new Set(CONCEPTOS_PRESUPUESTO.map(c => c.id));
  const vistos = new Map<string, number>();
  const conValor = new Set<number>();
  const filas: FilaPresupuestoIac[] = [];

  for (let i = 1; i < matriz.length; i++) {
    const celdas = matriz[i] ?? [];
    const linea = i + 1;
    if (celdas.every(c => texto(c) === '')) { continue; }

    let codigoEntidad: string;
    try {
      codigoEntidad = normalizarEntidad(texto(celdas[iCodigo]));
    } catch (e) {
      error(`Línea ${linea}: ${(e as Error).message}.`);
      continue;
    }
    const idConcepto = Number(texto(celdas[iConcepto]) || NaN);
    if (!permitidos.has(idConcepto)) {
      error(`Línea ${linea}: el concepto «${texto(celdas[iConcepto])}» no hace parte del presupuesto de la IAC.`);
      continue;
    }
    const valor = aDecimal(valorCelda(celdas[iValor]));
    if (valor === null || new D(valor).lt(0)) {
      error(`Línea ${linea}: el valor «${texto(celdas[iValor])}» de ${codigoEntidad} debe ser un número mayor o igual a cero.`);
      continue;
    }
    const clave = `${codigoEntidad}|${idConcepto}`;
    if (vistos.has(clave)) {
      error(`Línea ${linea}: ${codigoEntidad} está repetida en el concepto ${idConcepto}; ya aparece en la línea ${vistos.get(clave)}.`);
      continue;
    }
    vistos.set(clave, linea);
    if (new D(valor).gt(0)) { conValor.add(idConcepto); }
    filas.push({ codigoEntidad, entidad: iEntidad < 0 ? '' : texto(celdas[iEntidad]), idConcepto, valor });
  }

  const sinPresupuesto = CONCEPTOS_PRESUPUESTO.filter(c => !conValor.has(c.id));
  if (sinPresupuesto.length) {
    error(`Conceptos sin presupuesto: ${sinPresupuesto.map(c => `${c.id} (${c.nombre})`).join(', ')}.`);
  }
  if (omitidos) { errores.push(`… y ${omitidos} hallazgos más.`); }
  return { filas, errores };
}

/** Lee el presupuesto de un libro `.xlsx`. */
export async function leerPresupuesto(archivo: File): Promise<LecturaPresupuesto> {
  const matriz = await leerHoja(archivo, HOJA_PRESUPUESTO);
  return matriz ? validarPresupuesto(matriz) : { filas: [], errores: [`El archivo no contiene la hoja «${HOJA_PRESUPUESTO}».`] };
}

/** Matriz de una hoja de un libro `.xlsx`; `null` si no la tiene. */
export async function leerHoja(archivo: File, nombre: string): Promise<unknown[][] | null> {
  const Workbook = await cargarWorkbook();
  const libro = new Workbook();
  await libro.xlsx.load(await archivo.arrayBuffer());
  const hoja = libro.getWorksheet(nombre);
  if (!hoja) { return null; }
  const matriz: unknown[][] = [];
  hoja.eachRow({ includeEmpty: true }, (fila, numero) => { matriz[numero - 1] = (fila.values as unknown[]).slice(1); });
  return Array.from(matriz, f => Array.from(f ?? []));
}
