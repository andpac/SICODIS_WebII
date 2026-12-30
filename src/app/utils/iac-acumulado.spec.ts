import { COLUMNAS_ACUMULADO, validarAcumulado } from './iac-acumulado';

const ENCABEZADO = [...COLUMNAS_ACUMULADO];

describe('validarAcumulado', () => {
  it('acepta ceros, códigos sin el cero inicial y filas vacías', () => {
    const r = validarAcumulado([ENCABEZADO, [5001, 'Medellín', 10.5], [], ['FU003', '', 0]]);
    expect(r.errores).toEqual([]);
    expect(r.filas).toEqual([
      { codigoEntidad: '05001', entidad: 'Medellín', valor: '10.5' }, { codigoEntidad: 'FU003', entidad: '', valor: '0' }]);
  });

  it('señala vacíos, negativos, repetidos y códigos inválidos con su línea', () => {
    const { errores } = validarAcumulado([ENCABEZADO, ['05001', '', null], ['05002', '', -1], ['05030', '', 1], ['05030', '', 1], ['X', '', 1]]);
    expect(errores.map(e => e.split(':')[0])).toEqual(['Línea 2', 'Línea 3', 'Línea 5', 'Línea 6']);
  });

  it('rechaza un archivo sin columnas o sin entidades', () => {
    expect(validarAcumulado([['codigo_entidad']]).errores.length).toBe(1);
    expect(validarAcumulado([ENCABEZADO]).errores.length).toBe(1);
  });
});
