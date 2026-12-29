/**
 * Contenido del Manual Técnico de SICODIS – Versión 1.0.
 * Orientación: consumo de servicios (API) y frontend Angular.
 * El catálogo de endpoints y la matriz de rutas se generan desde el código (lib/inventario.js).
 */
const T = require('../lib/plantilla');
const { metodosApi, endpointsIac, rutas } = require('../lib/inventario');
const { P, H1, H2, H3, VINETA, PASOS, NOTA, TABLA, CODIGO, ESPACIO, anchoUtil } = T;

const HORIZONTAL = false;
const ANCHO = anchoUtil(HORIZONTAL); // ≈ 10080 DXA
const BASE_API = 'https://sicodis.dnp.gov.co/apiws/ApiSicodisNew';

const contenido = [];
const add = (...b) => b.flat().forEach((x) => contenido.push(x));

// 1. INTRODUCCIÓN ------------------------------------------------------------
add(
  H1('Introducción'),
  H2('Propósito', { salto: false }),
  P('Este manual describe la arquitectura técnica del frontend de SICODIS (Sistema de Información y Consulta de Distribuciones de Recursos) y la forma de consumir los servicios web que lo alimentan. Sirve de referencia para desarrollar, mantener, desplegar e integrar el sistema.'),
  H2('Alcance'),
  VINETA('Arquitectura de la solución y stack tecnológico.'),
  VINETA('Entorno de desarrollo, compilación y despliegue (incluido SSR).'),
  VINETA('Autenticación de la aplicación (token público) y de usuarios (sesión nominal y permisos).'),
  VINETA('Consumo de servicios: convenciones, catálogo de endpoints por sistema, manejo de errores y caché.'),
  VINETA('Arquitectura del frontend: estructura, rutas, servicios, patrones de componentes y lineamientos de interfaz.'),
  VINETA('Administración técnica, guías de extensión, pruebas y problemas conocidos.'),
  P('Fuera de alcance: la implementación interna de los servicios backend (`apiws`) y de la base de datos, que son responsabilidad del equipo de servicios.'),
  H2('Público objetivo'),
  P('Desarrolladores frontend, integradores de servicios, personal de soporte y de infraestructura de la Subdirección de Distribución de Recursos Territoriales y de la Oficina de Tecnologías del DNP.'),
  H2('Documentos relacionados'),
  TABLA(['Documento', 'Ubicación'], [
    ['Manual de Usuario v4', '`docs/manuales/SICODIS_Manual_de_Usuario_v4.docx`'],
    ['Guía del repositorio para asistentes y desarrolladores', '`CLAUDE.md`'],
    ['Documentación del servicio de API', '`src/app/services/README.md`'],
    ['Plan de autenticación', '`PLAN_AUTENTICACION_SICODIS.md`'],
    ['Sistema de diseño y marca PND 2026', '`docs/DESIGN-SYSTEM.md`, `docs/marca-pnd-2026/`'],
    ['Especificación de los servicios (Swagger)', '`https://sicodis.dnp.gov.co/apiws/swagger/v1/swagger.json`'],
  ], [4200, ANCHO - 4200]),
);

// 2. ARQUITECTURA --------------------------------------------------------------
add(
  H1('Arquitectura de la solución'),
  H2('Vista general', { salto: false }),
  P('SICODIS es una aplicación web de página única (SPA) construida con Angular 18 y renderizado del lado del servidor (SSR) mediante `@angular/ssr` y Express. El navegador descarga la aplicación y esta consume, vía HTTPS, los servicios REST publicados en `apiws`, que a su vez consultan las bases de datos de SGP, SGR y PGN.'),
  CODIGO(
`  Navegador (Angular SPA)
        │  HTTPS + Authorization: Bearer <token>
        ▼
  Servidor SSR (Node.js / Express · dist/sicodis/server/server.mjs)
        │  (en desarrollo: proxy.conf.js  /api/* → https://sicodis.dnp.gov.co/*)
        ▼
  apiws  ─┬─ /apiws/auth/login             token público de la aplicación
          ├─ /apiws/auth/usuario/*         sesión nominal de funcionarios
          └─ /apiws/ApiSicodisNew/*        servicios de consulta (SGR, SGP, PGN…)
                   │
                   ▼
           Bases de datos SGR · SGP · PGN`, ANCHO),
  ESPACIO(),
  H2('Stack tecnológico'),
  TABLA(['Componente', 'Tecnología', 'Versión'], [
    ['Framework', 'Angular (componentes standalone, sin NgModules)', '18.1'],
    ['Lenguaje', 'TypeScript (modo estricto, plantillas estrictas)', '5.5'],
    ['Renderizado en servidor', '@angular/ssr + Express', '18.1 / 4.18'],
    ['Componentes de interfaz', 'PrimeNG (tema propio `src/theme/sicodis-theme.scss`)', '18.0'],
    ['Utilidades CSS', 'Tailwind CSS con plugin PrimeUI', '3.4'],
    ['Gráficas', 'Chart.js + chartjs-plugin-datalabels (registro global); ngx-gauge', '4.4 / 2.2'],
    ['Mapas', 'Leaflet con capas GeoJSON de departamentos, municipios y capitales', '1.9'],
    ['Programación reactiva', 'RxJS', '7.8'],
    ['Exportación', 'ExcelJS (Excel) y generación de PDF en cliente (ficha municipal)', '4.4'],
    ['Pruebas', 'Jasmine + Karma', '—'],
  ], [2600, 5800, ANCHO - 8400]),
  H2('Principios de diseño'),
  VINETA('**Componentes standalone:** cada componente declara explícitamente sus dependencias en `imports`.'),
  VINETA('**Servicio de API único:** `SicodisApiService` concentra la mayoría de los endpoints de consulta y sus interfaces tipadas; los procesos transaccionales tienen servicios propios (IAC, parámetros).'),
  VINETA('**Estado local:** no hay un store centralizado; cada componente maneja su estado con propiedades, `signal()` o `BehaviorSubject`.'),
  VINETA('**Degradación controlada:** ante errores del API los componentes muestran mensajes o datos de referencia para que la interfaz no se rompa.'),
);

// 3. ENTORNO -------------------------------------------------------------------
add(
  H1('Entorno de desarrollo y despliegue'),
  H2('Requisitos', { salto: false }),
  TABLA(['Herramienta', 'Detalle'], [
    ['Node.js', 'Versión 22 LTS (compatible con Angular 18).'],
    ['npm', 'Incluido con Node.js.'],
    ['Angular CLI', 'Se usa la del proyecto mediante `npx ng` o los scripts de npm.'],
    ['Git', 'Control de versiones; flujo de ramas de funcionalidad con integración a `main`.'],
    ['Navegador', 'Chrome o Edge recientes (también requerido por Karma).'],
  ], [2600, ANCHO - 2600]),
  H2('Comandos'),
  TABLA(['Comando', 'Uso'], [
    ['`npm install`', 'Instala las dependencias.'],
    ['`npm start`', 'Servidor de desarrollo en `http://localhost:4200/` con proxy.'],
    ['`npm run build`', 'Compilación de producción en `dist/sicodis/` (navegador y servidor).'],
    ['`npm run build:preview`', 'Compilación optimizada con el entorno de vista previa.'],
    ['`npm run watch`', 'Compilación continua en modo desarrollo.'],
    ['`npm test`', 'Pruebas unitarias con Karma.'],
    ['`npm run serve:ssr:SICODIS`', 'Ejecuta el servidor SSR compilado (`dist/sicodis/server/server.mjs`).'],
  ], [3400, ANCHO - 3400]),
  H2('Configuraciones de entorno'),
  P('Los archivos de `src/environments/` definen, entre otros, el proveedor de autenticación de usuarios. Ningún componente depende de la implementación concreta: basta con cambiar el proveedor.'),
  TABLA(['Archivo', 'Uso', 'Proveedor de sesión'], [
    ['`environment.ts`', 'Producción', '`legacy` (puente del proyecto .NET anterior)'],
    ['`environment.development.ts`', '`ng serve`', '`apiws` (endpoint real `/apiws/auth/usuario`)'],
    ['`environment.preview.ts`', 'Despliegues de vista previa', '`apiws`'],
  ], [3300, 2600, ANCHO - 5900]),
  ESPACIO(),
  P('Parámetros comunes: `minutosSesion` (30, inactividad que cierra la sesión) y `minutosUmbralRenovacion` (5, minutos restantes por debajo de los cuales se renueva el token del usuario). El proveedor `mock` existe solo para pruebas locales y no debe habilitarse fuera de desarrollo.'),
  H2('Proxy de desarrollo'),
  P('`proxy.conf.js` reescribe `/api/*` hacia `https://sicodis.dnp.gov.co/*` (cambia el origen para evitar CORS y ajusta cookies para localhost). La regla `/api/eficiencias` se declara antes y apunta a un backend local (`http://localhost:3000`).'),
  NOTA('Los endpoints de sesión de usuario (`/apiws/auth/usuario/*`) se consumen con URL absoluta: la ruta a través del proxy (`/api/...`) devuelve 404 para ellos. El servidor permite CORS desde localhost.', ANCHO, 'importante'),
  H2('Compilación y despliegue'),
  VINETA('Salida: `dist/sicodis/browser` (archivos estáticos con nombres con hash) y `dist/sicodis/server` (servidor SSR).'),
  VINETA('Presupuestos de tamaño (budgets): advertencia en 900 kB y error en 4 MB para el paquete inicial.'),
  VINETA('El servidor SSR requiere Node.js en el entorno de despliegue; los recursos estáticos pueden servirse desde el mismo proceso Express.'),
  VINETA('Antes de desplegar: `npm run build` sin errores y verificación funcional en navegador de los módulos modificados.'),
);

// 4. AUTENTICACIÓN ------------------------------------------------------------
add(
  H1('Autenticación y autorización'),
  P('SICODIS maneja dos niveles de autenticación independientes:'),
  TABLA(['Nivel', 'Propósito', 'Almacenamiento'], [
    ['Token de aplicación', 'Autoriza el consumo de los servicios de consulta pública. Se obtiene automáticamente, sin intervención del usuario.', '`localStorage` (token y fecha de expiración)'],
    ['Sesión de usuario', 'Identifica al funcionario y sus permisos para las pantallas de Administración.', '`sessionStorage` (muere al cerrar el navegador)'],
  ], [2400, 4800, ANCHO - 7200]),
  H2('Token de aplicación'),
  ...PASOS([
    '**Arranque:** `app.initializer.ts` (`APP_INITIALIZER`) verifica si existe un token vigente en `localStorage`.',
    '**Auto-login:** si no existe o expiró, `AuthService.autoLogin()` invoca `POST /apiws/auth/login` con las credenciales públicas de la aplicación.',
    '**Almacenamiento:** se guardan el token y su fecha de expiración (`expires_in`).',
    '**Renovación:** se programa la renovación dos minutos antes de expirar (a los 28 minutos para un token de 30).',
    '**Interceptor:** `auth.interceptor.ts` agrega `Authorization: Bearer <token>` a todas las peticiones, salvo `/auth/login` y las de sesión de usuario. Si el token no es válido, obtiene uno nuevo antes de reenviar la petición.',
  ]),
  NOTA('Las credenciales públicas de la aplicación están en el código cliente y solo dan acceso a información pública. No deben reutilizarse para operaciones transaccionales.', ANCHO, 'importante'),
  H3('Mensajes de error del interceptor'),
  TABLA(['Código HTTP', 'Mensaje mostrado al usuario'], [
    ['0', 'Error de conexión. Verifique su conexión a internet e intente nuevamente.'],
    ['403', 'No tiene permisos para acceder a esta información.'],
    ['404', 'El recurso solicitado no fue encontrado.'],
    ['≥ 500', 'Error en el servidor. Intente nuevamente en unos momentos.'],
    ['Otros', 'No fue posible obtener la información. Intente nuevamente.'],
  ], [2000, ANCHO - 2000]),
  H2('Sesión de usuario (funcionarios)'),
  P('La pantalla `/autenticacion` (`LoginComponent`) usa `UserAuthService`, que delega en un proveedor intercambiable (`UserAuthProvider`): `ApiwsAuthProvider`, `LegacyAspxAuthProvider` o `MockAuthProvider`, según el entorno.'),
  TABLA(['Operación', 'Endpoint (proveedor apiws)', 'Detalle'], [
    ['Iniciar sesión', '`POST /apiws/auth/usuario/login`', 'Cuerpo `{ login, clave }`. Respuesta: `access_token`, `usuario`, `roles`, `permisos[]`, `menu[]` y vigencia.'],
    ['Renovar', '`POST /apiws/auth/usuario/renovar`', 'Con el token vigente; devuelve nuevo token y vigencia.'],
    ['Cerrar sesión', '`POST /apiws/auth/usuario/logout`', 'Invalida el token en el servidor y limpia `sessionStorage`.'],
  ], [2000, 3800, ANCHO - 5800]),
  ESPACIO(),
  CODIGO(
`// Modelo de sesión (src/app/auth/auth.models.ts)
export interface SesionUsuario {
  usuario: string;
  nombre: string;
  roles: string[];
  permisos: string[];   // formato RECURSO:ACCION, p. ej. 'ADMIN_CONFIGURACION:VER'
  token: string;
  expiraEn: number;     // epoch en milisegundos
}`, ANCHO),
  H2('Autorización por pantalla'),
  P('Las rutas protegidas declaran `canActivate: [authGuard, paginaGuard]` y el permiso requerido en `data.permiso`:'),
  VINETA('`authGuard`: exige una sesión de usuario vigente; si no existe, redirige a `/autenticacion` conservando la ruta solicitada.'),
  VINETA('`paginaGuard`: llama a `UserAuthService.verificarAcceso(permiso)`. Con el proveedor apiws la verificación se resuelve en el cliente a partir de `permisos[]`. El resultado `OK` permite el acceso; `NOK` redirige a `/acceso-limitado` y `UNOK` a `/acceso-no-autorizado`.'),
  VINETA('En el servidor (SSR) los guards permiten el paso; la verificación real ocurre en el navegador.'),
  CODIGO(
`{ path: 'admin-config', component: AdminConfigComponent,
  canActivate: [authGuard, paginaGuard],
  data: { breadcrumb: 'Administración', permiso: 'ADMIN_CONFIGURACION:VER' } }`, ANCHO),
  NOTA('Los códigos de permiso de las pantallas de distribución SGR e IAC siguen la convención `RECURSO:ACCION`, pero están pendientes de confirmación con el equipo de servicios.', ANCHO, 'nota'),
);

// 5. CONSUMO DE SERVICIOS ------------------------------------------------------
const api = metodosApi();
const DESCR_MODULO = {
  sgr: ['SGR – Presupuesto, recaudo y distribución', 'Vigencias y bienios, resumen por concepto de gasto, recaudo mensual y de directas, presupuesto frente a recaudo, comparador entre entidades y alertas de caja.'],
  sgrfun: ['SGR – Funcionamiento (Administración y SSEC)', 'Siglas, diccionario, presupuesto, ejecución, caja y descargas del reporte de funcionamiento, fiscalización y SSEC.'],
  sgrplanrecursos: ['SGR – Plan de recursos', 'Vigencias (periodos de diez años), beneficiarios, detalle y descarga del plan de recursos.'],
  sgrplanbienal: ['SGR – Plan bienal de caja', 'Vigencias (bienios), beneficiarios, detalle mensual y descarga del plan bienal de caja.'],
  sgp: ['SGP – Participaciones', 'Vigencias, resumen de participaciones, documentos y anexos, detalle presupuestal, ficha comparativa, histórico, ficha municipal y descargas.'],
  sgpindigenas: ['SGP – Resguardos indígenas', 'Vigencias, departamentos, municipios, resguardos, resumen general y descarga de detalle de la AESGPRI.'],
  pgn: ['PGN – Regionalización y seguimiento', 'Vigencias, periodos, regiones, departamentos, fuentes, sectores, entidades y proyectos; resúmenes y tablas regionalizadas.'],
  pgnprog: ['PGN – Programación', 'Servicios de la regionalización de la programación presupuestal.'],
  geovisor: ['Geovisor', 'Resumen por fuente para departamento o municipio (mapa de recursos).'],
  eficiencias: ['SGP – Eficiencias', 'Indicadores de eficiencia fiscal y administrativa (en desarrollo se atienden con backend local o datos simulados).'],
  sgrdistribucion: ['SGR – Distribución (carga, parámetros y ejecución)', 'Insumos, parámetros versionados y corridas del cálculo de la distribución. **Backend en construcción:** los componentes operan con simulación (`simularCarga`, `simularParametros`, `simularEjecucion`).'],
};
const ORDEN = ['sgr', 'sgrfun', 'sgrplanrecursos', 'sgrplanbienal', 'sgp', 'sgpindigenas', 'pgn', 'pgnprog', 'geovisor', 'eficiencias', 'sgrdistribucion'];

add(
  H1('Consumo de servicios'),
  H2('URL base y convenciones', { salto: false }),
  TABLA(['Elemento', 'Valor / regla'], [
    ['URL base de consulta', `\`${BASE_API}\``],
    ['Autenticación', 'Encabezado `Authorization: Bearer <token>` (agregado por el interceptor).'],
    ['Formato', 'JSON (UTF-8). Las descargas responden binario (`Blob`) con el nombre en `Content-Disposition`.'],
    ['Caché del navegador', 'Las consultas envían `Cache-Control: no-cache, no-store, must-revalidate`, `Pragma: no-cache` y `Expires: 0`.'],
    ['Parámetros', 'Por ruta (`/sgp/resumen/{anio}/{depto}/{muni}`) o por query string, según el endpoint.'],
    ['Vigencias', 'En varios servicios `idvigencia` es un **identificador**, no el año (p. ej. 12 = 2025). Use siempre el catálogo de vigencias del servicio.'],
    ['Códigos DIVIPOLA', 'Municipios con cinco dígitos y departamentos con dos, como **texto**, conservando el cero inicial (05 Antioquia, 08 Atlántico). Algunos servicios esperan el departamento en formato de cinco dígitos.'],
    ['Valores centinela', '`-99999` significa «sin dato»: no debe sumarse ni graficarse; se muestra como «Sin dato».'],
    ['Selección «Todos»', 'Los filtros usan `0` o `-1` para el consolidado, según el servicio.'],
    ['Tipos', 'Algunos porcentajes llegan como texto y algunos arreglos pueden ser `null`: normalice antes de operar.'],
  ], [2600, ANCHO - 2600]),
  H2('Patrón de consumo en un componente'),
  CODIGO(
`private readonly api = inject(SicodisApiService);
private readonly destroyRef = inject(DestroyRef);
isLoading = signal(false);

cargar(anio: number, depto: string, muni: string): void {
  this.isLoading.set(true);
  this.api.getSgpResumenParticipaciones(anio, depto, muni)
    .pipe(takeUntilDestroyed(this.destroyRef))
    .subscribe({
      next: (data) => { this.procesar(data); this.isLoading.set(false); },
      error: (err) => {
        console.error('Error API:', err);
        this.usarDatosDeReferencia();   // la interfaz no debe romperse
        this.isLoading.set(false);
      },
    });
}`, ANCHO),
  H2('Descarga de archivos'),
  CODIGO(
`this.api.getSgpDescargarArchivo(idArchivo).subscribe((resp: HttpResponse<Blob>) => {
  const nombre = /filename="?([^";]+)/.exec(resp.headers.get('Content-Disposition') ?? '')?.[1];
  const enlace = document.createElement('a');
  enlace.href = URL.createObjectURL(resp.body!);
  enlace.download = nombre ?? 'archivo.xlsx';
  enlace.click();
  URL.revokeObjectURL(enlace.href);
});`, ANCHO),
  H2('Caché en el cliente'),
  P('Algunos métodos guardan respuestas en `localStorage` para evitar consultas repetidas (por ejemplo, siglas y diccionarios, y el resumen del Geovisor). **La clave de caché debe incluir todos los parámetros de la consulta**: una clave incompleta hace que consultas distintas compartan resultado (caso corregido en el Geovisor, cuya clave debe incluir año, departamento y entidad).'),
  H2('Ejemplo con curl'),
  CODIGO(
`# 1. Obtener token de aplicación
curl -X POST https://sicodis.dnp.gov.co/apiws/auth/login \\
     -H "Content-Type: application/json" -d '{ ...credenciales públicas... }'

# 2. Consumir un servicio de consulta
curl -H "Authorization: Bearer $TOKEN" \\
     ${BASE_API}/sgp/vigencias`, ANCHO),
  H2('Catálogo de servicios por sistema'),
  P(`El siguiente catálogo se generó automáticamente a partir de \`src/app/services/sicodis-api.service.ts\` (${api.length} métodos con endpoint). Las rutas son relativas a la URL base; \`{param}\` indica un parámetro de ruta. La especificación oficial de modelos y respuestas está en el Swagger del API.`),
);
ORDEN.forEach((mod) => {
  const filas = api.filter((m) => m.modulo === mod);
  if (!filas.length) return;
  const [titulo, desc] = DESCR_MODULO[mod] || [mod, ''];
  add(
    H3(`${titulo} (/${mod})`),
    P(desc, { after: 80 }),
    TABLA(['Método del servicio', 'Verbo', 'Endpoint', 'Respuesta'],
      filas.map((m) => [
        `\`${m.nombre}\`${m.descripcion ? `\n${m.descripcion}` : ''}`,
        m.verbo,
        `${m.endpoint}${m.endpointsExtra.length ? `\n+ ${m.endpointsExtra.join('\n+ ')}` : ''}`,
        m.blob ? 'Archivo (Blob)' : m.tipo,
      ]),
      [3700, 800, 3300, ANCHO - 7800], { tam: 15 }),
    ESPACIO(160),
  );
});
add(
  H3('SGR – Instrucción de Abono a Cuenta (/api/sgr/iac)'),
  P('Servicio propio `SgrIacService` (`src/app/services/sgr-iac.service.ts`) y `SgrIacNotificacionesService`. Ciclo: crear la IAC → cargar los insumos de MHCP, ANH, ANM y MME (Funcionamiento y Fiscalización opcional) → calcular → revisar resultado y variaciones → enviar a validación (irreversible).', { after: 80 }),
  TABLA(['Operación', 'Endpoint'], endpointsIac().map((e) => [`\`${e.nombre}\``, e.endpoint]), [3000, ANCHO - 3000], { tam: 15 }),
  ESPACIO(),
  NOTA('Mientras no exista el backend de `sgrdistribucion/*`, los servicios de carga, parámetros y ejecución usan banderas de simulación (`simularCarga = true`, `simularParametros = true`, `simularEjecucion = true`). Al publicarse los endpoints basta con desactivarlas; las firmas de los métodos ya corresponden al contrato esperado.', ANCHO, 'importante'),
);

// 6. FRONTEND ------------------------------------------------------------------
const rs = rutas();
add(
  H1('Arquitectura del frontend'),
  H2('Estructura del proyecto', { salto: false }),
  CODIGO(
`src/
├── app/
│   ├── components/        componentes standalone por sistema (sgp-*, sgr-*, pgn-*),
│   │                      generales (home, header, footer, faq, sitemap, mapa-recursos)
│   │                      y administración (admin-config, login, acceso-*)
│   ├── services/          sicodis-api.service.ts, config.service.ts, sgr-iac*.service.ts,
│   │                      sgr-parametros.service.ts, sgr-presupuesto.service.ts
│   ├── auth/              sesión de usuario: servicio, proveedores, almacenamiento, modelos
│   ├── guards/            auth.guard.ts, pagina.guard.ts, admin.guard.ts
│   ├── models/            modelos de dominio (IAC, presupuesto SGR)
│   ├── utils/             pipes de formato, funciones SGR, estructura jerárquica
│   ├── data/              datos estáticos de referencia
│   ├── app.routes.ts      definición de rutas
│   ├── app.config.ts      proveedores (router, http + interceptor, PrimeNG, SSR)
│   ├── app.initializer.ts token de aplicación previo al arranque
│   └── auth.service.ts / auth.interceptor.ts
├── assets/                imágenes, GeoJSON, datos, fuentes, marca PND 2026
├── environments/          configuraciones por entorno
└── theme/                 tema PrimeNG de SICODIS`, ANCHO),
  H2('Configuración de la aplicación'),
  P('`app.config.ts` registra: `provideRouter(routes)`, `provideClientHydration()` (hidratación SSR), animaciones, `provideHttpClient(withInterceptors([authInterceptor]))`, `providePrimeNG` con el tema de SICODIS, el inicializador de autenticación y `provideUserAuth()` (proveedor de sesión de usuario según el entorno).'),
  H2('Rutas, componentes y permisos'),
  P(`Matriz generada desde \`src/app/app.routes.ts\` (${rs.length} rutas).`),
  TABLA(['Ruta', 'Componente', 'Protección'], rs.map((r) => [r.path, r.componente, r.permiso ? `${r.guards}\n\`${r.permiso}\`` : (r.guards || 'Pública')]), [3500, 4300, ANCHO - 7800], { tam: 15 }),
  H2('Servicios Angular'),
  TABLA(['Servicio', 'Responsabilidad'], [
    ['`SicodisApiService`', 'Endpoints de consulta de SGR, SGP, PGN, Geovisor, eficiencias y distribución SGR, con sus interfaces tipadas.'],
    ['`AuthService`', 'Token de aplicación: auto-login, almacenamiento, validez y renovación programada.'],
    ['`UserAuthService`', 'Sesión de usuario: login, logout, renovación, verificación de acceso por permiso.'],
    ['`ConfigService`', 'Configuraciones administrables (fechas, banner, paletas, URL) con persistencia en `localStorage`.'],
    ['`SgrIacService` / `SgrIacNotificacionesService`', 'Proceso transaccional de la Instrucción de Abono a Cuenta.'],
    ['`SgrParametrosService`', 'Parámetros versionados del cálculo de la distribución SGR (simulado).'],
    ['`SgrPresupuestoService`', 'Lectura de datos estáticos SGR desde `assets/data/sgr`.'],
    ['`ThemeService`', 'Tema visual Clásico o PND 2026–2030 (preferencia del usuario).'],
  ], [3800, ANCHO - 3800]),
  H2('Patrones de componentes'),
  H3('Filtros en cascada'),
  P('Vigencia → Departamento → Municipio: al cambiar un nivel se recargan los dependientes y luego los datos. El valor `0` o `-1` representa «Todos». Los códigos se manejan como texto para conservar ceros iniciales.'),
  H3('Tablas jerárquicas'),
  P('`hierarchicalDataStructure.organize()` convierte registros con código jerárquico (1, 1.1, 1.2…) en nodos `TreeNode` (`data`, `children`, `leaf`) para `p-treeTable`. Para volúmenes grandes, filtre antes de construir el árbol y use desplazamiento virtual.'),
  H3('Gráficas con Chart.js'),
  VINETA('Destruya la instancia previa (`chart.destroy()`) antes de crear una nueva.'),
  VINETA('`main.ts` registra `ChartDataLabels` de forma global: toda gráfica nueva muestra etiquetas de valor salvo que se configure `plugins.datalabels` (por ejemplo, `display: false` o un `formatter`).'),
  VINETA('Tras cambios de pestaña o de tamaño del contenedor, llame a `chart.resize()` con un pequeño retardo.'),
  VINETA('Velocímetros: gráfica `doughnut` con `rotation: -90`, `circumference: 180` y `cutout: \'75%\'`.'),
  H3('Mapas con Leaflet'),
  P('El Geovisor carga `departamentos.geojson`, `municipios.geojson` y `capitales.geojson` desde `assets`. Los códigos DIVIPOLA del GeoJSON deben normalizarse a texto con ceros. Evite que getters ligados a la plantilla devuelvan arreglos nuevos en cada ciclo de detección de cambios (provoca bloqueos): memorice los resultados en campos.'),
  H3('Formato de cifras'),
  P('Pipes `numberFormat` (separador de miles con punto, locale es-CO) y `percentFormat` (0,1234 → 12,34 %); funciones `formatearValorMonetario`, `generarRegistroTotales` y `getResumenEjecucion` en `utils/sgr-functions.ts`.'),
  H3('Limpieza de suscripciones'),
  P('Use `takeUntilDestroyed(this.destroyRef)` o `AsyncPipe`. En componentes con `ChangeDetectionStrategy.OnPush`, actualice el estado mediante señales o `markForCheck()`.'),
  H2('Lineamientos de interfaz'),
  VINETA('Preferir componentes PrimeNG; Tailwind solo para utilidades de maquetación con clases acotadas.'),
  VINETA('Colores mediante variables CSS del tema (`var(--primary-color)`, `var(--surface-card)`) o tokens PND 2026 (`src/assets/styles/pnd-2026-tokens.scss`): azul petróleo `#015787`, turquesa `#02ACBC`.'),
  VINETA('Tipografía Poppins (titulares y cuerpo) y Space Grotesk (datos), alojadas en `src/assets/fonts`.'),
  VINETA('Puntos de quiebre: sm 576 px, md 768 px, lg 992 px, xl 1200 px, 2xl 1920 px.'),
  VINETA('Accesibilidad: textos alternativos, contraste suficiente, navegación por teclado y tooltips descriptivos.'),
);

// 7. ADMINISTRACIÓN TÉCNICA -----------------------------------------------------
add(
  H1('Administración técnica'),
  H2('Configuración del sistema', { salto: false }),
  P('`ConfigService` mantiene un arreglo de configuraciones (categoría, clave, descripción, valor, estado, versión) con valores por defecto en código y persistencia en `localStorage`. La pantalla `/admin-config` las edita por pestañas: fechas y vigencias, banner y alertas, paletas de colores y URL externas.'),
  NOTA('La persistencia en `localStorage` es local al navegador del administrador: los cambios no se propagan a otros usuarios. Para producción se requiere un servicio backend de configuración (lectura pública y escritura protegida por permiso) que reemplace la persistencia local sin cambiar la interfaz del servicio.', ANCHO, 'importante'),
  H2('Gestión de permisos y menú'),
  VINETA('Los permisos se asignan en el sistema de usuarios del backend y llegan en `permisos[]` al iniciar sesión.'),
  VINETA('El menú «Administración» del encabezado (`header.component.ts`, método `itemAdministracion()`) solo se agrega cuando hay sesión de usuario.'),
  VINETA('Para proteger una pantalla nueva: registrar el permiso `RECURSO:ACCION` en el backend, declararlo en `data.permiso` de la ruta y agregar `canActivate: [authGuard, paginaGuard]`.'),
  H2('Fechas de actualización'),
  P('Las fechas de actualización y de corte visibles en los reportes se toman de `ConfigService`. Cuando el API incluye la fecha (por ejemplo, `Observacion` en resguardos), debe preferirse la del API.'),
);

// 8. GUÍAS DE EXTENSIÓN --------------------------------------------------------
add(
  H1('Guías de extensión'),
  H2('Agregar un endpoint', { salto: false }),
  ...PASOS([
    'Consultar el contrato en el Swagger (`apiws/swagger/v1/swagger.json`).',
    'Declarar las interfaces de petición y respuesta al inicio de `sicodis-api.service.ts`.',
    'Agregar el método en la sección del sistema correspondiente, con JSDoc y retorno `Observable<Tipo>` tipado.',
    'Usar `${this.baseUrl}` y los encabezados anti-caché; para descargas, `responseType: \'blob\'` y `observe: \'response\'`.',
    'Probar desde el componente o la consola del navegador y regenerar este manual (el catálogo se actualiza solo).',
  ]),
  H2('Agregar un reporte'),
  ...PASOS([
    '`ng generate component components/<nombre>` (standalone).',
    'Declarar imports (CommonModule, módulos PrimeNG, pipes) e inyectar `SicodisApiService`.',
    'Registrar la ruta en `app.routes.ts` con su `breadcrumb` y, si aplica, permiso.',
    'Implementar filtros en cascada, llamada al API con manejo de error, visualización y descarga.',
    'Agregar la opción al menú del encabezado y al Mapa del sitio.',
    'Verificar en navegador y documentar en el Manual de Usuario.',
  ]),
  H2('Agregar una pantalla protegida'),
  CODIGO(
`{ path: 'nueva-pantalla', component: NuevaPantallaComponent,
  canActivate: [authGuard, paginaGuard],
  data: { breadcrumb: 'Administración — Nueva pantalla', permiso: 'NUEVA_PANTALLA:VER' } }`, ANCHO),
);

// 9. PRUEBAS Y PROBLEMAS CONOCIDOS ---------------------------------------------
add(
  H1('Pruebas, calidad y problemas conocidos'),
  H2('Pruebas', { salto: false }),
  VINETA('Pruebas unitarias con Jasmine y Karma (`npm test`); archivos `*.spec.ts` junto a cada componente o servicio.'),
  VINETA('Cubren guards (`auth.guard.spec.ts`, `pagina.guard.spec.ts`), `UserAuthService` y `ConfigService`.'),
  VINETA('Antes de integrar a `main`: compilación sin errores y verificación funcional en navegador.'),
  H2('Problemas conocidos y soluciones'),
  TABLA(['Problema', 'Solución'], [
    ['Las gráficas no se redimensionan al cambiar de pestaña.', '`setTimeout(() => chart.resize(), 500)` o recrear la gráfica tras el cambio.'],
    ['Restricciones CORS de algunos endpoints en localhost.', 'Usar el proxy de desarrollo; en producción funcionan correctamente.'],
    ['Lentitud de TreeTable con muchos registros.', 'Filtrar antes de construir el árbol, desplazamiento virtual o paginación.'],
    ['Conflictos de estilos entre PrimeNG y Tailwind.', 'Preferir PrimeNG y acotar las clases de Tailwind.'],
    ['Consultas distintas devuelven el mismo resultado.', 'Revisar que la clave de caché en `localStorage` incluya todos los parámetros.'],
    ['Valores negativos extremos en gráficas o totales.', 'Excluir el centinela `-99999` (sin dato).'],
    ['Códigos de municipio sin cero inicial.', 'Tratar DIVIPOLA como texto y completar a cinco dígitos.'],
    ['Etiquetas numéricas no deseadas en gráficas nuevas.', 'Configurar `plugins.datalabels` (registro global).'],
  ], [4400, ANCHO - 4400]),
);

// 10. ANEXOS -------------------------------------------------------------------
add(
  H1('Anexos'),
  H2('Glosario técnico', { salto: false }),
  TABLA(['Término', 'Definición'], [
    ['API / apiws', 'Servicios REST del DNP que publican la información de SICODIS.'],
    ['Bearer token', 'Credencial enviada en el encabezado `Authorization` para autorizar peticiones.'],
    ['DIVIPOLA', 'Codificación de la División Político-Administrativa de Colombia (DANE).'],
    ['GeoJSON', 'Formato JSON para geometrías geográficas usado por el Geovisor.'],
    ['Guard', 'Función de Angular que decide si se permite navegar a una ruta.'],
    ['Interceptor', 'Función que procesa todas las peticiones HTTP (encabezados, errores).'],
    ['OnPush', 'Estrategia de detección de cambios que actualiza la vista solo ante cambios de entradas, eventos o señales.'],
    ['Signal', 'Primitiva reactiva de Angular para estado local.'],
    ['SPA', 'Aplicación de página única.'],
    ['SSR', 'Renderizado del lado del servidor.'],
    ['Standalone', 'Componente de Angular que declara sus propias dependencias sin NgModule.'],
  ], [2600, ANCHO - 2600]),
  H2('Regeneración de este documento'),
  P('Los manuales se generan con un script reproducible. El catálogo de servicios y la matriz de rutas se leen del código en cada ejecución.'),
  CODIGO(
`cd scripts/manuales
npm install            # solo la primera vez
node build.js          # genera docs/manuales/*.docx`, ANCHO),
);

module.exports = {
  horizontal: HORIZONTAL,
  archivo: 'SICODIS_Manual_Tecnico_v1.0.docx',
  meta: {
    titulo: 'MANUAL\nTÉCNICO',
    tituloCorto: 'Manual técnico',
    subtitulo: 'Consumo de servicios y arquitectura del frontend de SICODIS.',
    version: '1.0',
    fecha: 'Diciembre de 2026',
    ilustracion: null,
    publico: 'Dirigido a desarrolladores, integradores y personal de soporte técnico.',
  },
  cambios: [
    { version: '1.0', fecha: '12-2026', descripcion: 'Versión inicial: arquitectura, entorno y despliegue, autenticación y autorización, consumo de servicios con catálogo generado desde el código, arquitectura del frontend, administración técnica, guías de extensión y problemas conocidos.', responsable: 'Subdirección de Distribución de Recursos Territoriales' },
  ],
  firmas: [
    { rol: 'Elaboró', personas: [{ nombre: 'Equipo de desarrollo SICODIS', cargo: 'Contratista – Desarrollo' }] },
    { rol: 'Revisó', personas: [{ nombre: '(Por definir)', cargo: 'Profesional Especializado' }] },
    { rol: 'Aprobó', personas: [{ nombre: 'Jacqueline Andrade', cargo: 'Subdirectora de Distribución de Recursos Territoriales (E)' }] },
  ],
  contenido,
};
