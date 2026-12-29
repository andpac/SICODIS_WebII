/**
 * Toma las capturas anotadas del Manual de Usuario y las guarda en docs/manuales/assets/capturas/.
 *   node capturas/capturar.js            (todas)
 *   node capturas/capturar.js u-sgp      (solo las que empiezan por el prefijo)
 * Requiere la app corriendo (npm start) en SICODIS_URL (por defecto http://localhost:4200).
 */
const fs = require('fs');
const path = require('path');
const { BASE, abrirNavegador, esperarCarga, cerrarEmergentes } = require('./comun');
const especificacion = require(process.env.CAPTURAS_SPEC ? path.resolve(process.env.CAPTURAS_SPEC) : './especificacion');

const DESTINO = path.resolve(__dirname, '..', '..', '..', 'docs', 'manuales', 'assets', 'capturas');
const VERDE = '#2E8B57';

const h = {
  esperar: (page, ms = 1500) => esperarCarga(page, ms),
  /** Elige una opción de un p-select (índice dentro del panel de filtros). */
  async elegir(page, idx, texto) {
    let selects = page.locator('.filters-panel p-select, .filters-panel p-dropdown, .filters-section p-select');
    if ((await selects.count()) <= idx) selects = page.locator('p-select, p-dropdown');
    await selects.nth(idx).click();
    await page.waitForTimeout(400);
    const filtro = page.locator('.p-select-filter, .p-dropdown-filter').first();
    if (await filtro.isVisible().catch(() => false)) await filtro.fill(texto);
    else await page.keyboard.type(texto, { delay: 60 });
    const patron = new RegExp(texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').split('').map((c) => (/[aeiou]/i.test(c) ? `[${c}${{ a: 'á', e: 'é', i: 'í', o: 'ó', u: 'ú' }[c.toLowerCase()]}]` : c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))).join(''), 'i');
    const opcion = page.locator('li[role=option], .p-select-option, .p-dropdown-item').filter({ hasText: patron }).first();
    await opcion.waitFor({ state: 'visible', timeout: 15000 });
    await opcion.click();
    await esperarCarga(page, 1500);
  },
  /**
   * Manipula una gráfica Chart.js como lo haría el usuario: oculta series (clic en la leyenda)
   * y activa el valor emergente de un punto. Guarda en window.__leyenda / window.__tooltip
   * los rectángulos (coordenadas de documento) para poder numerarlos.
   */
  async grafica(page, idxCanvas, { ocultar = [], solo = null, tooltip = null } = {}) {
    const ok = await page.evaluate(({ idxCanvas, ocultar, solo, tooltip }) => {
      const canvas = [...document.querySelectorAll('canvas')].filter((c) => c.offsetWidth > 0)[idxCanvas];
      if (!canvas || !window.ng) return 'sin canvas o sin ng';
      let chart = null;
      for (let el = canvas; el && !chart; el = el.parentElement) {
        const comp = window.ng.getComponent(el);
        if (!comp) continue;
        for (const v of Object.values(comp)) {
          for (const x of (Array.isArray(v) ? v : [v])) {
            if (x && x.canvas === canvas && x.data && x.legend) { chart = x; break; }
          }
          if (chart) break;
        }
      }
      if (!chart) return 'sin instancia de Chart';
      const norm = (t) => String(t || '').toLowerCase();
      chart.data.datasets.forEach((d, i) => {
        const etiqueta = norm(d.label);
        const ocultarla = solo ? !solo.some((s) => etiqueta.includes(norm(s))) : ocultar.some((s) => etiqueta.includes(norm(s)));
        if (ocultarla) chart.setDatasetVisibility(i, false);
      });
      chart.update('none');
      const base = canvas.getBoundingClientRect();
      const ox = base.left + scrollX; const oy = base.top + scrollY;
      const lg = chart.legend;
      window.__leyenda = { x: ox + lg.left, y: oy + lg.top, w: lg.width, h: lg.height };
      if (tooltip) {
        const di = chart.data.datasets.findIndex((d, i) => chart.isDatasetVisible(i) && norm(d.label).includes(norm(tooltip.serie)));
        const meta = chart.getDatasetMeta(di);
        const idx = tooltip.indice < 0 ? meta.data.length + tooltip.indice : tooltip.indice;
        const pt = meta.data[idx];
        const yMedio = pt.base !== undefined ? (pt.y + pt.base) / 2 : pt.y;
        window.__punto = { x: base.left + pt.x, y: base.top + yMedio };
        window.__chartTooltip = chart;
      }
      return 'ok';
    }, { idxCanvas, ocultar, solo, tooltip });
    if (ok !== 'ok') console.warn(`   ⚠ grafica(): ${ok}`);
    if (tooltip) {
      const p = await page.evaluate(() => window.__punto);
      if (p) {
        await page.mouse.move(p.x, p.y);
        await page.waitForTimeout(700);
        await page.evaluate(() => {
          const c = window.__chartTooltip; const tt = c.tooltip; const b = c.canvas.getBoundingClientRect();
          window.__tooltip = tt && tt.opacity > 0 ? { x: b.left + scrollX + tt.x, y: b.top + scrollY + tt.y, w: tt.width, h: tt.height } : null;
        });
      }
    }
    await page.waitForTimeout(400);
  },
  async clic(page, texto) {
    const b = page.locator('button, [role=tab], a.p-button').filter({ hasText: texto }).first();
    await b.click({ timeout: 10000 }).catch((e) => console.warn(`   ⚠ no se pudo hacer clic en «${texto}»: ${e.message.split('\n')[0]}`));
    await esperarCarga(page, 1800);
  },
};

/** Se ejecuta en el navegador: resuelve una especificación a un rectángulo en coordenadas de documento. */
function resolverEnPagina(spec) {
  const visible = (el) => { const r = el.getBoundingClientRect(); return r.width > 2 && r.height > 2; };
  const rect = (el) => { const r = el.getBoundingClientRect(); return { x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height }; };
  const unir = (rs) => {
    const v = rs.filter(Boolean);
    if (!v.length) return null;
    const x1 = Math.min(...v.map((r) => r.x)); const y1 = Math.min(...v.map((r) => r.y));
    const x2 = Math.max(...v.map((r) => r.x + r.w)); const y2 = Math.max(...v.map((r) => r.y + r.h));
    return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
  };
  function uno(s) {
    if (s.union) return unir(s.union.map(uno));
    if (s.global) { const g = window[s.global]; return g ? { ...g } : null; }
    if (s.notas) {
      const rotulos = [...document.querySelectorAll('h1,h2,h3,h4,h5,h6,strong,b,p,span,div,label')]
        .filter((e) => visible(e) && /^\s*notas?\s*:?\s*$/i.test(e.innerText || ''));
      const r0 = rotulos[s.idx === -1 ? rotulos.length - 1 : 0];
      if (!r0) return null;
      let e = r0;
      while (e.parentElement && (e.getBoundingClientRect().height < 45 || e.getBoundingClientRect().width < 400)) e = e.parentElement;
      return rect(e);
    }
    let c = [...document.querySelectorAll(s.sel)].filter(visible);
    const norm = (t) => (t || '').toLowerCase();
    if (s.texto) c = c.filter((el) => norm(el.innerText).includes(norm(s.texto)));
    if (s.excluye) c = c.filter((el) => !norm(el.innerText).includes(norm(s.excluye)));
    if (!c.length) return null;
    let el;
    if (s.texto && s.idx === undefined) {
      const min = s.min ?? (/button|tab/.test(s.sel) ? 8 : 50);
      const cand = c.filter((e) => e.getBoundingClientRect().height >= min);
      el = (cand.length ? cand : c).sort((a, b) => (a.offsetWidth * a.offsetHeight) - (b.offsetWidth * b.offsetHeight))[0];
    } else {
      const i = s.idx ?? 0;
      el = c[i < 0 ? c.length + i : i];
    }
    if (!el) return null;
    if (s.sube) el = el.closest(s.sube) || el;
    let r = rect(el);
    if (s.recorte === 'izq' || s.recorte === 'der') {
      // Divide un bloque de dos columnas: busca los hijos a izquierda/derecha.
      const hijos = [...el.querySelectorAll('*')].filter((e) => visible(e) && e.getBoundingClientRect().width > r.w * 0.35 && e.getBoundingClientRect().width < r.w * 0.6);
      const lado = hijos.filter((e) => (s.recorte === 'izq' ? rect(e).x < r.x + r.w / 2 : rect(e).x >= r.x + r.w / 2));
      if (lado.length) r = unir(lado.map(rect).filter((q) => q.h > 100)) || r;
    }
    return r;
  }
  return uno(spec);
}

/** Dibuja recuadros y números (estilo v3) sobre la página. */
async function anotar(page, cajas) {
  await page.evaluate(({ cajas, verde }) => {
    document.getElementById('__anot')?.remove();
    const capa = document.createElement('div');
    capa.id = '__anot';
    Object.assign(capa.style, { position: 'absolute', left: '0', top: '0', width: '0', height: '0', zIndex: '2147483646', pointerEvents: 'none' });
    document.body.appendChild(capa);
    cajas.forEach(({ n, r }) => {
      const pad = 5;
      const marco = document.createElement('div');
      Object.assign(marco.style, {
        position: 'absolute', left: `${r.x - pad}px`, top: `${r.y - pad}px`, width: `${r.w + pad * 2}px`, height: `${r.h + pad * 2}px`,
        border: `3px solid ${verde}`, borderRadius: '10px', boxSizing: 'border-box', boxShadow: '0 0 0 2px rgba(255,255,255,.7)',
      });
      const num = document.createElement('div');
      num.textContent = n;
      const bx = Math.max(r.x - pad - 16, 2);
      Object.assign(num.style, {
        position: 'absolute', left: `${bx}px`, top: `${r.y - pad - 16}px`, width: '32px', height: '32px', borderRadius: '50%',
        background: verde, color: '#fff', font: '700 18px/32px Poppins, Arial, sans-serif', textAlign: 'center',
        boxShadow: '0 2px 6px rgba(0,0,0,.35)', border: '2px solid #fff',
      });
      capa.appendChild(marco);
      capa.appendChild(num);
    });
  }, { cajas, verde: VERDE });
}

async function capturar(context, cap) {
  const page = await context.newPage();
  if (cap.altoVentana) await page.setViewportSize({ width: 1440, height: cap.altoVentana });
  try {
    await page.goto(cap.url || `${BASE}/${cap.ruta}`, { waitUntil: 'domcontentloaded' });
    await esperarCarga(page, 2500);
    // Esperar a que desaparezcan los «Cargando…»
    await page.waitForFunction(() => !/Cargando información|Cargando datos/i.test(document.body.innerText), null, { timeout: 90000 }).catch(() => {});
    if (cap.esperaSel) await page.locator(cap.esperaSel).first().waitFor({ state: 'visible', timeout: 90000 }).catch(() => console.warn(`   ⚠ ${cap.id}: no apareció ${cap.esperaSel}`));
    if (cap.banner) {
      await page.locator('.p-dialog').first().waitFor({ state: 'visible', timeout: 15000 }).catch(() => console.warn('   ⚠ el banner no apareció'));
      await page.waitForTimeout(1500);
    } else {
      await cerrarEmergentes(page);
    }
    if (cap.revelar) {
      // Recorre la página para disparar las animaciones de aparición (IntersectionObserver).
      const alto = await page.evaluate(() => document.documentElement.scrollHeight);
      for (let y = 0; y < alto; y += 500) { await page.evaluate((y) => window.scrollTo(0, y), y); await page.waitForTimeout(250); }
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.waitForTimeout(1200);
    }
    if (cap.prep) await cap.prep(page, h);
    await page.waitForTimeout(1200); // animaciones de gráficas

    const cajas = [];
    for (const a of cap.anotar) {
      const r = await page.evaluate(resolverEnPagina, a);
      if (!r) console.warn(`   ⚠ ${cap.id}: no se encontró el elemento ${a.n}`);
      else cajas.push({ n: a.n, r });
    }
    const extra = [];
    for (const s of cap.incluir || []) {
      const r = await page.evaluate(resolverEnPagina, s);
      if (r) extra.push(r);
    }
    const todas = [...cajas.map((c) => c.r), ...extra];
    if (!todas.length) throw new Error('sin regiones para recortar');
    await anotar(page, cajas);

    const dims = await page.evaluate(() => ({ w: document.documentElement.scrollWidth, h: document.documentElement.scrollHeight }));
    const m = cap.margen ?? 26;
    let x1 = Math.max(0, Math.min(...todas.map((r) => r.x)) - m);
    let y1 = Math.max(0, Math.min(...todas.map((r) => r.y)) - m);
    let x2 = Math.min(dims.w, Math.max(...todas.map((r) => r.x + r.w)) + m);
    let y2 = Math.min(dims.h, Math.max(...todas.map((r) => r.y + r.h)) + m);
    if (cap.alto && y2 - y1 > cap.alto) y2 = y1 + cap.alto;
    // Proporción mínima: evita recortes demasiado angostos
    if (x2 - x1 < 700) { const c = (x1 + x2) / 2; x1 = Math.max(0, c - 350); x2 = Math.min(dims.w, c + 350); }
    const archivo = path.join(DESTINO, `${cap.id}.jpg`);
    await page.screenshot({ path: archivo, type: 'jpeg', quality: 88, fullPage: !cap.altoVentana, clip: { x: x1, y: y1, width: x2 - x1, height: y2 - y1 } });
    console.log(`✔ ${cap.id}  (${Math.round(x2 - x1)}×${Math.round(y2 - y1)}, ${cajas.length}/${cap.anotar.length} anotaciones)`);
  } catch (e) {
    console.error(`✘ ${cap.id}: ${e.message.split('\n')[0]}`);
  } finally {
    await page.close();
  }
}

(async () => {
  fs.mkdirSync(DESTINO, { recursive: true });
  const filtros = process.argv.slice(2);
  const lista = especificacion.filter((c) => !filtros.length || filtros.some((f) => c.id.startsWith(f)));
  const publico = await abrirNavegador({ conSesion: false });
  const admin = await abrirNavegador({ conSesion: true });
  for (const cap of lista) {
    // Banner: contexto limpio para que el control de frecuencia permita mostrarlo.
    if (cap.banner) {
      const limpio = await abrirNavegador({ conSesion: false });
      await capturar(limpio.context, cap);
      await limpio.browser.close();
      continue;
    }
    await capturar(cap.sesion ? admin.context : publico.context, cap);
  }
  await publico.browser.close();
  await admin.browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
