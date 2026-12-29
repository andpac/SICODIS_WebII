/**
 * Diagramas de los manuales técnicos de las integraciones sobre SICODIS
 * (Bitácora de Inversión Pública y Tablero PPI).
 *   node diagramas/integraciones.js      → docs/manuales/assets/capturas/d-*.png
 */
const { Diagrama, exportarPng } = require('../lib/diagramas');

const D = {};

// ─────────────────────────────────────────────── Marco común
D['d-int-infraestructura'] = () => {
  const d = new Diagrama(1200, 800);
  d.grupo(20, 60, 230, 700, 'Usuarios', 'gris');
  const nav = d.caja(40, 320, 190, 160, { titulo: 'Navegador', lineas: ['HTTPS', 'sicodis.', 'dnp.gov.co'], color: 'gris' });
  d.grupo(290, 60, 560, 700, 'Servidor Windows · IIS · sitio SICODIS', 'ancla');
  const raiz = d.caja(315, 100, 510, 150, { titulo: 'Aplicación raíz  /', insignia: 'Angular', lineas: ['Portal SICODIS (SPA con SSR)', 'Regla de reescritura de SPA', 'Certificado y dominio del sitio'], color: 'ancla' });
  const bit = d.caja(315, 300, 510, 180, { titulo: 'Aplicación anidada  /bitacora', insignia: '.NET 8', lineas: ['ASP.NET Core · AspNetCoreModuleV2', 'Grupo de aplicaciones «bitacora»', 'Sin código administrado', 'Sirve API + tablero (frontend/)'], color: 'acento' });
  const ppi = d.caja(315, 530, 510, 180, { titulo: 'Aplicación anidada  /ppi', insignia: '.NET 8', lineas: ['ASP.NET Core · AspNetCoreModuleV2', 'Grupo de aplicaciones «ppi»', 'Sin código administrado', 'Sirve API + tablero (web/)'], color: 'verde' });
  d.grupo(890, 60, 290, 700, 'SQL Server', 'morado');
  const api = d.caja(910, 100, 250, 150, { titulo: 'Servicios apiws', lineas: ['ApiSicodisNew', 'Datos de SICODIS', '(no los usan las', 'integraciones)'], color: 'gris' });
  const bd1 = d.caja(910, 300, 250, 180, { titulo: 'Base SICODIS', lineas: ['Tablas btcr_*', '(Bitácora)', 'Login de lectura', 'btcr_app'], color: 'acento' });
  const bd2 = d.caja(910, 530, 250, 180, { titulo: 'Base dnp_ppi', lineas: ['dbo.cubo', '(columnstore)', 'Login de lectura', 'dnp_ppi_app'], color: 'verde' });
  d.flecha(nav, raiz, { a: 'l', codo: 'h' });
  d.flecha(nav, bit, { a: 'l', texto: '/bitacora/' });
  d.flecha(nav, ppi, { a: 'l', codo: 'h', texto: '/ppi/' });
  d.flecha(raiz, api, { discontinuo: true, color: 'gris' });
  d.flecha(bit, bd1, { texto: 'Dapper' });
  d.flecha(ppi, bd2, { texto: 'Dapper' });
  return d;
};

D['d-int-reescritura'] = () => {
  const d = new Diagrama(1200, 560);
  d.grupo(20, 50, 1160, 220, 'Sin <clear/> en el web.config de la aplicación anidada', 'rojo');
  const a1 = d.caja(45, 95, 230, 140, { titulo: 'Petición', lineas: ['/ppi/api/cubo/lote', '/bitacora/api/…'], mono: false, color: 'gris' });
  const a2 = d.caja(330, 95, 260, 140, { titulo: 'Regla SPA heredada', lineas: ['del sitio SICODIS', 'corre en RQ_BEGIN_REQUEST'], color: 'rojo' });
  const a3 = d.caja(645, 95, 230, 140, { titulo: 'index.html', lineas: ['de SICODIS', 'HTTP 200'], color: 'rojo' });
  const a4 = d.caja(930, 95, 225, 140, { titulo: 'Falla silenciosa', lineas: ['El tablero recibe', 'HTML en vez de JSON'], color: 'rojo' });
  d.flecha(a1, a2); d.flecha(a2, a3); d.flecha(a3, a4);
  d.grupo(20, 320, 1160, 220, 'Con <rewrite><rules><clear/></rules></rewrite>', 'verde');
  const b1 = d.caja(45, 365, 230, 140, { titulo: 'Petición', lineas: ['/ppi/api/cubo/lote', '/bitacora/api/…'], color: 'gris' });
  const b2 = d.caja(330, 365, 260, 140, { titulo: 'Reglas descartadas', lineas: ['web.config propio', 'de la aplicación'], color: 'verde' });
  const b3 = d.caja(645, 365, 230, 140, { titulo: 'AspNetCoreModuleV2', lineas: ['Kestrel in-process', 'PathBase = /ppi'], color: 'verde' });
  const b4 = d.caja(930, 365, 225, 140, { titulo: 'Respuesta JSON', lineas: ['de la aplicación', 'HTTP 200 correcto'], color: 'verde' });
  d.flecha(b1, b2); d.flecha(b2, b3); d.flecha(b3, b4);
  return d;
};

D['d-int-cifrado'] = () => {
  const d = new Diagrama(1200, 600);
  d.grupo(20, 50, 1160, 230, 'Generación del valor cifrado (equipo de despliegue)', 'ancla');
  const c1 = d.caja(45, 95, 250, 150, { titulo: 'Cadena en claro', lineas: ['Server=…;Database=…;', 'User Id=…;Password=…'], color: 'gris' });
  const c2 = d.caja(340, 95, 250, 150, { titulo: 'dotnet run --', lineas: ['--cifrar "<cadena>"', 'Program.cs (utilidad)'], color: 'ancla' });
  const c3 = d.caja(635, 95, 260, 150, { titulo: 'AES-128-CBC', lineas: ['PKCS7 · IV aleatorio', 'clave = SHA-256(frase)', 'primeros 16 bytes'], color: 'ancla' });
  const c4 = d.caja(940, 95, 215, 150, { titulo: 'base64', lineas: ['IV (16 B) ‖', 'texto cifrado'], color: 'ancla' });
  d.flecha(c1, c2); d.flecha(c2, c3); d.flecha(c3, c4);
  d.grupo(20, 330, 1160, 230, 'Arranque de la aplicación (servidor)', 'verde');
  const e1 = d.caja(45, 375, 250, 150, { titulo: 'appsettings.json', lineas: ['SecureConfig:', 'EncryptedConnection'], color: 'verde' });
  const e2 = d.caja(340, 375, 250, 150, { titulo: 'Program.cs', lineas: ['Si no hay cadena', 'en claro → Decrypt()'], color: 'verde' });
  const e3 = d.caja(635, 375, 260, 150, { titulo: 'Configuración', lineas: ['ConnectionStrings:', 'DnpDpip / DnpPpi'], color: 'verde' });
  const e4 = d.caja(940, 375, 215, 150, { titulo: 'SqlConnection', lineas: ['Dapper', 'por petición'], color: 'verde' });
  d.flecha(e1, e2); d.flecha(e2, e3); d.flecha(e3, e4);
  d.flecha(c4, e1, { de: 'b', a: 't', codo: 'v', discontinuo: true, texto: 'se copia al appsettings', fa: 0.5 });
  return d;
};

D['d-int-despliegue'] = () => {
  const d = new Diagrama(1200, 520);
  const pasos = [
    ['Requisitos', ['Hosting', 'Bundle 8', 'sqlcmd', 'login OK']],
    ['Base', ['scripts', '.sql', 'idempotentes']],
    ['Publicar', ['app\\ del', 'paquete o', 'publish']],
    ['Copiar', ['app_offline', '.htm', 'libera .dll']],
    ['Conexión', ['appsettings', '.Production', '.json']],
    ['IIS', ['grupo sin', 'código adm.', 'app anidada']],
    ['Verificar', ['/health', 'raíz y /api', 'lee la base']],
  ];
  const w = 158; const gap = 12; let x = 15;
  const cajas = pasos.map(([t, l], i) => {
    const c = d.caja(x, 150, w, 200, { titulo: t, lineas: l, color: i === 6 ? 'verde' : (i === 1 ? 'morado' : 'ancla') });
    d.numero(x + w / 2, 120, i + 1, i === 6 ? 'verde' : 'acento');
    x += w + gap;
    return c;
  });
  for (let i = 0; i < cajas.length - 1; i++) d.flecha(cajas[i], cajas[i + 1]);
  d.texto(600, 420, 'Deploy-Bitacora.ps1 / Deploy-Ppi.ps1 — idempotentes, con -WhatIf y fases omitibles', { centrado: true, clase: 'tit', color: '#015787' });
  d.texto(600, 455, '-OmitirBaseDatos · -OmitirDatos · -OmitirIIS · -Force · -PublishPath', { centrado: true, clase: 'mono' });
  return d;
};

// ─────────────────────────────────────────────── Bitácora
D['d-bit-arquitectura'] = () => {
  const d = new Diagrama(1200, 900);
  d.grupo(20, 50, 360, 470, 'Navegador', 'gris');
  const fe = d.caja(40, 95, 320, 200, { titulo: 'frontend/index.html', lineas: ['HTML autónomo (CSS + JS)', 'Chart.js · Leaflet', 'vendorizados en vendor/', '8 secciones + selector'], color: 'gris' });
  const af = d.caja(40, 320, 320, 170, { titulo: 'af(ruta, respaldo)', lineas: ['fetch a API (document.baseURI)', 'si falla → datos embebidos', 'sin aviso al usuario'], color: 'ambar' });
  d.grupo(420, 50, 420, 470, 'IIS · /bitacora · ASP.NET Core 8', 'acento');
  const ap = d.caja(440, 95, 380, 200, { titulo: 'Minimal API', lineas: ['10 grupos · 32 rutas GET', 'BitacoraResolver', 'Servicios: VF, matriz, resumen, SGP', 'Swagger · /health'], color: 'acento' });
  const est = d.caja(440, 320, 380, 170, { titulo: 'Archivos estáticos', lineas: ['Solo frontend/ (lista blanca)', '.geojson → application/geo+json', 'Redirección /bitacora → /bitacora/'], color: 'acento' });
  d.grupo(880, 50, 300, 470, 'SQL Server', 'morado');
  const bd = d.caja(900, 95, 260, 395, { titulo: '23 tablas + 1 vista', lineas: ['prefijo btcr_', 'Modern_Spanish_CS_AS', 'DECIMAL(18,6) en', 'reposo; FLOAT en', 'los cálculos', '', 'Login btcr_app', 'db_datareader', '(solo lectura)'], color: 'morado' });
  d.grupo(20, 580, 1160, 290, 'Cargue trimestral (equipo de datos)', 'ambar');
  const xl = d.caja(40, 630, 260, 200, { titulo: 'Excel fuente', lineas: ['SIIF Nación · PIIP', 'SCCI · áreas DNP', 'data/BASES_BITACORA/'], color: 'ambar' });
  const et = d.caja(350, 630, 400, 200, { titulo: 'ETL Python (openpyxl + pyodbc)', lineas: ['bases.py: localiza por patrón', 'db.py: DNP_DPIP_CONN, upsert', 'escribe directo (no usa la API)', 'validaciones que abortan'], color: 'ambar' });
  const sd = d.caja(800, 630, 360, 200, { titulo: 'tools/generar_seed_sql.py', lineas: ['004_datos_iniciales.sql', 'IDENTITY_INSERT', 'una transacción', '→ sqlcmd en el servidor'], color: 'ambar' });
  d.flecha(fe, ap, { texto: 'GET /api/*' });
  d.flecha(fe, est, { de: 'r', a: 'l', fde: 0.85, codo: 'h' });
  d.flecha(ap, bd, { texto: 'SQL' });
  d.flecha(xl, et); d.flecha(et, sd);
  d.flecha(sd, bd, { de: 't', a: 'b', fde: 0.5, fa: 0.3, codo: 'v', discontinuo: true, texto: 'sqlcmd' });
  return d;
};

D['d-bit-modelo'] = () => {
  const d = new Diagrama(1200, 860);
  const meta = d.caja(430, 360, 340, 140, { titulo: 'btcr_metadatos_bitacora', lineas: ['id · numero · periodo', 'corte_fecha · notas'], color: 'ancla' });
  const sec = [
    [40, 60, 'Sec 1 · Transformaciones PND', ['inversion_transformaciones', 'inversion_componentes_pnd', 'ejecucion_transformaciones']],
    [430, 60, 'Sec 3 · Regionalización', ['regionalizacion', 'regionalizacion_sectores']],
    [820, 60, 'Sec 4 · Ejecución', ['ejecucion_historica', 'apropiacion_por_sector', '*_pct_por_sector (x3)']],
    [40, 360, 'Sec 5 · Vigencias futuras', ['vigencias_futuras', 'deflactores_pib']],
    [820, 360, 'Sec 6 · Ejecución sectorial', ['ejecucion_sectorial_entidades', 'ejecucion_sectorial_mensual']],
    [40, 640, 'Sec 7 · Crédito externo', ['credito_portafolio', 'credito_ejecucion_entidad', 'credito_ejecucion_historica']],
    [430, 640, 'Sec 8 · SGP', ['sgp_historico_participacion', 'sgp_historico_componentes']],
  ];
  sec.forEach(([x, y, t, l]) => {
    const c = d.caja(x, y, 340, 60 + l.length * 27, { titulo: t, lineas: l, color: 'acento', mono: true });
    d.flecha(c, meta, { color: 'acento' });
  });
  d.capas.textos.push('<rect x="410" y="515" width="380" height="30" rx="8" fill="#FFFFFF" stroke="#02ACBC" stroke-width="1.2"/>');
  d.texto(600, 536, 'Cada tabla de sección referencia bitacora_id (FK)', { centrado: true, clase: 'flt' });
  d.grupo(800, 610, 380, 230, 'Sin bitacora_id (serie completa)', 'gris', { discontinuo: true });
  d.caja(820, 645, 340, 100, { titulo: 'Sec 2 · Evolución', lineas: ['pgn_concepto (padre_id)', 'pgn_ejecucion + vista crosstab'], color: 'morado', mono: true });
  d.caja(820, 760, 340, 64, { titulo: 'dane_departamentos', color: 'gris' });
  return d;
};

D['d-bit-secuencia'] = () => {
  const d = new Diagrama(1200, 720);
  const carriles = [['Navegador', 'gris', 40], ['IIS · sitio SICODIS', 'ancla', 330], ['API .NET (/bitacora)', 'acento', 620], ['SQL Server', 'morado', 910]];
  carriles.forEach(([t, c, x]) => {
    d.caja(x, 40, 250, 60, { titulo: t, color: c });
    d.capas.fondo.push(`<line x1="${x + 125}" y1="100" x2="${x + 125}" y2="690" stroke="#CBD5E1" stroke-width="2" stroke-dasharray="6 6"/>`);
  });
  const cx = (i) => carriles[i][2] + 125;
  const paso = (n, y, de, a, texto, opciones = {}) => {
    d.flecha([cx(de), y], [cx(a), y], { texto, color: opciones.color, discontinuo: opciones.discontinuo });
    d.numero(cx(de) + (a > de ? -28 : 28), y, n);
  };
  paso(1, 150, 0, 1, 'GET /bitacora/');
  paso(2, 210, 1, 2, '<clear/> reglas heredadas → ANCM');
  paso(3, 270, 2, 0, 'index.html + vendor/ + data/*.geojson', { discontinuo: true });
  d.texto(cx(0) - 110, 330, 'API = new URL("api", document.baseURI)', { clase: 'mono' });
  paso(4, 390, 0, 2, 'GET /bitacora/api/resumen?bitacora_id=');
  paso(5, 450, 2, 3, 'BitacoraResolver + consulta parametrizada');
  paso(6, 510, 3, 2, 'filas', { discontinuo: true });
  paso(7, 570, 2, 0, 'JSON: alias SQL = claves snake_case', { discontinuo: true });
  d.caja(40, 610, 520, 80, { titulo: 'Si la respuesta no es OK o no es JSON', lineas: ['af() usa los datos embebidos, sin aviso'], color: 'ambar' });
  return d;
};

D['d-bit-cargue'] = () => {
  const d = new Diagrama(1200, 560);
  const orden = [
    ['Crea la bitácora', ['load_bitacora_', 'excel.py'], 'rojo'], ['Sec 2', ['importar_pgn.py']], ['Sec 3', ['load_regionali-', 'zacion.py']], ['Sec 3', ['load_sectores_', 'region.py']],
    ['Sec 4 y 6', ['load_ejecucion_', 'sectorial.py']], ['Sec 5 (después)', ['load_vigencias_', 'futuras.py'], 'rojo'], ['Sec 7', ['load_credito.py']], ['Sec 8', ['load_sgp.py']], ['Sec 8', ['load_sgp_compo-', 'nentes.py']],
  ];
  const cajas = [];
  orden.forEach(([t, l, c], i) => {
    const fila = i < 5 ? 0 : 1;
    const col = fila === 0 ? i : i - 5;
    const x = 30 + col * 233; const y = fila === 0 ? 80 : 300;
    cajas.push(d.caja(x, y, 205, 120, { titulo: t, lineas: l, mono: true, color: c || 'acento' }));
    d.numero(x + 18, y - 4, i + 1, c || 'acento');
  });
  for (let i = 0; i < cajas.length - 1; i++) {
    if (i === 4) d.flecha(cajas[4], cajas[5], { de: 'b', a: 't', codo: 'v' });
    else d.flecha(cajas[i], cajas[i + 1]);
  }
  const v = d.caja(965, 300, 205, 120, { titulo: 'Verificación', lineas: ['compare_apis.py', 'claves · estado HTTP'], color: 'verde' });
  d.flecha(cajas[8], v);
  d.texto(600, 500, 'Respaldar la base antes de empezar · los cargadores reemplazan los datos de su bitácora', { centrado: true, clase: 'lin' });
  return d;
};

// ─────────────────────────────────────────────── PPI
D['d-ppi-arquitectura'] = () => {
  const d = new Diagrama(1200, 940);
  d.grupo(20, 50, 1160, 220, 'Aguas arriba (fuera del repositorio)', 'gris', { discontinuo: true });
  const con = d.caja(40, 95, 330, 150, { titulo: '05. Consolidación (R)', lineas: ['master.R: construir →', 'validar → reportar'], color: 'gris' });
  const rds = d.caja(430, 95, 330, 150, { titulo: 'tabla_indicadores.rds', lineas: ['cubo SDMX («Total», «Totales»)', 'copia manual a data/processed/'], color: 'gris' });
  const shiny = d.caja(820, 95, 340, 150, { titulo: 'App R Shiny (legacy)', lineas: ['app.R · modules/', 'shinyapps.io'], color: 'gris' });
  d.flecha(con, rds); d.flecha(rds, shiny, { discontinuo: true, color: 'gris' });
  d.grupo(20, 320, 560, 290, 'Preparación de datos (repositorio)', 'ambar');
  const exp = d.caja(40, 365, 250, 210, { titulo: 'exportar_web.R', lineas: ['web/data/', 'meta.js · geo.js', 'iniciativas.js', '(estáticos)'], color: 'ambar' });
  const seed = d.caja(310, 365, 250, 210, { titulo: 'Carga del cubo', lineas: ['etl/cargar_cubo.py', 'tools/generar_seed_sql', '→ 003_datos.sql.gz', '611.860 filas'], color: 'ambar' });
  d.flecha(rds, exp, { de: 'b', a: 't', codo: 'v' });
  d.flecha(rds, seed, { de: 'b', a: 't', codo: 'v', fde: 0.6 });
  d.grupo(620, 320, 560, 290, 'SQL Server', 'morado');
  const bd = d.caja(640, 365, 520, 210, { titulo: 'dnp_ppi · dbo.cubo', lineas: ['Tabla plana desnormalizada', 'CLUSTERED COLUMNSTORE (cci_cubo)', 'valor FLOAT(53) · textos NVARCHAR', 'Modern_Spanish_CS_AS'], color: 'morado' });
  d.flecha(seed, bd, { texto: 'sqlcmd' });
  d.grupo(20, 660, 560, 250, 'Navegador', 'gris');
  const web = d.caja(40, 705, 520, 175, { titulo: 'web/ (HTML + CSS + JS sin librerías)', lineas: ['hojas: Inicio · Visor · Descargar · Iniciativas · Notas', 'cubo.js: micro-batch → POST api/cubo/lote', 'gráficas y mapa SVG propios'], color: 'gris' });
  d.grupo(620, 660, 560, 250, 'IIS · /ppi · ASP.NET Core 8', 'verde');
  const api = d.caja(640, 705, 520, 175, { titulo: 'API + estáticos', lineas: ['POST /api/cubo · POST /api/cubo/lote', 'ConsultaCubo (Dapper, parametrizado)', 'web/ · /health · /swagger'], color: 'verde' });
  d.flecha(web, api, { texto: 'JSON' });
  d.flecha(api, bd, { de: 't', a: 'b', texto: 'SUM … GROUP BY', dy: -14, dx: 110 });
  d.flecha(exp, web, { de: 'b', a: 't', fde: 0.5, fa: 0.25, discontinuo: true, texto: 'se publican con web/', dy: -22, dx: 70 });
  return d;
};

D['d-ppi-microbatch'] = () => {
  const d = new Diagrama(1200, 640);
  const h = d.caja(30, 70, 250, 190, { titulo: 'Render de una hoja', lineas: ['Cubo.total(...)', 'Cubo.agregar(...)', 'Cubo.agregar(...)', '… (N consultas)'], color: 'gris', mono: true });
  const c = d.caja(330, 70, 250, 190, { titulo: 'Cola (mismo tick)', lineas: ['encolar() → promesa', 'queueMicrotask(', '  despachar)'], color: 'ambar', mono: true });
  const p = d.caja(630, 70, 260, 190, { titulo: 'POST api/cubo/lote', lineas: ['{ consultas: {', '  q1: ConsultaDto,', '  q2: …  } }'], color: 'acento', mono: true });
  const a = d.caja(940, 70, 230, 190, { titulo: 'ConsultaCubo', lineas: ['por cada consulta:', 'ArmarSql → Dapper'], color: 'verde' });
  d.flecha(h, c); d.flecha(c, p); d.flecha(p, a);
  d.texto(760, 48, 'Una sola ida y vuelta por render', { centrado: true, clase: 'flt', color: '#016F7A' });
  const s = d.caja(630, 340, 540, 150, { titulo: 'SQL generado', lineas: ['SELECT sector, SUM(valor) AS valor FROM dbo.cubo', 'WHERE gobierno IN (@p0) AND tipo_valor = @p1', '  AND sector <> @p2 AND vigencia = @p3 … GROUP BY sector'], color: 'morado', mono: true });
  d.flecha(a, s, { de: 'b', a: 't', fa: 0.8 });
  const r = d.caja(30, 340, 550, 150, { titulo: 'Respuesta { q1: …, q2: … }', lineas: ['sin agrupar   → número (total)', '1 dimensión   → [ { cat, valor } ]', '2+ dimensiones → [ { cats: [...], valor } ]'], color: 'acento', mono: true });
  d.flecha(s, r, { texto: 'JSON' });
  d.flecha(r, h, { de: 't', a: 'b', texto: 'promesas resueltas → dibujar' });
  d.texto(600, 570, 'Las otras dimensiones quedan fijas en «Total» / «Totales»: el backend nunca suma niveles finos (cubo cerrado).', { centrado: true, clase: 'lin' });
  return d;
};

if (require.main === module) {
  const filtro = process.argv[2];
  const lista = Object.entries(D).filter(([id]) => !filtro || id.startsWith(filtro)).map(([id, f]) => ({ id, svg: f().svg() }));
  exportarPng(lista).catch((e) => { console.error(e); process.exit(1); });
}

module.exports = D;
