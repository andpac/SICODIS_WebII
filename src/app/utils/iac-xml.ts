/**
 * XML de la IAC para el cargue de distribuciones en el SPGR.
 *
 * Reproduce `GenerarArchivoPlanoMHCP` (origen 0) y el esquema del MHCP
 * `CARGREC307Nuevo_07072022.xsd`: un ítem por entidad y fondo, con el valor
 * aforado y el no aforado por separado.
 */

import {
  CONCEPTOS_NO_AFORADOS, ENTIDADES_SIN_CONVERSION, ENTIDAD_MHCP, FONDO_FUNCIONAMIENTO_PROPIO, FONDO_MHCP,
} from '../data/sgr-iac-homologacion-mhcp';
import { IacResumen, ResultadoCalculoIac } from '../models/sgr-iac.models';
import { D, Dec } from '../motor-sgr/decimal';
import { listar } from '../motor-sgr/iac';
import { dispararDescarga } from './descarga-archivo';
import { DESCUENTO_SIN_DIRECTAS } from './iac-resultado';

const ESPACIO_NOMBRES = 'http://www.minhacienda.gov.co/mhcp/cargaxml/spgr/rec';
/** «IAC por Ingresos en cuenta SGR», la única que calcula el motor local. */
const TIPO_DOCUMENTO = 'DIST';
/** Tipo de los descuentos que informa la ANH; el único presente en los XML oficiales. */
const TIPO_DESCUENTO = '6';
const MAX_ITEMS = 40_000;

export interface XmlIac {
  nombre: string;
  contenido: string;
  items: number;
  /** Lo que impide cargarlo en el SPGR. Con pendientes, el archivo es un borrador. */
  pendientes: string[];
}

function codigoMhcp(codigo: string): string | null {
  const convertido = ENTIDAD_MHCP.get(codigo);
  if (convertido) { return convertido; }
  return /^\d+$/.test(codigo) || ENTIDADES_SIN_CONVERSION.has(codigo) ? codigo : null;
}

/** Arma el XML. Lanza un error legible si el esquema no admite los datos. */
export function construirXmlIac(iac: IacResumen, resultado: ResultadoCalculoIac, fecha = new Date()): XmlIac {
  const calculo = resultado.calculo;
  if (!calculo?.conforme) { throw new Error('La IAC no tiene un cálculo conforme para generar el XML'); }
  const periodo = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(iac.periodo);
  if (!periodo) { throw new Error(`El periodo «${iac.periodo}» no tiene la forma año-mes`); }
  const [, ano, mes] = periodo;

  const items = new Map<string, { entidad: string; fondo: string; valor: Dec; noAforado: Dec; descuento?: Dec }>();
  const sinHomologar = new Set<string>();
  for (const f of calculo.detalle) {
    const valor = new D(f.valor);
    if (valor.isZero()) { continue; }
    const homologada = codigoMhcp(f.codigoEntidad);
    if (!homologada) { sinHomologar.add(f.codigoEntidad); }
    const entidad = homologada ?? f.codigoEntidad;
    if (!/^[A-Za-z0-9]{1,8}$/.test(entidad)) { throw new Error(`El código de entidad «${entidad}» no es válido para el SPGR`); }

    let fondo = FONDO_MHCP[f.idConcepto];
    if (!fondo) { throw new Error(`El concepto ${f.idConcepto} (${f.concepto}) no tiene fondo del MHCP`); }
    if (fondo === 'FUNC') { fondo = FONDO_FUNCIONAMIENTO_PROPIO[entidad] ?? fondo; }

    const clave = `${entidad}|${fondo}`;
    const item = items.get(clave) ?? { entidad, fondo, valor: new D(0), noAforado: new D(0) };
    if (CONCEPTOS_NO_AFORADOS.has(f.idConcepto)) {
      item.noAforado = item.noAforado.plus(valor);
    } else {
      item.valor = item.valor.plus(valor);
    }
    items.set(clave, item);
  }
  if (!items.size) { throw new Error('La IAC no tiene valores para el XML'); }
  if (items.size > MAX_ITEMS) { throw new Error(`El SPGR admite ${MAX_ITEMS} registros y la IAC tiene ${items.size}`); }

  const pendientes: string[] = [];
  if (sinHomologar.size) {
    pendientes.push(`Entidades sin código de Hacienda: ${[...sinHomologar].sort().join(', ')}.`);
  }
  // El descuento no reduce el valor. Va una vez por entidad: SICODIS lo repetiría en ADIR y ADAN.
  const excesivos: string[] = [];
  for (const e of resultado.resumenPorEntidad.filter(x => x.descuentos)) {
    const entidad = codigoMhcp(e.codigoDane) ?? e.codigoDane;
    const item = items.get(`${entidad}|ADIR`) ?? items.get(`${entidad}|ADAN`);
    if (!item) { throw new Error(`${e.codigoDane} tiene descuento, pero no Asignaciones Directas`); }
    item.descuento = (item.descuento ?? new D(0)).plus(e.descuentos.toFixed(2));
    if (item.descuento.lt(0)) { throw new Error(`El descuento de ${e.codigoDane} es negativo`); }
    if (item.descuento.gt(item.valor.plus(item.noAforado))) { excesivos.push(e.codigoDane); }
  }
  if (excesivos.length) {
    pendientes.push(`El descuento supera la asignación que lo soporta: ${listar(excesivos)}.`);
  }
  pendientes.push(...calculo.hallazgos.filter(h => h.codigo === DESCUENTO_SIN_DIRECTAS).map(h => h.mensaje));

  const tope = calculo.topeFuncionamiento;
  if (!tope) {
    pendientes.push('No se verificó el tope de Funcionamiento: cargue el acumulado en el paso Presupuesto y vuelva a calcular.');
  } else if (tope.sinAcumulado.length) {
    pendientes.push(`Entidades sin acumulado de Funcionamiento: ${listar(tope.sinAcumulado)}.`);
  }

  const ordenados = [...items.entries()].sort(([a], [b]) => a < b ? -1 : 1).map(([, item]) => item);
  const contenido = [
    `<cargaDistribucionEnt xmlns="${ESPACIO_NOMBRES}">`,
    ...ordenados.flatMap(i => [
      '  <itemDistribucion xmlns="">',
      `    <codDANE>${i.entidad}</codDANE>`,
      `    <codFondo>${i.fondo}</codFondo>`,
      `    <ano>${ano}</ano>`,
      `    <codMes>${mes}</codMes>`,
      `    <valor>${i.valor.toFixed()}</valor>`,
      `    <TipoDocumento>${TIPO_DOCUMENTO}</TipoDocumento>`,
      `    <valorNoAforado>${i.noAforado.toFixed()}</valorNoAforado>`,
      ...(i.descuento ? [
        '    <listaItemsDescuento>',
        '      <itemDescuento>',
        `        <codConceptoDescuento>${TIPO_DESCUENTO}</codConceptoDescuento>`,
        `        <valor>${i.descuento.toFixed()}</valor>`,
        '      </itemDescuento>',
        '    </listaItemsDescuento>',
      ] : []),
      '  </itemDistribucion>',
    ]),
    '</cargaDistribucionEnt>',
  ].join('\r\n');

  // Mismo nombre que asigna SICODIS: año y mes de generación, sin ceros.
  const base = `DNPIAC${fecha.getFullYear()}${fecha.getMonth() + 1}`;
  return { nombre: `${base}${pendientes.length ? '_BORRADOR' : ''}.xml`, contenido, items: items.size, pendientes };
}

export function descargarXmlIac(xml: XmlIac): void {
  dispararDescarga(new Blob([xml.contenido], { type: 'application/xml;charset=utf-8' }), xml.nombre);
}
