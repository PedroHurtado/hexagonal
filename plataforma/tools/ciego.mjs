#!/usr/bin/env node
// Genera la versión SIN RESPUESTAS de los ejercicios de un día, para resolverlos a ciegas.
// Uso: node plataforma/tools/ciego.mjs 3   ->  plataforma/.tmp/ciego-dia-03.json
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DIR_TMP, ciego, leerJson, nombreDia } from './lib.mjs';

const nombre = nombreDia(process.argv[2]);
const datos = leerJson(nombre);
const salida = {
  instrucciones:
    'Resuelve cada ejercicio. Escribe tus respuestas en plataforma/.tmp/respuestas-' + nombre + '.json con la forma ' +
    '{"respuestas": {"<id>": <respuesta en el formato que indica "responde">}, "dudas": {"<id>": "por qué es ambiguo o discutible"}}.',
  // La teoría que el alumno ha leído antes de practicar.
  teoria: datos.conceptos.map((c) => ({ titulo: c.titulo, idea: c.idea, detalle: c.detalle, ...(c.trampa ? { trampa: c.trampa } : {}) })),
  ejercicios: datos.ejercicios.map((e) => ciego(e).vista),
};
mkdirSync(DIR_TMP, { recursive: true });
const ruta = join(DIR_TMP, `ciego-${nombre}.json`);
writeFileSync(ruta, JSON.stringify(salida, null, 2), 'utf8');
console.log(`${salida.ejercicios.length} ejercicios sin respuestas en ${ruta}`);
