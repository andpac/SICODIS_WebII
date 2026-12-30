/** Libros de Excel de la IAC que se generan en el navegador. */

import type { Workbook, Worksheet } from 'exceljs';
import { DefinicionPlantilla, IacResumen, PresupuestoIac, ResultadoCalculoIac } from '../models/sgr-iac.models';
import { dispararDescarga } from './descarga-archivo';
import { CONCEPTO_FUNCIONAMIENTO, ENTIDAD_POR_DISTRIBUIR } from '../motor-sgr/iac';
import { cargarWorkbook } from './exceljs-loader';
import { COLUMNAS_ACUMULADO, HOJA_ACUMULADO } from './iac-acumulado';
import { COLUMNAS_PRESUPUESTO, CONCEPTOS_PRESUPUESTO, HOJA_PRESUPUESTO } from './iac-presupuesto';

const FORMATO_PESOS = '#,##0.00';

function encabezar(hoja: Worksheet, fila = 1): void {
  hoja.getRow(fila).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  hoja.getRow(fila).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF015787' } };
  hoja.views = [{ state: 'frozen', ySplit: fila }];
}

async function descargar(libro: Workbook, nombre: string): Promise<void> {
  const buffer = await libro.xlsx.writeBuffer();
  dispararDescarga(
    new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), nombre);
}

async function nuevoLibro(): Promise<Workbook> {
  const Workbook = await cargarWorkbook();
  const libro = new Workbook();
  libro.creator = 'SICODIS';
  return libro;
}

/** Plantilla vacía de determinaciones, con la misma estructura que exige la validación. */
export async function descargarPlantillaDeterminaciones(definicion: DefinicionPlantilla): Promise<void> {
  const libro = await nuevoLibro();
  const hoja = libro.addWorksheet(definicion.hoja);
  const filaTitulos = definicion.filaInicial - 1;
  hoja.getCell(1, 1).value = `Determinaciones ${definicion.participante} · diligencie desde la fila ${definicion.filaInicial}`;
  hoja.getCell(1, 1).font = { bold: true };
  for (const campo of definicion.campos) {
    hoja.getCell(filaTitulos, campo.columna).value = campo.nombreCampo;
    const columna = hoja.getColumn(campo.columna);
    columna.width = Math.max(16, campo.nombreCampo.length + 2);
    columna.numFmt = campo.tipoDatos === 'numero' ? FORMATO_PESOS : '@';
  }
  encabezar(hoja, filaTitulos);
  await descargar(libro, `Plantilla_${definicion.participante}.xlsx`);
}

/** Plantilla del presupuesto, con una hoja que lista los conceptos admitidos. */
export async function descargarPlantillaPresupuesto(): Promise<void> {
  const libro = await nuevoLibro();
  const hoja = libro.addWorksheet(HOJA_PRESUPUESTO);
  hoja.addRow([...COLUMNAS_PRESUPUESTO]);
  encabezar(hoja);
  [18, 45, 14, 24].forEach((ancho, i) => { hoja.getColumn(i + 1).width = ancho; });
  hoja.getColumn(1).numFmt = '@';
  hoja.getColumn(4).numFmt = FORMATO_PESOS;

  const conceptos = libro.addWorksheet('Conceptos');
  conceptos.addRow(['id_concepto', 'Concepto', '% del recaudo']);
  CONCEPTOS_PRESUPUESTO.forEach(c => conceptos.addRow([c.id, c.nombre, Number(c.porcentaje)]));
  encabezar(conceptos);
  conceptos.getColumn(2).width = 60;
  await descargar(libro, 'Plantilla_Presupuesto_IAC.xlsx');
}

/** Plantilla del acumulado de Funcionamiento, con las entidades que lo tienen en el presupuesto. */
export async function descargarPlantillaAcumulado(presupuesto: PresupuestoIac): Promise<void> {
  const libro = await nuevoLibro();
  const hoja = libro.addWorksheet(HOJA_ACUMULADO);
  hoja.addRow([...COLUMNAS_ACUMULADO]);
  presupuesto.filas
    .filter(f => f.idConcepto === CONCEPTO_FUNCIONAMIENTO && f.codigoEntidad !== ENTIDAD_POR_DISTRIBUIR && Number(f.valor))
    .forEach(f => hoja.addRow([f.codigoEntidad, f.entidad, null]));
  encabezar(hoja);
  [18, 45, 24].forEach((ancho, i) => { hoja.getColumn(i + 1).width = ancho; });
  hoja.getColumn(1).numFmt = '@';
  hoja.getColumn(3).numFmt = FORMATO_PESOS;
  await descargar(libro, 'Plantilla_Acumulado_Funcionamiento.xlsx');
}

/** Resultado completo de una IAC calculada por el motor local. */
export async function exportarIac(iac: IacResumen, resultado: ResultadoCalculoIac): Promise<void> {
  const c = resultado.calculo;
  if (!c) { throw new Error('La IAC no tiene un cálculo del motor para exportar.'); }
  const libro = await nuevoLibro();

  const conceptos = libro.addWorksheet('Resumen por concepto');
  conceptos.addRow(['Id', 'Concepto', '% del recaudo', 'Presupuesto del bienio', 'IAC']);
  c.porConcepto.forEach(f => conceptos.addRow([f.idConcepto, f.concepto, f.porcentaje, f.presupuesto, f.valor]));
  conceptos.addRow([null, 'TOTAL', null, null, Number(c.total)]).font = { bold: true };
  encabezar(conceptos);
  conceptos.getColumn(2).width = 60;
  [4, 5].forEach(i => { conceptos.getColumn(i).width = 26; conceptos.getColumn(i).numFmt = FORMATO_PESOS; });

  const detalle = libro.addWorksheet('Detalle');
  detalle.addRow(['Código', 'Beneficiario', 'Id concepto', 'Concepto', 'Valor']);
  c.detalle.forEach(f => detalle.addRow([f.codigoEntidad, f.entidad, f.idConcepto, f.concepto, Number(f.valor)]));
  encabezar(detalle);
  [12, 45, 12, 55, 24].forEach((ancho, i) => { detalle.getColumn(i + 1).width = ancho; });
  detalle.getColumn(5).numFmt = FORMATO_PESOS;

  const topes = c.topeFuncionamiento?.entidades ?? [];
  if (topes.length) {
    const hoja = libro.addWorksheet('Tope Funcionamiento');
    hoja.addRow(['Código', 'Beneficiario', 'Calculado', 'Saldo asignado', 'Excedente a FU043']);
    topes.forEach(t => hoja.addRow([t.codigoEntidad, t.entidad, Number(t.calculado), Number(t.saldo),
      (Math.round(Number(t.calculado) * 100) - Math.round(Number(t.saldo) * 100)) / 100]));
    hoja.addRow([null, 'TOTAL', null, null, Number(c.topeFuncionamiento!.excedente)]).font = { bold: true };
    encabezar(hoja);
    [12, 45, 24, 24, 24].forEach((ancho, i) => { hoja.getColumn(i + 1).width = ancho; });
    [3, 4, 5].forEach(i => { hoja.getColumn(i).numFmt = FORMATO_PESOS; });
  }

  const control = libro.addWorksheet('Verificación');
  [
    ['IAC', `${iac.id} · ${iac.descripcion}`],
    ['Periodo', iac.periodo],
    ['Calculada', resultado.fechaCalculo],
    ['Recaudo MHCP', Number(c.recaudo)],
    ['Total distribuido', Number(c.total)],
    ['Conforme', c.conforme ? 'Sí' : 'No'],
    ['Origen', 'Cálculo local en el navegador; no es la IAC oficial de SICODIS'],
    [],
    ['Hallazgos'], ...c.hallazgos.map(h => [h.severidad, h.mensaje]),
    [],
    ['Ajustes de redondeo'], ...c.ajustes.map(a => [a.diferencia, `${a.concepto} · ${a.codigoEntidad} ${a.entidad}`]),
  ].forEach(f => control.addRow(f));
  control.getColumn(1).width = 22;
  control.getColumn(2).width = 100;
  [4, 5].forEach(i => { control.getCell(i, 2).numFmt = FORMATO_PESOS; control.getCell(i, 2).alignment = { horizontal: 'left' }; });

  await descargar(libro, `IAC_${iac.id}_${iac.periodo}.xlsx`);
}
