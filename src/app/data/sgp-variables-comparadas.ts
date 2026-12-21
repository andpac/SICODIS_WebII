/**
 * Configuración de la pestaña "Variables Comparadas" del Tablero comparativo SGP
 * (componente sgp-comparativa).
 *
 * Las variables llegan en el bloque `variables` de `GET sgp/ficha_comparativa_entidad`,
 * agrupadas por clave (`generales`, `salud_salud_publica`, `agua_potable_gestion_metas`, ...).
 * Este archivo define cómo se reparten esos grupos en las subpestañas, el nombre de cada
 * subgrupo y cómo formatear cada variable según su unidad.
 */

export type SeccionVariablesId = 'generales' | 'educacion' | 'salud' | 'agua' | 'proposito' | 'asignaciones';

/**
 * - entero: separador de miles, sin decimales
 * - decimal: dos decimales
 * - porcentaje: el valor ya viene en puntos porcentuales (26.67 → "26,67 %")
 * - moneda: pesos sin decimales (la unidad indica si son miles o millones)
 * - siNo: 1 → "Sí", 0 → "No"
 * - categoria: número de categoría (Ley 617/00)
 */
export type FormatoVariable = 'entero' | 'decimal' | 'porcentaje' | 'moneda' | 'siNo' | 'categoria';

export type ValorVariable = number | null;

export interface GrupoVariables {
  /** Clave del grupo en el bloque `variables` del API */
  clave: string;
  /** Subtítulo que se muestra dentro de la tabla; sin él, el grupo no lleva encabezado */
  titulo?: string;
}

export interface SeccionVariables {
  id: SeccionVariablesId;
  label: string;
  titulo: string;
  icono: string;
  grupos: GrupoVariables[];
}

/** Fila calculada que se muestra en la tabla comparativa */
export interface VariableComparada {
  id: string;
  nombre: string;
  formato: FormatoVariable;
  unidad: string | null;
  fuente: string | null;
  anterior: ValorVariable;
  actual: ValorVariable;
  /** Variación porcentual (0.0123 = 1,23 %); null cuando no aplica */
  variacion: number | null;
}

/** Subgrupo de variables dentro de una sección */
export interface GrupoVariablesComparadas {
  titulo?: string;
  variables: VariableComparada[];
}

/** Valor que el API usa para indicar que no hay dato */
export const SIN_DATO_VARIABLE = -99999;

const ICON_BASE = 'assets/img/sgp/comparativo';

export const SECCIONES_VARIABLES: SeccionVariables[] = [
  {
    id: 'generales',
    label: 'Variables Generales',
    titulo: 'Variables generales entidad territorial',
    icono: `${ICON_BASE}/generales.png`,
    grupos: [{ clave: 'generales' }]
  },
  {
    id: 'educacion',
    label: 'Educación',
    titulo: 'Variables sector educación',
    icono: `${ICON_BASE}/educacion.png`,
    grupos: [{ clave: 'educacion' }]
  },
  {
    id: 'salud',
    label: 'Salud',
    titulo: 'Variables sector salud',
    icono: `${ICON_BASE}/salud.png`,
    grupos: [
      { clave: 'salud_rs_ps_subsidio_oferta', titulo: 'Régimen subsidiado, prestación de servicios y subsidio a la oferta' },
      { clave: 'salud_salud_publica', titulo: 'Salud pública' }
    ]
  },
  {
    id: 'agua',
    label: 'Agua Potable',
    titulo: 'Variables sector agua potable',
    icono: `${ICON_BASE}/agua-potable.png`,
    grupos: [
      { clave: 'agua_potable', titulo: 'Coberturas' },
      { clave: 'agua_potable_indicador_presupuestal_fiscal', titulo: 'Indicador presupuestal y fiscal' },
      { clave: 'agua_potable_gestion_sectorial', titulo: 'Gestión sectorial' },
      { clave: 'agua_potable_gestion_metas', titulo: 'Gestión de metas' },
      { clave: 'agua_potable_eficiencia_recursos', titulo: 'Eficiencia en el uso de los recursos' },
      { clave: 'agua_potable_municipios_menor_25000', titulo: 'Municipios con menos de 25.000 habitantes' }
    ]
  },
  {
    id: 'proposito',
    label: 'Propósito General',
    titulo: 'Variables propósito general',
    icono: `${ICON_BASE}/proposito.png`,
    grupos: [
      { clave: 'proposito_general_eficiencia_fiscal', titulo: 'Eficiencia fiscal' },
      { clave: 'proposito_general_eficiencia_administrativa', titulo: 'Eficiencia administrativa' }
    ]
  },
  {
    id: 'asignaciones',
    label: 'Asignaciones Especiales',
    titulo: 'Variables asignaciones especiales',
    icono: `${ICON_BASE}/asignaciones-especiales.png`,
    grupos: [{ clave: 'asignaciones_especiales' }]
  }
];

/**
 * Formato por `IdInterno`, para cuando el API no trae la unidad (llega null si la
 * entidad 1 no tiene dato). Corresponde a las unidades publicadas en la vigencia 2025.
 */
const FORMATO_POR_ID: Record<string, FormatoVariable> = {
  '1.1': 'entero', '1.2': 'entero', '1.3': 'entero', '1.4': 'entero', '1.5': 'porcentaje',
  '1.6': 'categoria', '1.7': 'decimal', '1.8': 'decimal',
  '2.1': 'siNo', '2.2': 'entero', '2.3': 'entero', '2.4': 'porcentaje',
  '3.1': 'siNo', '3.2': 'entero', '3.3': 'porcentaje', '3.4': 'entero', '3.5': 'porcentaje',
  '4.1': 'porcentaje', '4.2': 'porcentaje',
  '5.1': 'siNo', '5.2': 'moneda', '5.3': 'moneda', '5.4': 'porcentaje',
  '5.5': 'siNo', '5.6': 'siNo', '5.7': 'porcentaje', '5.8': 'moneda', '5.9': 'moneda',
  '5.10': 'porcentaje', '5.11': 'porcentaje', '5.12': 'porcentaje', '5.13': 'siNo',
  '6.1': 'entero', '6.2': 'moneda'
};

/** Decodifica entidades HTML que trae el API (p. ej. "Categor&#237;a") y limpia espacios */
export function limpiarTextoVariable(texto: string | null | undefined): string | null {
  if (!texto) return null;
  const limpio = texto
    .replace(/&#(\d+);/g, (_, codigo) => String.fromCharCode(parseInt(codigo, 10)))
    .replace(/&#x([0-9a-f]+);/gi, (_, codigo) => String.fromCharCode(parseInt(codigo, 16)))
    .replace(/&amp;/g, '&')
    .trim();
  return limpio || null;
}

/** Determina el formato a partir de la unidad del API, o del `IdInterno` si no hay unidad */
export function formatoVariable(unidad: string | null, idInterno: string): FormatoVariable {
  const u = (unidad ?? '').toLowerCase();
  if (u.includes('si/no')) return 'siNo';
  if (u.includes('%')) return 'porcentaje';
  if (u.includes('pesos')) return 'moneda';
  if (u.includes('individuos')) return 'entero';
  if (u.includes('categor')) return 'categoria';
  if (u.includes('km')) return 'decimal';
  return FORMATO_POR_ID[idInterno.trim()] ?? 'decimal';
}
