# Guion de pruebas de la IAC mensual

Prueba el cálculo local de la IAC en **SGR - Cálculo → Instrucción de Abono a Cuenta**. Los archivos están en [`datos-prueba-iac/`](datos-prueba-iac/). Los códigos y nombres de las entidades son reales; **todos los valores son ficticios**.

## Antes de empezar

1. Ejecute `npm start` y entre con un usuario que tenga el permiso `SGR_IAC:VER`.
2. Si ya hizo pruebas en ese navegador, borre la base local: F12 → *Application* → *IndexedDB* → `sicodis-iac` → *Delete database*, y recargue. **Esto borra todas las IAC guardadas en ese navegador.**
3. Trabaje en una sola pestaña.

## Archivos

| Archivo | Uso |
|---|---|
| `soporte_mhcp.pdf` | Soporte del radicado |
| `presupuesto.xlsx` | Presupuesto 2025 - 2026, común a los dos meses |
| `agosto_*.xlsx`, `septiembre_*.xlsx` | Determinaciones de ANH, ANM y MME; agosto incluye Fun&Fis |
| `*_acumulado.xlsx` | Funcionamiento distribuido en el bienio hasta el mes anterior |
| `*_resultado_esperado.xlsx` | Valor esperado por concepto y por entidad |
| `error_*.xlsx`, `aviso_*.xlsx` | Archivos con problemas intencionales |

## 1. Mes completo: agosto de 2026

Abra la IAC de ejemplo **IAC corriente agosto 2026**, que está en borrador.

| N.º | Paso | Resultado esperado |
|---|---|---|
| 1.1 | **MHCP:** radicado `1-2026-000801`, fecha `15/08/2026`, ANH `700000000,25`, ANM `300000000,12` y `soporte_mhcp.pdf`. Guarde. | Guarda. El total se muestra sin centavos: 1.000.000.000. |
| 1.2 | **ANH:** elija `error_ANH.xlsx`. | Señala beneficiario repetido, valor negativo, valor no numérico y código inválido. No deja cargar. |
| 1.3 | **ANH:** elija `agosto_ANH.xlsx` y cargue las determinaciones. | Sin errores; el paso queda completo. |
| 1.4 | **ANM:** elija por error `agosto_ANH.xlsx`. | Indica que falta la hoja `AD_ANM`. |
| 1.5 | **ANM:** cargue `agosto_ANM.xlsx`. | Sin errores. |
| 1.6 | **MME:** cargue `agosto_MME.xlsx`. | Sin errores; muestra los no aforados. |
| 1.7 | Abra **Cálculo**. | El botón está deshabilitado: falta el presupuesto. |
| 1.8 | **Presupuesto:** elija `error_presupuesto.xlsx`. | Señala concepto ajeno, entidad repetida, valor negativo y que falta la Asignación para la Paz. No lo carga. |
| 1.9 | **Presupuesto:** elija `presupuesto.xlsx`. | Se carga; quedan 5 de 5 pasos obligatorios completos. |
| 1.9b | En el mismo paso, **Acumulado de Funcionamiento:** elija `agosto_acumulado.xlsx`. | Se carga. Es opcional: no cambia el conteo de pasos. |
| 1.10 | **Cálculo:** «Validar y calcular IAC». | «Conforme», sin advertencias. Total distribuido: **1.000.000.000,37**. |
| 1.11 | «Descargar Excel» y compare la hoja *Detalle* con `agosto_resultado_esperado.xlsx`. | 112 filas iguales al centavo. |
| 1.12 | Recargue la página. | El cálculo se conserva. |
| 1.13 | **Cálculo:** «Descargar XML SPGR». | Descarga `DNPIAC<año><mes>.xml` (año y mes de hoy), sin la marca `_BORRADOR`. La suma de `valor` y `valorNoAforado` es 1.000.000.000,37. |

## 2. Casos que afectan el cálculo

Siga en la misma IAC. Cada cargue pide confirmar el reemplazo y devuelve la IAC a borrador; vuelva a calcular.

| N.º | Paso | Resultado esperado |
|---|---|---|
| 2.1 | **MME:** `error_MME_descuadre.xlsx` (faltan $1.000 en Medellín). | «Con errores»: el cierre no se explica por redondeo. No permite enviar a validación. |
| 2.2 | **MME:** `aviso_MME_sin_presupuesto.xlsx` (esos $1.000 pasan a la entidad 15001, sin presupuesto). | «Conforme», con una advertencia sobre 15001. |
| 2.3 | **MME:** `agosto_MME.xlsx`. En **Fun&Fis**, responda «Sí» y cargue `agosto_FUNFIS.xlsx`. | «Conforme». Advierte que Fun&Fis no se usa; los valores son los mismos del caso 1.10. |

## 3. Segundo mes y variaciones: septiembre de 2026

| N.º | Paso | Resultado esperado |
|---|---|---|
| 3.1 | En el listado, «Nueva IAC»: vigencia 2025 - 2026, periodo 2026-09, tipo IAC Corriente. | Se crea en borrador. |
| 3.2 | **MHCP:** radicado `1-2026-000901`, fecha `15/09/2026`, ANH `612345678,90`, ANM `270000000,33` y el soporte. | Guarda. |
| 3.3 | Cargue `septiembre_ANH.xlsx`, `septiembre_ANM.xlsx` y `septiembre_MME.xlsx`. | Sin errores. |
| 3.4 | Revise el paso **Presupuesto**. | Ya está completo: es el mismo del bienio. |
| 3.5 | Calcule y descargue el XML, sin cargar el acumulado. | «Conforme», con la advertencia de que no se verificó el tope de Funcionamiento. Total: **882.345.679,23**. El XML termina en `_BORRADOR`. |
| 3.6 | **Presupuesto:** cargue `septiembre_acumulado.xlsx` y vuelva a calcular. | Mismo total. Advierte que 2 entidades completan su presupuesto: Abejorral (05002) recibe 100.000,00 y Albania (44035) no recibe Funcionamiento; el excedente pasa a FU043. |
| 3.7 | «Descargar XML SPGR». | Sin `_BORRADOR`. Cesar (20000) trae en `ADIR` un descuento de 1234567.89 con tipo 6; su `valor` no se reduce. |
| 3.8 | Descargue el Excel y compárelo con `septiembre_resultado_esperado.xlsx`. | 104 filas iguales al centavo. |
| 3.9 | Abra **Variaciones**. | Compara con 2026-08. Variación total: −117.654.321. Tauramena (85410) ya no recibe Directas. |

## 4. Envío a validación

| N.º | Paso | Resultado esperado |
|---|---|---|
| 4.1 | En septiembre, «Enviar a validación» y confirme. | Queda enviada y no admite cambios ni un nuevo cálculo. El envío es local: no llega a ningún servidor. |

## Valores esperados por concepto

| Concepto | Agosto | Septiembre |
|---|---:|---:|
| Directas (20%) | 196.500.000,07 | 176.469.135,85 |
| Directas Anticipadas (5%) | 49.100.000,02 | 44.117.283,96 |
| Regional - Departamentos | 204.000.000,07 | 179.998.518,56 |
| Regional - Regiones | 136.000.000,05 | 119.999.012,39 |
| Local - Pueblos Indígenas - Ambiente | 1.333.333,33 | 1.176.460,91 |
| Local - Pueblos Indígenas | 8.666.666,67 | 7.646.995,89 |
| Local - NARP - Ambiente | 1.466.666,67 | 1.294.107,00 |
| Local - NARP | 9.533.333,34 | 8.411.695,48 |
| Local - Rrom - Ambiente | 293.333,33 | 258.821,40 |
| Local - Rrom | 1.906.666,67 | 1.682.339,10 |
| Local - Municipios - Ambiente | 16.906.666,66 | 14.917.524,28 |
| Local - Municipios | 109.893.333,40 | 96.963.907,82 |
| CTeI - Ambiente | 20.000.000,01 | 17.646.913,58 |
| CTeI | 80.000.000,03 | 70.587.654,34 |
| Ambiental | 10.000.000,00 | 8.823.456,79 |
| FAE | 22.500.000,01 | 19.852.777,78 |
| FONPET | 22.500.000,01 | 19.852.777,78 |
| Funcionamiento | 10.000.000,00 | 8.823.456,79 |
| SSEC | 10.000.000,00 | 8.823.456,79 |
| Río Magdalena y Canal del Dique | 5.000.000,00 | 4.411.728,40 |
| Paz | 70.000.000,03 | 61.764.197,55 |
| Fiscalización | 10.000.000,00 | 8.823.456,79 |
| Directas (20%) - No aforadas | 3.500.000,00 | 0,00 |
| Directas Anticipadas (5%) - No aforadas | 900.000,00 | 0,00 |
| **Total** | 1.000.000.000,37 | 882.345.679,23 |

## Recorrido automático

`scripts/motor-sgr/recorrido-iac.js` ejecuta estos casos en Chrome, con la misma numeración. Usa una sesión de prueba y simula la API, así que **no prueba el inicio de sesión real**.

```bash
cd scripts/manuales && npm ci --ignore-scripts && cd ../..   # una sola vez
npx ng build
node scripts/motor-sgr/recorrido-iac.js
```

Para regenerar los archivos: `node scripts/motor-sgr/generar-datos-prueba-iac.js`. Calcula los resultados esperados por su cuenta, sin usar el motor de la aplicación.
