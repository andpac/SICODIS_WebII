/**
 * Conformación de las regiones del SGR (art. 45 de la Ley 2056 de 2020).
 *
 * Puerto de `sgr/catalogos/regiones.py`. Identificadores y asignación tomados
 * del ejercicio de distribución 2027-2036 de la SDRT.
 */

import { compararTexto } from './decimal';
import { normalizarDane } from './modelo';

export interface Region {
  readonly codigo: string;
  readonly idRegion: number;
  readonly nombre: string;
  readonly departamentos: readonly string[];
}

function region(codigo: string, idRegion: number, nombre: string, departamentos: string[]): Region {
  return { codigo, idRegion, nombre, departamentos: departamentos.map(d => normalizarDane(d)) };
}

export const CARIBE = region('RE001', 1, 'Región Caribe',
  ['08000', '13000', '20000', '23000', '44000', '47000', '70000', '88000']);
export const CENTRO_ORIENTE = region('RE002', 2, 'Región Centro - Oriente',
  ['11000', '15000', '25000', '54000', '68000']);
export const EJE_CAFETERO = region('RE003', 3, 'Región Eje Cafetero',
  ['05000', '17000', '63000', '66000']);
export const PACIFICO = region('RE004', 4, 'Región Pacífico',
  ['19000', '27000', '52000', '76000']);
export const CENTRO_SUR = region('RE005', 5, 'Región Centro - Sur',
  ['18000', '41000', '86000', '91000', '73000']);
export const LLANOS = region('RE006', 6, 'Región del LLano',
  ['50000', '81000', '85000', '95000', '94000', '97000', '99000']);

export const REGIONES: readonly Region[] = [CARIBE, CENTRO_ORIENTE, EJE_CAFETERO, PACIFICO, CENTRO_SUR, LLANOS];

export const REGION_POR_CODIGO: ReadonlyMap<string, Region> = new Map(REGIONES.map(r => [r.codigo, r]));

const DEPTO_A_REGION: ReadonlyMap<string, Region> = new Map(
  REGIONES.flatMap(r => r.departamentos.map(d => [d, r] as [string, Region])),
);

/** Los 33 códigos departamentales (32 departamentos y Bogotá D.C.), ordenados. */
export const DEPARTAMENTOS: readonly string[] = [...DEPTO_A_REGION.keys()].sort(compararTexto);

/** Región del SGR a la que pertenece un departamento. */
export function regionDe(codDepartamento: string): Region {
  const codigo = normalizarDane(codDepartamento);
  const r = DEPTO_A_REGION.get(codigo);
  if (!r) {
    throw new Error(
      `El departamento ${codigo} no está asignado a ninguna región del SGR. ` +
      'Verifique el código o actualice el catálogo (art. 45, Ley 2056).',
    );
  }
  return r;
}

/** Comprueba que ningún departamento esté en dos regiones y que sean 33. */
export function validarCatalogo(): void {
  const vistos = new Map<string, string>();
  for (const r of REGIONES) {
    for (const d of r.departamentos) {
      if (vistos.has(d)) {
        throw new Error(`El departamento ${d} aparece en ${vistos.get(d)} y en ${r.codigo}`);
      }
      vistos.set(d, r.codigo);
    }
  }
  if (vistos.size !== 33) {
    throw new Error(`El catálogo tiene ${vistos.size} departamentos; se esperaban 33 (32 departamentos y Bogotá D.C.)`);
  }
}
