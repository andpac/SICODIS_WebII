/**
 * Pruebas de las plantillas de insumos y de la preparación de la corrida.
 */

import { D } from './decimal';
import { compensarBienio } from './ail';
import {
  InsumoNormalizado, PLANTILLA_POR_INSUMO, aDecimal, insumosFaltantes, prepararCorrida, validarInsumo,
} from './insumos';
import { DEPARTAMENTOS } from './regiones';

const plantilla = (id: string) => PLANTILLA_POR_INSUMO.get(id)!;

function insumo(id: string, matriz: unknown[][]): InsumoNormalizado {
  const r = validarInsumo(plantilla(id), matriz);
  expect(r.errores).withContext(`${id}: ${JSON.stringify(r.hallazgos.slice(0, 3))}`).toBe(0);
  return { insumoId: id, idBienio: 1, version: 1, nombreArchivo: `${id}.xlsx`, fechaCarga: '', filas: r.filas, hallazgos: r.hallazgos };
}

describe('Insumos · conversión de valores', () => {
  it('acepta números de Excel y texto con formato colombiano o internacional', () => {
    expect(aDecimal(1234.5)).toBe('1234.5');
    expect(aDecimal('1.234.567,89')).toBe('1234567.89');
    expect(aDecimal('1,234,567.89')).toBe('1234567.89');
    expect(aDecimal('14,28')).toBe('14.28');
    expect(aDecimal('$ 2.000.000')).toBe('2000000');
    expect(aDecimal('abc')).toBeNull();
  });
});

describe('Insumos · validación de plantillas', () => {
  it('exige las columnas obligatorias', () => {
    const r = validarInsumo(plantilla('poblacion'), [['codigo_dane', 'anio'], ['05001', 2027]]);
    expect(r.errores).toBe(1);
    expect(r.hallazgos[0].mensaje).toContain('poblacion');
  });

  it('encuentra encabezados sin importar tildes, mayúsculas ni orden', () => {
    const r = validarInsumo(plantilla('proyecciones'), [['Ingresos Corrientes', 'Año'], [1000, 2027]]);
    expect(r.errores).toBe(0);
    expect(r.filas[0]['ingresos_corrientes']).toBe('1000');
  });

  it('normaliza códigos DANE y rechaza códigos inválidos, negativos y duplicados', () => {
    const r = validarInsumo(plantilla('ppnc'), [
      ['codigo_dane', 'nombre', 'ppnc'],
      [5001, 'Medellín', 100],          // número sin cero inicial → 05001
      ['ABC', 'Mal', 10],                // código no numérico
      ['05002', 'Abejorral', -5],        // negativo
      ['05001', 'Repetido', 7],          // duplicado
    ]);
    expect(r.filas.map(f => f['codigo_dane'])).toEqual(['05001']);
    expect(r.errores).toBe(3);
    expect(r.hallazgos.map(h => h.linea)).toEqual([3, 4, 5]);
  });

  it('ignora filas vacías y avisa si no hay registros', () => {
    const r = validarInsumo(plantilla('ppnc'), [['codigo_dane', 'nombre', 'ppnc'], [null, null, null]]);
    expect(r.errores).toBe(1);
    expect(r.hallazgos[0].mensaje).toContain('no tiene registros');
  });

  it('exige la fila nacional de población por año', () => {
    const r = validarInsumo(plantilla('poblacion'), [
      ['codigo_dane', 'nombre', 'anio', 'poblacion'],
      ['00000', 'Nación', 2027, 1000], ['05001', 'Medellín', 2027, 10], ['05001', 'Medellín', 2028, 11],
    ]);
    expect(r.hallazgos.some(h => h.mensaje.includes('2028'))).toBeTrue();
  });

  it('valida el reparto FAE / FONPET y la fila opcional del Grupo 1', () => {
    const ok = validarInsumo(plantilla('porcentaje-fae-fonpet'), [['concepto', 'porcentaje'], ['FAE', 3], ['FONPET', 1.5], ['FONPET_GRUPO1', 42.7]]);
    expect(ok.errores).toBe(0);
    const mal = validarInsumo(plantilla('porcentaje-fae-fonpet'), [['concepto', 'porcentaje'], ['FAE', 1], ['FONPET', 1]]);
    expect(mal.hallazgos.map(h => h.mensaje).join(' ')).toContain('4,5');
  });

  it('acepta la categoría especial como E', () => {
    const r = validarInsumo(plantilla('categorias-municipales'), [['codigo_dane', 'nombre', 'categoria'], ['05001', 'Medellín', 'E'], ['05002', 'Abejorral', 6]]);
    expect(r.filas.map(f => f['categoria'])).toEqual([0, 6]);
  });
});

describe('Insumos · preparación de la corrida', () => {
  const anios = [2027, 2028];
  const deps = DEPARTAMENTOS.map((c, i) => [c, 'Depto', 100_000 + i * 1000, 10 + i / 10]);
  const muns = [['05001', 'A', 50_000, 20], ['05002', 'B', 9_000, 30], ['88001', 'San Andrés', 60_000, 25], ['94663', 'ANM', 5_000, null]];

  function base(): InsumoNormalizado[] {
    return [
      insumo('proyecciones', [['anio', 'ingresos_corrientes'], [2026, 1], [2027, '10000000000000'], [2028, '10200000000000']]),
      insumo('poblacion', [['codigo_dane', 'nombre', 'anio', 'poblacion'],
        ...anios.flatMap(a => [['00000', 'Nación', a, 50_000_000], ...deps.map(d => [d[0], d[1], a, d[2]]), ...muns.map(m => [m[0], m[1], a, m[2]])])]),
      insumo('nbi', [['codigo_dane', 'nombre', 'anio', 'nbi'], ['00000', 'Nación', null, 14.28],
        ...deps.map(d => [d[0], d[1], null, d[3]]), ...muns.filter(m => m[3] !== null).map(m => [m[0], m[1], null, m[3]])]),
      insumo('desempleo', [['codigo_dane', 'nombre', 'anio', 'tasa_desempleo'], ['00000', 'Nación', 2027, 10.7],
        ...deps.map(d => [d[0], d[1], 2027, 9 + Number(d[3]) / 10])]),
      insumo('ppnc', [['codigo_dane', 'nombre', 'ppnc'], ['05000', 'Antioquia', 1000], ['05001', 'A', 300], ['88000', 'San Andrés', 50]]),
    ];
  }

  it('detecta los insumos obligatorios que faltan', () => {
    expect(insumosFaltantes(['proyecciones']).map(p => p.insumoId)).toEqual(['poblacion', 'nbi', 'desempleo', 'ppnc']);
    expect(() => prepararCorrida(base().slice(0, 2), 2027)).toThrowError(/Faltan insumos obligatorios/);
  });

  it('toma los años del bienio en adelante y completa series con el último año disponible', () => {
    const { insumos, avisos } = prepararCorrida(base(), 2027);
    expect(insumos.anios).toEqual([2027, 2028]);
    expect(insumos.totales.get(2028)!.desempleoNacional!.eq('10.7')).toBeTrue();
    expect(avisos.some(a => a.includes('último año disponible'))).toBeTrue();
  });

  it('excluye entidades sin NBI y asigna la AIL de San Andrés isla a la gobernación', () => {
    const { insumos, avisos } = prepararCorrida(base(), 2027);
    const codigos = new Set(insumos.variablesMunicipios.map(v => v.codigo));
    expect(codigos.has('94663')).toBeFalse();
    expect(codigos.has('88001')).toBeFalse();
    expect(codigos.has('88000')).toBeTrue();
    // El registro municipal sustituto no duplica el PPNC departamental.
    expect(insumos.variablesMunicipios.find(v => v.codigo === '88000')!.ppnc).toBeNull();
    expect(avisos.some(a => a.includes('94663'))).toBeTrue();
  });
});

describe('AIL · compensación con recursos insuficientes (paso 8)', () => {
  it('asigna a cada municipio su piso proporcional y conserva el total', () => {
    const montos = new Map([['05001', new D(100)], ['05002', new D(100)], ['05003', new D(800)]]);
    const anterior = new Map([['05001', new D(800)], ['05002', new D(400)], ['05003', new D(800)]]);
    const r = compensarBienio(montos, anterior);
    expect(r.factible.lt(1)).toBeTrue();
    expect(r.montos.get('05001')!.div(r.montos.get('05002')!).toDecimalPlaces(10).eq(2)).toBeTrue();
    const total = [...r.montos.values()].reduce((a, b) => a.plus(b), new D(0));
    expect(total.toDecimalPlaces(20).eq(1000)).toBeTrue();
  });
});
