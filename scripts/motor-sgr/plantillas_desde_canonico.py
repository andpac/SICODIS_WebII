"""Genera las plantillas SICODIS de insumos a partir de los CSV canónicos (periodo 2027-2036).

Sirve para probar el motor local con datos reales: produce un .xlsx por insumo
(hoja «Datos», mismo formato que «Descargar plantilla») y un JSON con los
resultados de la SDRT (AIRD, AIRR, AIL, FAE, FONPET por entidad y año) para
contrastar el cálculo.

Supuestos de esta prueba (no del motor):
- Ingresos corrientes del año = (AIRD + AIRR de la SDRT) / 34%.
- Desempleo nacional 10,69 (el DDS no trae fila nacional); el NBI nacional sí viene en el CSV.
  En la AIR ese denominador se cancela al normalizar las participaciones.
- Desempleo departamental = `u_proyectado` del DDS.
- AIL del bienio anterior = AIL_NBI + AIL_ADS de 2025 y 2026 (PR 2025-2034).

Uso:
    python scripts/motor-sgr/plantillas_desde_canonico.py <carpeta de salida>
"""

from __future__ import annotations

import csv
import json
import sys
from collections import defaultdict
from decimal import Decimal as D, ROUND_HALF_UP
from pathlib import Path

from openpyxl import Workbook

CANON = Path(__file__).resolve().parents[1] / "insumos_pr" / "output"
SALIDA = Path(sys.argv[1])
SALIDA.mkdir(parents=True, exist_ok=True)
PERIODO = "2027-2036"


def filas(nombre: str) -> list[dict]:
    with (CANON / nombre).open(encoding="utf-8-sig") as f:
        return list(csv.DictReader(f))


def dane(nivel: str, codigo: str) -> str:
    codigo = codigo.strip()
    if nivel == "NAC":
        return "00000"
    if nivel == "DEP":
        return codigo.zfill(2)[:2] + "000"
    return codigo.zfill(5)


def escribir(insumo: str, encabezado: list[str], datos: list[list]) -> None:
    libro = Workbook()
    hoja = libro.active
    hoja.title = "Datos"
    hoja.append(encabezado)
    for fila in datos:
        hoja.append(fila)
    for celda in hoja["A"][1:]:
        celda.number_format = "@"
    libro.save(SALIDA / f"{insumo}.xlsx")
    print(f"  {insumo}.xlsx · {len(datos)} filas")


dist = [r for r in filas("canonico_distribucion.csv") if r["periodo"] == PERIODO]
dist25 = [r for r in filas("canonico_distribucion.csv") if r["periodo"] == "2025-2034"]

# --- Proyecciones: base implícita en la AIR de la SDRT -----------------------
air = defaultdict(D)
for r in dist:
    if r["sigla"] in ("AIRD", "AIRR"):
        air[int(r["anio"])] += D(r["valor"])
base = {a: (v / D("0.34")).quantize(D(1), ROUND_HALF_UP) for a, v in sorted(air.items())}
escribir("proyecciones", ["anio", "ingresos_corrientes"], [[a, int(v)] for a, v in base.items()])

# --- Población (total por año) -------------------------------------------------
pob = [r for r in filas("canonico_dane_poblacion.csv") if r["periodo"] == PERIODO and r["area_norm"] == "total"]
escribir("poblacion", ["codigo_dane", "nombre", "anio", "poblacion"],
         [[dane(r["nivel"], r["codigo"]), r["nombre"], int(r["anio"]), int(float(r["poblacion"]))] for r in pob])

# --- NBI ------------------------------------------------------------------------
nbi = [r for r in filas("canonico_dane_nbi.csv")
       if r["periodo"] == PERIODO and r["ambito"] == "total" and r["componente_nbi"].startswith("Prop de Personas en NBI")]
# El total nacional viene como DEP "00" y repetido como MUN "00000": se deja una sola fila 00000.
vistos_nbi: set[str] = set()
datos_nbi = []
for r in nbi:
    codigo = "00000" if r["codigo"].strip("0") == "" else dane(r["nivel"], r["codigo"])
    if r["valor"] and codigo not in vistos_nbi:
        vistos_nbi.add(codigo)
        datos_nbi.append([codigo, r["nombre"], None, float(r["valor"])])
escribir("nbi", ["codigo_dane", "nombre", "anio", "nbi"], datos_nbi)

# --- Desempleo (u_proyectado) ---------------------------------------------------
dds = [r for r in filas("canonico_dds.csv") if r["periodo"] == PERIODO and r["variable"] == "u_proyectado"]
anios = sorted({int(r["anio"]) for r in dds})
datos_des = [["00000", "Total nacional (supuesto de prueba)", a, 10.69] for a in anios]
datos_des += [[dane("DEP", r["codigo"]), r["nombre"], int(r["anio"]), float(r["valor"])] for r in dds]
escribir("desempleo", ["codigo_dane", "nombre", "anio", "tasa_desempleo"], datos_des)

# --- PPNC -----------------------------------------------------------------------
pas = [r for r in filas("canonico_pasivo.csv") if r["periodo"] == PERIODO and r["concepto"] == "total"]
escribir("ppnc", ["codigo_dane", "nombre", "ppnc"],
         [[dane(r["nivel"], r["codigo"]), r["nombre_entidad"], float(r["valor"])] for r in pas if float(r["valor"]) > 0])

# --- AD por beneficiario (de la distribución SDRT) ------------------------------
ad = defaultdict(lambda: [D(0), D(0)])
for r in dist:
    if r["sigla"] in ("ADIR", "ADAN"):
        ad[(r["cod_entidad"].zfill(5), int(r["anio"]))][0 if r["sigla"] == "ADIR" else 1] += D(r["valor"])
escribir("ad-beneficiario", ["codigo_dane", "nombre", "anio", "ad_20", "ad_5"],
         [[c, "", a, float(v[0]), float(v[1])] for (c, a), v in sorted(ad.items())])

# --- AIL del bienio anterior (2025 + 2026) --------------------------------------
ail_ant = defaultdict(D)
for r in dist25:
    if r["sigla"] in ("AIL_NBI", "AIL_ADS") and r["anio"] in ("2025", "2026"):
        ail_ant[r["cod_entidad"].zfill(5)] += D(r["valor"])
escribir("ail-bienio-anterior", ["codigo_dane", "nombre", "ail_bienio_anterior"],
         [[c, "", float(v)] for c, v in sorted(ail_ant.items())])

# --- Ahorro: participación FAE / FONPET de 2027 ---------------------------------
fae = sum(D(r["valor"]) for r in dist if r["sigla"] == "AFAE" and r["anio"] == "2027")
fonpet = sum(D(r["valor"]) for r in dist if r["sigla"] == "FNPT" and r["anio"] == "2027")
pct_fae = (fae / base[2027] * 100).quantize(D("0.01"))
pct_fonpet = D("4.5") - pct_fae
fonpet_g1 = sum(D(r["valor"]) for r in dist if r["sigla"] == "FNPT" and r["anio"] == "2027" and r["nivel"] == "DEP")
pct_g1 = fonpet_g1 / fonpet * 100
escribir("porcentaje-fae-fonpet", ["concepto", "porcentaje"],
         [["FAE", float(pct_fae)], ["FONPET", float(pct_fonpet)], ["FONPET_GRUPO1", str(pct_g1)]])

# --- Categorías SINTÉTICAS (solo para la prueba): reproducen la elegibilidad de la SDRT.
# Municipio con AIL>0 en la SDRT y NBI <= nacional -> categoría 6; resto -> 1.
# Los códigos sin AIL ni NBI alto (áreas no municipalizadas, 88001) no se listan.
nbi_nac = next(v for c, _, _, v in datos_nbi if c == "00000")
nbi_mun = {c: v for c, _, _, v in datos_nbi if c != "00000" and not c.endswith("000")}
con_ail = {r["cod_entidad"].zfill(5) for r in dist if r["sigla"] in ("AIL_NBI", "AIL_ADS") and r["anio"] == "2027"}
cats = []
if "88000" in con_ail:  # la AIL de San Andrés isla (88001) la recibe la gobernación
    con_ail.add("88001")
for c, v in sorted(nbi_mun.items()):
    if c in con_ail:
        cats.append([c, "", 6 if v <= nbi_nac else 1])
    elif v <= nbi_nac:
        cats.append([c, "", 1])
escribir("categorias-municipales", ["codigo_dane", "nombre", "categoria"], cats)
print(f"  FAE {pct_fae}% / FONPET {pct_fonpet}% (FONPET observado {(fonpet / base[2027] * 100).quantize(D('0.0001'))}%)")

# --- Referencia SDRT para el contraste -------------------------------------------
mapa = {"AIRD": "AIRD", "AIRR": "AIRR", "AIL_NBI": "AIL", "AIL_ADS": "AIL", "AFAE": "AFAE", "FNPT": "FNPT"}
ref: dict = defaultdict(lambda: defaultdict(dict))
for r in dist:
    concepto = mapa.get(r["sigla"])
    if not concepto:
        continue
    codigo = r["cod_entidad"].zfill(5) if concepto != "AIRR" else r["cod_entidad"]
    previo = D(ref[r["anio"]][concepto].get(codigo, "0"))
    ref[r["anio"]][concepto][codigo] = str(previo + D(r["valor"]))
(SALIDA / "referencia_sdrt.json").write_text(json.dumps(ref, ensure_ascii=False), encoding="utf-8")
print(f"Plantillas y referencia en {SALIDA}")
