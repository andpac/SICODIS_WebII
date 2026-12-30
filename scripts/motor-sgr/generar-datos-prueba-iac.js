// Genera los archivos ficticios para probar la IAC mensual.
// Uso: node scripts/motor-sgr/generar-datos-prueba-iac.js [carpeta-de-salida]
//
// Los resultados esperados se calculan aquí con enteros (BigInt), sin usar el
// motor de la aplicación, para que compararlos sirva de prueba.
const fs = require('fs');
const path = require('path');
const ExcelJS = require('../../node_modules/exceljs/dist/exceljs.min.js');

const RAIZ = path.join(__dirname, '../..');
const SALIDA = process.argv[2] || path.join(RAIZ, 'docs/guias/datos-prueba-iac');

const DEPARTAMENTOS = { '05000': 'Antioquia', 15000: 'Boyacá', 20000: 'Cesar', 44000: 'La Guajira', 50000: 'Meta', 85000: 'Casanare' };
const MUNICIPIOS = {
  '05001': 'Medellín', '05002': 'Abejorral', '05030': 'Amagá', 15572: 'Puerto Boyacá', 20250: 'El Paso',
  20400: 'La Jagua de Ibirico', 44035: 'Albania', 50568: 'Puerto Gaitán', 85410: 'Tauramena',
};
const REGIONES = {
  RE001: 'Región Caribe', RE002: 'Región Centro - Oriente', RE003: 'Región Eje - Cafetero',
  RE004: 'Región Pacífico', RE005: 'Región Centro - Sur - Amazonía', RE006: 'Región del Llano',
};
const OTROS = {
  CI001: 'Comunidades Indígenas', CI002: 'Comunidades NARP', CI003: 'Comunidades Rrom', SE001: 'Asignación Ambiental',
  SE003: 'Ciencia, Tecnología e Innovación - Convocatorias', SE005: 'Ciencia, Tecnología e Innovación - Ambiente',
  MO001: 'DNP - SSEC', MO002: 'Contraloría - SSEC', MO003: 'Procuraduría - SSEC', BO002: 'Cormagdalena', '01000': 'Asignaciones Paz',
  FU043: 'Funcionamiento (Recursos por distribuir)', FI002: 'Servicio Geológico Colombiano', FI003: 'Agencia Nacional de Minería',
  FI004: 'Agencia Nacional de Hidrocarburos', FI005: 'Ministerio de Minas y Energía',
};
const NOMBRES = { ...DEPARTAMENTOS, ...MUNICIPIOS, ...REGIONES, ...OTROS };
const DEP = Object.keys(DEPARTAMENTOS).sort();
const MUN = Object.keys(MUNICIPIOS).sort();
const DIRECTAS = [...DEP, ...MUN.filter(m => m !== '05002')];

// Concepto → [porcentaje, beneficiarios]
const CONCEPTOS = {
  56: ['20', DIRECTAS], 57: ['5', DIRECTAS],
  60: ['20.4', DEP], 61: ['13.6', Object.keys(REGIONES)],
  62: ['0.133333333333333', ['CI001']], 63: ['0.866666666666667', ['CI001']],
  64: ['0.146666666666667', ['CI002']], 65: ['0.953333333333333', ['CI002']],
  66: ['0.029333333333333', ['CI003']], 67: ['0.190666666666667', ['CI003']],
  68: ['1.69066666666667', MUN], 69: ['10.9893333333333', MUN],
  71: ['2', ['SE005']], 73: ['8', ['SE003']], 74: ['1', ['SE001']],
  75: ['2.25', DEP], 76: ['2.25', [...DEP, ...MUN]], 77: ['1', MUN], 78: ['1', ['MO001', 'MO002', 'MO003']],
  79: ['0.5', ['BO002']], 80: ['7', ['01000']], 84: ['1', ['FI002', 'FI003', 'FI004', 'FI005']],
};
const CIERRE_PROPIO = [75, 76, 77, 78, 84];
const ids = Object.keys(CONCEPTOS).map(Number);

// Presupuesto ficticio y repetible: $2.400 millones por punto porcentual.
const presupuesto = ids.flatMap(id => {
  const [porcentaje, entidades] = CONCEPTOS[id];
  const pesos = entidades.map((_, i) => 100 + ((i + 1) * 37 + id * 13) % 97);
  const suma = pesos.reduce((a, b) => a + b, 0);
  return entidades.map((codigo, i) => ({ codigo, id, valor: Math.round(Number(porcentaje) * 2.4e9 * pesos[i] / suma) }));
});

/** Reparte `total` centavos según pesos; el residuo queda en la última entidad. */
function repartir(total, entidades, semilla) {
  const pesos = entidades.map((_, i) => 60 + ((i + 2) * 41 + semilla) % 89);
  const suma = pesos.reduce((a, b) => a + b, 0);
  const partes = pesos.map(p => Math.floor(total * p / suma));
  partes[partes.length - 1] += total - partes.reduce((a, b) => a + b, 0);
  return new Map(entidades.map((e, i) => [e, partes[i]]));
}

/**
 * Funcionamiento distribuido antes del mes, en centavos. `saldos` fija lo que les
 * queda a las entidades que llegan al tope; las demás llevan un 40% de avance.
 */
function acumulado(saldos) {
  return new Map(presupuesto.filter(p => p.id === 77)
    .map(p => [p.codigo, p.codigo in saldos ? p.valor * 100 - saldos[p.codigo] : p.valor * 40]));
}

/** Construye los insumos de un mes. Todos los valores van en centavos. */
function mes({ anh, anm, noAforado20, noAforado5, directas, semilla, saldos = {}, descuentos = {} }) {
  const recaudo = anh + anm;
  const ad20 = Math.round(recaudo * 0.2);
  const ad5 = Math.round(recaudo * 0.05);
  const noAforadas = directas.slice(1, 4);
  return {
    anh, anm, recaudo, ad20, ad5, descuentos, acumulado: acumulado(saldos),
    mme: {
      56: repartir(ad20 - noAforado20, directas, semilla),
      57: repartir(ad5 - noAforado5, directas, semilla + 5),
      115: repartir(noAforado20, noAforadas, semilla + 9),
      116: repartir(noAforado5, noAforadas, semilla + 11),
    },
  };
}

const redondear = (num, den) => (2n * num + den) / (2n * den);   // mitad hacia arriba, positivos

function calcular(m) {
  const fuente = fs.readFileSync(path.join(RAIZ, 'src/app/data/sgr-iac-orden-entidades.ts'), 'utf8');
  const orden = new Map(/= `([\s\S]*?)`/.exec(fuente)[1].trim().split(/\s+/).map((c, i) => [c, i]));
  const filas = new Map();   // `${concepto}|${entidad}` → centavos
  for (const [id, valores] of Object.entries(m.mme)) {
    for (const [codigo, v] of valores) { if (v) { filas.set(`${id}|${codigo}`, BigInt(v)); } }
  }
  const ajustar = (id, diferencia) => {
    const claves = [...filas.keys()].filter(k => k.startsWith(`${id}|`));
    const ultima = claves.sort((a, b) => orden.get(a.split('|')[1]) - orden.get(b.split('|')[1])).pop();
    filas.set(ultima, filas.get(ultima) + diferencia);
  };
  const ESCALA = 10n ** 15n;
  for (const id of ids.filter(i => i > 57)) {
    const [entero, decimales = ''] = CONCEPTOS[id][0].split('.');
    const porcentaje = BigInt(entero + decimales.padEnd(15, '0'));
    const partidas = presupuesto.filter(p => p.id === id);
    const total = partidas.reduce((a, p) => a + BigInt(p.valor), 0n);
    const monto = BigInt(m.recaudo) * porcentaje;
    let suma = 0n;
    for (const p of partidas) {
      const v = redondear(BigInt(p.valor) * monto, total * 100n * ESCALA);
      filas.set(`${id}|${p.codigo}`, v);
      suma += v;
    }
    if (CIERRE_PROPIO.includes(id)) {
      // Redondeo con signo del residuo exacto: calculado menos redondeado.
      const num = monto - suma * 100n * ESCALA;
      const r = redondear(num < 0n ? -num : num, 100n * ESCALA);
      if (r) { ajustar(id, num < 0n ? -r : r); }
    }
  }
  // Tope de Funcionamiento: el excedente sobre el saldo pasa a FU043.
  let excedente = 0n;
  for (const p of presupuesto.filter(x => x.id === 77)) {
    const clave = `77|${p.codigo}`;
    const saldo = BigInt(p.valor * 100 - m.acumulado.get(p.codigo));
    if (filas.get(clave) <= saldo) { continue; }
    excedente += filas.get(clave) - saldo;
    if (saldo) { filas.set(clave, saldo); } else { filas.delete(clave); }
  }
  if (excedente) { filas.set('77|FU043', excedente); }
  const total = [...filas.values()].reduce((a, b) => a + b, 0n);
  if (total !== BigInt(m.recaudo)) { ajustar(69, BigInt(m.recaudo) - total); }
  return filas;
}

// ===================== Escritura =====================

const pesos = c => Number(c) / 100;

async function escribir(nombre, armar) {
  const libro = new ExcelJS.Workbook();
  libro.creator = 'SICODIS - datos ficticios';
  libro.created = libro.modified = new Date('2026-12-30T00:00:00Z');
  armar(libro);
  fs.writeFileSync(path.join(SALIDA, nombre), Buffer.from(await libro.xlsx.writeBuffer()));
}

const COLUMNAS = {
  ANH: { 4: 'Código DANE', 5: 'Beneficiario', 6: 'AD 20 %', 7: 'AD 5 % anticipado', 8: 'AD 20 % Obras por Regalías (SSF)', 9: 'AD 5 % Obras por Regalías (SSF)' },
  MME: { 4: 'Código DANE', 5: 'Beneficiario', 6: 'AD 20 %', 7: 'AD 5 % anticipado', 8: 'Descuentos', 9: 'AD 20 % no aforados', 10: 'AD 5 % no aforados' },
  FUNFIS: { 4: 'Código DANE', 5: 'Entidad', 6: 'Funcionamiento', 7: 'Fiscalización' },
};
COLUMNAS.ANM = COLUMNAS.ANH;

/** `filas`: [código, valores desde la columna 6...]. */
function determinaciones(nombre, participante, filas) {
  return escribir(nombre, libro => {
    const hoja = libro.addWorksheet(participante === 'FUNFIS' ? 'FUN_FIS_Determinaciones' : `AD_${participante}`);
    hoja.getCell('A1').value = `DATOS FICTICIOS DE PRUEBA · Determinaciones ${participante}`;
    for (const [columna, titulo] of Object.entries(COLUMNAS[participante])) {
      hoja.getCell(14, Number(columna)).value = titulo;
      hoja.getColumn(Number(columna)).width = 24;
    }
    hoja.getRow(14).font = { bold: true };
    filas.forEach(([codigo, ...valores], i) => {
      hoja.getCell(15 + i, 4).value = codigo;
      hoja.getCell(15 + i, 5).value = NOMBRES[codigo] ?? 'Entidad de prueba';
      valores.forEach((v, j) => { hoja.getCell(15 + i, 6 + j).value = v; });
    });
  });
}

function libroPresupuesto(nombre, filas) {
  return escribir(nombre, libro => {
    const hoja = libro.addWorksheet('Presupuesto');
    hoja.addRow(['codigo_entidad', 'entidad', 'id_concepto', 'valor']).font = { bold: true };
    filas.forEach(p => hoja.addRow([p.codigo, NOMBRES[p.codigo] ?? 'Entidad de prueba', p.id, p.valor]));
    [18, 45, 14, 20].forEach((ancho, i) => { hoja.getColumn(i + 1).width = ancho; });
  });
}

function libroAcumulado(nombre, m) {
  return escribir(nombre, libro => {
    const hoja = libro.addWorksheet('Acumulado');
    hoja.addRow(['codigo_entidad', 'entidad', 'acumulado']).font = { bold: true };
    for (const [codigo, v] of m.acumulado) { hoja.addRow([codigo, NOMBRES[codigo], pesos(v)]); }
    [18, 45, 20].forEach((ancho, i) => { hoja.getColumn(i + 1).width = ancho; });
  });
}

const filasMme = (m, cambios = {}) => [...m.mme[56].keys()].map(e => {
  const v = id => pesos((m.mme[id].get(e) ?? 0) + (cambios[`${id}|${e}`] ?? 0));
  return [e, v(56), v(57), pesos(m.descuentos[e] ?? 0), v(115), v(116)];
});

/** ANH y ANM se reparten lo que reporta el MME, incluidos los no aforados. */
function filasAgencia(m, agencia) {
  return [...m.mme[56].keys()].map(e => {
    const parte = (...conceptos) => {
      const total = conceptos.reduce((a, id) => a + (m.mme[id].get(e) ?? 0), 0);
      const deAnh = Math.floor(total * m.anh / m.recaudo);
      return pesos(agencia === 'ANH' ? deAnh : total - deAnh);
    };
    return [e, parte(56, 115), parte(57, 116), 0, 0];
  });
}

function libroEsperado(nombre, m) {
  const filas = calcular(m);
  return escribir(nombre, libro => {
    const resumen = libro.addWorksheet('Por concepto');
    resumen.addRow(['id_concepto', 'valor']);
    for (const id of [...ids, 115, 116]) {
      resumen.addRow([id, pesos([...filas].filter(([k]) => k.startsWith(`${id}|`)).reduce((a, [, v]) => a + v, 0n))]);
    }
    resumen.addRow(['TOTAL', pesos(m.recaudo)]);
    const detalle = libro.addWorksheet('Detalle');
    detalle.addRow(['id_concepto', 'codigo_entidad', 'entidad', 'valor']);
    for (const [clave, v] of filas) {
      const [id, codigo] = clave.split('|');
      detalle.addRow([Number(id), codigo, NOMBRES[codigo], pesos(v)]);
    }
    [resumen, detalle].forEach(h => { h.getRow(1).font = { bold: true }; h.columns.forEach(c => { c.width = 24; }); });
  });
}

/** PDF mínimo válido para el soporte del MHCP. */
function escribirSoporte() {
  const contenido = 'BT /F1 16 Tf 60 740 Td (Soporte ficticio de prueba - IAC) Tj ET';
  const objetos = [
    '<</Type/Catalog/Pages 2 0 R>>', '<</Type/Pages/Kids[3 0 R]/Count 1>>',
    '<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>',
    `<</Length ${contenido.length}>>stream\n${contenido}\nendstream`, '<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>',
  ];
  let pdf = '%PDF-1.4\n';
  const inicios = objetos.map((o, i) => { const p = pdf.length; pdf += `${i + 1} 0 obj${o}endobj\n`; return p; });
  const xref = pdf.length;
  pdf += `xref\n0 6\n0000000000 65535 f \n${inicios.map(p => `${String(p).padStart(10, '0')} 00000 n \n`).join('')}`
       + `trailer<</Size 6/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF\n`;
  fs.writeFileSync(path.join(SALIDA, 'soporte_mhcp.pdf'), pdf, 'latin1');
}

async function main() {
  fs.mkdirSync(SALIDA, { recursive: true });
  const agosto = mes({ anh: 70_000_000_025, anm: 30_000_000_012, noAforado20: 350_000_000, noAforado5: 90_000_000, directas: DIRECTAS, semilla: 3 });
  // Septiembre: menos recaudo y sin Tauramena en las Directas.
  const septiembre = mes({ anh: 61_234_567_890, anm: 27_000_000_033, noAforado20: 0, noAforado5: 0, directas: DIRECTAS.filter(e => e !== '85410'), semilla: 21,
    // Abejorral recibe $100.000 y Albania agotó su presupuesto; Cesar tiene un descuento.
    saldos: { '05002': 10_000_000, 44035: 0 }, descuentos: { 20000: 123_456_789 } });

  await libroPresupuesto('presupuesto.xlsx', presupuesto);
  for (const [nombre, m] of [['agosto', agosto], ['septiembre', septiembre]]) {
    await determinaciones(`${nombre}_ANH.xlsx`, 'ANH', filasAgencia(m, 'ANH'));
    await determinaciones(`${nombre}_ANM.xlsx`, 'ANM', filasAgencia(m, 'ANM'));
    await determinaciones(`${nombre}_MME.xlsx`, 'MME', filasMme(m));
    await libroAcumulado(`${nombre}_acumulado.xlsx`, m);
    await libroEsperado(`${nombre}_resultado_esperado.xlsx`, m);
  }
  await determinaciones('agosto_FUNFIS.xlsx', 'FUNFIS', [['05001', 1_000_000, 0], ['05002', 0, 2_000_000]]);
  escribirSoporte();

  // Casos con problemas intencionales
  await determinaciones('error_ANH.xlsx', 'ANH', [
    ['05001', 1000, 100, 0, 0], ['05001', 500, 50, 0, 0], ['20000', -300, 0, 0, 0], ['44000', 'pendiente', 0, 0, 0], ['ABC', 100, 0, 0, 0],
  ]);
  const sinPaz = presupuesto.filter(p => p.id !== 80);
  await libroPresupuesto('error_presupuesto.xlsx', [
    ...sinPaz, { codigo: '05002', id: 115, valor: 1000 }, { codigo: sinPaz[0].codigo, id: sinPaz[0].id, valor: 1000 }, { codigo: '15001', id: 69, valor: -1 },
  ]);
  await determinaciones('error_MME_descuadre.xlsx', 'MME', filasMme(agosto, { '56|05001': -100_000 }));
  const ajena = filasMme(agosto, { '56|05001': -100_000 });
  ajena.push(['15001', 1000, 0, 0, 0, 0]);
  await determinaciones('aviso_MME_sin_presupuesto.xlsx', 'MME', ajena);

  console.log('Datos en', SALIDA);
  for (const [nombre, m] of [['agosto', agosto], ['septiembre', septiembre]]) {
    console.log(nombre, 'ANH', pesos(m.anh), 'ANM', pesos(m.anm), 'total', pesos(m.recaudo), 'filas', calcular(m).size,
      'ajuste filas>0:', [...calcular(m).values()].every(v => v > 0n));
  }
}
main();
