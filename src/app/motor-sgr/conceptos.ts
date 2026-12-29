/**
 * Taxonomía oficial de conceptos del SGR y códigos del SPGR.
 *
 * Puerto de `sgr/conceptos.py`. La jerarquía y los nombres reproducen la hoja
 * «Asignaciones x Año» de la plantilla de distribución de la SDRT; los códigos
 * de cuatro letras son los del cargue en el SPGR.
 */

export type ConceptoGasto = 'INVERSION' | 'AHORRO' | 'OTROS';

export type TipoBeneficiario =
  | 'departamento' | 'municipio' | 'distrito' | 'region'
  | 'grupo_etnico' | 'car' | 'bolsa' | 'especial';

export interface Concepto {
  /** Código del SPGR (4 letras) o identificador interno de un agregado. */
  readonly codigo: string;
  /** Nombre tal como aparece en la comunicación al MHCP. */
  readonly nombre: string;
  readonly gasto: ConceptoGasto;
  readonly padre: string | null;
  readonly distribuyePorBeneficiario: boolean;
  /** Renglón con marcación presupuestal ambiental. */
  readonly marcaAmbiental: boolean;
  /** Entidad que determina la distribución por beneficiario. */
  readonly responsable: string;
}

function c(
  codigo: string, nombre: string, gasto: ConceptoGasto,
  opciones: Partial<Pick<Concepto, 'padre' | 'distribuyePorBeneficiario' | 'marcaAmbiental' | 'responsable'>> = {},
): Concepto {
  return {
    codigo, nombre, gasto,
    padre: opciones.padre ?? null,
    distribuyePorBeneficiario: opciones.distribuyePorBeneficiario ?? true,
    marcaAmbiental: opciones.marcaAmbiental ?? false,
    responsable: opciones.responsable ?? 'DNP',
  };
}

const NO = { distribuyePorBeneficiario: false };

// --- INVERSIÓN --------------------------------------------------------------
export const INVERSION = c('INVERSION', 'INVERSION', 'INVERSION', NO);
export const APAZ = c('APAZ', 'ASIGNACION PARA LA PAZ (AP)', 'INVERSION', { padre: 'INVERSION', ...NO, responsable: 'OCAD Paz' });
export const AD = c('AD', 'ASIGNACIONES DIRECTAS (DIR)', 'INVERSION', { padre: 'INVERSION', responsable: 'ANH/ANM' });
export const ADIR = c('ADIR', 'Asignaciones Directas 20%', 'INVERSION', { padre: 'AD', responsable: 'ANH/ANM' });
export const ADAN = c('ADAN', 'Asignaciones Directas 5% Anticipadas', 'INVERSION', { padre: 'AD', responsable: 'ANH/ANM' });
export const AIR = c('AIR', 'ASIGNACIÓN PARA INVERSIÓN REGIONAL (AIR)', 'INVERSION', { padre: 'INVERSION' });
export const AIRD = c('AIRD', 'Asignación para la Inversión Regional - Departamentos', 'INVERSION', { padre: 'AIR' });
export const AIRR = c('AIRR', 'Asignación para la Inversión Regional - Regiones', 'INVERSION', { padre: 'AIR' });
export const AIL = c('AIL', 'ASIGNACIÓN PARA INVERSIÓN LOCAL (AIL)', 'INVERSION', { padre: 'INVERSION' });
export const AILP = c('AILP', 'Municipios más pobres', 'INVERSION', { padre: 'AIL' });
export const AILN = c('AILN', 'Asignación para la Inversión Local según NBI y cuarta, quinta y sexta categoría', 'INVERSION', { padre: 'AILP' });
export const AILA = c('AILA', 'Asignación para la Inversión Local - Ambiente y Desarrollo Sostenible', 'INVERSION', { padre: 'AILP', marcaAmbiental: true });
export const AILE = c('AILE', 'Comunidades Étnicas', 'INVERSION', { padre: 'AIL' });
export const AILI = c('AILI', 'Pueblos y Comunidades Indígenas', 'INVERSION', { padre: 'AILE', ...NO });
export const AILIA = c('AILIA', 'Pueblos y Comunidades Indígenas - Ambiente y Desarrollo Sostenible', 'INVERSION', { padre: 'AILE', ...NO, marcaAmbiental: true });
export const AILNA = c('AILNR', 'Comunidades NARP', 'INVERSION', { padre: 'AILE', ...NO });
export const AILNAA = c('AILNRA', 'Comunidades NARP - Ambiente y Desarrollo Sostenible', 'INVERSION', { padre: 'AILE', ...NO, marcaAmbiental: true });
export const AILR = c('AILRR', 'Pueblo Rrom o Gitano', 'INVERSION', { padre: 'AILE', ...NO });
export const AILRA = c('AILRRA', 'Pueblo Rrom o Gitano - Ambiente y Desarrollo Sostenible', 'INVERSION', { padre: 'AILE', ...NO, marcaAmbiental: true });
export const ACTI_T = c('ACTIT', 'ASIGNACIÓN PARA CIENCIA, TECNOLOGÍA E INNOVACIÓN (ACTI)', 'INVERSION', { padre: 'INVERSION', ...NO });
export const ACTI = c('ACTI', 'Asignación para la Ciencia, Tecnología e Innovación - Convocatorias', 'INVERSION', { padre: 'ACTIT', ...NO, responsable: 'MinCiencias/DNP' });
export const CTIA = c('CTIA', 'Asignación para la Ciencia, Tecnología e Innovación - Ambiente y Desarrollo Sostenible', 'INVERSION', { padre: 'ACTIT', ...NO, marcaAmbiental: true, responsable: 'MinCiencias/MinAmbiente/DNP' });
export const AAMB = c('AAMB', 'ASIGNACIÓN AMBIENTAL (AMB)', 'INVERSION', { padre: 'INVERSION', ...NO, responsable: 'MinAmbiente/DNP' });
export const CMAG = c('CMAG', 'MUNICIPIOS RÍO MAGDALENA Y CANAL DIQUE', 'INVERSION', { padre: 'INVERSION', ...NO, responsable: 'Cormagdalena' });

// --- AHORRO -----------------------------------------------------------------
export const AHORRO = c('AHORRO', 'AHORRO', 'AHORRO', NO);
export const AFAE = c('AFAE', 'Fondo de Ahorro y Estabilización (FAE)', 'AHORRO', { padre: 'AHORRO' });
export const FNPT = c('FNPT', 'Fondo Ahorro Pensional Territorial (FONPET)', 'AHORRO', { padre: 'AHORRO' });

// --- ADMINISTRACIÓN ---------------------------------------------------------
export const OTROS = c('OTROS', 'OTROS', 'OTROS', NO);
export const FUNC = c('FUNC', 'FUNCIONAMIENTO, OPERATIVIDAD Y FISCALIZACIÓN', 'OTROS', { padre: 'OTROS', ...NO, responsable: 'Comisión Rectora/MME' });
export const SSEC = c('SSEC', 'SISTEMA DE SEGUIMIENTO, CONTROL Y EVALUACIÓN', 'OTROS', { padre: 'OTROS' });
export const SSEC_CGR = c('SSECCGR', 'Contraloría', 'OTROS', { padre: 'SSEC' });
export const SSEC_PGN = c('SSECPGN', 'Procuraduría', 'OTROS', { padre: 'SSEC' });
export const SSEC_DNP = c('SSECDNP', 'DNP', 'OTROS', { padre: 'SSEC' });

export const TAXONOMIA: readonly Concepto[] = [
  INVERSION, APAZ, AD, ADIR, ADAN, AIR, AIRD, AIRR,
  AIL, AILP, AILN, AILA, AILE, AILI, AILIA, AILNA, AILNAA, AILR, AILRA,
  ACTI_T, ACTI, CTIA, AAMB, CMAG,
  AHORRO, AFAE, FNPT,
  OTROS, FUNC, SSEC, SSEC_CGR, SSEC_PGN, SSEC_DNP,
];

export const POR_CODIGO: ReadonlyMap<string, Concepto> = new Map(TAXONOMIA.map(x => [x.codigo, x]));

/** Conceptos que no son agregados de otros: los que llevan cifra propia. */
export function hojas(): Concepto[] {
  const padres = new Set(TAXONOMIA.filter(x => x.padre).map(x => x.padre));
  return TAXONOMIA.filter(x => !padres.has(x.codigo));
}

/** Conceptos cuyo padre es `codigo`. */
export function hijos(codigo: string): Concepto[] {
  return TAXONOMIA.filter(x => x.padre === codigo);
}

/** Profundidad del concepto en la taxonomía (0 = raíz). */
export function nivel(codigo: string): number {
  let n = 0;
  let padre = POR_CODIGO.get(codigo)?.padre ?? null;
  while (padre) {
    n++;
    padre = POR_CODIGO.get(padre)?.padre ?? null;
  }
  return n;
}
