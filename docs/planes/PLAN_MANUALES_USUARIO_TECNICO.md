# Plan: Manual de Usuario y Manual Técnico de SICODIS (Word)

**Fecha:** 2026-12-28
**Estado:** Propuesta, en espera de que se resuelvan las preguntas de la §7

---

## 1. Objetivo

Producir dos documentos Word (`.docx`) institucionales:

1. **Manual de Usuario de SICODIS**: para el ciudadano o funcionario que consulta, y para el usuario administrador.
2. **Manual Técnico de SICODIS**: orientado al **consumo de servicios (API) y al frontend Angular**.

## 2. Requisitos de formato (comunes a ambos)

| Elemento | Especificación |
|---|---|
| Portada | Logo DNP / marca PND 2026, nombre del sistema, título del manual, versión, fecha, dependencia: Subdirección de Distribución de Recursos Territoriales |
| Control de cambios | Tabla con Versión · Fecha · Descripción del cambio · Elaboró · Revisó · Aprobó |
| Tabla de contenido | Campo TOC de Word (niveles 1 a 3), que se actualiza al abrir (`updateFields`). También tabla de figuras y de tablas |
| Encabezado | Logo a la izquierda; a la derecha "SICODIS – Manual de …" y la versión. No aparece en la portada (primera página distinta) |
| Pie de página | Izquierda: **Subdirección de Distribución de Recursos Territoriales**. Derecha: **Página X de Y** (campos `PAGE` / `NUMPAGES`) |
| Estilos | Paleta PND 2026 (#015787 / #02ACBC), Poppins para títulos y fuente de cuerpo legible, títulos numerados (1, 1.1, 1.1.1), pies de figura numerados |

## 2.1 Decisiones tomadas (2026-12-28)
- La administración va como **capítulo dentro** del Manual de Usuario.
- El formato se construye con la **marca PND 2026**.
- Las capturas se toman de la **app local**.
- **Base del Manual de Usuario: el PDF institucional `docs/manual-de-usuario/MANUAL_DE_USUARIO_SICODIS.pdf` (Versión 3, sep-2026, elaborado por la Subdirección).** Tiene un enfoque de usuario final más afín que el Markdown. La nueva entrega es la **Versión 4** y continúa su control de cambios (V2 18-08-2026, V3 09-2026). Esto reemplaza la decisión inicial de "v1.0 con cargos genéricos" para el Manual de Usuario. El Manual Técnico sí empieza en v1.0.

### Evaluación del PDF v3
- **Enfoque afín:** sí. Está dirigido a servidores públicos, entidades territoriales, organismos de control y ciudadanía; tiene 46 páginas en horizontal (carta), objetivo, alcance, estructura y flujo de navegación. Cada módulo se presenta como "ELEMENTOS DEL MÓDULO": captura anotada con números y una descripción breve de cada elemento (filtros, gráficas, tablas, notas, descargas). Cierra con glosario y la tabla Elaboró/Revisó/Aprobó.
- **Lo que le falta frente a lo solicitado:** tabla de contenido, control de cambios al inicio (hoy está al final), pie de página con la Subdirección y "Página X de Y" (solo trae el número), encabezado formal, numeración de títulos y figuras, marcadores navegables.
- **Contenido por actualizar o agregar:** Geovisor (solo se menciona), Resguardos indígenas, Variables certificadas y Eficiencias (solo descritos en la portada del SGP, sin ficha propia), Ficha municipal SGP, SGR Información general, Montos corrientes/constantes, PGN Comparativa de regionalización, Mapa del sitio, capítulo de Administración (login, configuración de banner y fechas, carga de insumos, parámetros, ejecución de la distribución, IAC). Plan de Recursos y Plan Bienal de Caja ya tienen descarga Excel, nota por bienio y filtros nuevos.
- **Markdown v1.0.0 (`docs/manual-de-usuario/*.md`):** se usa solo como insumo de textos (FAQ, glosario, metodologías, normatividad). Es demasiado extenso y técnico para el usuario final.

## 3. Insumos existentes y su uso

| Insumo | Uso |
|---|---|
| `docs/manual-de-usuario/MANUAL_DE_USUARIO_SICODIS.pdf` (v3) | **Base estructural y de estilo** del Manual de Usuario v4 |
| `docs/manual-de-usuario/**` (29 md, v1.0.0 abr-2026) | Insumo de textos complementarios (FAQ, glosario, anexos) |
| `docs/guias/INICIO_RAPIDO.md`, `GUIA_FECHAS_ACTUALIZACION.md` | Manual Técnico (entorno) y Manual de Usuario (administración de fechas) |
| `docs/formularios/GUIA_FORMULARIO_BANNER.md`, `GUIA_FORMULARIO_FECHAS.md` | Capítulo de Administración (usuario) y de configuración (técnico) |
| `docs/config/*` | Manual Técnico: `ConfigService` y mecanismo de configuración |
| `src/app/services/README.md`, `sicodis-api.service.ts` (124 métodos) | Manual Técnico: catálogo de servicios |
| Swagger `apiws/swagger/v1/swagger.json` | Fuente de verdad para endpoints, parámetros y modelos |
| `PLAN_AUTENTICACION_SICODIS.md`, `auth.*`, `guards/*` | Manual Técnico: autenticación y autorización |
| `docs/planes/PLAN_ADMINISTRACION_USUARIOS.md`, `PLAN_SGR_IAC_TRANSACCIONAL.md` | Administración y módulos transaccionales |
| `docs/DESIGN-SYSTEM.md`, `docs/marca-pnd-2026/` | Manual Técnico (lineamientos de UI) y estilo de los manuales |
| `docs/eficiencias/*`, `docs/sgr/integracion/*`, `docs/propuesta-sgr-ejecucion-distribucion-*` | Secciones técnicas específicas por módulo |
| `docs/informe-sesion-*.md` | Fuente para el control de cambios funcional y los comportamientos recientes |

## 4. Brechas identificadas (contenido que hay que escribir)

### Manual de Usuario: módulos que no están documentados
- **Generales:** Inicio (home), Geovisor / Mapa de recursos, Mapa del sitio, Herramientas (`tools`), FAQ (actualizar).
- **SGP:** Resguardos indígenas (API `sgpindigenas`), Ficha municipal (`sgp-ficha`, PDF), Variables comparadas en Comparativa (actualizar), Proyecciones y Situado Fiscal (enlaces).
- **SGR:** Información general, Inicio SGR, Montos corrientes/constantes, Programación, Reporte de funcionamiento (revisar 04-04), Plan de Recursos y Plan Bienal de Caja (actualizar: descarga Excel, nota por bienio, filtros).
- **PGN:** Comparativa de regionalización.
- **Administración (capítulo nuevo):** inicio de sesión nominal (`/autenticacion`), perfiles y permisos, acceso limitado o no autorizado, Configuración (`admin-config`: banner de alertas, fechas de actualización), Carga de insumos SGR, Parámetros de distribución, Ejecución de la distribución (corridas, versión oficial), IAC SGR.
- **Capturas:** solo existen 2. Hay que capturar alrededor de 60 a 80 pantallas.

### Manual Técnico: no existe; todo es contenido nuevo (consolidado desde los insumos)

## 5. Estructura propuesta

### 5.1 Manual de Usuario
1. Introducción (propósito, alcance, público, convenciones del documento)
2. Acceso y navegación general (requisitos de navegador, menú, filtros en cascada, descargas, tooltips, mapa del sitio)
3. Inicio y Geovisor de recursos
4. Sistema General de Participaciones (SGP): un subcapítulo por módulo
5. Sistema General de Regalías (SGR): un subcapítulo por módulo de consulta
6. Presupuesto General de la Nación (PGN)
7. **Administración y módulos con autenticación**: login, permisos, configuración (banner, fechas), carga de insumos, parámetros, ejecución de la distribución, IAC
8. Ayuda: preguntas frecuentes, soporte y contacto
9. Anexos: glosario, fuentes de datos, normatividad, metodologías (resumidas)

Cada módulo conserva el patrón del PDF v3: *título "Sistema / Módulo" + frase de propósito → captura anotada con números → "ELEMENTOS DEL MÓDULO" (filtros, tarjetas, gráficas, tablas, notas aclaratorias, descargas, información complementaria)*. Se agregan pasos de uso solo donde aportan, principalmente en Administración. Hoja horizontal, igual que la v3.

### 5.2 Manual Técnico (consumo de servicios + frontend)
1. Introducción (alcance, público: desarrolladores, integradores y soporte)
2. Arquitectura general (diagrama: navegador → Angular SSR → proxy → apiws/ApiSicodisNew → BD), stack y versiones
3. Entorno de desarrollo y despliegue (Node, `npm` scripts, `proxy.conf.js`, build SSR, *budgets*, variables de entorno, rutas absolutas frente a proxy)
4. **Autenticación y autorización**: token público con `app.initializer`, renovación a los 28 min, interceptor, login nominal `{login, clave}`, permisos `RECURSO:ACCION`, `authGuard` / `paginaGuard`, `data.permiso`, menú dinámico
5. **Consumo de servicios**
   - Convenciones (URL base, encabezados, path/query params, `idvigencia` como ID y no como año, códigos DIVIPOLA de 5 dígitos, valores centinela como `-99999`, descargas `Blob`, caché en `localStorage`)
   - Catálogo por sistema (SGR, SGR Funcionamiento, SGR Plan Recursos/Bienal, SGP, SGP Indígenas, PGN, Geovisor, Configuración, Distribución SGR, IAC): una tabla por endpoint con método, ruta, parámetros, respuesta (interfaz TS), componente que lo consume y un ejemplo `curl`
   - Manejo de errores y datos de respaldo (*fallback*); servicios simulados (`simularCarga`, `simularEjecucion`, `simularParametros`) y endpoints pendientes de backend
6. **Frontend**
   - Estructura del proyecto, standalone components, lazy loading, OnPush, catálogo de rutas y permisos
   - Servicios Angular (`SicodisApiService`, `ConfigService`, `SgrIacService`, `SgrParametrosService`, `SgrPresupuestoService`)
   - Patrones: filtros en cascada, TreeTable jerárquico, Chart.js (datalabels global), Leaflet/GeoJSON, exportación Excel/PDF, pipes de formato
   - Lineamientos de UI (design system, marca PND 2026, PrimeNG + Tailwind)
7. **Administración técnica**: configuración (banner y fechas), gestión de permisos y menú, alta de un nuevo módulo y su permiso
8. Guías de extensión: agregar un endpoint, un reporte, una ruta protegida
9. Pruebas, calidad y problemas conocidos (soluciones alternativas)
10. Anexos: catálogo completo de interfaces, matriz ruta–componente–endpoint–permiso, glosario técnico

## 6. Método de elaboración

1. **Inventario automático:** un script extrae rutas, permisos, componentes y métodos del servicio (con su endpoint) y los cruza con el Swagger. El resultado es la matriz ruta–componente–endpoint–permiso, que sirve de base para el Manual Técnico y de lista de verificación para el de Usuario.
2. **Actualización del contenido Markdown** en `docs/manual-de-usuario/` (fuente editable y versionable en git) y creación de `docs/manual-tecnico/` con la misma estructura por capítulos.
3. **Capturas de pantalla** con el navegador sobre la app en local (o en producción), siguiendo `INSTRUCCIONES-SCREENSHOTS.md`, guardadas en `assets/`.
4. **Generación del Word:** un script reproducible (`scripts/manuales/build_docx.py` con python-docx, o docx-js con el skill de docx) convierte el Markdown en `.docx` y aplica la portada, el control de cambios, la TOC, los encabezados y pies con `PAGE`/`NUMPAGES`, los estilos institucionales, los pies de figura y las tablas. Salida en `docs/manuales/SICODIS_Manual_Usuario_vX.Y.docx` y `SICODIS_Manual_Tecnico_vX.Y.docx`.
5. **Verificación:** abrir en Word o LibreOffice, actualizar campos, revisar la paginación ("Página X de Y"), la TOC, las imágenes y las tablas; convertir a PDF para revisión visual.
6. **Entrega por fases:**
   - F1: inventario + plantilla Word (portada, control de cambios, TOC, encabezado y pie) con esqueleto de capítulos → **validación de formato**
   - F2: Manual Técnico completo
   - F3: Manual de Usuario actualizado + capítulo de Administración + capturas
   - F4: revisión final y versión 1.0 (o 2.0 del manual de usuario)

## 6.1 Avance (2026-12-28)
- **F1 completada.** El generador está en `scripts/manuales/` (docx-js): `lib/plantilla.js` (estilos, encabezado, pie, portada, control de cambios, TOC, figuras), `lib/inventario.js` (catálogo de endpoints y rutas leído del código), `contenido/usuario.js` y `contenido/tecnico.js`. Comando: `node build.js` (instala las dependencias con `npm install` la primera vez). Salida en `docs/manuales/`.
- El Manual de Usuario v4 (horizontal, 73 páginas) tiene todo el contenido redactado. Se mantienen los nombres de la v3 en Elaboró/Revisó/Aprobó.
- El Manual Técnico v1.0 (vertical, 33 páginas) está completo: incluye 118 métodos del API, 20 endpoints IAC y 38 rutas.
- **F3 completada (2026-12-28): capturas.** Se tomaron 47 capturas anotadas (recuadro verde y número, estilo v3) con `scripts/manuales/capturas/capturar.js` (playwright-core sobre el Chrome instalado, con la app local en `npm start`). La especificación de cada captura está en `capturas/especificacion.js`: ruta, preparación (filtros como Antioquia/Medellín y vigencia 2026) y bloques a numerar. Las pantallas de Administración se capturan con una sesión de prueba inyectada en `sessionStorage` (solo en el navegador de captura). El banner se capturó desde «Vista previa» de Configuración. Salida en JPG en `docs/manuales/assets/capturas/`. El Manual de Usuario v4 queda en 70 páginas y unos 8 MB.
- Herramientas auxiliares: `capturas/explorar.js` (lista bloques y genera una captura de página completa de cada ruta) y `capturas/sondear.js` (prueba selectores).
- Pendiente: revisar en Word (actualizar campos con F9) y validar el Revisó del Manual Técnico.

## 7. Preguntas abiertas
Ver la conversación: alcance de la administración, plantilla institucional, capturas, firmas del control de cambios y numeración de versión.
