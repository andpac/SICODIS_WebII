# Motor de distribución SGR — herramientas de verificación

El motor vive en `src/app/motor-sgr/` (puerto TypeScript de `sgr-distribucion` v0.1.0,
`PROGRAMACION-SGR/sgr-distribucion-0.1.0.zip`). Estas herramientas comprueban que
el puerto reproduce al motor Python y a la distribución de la SDRT.

## 1. Equivalencia con el motor Python (referencia dorada)

`generar_referencia.py` ejecuta el escenario de la prueba de integración del
paquete Python y escribe `src/app/motor-sgr/referencia-python.ts`, que
`motor-sgr.spec.ts` compara cifra por cifra.

```bash
# Descomprimir el paquete Python en una carpeta temporal y apuntar a su src/
python scripts/motor-sgr/generar_referencia.py <ruta>/sgr/src
npx ng test --include src/app/motor-sgr --watch=false --browsers=ChromeHeadless
```

## 2. Contraste con la distribución de la SDRT (datos reales 2027-2036)

```bash
# Plantillas SICODIS desde los CSV canónicos (scripts/insumos_pr/output)
python scripts/motor-sgr/plantillas_desde_canonico.py <carpeta-temporal>

# Mismo código del navegador, en Node (esbuild viene con Angular)
./node_modules/.bin/esbuild scripts/motor-sgr/contraste-sdrt.ts --bundle --platform=node \
  --external:exceljs --outfile=<carpeta-temporal>/contraste.js
NODE_PATH=node_modules node <carpeta-temporal>/contraste.js <carpeta-temporal>
```

Las plantillas generadas contienen datos reales: no las versione. Las categorías
municipales que produce el generador son **sintéticas** (reproducen la elegibilidad
de la SDRT) porque el insumo SGP no está en los CSV canónicos.

Resultado al 2026-12-29 (10 años): AIRD 33/33, AIRR 6/6, AIL 1.038/1.039 y FAE
32-33/33 coinciden con la SDRT con diferencias ≤ $20 (residuos de redondeo). El
FONPET no coincide: el reparto entre grupos de la SDRT (42,70 %) no sale del PPNC
de los insumos y Bogotá difiere; ver `docs/informe-sesion-2026-12-29.md`.
