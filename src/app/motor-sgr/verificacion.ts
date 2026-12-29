/**
 * Listas de chequeo del manual, automatizadas (nums. 3.3, 4.2 y Anexo 2).
 *
 * Puerto de `sgr/verificacion.py`.
 */

import { Dec, DecLike, compararTexto, cuantizar, dec, formatear, sumar } from './decimal';
import { Distribucion } from './modelo';
import { Regimen } from './redondeo';

export type Severidad = 'error' | 'advertencia';

export interface Hallazgo {
  readonly codigo: string;
  readonly severidad: Severidad;
  readonly mensaje: string;
  /** Numeral del manual que exige la verificación. */
  readonly referencia: string;
}

export class ReporteVerificacion {
  readonly hallazgos: Hallazgo[] = [];
  readonly contexto: Record<string, string> = {};

  constructor(readonly anio: number) {}

  get errores(): Hallazgo[] { return this.hallazgos.filter(h => h.severidad === 'error'); }
  get advertencias(): Hallazgo[] { return this.hallazgos.filter(h => h.severidad === 'advertencia'); }
  get conforme(): boolean { return this.errores.length === 0; }

  agregar(codigo: string, mensaje: string, referencia = '', severidad: Severidad = 'error'): void {
    this.hallazgos.push({ codigo, severidad, mensaje, referencia });
  }

  resumen(): string {
    const lineas = [
      `Reporte de verificación · año ${this.anio} · ${this.conforme ? 'CONFORME' : 'NO CONFORME'}`,
      `${this.errores.length} errores · ${this.advertencias.length} advertencias`,
      ...this.hallazgos.map(h =>
        `${h.severidad === 'error' ? '✗' : '!'} ${h.codigo}: ${h.mensaje}${h.referencia ? ` [${h.referencia}]` : ''}`),
    ];
    return lineas.join('\n');
  }
}

function lista(claves: string[]): string {
  return claves.slice(0, 5).join(', ') + (claves.length > 5 ? ' …' : '');
}

/** Cuadratura, negativos y redondeo de una distribución individual. */
export function verificarDistribucion(dist: Distribucion, regimen: Regimen = Regimen.APROPIACION): Hallazgo[] {
  const hallazgos: Hallazgo[] = [];
  if (!dist.cuadra) {
    hallazgos.push({
      codigo: 'CUADRATURA', severidad: 'error', referencia: 'num. 3.3.i',
      mensaje: `${dist.concepto}: la suma distribuida (${formatear(dist.total)}) difiere del monto máximo ` +
        `(${formatear(dist.control)}) en ${formatear(dist.diferencia)}`,
    });
  }
  const negativos = [...dist.montos].filter(([, v]) => v.lt(0)).map(([k]) => k).sort(compararTexto);
  if (negativos.length) {
    hallazgos.push({
      codigo: 'NEGATIVOS', severidad: 'error', referencia: 'num. 5.1.1.c',
      mensaje: `${dist.concepto}: ${negativos.length} beneficiarios con monto negativo (${lista(negativos)})`,
    });
  }
  const mal = [...dist.montos].filter(([, v]) => !v.eq(cuantizar(v, regimen, 'half-even'))).map(([k]) => k);
  if (mal.length) {
    hallazgos.push({
      codigo: 'REDONDEO', severidad: 'error',
      referencia: regimen === Regimen.APROPIACION ? 'num. 3.3.v' : 'num. 4.2.v',
      mensaje: `${dist.concepto}: ${mal.length} montos con más de ${regimen} decimales`,
    });
  }
  if (dist.montos.size === 0) {
    hallazgos.push({
      codigo: 'VACIA', severidad: 'advertencia', referencia: '',
      mensaje: `${dist.concepto}: la distribución no tiene beneficiarios`,
    });
  }
  return hallazgos;
}

/** Verifica todas las distribuciones de un año del Plan de Recursos. */
export function verificarAnio(
  anio: number,
  ingresosCorrientes: DecLike,
  montosPorConcepto: ReadonlyMap<string, Dec>,
  distribuciones: Iterable<Distribucion>,
  regimen: Regimen = Regimen.APROPIACION,
): ReporteVerificacion {
  const reporte = new ReporteVerificacion(anio);
  const ingresos = dec(ingresosCorrientes);
  reporte.contexto['ingresos_corrientes'] = formatear(ingresos);
  reporte.contexto['regimen'] = `${regimen} decimales`;

  const total = sumar(montosPorConcepto.values());
  if (!total.eq(ingresos)) {
    reporte.agregar('TOTAL_ANIO',
      `Los conceptos suman ${formatear(total)} y los ingresos corrientes proyectados son ` +
      `${formatear(ingresos)}; diferencia de ${formatear(total.minus(ingresos))}`, 'num. 3.3.i');
  }
  for (const dist of distribuciones) {
    if (dist.anio !== anio) {
      reporte.agregar('ANIO_INCONSISTENTE', `${dist.concepto} corresponde al año ${dist.anio}, no a ${anio}`);
      continue;
    }
    const esperado = montosPorConcepto.get(dist.concepto);
    if (esperado !== undefined && !dist.control.eq(esperado)) {
      reporte.agregar('CONTROL',
        `${dist.concepto}: el control usado (${formatear(dist.control)}) no coincide con el monto del concepto (${formatear(esperado)})`,
        'num. 3.3.ii');
    }
    reporte.hallazgos.push(...verificarDistribucion(dist, regimen));
  }
  return reporte;
}

/**
 * Compara una distribución contra una referencia externa, beneficiario a
 * beneficiario (nums. 3.3.iii y 3.3.iv).
 */
export function comparar(
  calculado: ReadonlyMap<string, Dec>,
  referencia: ReadonlyMap<string, Dec>,
  etiqueta: string,
  tolerancia: DecLike = 0,
): Hallazgo[] {
  const tol = dec(tolerancia);
  const hallazgos: Hallazgo[] = [];
  const faltan = [...referencia.keys()].filter(k => !calculado.has(k)).sort(compararTexto);
  const sobran = [...calculado.keys()].filter(k => !referencia.has(k)).sort(compararTexto);
  if (faltan.length) {
    hallazgos.push({ codigo: 'FALTAN', severidad: 'error', referencia: 'num. 3.3.iii',
      mensaje: `${etiqueta}: ${faltan.length} beneficiarios de la referencia no están en el cálculo (${lista(faltan)})` });
  }
  if (sobran.length) {
    hallazgos.push({ codigo: 'SOBRAN', severidad: 'error', referencia: 'num. 3.3.iii',
      mensaje: `${etiqueta}: ${sobran.length} beneficiarios del cálculo no están en la referencia (${lista(sobran)})` });
  }
  const diferencias = [...calculado.keys()].filter(k => referencia.has(k)).sort(compararTexto)
    .map(k => [k, calculado.get(k)!.minus(referencia.get(k)!)] as [string, Dec])
    .filter(([, d]) => d.abs().gt(tol));
  if (diferencias.length) {
    const peor = diferencias.reduce((a, b) => (b[1].abs().gt(a[1].abs()) ? b : a));
    hallazgos.push({ codigo: 'DIFERENCIAS', severidad: 'error', referencia: 'num. 3.3.ii',
      mensaje: `${etiqueta}: ${diferencias.length} beneficiarios difieren de la referencia; la mayor es ${peor[0]} con ${formatear(peor[1])}` });
  }
  return hallazgos;
}
