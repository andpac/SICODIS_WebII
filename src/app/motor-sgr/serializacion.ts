/**
 * Forma persistible (JSON) del resultado de una corrida.
 *
 * Los montos viajan como texto decimal exacto: nunca se convierten a `number`
 * dentro del motor. Esta es la forma que cruza el límite del Web Worker y la que
 * se guarda en IndexedDB.
 */

import { ResultadoCorrida } from './corrida';
import { Hallazgo } from './verificacion';

export interface DistribucionSerializada {
  control: string;
  /** Pares [código, monto] ordenados por código. */
  montos: [string, string][];
  notas: string[];
}

export interface AnioSerializado {
  anio: number;
  ingresosCorrientes: string;
  porConcepto: Record<string, string>;
  distribuciones: Record<string, DistribucionSerializada>;
  hallazgos: Hallazgo[];
  conforme: boolean;
}

export interface ResultadoSerializado {
  version: string;
  manual: string;
  parametros: string;
  supuestos: string[];
  avisos: string[];
  estado: ResultadoCorrida['estado'];
  duracionMs: number;
  bienios: {
    bienio: string; compensados: string[]; iteraciones: number;
    montoCompensado: string; factible: string; notas: string[];
  }[];
  anios: AnioSerializado[];
}

export function serializarResultado(r: ResultadoCorrida, avisosAdicionales: string[] = []): ResultadoSerializado {
  return {
    version: r.version,
    manual: r.manual,
    parametros: r.parametros,
    supuestos: [...r.supuestos],
    avisos: [...avisosAdicionales, ...r.avisos],
    estado: r.estado === 'conforme' && avisosAdicionales.length ? 'con_advertencias' : r.estado,
    duracionMs: r.duracionMs,
    bienios: r.bienios.map(b => ({
      bienio: b.bienio, compensados: b.compensados, iteraciones: b.iteraciones,
      montoCompensado: b.montoCompensado.toFixed(0), factible: b.factible.toFixed(6), notas: b.notas,
    })),
    anios: r.anios.map(a => ({
      anio: a.anio,
      ingresosCorrientes: a.ingresosCorrientes.toFixed(),
      porConcepto: Object.fromEntries([...a.porConcepto].map(([k, v]) => [k, v.toFixed()])),
      distribuciones: Object.fromEntries([...a.distribuciones].map(([k, d]) => [k, {
        control: d.control.toFixed(),
        montos: [...d.montos].sort(([x], [y]) => (x < y ? -1 : x > y ? 1 : 0)).map(([c, v]) => [c, v.toFixed()] as [string, string]),
        notas: d.notas,
      }])),
      hallazgos: [...a.reporte.hallazgos],
      conforme: a.reporte.conforme,
    })),
  };
}
