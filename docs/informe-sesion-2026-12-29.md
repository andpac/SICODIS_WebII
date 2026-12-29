# Informe de sesión 2026-12-29 — Motor de distribución SGR en el frontend

Rama: `feat/sgr-motor-distribucion-frontend` (sin commit).

## Objetivo

Evaluar el código de `SICODIS_Obsolete` para replicar en el frontend la carga y el
procesamiento de las pantallas restringidas (SGR - Programación y SGR - Cálculo),
como estrategia inicial sin backend. Decisiones del usuario: llegar **hasta el
cálculo de la distribución** y **persistir entre sesiones**.

## Evaluación del legado

- El C# de `SICODIS_Obsolete` solo lee Excel y valida forma; la validación de fondo
  y los cálculos viven en procedimientos almacenados que no están en el repositorio
  (`SpValidarPoblacion`, `sp_SGR_IAC_CA_CalcularIAC`, `GenerarArchivoPlanoMHCP`…).
- Se replicó el **patrón** del legado: plantillas declarativas (`SGR_DIST_DetallePlantillaCargue`,
  `CargueRecursosFuncionamiento.ValidarFilas`) y validación obligatorio/numérico/llave.
- El cálculo se tomó del motor Python `PROGRAMACION-SGR/sgr-distribucion-0.1.0.zip`.

## Qué se construyó

| Pieza | Ubicación |
|---|---|
| Motor TS (tabla 2, AIR, AIL con compensación, FAE, FONPET, verificación) | `src/app/motor-sgr/*.ts` |
| Aritmética decimal exacta (contextos de 28/40 dígitos como Python) | `motor-sgr/decimal.ts` (`decimal.js`) |
| Orquestador decenal por bienios + supuestos S1–S6 | `motor-sgr/corrida.ts` |
| Plantillas de 9 insumos, validación y preparación de la corrida | `motor-sgr/insumos.ts` |
| Web Worker (≈15–20 s por corrida decenal real) | `motor-sgr/motor.worker.ts`, `tsconfig.worker.json` |
| IndexedDB, plantillas/lectura Excel, corridas, exportación | `services/sgr-motor-local.service.ts` |
| Pantalla de carga: validación local, persistencia, diálogo de hallazgos, insumo «AIL del bienio anterior» | `components/sgr-carga-insumos` |
| Pantalla de ejecución: corrida real, verificación del manual, totales, Excel/reporte, oficial | `components/sgr-ejecucion-distribucion` |
| Pruebas (42) incluida equivalencia exacta con Python | `motor-sgr/motor-sgr.spec.ts`, `insumos.spec.ts` |
| Herramientas de verificación | `scripts/motor-sgr/` (README) |

## Verificación

- **Equivalencia con Python:** 771 cifras (tabla 2, AIR, AIL, compensación, FAE,
  FONPET) idénticas al peso. 42/42 pruebas del motor y 30/30 de utilidades.
- **Contraste con la SDRT, datos reales 2027-2036 (10 años):** AIRD 33/33, AIRR 6/6,
  AIL 1.038/1.039 y FAE 32–33/33 con diferencias ≤ $20 (residuos de redondeo),
  incluido el bienio 2033-2034 con compensación parcial (factible 91,8 %).
- **Navegador (ng serve, proveedor de sesión simulado temporal, ya revertido):** carga
  de 9 plantillas reales, error de validación visible, persistencia tras recargar,
  corrida en el worker, detalle, Excel (747 kB), reporte, marcar oficial, y segunda
  corrida con el **mismo hash** (determinismo).
- `ng build` de producción correcto; el worker queda fuera del bundle inicial.

## Defectos encontrados en el motor Python (corregidos en el puerto con parámetros opcionales)

1. AIR: el control de AIRD/AIRR es `AIR × 0,6/0,4`, no entero si la AIR es impar → descuadre de 0,2 pesos.
2. AILN: el control se recalcula desde la AIL anualizada y arrastra 10⁻¹⁵.
3. Compensación AIL con recursos insuficientes: el algoritmo iterativo se queda sin
   aportantes y falla (ocurre en 2033-2034 con datos reales).
4. FAE: excluir CAR e indeterminados de la base está documentado pero no implementado.

## Reglas observadas en la SDRT e incorporadas

- AIL de San Andrés isla (88001) → gobernación (88000).
- Universo AIL = municipios con categoría (excluye áreas no municipalizadas).
- Entidades con población y sin NBI quedan fuera (aviso).

## Pendientes / preguntas para la SDRT

1. **FONPET:** el peso del Grupo 1 (42,70 %, varía levemente por año) no sale del PPNC
   de los insumos, y Bogotá (11001) difiere. Mientras tanto se puede cargar
   `FONPET_GRUPO1`. Con ese peso, los 26 departamentos coinciden al peso en 2027.
2. Validar los supuestos S1–S6 del orquestador.
3. XML del Plan de Recursos para el SPGR: falta el XSD oficial.
4. Sección III (destinaciones étnicas) e IAC mensual: fases 2 y 3 del plan.
5. Los parámetros de `sgr-parametros-distribucion` aún no alimentan el motor (usa Ley 2056/2020 fijos).
6. Bogotá: la SDRT la codifica `11001` en AIRD/FAE; el motor usa `11000` (homologar en salidas).
7. Rutas restringidas: los códigos de permiso siguen sin validar con el backend.
