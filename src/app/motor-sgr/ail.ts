/**
 * Asignación para la Inversión Local — AIL, 15% (manual, num. 3.1.1.2).
 *
 * Puerto de `sgr/reglas/ail.py`. Es la regla más delicada del manual:
 * - Elegibilidad disyuntiva: NBI > nacional **o** categoría 4.ª, 5.ª o 6.ª.
 * - Compensación del 75% del bienio anterior, iterativa.
 * - Anualización en proporción al peso de cada año en el bienio.
 */

import { AILA, AILN } from './conceptos';
import { CERO, Dec, DecLike, PRECISION_INTERNA, UNO, compararTexto, conPrecision, dec, formatear, sumar } from './decimal';
import { participaciones } from './factores';
import { Distribucion, Totales, VariablesAnio, normalizarDane } from './modelo';
import { ParametrosSGR, VIGENTE } from './parametros';
import { Regimen, repartir } from './redondeo';

export const CATEGORIAS_ELEGIBLES: ReadonlySet<number> = new Set([4, 5, 6]);
export const MAX_ITERACIONES_COMPENSACION = 100;

function normalizarCategorias(categorias?: ReadonlyMap<string, number> | Record<string, number> | null): Map<string, number> {
  const entradas = !categorias ? [] : categorias instanceof Map ? [...categorias] : Object.entries(categorias);
  return new Map(entradas.map(([k, v]) => [normalizarDane(k), v]));
}

/** Municipios elegibles para la AIL de municipios más pobres (ordenados). */
export function elegibles(
  variables: Iterable<VariablesAnio>,
  totales: Totales,
  categorias?: ReadonlyMap<string, number> | Record<string, number> | null,
): string[] {
  const cat = normalizarCategorias(categorias);
  const seleccion: string[] = [];
  for (const v of variables) {
    if (v.anio !== totales.anio) { continue; }
    if (v.nbi === null || v.nbi === undefined) {
      throw new Error(`El municipio ${v.codigo} no tiene NBI para ${totales.anio}: no se puede evaluar su elegibilidad para la AIL`);
    }
    const porNbi = v.nbi.gt(totales.nbiNacional);
    const porCategoria = CATEGORIAS_ELEGIBLES.has(cat.get(v.codigo) ?? -1);
    if (porNbi || porCategoria) { seleccion.push(v.codigo); }
  }
  if (!seleccion.length) {
    throw new Error(`Ningún municipio resultó elegible para la AIL en ${totales.anio}`);
  }
  return seleccion.sort(compararTexto);
}

/**
 * Participación de cada municipio elegible antes de compensar. El denominador
 * de población es el total de los **elegibles**; el de pobreza, el NBI nacional.
 */
export function participacionSinCompensar(
  variables: Iterable<VariablesAnio>,
  totales: Totales,
  categorias?: ReadonlyMap<string, number> | Record<string, number> | null,
  parametros: ParametrosSGR = VIGENTE,
): Map<string, Dec> {
  const porCodigo = new Map<string, VariablesAnio>();
  for (const v of variables) { if (v.anio === totales.anio) { porCodigo.set(v.codigo, v); } }
  const seleccion = elegibles(porCodigo.values(), totales, categorias);

  const faltanPob = seleccion.filter(c => porCodigo.get(c)!.poblacion == null);
  if (faltanPob.length) {
    throw new Error(
      `Faltan datos de población para municipios elegibles en ${totales.anio}: ` +
      faltanPob.slice(0, 5).join(', ') + (faltanPob.length > 5 ? ' …' : ''),
    );
  }
  const poblacionElegibles = sumar(seleccion.map(c => porCodigo.get(c)!.poblacion!));
  if (poblacionElegibles.lte(0)) {
    throw new Error(`La población total de los municipios elegibles de ${totales.anio} es cero`);
  }
  const datos = new Map(seleccion.map(c => [c, new Map<string, Dec>([
    ['poblacion', porCodigo.get(c)!.poblacion!], ['pobreza', porCodigo.get(c)!.nbi!],
  ])]));
  const referencias = new Map<string, Dec>([['poblacion', poblacionElegibles], ['pobreza', totales.nbiNacional]]);
  return participaciones(datos, referencias, parametros.pondAil);
}

/** Salida del mecanismo de compensación de un bienio. */
export interface ResultadoCompensacion {
  montos: Map<string, Dec>;
  compensados: string[];
  aportantes: string[];
  iteraciones: number;
  montoCompensado: Dec;
  /** Fracción del piso que fue posible garantizar (1 = compensación completa). */
  factible: Dec;
  notas: string[];
}

/**
 * Aplica la garantía del 75% del bienio anterior sobre la AIL de un bienio
 * (num. 3.1.1.2.2). Si los recursos no alcanzan, compensa la fracción factible
 * (paso 8).
 */
export function compensarBienio(
  ailSinCompensar: ReadonlyMap<string, DecLike>,
  ailBienioAnterior: ReadonlyMap<string, DecLike>,
  parametros: ParametrosSGR = VIGENTE,
): ResultadoCompensacion {
  const pisoPct = parametros.ailPisoCompensacion;
  const montos = new Map<string, Dec>([...ailSinCompensar].map(([k, v]) => [normalizarDane(k), dec(v)]));
  const anterior = new Map<string, Dec>([...ailBienioAnterior].map(([k, v]) => [normalizarDane(k), dec(v)]));

  const totalBienio = sumar(montos.values());
  if (totalBienio.lte(0)) { throw new Error('La AIL del bienio a compensar es cero o negativa'); }

  return conPrecision(PRECISION_INTERNA, () => {
    let pisos = new Map<string, Dec>([...montos.keys()].map(cod => [cod, pisoPct.times(anterior.get(cod) ?? CERO)]));

    const totalPisos = sumar(pisos.values());
    let factible: Dec = UNO;
    const notas: string[] = [];
    if (totalPisos.gt(totalBienio)) {
      factible = totalBienio.div(totalPisos);
      pisos = new Map([...pisos].map(([cod, piso]) => [cod, piso.times(factible)]));
      notas.push(
        'Los recursos de la AIL no alcanzan para garantizar el 75% a todos los beneficiarios; ' +
        `se compensa el ${factible.times(100).toFixed(4)}% del piso (num. 3.1.1.2.2, paso 8)`,
      );
    }

    const resultado = new Map(montos);
    const compensados = new Set<string>();
    let iteraciones = 0;
    let compensadoTotal = CERO;
    let convergio = false;

    // Extensión del puerto (paso 8): si los recursos no alcanzan, los pisos escalados
    // suman exactamente la AIL del bienio y la única asignación factible es el piso
    // proporcional de cada municipio. El motor Python itera hasta quedarse sin
    // aportantes y falla en este caso (ocurre con el ejercicio 2027-2036 en 2033-2034).
    if (factible.lt(UNO)) {
      for (const [cod, valor] of montos) {
        const piso = pisos.get(cod)!;
        if (valor.lt(piso)) {
          compensados.add(cod);
          compensadoTotal = compensadoTotal.plus(piso.minus(valor));
        }
        resultado.set(cod, piso);
      }
      notas.push('Con recursos insuficientes, cada municipio recibe su piso proporcional (75% del bienio anterior × fracción factible).');
      return {
        montos: resultado, compensados: [...compensados].sort(compararTexto),
        aportantes: [...resultado.keys()].filter(k => !compensados.has(k)).sort(compararTexto),
        iteraciones: 1, montoCompensado: compensadoTotal, factible, notas,
      };
    }

    for (iteraciones = 1; iteraciones <= MAX_ITERACIONES_COMPENSACION; iteraciones++) {
      const nuevos = [...resultado].filter(([cod, valor]) =>
        !compensados.has(cod) && valor.gt(0) && valor.lt(pisos.get(cod)!)).map(([cod]) => cod);
      if (!nuevos.length) {
        iteraciones -= 1;
        convergio = true;
        break;
      }
      nuevos.forEach(cod => compensados.add(cod));
      const requerido = sumar(nuevos.map(cod => pisos.get(cod)!.minus(resultado.get(cod)!)));
      nuevos.forEach(cod => resultado.set(cod, pisos.get(cod)!));
      compensadoTotal = compensadoTotal.plus(requerido);

      const aportantes = [...resultado].filter(([cod, valor]) => !compensados.has(cod) && valor.gt(0)).map(([cod]) => cod);
      const baseAportantes = sumar(aportantes.map(cod => resultado.get(cod)!));
      if (baseAportantes.lte(0)) {
        throw new Error('No quedan municipios aportantes para financiar la compensación de la AIL; revise los insumos del bienio anterior');
      }
      if (requerido.gt(baseAportantes)) {
        throw new Error(
          `La compensación requerida (${formatear(requerido.toDecimalPlaces(0))}) supera lo que ` +
          `los aportantes pueden ceder (${formatear(baseAportantes.toDecimalPlaces(0))})`,
        );
      }
      for (const cod of aportantes) {
        const actual = resultado.get(cod)!;
        resultado.set(cod, actual.minus(actual.div(baseAportantes).times(requerido)));
      }
    }
    if (!convergio) {
      throw new Error(`La compensación de la AIL no convergió en ${MAX_ITERACIONES_COMPENSACION} iteraciones`);
    }

    return {
      montos: resultado,
      compensados: [...compensados].sort(compararTexto),
      aportantes: [...resultado.keys()].filter(k => !compensados.has(k)).sort(compararTexto),
      iteraciones,
      montoCompensado: compensadoTotal,
      factible,
      notas,
    };
  });
}

/** Anualiza la AIL compensada del bienio según el peso del año en el bienio. */
export function anualizar(
  ailCompensadaBienio: ReadonlyMap<string, DecLike>,
  ailTotalAnio: DecLike,
  ailTotalBienio: DecLike,
): Map<string, Dec> {
  if (dec(ailTotalBienio).lte(0)) { throw new Error('El total de AIL del bienio debe ser positivo'); }
  return conPrecision(PRECISION_INTERNA, () => {
    const f = dec(ailTotalAnio).div(dec(ailTotalBienio));
    return new Map([...ailCompensadaBienio].map(([cod, v]) => [cod, dec(v).times(f)]));
  });
}

/**
 * Separa la destinación ambiental del resto de la AIL (num. 3.1.1.2.3): cada
 * municipio destina a ambiente la misma participación que tiene en la AIL
 * compensada; se descuenta de su monto, no se suma aparte.
 *
 * @param controlRestoTabla2 Monto AILN de la tabla 2. Extensión del puerto: el
 *   motor Python recalcula el control como Σ AIL anualizada − marca, que
 *   arrastra residuos de 10⁻¹⁵ de la anualización. Si se omite, se conserva el
 *   comportamiento Python.
 * @returns `[resto, ambiental]`, cuya suma por municipio es su AIL compensada.
 */
export function separarMarcaAmbiental(
  ailCompensada: ReadonlyMap<string, DecLike>,
  montoAilMads: DecLike,
  anio: number,
  regimen: Regimen = Regimen.APROPIACION,
  controlRestoTabla2?: Dec,
): [Distribucion, Distribucion] {
  const total = sumar([...ailCompensada.values()].map(v => dec(v)));
  if (total.lte(0)) { throw new Error('La AIL compensada del año es cero o negativa'); }
  const mads = dec(montoAilMads);

  const brutosMads = conPrecision(PRECISION_INTERNA, () =>
    new Map([...ailCompensada].map(([cod, v]) => [cod, dec(v).div(total).times(mads)])));
  const madsR = repartir(brutosMads, mads, regimen);
  const controlResto = controlRestoTabla2 ?? sumar([...ailCompensada.values()].map(v => dec(v))).minus(mads);
  const brutosResto = new Map([...ailCompensada].map(([cod, v]) => [cod, dec(v).minus(brutosMads.get(cod)!)]));
  const resto = repartir(brutosResto, controlResto, regimen);

  const dResto = new Distribucion(AILN.codigo, anio, resto, controlResto);
  const dMads = new Distribucion(AILA.codigo, anio, madsR, mads);
  dMads.notas.push('Marcación ambiental (12,68/15) × 2% del SGR, repartida según la AIL compensada definitiva · num. 3.1.1.2.3');
  return [dResto, dMads];
}


