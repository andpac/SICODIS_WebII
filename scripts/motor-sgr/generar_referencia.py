"""Genera la referencia dorada del motor Python para las pruebas del puerto TypeScript.

Ejecuta, con el paquete `sgr-distribucion` v0.1.0, el mismo escenario de la
prueba de integración del paquete (corrida anual 2027 con datos sintéticos
determinísticos) y vuelca cada cifra intermedia y final a
`src/app/motor-sgr/referencia-python.ts`. La prueba
`motor-sgr.spec.ts` reproduce el escenario en TypeScript y exige igualdad exacta.

Uso:
    python scripts/motor-sgr/generar_referencia.py <ruta a sgr/src>
"""

from __future__ import annotations

import json
import sys
from decimal import Decimal as D
from pathlib import Path

sys.path.insert(0, sys.argv[1])

from sgr import conceptos as C  # noqa: E402
from sgr.catalogos import regiones as R  # noqa: E402
from sgr.modelo import Totales, VariablesAnio  # noqa: E402
from sgr.reglas import ail, air, fae, fonpet  # noqa: E402
from sgr.reglas import nivel_asignacion as N  # noqa: E402
from sgr.reglas.factores import producto_factores  # noqa: E402
from sgr.parametros import VIGENTE  # noqa: E402
from sgr.reglas.fonpet import Grupo  # noqa: E402

SGR_2027 = D("10494962083559")
ANIO = 2027
TOTALES = Totales(anio=ANIO, nbi_nacional=D("14.28"),
                  desempleo_nacional=D("10.69"), poblacion_nacional=D("53110609"))

departamentos = [
    VariablesAnio(codigo=cod, anio=ANIO, poblacion=D(400_000 + i * 120_000),
                  nbi=D("11") + D(i) / 8, desempleo=D("9") + D(i) / 25,
                  ppnc=D(50_000_000 + i * 3_000_000))
    for i, cod in enumerate(R.DEPARTAMENTOS)
]
municipios = []
for i in range(120):
    dpto = R.DEPARTAMENTOS[i % 10]
    municipios.append(VariablesAnio(codigo=f"{dpto[:2]}{i + 1:03d}", anio=ANIO,
                                    poblacion=D(8_000 + i * 900),
                                    nbi=D("13") + D(i % 25) / 2,
                                    ppnc=D(1_000_000 + i * 40_000)))
departamento_de = {m.codigo: f"{m.codigo[:2]}000" for m in municipios}


def s(m):
    return {k: str(v) for k, v in sorted(m.items())}


ref: dict = {}
montos = N.montos_por_asignacion(SGR_2027)
ref["montos"] = s(montos)
ref["agregados"] = s(N.agregar(montos))

air_100 = montos["AIRD"] + montos["AIRR"]
d_airD, d_airR = air.distribuir(air_100, departamentos, TOTALES)
ref["airD"] = s(d_airD.montos)
ref["airR"] = s(d_airR.montos)
ref["airParticipacion"] = s(air.participacion_departamentos(departamentos, TOTALES))

part = ail.participacion_sin_compensar(municipios, TOTALES)
ref["ailParticipacion"] = s(part)
ail_bienio_total = (montos["AILN"] + montos["AILA"]) * 2
sin_compensar = {c: p * ail_bienio_total for c, p in part.items()}
caido = sorted(sin_compensar)[0]
anterior = {c: v * D("0.9") for c, v in sin_compensar.items()}
anterior[caido] = sin_compensar[caido] * D(5)
comp = ail.compensar_bienio(sin_compensar, anterior)
ref["compensados"] = comp.compensados
ref["iteraciones"] = comp.iteraciones
ref["compensada"] = s(comp.montos)

ail_anio = montos["AILN"] + montos["AILA"]
anualizada = ail.anualizar(comp.montos, ail_anio, ail_bienio_total)
d_ailN, d_ailA = ail.separar_marca_ambiental(anualizada, montos["AILA"], ANIO)
ref["ailN"] = s(d_ailN.montos)
ref["ailA"] = s(d_ailA.montos)

ad = {}
productores = [m.codigo for m in municipios[:20]]
for cod in productores:
    ad[cod] = montos["ADIR"] // len(productores) + montos["ADAN"] // len(productores)
ad[productores[0]] += montos["ADIR"] + montos["ADAN"] - sum(ad.values())

aportes = air.aporte_por_departamento_a_region(air_100, departamentos, TOTALES)
base = fae.base_departamental(
    air_100_por_departamento={c: d_airD[c] + aportes[c] for c in R.DEPARTAMENTOS},
    ail_por_municipio={c: d_ailN[c] + d_ailA[c] for c in anualizada},
    ad_por_beneficiario=ad, departamento_de=departamento_de)
ref["faeBase"] = s(base)
ref["fae"] = s(fae.distribuir(montos["AFAE"], base, ANIO).montos)

grupos = {d.codigo: Grupo.UNO for d in departamentos}
grupos.update({m.codigo: Grupo.DOS for m in municipios})
ref["fonpet"] = s(fonpet.distribuir(montos["FNPT"], departamentos + municipios, grupos, TOTALES).montos)

meta = producto_factores(
    {"pobreza": D("13.45"), "poblacion": D("1160351"), "desempleo": D("10.86")},
    {"pobreza": D("14.28"), "poblacion": D("53110609"), "desempleo": D("10.69")},
    VIGENTE.pond_air)
ref["productoMeta"] = str(meta)

salida = Path(__file__).resolve().parents[2] / "src/app/motor-sgr/referencia-python.ts"
salida.write_text(
    "/* eslint-disable */\n"
    "// Generado por scripts/motor-sgr/generar_referencia.py con sgr-distribucion v0.1.0.\n"
    "// No editar a mano: regenerar si cambia el motor de referencia.\n"
    f"export const REFERENCIA_PYTHON = {json.dumps(ref, indent=1, ensure_ascii=False)} as const;\n",
    encoding="utf-8")
print(f"Referencia escrita en {salida} ({sum(len(v) if isinstance(v, dict) else 1 for v in ref.values())} cifras)")
