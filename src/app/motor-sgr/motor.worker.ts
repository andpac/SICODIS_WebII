/// <reference lib="webworker" />

/**
 * Web Worker del motor de distribución del SGR.
 *
 * Una corrida decenal de tamaño real (≈1.100 municipios × 10 años) toma varios
 * segundos de aritmética decimal a 40 dígitos; ejecutarla aquí evita congelar
 * la interfaz. Recibe los insumos normalizados, construye la entrada del motor,
 * ejecuta la corrida e informa el avance.
 */

import { ejecutarCorrida } from './corrida';
import { prepararCorrida } from './insumos';
import { RespuestaMotor, SolicitudMotor } from './mensajes-motor';
import { serializarResultado } from './serializacion';

addEventListener('message', ({ data }: MessageEvent<SolicitudMotor>) => {
  const enviar = (r: RespuestaMotor) => postMessage(r);
  try {
    enviar({ tipo: 'progreso', paso: 'Preparando insumos', porcentaje: 0 });
    const { insumos, avisos } = prepararCorrida(data.insumos, data.anioInicial);
    const resultado = ejecutarCorrida(insumos, {
      onProgreso: (paso, porcentaje) => enviar({ tipo: 'progreso', paso, porcentaje }),
    });
    enviar({ tipo: 'resultado', resultado: serializarResultado(resultado, avisos) });
  } catch (e) {
    enviar({ tipo: 'error', mensaje: (e as Error).message ?? String(e) });
  }
});
