/**
 * Nivel 1: montos máximos por asignación y concepto de gasto (tabla 2).
 *
 * Puerto de `sgr/reglas/nivel_asignacion.py` (num. 2.1.2 del manual).
 */

import * as C from './conceptos';
import { CERO, Dec, DecLike, dec, formatear, sumar } from './decimal';
import { ParametrosSGR, VIGENTE, validarParametros } from './parametros';
import { Regimen, repartir } from './redondeo';

/**
 * Monto máximo de cada concepto hoja para un año. El reparto usa residuo mayor
 * contra el total, de modo que la suma reproduce exactamente el 100%.
 */
export function montosPorAsignacion(
  ingresosCorrientes: DecLike,
  p: ParametrosSGR = VIGENTE,
  regimen: Regimen = Regimen.APROPIACION,
): Map<string, Dec> {
  const base = dec(ingresosCorrientes);
  if (base.lt(0)) {
    throw new Error(`Los ingresos corrientes no pueden ser negativos: ${base}`);
  }
  validarParametros(p);

  // Marcaciones ambientales: mínimos sobre el total del SGR que se descuentan
  // del renglón que los contiene (nums. 2.1.2.2 y 3.1.1.2.3).
  const marca = (fraccion: Dec) => base.times(fraccion.div(p.ailTotal)).times(p.marcaAmbientalAil);
  const ailMadsPobres = marca(p.ailMasPobres);
  const ailMadsInd = marca(p.ailIndigenas);
  const ailMadsNarp = marca(p.ailNarp);
  const ailMadsRrom = marca(p.ailRrom);
  const actiMads = base.times(p.marcaAmbientalActi);

  const brutos = new Map<string, Dec>([
    [C.APAZ.codigo, base.times(p.paz)],
    [C.ADIR.codigo, base.times(p.ad20)],
    [C.ADAN.codigo, base.times(p.ad5Anticipadas)],
    [C.AIRD.codigo, base.times(p.airTotal).times(p.airParticipacionDepartamento)],
    [C.AIRR.codigo, base.times(p.airTotal).times(p.airParticipacionRegion)],
    [C.AILN.codigo, base.times(p.ailMasPobres).minus(ailMadsPobres)],
    [C.AILA.codigo, ailMadsPobres],
    [C.AILI.codigo, base.times(p.ailIndigenas).minus(ailMadsInd)],
    [C.AILIA.codigo, ailMadsInd],
    [C.AILNA.codigo, base.times(p.ailNarp).minus(ailMadsNarp)],
    [C.AILNAA.codigo, ailMadsNarp],
    [C.AILR.codigo, base.times(p.ailRrom).minus(ailMadsRrom)],
    [C.AILRA.codigo, ailMadsRrom],
    [C.ACTI.codigo, base.times(p.acti).minus(actiMads)],
    [C.CTIA.codigo, actiMads],
    [C.AAMB.codigo, base.times(p.ambiental)],
    [C.CMAG.codigo, base.times(p.cormagdalena)],
    [C.AFAE.codigo, base.times(p.fae)],
    [C.FNPT.codigo, base.times(p.fonpet)],
    [C.FUNC.codigo, base.times(p.funcionamientoFiscalizacion)],
    [C.SSEC_CGR.codigo, base.times(p.ssec).times(p.ssecContraloria)],
    [C.SSEC_PGN.codigo, base.times(p.ssec).times(p.ssecProcuraduria)],
    [C.SSEC_DNP.codigo, base.times(p.ssec).times(p.ssecDnp)],
  ]);

  const negativos = [...brutos].filter(([, v]) => v.lt(0));
  if (negativos.length) {
    throw new Error('La marcación ambiental excede el renglón que la contiene en: ' +
      negativos.map(([k, v]) => `${k}=${v}`).sort().join(', '));
  }
  return repartir(brutos, base, regimen);
}

/** Añade los renglones agregados (AD, AIR, AIL, AHORRO, TOTAL_SGR…) a las hojas. */
export function agregar(montos: ReadonlyMap<string, Dec>): Map<string, Dec> {
  const completo = new Map(montos);
  let pendientes = C.TAXONOMIA.filter(x => !completo.has(x.codigo));
  const vueltas = pendientes.length + 1;
  for (let vuelta = 0; vuelta < vueltas && pendientes.length; vuelta++) {
    const restantes: C.Concepto[] = [];
    for (const concepto of pendientes) {
      const hijos = C.hijos(concepto.codigo);
      if (hijos.length && hijos.every(h => completo.has(h.codigo))) {
        completo.set(concepto.codigo, sumar(hijos.map(h => completo.get(h.codigo)!)));
      } else {
        restantes.push(concepto);
      }
    }
    if (restantes.length === pendientes.length) { break; }
    pendientes = restantes;
  }
  completo.set('TOTAL_SGR', sumar(C.hojas().map(h => completo.get(h.codigo) ?? CERO)));
  return completo;
}

/** Comprueba las identidades del num. 3.3 sobre un año. Vacío si cuadra. */
export function verificarCuadratura(montos: ReadonlyMap<string, Dec>, ingresosCorrientes: DecLike): string[] {
  const hallazgos: string[] = [];
  const completo = agregar(montos);
  const base = dec(ingresosCorrientes);
  const total = completo.get('TOTAL_SGR')!;
  if (!total.eq(base)) {
    hallazgos.push(
      `El total distribuido (${formatear(total)}) no reproduce los ingresos corrientes ` +
      `(${formatear(base)}); diferencia de ${formatear(total.minus(base))}`,
    );
  }
  for (const padre of ['AD', 'AIR', 'AILP', 'AILE', 'AIL', 'AHORRO', 'SSEC', 'OTROS', 'ACTIT', 'INVERSION']) {
    const hijos = C.hijos(padre);
    if (!hijos.length) { continue; }
    const suma = sumar(hijos.map(h => completo.get(h.codigo) ?? CERO));
    const valor = completo.get(padre) ?? CERO;
    if (!valor.eq(suma)) {
      hallazgos.push(`El agregado ${padre} (${formatear(valor)}) no coincide con la suma de sus componentes (${formatear(suma)})`);
    }
  }
  return hallazgos;
}
