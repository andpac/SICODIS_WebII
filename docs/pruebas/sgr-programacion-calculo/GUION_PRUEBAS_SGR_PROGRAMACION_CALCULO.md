# Guion de pruebas — SGR Programación y SGR Cálculo

**Sistema:** SICODIS · menú **Administración**
**Módulos:** Carga de insumos · Parámetros de la distribución · Ejecución de la distribución · Instrucción de Abono a Cuenta (IAC)
**Versión probada:** rama `main` (merge `82d9b78`, motor de distribución `2f498ae`)
**Fecha del guion:** 29 de diciembre de 2026

---

## 1. Objetivo y alcance

Verificar de punta a punta lo implementado en el frontend para la programación y el cálculo del SGR:

| Módulo | Ruta | Qué se prueba | Estado del backend |
|---|---|---|---|
| Carga de insumos | `/sgr-carga-insumos` | Plantillas, validación de forma y contenido, persistencia en el navegador | Sin backend: procesamiento **en el navegador** (IndexedDB) |
| Parámetros de la distribución | `/sgr-parametros-distribucion` | 12 validaciones duras, versionado y motivo del cambio | Simulado (`simularParametros = true`) |
| Ejecución de la distribución | `/sgr-ejecucion-distribucion` | Motor de cálculo (tabla 2, AIR, AIL, FAE, FONPET), verificación, totales, descargas, versión oficial | Motor **en el navegador** (Web Worker) |
| Instrucción de Abono a Cuenta | `/sgr-iac`, `/sgr-iac/:id` | Creación, insumos MHCP/ANH/ANM/MME/Fun&Fis, prevalidación, cálculo, variaciones, envío a validación | Simulado **en memoria** (`simularIac = true`) |

**Fuera de alcance:** destinaciones étnicas (Sección III) e IAC mensual real (fases 2 y 3), XML del Plan de Recursos para el SPGR (falta el XSD) y el efecto de los parámetros sobre el motor (todavía usa los valores fijos de la Ley 2056 de 2020).

---

## 2. Preparación

### 2.1 Entorno

```bash
# Node v22 portable (no está en el PATH)
export PATH="/c/software/node-v22.16.0-win-x64:$PATH"     # Git Bash
npm install            # solo la primera vez
npm start              # http://localhost:4200
```

Navegador: **Chrome** reciente, con las herramientas de desarrollo a mano (F12).

### 2.2 Sesión con permisos

Las cuatro pantallas exigen sesión y permiso (`SGR_CARGA_INSUMOS:VER`, `SGR_PARAMETROS_DISTRIBUCION:VER`, `SGR_EJECUCION_DISTRIBUCION:VER`, `SGR_IAC:VER`).

- **Opción A (preferida):** usuario institucional en `/autenticacion` con esos permisos.
- **Opción B (solo en el equipo de pruebas):** en `src/environments/environment.development.ts` cambiar `provider: 'apiws'` por `provider: 'mock'` e ingresar con **admin / admin**. **Revertir al terminar** y no hacer commit de ese cambio.

### 2.3 Estado limpio antes de empezar

| Qué | Dónde vive | Cómo limpiarlo |
|---|---|---|
| Insumos cargados y corridas | IndexedDB del navegador (persiste entre sesiones) | F12 → *Application* → *Storage* → **Clear site data** |
| IAC, cargues y cálculos | Memoria de la página (simulación) | Se pierde al **recargar**: no recargue a mitad de un caso de IAC |
| Versiones de parámetros | Memoria de la página (simulación) | Se pierde al recargar |

### 2.4 Insumos de prueba

Ubicación: `docs/pruebas/sgr-programacion-calculo/insumos/`

| Carpeta | Contenido | Origen | ¿Versionado? |
|---|---|---|---|
| `01-programacion-validos/` | Las 9 plantillas con **datos reales** del Plan de Recursos 2027-2036 + `referencia_sdrt.json` (resultado oficial de la SDRT) | `scripts/motor-sgr/plantillas_desde_canonico.py` | **No** (datos reales; se regeneran) |
| `02-programacion-errores/` | 13 archivos, uno por regla de validación, y 1 válido con `FONPET_GRUPO1` | `scripts/motor-sgr/generar_insumos_prueba.py` | Sí (sintéticos) |
| `03-iac-validos/` | Determinaciones ANH, ANM, MME y Fun&Fis + soporte PDF del MHCP | `generar_insumos_prueba.py` | Sí (montos ficticios, códigos DANE reales) |
| `04-iac-errores/` | 3 archivos, uno por regla de la prevalidación | `generar_insumos_prueba.py` | Sí |
| `insumos_esperados.json` | Resultado esperado de cada archivo sintético | `generar_insumos_prueba.py` | Sí |

Regenerar (desde la raíz del repositorio):

```bash
python scripts/motor-sgr/plantillas_desde_canonico.py docs/pruebas/sgr-programacion-calculo/insumos/01-programacion-validos
python scripts/motor-sgr/generar_insumos_prueba.py
```

> Todos los resultados esperados de las secciones 3.1 y 3.4 se comprobaron ejecutando los **mismos validadores de la aplicación** sobre estos archivos (`scripts/motor-sgr/verificar_insumos_prueba.ts`).

---

## 3. Casos de prueba

Convención: **Estado** = ✅ pasa · ❌ falla · ⚠ observación. Registre la evidencia (captura) de cada caso con su ID.

### 3.1 Carga de insumos (`/sgr-carga-insumos`) — bienio **2027 - 2028**

Insumos requeridos (el motor no corre sin ellos): Proyecciones, Población, NBI, Desempleo y PPNC. Opcionales: Reparto FAE/FONPET, AD por beneficiario, Categorías municipales y AIL del bienio anterior.

| ID | Caso | Insumo / archivo | Pasos | Resultado esperado | Estado |
|---|---|---|---|---|---|
| CI-01 | Descargar plantilla | Cualquier insumo con plantilla | Clic en «Descargar plantilla» | Descarga un `.xlsx` con hoja **Datos** (encabezados + ejemplo) y hoja **Instrucciones** | |
| CI-02 | Carga válida de los 9 insumos | `01-programacion-validos/*.xlsx` (cada archivo en su fila) | Subir cada archivo | Estado **Cargado**, versión **v1**, registros: proyecciones 10 · población 11.570 · NBI 1.156 · desempleo 646 · PPNC 589 · AD 7.140 · categorías 1.104 · AIL bienio anterior 1.037 · reparto 3. El indicador de avance refleja los insumos cargados | |
| CI-03 | Persistencia | — | Recargar la página (F5) y volver al bienio 2027 - 2028 | Los 9 insumos siguen **Cargados** con su versión y fecha | |
| CI-04 | Nueva versión | `poblacion.xlsx` otra vez | Volver a subir el archivo de población | Pasa a **v2**; la anterior queda reemplazada | |
| CI-05 | Fila nacional faltante | `02…/E01_poblacion_sin_fila_nacional.xlsx` → Población | Subir | **1 error**: «Falta la fila nacional (00000) de poblacion para: 2028.» Si ya había versión, el mensaje indica que **se conserva la versión guardada** | |
| CI-06 | Columna obligatoria faltante | `E02_poblacion_sin_columna_poblacion.xlsx` → Población | Subir | 1 error: «Falta la columna obligatoria «poblacion».» | |
| CI-07 | Registro duplicado | `E03_poblacion_registro_duplicado.xlsx` → Población | Subir | 1 error en la **línea 8**: «Registro duplicado (codigo_dane + anio = 05001\|2027); ya aparece en la línea 4.» | |
| CI-08 | Valores inválidos | `E04_poblacion_valores_invalidos.xlsx` → Población | Subir y abrir «Ver resultado de la validación» | **6 errores** (líneas 5 a 10): «abc» no numérico · valor negativo (-150) · se esperaba entero (3000.5) · año 1990 fuera de 1993–2100 · código DANE no numérico ('ABCDE') · valor vacío en campo obligatorio | |
| CI-09 | Hoja vacía | `E05_poblacion_hoja_vacia.xlsx` → Población | Subir | 3 errores: faltan las columnas obligatorias codigo_dane, anio y poblacion | |
| CI-10 | NBI sin fila nacional | `E06_nbi_sin_fila_nacional.xlsx` → NBI | Subir | 1 error: «Falta la fila nacional (00000): el NBI nacional es el denominador de las fórmulas.» | |
| CI-11 | Advertencia que no bloquea | `E07_desempleo_con_municipio.xlsx` → Desempleo | Subir | **Cargado** con **1 advertencia**: «05001 no es un departamento: la AIR solo usa el desempleo departamental.» | |
| CI-12 | FAE + FONPET ≠ 4,5 % | `E08_fae_fonpet_no_suman_4_5.xlsx` → Reparto | Subir | 2 errores: «FAE + FONPET suman 4%; deben sumar 4,5% (art. 22 Ley 2056).» y «El FAE no puede ser inferior al 50% del ahorro» | |
| CI-13 | FAE < 50 % del ahorro | `E09_fae_menor_al_50_por_ciento.xlsx` → Reparto | Subir | 1 error: «El FAE no puede ser inferior al 50% del ahorro (num. 9 art. 22).» | |
| CI-14 | Concepto desconocido | `E10_fae_concepto_desconocido.xlsx` → Reparto | Subir | 1 error: «Conceptos no reconocidos: FONDO_X (use FAE, FONPET y opcionalmente FONPET_GRUPO1).» | |
| CI-15 | Grupo 1 fuera de rango | `E11_fonpet_grupo1_fuera_de_rango.xlsx` → Reparto | Subir | 1 error: «FONPET_GRUPO1 debe estar entre 0 y 100.» | |
| CI-16 | Categoría inválida | `E12_categoria_invalida.xlsx` → Categorías | Subir | 1 error en la línea 3: «Categoría no válida: 7 (use E o 1 a 6).» | |
| CI-17 | Advertencia de un solo año | `E13_proyecciones_un_solo_anio.xlsx` → Proyecciones | Subir | Cargado con 1 advertencia: «Solo hay un año de proyección: la AIL se compensa por bienio y requiere dos años.» **Al terminar, volver a subir `proyecciones.xlsx` válido** | |
| CI-18 | Extensión no admitida | Cualquier `.pdf` o `.csv` | Intentar subir | El selector lo rechaza y el insumo queda en error con el motivo | |
| CI-19 | Quitar archivo | Un insumo opcional cargado | Clic en «Quitar archivo» | El insumo vuelve a pendiente; si es requerido, la ejecución deja de estar habilitada | |

### 3.2 Parámetros de la distribución (`/sgr-parametros-distribucion`)

Sin archivos: los valores se editan en pantalla. Use el bienio **2027 - 2028**.

| ID | Caso | Pasos | Resultado esperado | Estado |
|---|---|---|---|---|
| PA-01 | Versión vigente | Abrir la pantalla | Se muestran las secciones A (porcentajes), B (ponderadores), C (umbrales) y D (redondeo) con la versión vigente y las **12 validaciones en verde** | |
| PA-02 | Total principal ≠ 100 % | En A, cambiar Inversión (p. ej. +1) | La validación del total principal y la del subtotal correspondiente pasan a rojo; «Guardar nueva versión» se **deshabilita** | |
| PA-03 | Subtotales de ahorro | Cambiar FAE sin compensar con FONPET | Falla el subtotal de ahorro | |
| PA-04 | Ponderadores | En B, cambiar AIL · NBI de 0,6 a 0,7 | Falla «Ponderadores AIL (NBI + Población) = 1». Probar igual AIR (NBI+Población+Desempleo), partición AIR, FONPET (PPNC+NBI+Población) y étnicos | |
| PA-05 | No aforados | En C, cambiar corriente o restante | Falla «No aforados (corriente + restante) = 100%» | |
| PA-06 | Rangos | Escribir un % de 120 o un factor de 1,5 | Falla «Rangos válidos (% en 0–100, factores en 0–1)» | |
| PA-07 | Decimales de redondeo | En D, poner 1 decimal | Falla «Decimales de redondeo ∈ {0, 2}» | |
| PA-08 | Motivo obligatorio | Dejar todo válido y escribir un motivo de 3 caracteres | No permite guardar: «El motivo es obligatorio para versionar (mín. 5 caracteres).» | |
| PA-09 | Guardar nueva versión | Ajuste válido + motivo «Prueba de versionado» | Mensaje de éxito; la nueva versión queda **vigente** y la anterior no se modifica | |
| PA-10 | Restaurar vigente | Cambiar valores sin guardar → «Restaurar vigente» | Vuelven los valores de la versión vigente | |
| PA-11 | Consulta desde Ejecución | En Ejecución → pestaña **Parámetros** | Muestra la versión vigente en **solo lectura** con enlace «Administrar parámetros →» | |

> Recordatorio: los parámetros aún **no alimentan** el motor. Un cambio aquí no debe alterar las cifras de la corrida.

### 3.3 Ejecución de la distribución (`/sgr-ejecucion-distribucion`)

Precondición: CI-02 completado (9 insumos válidos en el bienio 2027 - 2028).

| ID | Caso | Pasos | Resultado esperado | Estado |
|---|---|---|---|---|
| EJ-01 | Bloqueo sin insumos requeridos | En un bienio sin insumos (o tras quitar Población) | «Ejecutar cálculo» deshabilitado y lista de insumos faltantes | |
| EJ-02 | Corrida decenal | «Ejecutar cálculo» | Barra de fases (Tabla 2 → AIL → AIR → FAE → FONPET → …). Termina en **≈ 15–20 s** sin congelar la página (Web Worker). Aparece la versión en el historial con usuario, insumos, parámetros, **hash** y verificación | |
| EJ-03 | Verificación del manual | Abrir el detalle de la corrida | Verificación en verde (controles del M-CA-04) o, si hay diferencias, listadas | |
| EJ-04 | Cifras de control | En el detalle, «Totales por asignación» y el Excel oficial (año 2027) | Coinciden con la SDRT (sección 4) con diferencias **≤ $20** por entidad | |
| EJ-05 | Reglas especiales | Excel oficial, 2027 | AIL de San Andrés en **88000** (gobernación), no en 88001 · Leticia (91001) con AIL · Medellín (05001, categoría E) **sin** AIL | |
| EJ-06 | Descargas | «Excel oficial» y «Reporte» | Se descargan; el Excel pesa ≈ 750 kB y trae las asignaciones por entidad y año | |
| EJ-07 | XML SPGR | Pasar el cursor por «XML SPGR» | Deshabilitado: «Requiere el XSD oficial del Plan de Recursos (pendiente)» | |
| EJ-08 | Marcar como oficial | «Marcar como oficial» en la corrida | Queda con el distintivo de **versión oficial** | |
| EJ-09 | Determinismo | Ejecutar de nuevo sin cambiar insumos | Nueva versión con el **mismo hash** que EJ-02 (las corridas no se sobrescriben) | |
| EJ-10 | Persistencia | Recargar la página | El historial de corridas y la versión oficial se conservan | |
| EJ-11 | FONPET con Grupo 1 | Cargar `02…/V01_porcentaje-fae-fonpet_con_grupo1.xlsx` en Reparto y ejecutar | Cambia el hash; el FONPET de los departamentos 2027 coincide al peso con la SDRT | |
| EJ-12 | Cambio de insumo cambia el resultado | Reemplazar un insumo por otra versión y ejecutar | Nueva corrida con **hash distinto** y versión de insumos registrada | |

### 3.4 Instrucción de Abono a Cuenta (`/sgr-iac`)

La simulación arranca con 3 IAC de ejemplo (agosto 2026 en borrador, julio 2026 enviada y junio 2026 calculada). **No recargue la página** durante esta sección.

| ID | Caso | Insumo / datos | Pasos | Resultado esperado | Estado |
|---|---|---|---|---|---|
| IAC-01 | Listado y filtros | — | Abrir; filtrar por vigencia, periodo y estado; «Limpiar filtros» | Se ven las 3 IAC de ejemplo y los filtros funcionan | |
| IAC-02 | Crear IAC | Vigencia **2025 - 2026**, periodo **2026-10**, tipo **IAC Corriente**, nombre «Prueba IAC octubre 2026» | «Nueva IAC» → Crear | «La Instrucción de Abono a Cuenta se creó correctamente.» Aparece en borrador | |
| IAC-03 | IAC duplicada | Mismos vigencia, periodo y tipo | Crear otra | Rechazo: «Ya existe una IAC de tipo "IAC Corriente" para el periodo 2026-10…» | |
| IAC-04 | MHCP: radicado inválido | Radicado `2026-123` | Diligenciar el paso MHCP | No permite guardar (formato `N-AAAA-NNNNNN`) | |
| IAC-05 | MHCP: guardar | Radicado **1-2026-000123**, fecha de radicado, ingresos ANH **34.233.125.000,85**, ANM **16.862.500.000**, soporte `03-iac-validos/MHCP_soporte_radicado_prueba.pdf` | Guardar | «La información del MHCP se guardó correctamente.» El total de ingresos (51.095.625.000,85) se refleja en la cabecera | |
| IAC-06 | Calcular antes de completar | — | «Validar y calcular IAC» con solo MHCP | Rechazo: «Operación no permitida. Aún no se encuentran los insumos completos para calcular la IAC.» | |
| IAC-07 | ANH válido | `03-iac-validos/ANH_determinaciones_valido.xlsx` | Cargar en el paso ANH | **Sin Errores** · 10 registros · AD 20 % 27.150.500.000,75 · AD 5 % 6.787.625.000,10 · total a distribuir 34.233.125.000,85 | |
| IAC-08 | ANH hoja incorrecta | `04-iac-errores/ANH_E01_hoja_incorrecta.xlsx` | Cargar en ANH | **Con Errores**: «El archivo no contiene la hoja "AD_ANH". Hojas encontradas: Hoja1.» El intento queda en el **histórico**; el cargue activo no cambia | |
| IAC-09 | ANH errores de fila | `04-iac-errores/ANH_E02_codigo_negativo_texto_duplicado.xlsx` | Cargar en ANH y descargar el log | Con Errores · 7 registros: código «50-568» inválido (línea 16), AD 20 % negativo de 85000 (línea 17), AD 5 % «N/D» no numérico de 85001 (línea 18), beneficiario 50000 repetido en sus 4 valores (línea 21) | |
| IAC-10 | ANM válido | `ANM_determinaciones_valido.xlsx` | Cargar | Sin Errores · 8 registros · AD 20 % 13.430.000.000 · AD 5 % 3.357.500.000 · total 16.862.500.000 | |
| IAC-11 | MME código inválido | `04-iac-errores/MME_E01_codigo_invalido.xlsx` | Cargar en MME | Con Errores · 3 registros: «12AB» sin forma válida (línea 17) | |
| IAC-12 | MME válido | `MME_determinaciones_valido.xlsx` | Cargar | Sin Errores · 4 registros · AD 20 % 365.000.000 · AD 5 % 91.250.000 · descuentos 7.500.000 | |
| IAC-13 | Reemplazo de cargue | Volver a cargar el ANH válido | Confirmar el reemplazo | El cargue anterior queda inactivo y el nuevo activo | |
| IAC-14 | Fun&Fis «no aplica» | — | Marcar «no aplica» | «Se registró que no aplican determinaciones…»; el paso queda completo | |
| IAC-15 | Fun&Fis con archivo | `FUNFIS_determinaciones_valido.xlsx` | Habilitar y cargar | Sin Errores · 3 registros · Funcionamiento 2.720.000.000 · Fiscalización 1.850.000.000 | |
| IAC-16 | Calcular IAC | — | «Validar y calcular IAC» | «La IAC se calculó correctamente.» Estado **calculada**; se ven resumen por entidad, avance frente al presupuesto y archivos | |
| IAC-17 | Secciones del resultado | — | Revisar «Variaciones», «Notificaciones» y «Parámetros aplicados»; «Descargar» | Variaciones frente a la IAC anterior calculada del mismo tipo; notificaciones y parámetros visibles | |
| IAC-18 | Eliminar determinaciones | Paso ANM → eliminar | — | «Las determinaciones activas se eliminaron. El histórico de cargues se conserva.» El cálculo se invalida y hay que recalcular | |
| IAC-19 | Enviar a validación | Recalcular y enviar | — | «La IAC se envió a validación correctamente.» Estado **enviada**; no admite más cambios | |
| IAC-20 | Reenvío | Enviar de nuevo | — | Rechazo: «Esta IAC ya fue enviada a validación.» | |

---

## 4. Cifras de control (SDRT, Plan de Recursos 2027-2036, año 2027)

Fuente: `01-programacion-validos/referencia_sdrt.json`, extraída de `PROGRAMACION-SGR/Distribución_PR_SGR_2027_2036.xlsx`. Tolerancia: **≤ $20 por entidad** (residuos de redondeo).

| Asignación | Entidades | Total 2027 (pesos) |
|---|---|---|
| AIRD — Asignación para la Inversión Regional (departamentos) | 33 | 2.148.519.718.658 |
| AIRR — Asignación para la Inversión Regional (regiones) | 6 | 1.432.346.479.105 |
| AIL — Asignación para la Inversión Local | 1.039 | 1.335.452.452.577 |
| FAE — Fondo de Ahorro y Estabilización | 33 | 236.969.086.616 |
| FONPET | 589 | 236.969.086.616 |

| Entidad | Código | Cifra de control 2027 |
|---|---|---|
| Antioquia | 05000 | AIRD 104.241.500.773 · FAE 15.001.506.030 |
| Meta | 50000 | AIRD 58.034.051.576 · FAE 28.203.429.294 |
| San Andrés (gobernación) | 88000 | AIRD 19.721.867.806 · AIL 1.680.885.091 |
| Leticia | 91001 | AIL 2.319.781.766 |
| Región 1 (AIRR) | 00001 | 465.623.165.756 |

**Diferencias conocidas (no son defectos de la prueba):**

- **FONPET:** sin `FONPET_GRUPO1` el reparto entre grupos sale del PPNC y **no** coincide con la SDRT (42,70 % para el Grupo 1). Con el archivo V01 (EJ-11), los 26 departamentos coinciden en 2027. Bogotá sigue difiriendo (pendiente con la SDRT).
- **Bogotá:** la SDRT la codifica `11001` en AIRD y FAE; el motor usa `11000`. Compare por entidad, no por código.
- **AIL:** coinciden 1.038 de 1.039 entidades (ver `docs/informe-sesion-2026-12-29.md`). Las entidades con población y sin NBI quedan fuera del cálculo, con un aviso.
- Las **categorías municipales** del juego válido son sintéticas: reproducen la elegibilidad de la SDRT porque el insumo SGP no está en los CSV canónicos.

---

## 5. Criterios de aceptación

1. Todos los casos de las secciones 3.1 y 3.4 dan exactamente el resultado esperado: mensajes, conteos y totales.
2. La corrida de EJ-02 termina sin errores, la verificación del manual pasa y las cifras de la sección 4 coinciden dentro de la tolerancia (salvo las diferencias conocidas).
3. EJ-09 reproduce el mismo hash.
4. Ninguna acción deja la página congelada ni produce errores en la consola del navegador (F12 → *Console*).

## 6. Registro de incidencias

| ID caso | Fecha | Descripción | Evidencia | Severidad (alta/media/baja) | Responsable |
|---|---|---|---|---|---|
| | | | | | |

## 7. Limitaciones conocidas al 29 de diciembre de 2026

- Sin backend: los insumos y corridas viven en el navegador de cada probador. La IAC y los parámetros se pierden al recargar.
- Los parámetros no alimentan todavía el motor.
- Los supuestos S1–S6 del orquestador decenal están pendientes de validación con la SDRT.
- Los códigos de permiso de las rutas no se han validado con el backend.
- La descarga de la plantilla oficial de la IAC solo estará disponible con el backend integrado; mientras tanto, use los archivos de `03-iac-validos/`.
