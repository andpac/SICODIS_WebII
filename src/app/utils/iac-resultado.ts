/** Une los insumos de la IAC con el motor de cálculo y prepara su resultado. */

import { ORDEN_ENTIDADES_IAC } from '../data/sgr-iac-orden-entidades';
import {
  AcumuladoFuncionamientoIac, CalculoMotorIac, FilaDeterminacion, InsumoMhcp, PresupuestoIac, ResultadoCalculoIac, ResumenEntidadIac,
} from '../models/sgr-iac.models';
import { D, Dec, sumar } from '../motor-sgr/decimal';
import { CONCEPTOS_IAC, ENTIDAD_POR_DISTRIBUIR, ValorEntidadIac, calcularIac, listar, normalizarEntidad } from '../motor-sgr/iac';
import { COD_CAMPO } from './plantilla-excel.validator';

/** Campo de la plantilla del MME → concepto de la IAC. */
const CONCEPTO_MME: ReadonlyArray<readonly [string, number]> = [
  [COD_CAMPO.ad20, 56],
  [COD_CAMPO.ad5, 57],
  [COD_CAMPO.ad20NoAforado, 115],
  [COD_CAMPO.ad5NoAforado, 116],
];

/** Hallazgo que impide dar por definitivo el XML. */
export const DESCUENTO_SIN_DIRECTAS = 'DESCUENTO_SIN_DIRECTAS';

export interface InsumosCalculoIac {
  mhcp: InsumoMhcp;
  anh: readonly FilaDeterminacion[];
  anm: readonly FilaDeterminacion[];
  mme: readonly FilaDeterminacion[];
  presupuesto: PresupuestoIac;
  /** Sin él no se aplica el tope de Funcionamiento. */
  acumulado?: AcumuladoFuncionamientoIac;
  /** Hay un cargue activo de Fun&Fis, que el cálculo no usa. */
  conFunFis: boolean;
}

function indexar(filas: readonly FilaDeterminacion[]): Map<string, FilaDeterminacion> {
  return new Map(filas.map(f => [normalizarEntidad(f.codigoDane), f]));
}

/** Calcula la IAC. Lanza un error legible si los insumos no lo permiten. */
export function construirResultadoIac(idIac: number, insumos: InsumosCalculoIac, fecha = new Date()): ResultadoCalculoIac {
  const { mhcp, anh, anm, mme, presupuesto } = insumos;
  const totalCampo = (campo: string): Dec =>
    sumar([...anh, ...anm].map(f => new D(f.valores[campo] ?? 0)));

  const determinacionesMme: ValorEntidadIac[] = mme.flatMap(f => CONCEPTO_MME
    .filter(([campo]) => f.valores[campo])
    .map(([campo, idConcepto]) => ({ codigoEntidad: f.codigoDane, idConcepto, valor: f.valores[campo] })));

  const r = calcularIac({
    recaudo: new D(mhcp.ingresosAnh.toFixed(2)).plus(mhcp.ingresosAnm.toFixed(2)),
    presupuesto: presupuesto.filas,
    determinacionesMme,
    ordenEntidades: ORDEN_ENTIDADES_IAC,
    totalesAgencias: { ad20: totalCampo(COD_CAMPO.ad20), ad5: totalCampo(COD_CAMPO.ad5) },
    acumuladoFuncionamiento: insumos.acumulado?.filas,
  });

  const nombres = new Map<string, string>([[ENTIDAD_POR_DISTRIBUIR, 'Funcionamiento (Recursos por distribuir)']]);
  for (const f of [...anm, ...anh, ...mme]) {
    if (f.entidad) { nombres.set(normalizarEntidad(f.codigoDane), f.entidad); }
  }
  for (const f of presupuesto.filas) {
    if (f.entidad) { nombres.set(f.codigoEntidad, f.entidad); }
  }
  const nombre = (codigo: string): string => nombres.get(codigo) ?? codigo;
  const nombreConcepto = new Map(CONCEPTOS_IAC.map(c => [c.id, c.nombre]));

  const presupuestoDe = new Map<number, Dec>();
  for (const f of presupuesto.filas) {
    presupuestoDe.set(f.idConcepto, (presupuestoDe.get(f.idConcepto) ?? new D(0)).plus(f.valor));
  }

  const hallazgos: CalculoMotorIac['hallazgos'] = r.hallazgos.map(h => ({ ...h }));
  if (insumos.conFunFis) {
    hallazgos.push({
      codigo: 'FUNFIS_NO_APLICADO', severidad: 'advertencia',
      mensaje: 'Las determinaciones de Fun&Fis no se usan en el cálculo: Funcionamiento y Fiscalización se distribuyen según el presupuesto, como en SICODIS.',
    });
  }

  if (!r.topeFuncionamiento) {
    hallazgos.push({
      codigo: 'FUNCIONAMIENTO_SIN_TOPE', severidad: 'advertencia',
      mensaje: 'No se verificó si alguna entidad supera su presupuesto de Funcionamiento: cargue el acumulado en el paso Presupuesto.',
    });
  }
  const descuentosSinDirectas = mme
    .filter(f => Number(f.valores[COD_CAMPO.descuentos] ?? 0) && !CONCEPTO_MME.some(([campo]) => Number(f.valores[campo] ?? 0)))
    .map(f => normalizarEntidad(f.codigoDane));
  if (descuentosSinDirectas.length) {
    hallazgos.push({
      codigo: DESCUENTO_SIN_DIRECTAS, severidad: 'advertencia',
      mensaje: `Entidades con descuento y sin Asignaciones Directas en el mes: ${listar(descuentosSinDirectas)}.`,
    });
  }

  const calculo: CalculoMotorIac = {
    recaudo: r.recaudo.toFixed(2),
    total: r.total.toFixed(2),
    conforme: r.conforme,
    porConcepto: CONCEPTOS_IAC.map(c => ({
      idConcepto: c.id,
      concepto: c.nombre,
      porcentaje: c.porcentaje === null ? null : Number(c.porcentaje),
      presupuesto: (presupuestoDe.get(c.id) ?? new D(0)).toNumber(),
      valor: r.totalPorConcepto.get(c.id)!.toNumber(),
    })),
    detalle: r.filas.map(f => ({
      codigoEntidad: f.codigoEntidad,
      entidad: nombre(f.codigoEntidad),
      idConcepto: f.idConcepto,
      concepto: nombreConcepto.get(f.idConcepto)!,
      valor: f.valor.toFixed(2),
    })),
    ajustes: r.ajustes.map(a => ({
      concepto: nombreConcepto.get(a.idConcepto)!,
      codigoEntidad: a.codigoEntidad,
      entidad: nombre(a.codigoEntidad),
      diferencia: a.diferencia.toFixed(2),
    })),
    hallazgos,
    topeFuncionamiento: r.topeFuncionamiento ? {
      excedente: r.topeFuncionamiento.excedente.toFixed(2),
      entidades: r.topeFuncionamiento.topes.map(t => ({
        codigoEntidad: t.codigoEntidad, entidad: nombre(t.codigoEntidad),
        calculado: t.calculado.toFixed(2), saldo: t.saldo.toFixed(2),
      })),
      sinAcumulado: [...r.topeFuncionamiento.sinAcumulado],
    } : undefined,
  };

  return {
    idIac,
    fechaCalculo: fecha.toISOString(),
    resumenPorEntidad: resumirPorEntidad(calculo, insumos),
    archivos: [],
    avance: [],
    enviadaAValidacion: false,
    versionParametros: 'Ley 2056/2020',
    calculo,
  };
}

function resumirPorEntidad(calculo: CalculoMotorIac, insumos: InsumosCalculoIac): ResumenEntidadIac[] {
  const [anh, anm, mme] = [insumos.anh, insumos.anm, insumos.mme].map(indexar);
  const porEntidad = new Map<string, { entidad: string; total: Dec; conceptos: Map<number, string> }>();
  for (const f of calculo.detalle) {
    const e = porEntidad.get(f.codigoEntidad) ?? { entidad: f.entidad, total: new D(0), conceptos: new Map<number, string>() };
    e.total = e.total.plus(f.valor);
    e.conceptos.set(f.idConcepto, f.valor);
    porEntidad.set(f.codigoEntidad, e);
  }

  const campos = (f: FilaDeterminacion | undefined, ...codigos: string[]): Dec =>
    sumar(codigos.map(c => new D(f?.valores[c] ?? 0)));

  return [...porEntidad].map(([codigoDane, e]) => {
    const deAnh = anh.get(codigoDane);
    const deAnm = anm.get(codigoDane);
    const concepto = (id: number): number => Number(e.conceptos.get(id) ?? 0);
    return {
      codigoDane,
      entidad: e.entidad,
      valorDistribuir: e.total.toNumber(),
      ingresosAnh: campos(deAnh, COD_CAMPO.ad20, COD_CAMPO.ad5).toNumber(),
      ingresosAnm: campos(deAnm, COD_CAMPO.ad20, COD_CAMPO.ad5).toNumber(),
      determinacionAd20: concepto(56),
      determinacionAd5: concepto(57),
      determinacionAd20NoAforados: concepto(115),
      determinacionAd5NoAforados: concepto(116),
      determinacionAd20OxrSff: campos(deAnh, COD_CAMPO.ad20OxrSff).plus(campos(deAnm, COD_CAMPO.ad20OxrSff)).toNumber(),
      determinacionAd5OxrSff: campos(deAnh, COD_CAMPO.ad5OxrSff).plus(campos(deAnm, COD_CAMPO.ad5OxrSff)).toNumber(),
      descuentos: campos(mme.get(codigoDane), COD_CAMPO.descuentos).toNumber(),
    };
  }).sort((a, b) => a.codigoDane < b.codigoDane ? -1 : 1);
}
