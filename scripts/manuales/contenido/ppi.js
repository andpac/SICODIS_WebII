/**
 * Manual Técnico — Tablero PPI (Plan Plurianual de Inversiones), integración
 * sobre la infraestructura de SICODIS. Fuente: repositorio PPI-Tablero, rama
 * sicodis-integration.
 */
const T = require('../lib/plantilla');
const { marcoIntegracion } = require('../lib/integracion');
const { P, H1, H2, H3, VINETA, PASOS, NOTA, TABLA, CODIGO, ESPACIO, FIGURA, anchoUtil } = T;

const ANCHO = anchoUtil(false);
const contenido = [];
const add = (...b) => b.flat().forEach((x) => contenido.push(x));

// 1. INTRODUCCIÓN --------------------------------------------------------------
add(
  H1('Introducción'),
  H2('Propósito', { salto: false }),
  P('Este manual describe la arquitectura, el modelo de datos, la API, el frontend, la carga de datos y el despliegue del **Tablero del Plan Plurianual de Inversiones (PPI)** del DNP, con énfasis en su **integración sobre la infraestructura de SICODIS**, donde se publica como aplicación anidada en `https://sicodis.dnp.gov.co/ppi/`.'),
  P('El tablero presenta la programación y la ejecución de la inversión pública por gobierno (PPI 2011-2014 a PPI 2027-2030), por fuente, sector, departamento y línea del Plan Nacional de Desarrollo, con cifras en miles de millones de pesos. Es la etapa final de un pipeline de consolidación que construye, aguas arriba, el **cubo de indicadores** que el tablero consulta.'),
  H2('Alcance'),
  VINETA('Marco de integración sobre SICODIS: subruta, reglas de reescritura, cifrado de credenciales y despliegue estandarizado.'),
  VINETA('Hojas del tablero y su relación con las consultas al cubo.'),
  VINETA('Arquitectura, modelo de datos (cubo SDMX), API .NET 8 y frontend web sin dependencias externas.'),
  VINETA('Preparación y carga de datos, despliegue en IIS, verificación, diagnóstico y seguridad.'),
  H2('Versión documentada'),
  TABLA(['Elemento', 'Valor'], [
    ['Repositorio', '`PPI-Tablero`'],
    ['Rama de integración con SICODIS', '`sicodis-integration` (despliegue en IIS bajo `/ppi`, base de datos como `.sql` autónomo y cadena de conexión cifrada con el esquema de SICODIS)'],
    ['Frontend vivo', '`web/` (HTML, CSS y JavaScript) con backend .NET 8 + SQL Server'],
    ['Versión heredada', 'Aplicación R Shiny (`app.R`, `modules/`), desplegable aparte en shinyapps.io; fuera del alcance de la integración'],
    ['Publicación', '`https://sicodis.dnp.gov.co/ppi/` (aplicación anidada del sitio SICODIS)'],
  ], [3200, ANCHO - 3200]),
  NOTA('Las capturas de este documento se tomaron del tablero publicado en producción el 29 de diciembre de 2026.', ANCHO, 'nota'),
  H2('Documentos relacionados'),
  TABLA(['Documento', 'Ubicación en el repositorio'], [
    ['Contexto y reglas del proyecto', '`CLAUDE.md`, `README.md`, `web/README.md`'],
    ['Despliegue en IIS', '`docs/DESPLIEGUE_IIS.md`, `deploy/LEEME.txt`'],
    ['Plan e informe de la migración a .NET / SQL Server', '`docs/PLAN_MIGRACION_DOTNET_SQLSERVER.md`, `docs/INFORME_MIGRACION_DOTNET_SQLSERVER.md`'],
    ['Perfilado del cubo', '`docs/PERFILADO_CUBO.md`'],
    ['Desarrollo local y runbook del servidor', '`docs/DESARROLLO_LOCAL.md`, `docs/RUNBOOK_DESPLIEGUE_SERVIDOR.md`'],
  ], [4800, ANCHO - 4800]),
);

// 2. MARCO DE INTEGRACIÓN ---------------------------------------------------------
add(marcoIntegracion({
  nombre: 'El Tablero PPI',
  ancho: ANCHO,
  ruta: '/ppi',
  pool: 'ppi',
  carpeta: 'C:\\inetpub\\ppi',
  base: 'el cubo vive en una base dedicada, `dnp_ppi` (o la que defina el DBA), con collation `Modern_Spanish_CS_AS`',
  login: 'dnp_ppi_app',
  script: 'Deploy-Ppi.ps1',
  proyecto: 'backend/PpiTablero.Api',
  resolucion: 'rutas relativas como `\'api/cubo/lote\'`, `assets/` y `data/`',
  otro: { nombre: 'la Bitácora de Inversión Pública', ruta: '/bitacora' },
  precedencia: [
    'Cadena en claro `ConnectionStrings:DnpPpi` (archivo `appsettings*.json` o variable `ConnectionStrings__DnpPpi`).',
    'Variable de entorno `DNP_PPI_CONN` (la misma que usa el ETL).',
    'Valor cifrado `SecureConfig:EncryptedConnection`, descifrado con el esquema de SICODIS.',
    'Si ninguna existe, la aplicación **no arranca** (HTTP 500.30), con un mensaje que enumera las tres opciones.',
  ],
  parametros: [
    ['`-SqlServer`', '(obligatorio)', 'Instancia de SQL Server'],
    ['`-AppUser` / `-AppPassword`', '(obligatorio)', 'Login de la aplicación (`dnp_ppi_app`)'],
    ['`-Database`', '`dnp_ppi`', 'Base del cubo'],
    ['`-SaPassword`', '—', 'Solo para crear base y login con `000_login.sql`'],
    ['`-SiteName`', '`SICODIS`', 'Sitio de IIS que la hospeda'],
    ['`-AppName` / `-AppPoolName`', '`ppi` / `ppi`', 'Aplicación anidada → `/ppi/` y su grupo de aplicaciones'],
    ['`-PhysicalPath`', '`C:\\inetpub\\ppi`', 'Carpeta física'],
    ['`-PublishPath`', '(carpeta del paquete)', 'Publicación ya generada; evita requerir el SDK'],
    ['`-UrlVerificacion`', '—', 'URL base para la verificación final'],
    ['`-OmitirBaseDatos` · `-OmitirDatos` · `-OmitirIIS`', '—', 'Omitir fases'],
    ['`-Force` · `-WhatIf`', '—', 'Recargar aunque `dbo.cubo` tenga filas · simular sin cambios'],
  ],
  ejemploDeploy:
`$pw = Read-Host 'Contraseña de dnp_ppi_app' -AsSecureString
.\\deploy\\Deploy-Ppi.ps1 -SqlServer SQLSRV01 -AppUser dnp_ppi_app -AppPassword $pw \`
    -UrlVerificacion https://sicodis.dnp.gov.co/ppi -WhatIf     # primero en seco
# Sin -WhatIf para la corrida real.`,
}));

// 3. EL TABLERO -----------------------------------------------------------------------
add(
  H1('El tablero y sus hojas'),
  P('El tablero es una aplicación de página única con cinco hojas que se dibujan en el mismo contenedor sin recargar la página (navegación por `#hash`). Todas consultan el cubo a través de la API, salvo Iniciativas y Notas, que usan datos estáticos.'),
  TABLA(['Hoja', 'Contenido', 'Datos'], [
    ['Inicio', 'Presentación, totales de portada (planeado, compromisos, avance) y accesos a las hojas', '`meta.js` (totales) y cubo'],
    ['Visor interactivo', 'Explorador con filtrado cruzado: fuentes, vigencias, sectores, mapa departamental y líneas del PND; compara gobiernos; ficha imprimible', 'Cubo (API)'],
    ['Descargar reportes', 'Corte libre por todas las dimensiones; tabla, barras o torta; descarga CSV o PNG', 'Cubo (API)'],
    ['Iniciativas', 'Iniciativas del Balance PPI por departamento: indicadores, mapa y tabla', '`iniciativas.js` (estático)'],
    ['Notas', 'Notas metodológicas, registros administrativos y glosario', '`meta.js`'],
  ], [2300, 5100, ANCHO - 7400], { tam: 16 }),
  ...FIGURA('p-inicio', 'Hoja Inicio en producción: (1) navegación entre hojas', ANCHO - 1000, { altoMaxPx: 330 }),
  ...FIGURA('p-visor', 'Visor interactivo: (1) filtros, (2) indicadores, (3) fuentes y vigencias, (4) mapa departamental, (5) líneas del PND', ANCHO - 1400, { altoMaxPx: 470 }),
  new (T.docx.Paragraph)({ children: [], pageBreakBefore: true }),
  ...FIGURA('p-descargar', 'Hoja Descargar reportes', ANCHO - 1400, { altoMaxPx: 300 }),
  ...FIGURA('p-iniciativas', 'Hoja Iniciativas', ANCHO - 1400, { altoMaxPx: 270 }),
);

// 4. ARQUITECTURA -------------------------------------------------------------------
add(
  H1('Arquitectura'),
  P('El tablero es el **consumidor** de un pipeline mayor. El cubo se construye fuera del repositorio (proyecto «05. Consolidación»), se copia manualmente a `data/processed/` y desde ahí alimenta tanto los catálogos estáticos del frontend como la tabla `dbo.cubo` en SQL Server.'),
  ...FIGURA('d-ppi-arquitectura', 'Arquitectura del Tablero PPI integrada en SICODIS', ANCHO - 400, { altoMaxPx: 480 }),
  H2('Componentes'),
  TABLA(['Componente', 'Tecnología', 'Responsabilidad'], [
    ['Frontend `web/`', 'HTML, CSS y JavaScript clásico (sin módulos ES ni librerías externas); tipografía Space Grotesk', 'Hojas, gráficas SVG propias, mapa SVG, formatos es-CO, descargas'],
    ['API', '.NET 8 Minimal API, Dapper 2.1, Microsoft.Data.SqlClient 5.2, Swashbuckle', '`POST /api/cubo`, `POST /api/cubo/lote`, `/health`, Swagger y estáticos'],
    ['Base de datos', 'SQL Server, tabla única `dbo.cubo` con índice columnstore', '611.860 filas alcanzables desde la interfaz'],
    ['Preparación', 'R (`scripts/exportar_web.R`) y Python (`etl/cargar_cubo.py`, `tools/`)', 'Catálogos estáticos, carga y verificación de paridad'],
    ['Heredado', 'R Shiny (plotly, leaflet, reactable)', 'Versión original con servidor; respaldo funcional'],
  ], [2300, 4100, ANCHO - 6400], { tam: 16 }),
  H2('Principios que gobiernan el código'),
  TABLA(['Principio', 'Implicación'], [
    ['**Cubo cerrado**', 'La API solo filtra filas existentes; nunca deriva un total sumando un nivel más fino. Los marginales vienen precalculados del pipeline'],
    ['**No codificar valores fijos**', 'Gobiernos, fuentes, unidades, sectores y líneas se leen de los datos (`meta.js`), no se escriben en el código'],
    ['**El SQL es el contrato**', 'La API devuelve exactamente las formas que producía el motor en el navegador (`número`, `{cat, valor}`, `{cats, valor}`)'],
    ['**Sin dependencias externas**', 'El frontend no usa CDN ni librerías de terceros: gráficas y mapa son SVG propios'],
    ['**Estados vacíos dinámicos**', 'Si un corte no existe para un gobierno se muestra un estado vacío, no un error'],
    ['**Sincronía de catálogos**', '`meta.js` y la carga a SQL Server deben salir del mismo `.rds`; el ETL lo valida'],
  ], [3000, ANCHO - 3000], { tam: 16 }),
);

// 5. EL CUBO ---------------------------------------------------------------------------
add(
  H1('Modelo de datos: el cubo de indicadores'),
  P('El cubo es una tabla larga en convención **SDMX**: cada fila es un valor para una combinación de dimensiones. La palabra `Total` indica que la dimensión no está desagregada en esa fila; `Totales` indica la vigencia agregada del cuatrienio completo.'),
  H2('Dimensiones y medida', { salto: false }),
  TABLA(['Columna', 'Tipo', 'Descripción y valores'], [
    ['`gobierno`', 'NVARCHAR(40)', 'PPI 2011-2014, 2015-2018, 2019-2022, 2023-2026, 2027-2030'],
    ['`tipo_valor`', 'NVARCHAR(30)', '`corriente` o constantes (`constante_2010`, `constante_2014`, `constante_2015`, `constante_2022`, …) según el gobierno'],
    ['`indicador`', 'NVARCHAR(40)', '`total_inversion`, `compromisos_ejecucion`, `obligaciones_ejecucion`, `pagos_ejecucion`, `monto_inflexible`'],
    ['`tipo_dato`', 'NVARCHAR(20)', '`programación` o `ejecución`'],
    ['`vigencia`', 'NVARCHAR(10)', 'Año (2011 … 2030) o `Totales`'],
    ['`fuente_general`', 'NVARCHAR(60)', 'PGN, SGP, SGR, Territorio, Empresas Públicas, Cooperación, Privado, … o `Total`'],
    ['`sector`', 'NVARCHAR(120)', 'Sector de inversión o `Total`'],
    ['`departamento`', 'NVARCHAR(80)', 'Departamento o `Total`'],
    ['`linea1_pnd` / `linea2_pnd`', 'NVARCHAR(20)', 'Códigos de línea del PND (nivel 1 y 2) o `Total`; el nombre se toma de `meta.js`'],
    ['`valor`', 'FLOAT(53)', 'Monto en miles de millones de pesos (doble precisión para paridad exacta con R/JS)'],
  ], [2500, 1800, ANCHO - 4300], { tam: 16 }),
  H2('El cubo cerrado, con un ejemplo'),
  P('Para obtener la programación por sector del PPI 2023-2026 no se suman las filas por departamento: se filtran las filas **marginales de sector**, que traen el resto de dimensiones en `Total`/`Totales`:'),
  CODIGO(
`gobierno       tipo_valor  indicador        vigencia  fuente  sector      departamento  valor
PPI 2023-2026  corriente   total_inversion  Totales   Total   Total       Total         1.314.069  ← gran total
PPI 2023-2026  corriente   total_inversion  Totales   Total   Educación   Total           252.530  ← marginal de sector
PPI 2023-2026  corriente   total_inversion  Totales   Total   Total       Antioquia        ...     ← marginal de depto.
PPI 2023-2026  corriente   total_inversion  2024      PGN     Educación   Antioquia        ...     ← fila fina`, ANCHO),
  P('Si un marginal falta, la hoja queda vacía aunque existan filas finas: corregirlo es trabajo del pipeline aguas arriba, no de la aplicación.'),
  H2('Brechas conocidas de la fuente'),
  TABLA(['Brecha', 'Efecto en el tablero'], [
    ['PPI 2019-2022 sin línea del PND', 'La tabla de líneas muestra un estado vacío para ese gobierno'],
    ['PPI 2011-2014 sin departamento y PPI 2015-2018 sin sector', 'Cobertura parcial por diseño del documento publicado'],
    ['Ejecución por departamento ≈ 25 % menor que el total', 'Esperado: el total sale de SIIF y el marginal departamental de PIIP (solo lo regionalizable)'],
    ['Grafías distintas de una misma entidad (`Boyacá`/`Boyaca`, `Meta`/`META`)', 'Fragmentan el marginal por departamento; se corrige aguas arriba (la collation sensible a tildes es la correcta)'],
    ['`monto_por_trazador` sin fuente', 'El capítulo transversal muestra estado vacío'],
  ], [4300, ANCHO - 4300], { tam: 16 }),
);

// 6. API -------------------------------------------------------------------------------
add(
  H1('API'),
  P('La API expone el motor de consulta del cubo por HTTP. Antes de la migración ese motor corría en el navegador sobre ≈ 13 MB de archivos binarios; ahora el navegador envía consultas y recibe solo los resultados.'),
  H2('Endpoints', { salto: false }),
  TABLA(['Método y ruta', 'Entrada', 'Salida'], [
    ['`POST /api/cubo`', '`ConsultaDto`', 'Número o arreglo de resultados'],
    ['`POST /api/cubo/lote`', '`{ "consultas": { "<nombre>": ConsultaDto, … } }`', '`{ "<nombre>": resultado, … }`'],
    ['`GET /health`', '—', '`{ "estado": "ok" }` (no consulta la base)'],
    ['`GET /swagger/`', '—', 'Documentación interactiva (OpenAPI)'],
  ], [2800, 4300, ANCHO - 7100], { tam: 16 }),
  ...FIGURA('p-swagger', 'Documentación de la API en producción (Swagger)', ANCHO - 1800, { altoMaxPx: 260 }),
  H2('Estructura de una consulta'),
  CODIGO(
`ConsultaDto {
  "gobierno":   ["PPI 2023-2026"],        // obligatorio: uno o varios
  "tipo_valor": "corriente",              // por defecto "corriente"
  "filtros":    { "<dimensión>": … },     // ver tabla de semántica
  "agrupar":    ["sector"]                // vacío → total; 1 o 2 dimensiones → desglose
}`, ANCHO),
  TABLA(['Valor del filtro', 'Significado', 'SQL generado'], [
    ['(ausente)', 'Valor por defecto de la dimensión', 'vigencia = `Totales`; fuente, sector, departamento y línea 1 = `Total`; indicador, tipo_dato y línea 2 sin restricción'],
    ['`null`', 'Todos los niveles', 'Sin condición'],
    ['`"@des"`', 'Desagregar: solo filas con la dimensión abierta', '`columna <> \'Total\'` (o `<> \'Totales\'` para vigencia)'],
    ['`"valor"` o `["a", "b"]`', 'Esos niveles', '`columna = @p` o `columna IN (@p0, @p1)`'],
  ], [2300, 3400, ANCHO - 5700], { tam: 16 }),
  H3('Ejemplo'),
  CODIGO(
`POST /ppi/api/cubo
{ "gobierno": ["PPI 2023-2026"], "tipo_valor": "corriente",
  "filtros": { "indicador": "total_inversion", "sector": "@des", "linea2": "Total" },
  "agrupar": ["sector"] }

→ [ { "cat": "Salud y Protección Social", "valor": 257821.0 },
    { "cat": "Educación", "valor": 252530.0 }, … ]`, ANCHO),
  H2('Micro-batching desde el frontend'),
  P('Un render de hoja dispara varias consultas. `cubo.js` las encola durante el mismo ciclo de eventos (`queueMicrotask`) y las despacha juntas en un único `POST /api/cubo/lote`, al estilo del patrón DataLoader. La API las ejecuta en secuencia con la misma conexión por petición.'),
  ...FIGURA('d-ppi-microbatch', 'Consultas agrupadas en un lote y SQL generado por ConsultaCubo', ANCHO - 400, { altoMaxPx: 330 }),
  H2('Implementación'),
  VINETA('`ConsultaCubo.ArmarSql` traduce la consulta a SQL **parametrizado** (`@p0`, `@p1`, …); los nombres de dimensión se validan contra un diccionario y nunca se concatenan valores del usuario.'),
  VINETA('Total sin agrupar: `SELECT COALESCE(SUM(valor), 0)`; con agrupación: `SELECT dims, SUM(valor) … GROUP BY dims`.'),
  VINETA('Una `SqlConnection` por petición (`AddScoped<IDbConnection>`); CORS abierto a GET y POST.'),
  VINETA('`cubo.js` (frontend) y `ConsultaCubo.cs` (backend) son espejos: cualquier cambio de semántica debe aplicarse en ambos.'),
);

// 7. BASE DE DATOS ---------------------------------------------------------------------
add(
  H1('Base de datos SQL Server'),
  TABLA(['Script', 'Contenido', 'Ejecuta'], [
    ['`db/mssql/000_login.sql`', 'Crea la base `dnp_ppi` con `Modern_Spanish_CS_AS` y el login `dnp_ppi_app` con roles mínimos (contraseña por variable `PWD`)', 'sa o equivalente'],
    ['`db/mssql/001_schema.sql`', 'Tabla `dbo.cubo` (`valor FLOAT(53)`, textos `NVARCHAR`)', 'Administrador o login de la app'],
    ['`db/mssql/002_indices.sql`', 'Índice `CLUSTERED COLUMNSTORE` `cci_cubo`', 'Administrador o login de la app'],
    ['`db/mssql/003_datos.sql(.gz)`', '`TRUNCATE` y carga de 611.860 filas en una transacción (≈ 95 MB; viaja comprimido ≈ 8 MB)', 'Administrador o login de la app'],
  ], [3000, 4900, ANCHO - 7900], { tam: 16 }),
  H2('Decisiones de diseño', { salto: false }),
  TABLA(['Decisión', 'Motivo'], [
    ['Tabla única desnormalizada', 'Toda consulta es `WHERE <igualdades> [GROUP BY dims] SUM(valor)`; normalizar no reduce filas (el cubo alcanzable ya está a grano único)'],
    ['Índice columnstore agrupado', 'Comprime dimensiones muy repetidas y agrega en modo batch; la eliminación de segmentos filtra por gobierno y unidad'],
    ['`FLOAT(53)` para el valor', 'Paridad exacta con el double de R y JavaScript (diferencias ≈ 1e-9)'],
    ['Collation `Modern_Spanish_CS_AS`', 'Con collation insensible a tildes, `PACÍFICO` y `PACIFICO` se fusionarían en las agrupaciones sin error'],
    ['Datos como `.sql` en UTF-8 con BOM', 'El servidor solo necesita `sqlcmd`; sin leerlo como UTF-8 las tildes se corromperían (`sqlcmd -f 65001`)'],
  ], [3200, ANCHO - 3200], { tam: 16 }),
  CODIGO(
`sqlcmd -S <host>,1433 -U sa -P '<sa>' -C -v PWD='<clave_app>' -i db/mssql/000_login.sql
sqlcmd -S <host>,1433 -U dnp_ppi_app -P '<clave_app>' -d dnp_ppi -C -b -i db/mssql/001_schema.sql
sqlcmd … -i db/mssql/002_indices.sql
sqlcmd … -i db/mssql/003_datos.sql        # imprime "filas en dbo.cubo: 611860"
sqlcmd … -h -1 -Q "SELECT CASE WHEN N'PACÍFICO'=N'PACIFICO' THEN 'FUSIONA' ELSE 'DISTINTOS' END"`, ANCHO),
);

// 8. PREPARACIÓN DE DATOS -----------------------------------------------------------
add(
  H1('Preparación y carga de datos'),
  TABLA(['Paso', 'Herramienta', 'Resultado'], [
    ['1 · Construir el cubo (aguas arriba)', '`05. Consolidación/1. Consolidar/Código/master.R`', 'Cubo validado y reporte de brechas'],
    ['2 · Publicarlo (decisión manual)', 'Copia a `data/processed/`', '`tabla_indicadores.rds`, catálogos de líneas y gobiernos'],
    ['3 · Catálogos del frontend', '`Rscript scripts/exportar_web.R`', '`web/data/meta.js`, `geo.js` (mapa ya proyectado), `iniciativas.js`'],
    ['4 · Datos para SQL Server', '`python tools/generar_seed_sql.py --gzip` (o `etl/cargar_cubo.py` contra una base)', '`db/mssql/003_datos.sql.gz` con las filas alcanzables'],
    ['5 · Cargar y publicar', 'Ejecutar `003_datos.sql` y republicar la aplicación (incluye el `meta.js` nuevo)', 'Tablero actualizado'],
  ], [3000, 4100, ANCHO - 7100], { tam: 16 }),
  NOTA(['`meta.js` y los datos de SQL Server deben generarse **del mismo `.rds`**: el frontend traduce niveles y arma filtros con `meta.js`, y una desincronización mostraría etiquetas o filtros que no existen en la base.', 'Este repositorio no corrige el cubo: si un dato está mal, se arregla aguas arriba y se vuelve a ejecutar el pipeline. La única excepción es el dataset propio de Iniciativas (`scripts/preparar_iniciativas.R`).'], ANCHO, 'importante'),
  H2('Verificación de paridad'),
  TABLA(['Herramienta', 'Función'], [
    ['`tools/capturar_baseline.py`', 'Congela 374 consultas representativas leyendo el `.rds` (línea base en `tools/baseline/baseline.json`)'],
    ['`tools/comparar_api.py <url>`', 'Ejecuta las 374 consultas contra la API y las compara: esperado 374/374 idénticas'],
    ['`tools/perfilar_cubo.py`', 'Perfila cardinalidades, grano y calidad de datos del cubo'],
  ], [3600, ANCHO - 3600], { tam: 16 }),
);

// 9. FRONTEND --------------------------------------------------------------------------
add(
  H1('Frontend web/'),
  CODIGO(
`web/
├── index.html                    navegación, contenedor de hojas, pie; scripts con ?v=N
├── assets/css/estilos.css        identidad DNP 2026-II
├── assets/js/
│   ├── carga.js     carga de datos estáticos por <script> (funciona también con file://)
│   ├── formato.js   formatos es-CO          tema.js   paleta DNP
│   ├── ui.js        componentes (hero, tarjetas, KPI, estados vacíos)
│   ├── cubo.js      cliente HTTP de la API (micro-batching)
│   ├── graficas.js  gráficas SVG propias    mapa.js   mapa coroplético SVG
│   ├── descargas.js CSV y PNG               app.js    enrutador de hojas
│   └── hojas/       inicio.js · visor.js · descargar.js · iniciativas.js · notas.js
└── data/            meta.js · geo.js · iniciativas.js (generados; no editar a mano)`, ANCHO),
  TABLA(['Aspecto', 'Implementación'], [
    ['Correspondencia con R', 'Cada `.js` replica su equivalente de la app Shiny (`formato.js` ↔ `utils_format.R`, `mapa.js` ↔ `utils_mapa.R`, `hojas/*.js` ↔ `modules/mod_*.R`), salvo `cubo.js`, que ahora espeja `ConsultaCubo.cs`'],
    ['Mapa', 'SVG con la geometría ya proyectada en Web Mercator por `exportar_web.R`; San Andrés y Providencia reubicado en un recuadro; lienzo fijo de clic para filtrar (sin desplazamiento ni zoom)'],
    ['Rutas', 'Relativas (`api/cubo/lote`, `assets/`, `data/`), necesarias para funcionar bajo `/ppi/`'],
    ['Caché del navegador', 'Versión manual en las etiquetas `<script>` y CSS (`?v=N`): al cambiar `web/` hay que subir ese número'],
    ['Ficha territorial', 'Se imprime con el diálogo del navegador («Guardar como PDF»); ya no se genera `.docx` en el servidor'],
    ['Errores de API', 'Si `POST api/cubo/lote` no responde 200 se rechaza la promesa con el código HTTP, en lugar de usar datos de respaldo'],
  ], [2600, ANCHO - 2600], { tam: 16 }),
);

// 10. DESPLIEGUE -----------------------------------------------------------------------
add(
  H1('Despliegue en SICODIS'),
  P('Hay dos entregas independientes: la **base de datos**, para el equipo de bases de datos, y la **aplicación .NET publicada**, para el equipo de IIS. El script `Deploy-Ppi.ps1` puede ejecutar ambas o solo una de ellas.'),
  TABLA(['Fase del script', 'Acciones'], [
    ['1 · Requisitos', 'Hosting Bundle, `sqlcmd`, acceso a la instancia y conexión del login de la aplicación'],
    ['2 · Base de datos', 'Ejecuta `000` solo si se pasa `-SaPassword`; verifica que la base exista y su collation; ejecuta `001`–`003`. Si `dbo.cubo` ya tiene filas, `003` solo las reemplaza con `-Force`'],
    ['3 · Publicación', 'Usa la carpeta publicada (`-PublishPath`) o `dotnet publish`; valida que incluya `web/` (target `CopiarFrontend`)'],
    ['4 · Copia', '`app_offline.htm`, copia de archivos y retiro'],
    ['5 · Cadena de conexión', '`appsettings.Production.json` (o el valor cifrado del esquema SICODIS)'],
    ['6 · IIS', 'Grupo de aplicaciones `ppi` sin código administrado y aplicación anidada `ppi` en el sitio SICODIS; permisos de lectura'],
    ['7 · Verificación', '`/health`, que la raíz sirva el tablero, que `assets/js/cubo.js` llegue como JavaScript (detecta reglas heredadas) y una consulta `POST /api/cubo`'],
  ], [2400, ANCHO - 2400], { tam: 16 }),
  H2('Verificación'),
  CODIGO(
`curl.exe -s -o NUL -w "%{http_code}\`n" https://sicodis.dnp.gov.co/ppi/health     # 200 {"estado":"ok"}
curl.exe -s -o NUL -w "%{http_code}\`n" https://sicodis.dnp.gov.co/ppi/           # 200, el tablero
curl.exe -s -X POST https://sicodis.dnp.gov.co/ppi/api/cubo -H "Content-Type: application/json" ^
  -d "{\\"gobierno\\":[\\"PPI 2023-2026\\"],\\"filtros\\":{\\"indicador\\":\\"total_inversion\\",\\"linea2\\":\\"Total\\"}}"
python tools/comparar_api.py https://sicodis.dnp.gov.co/ppi                      # 374/374`, ANCHO),
  H2('Actualizaciones y reversión'),
  VINETA('Solo cambió la aplicación: republicar, copiar con `app_offline.htm` y reciclar el grupo de aplicaciones; subir `?v=N` si cambió un `.js` o `.css`.'),
  VINETA('Cambió el cubo: regenerar `meta.js` y `003_datos.sql.gz` del mismo `.rds`, recargar la base y republicar.'),
  VINETA('Reversión: restaurar la carpeta publicada anterior; como respaldo funcional, la app R Shiny sigue desplegable aparte.'),
  VINETA('Existe además un despliegue alterno en contenedor (`Dockerfile`, `docker-compose.yml`, Caddy). El código es el mismo en ambos destinos.'),
);

// 11. OPERACIÓN ---------------------------------------------------------------------------
add(
  H1('Diagnóstico y estado'),
  TABLA(['Síntoma', 'Causa habitual', 'Acción'], [
    ['HTTP 500.19', 'Falta el Hosting Bundle (o se instaló antes que IIS), o `rewrite` bloqueado', 'Reparar el Hosting Bundle y reiniciar IIS; desbloquear `rewrite`'],
    ['HTTP 500.30', 'No hay cadena de conexión o es inválida', 'Activar temporalmente `stdoutLogEnabled` y revisar `logs\\stdout`'],
    ['HTTP 502.5', 'Grupo de aplicaciones con código administrado', 'Cambiar a «Sin código administrado»'],
    ['404 en la raíz', 'La publicación no incluyó `web/`', 'Verificar el target `CopiarFrontend`'],
    ['Tablero sin datos; consola: `Unexpected token \'<\'`', 'Reglas de reescritura heredadas (falta `<clear/>`)', 'Ver el capítulo 2'],
    ['500 en `/api/cubo` con `/health` en 200', 'La aplicación no puede leer la base (login)', '`sqlcmd -U dnp_ppi_app -d dnp_ppi -Q "SELECT COUNT(*) FROM dbo.cubo"` → 611860'],
    ['Sectores o departamentos fusionados', 'Base creada sin `CS_AS`', 'Recrear la base con la collation correcta'],
  ], [3000, 3400, ANCHO - 6400], { tam: 15 }),
  H2('Estado observado en producción (29 de diciembre de 2026)'),
  TABLA(['URL', 'Respuesta'], [
    ['`https://sicodis.dnp.gov.co/ppi/`', '200 — tablero operativo (hojas y gráficas renderizan con datos)'],
    ['`https://sicodis.dnp.gov.co/ppi/health`', '200 — `{"estado":"ok"}`'],
    ['`https://sicodis.dnp.gov.co/ppi/swagger/`', '200 — documentación de `/api/cubo`, `/api/cubo/lote` y `/health`'],
  ], [5200, ANCHO - 5200]),
);

// 12. SEGURIDAD ------------------------------------------------------------------------
add(
  H1('Seguridad'),
  TABLA(['Aspecto', 'Estado', 'Recomendación'], [
    ['Transporte', 'HTTPS con el certificado del sitio SICODIS', '—'],
    ['Autenticación', 'No hay: información pública de solo lectura', 'Evaluar límites de tasa si se expone a alto tráfico'],
    ['Superficie de la API', 'Dos endpoints de consulta; `POST` con cuerpo JSON', 'Validar tamaño máximo del lote si se abre a terceros'],
    ['Inyección SQL', 'SQL parametrizado; dimensiones validadas contra un diccionario', 'Mantener la regla en cambios de `ConsultaCubo`'],
    ['Credenciales', 'Esquema de cifrado de SICODIS o archivo de producción; nunca en el repositorio (`.env` ignorado)', 'Autenticación integrada o almacén de secretos'],
    ['Permisos de base', 'Login `dnp_ppi_app` con roles mínimos', '`db_datareader` sobre `dnp_ppi`'],
    ['Archivos publicados', 'Solo `web/`; el `.rds` y los Excel fuente no se publican', '—'],
  ], [2300, 3900, ANCHO - 6200], { tam: 16 }),
);

// 13. ANEXOS ------------------------------------------------------------------------------
add(
  H1('Anexos'),
  H2('Glosario', { salto: false }),
  TABLA(['Término', 'Definición'], [
    ['Columnstore', 'Índice que almacena los datos por columnas, comprimidos, óptimo para agregaciones'],
    ['Cubo cerrado', 'Cubo que trae precalculados el gran total y el marginal de cada dimensión'],
    ['Marginal', 'Fila con una dimensión desagregada y el resto en `Total`/`Totales`'],
    ['Micro-batching', 'Agrupar en una sola petición las consultas emitidas durante el mismo ciclo de eventos'],
    ['PPI', 'Plan Plurianual de Inversiones del Plan Nacional de Desarrollo'],
    ['SDMX', 'Estándar de intercambio de datos estadísticos; aquí, convención de dimensiones con `Total`/`Totales`'],
  ], [2600, ANCHO - 2600]),
);

module.exports = {
  horizontal: false,
  archivo: 'SICODIS_Integracion_PPI_Manual_Tecnico_v1.0.docx',
  meta: {
    titulo: 'MANUAL\nTÉCNICO',
    tituloCorto: 'Manual técnico · Tablero PPI',
    subtitulo: 'Tablero del Plan Plurianual de Inversiones — integración sobre la infraestructura de SICODIS.',
    version: '1.0',
    fecha: 'Diciembre de 2026',
    ilustracion: null,
    publico: 'Dirigido a desarrolladores, administradores de IIS y SQL Server, y equipos de datos.',
  },
  cambios: [
    { version: '1.0', fecha: '12-2026', descripcion: 'Versión inicial: marco de integración sobre SICODIS, hojas del tablero, arquitectura, cubo de indicadores, API con micro-batching, base de datos, preparación de datos y paridad, frontend, despliegue, diagnóstico con estado observado en producción y seguridad.', responsable: 'Subdirección de Distribución de Recursos Territoriales' },
  ],
  firmas: [
    { rol: 'Elaboró', personas: [{ nombre: 'Equipo de desarrollo SICODIS', cargo: 'Contratista – Desarrollo' }] },
    { rol: 'Revisó', personas: [{ nombre: '(Por definir)', cargo: 'Profesional Especializado' }] },
    { rol: 'Aprobó', personas: [{ nombre: 'Jorge Eduardo Martínez', cargo: 'Subdirector de Distribución de Recursos Territoriales' }] },
  ],
  contenido,
};
