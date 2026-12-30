import { COLUMNAS_PRESUPUESTO, CONCEPTOS_PRESUPUESTO, validarPresupuesto } from './iac-presupuesto';

const ENCABEZADO = [...COLUMNAS_PRESUPUESTO];
const completas = (): unknown[][] => CONCEPTOS_PRESUPUESTO.map(c => ['05001', 'Medellín', c.id, 100]);

describe('validarPresupuesto', () => {
  it('acepta un presupuesto completo, con códigos alfanuméricos', () => {
    const r = validarPresupuesto([ENCABEZADO, ...completas(), ['FI005', 'Ente', 69, 50.25]]);
    expect(r.errores).toEqual([]);
    expect(r.filas.length).toBe(CONCEPTOS_PRESUPUESTO.length + 1);
    expect(r.filas.at(-1)).toEqual({ codigoEntidad: 'FI005', entidad: 'Ente', idConcepto: 69, valor: '50.25' });
  });

  it('señala las columnas faltantes', () => {
    expect(validarPresupuesto([['codigo_entidad', 'entidad']]).errores[0]).toContain('id_concepto, valor');
  });

  it('señala concepto ajeno, valor inválido, repetidos y conceptos sin presupuesto con su línea', () => {
    const filas = completas().slice(1);
    const n = filas.length;
    const r = validarPresupuesto([ENCABEZADO, ...filas,
      ['05001', '', 115, 1], ['05002', '', 69, -1], ['05001', '', CONCEPTOS_PRESUPUESTO[1].id, 5]]);
    expect(r.errores.length).toBe(4);
    expect(r.errores[0]).toContain(`Línea ${n + 2}`);
    expect(r.errores[1]).toContain(`Línea ${n + 3}`);
    expect(r.errores[2]).toContain('repetida');
    expect(r.errores[3]).toContain(CONCEPTOS_PRESUPUESTO[0].nombre);
  });

  it('un archivo vacío no es válido', () => {
    expect(validarPresupuesto([]).errores.length).toBe(1);
    expect(validarPresupuesto([ENCABEZADO]).errores.length).toBe(1);
  });
});
