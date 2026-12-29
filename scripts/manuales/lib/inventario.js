/**
 * Inventario automático del frontend para el Manual Técnico:
 *  - Métodos de SicodisApiService (verbo, endpoint, parámetros, tipo de respuesta).
 *  - Endpoints del servicio IAC.
 *  - Rutas de app.routes.ts (ruta, componente, guards, permiso).
 * Se lee del código fuente para que el catálogo no se desactualice.
 */
const fs = require('fs');
const path = require('path');

const RAIZ = path.resolve(__dirname, '..', '..', '..');
const leer = (rel) => fs.readFileSync(path.join(RAIZ, rel), 'utf8');

function limpiarTipo(t) {
  return t.replace(/\s+/g, ' ').trim();
}

/** Métodos públicos de SicodisApiService con su endpoint. */
function metodosApi() {
  const src = leer('src/app/services/sicodis-api.service.ts');
  const inicioClase = src.indexOf('export class SicodisApiService');
  const cuerpo = src.slice(inicioClase);
  // Firma: nombre(params): Observable<Tipo> {   (puede ocupar varias líneas)
  const re = /\n {2}(?:public\s+)?([a-zA-Z]\w*)\s*\(([^)]*)\)\s*:\s*Observable<([\s\S]*?)>\s*\{/g;
  const firmas = [];
  let m;
  while ((m = re.exec(cuerpo)) !== null) {
    firmas.push({ nombre: m[1], params: m[2], tipo: m[3], inicio: m.index, finFirma: re.lastIndex });
  }
  const res = [];
  firmas.forEach((f, i) => {
    const fin = i + 1 < firmas.length ? firmas[i + 1].inicio : cuerpo.length;
    const body = cuerpo.slice(f.finFirma, fin);
    // Descripción: primer renglón del JSDoc anterior
    const previo = cuerpo.slice(Math.max(0, f.inicio - 900), f.inicio);
    const jsdoc = previo.lastIndexOf('/**') >= 0 ? previo.slice(previo.lastIndexOf('/**')) : '';
    const desc = (jsdoc.split('\n').map((l) => l.replace(/^\s*\/?\*+\s?/, '').trim()).find((l) => l && !l.startsWith('@')) || '').replace(/\*\/$/, '').trim();
    // URLs del cuerpo
    const urls = [];
    const reUrl = /`\$\{this\.baseUrl\}(\/[^`]*)`|'\/api(\/[^']*)'|`\/api(\/[^`]*)`/g;
    let u;
    while ((u = reUrl.exec(body)) !== null) urls.push((u[1] || u[2] || u[3]).replace(/\$\{([^}]+)\}/g, '{$1}'));
    const verbos = [...new Set([...body.matchAll(/this\.http\.(get|post|put|delete|patch)/g)].map((x) => x[1].toUpperCase()))];
    const blob = /responseType:\s*'blob'/.test(body) || /HttpResponse<Blob>/.test(f.tipo);
    const cache = /localStorage|cache/i.test(body);
    const params = f.params.split(',').map((p) => p.trim()).filter(Boolean)
      .map((p) => p.replace(/\s*=\s*[^,]+$/, '').replace(/\s+/g, ' '));
    if (!urls.length) return;
    const ep = urls[0].split('?')[0];
    const modulo = ep.split('/')[1] || '';
    res.push({
      nombre: f.nombre,
      descripcion: desc,
      verbo: verbos.join('/') || 'GET',
      endpoint: ep,
      endpointsExtra: urls.slice(1).map((x) => x.split('?')[0]),
      query: /HttpParams|params:|\?/.test(body),
      params,
      tipo: limpiarTipo(f.tipo),
      blob,
      cache,
      modulo: modulo.toLowerCase(),
    });
  });
  return res;
}

/** Endpoints del servicio IAC (mapa `urls`). */
function endpointsIac() {
  const src = leer('src/app/services/sgr-iac.service.ts');
  const out = [];
  const re = /^\s{4}(\w+):\s*\(([^)]*)\)\s*=>\s*`\$\{this\.base\}([^`]*)`/gm;
  let m;
  while ((m = re.exec(src)) !== null) {
    out.push({ nombre: m[1], endpoint: `/api/sgr/iac${m[3].replace(/\$\{([^}]+)\}/g, '{$1}')}` });
  }
  return out;
}

/** Rutas declaradas en app.routes.ts. */
function rutas() {
  const src = leer('src/app/app.routes.ts');
  const out = [];
  const re = /\{\s*path:\s*'([^']*)'([^\n]*)/g;
  let m;
  while ((m = re.exec(src)) !== null) {
    const resto = m[2];
    const comp = (resto.match(/component:\s*(\w+)/) || resto.match(/loadComponent[^)]*\)\s*\.then\(\s*m\s*=>\s*m\.(\w+)/) || [])[1] || (resto.includes('redirectTo') ? '(redirección)' : '');
    const guards = (resto.match(/canActivate:\s*\[([^\]]*)\]/) || [])[1] || '';
    const permiso = (resto.match(/permiso:\s*'([^']*)'/) || [])[1] || '';
    const miga = (resto.match(/breadcrumb:\s*'([^']*)'/) || [])[1] || '';
    out.push({ path: m[1] === '' ? '/' : `/${m[1]}`, componente: comp, guards: guards.replace(/\s+/g, ' ').trim(), permiso, miga });
  }
  return out;
}

module.exports = { metodosApi, endpointsIac, rutas };

if (require.main === module) {
  const api = metodosApi();
  console.log('Métodos API:', api.length);
  const porModulo = api.reduce((a, x) => ((a[x.modulo] = (a[x.modulo] || 0) + 1), a), {});
  console.log(porModulo);
  console.log(api.slice(0, 3));
  console.log('IAC:', endpointsIac().length, 'Rutas:', rutas().length);
  console.log(rutas().slice(0, 50).map((r) => `${r.path} ${r.componente} ${r.permiso}`).join('\n'));
}
