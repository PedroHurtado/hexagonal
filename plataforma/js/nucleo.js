// Núcleo: datos del curso, progreso guardado en el navegador y utilidades de DOM y texto.
(function () {
  'use strict';

  const H = (window.H = {});
  const C = window.CONTENIDO || { dias: [], explorador: null };

  // ---------- datos ----------

  H.dias = (C.dias || []).slice().sort((a, b) => a.dia - b.dia);
  H.explorador = C.explorador || null;
  H.conceptos = new Map();
  H.ejercicios = new Map();

  for (const d of H.dias) {
    for (const c of d.conceptos) {
      c.dia = d.dia;
      c.titulo = c.titulo.replace(/`/g, ''); // los títulos se pintan como texto llano
      c.ejercicios = [];
      H.conceptos.set(c.id, c);
    }
    for (const e of d.ejercicios) {
      e.dia = d.dia;
      H.ejercicios.set(e.id, e);
      const c = H.conceptos.get(e.concepto);
      if (c) c.ejercicios.push(e);
    }
    // Si el día no marca conceptos esenciales, todos lo son.
    const hayMarca = d.conceptos.some((c) => c.esencial === true);
    d.esenciales = d.conceptos.filter((c) => !hayMarca || c.esencial === true);
    d.extra = d.conceptos.filter((c) => hayMarca && c.esencial !== true);
  }

  H.dia = (n) => H.dias.find((d) => d.dia === Number(n));

  // Mantras y citas sacados del material del curso.
  H.frases = C.frases || [];
  H.mantrasDia = (n) => H.frases.filter((f) => f.dia === Number(n) && f.mantra);
  H.fraseAlAzar = function (dias) {
    // Solo mantras: son las frases del propio curso, en castellano y pensadas para recordar.
    const banco = H.frases.filter((f) => f.mantra && (!dias || dias.includes(f.dia)));
    return banco.length ? banco[Math.floor(Math.random() * banco.length)] : null;
  };

  H.NOMBRE_TIPO = {
    test: 'Elige una',
    vf: 'Verdadero o falso',
    multi: 'Marca todas las correctas',
    clasificar: 'Cada cosa en su sitio',
    emparejar: 'Une las parejas',
    ordenar: 'Ponlo en orden',
    huecos: 'Rellena los huecos',
    cazar: 'Caza la violación',
    dependencia: '¿Puede depender?',
  };

  // ---------- DOM ----------

  function anadir(el, hijos) {
    for (const x of hijos.flat(Infinity)) {
      if (x == null || x === false) continue;
      el.append(x.nodeType ? x : document.createTextNode(String(x)));
    }
    return el;
  }

  H.h = function (tag, attrs, ...hijos) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === false || v == null) continue;
      if (k === 'class') el.className = v;
      else if (k === 'html') el.innerHTML = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : v);
    }
    return anadir(el, hijos);
  };

  H.s = function (tag, attrs, ...hijos) {
    const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === false || v == null) continue;
      if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v);
    }
    return anadir(el, hijos);
  };

  // ---------- texto y código ----------

  const ENT = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  H.esc = (t) => String(t).replace(/[&<>"']/g, (c) => ENT[c]);

  /** Texto del contenido: solo admite `código` y **negrita**. */
  H.fmt = (t) =>
    H.esc(t)
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');

  H.texto = (tag, clase, t) => H.h(tag, { class: clase, html: H.fmt(t) });

  /**
   * Puntos de corte para nombres largos sin espacios (`adapter.in.messaging`, `PedidoPersistenceAdapter`):
   * si no caben, la línea se parte tras un punto o entre dos palabras de un CamelCase, nunca a mitad de palabra.
   */
  H.cortesLimpios = function (el) {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const textos = [];
    for (let n = walker.nextNode(); n; n = walker.nextNode()) textos.push(n);
    for (const n of textos) {
      const trozos = n.nodeValue.split(/(?<=\.)(?=\p{L})|(?<=\p{Ll})(?=\p{Lu})/u);
      if (trozos.length < 2) continue;
      n.replaceWith(...trozos.flatMap((t, i) => (i ? [document.createElement('wbr'), t] : [t])));
    }
    return el;
  };

  const TOKENS = new RegExp(
    '(//[^\\n]*|/\\*[\\s\\S]*?\\*/)|("(?:[^"\\\\\\n]|\\\\.)*")|(@[A-Za-z_]\\w*)|\\b(' +
      'package|import|public|private|protected|class|interface|record|enum|implements|extends|static|final|' +
      'void|return|new|if|else|throw|throws|this|super|null|true|false|for|while|try|catch|finally|sealed|' +
      'permits|default|switch|case|var|abstract|instanceof|int|long|boolean' +
      ')\\b',
    'g'
  );

  H.resaltar = function (codigo) {
    let out = '';
    let ult = 0;
    let m;
    TOKENS.lastIndex = 0;
    while ((m = TOKENS.exec(codigo))) {
      out += H.esc(codigo.slice(ult, m.index));
      const clase = m[1] ? 'co' : m[2] ? 'st' : m[3] ? 'an' : 'kw';
      out += `<span class="tk-${clase}">${H.esc(m[0])}</span>`;
      ult = TOKENS.lastIndex;
    }
    return out + H.esc(codigo.slice(ult));
  };

  H.bloqueCodigo = function (codigo, lenguaje) {
    const html = lenguaje === 'texto' ? H.esc(codigo) : H.resaltar(codigo);
    return H.h('div', { class: 'codigo' }, H.h('pre', null, H.h('code', { html })));
  };

  H.barajar = function (lista) {
    const a = lista.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };

  // ---------- progreso (localStorage, tolerante a que no exista) ----------

  const CLAVE = 'cuaderno-hexagonal-v1';
  // Por ejercicio se guarda: intentos (`n`), aciertos (`ok`), `caja` (aciertos seguidos, hasta 4;
  // 0 = el último intento fue un fallo, y entonces está en el Repaso) y `toca` (cuándo se intentó
  // por última vez). No hay repetición por calendario: lo acertado solo vuelve en prácticas y exámenes.
  const MAX_CAJA = 4;

  function vacio() {
    return { ej: {}, vistos: {}, examenes: [], tema: null, racha: 0, mejorRacha: 0 };
  }

  function cargar() {
    try {
      const j = JSON.parse(localStorage.getItem(CLAVE));
      if (j && typeof j === 'object') return { ...vacio(), ...j };
    } catch (e) {
      /* sin almacenamiento: se trabaja en memoria */
    }
    return vacio();
  }

  let estado = cargar();

  function guardar() {
    try {
      localStorage.setItem(CLAVE, JSON.stringify(estado));
    } catch (e) {
      /* idem */
    }
  }

  H.estado = () => estado;
  H.guardar = guardar;

  H.borrarProgreso = function () {
    const tema = estado.tema;
    estado = { ...vacio(), tema };
    guardar();
  };

  // ---------- exportar / importar ----------

  /** El progreso como objeto para guardarlo en un fichero .json. */
  H.exportarProgreso = function () {
    return { app: 'cuaderno-hexagonal', version: 1, fecha: new Date().toISOString(), progreso: estado };
  };

  /** Lee un progreso exportado (o el JSON tal cual de localStorage) y lo comprueba, sin aplicarlo. */
  H.leerProgreso = function (texto) {
    let j;
    try {
      j = JSON.parse(texto);
    } catch (e) {
      throw new Error('El fichero no es JSON.');
    }
    const p = j && j.app === 'cuaderno-hexagonal' ? j.progreso : j;
    const objeto = (x) => x && typeof x === 'object' && !Array.isArray(x);
    if (!objeto(p) || !objeto(p.ej) || !objeto(p.vistos)) throw new Error('El fichero no es un progreso del Cuaderno Hexagonal.');
    return {
      progreso: p,
      fecha: j.fecha || null,
      hechos: Object.keys(p.ej).filter((id) => H.ejercicios.has(id)).length,
      leidos: Object.keys(p.vistos).filter((id) => H.conceptos.has(id)).length,
    };
  };

  /** Sustituye el progreso por uno leído con H.leerProgreso. El tema se queda el de este navegador. */
  H.importarProgreso = function (leido) {
    estado = { ...vacio(), ...leido.progreso, tema: estado.tema };
    if (!Array.isArray(estado.examenes)) estado.examenes = [];
    guardar();
  };

  /** `sinRacha`: el simulacro cuenta para el repaso y el dominio, pero no toca la racha (se corrige todo junto al final). */
  H.registrar = function (id, ok, { sinRacha = false } = {}) {
    const r = estado.ej[id] || { n: 0, ok: 0, caja: 0, toca: 0 };
    r.n += 1;
    if (ok) {
      r.ok += 1;
      r.caja = Math.min(r.caja + 1, MAX_CAJA);
    } else {
      r.caja = 0;
    }
    r.toca = Date.now();
    estado.ej[id] = r;
    if (!sinRacha) {
      // Racha: aciertos seguidos, se guarda entre sesiones; un fallo la reinicia.
      estado.racha = ok ? (estado.racha || 0) + 1 : 0;
      // El récord que había al empezar esta racha: superarlo se celebra una sola vez.
      if (estado.racha === 1) estado.recordPrevio = estado.mejorRacha || 0;
      estado.mejorRacha = Math.max(estado.mejorRacha || 0, estado.racha);
    }
    guardar();
    if (H.alRegistrar) H.alRegistrar();
  };

  H.marcarVisto = function (idConcepto) {
    if (!estado.vistos[idConcepto]) {
      estado.vistos[idConcepto] = Date.now();
      guardar();
    }
  };

  /**
   * `ids`: las preguntas que salieron, para no repetirlas en los siguientes y para revisarlo después.
   * `respuestas`: por pregunta, la posición de la opción elegida en el ejercicio (`null` si quedó en blanco).
   * Los simulacros antiguos no tienen `ids`, y los algo menos antiguos no tienen `respuestas` ni `segundos`.
   */
  H.registrarExamen = function (aciertos, total, dias, ids, respuestas, segundos) {
    estado.examenes.push({ fecha: Date.now(), aciertos, total, dias, ids: ids || [], respuestas: respuestas || null, segundos: segundos == null ? null : segundos });
    estado.examenes = estado.examenes.slice(-20);
    guardar();
  };

  /** nuevo → visto → practicando → dominado (3 ejercicios distintos acertados). */
  /** Cuántos ejercicios distintos del concepto tienen el último intento acertado, y cuántos hacen falta. */
  H.aciertos = function (c) {
    const objetivo = Math.min(3, c.ejercicios.length);
    const acertados = c.ejercicios.filter((e) => (estado.ej[e.id] || {}).caja >= 1).length;
    return { acertados: Math.min(acertados, objetivo), objetivo };
  };

  H.nivel = function (c) {
    const objetivo = Math.min(3, c.ejercicios.length);
    let acertados = 0;
    let intentados = 0;
    for (const e of c.ejercicios) {
      const r = estado.ej[e.id];
      if (!r) continue;
      intentados++;
      if (r.caja >= 1) acertados++;
    }
    if (objetivo > 0 && acertados >= objetivo) return 'dominado';
    if (intentados > 0) return 'practicando';
    return estado.vistos[c.id] ? 'visto' : 'nuevo';
  };

  H.ETIQUETA_NIVEL = { nuevo: 'Sin empezar', visto: 'Leído', practicando: 'En práctica', dominado: 'Dominado' };

  const contarDominados = (lista) => lista.filter((c) => H.nivel(c) === 'dominado').length;

  /** total/dominados son de los esenciales (la ruta); extraTotal/extraDominados, de «Para profundizar». */
  H.progresoDia = function (d) {
    return {
      total: d.esenciales.length,
      dominados: contarDominados(d.esenciales),
      extraTotal: d.extra.length,
      extraDominados: contarDominados(d.extra),
    };
  };

  /** El curso entero: conceptos dominados por grupo y ejercicios distintos hechos y acertados. */
  H.progresoCurso = function () {
    const r = { total: 0, dominados: 0, extraTotal: 0, extraDominados: 0, ejercicios: H.ejercicios.size, hechos: 0, acertados: 0 };
    for (const d of H.dias) {
      const p = H.progresoDia(d);
      r.total += p.total;
      r.dominados += p.dominados;
      r.extraTotal += p.extraTotal;
      r.extraDominados += p.extraDominados;
    }
    for (const [id, x] of Object.entries(estado.ej)) {
      if (!H.ejercicios.has(id)) continue;
      r.hechos++;
      if (x.caja >= 1) r.acertados++;
    }
    return r;
  };

  /** El repaso: los ejercicios cuyo último intento fue un fallo (los más antiguos primero).
   *  Al acertarlo en el repaso sale de la lista; los acertados no vuelven por calendario. */
  H.pendientes = function () {
    const lista = [];
    for (const [id, r] of Object.entries(estado.ej)) {
      const e = H.ejercicios.get(id);
      if (e && r.caja === 0) lista.push({ e, r });
    }
    lista.sort((a, b) => a.r.toca - b.r.toca);
    return lista.map((x) => x.e);
  };

  /** Prioridad para elegir ejercicios: primero los nunca vistos, luego los fallados, luego el resto. */
  function prioridad(e) {
    const r = estado.ej[e.id];
    if (!r) return 0;
    if (r.caja === 0) return 1;
    return 2 + r.caja;
  }

  /** Elige n ejercicios variados (tipos distintos si se puede) y los ordena de fácil a difícil. */
  H.elegir = function (candidatos, n) {
    const cola = H.barajar(candidatos).sort((a, b) => prioridad(a) - prioridad(b) || a.dificultad - b.dificultad);
    const elegidos = [];
    const tipos = new Set();
    for (const e of cola) {
      if (elegidos.length >= n) break;
      if (!tipos.has(e.tipo)) {
        elegidos.push(e);
        tipos.add(e.tipo);
      }
    }
    for (const e of cola) {
      if (elegidos.length >= n) break;
      if (!elegidos.includes(e)) elegidos.push(e);
    }
    return elegidos.sort((a, b) => a.dificultad - b.dificultad);
  };

  /** El siguiente concepto esencial que aún no está dominado, recorriendo los días en orden. */
  H.siguienteConcepto = function () {
    for (const d of H.dias) {
      const c = d.esenciales.find((x) => H.nivel(x) !== 'dominado');
      if (c) return c;
    }
    return null;
  };

  // ---------- accesibilidad ----------

  /** Lleva el foco a un elemento que no es un control (un título, un enunciado) sin desplazar la página. */
  H.enfocar = function (el) {
    if (!el) return;
    if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '-1');
    el.focus({ preventScroll: true });
  };

  /**
   * Tras corregir, lo correcto y lo fallado solo se distinguen por el color: añade el texto para el lector de pantalla.
   * Vale para cualquier ejercicio, porque todos marcan con las clases es-correcta y es-fallo.
   */
  H.marcarResultado = function (raiz) {
    raiz.querySelectorAll('.es-correcta, .es-fallo').forEach((el) => {
      if (el.querySelector(':scope > .solo-lector')) return;
      el.append(H.h('span', { class: 'solo-lector' }, el.classList.contains('es-fallo') ? ' (incorrecta)' : ' (correcta)'));
    });
  };

  // ---------- tema claro / oscuro ----------

  H.aplicarTema = function () {
    const raiz = document.documentElement;
    if (estado.tema === 'dark' || estado.tema === 'light') raiz.setAttribute('data-theme', estado.tema);
    else raiz.removeAttribute('data-theme');
  };

  H.alternarTema = function () {
    const oscuroAhora =
      estado.tema === 'dark' || (estado.tema == null && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
    estado.tema = oscuroAhora ? 'light' : 'dark';
    guardar();
    H.aplicarTema();
  };
})();
