/**
 * Manual Técnico — Bitácora de Inversión Pública, integración sobre la
 * infraestructura de SICODIS. Fuente: repositorio pgn-bitacora, rama
 * despliegue-dnp (versión de la API 3.0.0).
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
  P('Este manual describe la arquitectura, el funcionamiento interno, la operación y el despliegue de la **Bitácora de Inversión Pública** (DNP / Dirección de Programación de Inversiones Públicas, DPIP), con énfasis en su **integración sobre la infraestructura de SICODIS**, donde se publica como aplicación anidada en `https://sicodis.dnp.gov.co/bitacora/`.'),
  P('La Bitácora publica el seguimiento trimestral de la inversión del Presupuesto General de la Nación (PGN) y de tres ámbitos complementarios —crédito externo, Sistema General de Participaciones (SGP) y vigencias futuras— a partir de archivos de SIIF Nación, PIIP, SCCI y las áreas técnicas del DNP. Su unidad de trabajo es la **bitácora**: un corte de información a una fecha, que se conserva junto con los cortes anteriores.'),
  H2('Alcance'),
  VINETA('Marco de integración sobre SICODIS: subruta, reglas de reescritura, cifrado de credenciales y despliegue estandarizado.'),
  VINETA('Tablero web y sus ocho secciones.'),
  VINETA('Arquitectura por capas, API REST (.NET 8 + Dapper) y contrato JSON.'),
  VINETA('Modelo de datos en SQL Server (tablas `btcr_*`) y cargue trimestral (ETL en Python).'),
  VINETA('Despliegue en IIS, verificación, diagnóstico y seguridad.'),
  H2('Versión documentada'),
  TABLA(['Elemento', 'Valor'], [
    ['Repositorio', '`pgn-bitacora`'],
    ['Rama de integración con SICODIS', '`despliegue-dnp` (incluye la migración a .NET 8 / SQL Server, el prefijo `btcr_` y el esquema de cifrado de SICODIS)'],
    ['Versión de la API', '3.0.0 (Swagger «API Bitácora PGN»)'],
    ['Antecedente', 'Versión FastAPI + SQLite (rama `main`), retirada en la migración; se mantiene como referencia histórica y para cargas de datos locales'],
    ['Publicación', '`https://sicodis.dnp.gov.co/bitacora/` (aplicación anidada del sitio SICODIS)'],
  ], [3200, ANCHO - 3200]),
  NOTA('Las capturas del tablero se tomaron de una instancia local con los datos más recientes disponibles (corte 2026-IV). La interfaz es la misma que se publica en SICODIS.', ANCHO, 'nota'),
  H2('Documentos relacionados'),
  TABLA(['Documento', 'Ubicación en el repositorio'], [
    ['Arquitectura', '`docs/ARQUITECTURA.md`'],
    ['Despliegue en IIS (guía detallada y resolución de problemas)', '`docs/DESPLIEGUE_IIS.md`'],
    ['Manuales de operación, técnico y de usuario', '`docs/manuales/`'],
    ['Plan e informe de la migración a .NET / SQL Server', '`docs/PLAN_MIGRACION_DOTNET_SQLSERVER.md`, `docs/informes/`'],
    ['Plan de actividades de integración a SICODIS', '`docs/planeacion/PLAN_ACTIVIDADES_ROLES_INTEGRACION_SICODIS.md`'],
    ['Historias de usuario', '`docs/historias_usuario/`'],
  ], [4800, ANCHO - 4800]),
);

// 2. MARCO DE INTEGRACIÓN ---------------------------------------------------------
add(marcoIntegracion({
  nombre: 'La Bitácora de Inversión Pública',
  ancho: ANCHO,
  ruta: '/bitacora',
  pool: 'bitacora',
  carpeta: 'C:\\inetpub\\bitacora',
  base: 'el esquema se instala **dentro de la base de SICODIS**, con todas sus tablas, restricciones e índices prefijados `btcr_` para no colisionar con las de la plataforma',
  login: 'btcr_app',
  script: 'Deploy-Bitacora.ps1',
  proyecto: 'backend/src/PgnBitacora.Api',
  resolucion: '`new URL(\'api\', document.baseURI)`',
  otro: { nombre: 'el Tablero PPI', ruta: '/ppi' },
  precedencia: [
    'Cadena en claro `ConnectionStrings:DnpDpip` (archivo `appsettings*.json` o variable `ConnectionStrings__DnpDpip`), útil en desarrollo.',
    'Si está vacía, se descifra `SecureConfig:EncryptedConnection` y el resultado se inyecta como `ConnectionStrings:DnpDpip`, de modo que el acceso a datos (`Db.cs`) no distingue el origen.',
    'Si no hay ninguna, la primera consulta falla con un mensaje que indica cómo definirla.',
  ],
  parametros: [
    ['`-SqlServer`', '(obligatorio)', 'Instancia de SQL Server'],
    ['`-Database`', '(obligatorio)', 'Base donde se instala el esquema, p. ej. `SICODIS`'],
    ['`-AppUser` / `-AppPassword`', '(obligatorio)', 'Login de lectura de la aplicación (`btcr_app`)'],
    ['`-SiteName`', '`SICODIS`', 'Sitio de IIS que la hospeda'],
    ['`-AppName`', '`bitacora`', 'Nombre de la aplicación anidada → `/bitacora/`'],
    ['`-PhysicalPath`', '`C:\\inetpub\\bitacora`', 'Carpeta física'],
    ['`-PublishPath`', '(carpeta `app\\` del paquete)', 'Usar una publicación ya generada; evita requerir el SDK'],
    ['`-DeployUser` / `-DeployPassword`', 'Autenticación de Windows', 'Cuenta para ejecutar los scripts de base de datos'],
    ['`-OmitirBaseDatos` · `-OmitirDatos` · `-OmitirIIS`', '—', 'Omitir fases'],
    ['`-Force` · `-WhatIf`', '—', 'Recargar datos aunque existan · simular sin cambios'],
  ],
  ejemploDeploy:
`$pw = Read-Host 'Contraseña de btcr_app' -AsSecureString
.\\deploy\\Deploy-Bitacora.ps1 -SqlServer SQLSRV01 -Database SICODIS \`
    -AppUser btcr_app -AppPassword $pw -WhatIf      # primero en seco
# Sin -WhatIf para la corrida real. Paquete: ./tools/generar_paquete.sh
#   → dist/bitacora-despliegue-<versión>.zip  (app\\, db\\mssql\\, deploy\\, LEEME.txt)`,
}));

// 3. EL TABLERO -----------------------------------------------------------------------
add(
  H1('El tablero y sus secciones'),
  P('El tablero es una página única con un encabezado (marca, menú de secciones y selector de bitácora), una portada con los indicadores principales del corte y ocho secciones. Cada sección consume uno o varios endpoints de la API.'),
  ...FIGURA('b-hero', 'Encabezado y portada: (1) menú de secciones, (2) selector de bitácora, (3) indicadores del corte', ANCHO - 400, { altoMaxPx: 285 }),
  TABLA(['Sección', 'Contenido', 'Endpoints principales'], [
    ['Portada', 'Apropiación vigente, compromisos, obligaciones y pagos del año', '`/api/resumen`, `/api/bitacoras`'],
    ['1 · Transformaciones PND', 'Distribución de la inversión por transformación del PND y su ejecución', '`/api/transformaciones`, `/api/transformaciones/{transformador}/componentes`'],
    ['2 · Evolución presupuestal', 'PGN 2022–2026 por componente, % del PIB, tabla jerárquica con desglose', '`/api/evolucion/*`'],
    ['3 · Regionalización', 'Mapa por regiones y departamentos, sectores por región', '`/api/regionalizacion/*`'],
    ['4 · Ejecución', 'Ejecución histórica, sectores, matriz sector × vigencia', '`/api/ejecucion/sectores/*`, `/api/evolucion/inversion_historica`'],
    ['5 · Vigencias futuras', 'Compromisos futuros por sector en pesos constantes y % del PIB', '`/api/vigencias_futuras/*`'],
    ['6 · Ejecución sectorial', 'Tarjetas por sector con evolución mensual e histórica', '`/api/sectorial/*`'],
    ['7 · Crédito externo', 'Portafolio, fuentes, sectores y ejecución por entidad', '`/api/credito/*`'],
    ['8 · SGP', 'Distribución histórica por participación y componentes', '`/api/sgp/*`'],
  ], [2600, 4000, ANCHO - 6600], { tam: 16 }),
);
[
  [1, 'Sección 1 · Distribución por transformaciones del PND'],
  [2, 'Sección 2 · Evolución presupuestal del PGN'],
  [3, 'Sección 3 · Regionalización (mapa Leaflet y tarjetas por región)'],
  [4, 'Sección 4 · Ejecución presupuestal 2022–2026'],
  [5, 'Sección 5 · Vigencias futuras'],
  [6, 'Sección 6 · Ejecución sectorial'],
  [7, 'Sección 7 · Crédito externo'],
  [8, 'Sección 8 · Sistema General de Participaciones'],
].forEach(([n, t], i) => add(
  ...(i % 2 === 0 ? [new (T.docx.Paragraph)({ children: [], pageBreakBefore: true })] : []),
  ...FIGURA(`b-sec${n}`, t, ANCHO - 1400, { altoMaxPx: 330 }),
));

// 4. ARQUITECTURA -------------------------------------------------------------------
add(
  H1('Arquitectura'),
  P('El sistema tiene tres capas —presentación, API y datos— más un proceso de cargue trimestral que escribe directamente en la base. La API es **estrictamente de lectura**.'),
  ...FIGURA('d-bit-arquitectura', 'Arquitectura de la Bitácora integrada en SICODIS', ANCHO - 400, { altoMaxPx: 460 }),
  H2('Componentes'),
  TABLA(['Capa', 'Tecnología', 'Responsabilidad'], [
    ['Presentación', 'HTML autónomo con CSS y JavaScript embebidos; Chart.js 4 y Leaflet 1.9 vendorizados; tipografía Nunito Sans', 'Infografía de ocho secciones, selector de bitácora, modales informativos, impresión a PDF'],
    ['API', '.NET 8 Minimal API, Dapper 2.1, Microsoft.Data.SqlClient, Swashbuckle', '32 rutas GET bajo `/api`, `/health`, Swagger y archivos estáticos del tablero'],
    ['Datos', 'SQL Server (2019 o superior), collation `Modern_Spanish_CS_AS`', '23 tablas `btcr_*` y la vista `btcr_pgn_vista_crosstab`'],
    ['Cargue', 'Python 3 (openpyxl, pyodbc)', 'Lectura de Excel por sección, validación y escritura por bitácora'],
    ['Verificación', 'Python (`tools/`)', 'Paridad de 322 rutas contra línea base, comparación de bases'],
  ], [1700, 3800, ANCHO - 5500], { tam: 16 }),
  H2('Flujo de una petición'),
  ...FIGURA('d-bit-secuencia', 'Secuencia de carga del tablero y consulta a la API bajo /bitacora', ANCHO - 400, { altoMaxPx: 350 }),
  H2('Decisiones de diseño'),
  TABLA(['Decisión', 'Motivo'], [
    ['Dapper con SQL crudo, sin Entity Framework', 'Las consultas son analíticas (CTE recursivas, agregados, pivots); un ORM añadiría una capa de traducción sin beneficio'],
    ['Resultados como **diccionarios**, no DTOs', 'Los alias de columna del SQL son literalmente las claves del JSON: un renombre accidental no puede romper el contrato con el frontend'],
    ['Sin política de nombres JSON y nulos explícitos', 'El frontend lee claves `snake_case` exactas y distingue nulo de ausente'],
    ['El ETL escribe directo en la base', 'Conserva ~2.500 líneas de lectura de Excel probadas; la API no expone escritura'],
    ['Vigencias futuras guardadas en pesos corrientes', 'La API las convierte a constantes de 2026 con el deflactor del PIB; un cambio de deflactores no exige recargar datos'],
    ['Frontend publicado con la API', 'Un único artefacto; el target `CopiarFrontend` del `.csproj` lo incluye en la publicación'],
  ], [3900, ANCHO - 3900], { tam: 16 }),
);

// 5. API -------------------------------------------------------------------------------
add(
  H1('API REST'),
  H2('Estructura del proyecto', { salto: false }),
  CODIGO(
`backend/src/PgnBitacora.Api/
├── Program.cs              cableado: cadena de conexión, JSON, CORS, subruta, Swagger, estáticos
├── Data/                   Db.cs (IDb, Dapper → diccionarios), BitacoraResolver.cs
├── Endpoints/              una clase por sección (MapGroup + MapGet)
├── Services/               VigenciasFuturasChart, MatrizSectores, Resumen, SgpResumen
├── Json/                   DecimalRecortadoConverter
├── Security/               AesEncryptionHelper (esquema SICODIS)
└── web.config              <clear/> de reglas de reescritura heredadas`, ANCHO),
  H2('Canalización de la aplicación'),
  ...PASOS([
    'Resolución de la cadena de conexión (en claro o cifrada) y utilidad `--cifrar`.',
    'Serialización JSON sin política de nombres y con recorte de decimales (`DecimalRecortadoConverter`).',
    'CORS: cualquier origen, **solo método GET**.',
    '`UsePathBase` si se define `Rutas:Base`; redirección 301 de la ruta base sin barra final.',
    'Swagger (habilitado por defecto; se desactiva con `Swagger:Habilitado=false`).',
    'Captura de `BitacoraNoEncontradaException` → HTTP 404 `{ "detail": "Bitácora no encontrada" }`.',
    'Endpoints de las secciones y `/health`.',
    'Archivos estáticos de `frontend/` con lista blanca de extensiones (`.geojson` → `application/geo+json`; sin `ServeUnknownFileTypes`).',
  ]),
  H2('Catálogo de endpoints'),
  P('Todos responden JSON con método GET. Salvo indicación, aceptan `bitacora_id` opcional: sin él, `BitacoraResolver` toma la bitácora más reciente por fecha de corte.'),
  TABLA(['Ruta', 'Parámetros', 'Sección'], [
    ['`/api/bitacoras`', '—', 'Metadatos: lista de cortes'],
    ['`/api/bitacoras/{periodo}`', '`periodo`', 'Metadatos: un corte'],
    ['`/api/resumen`', '`bitacora_id`', 'Portada (KPIs)'],
    ['`/api/transformaciones`', '`bitacora_id`', '1'],
    ['`/api/transformaciones/{transformador}/componentes`', '`transformador`, `bitacora_id`', '1'],
    ['`/api/evolucion/composicion`', '`anio`, `fase`', '2'],
    ['`/api/evolucion/drilldown`', '`concepto`, `anio`, `fase`', '2 (CTE recursiva)'],
    ['`/api/evolucion/tabla_completa` · `/tasa_ejecucion` · `/pct_pib`', '—', '2'],
    ['`/api/evolucion/inversion_historica`', '`bitacora_id`', '2 y 4'],
    ['`/api/regionalizacion/mapa`', '`vigencia`, `bitacora_id`', '3'],
    ['`/api/regionalizacion/sectores`', '`vigencia`, `region`, `bitacora_id`', '3'],
    ['`/api/regionalizacion/departamento/{codigo_dane}`', '`codigo_dane`, `bitacora_id`', '3'],
    ['`/api/regionalizacion/historico`', '`bitacora_id`', '3'],
    ['`/api/ejecucion/sectores/apropiacion` · `/compromisos_pct` · `/obligaciones_pct` · `/pagos_pct` · `/matriz`', '`bitacora_id`', '4'],
    ['`/api/vigencias_futuras/chart` · `/totales`', '`bitacora_id`', '5'],
    ['`/api/sectorial/mensual` · `/historico`', '`sector`, `bitacora_id`', '6'],
    ['`/api/credito/resumen` · `/fuentes` · `/sectores` · `/ejecucion_entidad` · `/ejecucion_historica`', '`bitacora_id`', '7'],
    ['`/api/sgp/resumen` · `/historico` · `/historico_componentes`', '`bitacora_id`', '8'],
    ['`/health`', '—', 'Salud del proceso (no consulta la base)'],
  ], [5300, 2900, ANCHO - 8200], { tam: 15 }),
  H2('Contrato JSON'),
  VINETA('Las claves del JSON son los alias de columna del SQL (`snake_case`).'),
  VINETA('Las fechas se formatean en SQL (`AAAA-MM-DD`): el frontend hace `corte_fecha.split(\'-\')`.'),
  VINETA('Los valores monetarios están en miles de millones de pesos (mmm), salvo que el nombre de la columna indique otra unidad.'),
  VINETA('El orden de las filas es estable: desempates explícitos y collation binaria para reproducir el criterio histórico.'),
  CODIGO(
`GET /bitacora/api/bitacoras
[ { "id": 5, "numero_bitacora": "6", "periodo": "2026-IV", "corte_fecha": "2026-10-31",
    "fuente_principal": "…", "elaborado_por": "DPIP - DNP", "notas": "…", "vigencia": 2026 }, … ]`, ANCHO),
  H2('Servicios de cálculo'),
  TABLA(['Servicio', 'Función'], [
    ['`VigenciasFuturasChart`', 'Agrupa 29 sectores en 6 series, convierte a constantes de 2026 (`valor / deflactor`) y calcula el % del PIB'],
    ['`MatrizSectores`', 'Pivot sector × vigencia a partir de cuatro consultas'],
    ['`Resumen`', 'Indicadores de la portada, con respaldo si falta la fila de ejecución histórica'],
    ['`SgpResumen`', 'Crecimiento interanual y acumulado del SGP'],
  ], [3200, ANCHO - 3200]),
);

// 6. BASE DE DATOS ---------------------------------------------------------------------
add(
  H1('Modelo de datos'),
  P('El eje del modelo es `btcr_metadatos_bitacora`: cada corte tiene un registro y toda tabla de sección cuelga de él por `bitacora_id`, lo que permite conservar varios cortes sin mezclarlos. La serie de evolución presupuestal (sección 2) y el catálogo DANE son independientes del corte.'),
  ...FIGURA('d-bit-modelo', 'Modelo de datos: tablas btcr_* agrupadas por sección', ANCHO - 400, { altoMaxPx: 440 }),
  H2('Reglas que no son negociables'),
  TABLA(['Regla', 'Si se rompe'], [
    ['Collation `Modern_Spanish_CS_AS` (sensible a mayúsculas y tildes)', '`PACÍFICO` y `PACIFICO` se vuelven el mismo valor y las agrupaciones por región fusionan filas, sin error'],
    ['Almacenamiento en `DECIMAL(18,6)`, toda aritmética en `CAST(… AS FLOAT)`', 'Los porcentajes difieren en el último decimal frente a la serie histórica'],
    ['Texto en `NVARCHAR`', 'Se pierden las tildes de regiones, sectores y entidades'],
    ['Divisiones con `NULLIF`', 'SQL Server aborta la consulta con error de división por cero'],
    ['Códigos DANE como texto (`\'05\'`)', 'Se pierde el cero inicial y fallan los cruces con el mapa'],
  ], [4300, ANCHO - 4300], { tam: 16 }),
  H2('Scripts de base de datos'),
  TABLA(['Script', 'Contenido'], [
    ['`db/mssql/001_schema.sql`', '23 tablas, claves foráneas, restricciones `UNIQUE` y `CHECK`, índices. Idempotente, sin `USE`: se instala en la base que se indique'],
    ['`db/mssql/002_views.sql`', 'Vista `btcr_pgn_vista_crosstab` (pivot de la serie PGN por año y fase)'],
    ['`db/mssql/003_seed_dane.sql`', 'Catálogo de 33 departamentos con región'],
    ['`db/mssql/004_datos_iniciales.sql`', 'Datos como sentencias `INSERT` en una sola transacción, con `IDENTITY_INSERT` para conservar los `id`'],
    ['`db/mssql/cargas/`', 'Scripts de carga y reversión por corte para entregar al DBA (p. ej. `2026-II_2026-06-30_carga.sql` / `_rollback.sql`)'],
  ], [3600, ANCHO - 3600], { tam: 16 }),
  NOTA('Si el esquema se instala en una base existente (como la de SICODIS), verifique su collation antes con `SELECT DATABASEPROPERTYEX(\'SICODIS\', \'Collation\')`. Los permisos del login `btcr_app` pueden acotarse a las tablas `btcr_*` (`db_datareader` como mínimo).', ANCHO, 'importante'),
);

// 7. CARGUE ---------------------------------------------------------------------------
add(
  H1('Cargue trimestral de datos (ETL)'),
  P('La información entra por un proceso controlado, trimestral, que lee los Excel fuente y escribe en la base. No hay consumo de servicios externos en tiempo real.'),
  ...FIGURA('d-bit-cargue', 'Orden de ejecución de los cargadores', ANCHO - 400, { altoMaxPx: 300 }),
  H2('Componentes del ETL'),
  TABLA(['Módulo', 'Función'], [
    ['`etl/bases.py`', 'Localiza los archivos por patrón en `data/BASES_BITACORA/<Mes>/<carpeta de sección>/` (los nombres cambian cada trimestre). `python etl/bases.py` lista lo encontrado'],
    ['`etl/db.py`', 'Conexión pyodbc **obligatoriamente** por la variable `DNP_DPIP_CONN`; emula `INSERT OR REPLACE` (`upsert`), `lastrowid` y el vaciado por bitácora'],
    ['`etl/load_*.py`, `importar_pgn.py`', 'Un cargador por sección; validan rangos y abortan señalando la celda exacta'],
    ['`tools/generar_seed_sql.py`', 'Exporta la base a `004_datos_iniciales.sql` para llevarla al servidor solo con `sqlcmd`'],
  ], [3300, ANCHO - 3300], { tam: 16 }),
  CODIGO(
`export DNP_DPIP_CONN="DRIVER={ODBC Driver 18 for SQL Server};SERVER=<host>,1433;\\
DATABASE=<base>;UID=<usuario>;PWD=<clave>;TrustServerCertificate=yes"
python etl/load_bitacora_excel.py --numero 6 --periodo 2026-IV --corte 2026-10-31 \\
       --notas "Corte octubre 2026"          # PRIMERO: crea la bitácora
python etl/importar_pgn.py                  # luego el resto, en el orden indicado`, ANCHO),
  H2('Precedencias y hojas requeridas'),
  VINETA('`load_bitacora_excel.py` va primero porque crea el registro de la bitácora que los demás resuelven como «la más reciente».'),
  VINETA('`load_vigencias_futuras.py` va después: reemplaza la carga parcial de la sección 5 con la serie completa (2025-2054, 29 sectores).'),
  VINETA('Hojas que deben venir en los Excel: `BASE_SIIF_2` (vigencias futuras, con `Valor_VF_Final (Actual)`) y `sectores_por_region` (regionalización). Si faltan, el cargador se detiene: derivarlas de columnas crudas produce cifras incorrectas.'),
  VINETA('`--replace` borra la bitácora y sus datos antes de recargar. **Respalde la base antes de empezar.**'),
  H2('Verificación posterior'),
  CODIGO(
`python tools/compare_apis.py --contra-linea-base      # 322 rutas: sin diferencias de claves ni estado HTTP
python tools/compare_bd.py --a BASE_REF --b BASE_NUEVA --periodo 2026-IV   # opcional, tabla por tabla`, ANCHO),
  P('Tras una carga son esperables diferencias de **valores** (los datos cambiaron); las diferencias de **claves** o de **estado HTTP** indican un problema real. La línea base (`tools/baseline/`) no se regenera para ocultar diferencias.'),
);

// 8. FRONTEND --------------------------------------------------------------------------
add(
  H1('Frontend'),
  TABLA(['Aspecto', 'Implementación'], [
    ['Estructura', '`frontend/index.html` (≈ 230 KB) con CSS y JavaScript embebidos; sin compilación ni empaquetador'],
    ['Librerías', 'Vendorizadas en `frontend/vendor/`: Chart.js (19 gráficas), Leaflet, Font Awesome, Nunito Sans. Funciona sin acceso a CDN'],
    ['Capas geográficas', '`frontend/data/dptos.geojson` y `regiones.geojson`, servidas por la API como `application/geo+json`'],
    ['Mapa base (sección 3)', 'Teselas de CARTO (`basemaps.cartocdn.com/light_all`), que requieren conexión a internet'],
    ['Resolución de la API', '`const API = new URL(\'api\', document.baseURI).pathname` → `/bitacora/api` bajo SICODIS, `/api` en la raíz'],
    ['Acceso a datos', '`af(ruta, respaldo)`: `fetch`; si la respuesta no es OK o no es JSON, usa los datos embebidos en el propio archivo **sin avisar**'],
    ['Selector de bitácora', 'Lista desplegable alimentada por `/api/bitacoras`; al cambiar, recarga las secciones con `bitacora_id` e indica el progreso'],
    ['Ayudas', 'Modales informativos (`infoTexts` + `openInfoModal`), navegación con resaltado de sección activa, botón Imprimir / PDF'],
  ], [2700, ANCHO - 2700], { tam: 16 }),
  NOTA(['El respaldo embebido hace que un fallo del backend se vea como **cifras desactualizadas**, no como un error. Por eso toda verificación debe comprobar que la API responde JSON real (y no los datos embebidos) y que el selector muestra el corte esperado.', 'En la verificación del 29 de diciembre de 2026, las teselas de CARTO devolvían la marca de agua «API KEY REQUIRED» sobre el mapa de la sección 3: el proveedor exige ahora una clave. Se recomienda configurar una clave del proveedor o cambiar a un servicio de teselas institucional.'], ANCHO, 'importante'),
);

// 9. DESPLIEGUE ----------------------------------------------------------------------
add(
  H1('Despliegue en SICODIS'),
  H2('Paquete de despliegue', { salto: false }),
  CODIGO(
`./tools/generar_paquete.sh      # deja dist/bitacora-despliegue-<versión>.zip
bitacora-despliegue/
├── LEEME.txt                   requisitos y comandos
├── deploy/Deploy-Bitacora.ps1  el script de despliegue
├── db/mssql/001…004*.sql       esquema, vista, catálogo DANE y datos
├── app/                        la aplicación publicada, con frontend/
└── docs/DESPLIEGUE_IIS.md`, ANCHO),
  H2('Qué hace el script, fase por fase'),
  TABLA(['Fase', 'Acciones'], [
    ['1 · Requisitos', 'Hosting Bundle registrado (tres comprobaciones), `sqlcmd`, existencia de la base y de su collation, y que `-AppUser` **pueda conectarse** antes de tocar nada'],
    ['2 · Base de datos', 'Ejecuta `001`–`004` (omitible); no recarga datos si ya hay bitácoras, salvo `-Force`; comprueba que el login puede leer las tablas'],
    ['3 · Publicación', 'Usa `app\\` del paquete o ejecuta `dotnet publish`; valida que la publicación incluya `frontend/`'],
    ['4 · Copia', 'Escribe `app_offline.htm` para detener la aplicación y liberar los `.dll`, copia y lo retira'],
    ['5 · Cadena de conexión', 'Genera `appsettings.Production.json` (no lo borra `publish`; .NET asume `Production` si no se define el entorno)'],
    ['6 · IIS', 'Crea o actualiza el grupo de aplicaciones (sin código administrado) y la aplicación anidada; concede lectura a la identidad'],
    ['7 · Verificación', 'Peticiones HTTP a `/health`, la raíz y la API'],
  ], [2400, ANCHO - 2400], { tam: 16 }),
  H2('Configuración de la conexión en el servidor'),
  TABLA(['Opción', 'Dónde', 'Observación'], [
    ['A · Archivo de producción', '`appsettings.Production.json` junto al `.dll`', 'La usa el script; conservarlo en actualizaciones manuales'],
    ['B · Variable de entorno', '`<environmentVariables>` en `web.config`', '`publish` regenera `web.config`: hay que volver a añadirla'],
    ['C · Cifrada (SICODIS)', '`SecureConfig:EncryptedConnection` en `appsettings.json`', 'Evita la cadena legible; ver el capítulo 2'],
    ['Autenticación integrada', 'Cadena con `Integrated Security=true`', 'Recomendada si SQL Server está en el dominio: sin contraseña que rotar'],
  ], [2700, 3600, ANCHO - 6300], { tam: 16 }),
  H2('Actualizaciones y reversión'),
  VINETA('Solo cambió la aplicación: `dotnet publish backend/src/PgnBitacora.Api -c Release -o publicar`, copiar con `app_offline.htm` y reciclar el grupo de aplicaciones (o volver a ejecutar el script con `-OmitirBaseDatos`).'),
  VINETA('Nuevo corte de datos: cargar en desarrollo, regenerar `004_datos_iniciales.sql` o entregar al DBA los scripts de `db/mssql/cargas/` con su reversión.'),
  VINETA('Reversión: conservar la carpeta publicada anterior y restaurarla; para datos, el script `_rollback.sql` del corte o el respaldo previo.'),
  VINETA('Existe además un despliegue alterno en contenedor (`docker-compose.yml`, Caddy, red interna de SQL Server). El código es idéntico en ambos destinos.'),
);

// 10. OPERACIÓN Y DIAGNÓSTICO -----------------------------------------------------------
add(
  H1('Verificación, diagnóstico y estado'),
  H2('Verificación tras desplegar', { salto: false }),
  CODIGO(
`curl.exe -s -o NUL -w "%{http_code}\`n" https://sicodis.dnp.gov.co/bitacora/health          # 200
curl.exe -s -o NUL -w "%{http_code}\`n" https://sicodis.dnp.gov.co/bitacora/                # 200
curl.exe -s https://sicodis.dnp.gov.co/bitacora/api/bitacoras | Select-Object -First 1     # JSON
python tools/compare_apis.py --contra-linea-base --base-b https://sicodis.dnp.gov.co/bitacora`, ANCHO),
  H2('Diagnóstico'),
  TABLA(['Síntoma', 'Causa habitual'], [
    ['HTTP 500.19', 'Falta el Hosting Bundle o se instaló antes que IIS; o la sección `rewrite` está bloqueada'],
    ['HTTP 500.30 (no arranca)', 'Falla al iniciar, casi siempre la cadena de conexión; activar temporalmente `stdoutLogEnabled="true"`'],
    ['HTTP 502.5', 'El grupo de aplicaciones no está en «Sin código administrado»'],
    ['404 en la raíz', 'La publicación no incluyó `frontend/`'],
    ['Mapa en blanco', 'No llegan los `.geojson` (tipo MIME) o fallan las teselas del mapa base'],
    ['El tablero carga pero las cifras no corresponden al corte', 'La API no responde JSON (reglas heredadas, error 4xx/5xx) y el frontend usa los datos embebidos'],
    ['500 en `/api/*` con `/health` en 200', 'La aplicación corre pero no puede leer la base: login inexistente, huérfano tras un restore o sin `db_datareader`'],
  ], [4300, ANCHO - 4300], { tam: 16 }),
  CODIGO(
`# Comprobar el acceso del login de la aplicación desde el servidor de IIS
sqlcmd -S <instancia> -U btcr_app -P '<clave>' -d SICODIS -Q "SELECT COUNT(*) FROM dbo.btcr_metadatos_bitacora"`, ANCHO),
  H2('Estado observado en producción (29 de diciembre de 2026)'),
  TABLA(['URL', 'Respuesta'], [
    ['`https://sicodis.dnp.gov.co/bitacora/`', '200 — carga el tablero (título «2026-I»)'],
    ['`https://sicodis.dnp.gov.co/bitacora/health`', '**403 Forbidden** (página de error de IIS)'],
    ['`https://sicodis.dnp.gov.co/bitacora/api/bitacoras`', '**403 Forbidden** (página de error de IIS)'],
  ], [5600, ANCHO - 5600]),
  NOTA(['Con la API inaccesible, el tablero publicado no puede consultar la base: muestra los **datos embebidos** en el archivo HTML, sin ningún aviso al usuario.', 'El 403 lo emite IIS antes de llegar a la aplicación, incluso para `/health`, que no consulta la base. Conviene revisar en el servidor: que la aplicación anidada use el grupo de aplicaciones con el módulo `AspNetCoreModuleV2` (handler `aspNetCore`), las reglas de autorización o filtrado de solicitudes heredadas del sitio padre y los permisos de la carpeta; y volver a ejecutar `Deploy-Bitacora.ps1` con su fase de verificación.'], ANCHO, 'importante'),
);

// 11. SEGURIDAD -----------------------------------------------------------------------
add(
  H1('Seguridad'),
  TABLA(['Aspecto', 'Estado', 'Recomendación'], [
    ['Transporte', 'HTTPS con el certificado del sitio SICODIS', '—'],
    ['Autenticación', 'No hay: la información es pública y la API solo lee', 'Los endpoints están agrupados (`MapGroup`) para agregar autenticación con un cambio puntual si se requiere'],
    ['Métodos HTTP', 'Solo GET (CORS restringido a GET)', '—'],
    ['Inyección SQL', 'Consultas parametrizadas; ningún valor del usuario se concatena', 'Mantener la regla en endpoints nuevos'],
    ['Credenciales', 'Cifrado del esquema SICODIS en `appsettings.json` o archivo de producción fuera del repositorio', 'Autenticación integrada o almacén de secretos; no versionar valores de producción'],
    ['Permisos de base', 'Login dedicado `btcr_app` con `db_datareader`', 'Acotar a las tablas `btcr_*` en la base compartida'],
    ['Archivos publicados', 'Solo `frontend/`, con lista blanca de extensiones; los Excel fuente no se publican', 'No activar `ServeUnknownFileTypes`'],
    ['Registros', '`stdoutLogEnabled="false"` por defecto', 'Activarlo solo para diagnóstico: crece sin límite'],
  ], [2300, 3900, ANCHO - 6200], { tam: 16 }),
);

// 12. ANEXOS -----------------------------------------------------------------------------
add(
  H1('Anexos'),
  H2('Glosario', { salto: false }),
  TABLA(['Término', 'Definición'], [
    ['ANCM', 'ASP.NET Core Module (AspNetCoreModuleV2): módulo de IIS que hospeda aplicaciones .NET'],
    ['Aplicación anidada', 'Aplicación de IIS que cuelga de una ruta de otro sitio y hereda su dominio y certificado'],
    ['Bitácora', 'Corte de información a una fecha; unidad de cargue y consulta del sistema'],
    ['Hosting Bundle', 'Instalador de .NET que incluye el runtime y el módulo de IIS'],
    ['mmm', 'Miles de millones de pesos'],
    ['PathBase', 'Ruta base con la que ASP.NET Core atiende la aplicación (p. ej. `/bitacora`)'],
    ['PIIP / SIIF / SCCI', 'Plataforma Integrada de Inversión Pública · Sistema Integrado de Información Financiera · Sistema de Crédito'],
    ['SPA', 'Aplicación de página única, como el portal SICODIS'],
  ], [2600, ANCHO - 2600]),
);

module.exports = {
  horizontal: false,
  archivo: 'SICODIS_Integracion_Bitacora_Manual_Tecnico_v1.0.docx',
  meta: {
    titulo: 'MANUAL\nTÉCNICO',
    tituloCorto: 'Manual técnico · Bitácora',
    subtitulo: 'Bitácora de Inversión Pública — integración sobre la infraestructura de SICODIS.',
    version: '1.0',
    fecha: 'Diciembre de 2026',
    ilustracion: null,
    publico: 'Dirigido a desarrolladores, administradores de IIS y SQL Server, y equipos de operación.',
  },
  cambios: [
    { version: '1.0', fecha: '12-2026', descripcion: 'Versión inicial: marco de integración sobre SICODIS (subruta, reglas de reescritura, cifrado y despliegue), tablero y secciones, arquitectura, API, modelo de datos, cargue trimestral, frontend, despliegue, diagnóstico con estado observado en producción y seguridad.', responsable: 'Subdirección de Distribución de Recursos Territoriales' },
  ],
  firmas: [
    { rol: 'Elaboró', personas: [{ nombre: 'Equipo de desarrollo SICODIS', cargo: 'Contratista – Desarrollo' }] },
    { rol: 'Revisó', personas: [{ nombre: '(Por definir)', cargo: 'Profesional Especializado' }] },
    { rol: 'Aprobó', personas: [{ nombre: 'Jorge Eduardo Martínez', cargo: 'Subdirector de Distribución de Recursos Territoriales' }] },
  ],
  contenido,
};
