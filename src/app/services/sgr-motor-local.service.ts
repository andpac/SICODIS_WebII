import { cargarWorkbook } from '../utils/exceljs-loader';
import { Injectable, PLATFORM_ID, inject } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import type { Workbook, Worksheet } from 'exceljs';

import * as C from '../motor-sgr/conceptos';
import {
  CODIGO_NACIONAL, InsumoNormalizado, PLANTILLAS, PLANTILLA_POR_INSUMO, PlantillaInsumo, ResultadoLectura,
  insumosFaltantes, validarInsumo,
} from '../motor-sgr/insumos';
import type { RespuestaMotor, SolicitudMotor } from '../motor-sgr/mensajes-motor';
import { ResultadoSerializado } from '../motor-sgr/serializacion';
import { REGION_POR_CODIGO } from '../motor-sgr/regiones';
import { ChequeoItem, CorridaDistribucion, ResumenVerificacion, TotalAsignacion } from './sicodis-api.service';
import { dispararDescarga } from '../utils/descarga-archivo';

/** Corrida ejecutada en el navegador, tal como se guarda en IndexedDB. */
export interface CorridaLocal {
  meta: CorridaDistribucion;
  /** Versión de cada insumo usado, para reproducir la corrida. */
  insumosUsados: { insumoId: string; version: number; nombreArchivo: string }[];
  resultado: ResultadoSerializado | null;
}

const BD = 'sicodis-motor-sgr';
const VERSION_BD = 1;
const ALMACEN_INSUMOS = 'insumos';
const ALMACEN_CORRIDAS = 'corridas';

/**
 * Procesamiento local de la distribución del SGR.
 *
 * Estrategia inicial mientras no existan los endpoints `sgrdistribucion/*`:
 * los insumos se validan y normalizan en el navegador, se guardan en IndexedDB
 * (persisten entre sesiones, en este equipo y navegador) y el motor de cálculo
 * —puerto exacto de `sgr-distribucion` v0.1.0— corre en un Web Worker.
 *
 * No es la fuente oficial: la distribución que se comunica debe reproducirse en
 * el backend cuando exista. Por eso cada corrida guarda la versión de cada
 * insumo, la del motor y un hash de resultados.
 */
@Injectable({ providedIn: 'root' })
export class SgrMotorLocalService {

  private readonly esNavegador = isPlatformBrowser(inject(PLATFORM_ID));
  private bd: Promise<IDBDatabase> | null = null;

  /** Plantillas disponibles, para enlazarlas con el catálogo de la pantalla de carga. */
  readonly plantillas = PLANTILLAS;

  get disponible(): boolean {
    return this.esNavegador && typeof indexedDB !== 'undefined';
  }

  // ===================== IndexedDB =====================

  private abrir(): Promise<IDBDatabase> {
    if (!this.disponible) { return Promise.reject(new Error('El almacenamiento local no está disponible en este entorno.')); }
    this.bd ??= new Promise<IDBDatabase>((resolve, reject) => {
      const solicitud = indexedDB.open(BD, VERSION_BD);
      solicitud.onupgradeneeded = () => {
        const bd = solicitud.result;
        if (!bd.objectStoreNames.contains(ALMACEN_INSUMOS)) {
          bd.createObjectStore(ALMACEN_INSUMOS, { keyPath: 'clave' }).createIndex('idBienio', 'idBienio');
        }
        if (!bd.objectStoreNames.contains(ALMACEN_CORRIDAS)) {
          bd.createObjectStore(ALMACEN_CORRIDAS, { keyPath: 'meta.idCorrida' }).createIndex('idBienio', 'meta.idBienio');
        }
      };
      solicitud.onsuccess = () => resolve(solicitud.result);
      solicitud.onerror = () => reject(solicitud.error);
    });
    return this.bd;
  }

  private async operar<T>(almacen: string, modo: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
    const bd = await this.abrir();
    return new Promise<T>((resolve, reject) => {
      const tx = bd.transaction(almacen, modo);
      const req = fn(tx.objectStore(almacen));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  }

  // ===================== Insumos =====================

  async listarInsumos(idBienio: number): Promise<InsumoNormalizado[]> {
    if (!this.disponible) { return []; }
    return this.operar<InsumoNormalizado[]>(ALMACEN_INSUMOS, 'readonly', s => s.index('idBienio').getAll(idBienio));
  }

  async guardarInsumo(insumo: InsumoNormalizado): Promise<void> {
    await this.operar(ALMACEN_INSUMOS, 'readwrite', s => s.put({ ...insumo, clave: `${insumo.idBienio}|${insumo.insumoId}` }));
  }

  async eliminarInsumo(idBienio: number, insumoId: string): Promise<void> {
    await this.operar(ALMACEN_INSUMOS, 'readwrite', s => s.delete(`${idBienio}|${insumoId}`));
  }

  plantilla(insumoId: string): PlantillaInsumo | undefined {
    return PLANTILLA_POR_INSUMO.get(insumoId);
  }

  /** Lee un .xlsx y lo valida contra la plantilla del insumo (hoja «Datos» o la primera). */
  async leerArchivo(archivo: File, insumoId: string): Promise<ResultadoLectura> {
    const plantilla = this.plantilla(insumoId);
    if (!plantilla) { throw new Error(`El insumo ${insumoId} no tiene plantilla definida.`); }
    const Workbook = await cargarWorkbook();
    const libro = new Workbook();
    try {
      await libro.xlsx.load(await archivo.arrayBuffer());
    } catch {
      return { filas: [], errores: 1, advertencias: 0,
        hallazgos: [{ severidad: 'error', linea: 0, mensaje: 'No se pudo leer el archivo: debe ser un libro .xlsx válido.' }] };
    }
    const hoja = libro.getWorksheet('Datos') ?? libro.worksheets[0];
    if (!hoja) {
      return { filas: [], errores: 1, advertencias: 0, hallazgos: [{ severidad: 'error', linea: 0, mensaje: 'El libro no tiene hojas.' }] };
    }
    return validarInsumo(plantilla, this.matriz(hoja));
  }

  private matriz(hoja: Worksheet): unknown[][] {
    const filas: unknown[][] = [];
    hoja.eachRow({ includeEmpty: true }, (fila, numero) => {
      const valores = (fila.values as unknown[]).slice(1); // ExcelJS indexa desde 1
      filas[numero - 1] = valores;
    });
    return Array.from(filas, f => f ?? []);
  }

  /** Genera y descarga la plantilla del insumo, con hoja de instrucciones. */
  async descargarPlantilla(insumoId: string): Promise<void> {
    const plantilla = this.plantilla(insumoId);
    if (!plantilla) { throw new Error(`El insumo ${insumoId} no tiene plantilla definida.`); }
    const Workbook = await cargarWorkbook();
    const libro = new Workbook();
    libro.creator = 'SICODIS';
    const datos = libro.addWorksheet('Datos');
    datos.addRow(plantilla.columnas.map(c => c.titulo));
    plantilla.ejemplo.forEach(f => datos.addRow(f));
    datos.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    datos.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF015787' } };
    plantilla.columnas.forEach((c, i) => {
      datos.getColumn(i + 1).width = Math.max(14, c.titulo.length + 4);
      if (c.tipo === 'dane') { datos.getColumn(i + 1).numFmt = '@'; }
    });

    const ayuda = libro.addWorksheet('Instrucciones');
    ayuda.addRow([plantilla.titulo]).font = { bold: true, size: 13 };
    ayuda.addRow([plantilla.usoMotor]);
    ayuda.addRow([]);
    ayuda.addRow(['Columna', 'Obligatoria', 'Descripción']).font = { bold: true };
    plantilla.columnas.forEach(c => ayuda.addRow([c.titulo, c.obligatorio ? 'Sí' : 'No', c.descripcion]));
    ayuda.addRow([]);
    ayuda.addRow(['Reglas generales']).font = { bold: true };
    [
      'Diligencie la hoja «Datos» desde la fila 2; no cambie los encabezados.',
      'Códigos DIVIPOLA a 5 dígitos, como texto (Antioquia 05000, Medellín 05001). El total nacional es 00000.',
      'Montos en pesos, sin separadores o con formato numérico de Excel. No se admiten negativos.',
      `Llave única de cada fila: ${plantilla.claveUnica.join(' + ')}.`,
    ].forEach(t => ayuda.addRow(['• ' + t]));
    ayuda.getColumn(1).width = 28;
    ayuda.getColumn(3).width = 90;

    dispararDescarga(await this.aBlob(libro), `plantilla_${insumoId}.xlsx`);
  }

  // ===================== Corridas =====================

  async listarCorridas(idBienio: number): Promise<CorridaLocal[]> {
    if (!this.disponible) { return []; }
    const corridas = await this.operar<CorridaLocal[]>(ALMACEN_CORRIDAS, 'readonly', s => s.index('idBienio').getAll(idBienio));
    return corridas.sort((a, b) => b.meta.version - a.meta.version);
  }

  async obtenerCorrida(idCorrida: number): Promise<CorridaLocal | undefined> {
    return this.operar<CorridaLocal | undefined>(ALMACEN_CORRIDAS, 'readonly', s => s.get(idCorrida));
  }

  /** Marca una corrida como oficial del bienio y desmarca las demás. */
  async marcarOficial(idBienio: number, idCorrida: number): Promise<void> {
    for (const c of await this.listarCorridas(idBienio)) {
      const esOficial = c.meta.idCorrida === idCorrida;
      if (c.meta.esOficial !== esOficial) {
        await this.operar(ALMACEN_CORRIDAS, 'readwrite', s => s.put({ ...c, meta: { ...c.meta, esOficial } }));
      }
    }
  }

  async eliminarCorrida(idCorrida: number): Promise<void> {
    await this.operar(ALMACEN_CORRIDAS, 'readwrite', s => s.delete(idCorrida));
  }

  /** Insumos obligatorios que faltan en el bienio. */
  async faltantes(idBienio: number): Promise<PlantillaInsumo[]> {
    return insumosFaltantes((await this.listarInsumos(idBienio)).map(i => i.insumoId));
  }

  /**
   * Ejecuta el motor en un Web Worker sobre los insumos guardados del bienio y
   * registra la corrida como una nueva versión.
   */
  async ejecutar(
    bienio: { id: number; label: string },
    usuario: string,
    onProgreso: (paso: string, porcentaje: number) => void,
  ): Promise<CorridaLocal> {
    const insumos = await this.listarInsumos(bienio.id);
    const anioInicial = Number(String(bienio.label).match(/\d{4}/)?.[0]);
    const previas = await this.listarCorridas(bienio.id);
    const version = previas.reduce((max, c) => Math.max(max, c.meta.version), 0) + 1;
    const insumosUsados = insumos.map(i => ({ insumoId: i.insumoId, version: i.version, nombreArchivo: i.nombreArchivo }))
      .sort((a, b) => a.insumoId.localeCompare(b.insumoId));
    const huellaInsumos = (await this.hash(JSON.stringify(insumosUsados))).slice(0, 6);

    const meta: CorridaDistribucion = {
      idCorrida: Date.now(), version, idBienio: bienio.id, bienio: bienio.label,
      fechaEjecucion: new Date().toISOString(), usuario,
      versionInsumos: `INS-${huellaInsumos}`, versionParametros: 'Ley 2056/2020',
      hashResultados: '—', estado: 'en_proceso', esOficial: false,
    };

    let resultado: ResultadoSerializado | null = null;
    try {
      resultado = await this.enWorker({ tipo: 'ejecutar', insumos, anioInicial }, onProgreso);
      meta.hashResultados = (await this.hash(JSON.stringify(resultado.anios))).slice(0, 8);
      meta.estado = resultado.estado === 'con_errores' ? 'fallida' : resultado.estado === 'con_advertencias' ? 'con_diferencias' : 'exitosa';
      meta.mensaje = resultado.estado === 'con_errores'
        ? 'La verificación del manual encontró errores; revise el detalle.'
        : resultado.avisos[0];
      meta.resumenVerificacion = this.resumenVerificacion(resultado);
    } catch (e) {
      meta.estado = 'fallida';
      meta.mensaje = (e as Error).message;
    }

    const corrida: CorridaLocal = { meta, insumosUsados, resultado };
    await this.operar(ALMACEN_CORRIDAS, 'readwrite', s => s.put(corrida));
    return corrida;
  }

  private enWorker(solicitud: SolicitudMotor, onProgreso: (paso: string, porcentaje: number) => void): Promise<ResultadoSerializado> {
    return new Promise((resolve, reject) => {
      if (typeof Worker === 'undefined') { reject(new Error('El navegador no admite Web Workers.')); return; }
      const worker = new Worker(new URL('../motor-sgr/motor.worker', import.meta.url), { type: 'module' });
      worker.onmessage = ({ data }: MessageEvent<RespuestaMotor>) => {
        if (data.tipo === 'progreso') { onProgreso(data.paso, data.porcentaje); return; }
        worker.terminate();
        if (data.tipo === 'resultado') { resolve(data.resultado); } else { reject(new Error(data.mensaje)); }
      };
      worker.onerror = e => { worker.terminate(); reject(new Error(e.message || 'Error inesperado en el motor de cálculo.')); };
      worker.postMessage(solicitud);
    });
  }

  // ===================== Presentación =====================

  /** Lista de chequeo del manual a partir de los hallazgos de la corrida. */
  resumenVerificacion(r: ResultadoSerializado): ResumenVerificacion {
    const hallazgos = r.anios.flatMap(a => a.hallazgos.map(h => ({ ...h, anio: a.anio })));
    const de = (...codigos: string[]) => hallazgos.filter(h => codigos.includes(h.codigo));
    const item = (codigo: string, descripcion: string, encontrados: typeof hallazgos, siOk?: string): ChequeoItem => {
      const errores = encontrados.filter(h => h.severidad === 'error');
      const resultado: ChequeoItem['resultado'] = errores.length ? 'error' : encontrados.length ? 'advertencia' : 'ok';
      const primero = errores[0] ?? encontrados[0];
      return {
        codigo, descripcion, resultado,
        detalle: primero ? `${primero.anio}: ${primero.mensaje}${encontrados.length > 1 ? ` (+${encontrados.length - 1} más)` : ''}` : siOk,
      };
    };
    const sinCompensar = r.bienios.filter(b => b.iteraciones === 0 && b.notas.some(n => n.startsWith('Sin compensación')));
    const chequeos: ChequeoItem[] = [
      item('3.3.i', 'Se distribuye el 100% de los recursos proyectados por año y asignación', de('TOTAL_ANIO', 'CUADRATURA')),
      item('3.3.ii', 'Cada distribución usa como control el monto del concepto (tabla 2)', de('CONTROL')),
      item('3.3.iv', 'AD consistentes con lo remitido por las agencias', de('AD_AGENCIAS', 'AD_SIN_INSUMO')),
      item('3.3.v', 'Régimen de redondeo de apropiación (cero decimales)', de('REDONDEO')),
      item('5.1.1.c', 'Ningún beneficiario con monto negativo', de('NEGATIVOS', 'VACIA')),
      {
        codigo: '3.1.1.2.2', descripcion: 'Compensación del 75% de la AIL frente al bienio anterior',
        resultado: sinCompensar.length ? 'advertencia' : 'ok',
        detalle: sinCompensar.length
          ? `Sin AIL del bienio anterior para ${sinCompensar.map(b => b.bienio).join(', ')}.`
          : r.bienios.map(b => `${b.bienio}: ${b.compensados.length} municipios compensados`).join(' · '),
      },
      {
        codigo: '3.2.1', descripcion: 'Reparto FAE / FONPET comunicado por el MHCP',
        resultado: r.avisos.some(a => a.startsWith('Sin comunicación del MHCP')) ? 'advertencia' : 'ok',
        detalle: r.avisos.find(a => a.startsWith('Sin comunicación del MHCP')),
      },
      {
        codigo: 'III', descripcion: 'Destinaciones étnicas (Sección III del manual)',
        resultado: 'advertencia', detalle: 'No incluidas: el motor cubre la Sección I (fase 1 del plan de implementación).',
      },
    ];
    return {
      cuadraturaOk: chequeos[0].resultado === 'ok',
      chequeosTotales: chequeos.length,
      chequeosOk: chequeos.filter(c => c.resultado === 'ok').length,
      chequeos,
    };
  }

  /** Totales por asignación del bienio (suma de sus años) para el detalle de la corrida. */
  totalesBienio(r: ResultadoSerializado, anioInicial: number): TotalAsignacion[] {
    const anios = r.anios.filter(a => a.anio === anioInicial || a.anio === anioInicial + 1);
    if (!anios.length) { return []; }
    const total = (codigo: string) => anios.reduce((s, a) => s + Number(a.porConcepto[codigo] ?? 0), 0);
    const base = total('TOTAL_SGR');
    const filas: TotalAsignacion[] = C.TAXONOMIA
      .filter(c => C.nivel(c.codigo) <= 1)
      .map(c => ({
        concepto: (C.nivel(c.codigo) ? '— ' : '') + c.nombre,
        porcentaje: base ? Math.round((total(c.codigo) / base) * 1e6) / 1e4 : 0,
        valor: total(c.codigo),
        esSubnivel: C.nivel(c.codigo) > 0,
      }));
    filas.push({ concepto: `Total ingresos corrientes ${anios.map(a => a.anio).join('-')}`, porcentaje: 100, valor: base, isTotal: true });
    return filas;
  }

  // ===================== Exportación =====================

  /** Libro con resumen por concepto, detalle por beneficiario, verificación y trazabilidad. */
  async exportarExcel(corrida: CorridaLocal): Promise<void> {
    const r = corrida.resultado;
    if (!r) { throw new Error('La corrida no tiene resultados para exportar.'); }
    const Workbook = await cargarWorkbook();
    const libro = new Workbook();
    libro.creator = 'SICODIS';
    const encabezar = (h: Worksheet) => {
      h.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
      h.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF015787' } };
      h.views = [{ state: 'frozen', ySplit: 1 }];
    };

    const resumen = libro.addWorksheet('Asignaciones x Año');
    resumen.addRow(['Código', 'Concepto', ...r.anios.map(a => a.anio)]);
    for (const c of C.TAXONOMIA) {
      const fila = resumen.addRow([c.codigo, '  '.repeat(C.nivel(c.codigo)) + c.nombre, ...r.anios.map(a => Number(a.porConcepto[c.codigo] ?? 0))]);
      if (C.nivel(c.codigo) === 0) { fila.font = { bold: true }; }
    }
    resumen.addRow(['TOTAL_SGR', 'TOTAL SGR', ...r.anios.map(a => Number(a.porConcepto['TOTAL_SGR']))]).font = { bold: true };
    encabezar(resumen);
    resumen.getColumn(2).width = 70;
    r.anios.forEach((_, i) => { resumen.getColumn(i + 3).width = 20; resumen.getColumn(i + 3).numFmt = '#,##0'; });

    const detalle = libro.addWorksheet('Detalle beneficiarios');
    detalle.addRow(['Año', 'Concepto', 'Código', 'Beneficiario', 'Valor']);
    for (const a of r.anios) {
      for (const [concepto, d] of Object.entries(a.distribuciones)) {
        for (const [codigo, valor] of d.montos) {
          detalle.addRow([a.anio, concepto, codigo, REGION_POR_CODIGO.get(codigo)?.nombre ?? '', Number(valor)]);
        }
      }
    }
    encabezar(detalle);
    detalle.getColumn(5).numFmt = '#,##0';
    detalle.getColumn(5).width = 20;

    const verif = libro.addWorksheet('Verificación');
    verif.addRow(['Año', 'Severidad', 'Código', 'Mensaje', 'Referencia']);
    r.anios.forEach(a => a.hallazgos.forEach(h => verif.addRow([a.anio, h.severidad, h.codigo, h.mensaje, h.referencia])));
    encabezar(verif);
    verif.getColumn(4).width = 110;

    const traza = libro.addWorksheet('Trazabilidad');
    [
      ['Corrida', `v${corrida.meta.version} · ${corrida.meta.fechaEjecucion}`],
      ['Bienio', corrida.meta.bienio], ['Usuario', corrida.meta.usuario],
      ['Motor', `${r.version} · Manual ${r.manual}`], ['Parámetros', r.parametros],
      ['Hash de resultados', corrida.meta.hashResultados], ['Versión de insumos', corrida.meta.versionInsumos],
      ['Origen', 'Procesamiento local en el navegador (no oficial hasta su reproducción en el backend)'],
      [], ['Insumos usados'], ...corrida.insumosUsados.map(i => [i.insumoId, `v${i.version} · ${i.nombreArchivo}`]),
      [], ['Supuestos del orquestador'], ...r.supuestos.map(s => [s]),
      [], ['Avisos'], ...r.avisos.map(a => [a]),
      [], ['Compensación AIL por bienio'],
      ...r.bienios.map(b => [b.bienio, `${b.compensados.length} compensados · ${b.iteraciones} iteraciones · monto ${b.montoCompensado} · factible ${b.factible}`]),
    ].forEach(f => traza.addRow(f));
    traza.getColumn(1).width = 30;
    traza.getColumn(2).width = 100;

    dispararDescarga(await this.aBlob(libro), this.nombreArchivo(corrida, 'distribucion', 'xlsx'));
  }

  /** Reporte de verificación en texto plano. */
  exportarReporte(corrida: CorridaLocal): void {
    const r = corrida.resultado;
    const lineas = [
      'SICODIS · Reporte de verificación de la distribución del SGR (procesamiento local)',
      `Bienio ${corrida.meta.bienio} · corrida v${corrida.meta.version} · ${corrida.meta.fechaEjecucion} · ${corrida.meta.usuario}`,
      `Hash ${corrida.meta.hashResultados} · insumos ${corrida.meta.versionInsumos}`,
      r ? `Motor ${r.version} · Manual ${r.manual} · ${r.parametros}` : '',
      '',
    ];
    if (!r) {
      lineas.push(`La corrida falló: ${corrida.meta.mensaje ?? ''}`);
    } else {
      lineas.push('Avisos:', ...r.avisos.map(a => `  ! ${a}`), '');
      for (const a of r.anios) {
        lineas.push(`Año ${a.anio} · ${a.conforme ? 'CONFORME' : 'NO CONFORME'} · ingresos ${a.ingresosCorrientes}`);
        a.hallazgos.forEach(h => lineas.push(`  ${h.severidad === 'error' ? '✗' : '!'} ${h.codigo}: ${h.mensaje}${h.referencia ? ` [${h.referencia}]` : ''}`));
      }
      lineas.push('', 'Supuestos:', ...r.supuestos.map(s => `  ${s}`));
    }
    dispararDescarga(new Blob([lineas.join('\n')], { type: 'text/plain;charset=utf-8' }), this.nombreArchivo(corrida, 'reporte_verificacion', 'txt'));
  }

  private nombreArchivo(corrida: CorridaLocal, base: string, ext: string): string {
    return `${base}_${corrida.meta.bienio.replace(/\s/g, '')}_v${corrida.meta.version}.${ext}`;
  }

  private async aBlob(libro: Workbook): Promise<Blob> {
    const buffer = await libro.xlsx.writeBuffer();
    return new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }

  private async hash(texto: string): Promise<string> {
    const datos = new TextEncoder().encode(texto);
    const digest = await crypto.subtle.digest('SHA-256', datos);
    return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
  }

  /** Código nacional de las plantillas (para mensajes de ayuda). */
  readonly codigoNacional = CODIGO_NACIONAL;
}
