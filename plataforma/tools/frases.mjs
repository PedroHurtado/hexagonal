#!/usr/bin/env node
// Extrae de docs/day-0N/*.md los mantras y las citas (bloques «> *"…"*») a contenido/frases.json.
// Uso: node plataforma/tools/frases.mjs
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DIR_CONTENIDO, RAIZ_REPO } from './lib.mjs';

const frases = [];
const vistas = new Set();

for (let dia = 1; dia <= 8; dia++) {
  const carpeta = `docs/day-0${dia}`;
  for (const fichero of readdirSync(join(RAIZ_REPO, carpeta)).filter((f) => f.endsWith('.md')).sort()) {
    const lineas = readFileSync(join(RAIZ_REPO, carpeta, fichero), 'utf8').split(/\r?\n/);
    const titulo = (lineas.find((l) => l.startsWith('# ')) || '').replace(/^#\s*/, '').replace(/^Día \d+\s*[—-]\s*(Bloque \d+:\s*)?/, '').trim();
    let seccion = '';
    for (let i = 0; i < lineas.length; i++) {
      const l = lineas[i];
      if (/^#{2,3} /.test(l)) seccion = l;
      if (!/^> \*"/.test(l)) continue;
      const bloque = [];
      while (i < lineas.length && lineas[i].startsWith('>')) bloque.push(lineas[i++].replace(/^>\s?/, ''));
      const m = bloque.join(' ').replace(/\s+/g, ' ').trim().match(/^\*"(.+?)"\*\s*(.*)$/);
      if (!m) continue;
      const texto = m[1].replace(/\*\*/g, '').replace(/\*/g, '').trim();
      let autor = m[2].replace(/^[—–-]\s*/, '').replace(/\*/g, '').split(/\s*(?:\.\.\.|…)/)[0].trim() || null;
      if (autor && (autor.includes('"') || autor.length > 80)) autor = null;
      const clave = texto.toLowerCase().slice(0, 60);
      if (vistas.has(clave)) continue;
      vistas.add(clave);
      frases.push({ texto, autor, dia, tema: titulo, fuente: `${carpeta}/${fichero}`, mantra: /mantra/i.test(seccion) });
    }
  }
}

writeFileSync(join(DIR_CONTENIDO, 'frases.json'), JSON.stringify(frases, null, 2) + '\n', 'utf8');
console.log(`${frases.length} frases (${frases.filter((f) => f.mantra).length} mantras, ${frases.filter((f) => f.autor).length} citas con autor) en contenido/frases.json`);
