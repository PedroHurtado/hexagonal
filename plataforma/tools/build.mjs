#!/usr/bin/env node
// Valida el contenido y genera plataforma/data/contenido.js (lo que carga index.html).
// Uso: node plataforma/tools/build.mjs
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { DIR_CONTENIDO, RAIZ, RAIZ_REPO, leerJson, nombreDia, validarDia, validarExplorador, validarGlosario, validarSolid } from './lib.mjs';

const dias = [];
let fallos = 0;
for (let i = 1; i <= 8; i++) {
  const nombre = nombreDia(i);
  if (!existsSync(join(DIR_CONTENIDO, `${nombre}.json`))) {
    console.log(`·  ${nombre}: sin contenido todavía`);
    continue;
  }
  try {
    const datos = leerJson(nombre);
    const r = validarDia(datos, nombre);
    if (r.errores.length) {
      fallos++;
      console.log(`✖ ${nombre}: ${r.errores.length} error(es). Ejecuta tools/validar.mjs ${i}`);
    } else {
      console.log(`✔ ${nombre}: ${r.resumen}`);
      dias.push(datos);
    }
  } catch (e) {
    fallos++;
    console.log(`✖ ${nombre}: ${e.message}`);
  }
}

let explorador = null;
if (existsSync(join(DIR_CONTENIDO, 'explorador.json'))) {
  try {
    const datos = leerJson('explorador');
    const r = validarExplorador(datos);
    if (r.errores.length) {
      fallos++;
      console.log(`✖ explorador: ${r.errores.length} error(es). Ejecuta tools/validar.mjs explorador`);
    } else {
      console.log(`✔ explorador: ${r.resumen}`);
      explorador = datos;
    }
  } catch (e) {
    fallos++;
    console.log(`✖ explorador: ${e.message}`);
  }
}

// Mantras y citas del material (los genera tools/frases.mjs).
const frases = existsSync(join(DIR_CONTENIDO, 'frases.json')) ? leerJson('frases') : [];
console.log(`✔ frases: ${frases.length}`);

// Glosario de términos técnicos (las pistas que se abren al pulsar un término subrayado).
let glosario = [];
if (existsSync(join(DIR_CONTENIDO, 'glosario.json'))) {
  const datos = leerJson('glosario');
  const r = validarGlosario(datos, dias);
  if (r.errores.length) {
    fallos++;
    console.log(`✖ glosario: ${r.errores.length} error(es). Ejecuta tools/validar.mjs glosario`);
  } else {
    console.log(`✔ glosario: ${r.resumen}`);
    glosario = datos;
  }
}

// Chuleta de SOLID: una ficha por principio.
let solid = null;
if (existsSync(join(DIR_CONTENIDO, 'solid.json'))) {
  const datos = leerJson('solid');
  const r = validarSolid(datos, dias);
  if (r.errores.length) {
    fallos++;
    console.log(`✖ solid: ${r.errores.length} error(es). Ejecuta tools/validar.mjs solid`);
  } else {
    console.log(`✔ solid: ${r.resumen}`);
    solid = datos;
  }
}

// Ficheros del proyecto para el visor: el código de code/ y el material de docs/.
// Van aparte, en data/ficheros.js, que la web solo carga la primera vez que se abre uno;
// en contenido.js solo viaja la lista de rutas, para saber qué menciones se pueden abrir.
const EXT_VISOR = /\.(java|md|ya?ml|properties|sql|xml)$/;
const SALTAR_DIR = new Set(['target', '.mvn', '.git', 'node_modules', '.idea']);
function recorrer(dir) {
  const out = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory()) { if (!SALTAR_DIR.has(e.name)) out.push(...recorrer(join(dir, e.name))); }
    else if (EXT_VISOR.test(e.name)) out.push(join(dir, e.name));
  }
  return out;
}
const ficheros = {};
for (const base of ['code', 'docs']) {
  const dir = join(RAIZ_REPO, base);
  if (!existsSync(dir)) continue;
  for (const f of recorrer(dir).sort()) ficheros[relative(RAIZ_REPO, f).replace(/\\/g, '/')] = readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
}
const rutas = Object.keys(ficheros);

const dirData = join(RAIZ, 'data');
mkdirSync(dirData, { recursive: true });
const js =
  '// GENERADO por tools/build.mjs a partir de contenido/*.json. No editar a mano.\n' +
  'window.CONTENIDO = ' + JSON.stringify({ dias, explorador, frases, glosario, solid, ficheros: rutas }).replace(/</g, '\\u003c') + ';\n';
writeFileSync(join(dirData, 'contenido.js'), js, 'utf8');
const jsF =
  '// GENERADO por tools/build.mjs a partir de code/ y docs/. No editar a mano.\n' +
  'window.FICHEROS = ' + JSON.stringify(ficheros).replace(/</g, '\\u003c') + ';\n';
writeFileSync(join(dirData, 'ficheros.js'), jsF, 'utf8');
const total = dias.reduce((n, d) => n + d.ejercicios.length, 0);
console.log(`\ndata/contenido.js: ${dias.length} día(s), ${total} ejercicios, ${(js.length / 1024).toFixed(0)} KB.`);
console.log(`data/ficheros.js: ${rutas.length} ficheros de code/ y docs/, ${(jsF.length / 1024).toFixed(0)} KB (se carga al abrir el primero).`);
if (fallos) {
  console.log(`${fallos} fichero(s) con errores se han dejado fuera.`);
  process.exit(1);
}
