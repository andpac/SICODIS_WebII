// Arnés de contraste: ejecuta el motor TS (mismo código que el navegador) sobre las
// plantillas generadas por plantillas_desde_canonico.py y compara con la SDRT.
// Uso: ver scripts/motor-sgr/README.md
import { Workbook } from 'exceljs';
import { readFileSync } from 'fs';
import { PLANTILLA_POR_INSUMO, validarInsumo, prepararCorrida, InsumoNormalizado, valorCelda } from '../../src/app/motor-sgr/insumos';
import { ejecutarCorrida } from '../../src/app/motor-sgr/corrida';
import { D } from '../../src/app/motor-sgr/decimal';

const dir = process.argv[2];
async function main() {
  const cargados: InsumoNormalizado[] = [];
  for (const id of ['proyecciones','poblacion','nbi','desempleo','ppnc','ad-beneficiario','ail-bienio-anterior','porcentaje-fae-fonpet','categorias-municipales']) {
    const libro = new Workbook();
    await libro.xlsx.readFile(`${dir}/${id}.xlsx`);
    const hoja = libro.getWorksheet('Datos')!;
    const m: unknown[][] = [];
    hoja.eachRow({ includeEmpty: true }, (f, n) => { m[n - 1] = (f.values as unknown[]).slice(1); });
    const lect = validarInsumo(PLANTILLA_POR_INSUMO.get(id)!, Array.from(m, f => f ?? []));
    console.log(`${id}: ${lect.filas.length} filas · ${lect.errores} errores · ${lect.advertencias} adv`, lect.hallazgos.slice(0, 3).map(h => `${h.linea}:${h.mensaje}`));
    cargados.push({ insumoId: id, idBienio: 1, version: 1, nombreArchivo: id, fechaCarga: '', filas: lect.filas, hallazgos: lect.hallazgos });
  }
  const { insumos, avisos } = prepararCorrida(cargados, 2027);
  console.log('avisos prep', avisos, 'municipios', insumos.variablesMunicipios.length / insumos.anios.length);
  const r = ejecutarCorrida(insumos, { onProgreso: () => undefined });
  console.log(`estado ${r.estado} · ${r.duracionMs} ms · avisos`, r.avisos);
  r.bienios.forEach(b => console.log(`bienio ${b.bienio}: ${b.compensados.length} compensados, it ${b.iteraciones}, factible ${b.factible}`));
  const ref = JSON.parse(readFileSync(`${dir}/referencia_sdrt.json`, 'utf-8'));
  for (const a of r.anios) {
    const linea: string[] = [];
    a.reporte.errores.slice(0, 2).forEach(h => linea.push('ERR ' + h.mensaje));
    const comparar = (concepto: string, calc: Map<string, any>) => {
      const rfBruto = ref[String(a.anio)]?.[concepto] ?? {};
      const rf: Record<string, string> = {};
      for (const [k, v] of Object.entries(rfBruto)) {
        let kk = k;
        if (concepto === 'AIRR') { kk = 'RE' + k.slice(2).padStart(3, '0'); }
        else if (k === '11001' && concepto !== 'AIL' && concepto !== 'FNPT') { kk = '11000'; }
        rf[kk] = String(new D(rf[kk] ?? 0).plus(new D(v as string)));
      }
      const difs: [string, any, any][] = [];
      let maxDif = new D(0), n = 0, iguales = 0, peor = '';
      const claves = new Set([...Object.keys(rf), ...calc.keys()]);
      let totalRef = new D(0), totalCalc = new D(0);
      for (const k of claves) {
        const vr = new D(rf[k] ?? 0), vc = new D(calc.get(k) ?? 0);
        totalRef = totalRef.plus(vr); totalCalc = totalCalc.plus(vc);
        const d = vc.minus(vr).abs(); n++;
        if (d.lte(1)) iguales++; else difs.push([k, vr, vc]);
        if (d.gt(maxDif)) { maxDif = d; peor = k; }
      }
      if (a.anio === 2027 && difs.length) {
        difs.sort((x, y) => y[2].minus(y[1]).abs().cmp(x[2].minus(x[1]).abs()));
        linea.push('   peores: ' + difs.slice(0, 6).map(([k, vr, vc]) => `${k} ref ${vr.toFixed(0)} calc ${vc.toFixed(0)} (${vr.isZero() ? '∞' : vc.div(vr).minus(1).times(100).toFixed(2)}%)`).join(' | '));
      }
      linea.push(`${concepto}: ${iguales}/${n} ≤$1 · máx dif ${maxDif.toFixed(0)} (${peor}) · tot ref ${totalRef.toFixed(0)} calc ${totalCalc.toFixed(0)}`);
    };
    const dd = a.distribuciones;
    comparar('AIRD', dd.get('AIRD')!.montos);
    comparar('AIRR', dd.get('AIRR')!.montos);
    const ailSum = new Map<string, any>();
    for (const c of ['AILN', 'AILA']) for (const [k, v] of dd.get(c)!.montos) ailSum.set(k, (ailSum.get(k) ?? new D(0)).plus(v));
    comparar('AIL', ailSum);
    comparar('AFAE', dd.get('AFAE')!.montos);
    comparar('FNPT', dd.get('FNPT')!.montos);
    console.log(`== ${a.anio}\n  ` + linea.join('\n  '));
  }
  console.log('AIRR claves ref 2027', Object.keys(ref['2027']['AIRR']), 'calc', [...r.anios[0].distribuciones.get('AIRR')!.montos.keys()]);
}
main().catch(e => { console.error('FALLA', e.message); process.exit(1); });
