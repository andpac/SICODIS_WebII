/**
 * Motor mínimo de diagramas: compone SVG con cajas, grupos y flechas, y lo
 * exporta a PNG con Chrome (playwright-core). Paleta y tipografía de los manuales.
 *
 *   const d = new Diagrama(1600, 900);
 *   const a = d.caja(40, 40, 300, 120, { titulo: 'Navegador', lineas: ['HTML + JS'] });
 *   const b = d.caja(500, 40, 300, 120, { titulo: 'API', color: 'acento' });
 *   d.flecha(a, b, { texto: 'HTTPS' });
 *   await exportarPng([{ id: 'd-ejemplo', svg: d.svg() }]);
 */
const fs = require('fs');
const path = require('path');

const COLORES = {
  ancla: { borde: '#015787', fondo: '#E6F0F6', titulo: '#015787' },
  acento: { borde: '#02ACBC', fondo: '#E3F6F8', titulo: '#016F7A' },
  ambar: { borde: '#E0A800', fondo: '#FFF6DA', titulo: '#7A5A00' },
  rojo: { borde: '#CB0023', fondo: '#FBE6EA', titulo: '#8F001A' },
  verde: { borde: '#2E8B57', fondo: '#EAF6F1', titulo: '#1F5F3B' },
  gris: { borde: '#94A3B8', fondo: '#F4F6F8', titulo: '#334155' },
  morado: { borde: '#7B4FB3', fondo: '#F2ECFA', titulo: '#4C2C7A' },
  tinta: { borde: '#182430', fondo: '#FFFFFF', titulo: '#182430' },
};

const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

class Diagrama {
  constructor(ancho, alto, opciones = {}) {
    this.ancho = ancho;
    this.alto = alto;
    this.capas = { fondo: [], grupos: [], flechas: [], cajas: [], textos: [] };
    this.titulo = opciones.titulo;
  }

  /** Contenedor con etiqueta (zona, servidor, sistema). */
  grupo(x, y, w, h, etiqueta, color = 'gris', opciones = {}) {
    const c = COLORES[color] || COLORES.gris;
    const dash = opciones.discontinuo ? ' stroke-dasharray="10 7"' : '';
    this.capas.grupos.push(
      `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="18" fill="${opciones.relleno || '#FFFFFF'}" fill-opacity="${opciones.opacidad ?? 1}" stroke="${c.borde}" stroke-width="2.5"${dash}/>`,
      `<rect x="${x + 18}" y="${y - 16}" width="${Math.max(120, etiqueta.length * 11 + 34)}" height="32" rx="16" fill="${c.borde}"/>`,
      `<text x="${x + 33}" y="${y + 6}" class="etiq">${esc(etiqueta)}</text>`,
    );
    return { x, y, w, h };
  }

  /**
   * Caja con título, líneas de detalle y (opcional) insignia.
   * opciones: { titulo, lineas[], color, insignia, mono (líneas en monoespaciada) }
   */
  caja(x, y, w, h, opciones = {}) {
    const c = COLORES[opciones.color] || COLORES.ancla;
    const partes = [
      `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="${c.fondo}" stroke="${c.borde}" stroke-width="2.2"/>`,
      `<rect x="${x}" y="${y}" width="8" height="${h}" rx="4" fill="${c.borde}"/>`,
    ];
    let ty = y + 34;
    if (opciones.insignia) {
      partes.push(`<rect x="${x + w - 96}" y="${y + 12}" width="84" height="24" rx="12" fill="#FFFFFF" stroke="${c.borde}" stroke-width="1.5"/>`,
        `<text x="${x + w - 54}" y="${y + 29}" class="insig" text-anchor="middle" fill="${c.titulo}">${esc(opciones.insignia)}</text>`);
    }
    if (opciones.titulo) {
      partes.push(`<text x="${x + 24}" y="${ty}" class="tit" fill="${c.titulo}">${esc(opciones.titulo)}</text>`);
      ty += 30;
    }
    (opciones.lineas || []).forEach((l) => {
      partes.push(`<text x="${x + 24}" y="${ty}" class="${opciones.mono ? 'mono' : 'lin'}">${esc(l)}</text>`);
      ty += opciones.mono ? 25 : 27;
    });
    this.capas.cajas.push(partes.join(''));
    return { x, y, w, h };
  }

  /** Texto libre. */
  texto(x, y, t, opciones = {}) {
    const cls = opciones.clase || 'lin';
    const anchor = opciones.centrado ? ' text-anchor="middle"' : '';
    const fill = opciones.color ? ` fill="${opciones.color}"` : '';
    this.capas.textos.push(`<text x="${x}" y="${y}" class="${cls}"${anchor}${fill}>${esc(t)}</text>`);
  }

  /** Círculo numerado (para pasos de una secuencia). */
  numero(x, y, n, color = 'acento') {
    const c = COLORES[color] || COLORES.acento;
    this.capas.textos.push(`<circle cx="${x}" cy="${y}" r="17" fill="${c.borde}"/><text x="${x}" y="${y + 6}" class="num" text-anchor="middle">${n}</text>`);
  }

  /** Punto de anclaje de una caja en un lado: 't', 'b', 'l', 'r' (+ desplazamiento 0..1). */
  static ancla(r, lado, f = 0.5) {
    if (lado === 't') return [r.x + r.w * f, r.y];
    if (lado === 'b') return [r.x + r.w * f, r.y + r.h];
    if (lado === 'l') return [r.x, r.y + r.h * f];
    return [r.x + r.w, r.y + r.h * f];
  }

  /**
   * Flecha entre dos cajas (o puntos [x,y]).
   * opciones: { de: 'r', a: 'l', fde, fa, texto, color, discontinuo, codo ('h'|'v'), doble }
   */
  flecha(desde, hasta, opciones = {}) {
    const color = (COLORES[opciones.color] || COLORES.tinta).borde;
    const elegir = (r, otro, lado, f) => {
      if (Array.isArray(r)) return r;
      if (lado) return Diagrama.ancla(r, lado, f);
      const cx = r.x + r.w / 2; const cy = r.y + r.h / 2;
      const ox = Array.isArray(otro) ? otro[0] : otro.x + otro.w / 2;
      const oy = Array.isArray(otro) ? otro[1] : otro.y + otro.h / 2;
      const dx = ox - cx; const dy = oy - cy;
      if (Math.abs(dx) / r.w > Math.abs(dy) / r.h) return Diagrama.ancla(r, dx > 0 ? 'r' : 'l', f ?? 0.5);
      return Diagrama.ancla(r, dy > 0 ? 'b' : 't', f ?? 0.5);
    };
    const p1 = elegir(desde, hasta, opciones.de, opciones.fde);
    const p2 = elegir(hasta, desde, opciones.a, opciones.fa);
    let d;
    let medio;
    if (opciones.codo === 'h') {
      const mx = (p1[0] + p2[0]) / 2;
      d = `M${p1[0]},${p1[1]} L${mx},${p1[1]} L${mx},${p2[1]} L${p2[0]},${p2[1]}`;
      medio = [mx, (p1[1] + p2[1]) / 2];
    } else if (opciones.codo === 'v') {
      const my = (p1[1] + p2[1]) / 2;
      d = `M${p1[0]},${p1[1]} L${p1[0]},${my} L${p2[0]},${my} L${p2[0]},${p2[1]}`;
      medio = [(p1[0] + p2[0]) / 2, my];
    } else {
      d = `M${p1[0]},${p1[1]} L${p2[0]},${p2[1]}`;
      medio = [(p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2];
    }
    const dash = opciones.discontinuo ? ' stroke-dasharray="9 7"' : '';
    const ini = opciones.doble ? ` marker-start="url(#m-${color.slice(1)})"` : '';
    this.capas.flechas.push(`<path d="${d}" fill="none" stroke="${color}" stroke-width="2.6"${dash} marker-end="url(#m-${color.slice(1)})"${ini}/>`);
    if (opciones.texto) {
      const lineas = String(opciones.texto).split('\n');
      const w = Math.max(...lineas.map((l) => l.length)) * 9.4 + 24;
      const h = lineas.length * 22 + 10;
      const [tx, ty] = [medio[0] + (opciones.dx || 0), medio[1] + (opciones.dy || 0)];
      this.capas.textos.push(`<rect x="${tx - w / 2}" y="${ty - h / 2}" width="${w}" height="${h}" rx="8" fill="#FFFFFF" stroke="${color}" stroke-width="1.2"/>`);
      lineas.forEach((l, i) => this.capas.textos.push(`<text x="${tx}" y="${ty - h / 2 + 22 + i * 22}" class="flt" text-anchor="middle">${esc(l)}</text>`));
    }
  }

  svg() {
    const colores = [...new Set(Object.values(COLORES).map((c) => c.borde))];
    const marcadores = colores.map((c) => `<marker id="m-${c.slice(1)}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="${c}"/></marker>`).join('');
    const tit = this.titulo ? `<text x="30" y="44" class="titd">${esc(this.titulo)}</text>` : '';
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${this.ancho}" height="${this.alto}" viewBox="0 0 ${this.ancho} ${this.alto}">
<defs>${marcadores}</defs>
<rect width="100%" height="100%" fill="#FFFFFF"/>
${tit}
${this.capas.fondo.join('\n')}
${this.capas.grupos.join('\n')}
${this.capas.flechas.join('\n')}
${this.capas.cajas.join('\n')}
${this.capas.textos.join('\n')}
</svg>`;
  }
}

/** Exporta diagramas a PNG (2x) en docs/manuales/assets/capturas/. */
async function exportarPng(lista, destino) {
  const { chromium } = require('playwright-core');
  const assets = path.resolve(__dirname, '..', '..', '..', 'docs', 'manuales', 'assets');
  const salida = destino || path.join(assets, 'capturas');
  const fuente = (f) => 'file:///' + path.join(assets, f).replace(/\\/g, '/');
  const css = `
    @font-face { font-family: 'Poppins'; src: url('${fuente('Poppins-regular.ttf')}'); font-weight: 400; }
    @font-face { font-family: 'Poppins'; src: url('${fuente('Poppins-semibold.ttf')}'); font-weight: 600; }
    body { margin: 0; }
    text { font-family: 'Poppins', 'Segoe UI', Arial, sans-serif; }
    .titd { font-size: 30px; font-weight: 600; fill: #015787; }
    .tit { font-size: 23px; font-weight: 600; }
    .lin { font-size: 19px; fill: #3A3A3A; }
    .mono { font-family: Consolas, 'Courier New', monospace !important; font-size: 17px; fill: #182430; }
    .etiq { font-size: 17px; font-weight: 600; fill: #FFFFFF; letter-spacing: .3px; }
    .flt { font-size: 16px; fill: #182430; }
    .insig { font-size: 13px; font-weight: 600; }
    .num { font-size: 17px; font-weight: 600; fill: #FFFFFF; }
    .nota { font-size: 15px; fill: #6B7280; font-style: italic; }
  `;
  const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
  const page = await browser.newPage({ deviceScaleFactor: 2 });
  for (const { id, svg } of lista) {
    const ancho = Number(/width="(\d+)"/.exec(svg)[1]);
    const alto = Number(/height="(\d+)"/.exec(svg)[1]);
    await page.setViewportSize({ width: ancho, height: alto });
    await page.setContent(`<html><head><style>${css}</style></head><body>${svg}</body></html>`);
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(150);
    const archivo = path.join(salida, `${id}.png`);
    await page.screenshot({ path: archivo, clip: { x: 0, y: 0, width: ancho, height: alto } });
    console.log(`✔ ${id} (${ancho}×${alto})`);
  }
  await browser.close();
}

module.exports = { Diagrama, exportarPng, COLORES };
