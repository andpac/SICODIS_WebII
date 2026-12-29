/**
 * Parámetros normativos de la distribución del SGR, versionados por vigencia.
 *
 * Puerto de `sgr/parametros.py`. Ninguna cifra de este módulo debe aparecer
 * incrustada en la lógica de cálculo: cuando una reforma cambia un porcentaje,
 * se agrega una vigencia aquí y el motor no se toca.
 *
 * Fuente: Manual M-CA-04 v12, tabla 2 (art. 361 C.P.; Ley 2056 de 2020).
 */

import { D, Dec, UNO, sumar } from './decimal';

/** Convierte un porcentaje escrito como texto ('12,68' o '12.68') a fracción. */
export function pct(valor: string): Dec {
  return new D(valor.replace(',', '.')).div(100);
}

/** Exponentes de una fórmula de participación multiplicativa (deben sumar 1). */
export class Ponderadores {
  readonly valores: ReadonlyMap<string, Dec>;

  constructor(valores: Record<string, string>) {
    this.valores = new Map(Object.entries(valores).map(([k, v]) => [k, new D(v)]));
    const suma = sumar(this.valores.values());
    if (!suma.eq(UNO)) {
      throw new Error(`Los ponderadores deben sumar 1; suman ${suma.toString()}: ${JSON.stringify(valores)}`);
    }
  }

  get(criterio: string): Dec {
    const v = this.valores.get(criterio);
    if (!v) { throw new Error(`Criterio desconocido: ${criterio}`); }
    return v;
  }
}

/** Conjunto completo de porcentajes y ponderadores de una vigencia. */
export interface ParametrosSGR {
  readonly vigencia: string;
  readonly norma: string;
  // Nivel 1: conceptos de gasto (art. 22 Ley 2056)
  readonly inversion: Dec;
  readonly ahorro: Dec;
  readonly administracion: Dec;
  // Nivel 2: asignaciones de inversión
  readonly adTotal: Dec;
  readonly ad20: Dec;
  readonly ad5Anticipadas: Dec;
  readonly ailTotal: Dec;
  readonly ailMasPobres: Dec;
  readonly ailEtnicos: Dec;
  readonly ailIndigenas: Dec;
  readonly ailNarp: Dec;
  readonly ailRrom: Dec;
  readonly airTotal: Dec;
  readonly acti: Dec;
  readonly paz: Dec;
  readonly ambiental: Dec;
  readonly cormagdalena: Dec;
  // Nivel 2: ahorro y administración
  readonly fae: Dec;
  readonly fonpet: Dec;
  readonly funcionamientoFiscalizacion: Dec;
  readonly ssec: Dec;
  // Marcaciones ambientales (mínimos constitucionales)
  readonly marcaAmbientalAil: Dec;
  readonly marcaAmbientalActi: Dec;
  // Reparto interno del SSEC (art. 167)
  readonly ssecContraloria: Dec;
  readonly ssecProcuraduria: Dec;
  readonly ssecDnp: Dec;
  // Fórmulas de participación
  readonly pondAil: Ponderadores;
  readonly pondAir: Ponderadores;
  readonly pondFonpet: Ponderadores;
  readonly pondEtnico: Ponderadores;
  // Reglas estructurales
  readonly airParticipacionDepartamento: Dec;
  readonly airParticipacionRegion: Dec;
  readonly ailPisoCompensacion: Dec;
  readonly faePisoSobreAhorro: Dec;
  readonly destinacionEtnicaMunicipio: Dec;
  readonly destinacionEtnicaDepartamento: Dec;
  readonly bloqueoDestinacionEtnica: Dec;
}

/** Comprueba las identidades que la norma impone entre porcentajes. */
export function validarParametros(p: ParametrosSGR): void {
  const errores: string[] = [];
  const total = p.inversion.plus(p.ahorro).plus(p.administracion);
  if (!total.eq(1)) { errores.push(`inversión+ahorro+administración = ${total}, se esperaba 1`); }

  const sumaInv = sumar([p.adTotal, p.ailTotal, p.airTotal, p.acti, p.paz, p.ambiental, p.cormagdalena]);
  if (!sumaInv.eq(p.inversion)) {
    errores.push(`las asignaciones de inversión suman ${sumaInv}, se esperaba ${p.inversion}`);
  }
  if (!p.ad20.plus(p.ad5Anticipadas).eq(p.adTotal)) { errores.push('AD 20% + AD 5% no suman el total de AD'); }
  if (!p.ailMasPobres.plus(p.ailEtnicos).eq(p.ailTotal)) {
    errores.push('AIL más pobres + AIL étnicos no suman el total de AIL');
  }
  const sumaEtnicos = sumar([p.ailIndigenas, p.ailNarp, p.ailRrom]);
  if (!sumaEtnicos.eq(p.ailEtnicos)) {
    errores.push(`indígenas+NARP+Rrom = ${sumaEtnicos}, se esperaba ${p.ailEtnicos}`);
  }
  if (!p.fae.plus(p.fonpet).eq(p.ahorro)) { errores.push('FAE + FONPET no suman el total de ahorro'); }
  if (p.fae.lt(p.ahorro.times(p.faePisoSobreAhorro))) {
    errores.push('el FAE no puede ser inferior al 50% del ahorro (num. 9 art. 22)');
  }
  if (!p.funcionamientoFiscalizacion.plus(p.ssec).eq(p.administracion)) {
    errores.push('funcionamiento + SSEC no suman el total de administración');
  }
  const sumaSsec = sumar([p.ssecContraloria, p.ssecProcuraduria, p.ssecDnp]);
  if (!sumaSsec.eq(1)) { errores.push(`el reparto del SSEC suma ${sumaSsec}, se esperaba 1`); }
  if (!p.airParticipacionDepartamento.plus(p.airParticipacionRegion).eq(1)) {
    errores.push('el reparto AIR departamento/región no suma 1');
  }
  if (errores.length) {
    throw new Error(`Parámetros inconsistentes en la vigencia ${p.vigencia}:\n  - ${errores.join('\n  - ')}`);
  }
}

/**
 * Copia con el reparto FAE/FONPET comunicado por el MHCP (num. 3.2.1): el
 * 2,25%/2,25% del manual es solo de referencia.
 */
export function conAhorro(p: ParametrosSGR, fae: Dec, fonpet: Dec): ParametrosSGR {
  const nuevos: ParametrosSGR = { ...p, fae, fonpet };
  validarParametros(nuevos);
  return nuevos;
}

/** Vigencia actual: Ley 2056 de 2020 (aplicable a los bienios desde 2021). */
export const LEY_2056_2020: ParametrosSGR = {
  vigencia: '2021-',
  norma: 'Ley 2056 de 2020; Decreto 1821 de 2020; art. 361 C.P.',
  inversion: pct('92.5'),
  ahorro: pct('4.5'),
  administracion: pct('3'),
  adTotal: pct('25'),
  ad20: pct('20'),
  ad5Anticipadas: pct('5'),
  ailTotal: pct('15'),
  ailMasPobres: pct('12.68'),
  ailEtnicos: pct('2.32'),
  ailIndigenas: pct('1'),
  ailNarp: pct('1.1'),
  ailRrom: pct('0.22'),
  airTotal: pct('34'),
  acti: pct('10'),
  paz: pct('7'),
  ambiental: pct('1'),
  cormagdalena: pct('0.5'),
  fae: pct('2.25'),
  fonpet: pct('2.25'),
  funcionamientoFiscalizacion: pct('2'),
  ssec: pct('1'),
  marcaAmbientalAil: pct('2'),
  marcaAmbientalActi: pct('2'),
  ssecContraloria: pct('50'),
  ssecProcuraduria: pct('10'),
  ssecDnp: pct('40'),
  pondAil: new Ponderadores({ poblacion: '0.4', pobreza: '0.6' }),
  pondAir: new Ponderadores({ pobreza: '0.5', poblacion: '0.4', desempleo: '0.1' }),
  pondFonpet: new Ponderadores({ ppnc: '0.8', pobreza: '0.1', poblacion: '0.1' }),
  pondEtnico: new Ponderadores({ urbano: '0.4', rural: '0.6' }),
  airParticipacionDepartamento: new D('0.6'),
  airParticipacionRegion: new D('0.4'),
  ailPisoCompensacion: new D('0.75'),
  faePisoSobreAhorro: new D('0.5'),
  destinacionEtnicaMunicipio: pct('4.5'),
  destinacionEtnicaDepartamento: pct('2'),
  bloqueoDestinacionEtnica: new D('0.2'),
};

export const VIGENTE = LEY_2056_2020;

/** Parámetros aplicables al año indicado. */
export function parametrosPara(anio: number): ParametrosSGR {
  if (anio < 2021) {
    throw new Error(
      `No hay parámetros cargados para ${anio}: la Ley 2056 de 2020 rige desde el bienio 2021-2022.`,
    );
  }
  return LEY_2056_2020;
}
