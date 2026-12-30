// Contrasta calcularIac con una IAC completa exportada de SICODIS, fila por fila.
// Uso: ver scripts/motor-sgr/README.md
import { readFileSync } from 'fs';
import { D } from '../../src/app/motor-sgr/decimal';
import { CONCEPTOS_IAC, calcularIac } from '../../src/app/motor-sgr/iac';

interface FilaBase {
  IdConcepto: number;
  CodigoDaneEntidad: string;
  ValorPtoConceptoEntidadAsignado: number;
  ValorIACConceptoEntidadCalculadoRedondeado: number;
}
const [dir, id] = process.argv.slice(2);
const leer = <T>(nombre: string): T => JSON.parse(readFileSync(`${dir}/${nombre}.json`, 'utf-8'));
const insumos = leer<{ IdParticipanteProceso: number; ValorDistribuirTotalIngresosANMmasANH: number }[]>(`iac_${id}_insumos`);
const recaudo = insumos.find(x => x.IdParticipanteProceso === 2)!.ValorDistribuirTotalIngresosANMmasANH;
const origen = new Map(CONCEPTOS_IAC.map(c => [c.id, c.origen]));
const base = leer<FilaBase[]>(`iac_${id}_calculo`).filter(r => origen.has(r.IdConcepto));
// La base guarda FLOAT: toFixed(2) recupera los centavos.
const centavos = (r: FilaBase): string => r.ValorIACConceptoEntidadCalculadoRedondeado.toFixed(2);

const resultado = calcularIac({
  recaudo: recaudo.toFixed(2),
  presupuesto: base.filter(r => r.IdConcepto < 115).map(r => ({
    codigoEntidad: r.CodigoDaneEntidad, idConcepto: r.IdConcepto, valor: r.ValorPtoConceptoEntidadAsignado,
  })),
  determinacionesMme: base.filter(r => origen.get(r.IdConcepto) === 'mme').map(r => ({
    codigoEntidad: r.CodigoDaneEntidad, idConcepto: r.IdConcepto, valor: centavos(r),
  })),
  ordenEntidades: leer<{ CodigoDANE: string }[]>('entidades_orden').map(o => o.CodigoDANE),
});

const clave = (concepto: number, entidad: string): string => `${concepto}|${entidad.trim()}`;
const calculadas = new Map(resultado.filas.map(f => [clave(f.idConcepto, f.codigoEntidad), f.valor]));
const distintas = base.filter(r => !calculadas.get(clave(r.IdConcepto, r.CodigoDaneEntidad))?.eq(new D(centavos(r))));
console.log(`Filas: ${base.length} en la base, ${resultado.filas.length} calculadas, ${distintas.length} distintas`);
distintas.slice(0, 20).forEach(r => console.log(' ', r.IdConcepto, r.CodigoDaneEntidad, centavos(r)));
console.log(`Total ${resultado.total.toFixed(2)} · recaudo ${resultado.recaudo.toFixed(2)} · conforme ${resultado.conforme}`);
resultado.ajustes.forEach(a => console.log(`  ajuste ${a.tipo} ${a.idConcepto} ${a.codigoEntidad} ${a.diferencia.toFixed(2)}`));
resultado.hallazgos.forEach(h => console.log(`  ${h.severidad} ${h.codigo}: ${h.mensaje}`));
process.exitCode = distintas.length || base.length !== resultado.filas.length || !resultado.conforme ? 1 : 0;
