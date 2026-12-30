import type { Workbook } from 'exceljs';

/**
 * Carga diferida de ExcelJS compatible con el build de producción.
 *
 * ExcelJS es CommonJS: con esbuild (ng build) el `import()` dinámico expone la
 * API bajo `default`, por lo que `const { Workbook } = await import('exceljs')`
 * funciona en `ng serve` pero en producción devuelve `undefined`
 * ("Workbook is not a constructor"). Este helper resuelve ambos casos.
 */
export async function cargarWorkbook(): Promise<new () => Workbook> {
  const modulo: any = await import('exceljs');
  const api = modulo?.Workbook ? modulo : modulo?.default;
  if (!api?.Workbook) {
    throw new Error('No fue posible cargar la librería ExcelJS.');
  }
  return api.Workbook as new () => Workbook;
}
