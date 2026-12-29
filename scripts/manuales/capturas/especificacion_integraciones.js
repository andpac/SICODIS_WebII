/**
 * Capturas de los manuales técnicos de las integraciones (Bitácora y PPI).
 *   CAPTURAS_SPEC=capturas/especificacion_integraciones.js node capturas/capturar.js
 * Bitácora: instancia local (rama main, datos recientes) en BITACORA_URL.
 * PPI: producción (https://sicodis.dnp.gov.co/ppi/).
 */
const BIT = process.env.BITACORA_URL || 'http://localhost:8765/';
const PPI = 'https://sicodis.dnp.gov.co/ppi/';

const secBit = (n, alto = 1250) => ({ id: `b-sec${n}`, url: BIT, revelar: true, anotar: [], incluir: [{ sel: `#sec${n}` }], margen: 0, alto });

module.exports = [
  {
    id: 'b-hero', url: BIT, revelar: true,
    anotar: [
      { n: 1, sel: 'nav' },
      { n: 2, sel: '#bitSelect' },
      { n: 3, sel: '.kpi-g' },
    ],
    incluir: [{ sel: '#hero' }],
    margen: 24,
  },
  secBit(1), secBit(2), secBit(3), secBit(4), secBit(5), secBit(6), secBit(7), secBit(8),
  {
    id: 'p-inicio', url: PPI + '#inicio',
    anotar: [
      { n: 1, sel: '#dnpLinks' },
    ],
    incluir: [{ sel: 'body' }],
    alto: 980, margen: 0,
  },
  {
    id: 'p-visor', url: PPI + '#visor',
    anotar: [
      { n: 1, sel: '.card-filtros' },
      { n: 2, sel: '.kpi-row' },
      { n: 3, union: [{ sel: '.card-dnp', texto: 'Fuentes', min: 200 }, { sel: '.card-dnp', texto: 'Vigencias', min: 200 }] },
      { n: 4, sel: 'svg.mapa-svg', sube: '.card-dnp' },
      { n: 5, sel: 'table.tabla-dnp', idx: 0, sube: '.card-dnp' },
    ],
    incluir: [{ sel: 'body' }],
    alto: 1700, margen: 0,
  },
  { id: 'p-descargar', url: PPI + '#descargar', anotar: [], incluir: [{ sel: 'body' }], alto: 1250, margen: 0 },
  { id: 'p-iniciativas', url: PPI + '#iniciativas', anotar: [], incluir: [{ sel: 'body' }], alto: 1000, margen: 0 },
  { id: 'p-notas', url: PPI + '#notas', anotar: [], incluir: [{ sel: 'body' }], alto: 900, margen: 0 },
  { id: 'p-swagger', url: PPI + 'swagger/', anotar: [], incluir: [{ sel: 'body' }], alto: 820, margen: 0 },
];
