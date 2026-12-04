// Pistas de glosario: subraya los términos técnicos y enseña su definición al pulsarlos.
// H.glosar(nodo) marca todas las apariciones de cada término dentro de `nodo`.
(function () {
  'use strict';
  const H = window.H;
  const { h } = H;

  const terminos = ((window.CONTENIDO && window.CONTENIDO.glosario) || []).slice();
  H.glosario = terminos;
  const porId = new Map(terminos.map((t) => [t.id, t]));

  // Las variantes con mayúsculas o @ (siglas, anotaciones, clases) distinguen mayúsculas; las demás no.
  const exactas = new Map();
  const sinMayus = new Map();
  // El vocabulario básico de la arquitectura (puerto, adaptador, OCP…) también se marca, pero con
  // un subrayado más tenue (clase `basico`) para no llenar el texto de marcas llamativas.
  for (const t of terminos) {
    for (const v of t.variantes || []) {
      if (/[A-Z@]/.test(v)) exactas.set(v, t);
      else sinMayus.set(v.toLowerCase(), t);
    }
  }
  const escapar = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const variantes = [...exactas.keys(), ...sinMayus.keys()].sort((a, b) => b.length - a.length);
  const patron = variantes.length
    ? new RegExp(`(?<![\\p{L}\\p{N}_@.])(?:${variantes.map(escapar).join('|')})(?![\\p{L}\\p{N}_])`, 'giu')
    : null;

  function buscar(texto) {
    return exactas.get(texto) || sinMayus.get(texto.toLowerCase()) || null;
  }

  // Dentro de estos elementos no se marca nada: código en bloque, controles y títulos.
  const SALTAR = new Set(['PRE', 'A', 'BUTTON', 'H1', 'H2', 'SCRIPT', 'STYLE', 'TEXTAREA', 'INPUT', 'LABEL', 'SUMMARY']);

  function saltar(nodo, raiz) {
    for (let n = nodo.parentNode; n && n !== raiz.parentNode; n = n.parentNode) {
      if (n.nodeType !== 1) continue;
      // dentro de un SVG un <span> no se pinta: el texto de los diagramas no se toca
      if (n.namespaceURI === 'http://www.w3.org/2000/svg') return true;
      if (SALTAR.has(n.tagName) || n.classList.contains('termino') || n.classList.contains('pista') || n.classList.contains('ref-fichero')) return true;
    }
    return false;
  }

  H.glosar = function (raiz) {
    // los `código` que nombran un fichero del proyecto se abren en el visor (y no llevan pista)
    if (raiz && H.enlazarFicheros) H.enlazarFicheros(raiz);
    if (!patron || !raiz) return;
    const walker = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT);
    const textos = [];
    for (let n = walker.nextNode(); n; n = walker.nextNode()) if (n.nodeValue.trim() && !saltar(n, raiz)) textos.push(n);
    for (const nodo of textos) {
      const texto = nodo.nodeValue;
      patron.lastIndex = 0;
      const trozos = [];
      let ult = 0;
      let m;
      while ((m = patron.exec(texto))) {
        const t = buscar(m[0]);
        if (!t) continue;
        trozos.push(texto.slice(ult, m.index), marca(m[0], t));
        ult = patron.lastIndex;
      }
      if (!trozos.length) continue;
      trozos.push(texto.slice(ult));
      nodo.replaceWith(...trozos.filter((x) => x !== ''));
    }
  };

  function marca(texto, t) {
    return h('span', { class: t.basico ? 'termino basico' : 'termino', role: 'button', tabindex: '0', 'data-termino': t.id, 'aria-label': `${texto}: ver definición` }, texto);
  }

  // ---------- la tarjetita ----------

  const pista = h('div', { class: 'pista', role: 'dialog', 'aria-live': 'polite', hidden: true });
  document.body.append(pista);
  let ancla = null;
  let fijada = false;
  let tAbrir = 0;
  let tCerrar = 0;

  function contenido(t) {
    const c = t.concepto && H.conceptos.get(t.concepto);
    return [
      h('p', { class: 'pista-termino' }, t.termino),
      H.texto('p', 'pista-def', t.definicion),
      h(
        'p',
        { class: 'pista-meta' },
        c ? h('a', { href: '#c-' + c.id }, `Día ${t.dia} · ${c.titulo}`) : h('span', null, `Día ${t.dia}`),
        h('a', { href: '#glosario' }, 'Glosario'),
        H.solidDeTermino && H.solidDeTermino(t.id) ? h('a', { href: '#solid' }, 'SOLID') : null
      ),
    ];
  }

  function abrir(el, fijar) {
    const t = porId.get(el.dataset.termino);
    if (!t) return;
    clearTimeout(tCerrar);
    if (ancla && ancla !== el) ancla.classList.remove('abierto');
    ancla = el;
    fijada = fijada || fijar;
    el.classList.add('abierto');
    pista.replaceChildren(...contenido(t));
    pista.hidden = false;
    colocar();
  }

  function cerrar() {
    clearTimeout(tAbrir);
    pista.hidden = true;
    fijada = false;
    if (ancla) ancla.classList.remove('abierto');
    ancla = null;
  }

  function colocar() {
    if (!ancla) return;
    const r = ancla.getBoundingClientRect();
    // 340 px con la letra base de 16 px; crece con ella en pantallas grandes
    const escala = parseFloat(getComputedStyle(document.documentElement).fontSize) / 16 || 1;
    const ancho = Math.min(340 * escala, document.documentElement.clientWidth - 24);
    pista.style.width = ancho + 'px';
    const alto = pista.offsetHeight;
    const izq = Math.max(12, Math.min(r.left + r.width / 2 - ancho / 2, document.documentElement.clientWidth - ancho - 12));
    const debajo = r.bottom + 8 + alto < window.innerHeight || r.top < alto + 80;
    pista.style.left = izq + window.scrollX + 'px';
    pista.style.top = (debajo ? r.bottom + 8 : r.top - alto - 8) + window.scrollY + 'px';
    pista.classList.toggle('arriba', !debajo);
  }

  const conRaton = window.matchMedia && window.matchMedia('(hover: hover)').matches;

  document.addEventListener('click', (ev) => {
    const el = ev.target.closest && ev.target.closest('.termino');
    if (el) {
      ev.preventDefault();
      if (ancla === el && fijada) cerrar();
      else abrir(el, true);
      return;
    }
    if (!pista.hidden && !pista.contains(ev.target)) cerrar();
    if (pista.contains(ev.target) && ev.target.closest('a')) cerrar();
  });

  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape' && !pista.hidden) {
      const el = ancla;
      cerrar();
      if (el) el.focus();
      return;
    }
    const el = ev.target.closest && ev.target.closest('.termino');
    if (el && (ev.key === 'Enter' || ev.key === ' ')) {
      ev.preventDefault();
      ev.stopPropagation();
      abrir(el, true);
    }
  }, true);

  if (conRaton) {
    document.addEventListener('pointerover', (ev) => {
      const el = ev.target.closest && ev.target.closest('.termino');
      if (el) {
        clearTimeout(tCerrar);
        if (!fijada) {
          clearTimeout(tAbrir);
          tAbrir = setTimeout(() => abrir(el, false), 280);
        }
      } else if (pista.contains(ev.target)) clearTimeout(tCerrar);
    });
    document.addEventListener('pointerout', (ev) => {
      const sale = ev.target.closest && (ev.target.closest('.termino') || ev.target.closest('.pista'));
      if (!sale || fijada) return;
      clearTimeout(tAbrir);
      tCerrar = setTimeout(cerrar, 220);
    });
  }

  window.addEventListener('resize', colocar);
  window.addEventListener('hashchange', cerrar);

  // ---------- página de glosario ----------

  // la última búsqueda: al ir a un concepto desde el glosario y volver, sigue escrita
  let ultimaBusqueda = '';

  const normal = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[`*@]/g, '');

  H.vistaGlosario = function (raiz) {
    const lista = h('dl', { class: 'glosario' });
    const vacio = h('p', { class: 'vacio', hidden: true }, 'Ningún término coincide con la búsqueda.');
    const caja = h('input', { id: 'buscar-glosario', class: 'buscador', type: 'search', placeholder: 'Busca un término: WebMvcTest, outbox, stub…', autocomplete: 'off', 'aria-label': 'Buscar en el glosario' });
    const ordenados = terminos.slice().sort((a, b) => normal(a.termino).localeCompare(normal(b.termino), 'es'));
    const filas = ordenados.map((t) => {
      const c = t.concepto && H.conceptos.get(t.concepto);
      const fila = h(
        'div',
        { class: 'glosario-fila', id: 'g-' + t.id },
        h('dt', null, t.termino),
        h('dd', null, H.texto('p', null, t.definicion), h('p', { class: 'pista-meta' }, c ? h('a', { href: '#c-' + c.id }, `Día ${t.dia} · ${c.titulo}`) : h('span', null, `Día ${t.dia}`), H.solidDeTermino && H.solidDeTermino(t.id) ? h('a', { href: '#solid' }, 'SOLID, de un vistazo') : null))
      );
      fila._buscar = normal([t.termino, ...(t.variantes || []), t.definicion].join(' '));
      return fila;
    });
    lista.append(...filas);

    function filtrar() {
      ultimaBusqueda = caja.value;
      const q = normal(caja.value.trim());
      let n = 0;
      for (const f of filas) {
        const ver = !q || f._buscar.includes(q);
        f.hidden = !ver;
        if (ver) n++;
      }
      vacio.hidden = n > 0;
    }
    caja.addEventListener('input', filtrar);

    raiz.append(
      h('a', { class: 'volver', href: '#inicio' }, '← Tu ruta'),
      h('header', { class: 'cabecera-vista' }, h('p', { class: 'sobretitulo' }, `${terminos.length} términos`), h('h1', null, 'Glosario'), h('p', { class: 'entradilla' }, 'Los términos técnicos del curso en dos líneas. En las tarjetas aparecen subrayados: púlsalos para ver su definición sin salir de lo que estás leyendo.')),
      caja,
      lista,
      vacio
    );
    if (!terminos.length) vacio.hidden = false;
    if (ultimaBusqueda) {
      caja.value = ultimaBusqueda;
      filtrar();
    }
    setTimeout(() => caja.focus({ preventScroll: true }), 0);
  };
})();
