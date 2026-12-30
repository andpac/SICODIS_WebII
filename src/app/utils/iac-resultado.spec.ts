import { FilaDeterminacion, PresupuestoIac } from '../models/sgr-iac.models';
import { CONCEPTOS_PRESUPUESTO } from './iac-presupuesto';
import { InsumosCalculoIac, construirResultadoIac } from './iac-resultado';

const presupuesto: PresupuestoIac = {
  idVigencia: 3, bienio: '2025 - 2026', nombreArchivo: 'p.xlsx', fechaCargue: '', usuarioCargue: 'x',
  filas: CONCEPTOS_PRESUPUESTO.flatMap(c => [
    { codigoEntidad: '05001', entidad: 'Medellín', idConcepto: c.id, valor: '100' },
    { codigoEntidad: '05002', entidad: 'Abejorral', idConcepto: c.id, valor: '200' },
  ]),
};
const fila = (valores: Record<string, string>): FilaDeterminacion => ({ codigoDane: '05001', entidad: 'MEDELLIN', valores });

const insumos = (extra: Partial<InsumosCalculoIac> = {}): InsumosCalculoIac => ({
  mhcp: { noRadicado: '', fechaRadicado: '', ingresosAnh: 700.1, ingresosAnm: 300.2, totalIngresos: 1000.3 },
  anh: [fila({ AD20: '150.00', AD5: '40.00' })],
  anm: [fila({ AD20: '50.06', AD5: '10.02' })],
  mme: [fila({ AD20: '200.06', AD5: '50.02' })],
  presupuesto, conFunFis: false, ...extra,
});

describe('construirResultadoIac', () => {
  it('cierra con el recaudo y suma igual por concepto, detalle y entidad', () => {
    const r = construirResultadoIac(9, insumos());
    const c = r.calculo!;
    expect(c.recaudo).toBe('1000.30');
    expect(c.total).toBe('1000.30');
    expect(c.conforme).toBeTrue();
    const suma = (v: number[]) => v.reduce((a, b) => a + b, 0);
    expect(suma(c.porConcepto.map(x => x.valor))).toBeCloseTo(1000.3, 6);
    expect(suma(c.detalle.map(x => Number(x.valor)))).toBeCloseTo(1000.3, 6);
    expect(suma(r.resumenPorEntidad.map(x => x.valorDistribuir))).toBeCloseTo(1000.3, 6);
  });

  it('lleva las Directas del MME y las determinaciones de cada agencia a la entidad', () => {
    const medellin = construirResultadoIac(9, insumos()).resumenPorEntidad.find(e => e.codigoDane === '05001')!;
    expect(medellin.entidad).toBe('Medellín');
    expect(medellin.determinacionAd20).toBe(200.06);
    expect(medellin.ingresosAnh).toBe(190);
    expect(medellin.ingresosAnm).toBe(60.08);
  });

  it('usa los no aforados del MME', () => {
    const r = construirResultadoIac(9, insumos({ mme: [fila({ AD20: '190.06', AD20NoAforado: '10.00', AD5: '50.02' })] }));
    expect(r.calculo!.porConcepto.find(x => x.idConcepto === 115)!.valor).toBe(10);
  });

  it('avisa si no hay acumulado de Funcionamiento y entrega el tope cuando lo hay', () => {
    const sin = construirResultadoIac(9, insumos()).calculo!;
    expect(sin.topeFuncionamiento).toBeUndefined();
    expect(sin.hallazgos.map(h => h.codigo)).toContain('FUNCIONAMIENTO_SIN_TOPE');
    const acumulado = { nombreArchivo: '', fechaCargue: '', usuarioCargue: '', filas: [
      { codigoEntidad: '05001', entidad: '', valor: '100' }, { codigoEntidad: '05002', entidad: '', valor: '0' }] };
    const con = construirResultadoIac(9, insumos({ acumulado })).calculo!;
    expect(con.hallazgos.map(h => h.codigo)).not.toContain('FUNCIONAMIENTO_SIN_TOPE');
    expect(con.topeFuncionamiento!.entidades.map(e => [e.entidad, e.saldo])).toEqual([['Medellín', '0.00']]);
    expect(con.detalle.find(d => d.codigoEntidad === 'FU043')!.entidad).toContain('por distribuir');
  });

  it('avisa si una entidad tiene descuento y no recibe Directas', () => {
    const mme = [fila({ AD20: '200.06', AD5: '50.02' }), { codigoDane: '05002', entidad: '', valores: { Descuentos: '5.00' } }];
    const h = construirResultadoIac(9, insumos({ mme })).calculo!.hallazgos.find(x => x.codigo === 'DESCUENTO_SIN_DIRECTAS');
    expect(h!.mensaje).toContain('05002');
  });

  it('advierte que Fun&Fis no interviene en el cálculo', () => {
    const codigos = (f: boolean) => construirResultadoIac(9, insumos({ conFunFis: f })).calculo!.hallazgos.map(h => h.codigo);
    expect(codigos(true)).toContain('FUNFIS_NO_APLICADO');
    expect(codigos(false)).not.toContain('FUNFIS_NO_APLICADO');
  });
});
