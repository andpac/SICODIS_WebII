/**
 * Genera los manuales de SICODIS en Word:
 *   docs/manuales/SICODIS_Manual_de_Usuario_v4.docx
 *   docs/manuales/SICODIS_Manual_Tecnico_v1.0.docx
 *
 * Uso:  node build.js [usuario|tecnico]
 */
const fs = require('fs');
const path = require('path');
const { Packer } = require('docx');
const { construirDocumento } = require('./lib/plantilla');

const SALIDA = process.env.MANUALES_SALIDA || path.resolve(__dirname, '..', '..', 'docs', 'manuales');
const cual = process.argv[2];

async function generar(nombre) {
  const cfg = require(`./contenido/${nombre}`);
  const doc = construirDocumento(cfg);
  const buffer = await Packer.toBuffer(doc);
  const destino = path.join(SALIDA, cfg.archivo);
  fs.writeFileSync(destino, buffer);
  console.log(`✔ ${path.relative(process.cwd(), destino)} (${(buffer.length / 1024).toFixed(0)} KB)`);
}

(async () => {
  fs.mkdirSync(SALIDA, { recursive: true });
  for (const n of cual ? [cual] : ['usuario', 'tecnico']) await generar(n);
})().catch((e) => { console.error(e); process.exit(1); });
