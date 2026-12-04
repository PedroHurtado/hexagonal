#!/usr/bin/env node
// Valida el contenido. Uso:
//   node plataforma/tools/validar.mjs            -> todo lo que exista
//   node plataforma/tools/validar.mjs 3          -> solo dia-03.json
//   node plataforma/tools/validar.mjs explorador -> solo explorador.json (igual con glosario y solid)
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { DIR_CONTENIDO, leerJson, nombreDia, validarDia, validarExplorador, validarGlosario, validarSolid } from './lib.mjs';

const args = process.argv.slice(2);
const objetivos = args.length
  ? args.map((a) => (a.startsWith('explorador') ? 'explorador' : a.startsWith('glosario') ? 'glosario' : a.startsWith('solid') ? 'solid' : nombreDia(a)))
  : [...Array.from({ length: 8 }, (_, i) => nombreDia(i + 1)), 'explorador', 'glosario', 'solid'].filter((n) => existsSync(join(DIR_CONTENIDO, `${n}.json`)));

// El glosario se valida contra los días: los conceptos que cita deben existir.
const diasCargados = () => Array.from({ length: 8 }, (_, i) => nombreDia(i + 1)).filter((n) => existsSync(join(DIR_CONTENIDO, `${n}.json`))).map((n) => leerJson(n));

let fallos = 0;
for (const nombre of objetivos) {
  let r;
  try {
    const datos = leerJson(nombre);
    r = nombre === 'explorador' ? validarExplorador(datos) : nombre === 'glosario' ? validarGlosario(datos, diasCargados()) : nombre === 'solid' ? validarSolid(datos, diasCargados()) : validarDia(datos, nombre);
  } catch (e) {
    console.log(`\n✖ ${nombre}: ${e.message}`);
    fallos++;
    continue;
  }
  const ok = r.errores.length === 0;
  console.log(`\n${ok ? '✔' : '✖'} ${nombre}: ${r.resumen}`);
  for (const e of r.errores) console.log(`   ERROR  ${e}`);
  for (const a of r.avisos) console.log(`   aviso  ${a}`);
  if (!ok) fallos++;
}
if (!objetivos.length) console.log('No hay contenido que validar todavía.');
console.log(fallos ? `\n${fallos} fichero(s) con errores.` : '\nTodo correcto.');
process.exit(fallos ? 1 : 0);
