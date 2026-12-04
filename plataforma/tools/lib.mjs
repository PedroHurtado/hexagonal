// Utilidades compartidas por las herramientas de contenido (validar, build, ciego, corregir).
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
export const RAIZ_REPO = join(RAIZ, '..');
export const DIR_CONTENIDO = join(RAIZ, 'contenido');
export const DIR_TMP = join(RAIZ, '.tmp');

export const TIPOS = ['test', 'vf', 'multi', 'clasificar', 'emparejar', 'ordenar', 'huecos', 'cazar', 'dependencia'];
// Zonas para ejercicios de tipo "dependencia".
export const ZONAS = ['dominio', 'puerto-in', 'puerto-out', 'servicio', 'adaptador-in', 'adaptador-out', 'config', 'framework', 'jdk'];
// Zonas para los nodos del explorador.
export const ZONAS_NODO = ['actor', 'adaptador-in', 'puerto-in', 'servicio', 'dominio', 'puerto-out', 'adaptador-out', 'config', 'externo'];

// Dónde vive un concepto (lo que pinta el mini-hexágono de su tarjeta).
export const LUGARES = ['dominio', 'aplicacion', 'entrada', 'salida', 'fuera', 'todo'];

const MINIMOS_TIPO ={ test: 10, vf: 3, multi: 2, clasificar: 3, emparejar: 2, ordenar: 2, huecos: 2, cazar: 3, dependencia: 3 };

export function nombreDia(arg) {
  const m = String(arg).match(/(\d+)/);
  if (!m) throw new Error(`No entiendo el día "${arg}". Usa 1..8 o dia-01..dia-08.`);
  return `dia-${String(Number(m[1])).padStart(2, '0')}`;
}

export function leerJson(nombre) {
  const ruta = join(DIR_CONTENIDO, `${nombre}.json`);
  if (!existsSync(ruta)) throw new Error(`No existe ${ruta}`);
  const texto = readFileSync(ruta, 'utf8').replace(/^﻿/, '');
  try {
    return JSON.parse(texto);
  } catch (e) {
    throw new Error(`${nombre}.json no es JSON válido: ${e.message}`);
  }
}

// ---------- barajado determinista (sin Math.random: ciego y corregir deben coincidir) ----------

function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function rng(semilla) {
  let s = semilla | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Devuelve [{v, i}] barajado; i = índice original. */
export function barajar(arr, semilla) {
  const r = rng(hash(semilla));
  const a = arr.map((v, i) => ({ v, i }));
  for (let k = a.length - 1; k > 0; k--) {
    const j = Math.floor(r() * (k + 1));
    [a[k], a[j]] = [a[j], a[k]];
  }
  return a;
}

const LETRAS = 'abcdefghijklmnopqrstuvwxyz'.split('');

/** Vista sin respuestas de un ejercicio + la clave en el mismo formato en que debe responder el solver. */
export function ciego(ej) {
  const base = { id: ej.id, tipo: ej.tipo };
  const conLetras = (lista) => Object.fromEntries(lista.map((x, k) => [LETRAS[k], x]));
  switch (ej.tipo) {
    case 'test': {
      const b = barajar(ej.opciones, ej.id);
      return {
        vista: { ...base, pregunta: ej.pregunta, ...(ej.codigo ? { codigo: ej.codigo } : {}), opciones: conLetras(b.map((o) => o.v.texto)), responde: 'una letra' },
        clave: LETRAS[b.findIndex((o) => o.v.correcta === true)],
      };
    }
    case 'multi': {
      const b = barajar(ej.opciones, ej.id);
      return {
        vista: { ...base, pregunta: ej.pregunta, ...(ej.codigo ? { codigo: ej.codigo } : {}), opciones: conLetras(b.map((o) => o.v.texto)), responde: 'lista con TODAS las letras correctas (puede ser una o varias)' },
        clave: b.map((o, k) => (o.v.correcta === true ? LETRAS[k] : null)).filter(Boolean).sort(),
      };
    }
    case 'vf':
      return { vista: { ...base, afirmacion: ej.afirmacion, responde: 'true o false' }, clave: ej.respuesta };
    case 'clasificar': {
      const b = barajar(ej.items, ej.id);
      return {
        vista: { ...base, enunciado: ej.enunciado, categorias: ej.categorias, items: conLetras(b.map((o) => o.v.texto)), responde: 'objeto {letra: idCategoria}' },
        clave: Object.fromEntries(b.map((o, k) => [LETRAS[k], o.v.categoria])),
      };
    }
    case 'emparejar': {
      const izq = barajar(ej.pares, ej.id + '#i');
      const der = barajar(ej.pares, ej.id + '#d');
      return {
        vista: {
          ...base, enunciado: ej.enunciado,
          izquierda: conLetras(izq.map((o) => o.v.izq)),
          derecha: Object.fromEntries(der.map((o, k) => [String(k + 1), o.v.der])),
          responde: 'objeto {letra: número}',
        },
        clave: Object.fromEntries(izq.map((o, k) => [LETRAS[k], String(der.findIndex((d) => d.i === o.i) + 1)])),
      };
    }
    case 'ordenar': {
      let b = barajar(ej.pasos, ej.id);
      if (b.every((o, k) => o.i === k)) b = [...b.slice(1), b[0]];
      const clave = ej.pasos.map((_, original) => LETRAS[b.findIndex((o) => o.i === original)]);
      return { vista: { ...base, enunciado: ej.enunciado, ...(ej.ayuda ? { ayuda: ej.ayuda } : {}), pasos: conLetras(b.map((o) => o.v)), responde: 'lista de letras en el orden correcto' }, clave };
    }
    case 'huecos': {
      const opciones = {};
      const clave = {};
      for (const [k, h] of Object.entries(ej.huecos)) {
        const b = barajar([h.correcta, ...h.distractores], ej.id + '#' + k);
        opciones[k] = conLetras(b.map((o) => o.v));
        clave[k] = LETRAS[b.findIndex((o) => o.i === 0)];
      }
      return { vista: { ...base, enunciado: ej.enunciado, codigo: ej.codigo, opcionesPorHueco: opciones, responde: 'objeto {numeroDeHueco: letra}' }, clave };
    }
    case 'cazar': {
      const lineas = ej.codigo.split('\n').map((l, k) => `${String(k + 1).padStart(2, ' ')}| ${l}`);
      return {
        vista: { ...base, enunciado: ej.enunciado, ...(ej.contexto ? { contexto: ej.contexto } : {}), codigo: lineas, numCulpables: ej.culpables.length, responde: 'lista con los números de línea culpables' },
        clave: ej.culpables.map((c) => c.linea).sort((a, b) => a - b),
      };
    }
    case 'dependencia':
      return {
        vista: { ...base, origen: ej.origen, relacion: ej.relacion || 'importa', destino: ej.destino, responde: 'true si la dependencia está permitida, false si viola la arquitectura' },
        clave: ej.permitida,
      };
    default:
      throw new Error(`Tipo desconocido: ${ej.tipo}`);
  }
}

export function iguales(tipo, resp, clave) {
  const norm = (v) => String(v).trim().toLowerCase();
  if (resp === undefined || resp === null) return false;
  switch (tipo) {
    case 'test':
      return norm(resp) === norm(clave);
    case 'vf':
    case 'dependencia':
      return norm(resp) === norm(clave);
    case 'multi':
    case 'cazar': {
      if (!Array.isArray(resp)) return false;
      const a = resp.map(norm).sort();
      const b = clave.map(norm).sort();
      return a.length === b.length && a.every((x, i) => x === b[i]);
    }
    case 'ordenar':
      return Array.isArray(resp) && resp.length === clave.length && resp.every((x, i) => norm(x) === norm(clave[i]));
    case 'clasificar':
    case 'emparejar':
    case 'huecos': {
      if (typeof resp !== 'object') return false;
      const ks = Object.keys(clave);
      return ks.every((k) => resp[k] !== undefined && norm(resp[k]) === norm(clave[k]));
    }
    default:
      return false;
  }
}

// ---------- validación ----------

function crearInforme() {
  const errores = [];
  const avisos = [];
  return { errores, avisos, error: (m) => errores.push(m), aviso: (m) => avisos.push(m) };
}

function esTexto(v) {
  return typeof v === 'string' && v.trim().length > 0;
}

function comprobarTexto(inf, donde, v, min, max) {
  if (!esTexto(v)) return inf.error(`${donde}: falta o no es texto`);
  const n = v.trim().length;
  if (n < min) inf.error(`${donde}: demasiado corto (${n} < ${min})`);
  if (n > max) inf.error(`${donde}: demasiado largo (${n} > ${max})`);
  if ((v.match(/`/g) || []).length % 2 === 1) inf.error(`${donde}: comillas invertidas sin cerrar`);
  if ((v.match(/\*\*/g) || []).length % 2 === 1) inf.error(`${donde}: negrita ** sin cerrar`);
  if (/<\/?[a-z][^>]*>/i.test(v.replace(/`[^`]*`/g, ''))) inf.aviso(`${donde}: parece contener HTML; usa solo \`código\` y **negrita**`);
}

function comprobarCodigo(inf, donde, v, maxLineas) {
  if (!esTexto(v)) return inf.error(`${donde}: falta el código`);
  if (/\t/.test(v)) inf.error(`${donde}: usa espacios, no tabuladores`);
  const lineas = v.split('\n');
  if (lineas.length > maxLineas) inf.error(`${donde}: ${lineas.length} líneas (máximo ${maxLineas})`);
  const largas = lineas.filter((l) => l.length > 78).length;
  if (largas) inf.aviso(`${donde}: ${largas} línea(s) de más de 78 caracteres (se leen mal en móvil)`);
}

function unicos(inf, donde, lista) {
  const vistos = new Set();
  for (const x of lista) {
    const k = String(x).trim().toLowerCase();
    if (vistos.has(k)) inf.error(`${donde}: valor repetido «${x}»`);
    vistos.add(k);
  }
}

function validarEjercicio(inf, ej, dia, idsConcepto) {
  const d = `ejercicio ${ej.id ?? '(sin id)'}`;
  if (!new RegExp(`^d${dia}-e\\d{2,3}$`).test(ej.id || '')) inf.error(`${d}: id inválido (formato d${dia}-eNN)`);
  if (!TIPOS.includes(ej.tipo)) return inf.error(`${d}: tipo desconocido «${ej.tipo}»`);
  if (!idsConcepto.has(ej.concepto)) inf.error(`${d}: concepto «${ej.concepto}» no existe en este día`);
  if (![1, 2, 3].includes(ej.dificultad)) inf.error(`${d}: dificultad debe ser 1, 2 o 3`);
  comprobarTexto(inf, `${d}.explicacion`, ej.explicacion, 30, 520);
  if (ej.enClase !== undefined && typeof ej.enClase !== 'boolean') inf.error(`${d}.enClase debe ser booleano`);
  if (ej.tema !== undefined && (ej.tipo !== 'test' || !ej.examen || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(ej.tema))) inf.error(`${d}.tema: solo en preguntas de examen, en minúsculas y con guiones`);
  if (ej.codigo !== undefined && ej.tipo !== 'huecos' && ej.tipo !== 'cazar') comprobarCodigo(inf, `${d}.codigo`, ej.codigo, 24);

  switch (ej.tipo) {
    case 'test':
    case 'multi': {
      comprobarTexto(inf, `${d}.pregunta`, ej.pregunta, 15, 420);
      const ops = Array.isArray(ej.opciones) ? ej.opciones : [];
      const [min, max] = ej.tipo === 'test' ? [3, 4] : [4, 7];
      if (ops.length < min || ops.length > max) inf.error(`${d}: ${ops.length} opciones (deben ser ${min}–${max})`);
      ops.forEach((o, k) => {
        comprobarTexto(inf, `${d}.opciones[${k}].texto`, o.texto, 1, 240);
        comprobarTexto(inf, `${d}.opciones[${k}].porque`, o.porque, 15, 300);
        if (/todas las anteriores|ninguna de las anteriores|\b[a-d] y [a-d]\b|ambas (son )?correctas/i.test(o.texto || '')) inf.error(`${d}.opciones[${k}]: las opciones se barajan; no uses «todas/ninguna de las anteriores»`);
      });
      unicos(inf, `${d}.opciones`, ops.map((o) => o.texto));
      const correctas = ops.filter((o) => o.correcta === true).length;
      if (ej.tipo === 'test' && correctas !== 1) inf.error(`${d}: debe haber exactamente 1 opción correcta (hay ${correctas})`);
      if (ej.tipo === 'multi' && (correctas < 1 || correctas === ops.length)) inf.error(`${d}: multi necesita al menos 1 correcta y 1 incorrecta`);
      if (ej.examen === true && (ej.tipo !== 'test' || ops.length !== 4)) inf.error(`${d}: examen:true solo en test con exactamente 4 opciones`);
      break;
    }
    case 'vf':
      comprobarTexto(inf, `${d}.afirmacion`, ej.afirmacion, 20, 360);
      if (typeof ej.respuesta !== 'boolean') inf.error(`${d}.respuesta debe ser true o false`);
      break;
    case 'clasificar': {
      comprobarTexto(inf, `${d}.enunciado`, ej.enunciado, 15, 300);
      const cats = Array.isArray(ej.categorias) ? ej.categorias : [];
      const items = Array.isArray(ej.items) ? ej.items : [];
      if (cats.length < 2 || cats.length > 5) inf.error(`${d}: ${cats.length} categorías (2–5)`);
      if (items.length < 4 || items.length > 10) inf.error(`${d}: ${items.length} items (4–10)`);
      const ids = new Set(cats.map((c) => c.id));
      cats.forEach((c, k) => {
        if (!/^[a-z0-9-]+$/.test(c.id || '')) inf.error(`${d}.categorias[${k}].id inválido`);
        comprobarTexto(inf, `${d}.categorias[${k}].nombre`, c.nombre, 2, 48);
      });
      unicos(inf, `${d}.categorias`, cats.map((c) => c.id));
      items.forEach((it, k) => {
        comprobarTexto(inf, `${d}.items[${k}].texto`, it.texto, 2, 160);
        if (!ids.has(it.categoria)) inf.error(`${d}.items[${k}]: categoría «${it.categoria}» no existe`);
        if (it.porque !== undefined) comprobarTexto(inf, `${d}.items[${k}].porque`, it.porque, 10, 260);
      });
      unicos(inf, `${d}.items`, items.map((i) => i.texto));
      for (const c of cats) if (!items.some((i) => i.categoria === c.id)) inf.aviso(`${d}: la categoría «${c.id}» no tiene ningún item`);
      break;
    }
    case 'emparejar': {
      comprobarTexto(inf, `${d}.enunciado`, ej.enunciado, 15, 300);
      const pares = Array.isArray(ej.pares) ? ej.pares : [];
      if (pares.length < 3 || pares.length > 6) inf.error(`${d}: ${pares.length} pares (3–6)`);
      pares.forEach((p, k) => {
        comprobarTexto(inf, `${d}.pares[${k}].izq`, p.izq, 2, 90);
        comprobarTexto(inf, `${d}.pares[${k}].der`, p.der, 2, 170);
      });
      unicos(inf, `${d}.pares.izq`, pares.map((p) => p.izq));
      unicos(inf, `${d}.pares.der`, pares.map((p) => p.der));
      break;
    }
    case 'ordenar': {
      comprobarTexto(inf, `${d}.enunciado`, ej.enunciado, 15, 300);
      const pasos = Array.isArray(ej.pasos) ? ej.pasos : [];
      if (pasos.length < 4 || pasos.length > 8) inf.error(`${d}: ${pasos.length} pasos (4–8)`);
      pasos.forEach((p, k) => comprobarTexto(inf, `${d}.pasos[${k}]`, p, 3, 170));
      unicos(inf, `${d}.pasos`, pasos);
      if (ej.ayuda !== undefined) comprobarTexto(inf, `${d}.ayuda`, ej.ayuda, 15, 140);
      break;
    }
    case 'huecos': {
      comprobarTexto(inf, `${d}.enunciado`, ej.enunciado, 15, 300);
      comprobarCodigo(inf, `${d}.codigo`, ej.codigo, 24);
      const enCodigo = [...String(ej.codigo || '').matchAll(/\{\{(\d+)\}\}/g)].map((m) => m[1]);
      const claves = Object.keys(ej.huecos || {});
      if (claves.length < 1 || claves.length > 5) inf.error(`${d}: ${claves.length} huecos (1–5)`);
      for (const k of claves) if (!enCodigo.includes(k)) inf.error(`${d}: el hueco «${k}» no aparece como {{${k}}} en el código`);
      for (const k of enCodigo) if (!claves.includes(k)) inf.error(`${d}: {{${k}}} está en el código pero no en huecos`);
      if (new Set(enCodigo).size !== enCodigo.length) inf.error(`${d}: cada {{n}} debe aparecer una sola vez`);
      for (const [k, h] of Object.entries(ej.huecos || {})) {
        comprobarTexto(inf, `${d}.huecos.${k}.correcta`, h.correcta, 1, 70);
        const dis = Array.isArray(h.distractores) ? h.distractores : [];
        if (dis.length < 2 || dis.length > 4) inf.error(`${d}.huecos.${k}: ${dis.length} distractores (2–4)`);
        dis.forEach((x, i) => comprobarTexto(inf, `${d}.huecos.${k}.distractores[${i}]`, x, 1, 70));
        unicos(inf, `${d}.huecos.${k}`, [h.correcta, ...dis]);
        if (h.porque !== undefined) comprobarTexto(inf, `${d}.huecos.${k}.porque`, h.porque, 10, 260);
      }
      break;
    }
    case 'cazar': {
      comprobarTexto(inf, `${d}.enunciado`, ej.enunciado, 15, 300);
      if (ej.contexto !== undefined) comprobarTexto(inf, `${d}.contexto`, ej.contexto, 3, 140);
      comprobarCodigo(inf, `${d}.codigo`, ej.codigo, 30);
      const lineas = String(ej.codigo || '').split('\n');
      if (lineas.length < 5) inf.error(`${d}: el código necesita al menos 5 líneas`);
      const culp = Array.isArray(ej.culpables) ? ej.culpables : [];
      if (culp.length < 1 || culp.length > 4) inf.error(`${d}: ${culp.length} líneas culpables (1–4)`);
      culp.forEach((c, k) => {
        if (!Number.isInteger(c.linea) || c.linea < 1 || c.linea > lineas.length) inf.error(`${d}.culpables[${k}].linea fuera de rango (1–${lineas.length})`);
        else if (!lineas[c.linea - 1].trim()) inf.error(`${d}.culpables[${k}]: la línea ${c.linea} está vacía`);
        comprobarTexto(inf, `${d}.culpables[${k}].porque`, c.porque, 15, 300);
      });
      unicos(inf, `${d}.culpables`, culp.map((c) => c.linea));
      break;
    }
    case 'dependencia': {
      for (const lado of ['origen', 'destino']) {
        const x = ej[lado] || {};
        if (!ZONAS.includes(x.zona)) inf.error(`${d}.${lado}.zona inválida «${x.zona}» (${ZONAS.join(', ')})`);
        comprobarTexto(inf, `${d}.${lado}.nombre`, x.nombre, 2, 60);
      }
      if (typeof ej.permitida !== 'boolean') inf.error(`${d}.permitida debe ser true o false`);
      if (ej.relacion !== undefined) comprobarTexto(inf, `${d}.relacion`, ej.relacion, 3, 30);
      if (ej.origen && ['framework', 'jdk'].includes(ej.origen.zona)) inf.error(`${d}: el origen no puede ser framework ni jdk`);
      break;
    }
  }
}

export function validarDia(datos, nombre) {
  const inf = crearInforme();
  const dia = Number(nombre.replace('dia-', ''));
  if (datos.dia !== dia) inf.error(`"dia" debe ser ${dia}`);
  comprobarTexto(inf, 'titulo', datos.titulo, 4, 70);
  comprobarTexto(inf, 'subtitulo', datos.subtitulo, 20, 200);
  comprobarTexto(inf, 'mantra', datos.mantra, 10, 240);

  const conceptos = Array.isArray(datos.conceptos) ? datos.conceptos : [];
  const ejercicios = Array.isArray(datos.ejercicios) ? datos.ejercicios : [];
  if (conceptos.length < 8 || conceptos.length > 14) inf.error(`${conceptos.length} conceptos (deben ser 8–14)`);
  if (ejercicios.length < 36) inf.error(`${ejercicios.length} ejercicios (mínimo 36)`);

  const idsConcepto = new Set();
  for (const c of conceptos) {
    const d = `concepto ${c.id ?? '(sin id)'}`;
    if (!new RegExp(`^d${dia}-[a-z0-9]+(-[a-z0-9]+)*$`).test(c.id || '') || /^d\d-e\d+$/.test(c.id || '')) inf.error(`${d}: id inválido (formato d${dia}-slug)`);
    if (idsConcepto.has(c.id)) inf.error(`${d}: id repetido`);
    idsConcepto.add(c.id);
    // Tarjeta digerible: una idea, dos o tres claves cortas y, como mucho, un ejemplo breve.
    comprobarTexto(inf, `${d}.titulo`, c.titulo, 4, 52);
    comprobarTexto(inf, `${d}.idea`, c.idea, 30, 210);
    const det = Array.isArray(c.detalle) ? c.detalle : [];
    if (det.length < 2 || det.length > 3) inf.error(`${d}.detalle: ${det.length} claves (2–3)`);
    det.forEach((p, k) => comprobarTexto(inf, `${d}.detalle[${k}]`, p, 30, 210));
    if (c.ejemplo !== undefined) {
      comprobarTexto(inf, `${d}.ejemplo.titulo`, c.ejemplo.titulo, 3, 70);
      comprobarCodigo(inf, `${d}.ejemplo.codigo`, c.ejemplo.codigo, 12);
    }
    if (c.trampa !== undefined) comprobarTexto(inf, `${d}.trampa`, c.trampa, 20, 200);
    if (c.mantra !== undefined) comprobarTexto(inf, `${d}.mantra`, c.mantra, 10, 170);
    if (!esTexto(c.fuente) || !existsSync(join(RAIZ_REPO, c.fuente))) inf.error(`${d}.fuente: «${c.fuente}» no existe (ruta relativa a la raíz del repo)`);
    if (c.enClase !== undefined && typeof c.enClase !== 'boolean') inf.error(`${d}.enClase debe ser booleano`);
    if (c.esencial !== undefined && typeof c.esencial !== 'boolean') inf.error(`${d}.esencial debe ser booleano`);
    if (!LUGARES.includes(c.zona)) inf.error(`${d}.zona inválida «${c.zona}» (${LUGARES.join(', ')})`);
  }
  const esenciales = conceptos.filter((c) => c.esencial === true).length;
  if (esenciales < 4 || esenciales > 6) inf.error(`${esenciales} conceptos con esencial:true (deben ser 4–6)`);
  const primerExtra = conceptos.findIndex((c) => c.esencial !== true);
  if (primerExtra !== -1 && conceptos.slice(primerExtra).some((c) => c.esencial === true)) inf.error('los conceptos esenciales deben ir primero, en el orden en que conviene aprenderlos');

  const idsEj = new Set();
  for (const ej of ejercicios) {
    if (idsEj.has(ej.id)) inf.error(`ejercicio ${ej.id}: id repetido`);
    idsEj.add(ej.id);
    validarEjercicio(inf, ej, dia, idsConcepto);
  }

  const porTipo = Object.fromEntries(TIPOS.map((t) => [t, ejercicios.filter((e) => e.tipo === t).length]));
  for (const [t, min] of Object.entries(MINIMOS_TIPO)) if (porTipo[t] < min) inf.error(`faltan ejercicios de tipo ${t}: ${porTipo[t]} (mínimo ${min})`);
  const deExamen = ejercicios.filter((e) => e.tipo === 'test' && e.examen === true).length;
  if (deExamen < 8) inf.error(`${deExamen} preguntas con examen:true (mínimo 8)`);
  for (const c of conceptos) {
    const n = ejercicios.filter((e) => e.concepto === c.id).length;
    if (n < 2) inf.error(`concepto ${c.id}: solo ${n} ejercicio(s) (mínimo 2)`);
  }

  // Sesgos que delatan la respuesta.
  const tests = ejercicios.filter((e) => e.tipo === 'test' && Array.isArray(e.opciones) && e.opciones.length);
  const masLarga = tests.filter((e) => {
    const ok = e.opciones.find((o) => o.correcta === true);
    return ok && e.opciones.every((o) => o === ok || (o.texto || '').length < (ok.texto || '').length);
  }).length;
  if (tests.length && masLarga / tests.length > 0.45) inf.aviso(`en ${masLarga}/${tests.length} tests la opción correcta es la más larga: delata la respuesta, equilibra longitudes`);
  const vfs = ejercicios.filter((e) => e.tipo === 'vf');
  const verdaderas = vfs.filter((e) => e.respuesta === true).length;
  if (vfs.length >= 3 && (verdaderas === 0 || verdaderas === vfs.length)) inf.aviso(`todos los V/F tienen la misma respuesta`);
  const deps = ejercicios.filter((e) => e.tipo === 'dependencia');
  const permitidas = deps.filter((e) => e.permitida === true).length;
  if (deps.length >= 3 && (permitidas === 0 || permitidas === deps.length)) inf.aviso(`todas las dependencias tienen la misma respuesta`);
  const dif = [1, 2, 3].map((n) => ejercicios.filter((e) => e.dificultad === n).length);
  if (dif.some((n) => n < 5)) inf.aviso(`reparto de dificultad pobre (1/2/3 = ${dif.join('/')})`);

  return { ...inf, resumen: `${conceptos.length} conceptos, ${ejercicios.length} ejercicios (${TIPOS.map((t) => `${t} ${porTipo[t]}`).join(', ')}), ${deExamen} de examen` };
}

export function validarExplorador(x) {
  const inf = crearInforme();
  const nodos = Array.isArray(x.nodos) ? x.nodos : [];
  const flujos = Array.isArray(x.flujos) ? x.flujos : [];
  const cambios = Array.isArray(x.cambios) ? x.cambios : [];
  const legacy = Array.isArray(x.legacy) ? x.legacy : [];
  if (nodos.length < 24) inf.error(`${nodos.length} nodos (mínimo 24)`);
  if (flujos.length < 3) inf.error(`${flujos.length} flujos (mínimo 3)`);
  if (cambios.length < 5) inf.error(`${cambios.length} cambios (mínimo 5)`);
  if (legacy.length < 5) inf.error(`${legacy.length} piezas legacy (mínimo 5)`);

  const ids = new Set();
  for (const n of nodos) {
    const d = `nodo ${n.id ?? '(sin id)'}`;
    if (!/^[A-Za-z0-9_-]+$/.test(n.id || '')) inf.error(`${d}: id inválido`);
    if (ids.has(n.id)) inf.error(`${d}: id repetido`);
    ids.add(n.id);
    if (!ZONAS_NODO.includes(n.zona)) inf.error(`${d}: zona inválida «${n.zona}» (${ZONAS_NODO.join(', ')})`);
    comprobarTexto(inf, `${d}.nombre`, n.nombre, 2, 48);
    comprobarTexto(inf, `${d}.rol`, n.rol, 3, 60);
    comprobarTexto(inf, `${d}.queHace`, n.queHace, 30, 360);
    const externo = n.zona === 'actor' || n.zona === 'externo';
    if (!externo) {
      comprobarTexto(inf, `${d}.paquete`, n.paquete, 3, 80);
      comprobarTexto(inf, `${d}.depende`, n.depende, 15, 300);
      if (!esTexto(n.fichero) || !existsSync(join(RAIZ_REPO, n.fichero))) inf.error(`${d}.fichero: «${n.fichero}» no existe`);
      comprobarCodigo(inf, `${d}.fragmento`, n.fragmento, 20);
    }
    if (n.claves !== undefined) {
      if (!Array.isArray(n.claves) || n.claves.length > 4) inf.error(`${d}.claves: lista de 0–4 frases`);
      else n.claves.forEach((c, k) => comprobarTexto(inf, `${d}.claves[${k}]`, c, 10, 220));
    }
  }
  for (const f of flujos) {
    const d = `flujo ${f.id ?? '(sin id)'}`;
    if (!/^[a-z0-9-]+$/.test(f.id || '')) inf.error(`${d}: id inválido`);
    comprobarTexto(inf, `${d}.titulo`, f.titulo, 4, 60);
    comprobarTexto(inf, `${d}.resumen`, f.resumen, 30, 320);
    const pasos = Array.isArray(f.pasos) ? f.pasos : [];
    if (pasos.length < 5 || pasos.length > 16) inf.error(`${d}: ${pasos.length} pasos (5–16)`);
    pasos.forEach((p, k) => {
      if (!ids.has(p.nodo)) inf.error(`${d}.pasos[${k}]: nodo «${p.nodo}» no existe`);
      comprobarTexto(inf, `${d}.pasos[${k}].accion`, p.accion, 5, 110);
      comprobarTexto(inf, `${d}.pasos[${k}].detalle`, p.detalle, 20, 360);
      if (p.dato !== undefined) comprobarTexto(inf, `${d}.pasos[${k}].dato`, p.dato, 2, 70);
    });
  }
  const idsLegacy = new Set();
  for (const l of legacy) {
    const d = `legacy ${l.id ?? '(sin id)'}`;
    if (!/^[A-Za-z0-9_-]+$/.test(l.id || '')) inf.error(`${d}: id inválido`);
    idsLegacy.add(l.id);
    if (!['controller', 'service', 'repository', 'entity', 'util'].includes(l.capa)) inf.error(`${d}.capa inválida (controller, service, repository, entity, util)`);
    comprobarTexto(inf, `${d}.nombre`, l.nombre, 2, 48);
    comprobarTexto(inf, `${d}.queHace`, l.queHace, 20, 320);
    if (!esTexto(l.fichero) || !existsSync(join(RAIZ_REPO, l.fichero))) inf.error(`${d}.fichero: «${l.fichero}» no existe`);
    if (!Array.isArray(l.problemas)) inf.error(`${d}.problemas debe ser una lista`);
    else l.problemas.forEach((p, k) => comprobarTexto(inf, `${d}.problemas[${k}]`, p, 10, 240));
  }
  for (const c of cambios) {
    const d = `cambio ${c.id ?? '(sin id)'}`;
    if (!/^[a-z0-9-]+$/.test(c.id || '')) inf.error(`${d}: id inválido`);
    comprobarTexto(inf, `${d}.titulo`, c.titulo, 8, 90);
    comprobarTexto(inf, `${d}.descripcion`, c.descripcion, 20, 320);
    comprobarTexto(inf, `${d}.moraleja`, c.moraleja, 20, 320);
    for (const [lado, validos] of [['hexagonal', ids], ['capas', idsLegacy]]) {
      const x2 = c[lado] || {};
      if (!Array.isArray(x2.afectados)) inf.error(`${d}.${lado}.afectados debe ser una lista`);
      else for (const a of x2.afectados) {
        if (!validos.has(a.id)) inf.error(`${d}.${lado}: «${a.id}» no existe`);
        comprobarTexto(inf, `${d}.${lado}.afectados[${a.id}].porque`, a.porque, 10, 240);
      }
      comprobarTexto(inf, `${d}.${lado}.nota`, x2.nota, 20, 320);
    }
  }
  return { ...inf, resumen: `${nodos.length} nodos, ${flujos.length} flujos, ${cambios.length} cambios, ${legacy.length} piezas legacy` };
}

export function validarGlosario(lista, dias) {
  const inf = crearInforme();
  if (!Array.isArray(lista)) {
    inf.error('glosario.json debe ser un array');
    return { ...inf, resumen: '0 términos' };
  }
  const conceptos = new Map(dias.flatMap((d) => d.conceptos.map((c) => [c.id, d.dia])));
  const ids = new Set();
  const variantes = new Map();
  for (const t of lista) {
    const d = `término ${t.id ?? '(sin id)'}`;
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(t.id || '')) inf.error(`${d}: id inválido (minúsculas, números y guiones)`);
    if (ids.has(t.id)) inf.error(`${d}: id repetido`);
    ids.add(t.id);
    comprobarTexto(inf, `${d}.termino`, t.termino, 2, 48);
    comprobarTexto(inf, `${d}.definicion`, t.definicion, 60, 240);
    const vs = Array.isArray(t.variantes) ? t.variantes : [];
    if (!vs.length) inf.error(`${d}: sin variantes`);
    for (const v of vs) {
      if (!esTexto(v)) { inf.error(`${d}: variante vacía`); continue; }
      const k = /[A-Z@]/.test(v) ? v : v.toLowerCase();
      if (variantes.has(k) && variantes.get(k) !== t.id) inf.error(`${d}: la variante «${v}» ya es de ${variantes.get(k)}`);
      variantes.set(k, t.id);
    }
    if (t.basico !== undefined && typeof t.basico !== 'boolean') inf.error(`${d}.basico debe ser booleano`);
    if (![1, 2, 3, 4, 5, 6, 7, 8].includes(t.dia)) inf.error(`${d}.dia debe ser 1–8`);
    if (!esTexto(t.fuente) || !existsSync(join(RAIZ_REPO, t.fuente))) inf.error(`${d}.fuente: «${t.fuente}» no existe`);
    if (t.concepto !== undefined && !conceptos.has(t.concepto)) inf.error(`${d}.concepto: «${t.concepto}» no existe`);
  }
  return { ...inf, resumen: `${lista.length} términos, ${variantes.size} variantes` };
}

/** La chuleta de SOLID (contenido/solid.json): cinco fichas, una por letra, en orden. */
export function validarSolid(x, dias) {
  const inf = crearInforme();
  const conceptos = new Set(dias.flatMap((d) => d.conceptos.map((c) => c.id)));
  const fuente = (donde, f) => { if (!esTexto(f) || !existsSync(join(RAIZ_REPO, f))) inf.error(`${donde}: «${f}» no existe`); };
  comprobarTexto(inf, 'entradilla', x.entradilla, 40, 220);
  comprobarTexto(inf, 'bisagra', x.bisagra, 40, 220);
  fuente('fuente', x.fuente);
  const ps = Array.isArray(x.principios) ? x.principios : [];
  if (ps.map((p) => p.letra).join('') !== 'SOLID') inf.error('principios: deben ser cinco, en orden S, O, L, I, D');
  for (const p of ps) {
    const d = `principio ${p.letra ?? '?'}`;
    for (const k of ['id', 'siglas', 'nombre', 'autor']) comprobarTexto(inf, `${d}.${k}`, p[k], 2, 48);
    comprobarTexto(inf, `${d}.cita`, p.cita, 20, 170);
    comprobarTexto(inf, `${d}.resumen`, p.resumen, 10, 60);
    comprobarTexto(inf, `${d}.sintoma`, p.sintoma, 40, 210);
    comprobarTexto(inf, `${d}.arreglo`, p.arreglo, 40, 210);
    if (p.trampa !== undefined) comprobarTexto(inf, `${d}.trampa`, p.trampa, 40, 240);
    const hx = Array.isArray(p.hexagono) ? p.hexagono : [];
    if (hx.length < 1 || hx.length > 3) inf.error(`${d}.hexagono: de 1 a 3 entradas`);
    hx.forEach((e, i) => {
      comprobarTexto(inf, `${d}.hexagono[${i}].texto`, e.texto, 30, 170);
      if (![1, 2, 3, 4, 5, 6, 7, 8].includes(e.dia)) inf.error(`${d}.hexagono[${i}].dia debe ser 1–8`);
    });
    if (p.ejemplo) {
      comprobarTexto(inf, `${d}.ejemplo.titulo`, p.ejemplo.titulo, 5, 80);
      comprobarCodigo(inf, `${d}.ejemplo.codigo`, p.ejemplo.codigo, 12);
    }
    for (const c of p.conceptos || []) if (!conceptos.has(c)) inf.error(`${d}.conceptos: «${c}» no existe`);
  }
  return { ...inf, resumen: `${ps.length} principios` };
}
