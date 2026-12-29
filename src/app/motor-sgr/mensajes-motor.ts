/**
 * Contrato de mensajes entre la aplicación y el Web Worker del motor.
 * Vive aparte del worker para que importarlo no arrastre el código del worker
 * al bundle principal.
 */

import { InsumoNormalizado } from './insumos';
import { ResultadoSerializado } from './serializacion';

export interface SolicitudMotor {
  tipo: 'ejecutar';
  insumos: InsumoNormalizado[];
  anioInicial: number;
}

export type RespuestaMotor =
  | { tipo: 'progreso'; paso: string; porcentaje: number }
  | { tipo: 'resultado'; resultado: ResultadoSerializado }
  | { tipo: 'error'; mensaje: string };
