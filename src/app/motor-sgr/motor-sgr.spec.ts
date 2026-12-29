/**
 * Pruebas del motor de distribución del SGR (puerto TypeScript).
 *
 * Tres capas:
 *  1. Equivalencia exacta con el motor Python de referencia (`referencia-python.ts`).
 *  2. Pruebas unitarias portadas de `sgr-distribucion` (ejemplos del manual y reglas).
 *  3. Integración: una corrida decenal completa con el orquestador.
 */

import { D, Dec, sumar } from './decimal';
import * as C from './conceptos';
import { anualizar, compensarBienio, elegibles, participacionSinCompensar, separarMarcaAmbiental } from './ail';
import { aportePorDepartamentoARegion, distribuirAir, participacionDepartamentos } from './air';
import { baseDepartamental, distribuirFae } from './fae';
import { GrupoFonpet, distribuirFonpet, pesoDeGrupos } from './fonpet';
import { factor, productoFactores } from './factores';
import { Distribucion, VariablesAnio, normalizarDane, totales, variables } from './modelo';
import { agregar, montosPorAsignacion, verificarCuadratura } from './nivel-asignacion';
import { VIGENTE, conAhorro, pct, validarParametros } from './parametros';
import { Regimen, cuadra, repartir } from './redondeo';
import { DEPARTAMENTOS, LLANOS, REGIONES, validarCatalogo } from './regiones';
import { verificarAnio } from './verificacion';
import { ejecutarCorrida } from './corrida';
import { REFERENCIA_PYTHON as REF } from './referencia-python';

const SGR_2027 = new D('10494962083559');
const ANIO = 2027;
const TOTALES = totales({ anio: ANIO, nbiNacional: '14.28', desempleoNacional: '10.69', poblacionNacional: '53110609' });

function mapa(obj: Record<string, string | number>): Map<string, Dec> {
  return new Map(Object.entries(obj).map(([k, v]) => [k, new D(v)]));
}

/** Exige igualdad exacta, entrada por entrada, contra la referencia Python. */
function igualQueReferencia(calculado: ReadonlyMap<string, Dec>, referencia: Record<string, string>, etiqueta: string): void {
  const claves = Object.keys(referencia);
  expect([...calculado.keys()].sort()).withContext(`${etiqueta}: claves`).toEqual(claves.sort());
  const distintos = claves.filter(k => !calculado.get(k)!.eq(new D(referencia[k])));
  expect(distintos).withContext(`${etiqueta}: valores distintos de la referencia Python`).toEqual([]);
}

function escenarioDepartamentos(anio = ANIO): VariablesAnio[] {
  return DEPARTAMENTOS.map((cod, i) => variables({
    codigo: cod, anio,
    poblacion: 400_000 + i * 120_000,
    nbi: new D(11).plus(new D(i).div(8)),
    desempleo: new D(9).plus(new D(i).div(25)),
    ppnc: 50_000_000 + i * 3_000_000,
  }));
}

function escenarioMunicipios(anio = ANIO): VariablesAnio[] {
  const salida: VariablesAnio[] = [];
  for (let i = 0; i < 120; i++) {
    const dpto = DEPARTAMENTOS[i % 10];
    salida.push(variables({
      codigo: `${dpto.slice(0, 2)}${String(i + 1).padStart(3, '0')}`, anio,
      poblacion: 8_000 + i * 900,
      nbi: new D(13).plus(new D(i % 25).div(2)),
      ppnc: 1_000_000 + i * 40_000,
    }));
  }
  return salida;
}

describe('Motor SGR · equivalencia con el motor Python de referencia', () => {
  const departamentos = escenarioDepartamentos();
  const municipios = escenarioMunicipios();
  const montos = montosPorAsignacion(SGR_2027);
  const air100 = montos.get('AIRD')!.plus(montos.get('AIRR')!);

  it('tabla 2 y agregados', () => {
    igualQueReferencia(montos, REF.montos, 'tabla 2');
    igualQueReferencia(agregar(montos), REF.agregados, 'agregados');
  });

  it('producto de factores del Meta (Gráfica 9 del manual)', () => {
    const producto = productoFactores(
      mapa({ pobreza: '13.45', poblacion: '1160351', desempleo: '10.86' }),
      mapa({ pobreza: '14.28', poblacion: '53110609', desempleo: '10.69' }),
      VIGENTE.pondAir,
    );
    expect(producto.eq(new D(REF.productoMeta))).toBeTrue();
  });

  it('AIR: participaciones y distribución 60/40', () => {
    igualQueReferencia(participacionDepartamentos(departamentos, TOTALES), REF.airParticipacion, 'participación AIR');
    const [d, r] = distribuirAir(air100, departamentos, TOTALES);
    igualQueReferencia(d.montos, REF.airD, 'AIRD');
    igualQueReferencia(r.montos, REF.airR, 'AIRR');
  });

  it('AIL: participación, compensación, anualización y marca ambiental', () => {
    const part = participacionSinCompensar(municipios, TOTALES);
    igualQueReferencia(part, REF.ailParticipacion, 'participación AIL');

    const ailBienioTotal = montos.get('AILN')!.plus(montos.get('AILA')!).times(2);
    const sinCompensar = new Map([...part].map(([c, p]) => [c, p.times(ailBienioTotal)]));
    const caido = [...sinCompensar.keys()].sort()[0];
    const anterior = new Map([...sinCompensar].map(([c, v]) => [c, v.times('0.9')]));
    anterior.set(caido, sinCompensar.get(caido)!.times(5));

    const comp = compensarBienio(sinCompensar, anterior);
    expect(comp.compensados).toEqual([...REF.compensados]);
    expect(comp.iteraciones).toBe(REF.iteraciones);
    igualQueReferencia(comp.montos, REF.compensada, 'AIL compensada');

    const ailAnio = montos.get('AILN')!.plus(montos.get('AILA')!);
    const anualizada = anualizar(comp.montos, ailAnio, ailBienioTotal);
    const [n, a] = separarMarcaAmbiental(anualizada, montos.get('AILA')!, ANIO);
    igualQueReferencia(n.montos, REF.ailN, 'AILN');
    igualQueReferencia(a.montos, REF.ailA, 'AILA');
  });

  it('FAE y FONPET', () => {
    // Reconstruye las entradas del FAE como en la prueba de integración Python.
    const part = participacionSinCompensar(municipios, TOTALES);
    const ailBienioTotal = montos.get('AILN')!.plus(montos.get('AILA')!).times(2);
    const sinCompensar = new Map([...part].map(([c, p]) => [c, p.times(ailBienioTotal)]));
    const caido = [...sinCompensar.keys()].sort()[0];
    const anterior = new Map([...sinCompensar].map(([c, v]) => [c, v.times('0.9')]));
    anterior.set(caido, sinCompensar.get(caido)!.times(5));
    const comp = compensarBienio(sinCompensar, anterior);
    const ailAnio = montos.get('AILN')!.plus(montos.get('AILA')!);
    const anualizada = anualizar(comp.montos, ailAnio, ailBienioTotal);
    const [n, a] = separarMarcaAmbiental(anualizada, montos.get('AILA')!, ANIO);
    const [dAirD] = distribuirAir(air100, departamentos, TOTALES);

    const productores = municipios.slice(0, 20).map(m => m.codigo);
    const ad = new Map<string, Dec>();
    for (const cod of productores) {
      ad.set(cod, montos.get('ADIR')!.divToInt(productores.length).plus(montos.get('ADAN')!.divToInt(productores.length)));
    }
    ad.set(productores[0], ad.get(productores[0])!.plus(
      montos.get('ADIR')!.plus(montos.get('ADAN')!).minus(sumar(ad.values()))));

    const aportes = aportePorDepartamentoARegion(air100, departamentos, TOTALES);
    const base = baseDepartamental(
      new Map(DEPARTAMENTOS.map(c => [c, dAirD.de(c).plus(aportes.get(c)!)])),
      new Map([...anualizada.keys()].map(c => [c, n.de(c).plus(a.de(c))])),
      ad,
      new Map(municipios.map(m => [m.codigo, `${m.codigo.slice(0, 2)}000`])),
    );
    igualQueReferencia(base, REF.faeBase, 'base FAE');
    igualQueReferencia(distribuirFae(montos.get('AFAE')!, base, ANIO).montos, REF.fae, 'FAE');

    const grupos = new Map<string, GrupoFonpet>([
      ...departamentos.map(d => [d.codigo, GrupoFonpet.UNO] as [string, GrupoFonpet]),
      ...municipios.map(m => [m.codigo, GrupoFonpet.DOS] as [string, GrupoFonpet]),
    ]);
    const dFonpet = distribuirFonpet(montos.get('FNPT')!, [...departamentos, ...municipios], grupos, TOTALES);
    igualQueReferencia(dFonpet.montos, REF.fonpet, 'FONPET');
  });
});

describe('Motor SGR · redondeo', () => {
  it('redondear y truncar difieren; el reparto cuadra exactamente', () => {
    const r = repartir(mapa({ a: '33.4', b: '33.3', c: '33.3' }), 100);
    expect(r.get('a')!.eq(34)).toBeTrue();
    expect(sumar(r.values()).eq(100)).toBeTrue();
  });

  it('favorece la mayor parte fraccionaria', () => {
    const r = repartir(mapa({ x: '10.6', y: '10.2', z: '10.2' }), 31);
    expect([...r].map(([k, v]) => `${k}=${v}`)).toEqual(['x=11', 'y=10', 'z=10']);
  });

  it('reparte a dos decimales para el SPGR', () => {
    const r = repartir(mapa({ a: '2000.006', b: '2000.006', c: '2000.006' }), '6000.02', Regimen.SPGR);
    expect(sumar(r.values()).eq('6000.02')).toBeTrue();
    expect([...r.values()].every(v => v.eq(v.toDecimalPlaces(2)))).toBeTrue();
  });

  it('es determinístico sin importar el orden de entrada', () => {
    const uno = repartir(mapa({ a: '1.5', b: '1.5', c: '1.5', d: '1.5' }), 7);
    const dos = repartir(mapa({ d: '1.5', c: '1.5', b: '1.5', a: '1.5' }), 7);
    expect(['a', 'b', 'c', 'd'].map(k => uno.get(k)!.toString())).toEqual(['a', 'b', 'c', 'd'].map(k => dos.get(k)!.toString()));
  });

  it('rechaza negativos y controles sin beneficiarios', () => {
    expect(() => repartir(mapa({ a: '-1', b: '2' }), 1)).toThrowError(/negativos/);
    expect(() => repartir(new Map(), 5)).toThrowError(/No hay beneficiarios/);
    expect(repartir(new Map(), 0).size).toBe(0);
  });

  it('un caso realista de 1.185 beneficiarios cuadra al peso', () => {
    const montos = new Map<string, Dec>();
    for (let i = 0; i < 1185; i++) { montos.set(`M${String(i).padStart(4, '0')}`, new D(1_000_000).plus(new D(i).times('123.457'))); }
    const total = sumar(montos.values()).toDecimalPlaces(0);
    const r = repartir(montos, total);
    expect(cuadra(r, total)).toBeTrue();
  });
});

describe('Motor SGR · parámetros, conceptos y catálogos', () => {
  it('los parámetros vigentes son consistentes', () => {
    expect(() => validarParametros(VIGENTE)).not.toThrow();
    expect(pct('12,68').eq('0.1268')).toBeTrue();
  });

  it('el reparto de ahorro del MHCP se valida', () => {
    expect(() => conAhorro(VIGENTE, pct('3'), pct('1.5'))).not.toThrow();
    expect(() => conAhorro(VIGENTE, pct('1'), pct('3.5'))).toThrowError(/50% del ahorro/);
  });

  it('el catálogo tiene 33 departamentos en 6 regiones', () => {
    expect(() => validarCatalogo()).not.toThrow();
    expect(DEPARTAMENTOS.length).toBe(33);
    expect(REGIONES.length).toBe(6);
    expect(LLANOS.departamentos).toContain('50000');
  });

  it('normaliza códigos DANE', () => {
    expect(normalizarDane(5001)).toBe('05001');
    expect(normalizarDane('8000')).toBe('08000');
    expect(() => normalizarDane('123456')).toThrowError(/cinco dígitos/);
  });

  it('factor de pobreza del Meta = 0,9705', () => {
    expect(factor('13.45', '14.28', '0.5').toDecimalPlaces(4).eq('0.9705')).toBeTrue();
  });
});

describe('Motor SGR · nivel de asignación (tabla 2)', () => {
  const montos = montosPorAsignacion(SGR_2027);

  it('reproduce al peso el AIR del ejercicio 2027-2036 de la SDRT', () => {
    expect(montos.get(C.AIRD.codigo)!.eq('2140972265046')).toBeTrue();
    expect(montos.get(C.AIRR.codigo)!.eq('1427314843364')).toBeTrue();
  });

  it('el total reproduce los ingresos y todos los montos son enteros', () => {
    expect(sumar(montos.values()).eq(SGR_2027)).toBeTrue();
    expect([...montos.values()].every(v => v.isInteger())).toBeTrue();
    expect(verificarCuadratura(montos, SGR_2027)).toEqual([]);
  });

  it('detecta una manipulación', () => {
    const alterado = new Map(montos);
    alterado.set('APAZ', alterado.get('APAZ')!.plus(1));
    expect(verificarCuadratura(alterado, SGR_2027).some(h => h.includes('no reproduce los ingresos'))).toBeTrue();
  });

  it('rechaza ingresos negativos', () => {
    expect(() => montosPorAsignacion(-1)).toThrowError(/negativos/);
  });
});

describe('Motor SGR · AIL', () => {
  const tot = totales({ anio: 2027, nbiNacional: '14.28' });

  it('la elegibilidad es una disyunción NBI / categoría', () => {
    const vars = [
      variables({ codigo: '05001', anio: 2027, nbi: 20, poblacion: 1000 }),
      variables({ codigo: '05002', anio: 2027, nbi: 5, poblacion: 1000 }),
      variables({ codigo: '05003', anio: 2027, nbi: 5, poblacion: 1000 }),
    ];
    expect(elegibles(vars, tot, { '05002': 6, '05003': 1 })).toEqual(['05001', '05002']);
  });

  it('garantiza el 75% del bienio anterior sin crear ni destruir recursos', () => {
    const r = compensarBienio(mapa({ '05001': 100, '05002': 450, '05003': 450 }), mapa({ '05001': 200, '05002': 400, '05003': 400 }));
    expect(r.compensados).toContain('05001');
    expect(r.montos.get('05001')!.eq(150)).toBeTrue();
    expect(sumar(r.montos.values()).toDecimalPlaces(20).eq(1000)).toBeTrue();
  });

  it('compensa parcialmente cuando los recursos no alcanzan', () => {
    const r = compensarBienio(mapa({ '05001': 100, '05002': 100 }), mapa({ '05001': 1000, '05002': 1000 }));
    expect(r.factible.lt(1)).toBeTrue();
    expect(r.notas.length).toBeGreaterThan(0);
  });

  it('la marca ambiental se descuenta del municipio', () => {
    const compensada = mapa({ '05001': 600, '05002': 400 });
    const [resto, amb] = separarMarcaAmbiental(compensada, 100, 2027);
    expect(amb.de('05001').eq(60)).toBeTrue();
    expect(resto.de('05001').plus(amb.de('05001')).eq(600)).toBeTrue();
  });
});

describe('Motor SGR · FAE y FONPET', () => {
  it('el peso de los grupos sale del PPNC total', () => {
    const vars = [
      variables({ codigo: '05000', anio: 2027, ppnc: 300 }),
      variables({ codigo: '05001', anio: 2027, ppnc: 700 }),
    ];
    const pesos = pesoDeGrupos(vars, new Map([['05000', GrupoFonpet.UNO], ['05001', GrupoFonpet.DOS]]), 2027);
    expect(pesos.get(GrupoFonpet.UNO)!.eq('0.3')).toBeTrue();
  });

  it('el FAE se reparte en proporción simple y cuadra', () => {
    const base = new Map(DEPARTAMENTOS.map(c => [c, new D(c === '05000' ? 600 : c === '08000' ? 400 : 0)]));
    const dist = distribuirFae(1000, base, 2027);
    expect(dist.de('05000').eq(600)).toBeTrue();
    expect(dist.cuadra).toBeTrue();
  });

  it('un municipio sin departamento no entra en la base', () => {
    expect(() => baseDepartamental(new Map(), mapa({ '05001': 10 }), new Map(), new Map())).toThrowError(/departamento asignado/);
  });
});

describe('Motor SGR · verificación', () => {
  it('detecta descuadres y decimales indebidos', () => {
    const dist = new Distribucion('AIRD', 2027, mapa({ '05000': '100.5', '08000': '99.5' }), new D(200));
    const reporte = verificarAnio(2027, SGR_2027, new Map(), [dist]);
    expect(reporte.errores.some(h => h.codigo === 'REDONDEO')).toBeTrue();
    const descuadrada = new Distribucion('AIRD', 2027, mapa({ '05000': 100 }), new D(101));
    expect(verificarAnio(2027, 0, new Map(), [descuadrada]).errores.some(h => h.codigo === 'CUADRATURA')).toBeTrue();
  });
});

describe('Motor SGR · corrida decenal (orquestador)', () => {
  it('ejecuta 2027-2030 con compensación encadenada y cuadra cada año', () => {
    const anios = [2027, 2028, 2029, 2030];
    const ingresos = new Map(anios.map((a, i) => [a, SGR_2027.times(new D(1).minus(new D(i).times('0.03'))).toDecimalPlaces(0)]));
    const deps = anios.flatMap(a => escenarioDepartamentos(a));
    const muns = anios.flatMap(a => escenarioMunicipios(a));
    const tots = new Map(anios.map(a => [a, totales({ anio: a, nbiNacional: '14.28', desempleoNacional: '10.69', poblacionNacional: '53110609' })]));
    const anteriorAil = new Map(escenarioMunicipios().map(m => [m.codigo, new D(2_000_000_000)]));

    const resultado = ejecutarCorrida({
      anios, ingresosCorrientes: ingresos, variablesDepartamentos: deps, variablesMunicipios: muns,
      totales: tots, ailBienioAnterior: anteriorAil,
    });

    expect(resultado.anios.length).toBe(4);
    expect(resultado.bienios.map(b => b.bienio)).toEqual(['2027-2028', '2029-2030']);
    for (const r of resultado.anios) {
      expect(r.reporte.errores).withContext(r.reporte.resumen()).toEqual([]);
      expect(r.porConcepto.get('TOTAL_SGR')!.eq(r.ingresosCorrientes)).toBeTrue();
      for (const d of r.distribuciones.values()) { expect(d.cuadra).withContext(`${r.anio} ${d.concepto}`).toBeTrue(); }
    }
    expect(resultado.estado).toBe('con_advertencias'); // sin AD ni comunicación MHCP
  });

  it('tamaño real: 33 departamentos y 1.100 municipios por 10 años', () => {
    const anios = Array.from({ length: 10 }, (_, i) => 2027 + i);
    const municipiosDe = (anio: number) => Array.from({ length: 1100 }, (_, i) => variables({
      codigo: `${DEPARTAMENTOS[i % 33].slice(0, 2)}${String(Math.floor(i / 33) + 1).padStart(3, '0')}`, anio,
      poblacion: 3_000 + (i * 7919) % 400_000, nbi: new D(5).plus(new D((i * 37) % 600).div(10)),
      ppnc: 500_000 + (i * 104729) % 90_000_000,
    }));
    const resultado = ejecutarCorrida({
      anios,
      ingresosCorrientes: new Map(anios.map(a => [a, new D('10494962083561')])),
      variablesDepartamentos: anios.flatMap(a => escenarioDepartamentos(a)),
      variablesMunicipios: anios.flatMap(a => municipiosDe(a)),
      totales: new Map(anios.map(a => [a, totales({ anio: a, nbiNacional: '14.28', desempleoNacional: '10.69', poblacionNacional: '53110609' })])),
    });
    console.log(`[motor-sgr] corrida decenal 1.100 municipios: ${resultado.duracionMs} ms`);
    expect(resultado.anios.every(r => r.reporte.conforme)).toBeTrue();
  });
});
