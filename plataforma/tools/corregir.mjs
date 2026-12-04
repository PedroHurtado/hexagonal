#!/usr/bin/env node
// Compara las respuestas de un solver a ciegas con la clave y lista las discrepancias.
// Uso: node plataforma/tools/corregir.mjs 3   (lee plataforma/.tmp/respuestas-dia-03.json)
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DIR_TMP, ciego, iguales, leerJson, nombreDia } from './lib.mjs';

const nombre = nombreDia(process.argv[2]);
const datos = leerJson(nombre);
const ruta = join(DIR_TMP, `respuestas-${nombre}.json`);
if (!existsSync(ruta)) {
  console.log(`No existe ${ruta}`);
  process.exit(1);
}
const { respuestas = {}, dudas = {} } = JSON.parse(readFileSync(ruta, 'utf8').replace(/^﻿/, ''));

let aciertos = 0;
const fallos = [];
for (const ej of datos.ejercicios) {
  const { vista, clave } = ciego(ej);
  if (iguales(ej.tipo, respuestas[ej.id], clave)) aciertos++;
  else fallos.push({ ej, vista, clave, resp: respuestas[ej.id] });
}

console.log(`${nombre}: el solver coincide con la clave en ${aciertos}/${datos.ejercicios.length}.`);
console.log(`\n===== DISCREPANCIAS (${fallos.length}) =====`);
for (const f of fallos) {
  console.log(`\n--- ${f.ej.id} [${f.ej.tipo}] concepto ${f.ej.concepto}`);
  console.log('Lo que vio el solver: ' + JSON.stringify(f.vista, null, 1));
  console.log('Respondió: ' + JSON.stringify(f.resp));
  console.log('La clave dice: ' + JSON.stringify(f.clave));
  if (dudas[f.ej.id]) console.log('Duda del solver: ' + dudas[f.ej.id]);
}
const soloDudas = Object.entries(dudas).filter(([id]) => !fallos.some((f) => f.ej.id === id));
console.log(`\n===== DUDAS EN EJERCICIOS ACERTADOS (${soloDudas.length}) =====`);
for (const [id, texto] of soloDudas) console.log(`- ${id}: ${texto}`);
