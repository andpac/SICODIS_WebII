// Genera src/app/motor-sgr/referencia-iac.ts: extracto de una IAC real para iac.spec.ts.
// Conserva completos los conceptos de pocas entidades; omite los de ~1.000 filas
// (68, 69, 76 y 77), que se comprueban con contraste-iac.ts.
// Uso: node scripts/motor-sgr/generar-referencia-iac.js <carpeta-datos-iac> <id-iac>
const fs = require('fs');
const path = require('path');
const [dir, id] = process.argv.slice(2);
const leer = n => JSON.parse(fs.readFileSync(path.join(dir, `${n}.json`), 'utf8'));
const calculo = leer(`iac_${id}_calculo`);
const recaudo = leer(`iac_${id}_insumos`).find(x => x.IdParticipanteProceso === 2).ValorDistribuirTotalIngresosANMmasANH;
const incluidos = [60, 61, 62, 63, 64, 65, 66, 67, 71, 73, 74, 75, 78, 79, 80, 84];
const filas = calculo.filter(r => incluidos.includes(r.IdConcepto));
const codigos = new Set(filas.map(r => r.CodigoDaneEntidad.trim()));
const orden = leer('entidades_orden').map(o => o.CodigoDANE.trim()).filter(c => codigos.has(c));
const linea = r => `    [${r.IdConcepto}, '${r.CodigoDaneEntidad.trim()}', '${r.ValorPtoConceptoEntidadAsignado}', '${r.ValorIACConceptoEntidadCalculadoRedondeado.toFixed(2)}'],`;
const salida = `// Generado por scripts/motor-sgr/generar-referencia-iac.js. No editar a mano.
// Extracto de la IAC ${id} de SICODIS, calculada por sp_SGR_IAC_CA_CalcularIAC.

export const REFERENCIA_IAC = {
  recaudo: '${recaudo.toFixed(2)}',
  /** Entidades del extracto, en el orden de SGR_IAC_CA_EntidadesOrden. */
  orden: '${orden.join(' ')}'.split(' '),
  /** [concepto, entidad, presupuesto del bienio, valor de la IAC]. */
  filas: [
${filas.map(linea).join('\n')}
  ] as readonly (readonly [number, string, string, string])[],
};
`;
fs.writeFileSync(path.join(__dirname, '../../src/app/motor-sgr/referencia-iac.ts'), salida);
console.log(`${filas.length} filas`);
