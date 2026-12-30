/** Pruebas de la IAC mensual: equivalencia con SICODIS y reglas de cierre. */

import { D } from './decimal';
import { CONCEPTOS_IAC, InsumosIac, ResultadoIac, ValorEntidadIac, calcularIac, normalizarEntidad } from './iac';
import { REFERENCIA_IAC as REF } from './referencia-iac';

const valorDe = (r: ResultadoIac, idConcepto: number, codigo: string): string | undefined =>
  r.filas.find(f => f.idConcepto === idConcepto && f.codigoEntidad === codigo)?.valor.toFixed(2);

const codigosHallazgos = (r: ResultadoIac): string[] => r.hallazgos.map(h => h.codigo);

/** Un beneficiario por concepto; las Directas del MME cuadran con el recaudo. */
function insumosBase(recaudo: string, cambios: Partial<InsumosIac> = {}): InsumosIac {
  return {
    recaudo,
    presupuesto: CONCEPTOS_IAC.filter(c => c.porcentaje !== null)
      .map(c => ({ codigoEntidad: '05001', idConcepto: c.id, valor: 1000 })),
    determinacionesMme: [
      { codigoEntidad: '05001', idConcepto: 56, valor: new D(recaudo).times('0.2').toDecimalPlaces(2) },
      { codigoEntidad: '05001', idConcepto: 57, valor: new D(recaudo).times('0.05').toDecimalPlaces(2) },
    ],
    ordenEntidades: ['05001', '08001', '11001'],
    ...cambios,
  };
}

/** Reemplaza el presupuesto de un concepto. */
function conPresupuesto(base: InsumosIac, idConcepto: number, valores: Record<string, number>): InsumosIac {
  const nuevos: ValorEntidadIac[] = Object.entries(valores).map(([codigoEntidad, valor]) => ({ codigoEntidad, idConcepto, valor }));
  return { ...base, presupuesto: [...base.presupuesto.filter(p => p.idConcepto !== idConcepto), ...nuevos] };
}

describe('IAC mensual', () => {
  describe('equivalencia con sp_SGR_IAC_CA_CalcularIAC', () => {
    const incluidos = new Set(REF.filas.map(f => f[0]));
    // Los conceptos que el extracto omite se completan con una entidad ficticia.
    const resultado = calcularIac({
      recaudo: REF.recaudo,
      presupuesto: [
        ...REF.filas.map(([idConcepto, codigoEntidad, valor]) => ({ idConcepto, codigoEntidad, valor })),
        ...CONCEPTOS_IAC.filter(c => c.porcentaje !== null && !incluidos.has(c.id))
          .map(c => ({ idConcepto: c.id, codigoEntidad: '99773', valor: 1 })),
      ],
      determinacionesMme: [
        { idConcepto: 56, codigoEntidad: '99773', valor: new D(REF.recaudo).times('0.2').toDecimalPlaces(2) },
        { idConcepto: 57, codigoEntidad: '99773', valor: new D(REF.recaudo).times('0.05').toDecimalPlaces(2) },
      ],
      ordenEntidades: [...REF.orden, '99773'],
    });

    it('reproduce al centavo cada fila del extracto', () => {
      const distintas = REF.filas.filter(([concepto, entidad, , valor]) => valorDe(resultado, concepto, entidad) !== valor);
      expect(distintas).toEqual([]);
    });

    it('ajusta las mismas entidades y por los mismos valores', () => {
      const propios = resultado.ajustes.filter(a => incluidos.has(a.idConcepto))
        .map(a => [a.idConcepto, a.codigoEntidad, a.diferencia.toFixed(2)]);
      expect(propios).toEqual([[75, '99000', '-0.04'], [78, 'MO003', '-0.01'], [84, 'FI005', '-0.01']]);
    });

    it('cierra contra el recaudo del MHCP', () => {
      expect(resultado.total.toFixed(2)).toBe(REF.recaudo);
      expect(resultado.conforme).toBeTrue();
    });
  });

  describe('distribución y cierre', () => {
    it('reparte cada concepto según el presupuesto', () => {
      const r = calcularIac(conPresupuesto(insumosBase('100000.00'), 60, { '05001': 300, '08001': 100 }));
      expect(valorDe(r, 60, '05001')).toBe('15300.00');
      expect(valorDe(r, 60, '08001')).toBe('5100.00');
      expect(r.total.toFixed(2)).toBe('100000.00');
    });

    it('cierra el residuo de un concepto en su última entidad por orden, no por código', () => {
      const base = insumosBase('100.00', { ordenEntidades: ['11001', '08001', '05001'] });
      const r = calcularIac(conPresupuesto(base, 77, { '05001': 1, '08001': 1, '11001': 1 }));
      expect(valorDe(r, 77, '05001')).toBe('0.34');
      expect(valorDe(r, 77, '11001')).toBe('0.33');
    });

    describe('tope de Funcionamiento', () => {
      // 1% de 100.000 = 1.000, repartido 500 / 300 / 200 en presupuestos de 5.000 / 3.000 / 2.000.
      const base = (): InsumosIac => conPresupuesto(insumosBase('100000.00'), 77, { '05001': 5000, '08001': 3000, '11001': 2000 });
      const acumular = (valores: Record<string, string>): InsumosIac => ({
        ...base(), acumuladoFuncionamiento: Object.entries(valores).map(([codigoEntidad, valor]) => ({ codigoEntidad, valor })),
      });

      it('sin acumulado no lo aplica', () => {
        const r = calcularIac(base());
        expect(r.topeFuncionamiento).toBeNull();
        expect(valorDe(r, 77, '05001')).toBe('500.00');
      });

      it('limita al saldo y pasa el excedente a FU043 sin cambiar los totales', () => {
        const r = calcularIac(acumular({ '05001': '4899.50', '08001': '3000', '11001': '1800' }));
        expect(valorDe(r, 77, '05001')).toBe('100.50');
        expect(valorDe(r, 77, '08001')).toBeUndefined();   // sin saldo: no aparece en la IAC
        expect(valorDe(r, 77, '11001')).toBe('200.00');    // justo en el tope: no cambia
        expect(valorDe(r, 77, 'FU043')).toBe('699.50');
        expect(r.topeFuncionamiento!.excedente.toFixed(2)).toBe('699.50');
        expect(r.topeFuncionamiento!.topes.map(t => t.codigoEntidad)).toEqual(['05001', '08001']);
        expect(r.totalPorConcepto.get(77)!.toFixed(2)).toBe('1000.00');
        expect(r.total.toFixed(2)).toBe('100000.00');
        expect(r.conforme).toBeTrue();
      });

      it('un acumulado mayor que el presupuesto deja el saldo en cero, no negativo', () => {
        const r = calcularIac(acumular({ '05001': '9999', '08001': '0', '11001': '0' }));
        expect(valorDe(r, 77, 'FU043')).toBe('500.00');
      });

      it('suma el excedente a lo que ya recibe FU043, que no tiene tope', () => {
        const r = calcularIac({
          ...conPresupuesto(insumosBase('100000.00'), 77, { '05001': 5000, FU043: 5000 }),
          acumuladoFuncionamiento: [{ codigoEntidad: '05001', valor: 4900 }],
        });
        expect(valorDe(r, 77, 'FU043')).toBe('900.00');
        expect(r.topeFuncionamiento!.sinAcumulado).toEqual([]);
      });

      it('señala las entidades que faltan en el acumulado', () => {
        const r = calcularIac(acumular({ '05001': '0' }));
        expect(r.topeFuncionamiento!.sinAcumulado).toEqual(['08001', '11001']);
        expect(codigosHallazgos(r)).toContain('FUNCIONAMIENTO_INCOMPLETO');
      });
    });

    it('lleva a la AIL el residuo de los conceptos sin cierre propio', () => {
      const r = calcularIac(conPresupuesto(insumosBase('100.00'), 74, { '05001': 1, '08001': 1, '11001': 1 }));
      expect(r.ajustes.map(a => [a.idConcepto, a.tipo])).toEqual([[69, 'cierre-general']]);
      expect(r.totalPorConcepto.get(74)!.toFixed(2)).toBe('0.99');
      expect(r.conforme).toBeTrue();
    });

    it('omite las filas en cero', () => {
      const r = calcularIac(conPresupuesto(insumosBase('100.00'), 60, { '05001': 1, '08001': 0 }));
      expect(valorDe(r, 60, '08001')).toBeUndefined();
    });

    it('informa un error si ninguna entidad tiene orden para recibir el ajuste', () => {
      const base = insumosBase('100.00', { ordenEntidades: ['05001'] });
      const r = calcularIac(conPresupuesto(base, 77, { '08001': 1, '11001': 1, '13001': 1 }));
      expect(codigosHallazgos(r)).toContain('SIN_ENTIDAD_AJUSTE');
      expect(r.conforme).toBeFalse();
    });
  });

  describe('cruces y controles', () => {
    it('no advierte por fracciones de centavo entre MHCP y MME', () => {
      const r = calcularIac(insumosBase('736028158896.26'));
      expect(r.hallazgos).toEqual([]);
    });

    it('suma las no aforadas al cruce del MME', () => {
      const r = calcularIac(insumosBase('100000.00', {
        determinacionesMme: [
          { codigoEntidad: '05001', idConcepto: 56, valor: 19000 },
          { codigoEntidad: '08001', idConcepto: 115, valor: 1000 },
          { codigoEntidad: '05001', idConcepto: 57, valor: 4000 },
          { codigoEntidad: '08001', idConcepto: 116, valor: 1000 },
        ],
      }));
      expect(r.hallazgos).toEqual([]);
      expect(r.conforme).toBeTrue();
    });

    it('marca como error un faltante del MME en lugar de esconderlo en la AIL', () => {
      const r = calcularIac(insumosBase('100000.00', {
        determinacionesMme: [
          { codigoEntidad: '05001', idConcepto: 56, valor: 15000 },
          { codigoEntidad: '05001', idConcepto: 57, valor: 5000 },
        ],
      }));
      expect(codigosHallazgos(r)).toEqual(['MHCP_MME_AD20', 'CIERRE_EXCESIVO']);
      expect(r.conforme).toBeFalse();
    });

    it('informa la diferencia del 5% de las agencias con su propio valor', () => {
      const r = calcularIac(insumosBase('100000.00', { totalesAgencias: { ad20: 20000, ad5: 5001 } }));
      expect(codigosHallazgos(r)).toEqual(['AGENCIAS_MME_AD5']);
      expect(r.hallazgos[0].mensaje).toContain('$1');
    });

    it('incluye y advierte una determinación del MME sin presupuesto', () => {
      const r = calcularIac(insumosBase('100000.00', {
        determinacionesMme: [
          { codigoEntidad: '08001', idConcepto: 56, valor: 20000 },
          { codigoEntidad: '05001', idConcepto: 57, valor: 5000 },
        ],
      }));
      expect(valorDe(r, 56, '08001')).toBe('20000.00');
      expect(codigosHallazgos(r)).toEqual(['MME_SIN_PRESUPUESTO']);
    });
  });

  describe('insumos inválidos', () => {
    it('rechaza porcentajes de dos vigencias mezclados', () => {
      const conceptos = [...CONCEPTOS_IAC, CONCEPTOS_IAC[2]];
      expect(() => calcularIac(insumosBase('100.00', { conceptos }))).toThrowError(/una sola vigencia/);
    });

    it('rechaza porcentajes que no suman 100', () => {
      const conceptos = CONCEPTOS_IAC.map(c => c.id === 80 ? { ...c, porcentaje: '6' } : c);
      expect(() => calcularIac(insumosBase('100.00', { conceptos }))).toThrowError(/deben sumar 100/);
    });

    it('rechaza entidades repetidas, aunque una haya perdido el cero inicial', () => {
      const base = insumosBase('100.00');
      const presupuesto = [...base.presupuesto, { codigoEntidad: '5001', idConcepto: 60, valor: 1 }];
      expect(() => calcularIac({ ...base, presupuesto })).toThrowError(/05001 está repetida/);
    });

    it('rechaza un concepto sin presupuesto y un recaudo no positivo', () => {
      expect(() => calcularIac(conPresupuesto(insumosBase('100.00'), 60, {}))).toThrowError(/no tiene presupuesto/);
      expect(() => calcularIac({ ...insumosBase('100.00'), recaudo: 0 })).toThrowError(/mayor que cero/);
    });

    it('acepta códigos de fondo y rechaza los mal formados', () => {
      expect(normalizarEntidad(' fi005 ')).toBe('FI005');
      expect(() => normalizarEntidad('123')).toThrowError(/inválido/);
    });
  });
});
