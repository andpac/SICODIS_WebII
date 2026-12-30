import { FONDO_MHCP } from '../data/sgr-iac-homologacion-mhcp';
import { IacResumen, ResultadoCalculoIac } from '../models/sgr-iac.models';
import { CONCEPTOS_IAC } from '../motor-sgr/iac';
import { construirXmlIac } from './iac-xml';

const iac = (periodo = '2026-08'): IacResumen => ({ id: 1, periodo } as IacResumen);
const resultado = (filas: [string, number, string][], extra: { conforme?: boolean; descuentos?: number; tope?: unknown; hallazgos?: unknown[] } = {}): ResultadoCalculoIac => ({
  resumenPorEntidad: [{ codigoDane: '05001', descuentos: extra.descuentos ?? 0 }],
  calculo: {
    conforme: extra.conforme ?? true,
    hallazgos: extra.hallazgos ?? [],
    topeFuncionamiento: 'tope' in extra ? extra.tope : { excedente: '0.00', entidades: [], sinAcumulado: [] },
    detalle: filas.map(([codigoEntidad, idConcepto, valor]) => ({ codigoEntidad, entidad: '', idConcepto, concepto: '', valor })),
  },
} as unknown as ResultadoCalculoIac);

const leer = (contenido: string): string[] => {
  const doc = new DOMParser().parseFromString(contenido, 'application/xml');
  expect(doc.querySelector('parsererror')).toBeNull();
  return Array.from(doc.getElementsByTagName('itemDistribucion')).map(i => Array.from(i.children).map(c => c.textContent).join('|'));
};
const fecha = new Date(2026, 8, 10);

describe('construirXmlIac', () => {
  it('todos los conceptos de la IAC tienen fondo del MHCP', () => {
    expect(CONCEPTOS_IAC.filter(c => !FONDO_MHCP[c.id])).toEqual([]);
  });

  it('une lo aforado y lo no aforado en un solo registro, ordenado por entidad y fondo', () => {
    const xml = construirXmlIac(iac(), resultado([
      ['05002', 69, '7.10'], ['05001', 115, '2.50'], ['05001', 56, '10.00'], ['05001', 57, '1.01'], ['05001', 69, '0.00'],
    ]), fecha);
    expect(leer(xml.contenido)).toEqual([
      '05001|ADAN|2026|08|1.01|DIST|0',
      '05001|ADIR|2026|08|10|DIST|2.5',
      '05002|AIL|2026|08|7.1|DIST|0',
    ]);
    expect(xml.items).toBe(3);
    expect(xml.nombre).toBe('DNPIAC20269.xml');
    expect(xml.pendientes).toEqual([]);
  });

  it('declara el espacio de nombres del SPGR solo en la raíz', () => {
    const { contenido } = construirXmlIac(iac(), resultado([['05001', 69, '1.00']]));
    const doc = new DOMParser().parseFromString(contenido, 'application/xml');
    expect(doc.documentElement.namespaceURI).toBe('http://www.minhacienda.gov.co/mhcp/cargaxml/spgr/rec');
    expect(doc.documentElement.children[0].namespaceURI).toBeNull();
  });

  it('convierte los códigos internos y separa los fondos propios de funcionamiento', () => {
    const xml = construirXmlIac(iac(), resultado([
      ['SE003', 73, '1.00'], ['RE001', 61, '2.00'], ['05001', 77, '4.00'],
      ['FU055', 77, '3.00'], ['FU054', 77, '5.00'], ['FU060', 77, '6.00'],
    ]));
    expect(leer(xml.contenido).map(x => x.split('|').slice(0, 2).join('|')))
      .toEqual(['02000|ACTC', '05001|FUNC', '12773|FUNN', '37010|FUNR', '60001|FUNI', 'RE001|AIRR']);
    expect(xml.pendientes).toEqual([]);
  });

  it('suma en un registro las entidades que comparten código de Hacienda', () => {
    const xml = construirXmlIac(iac(), resultado([['88000', 56, '1.10'], ['88001', 56, '2.20'], ['88001', 115, '0.30']]));
    expect(leer(xml.contenido)).toEqual(['88000|ADIR|2026|08|3.3|DIST|0.3']);
  });

  it('marca como borrador si falta un código de Hacienda', () => {
    const sinCodigo = construirXmlIac(iac(), resultado([['BO001', 77, '1.00']]), fecha);
    expect(sinCodigo.nombre).toBe('DNPIAC20269_BORRADOR.xml');
    expect(sinCodigo.pendientes[0]).toContain('BO001');
  });

  it('incluye el descuento con tipo 6, una sola vez y sin reducir el valor', () => {
    const xml = construirXmlIac(iac(), resultado([['05001', 56, '10.00'], ['05001', 57, '4.00']], { descuentos: 5.5 }));
    const items = Array.from(new DOMParser().parseFromString(xml.contenido, 'application/xml').getElementsByTagName('itemDistribucion'));
    const descuentos = items.map(i => Array.from(i.getElementsByTagName('itemDescuento')).map(d => Array.from(d.children).map(c => c.textContent).join('|')));
    expect(descuentos).toEqual([[], ['6|5.5']]);   // ADAN, ADIR
    expect(items[1].querySelector('valor')!.textContent).toBe('10');
    expect(xml.pendientes).toEqual([]);
  });

  it('lleva el descuento al 5% si la entidad no tiene el 20%, y avisa si supera la asignación', () => {
    const xml = construirXmlIac(iac(), resultado([['05001', 57, '4.00']], { descuentos: 5 }));
    expect(xml.contenido).toContain('<codConceptoDescuento>6</codConceptoDescuento>');
    expect(xml.pendientes[0]).toContain('supera');
    expect(() => construirXmlIac(iac(), resultado([['05001', 69, '4.00']], { descuentos: 5 }))).toThrowError(/descuento/);
  });

  it('marca como borrador si no se verificó el tope de Funcionamiento o hay descuentos sin asignación', () => {
    const filas: [string, number, string][] = [['05001', 69, '1.00']];
    const pendientes = (extra: Parameters<typeof resultado>[1]) => construirXmlIac(iac(), resultado(filas, extra)).pendientes.join();
    expect(pendientes({ tope: undefined })).toContain('tope de Funcionamiento');
    expect(pendientes({ tope: { excedente: '0', entidades: [], sinAcumulado: ['05002'] } })).toContain('05002');
    expect(pendientes({ hallazgos: [{ codigo: 'DESCUENTO_SIN_DIRECTAS', mensaje: 'sin directas' }] })).toContain('sin directas');
  });

  it('rechaza un cálculo con errores, un periodo inválido o una IAC sin valores', () => {
    const filas: [string, number, string][] = [['05001', 69, '1.00']];
    expect(() => construirXmlIac(iac(), resultado(filas, { conforme: false }))).toThrowError(/conforme/);
    expect(() => construirXmlIac(iac('agosto'), resultado(filas))).toThrowError(/periodo/);
    expect(() => construirXmlIac(iac(), resultado([['05001', 69, '0.00']]))).toThrowError(/valores/);
  });
});
