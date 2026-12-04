// Visor de ficheros del proyecto: código de code/ y material de docs/, con colores de sintaxis.
// H.enlazarFicheros(nodo) convierte en enlace cada `código` del texto que nombra un fichero o una clase
// (`PedidoController`, `Pedido.confirmar()`, `docs/day-02/03-definicion-de-puertos.md`…);
// H.abrirFichero(ruta, {metodo}) lo abre en un panel. Los ficheros viven en data/ficheros.js,
// que se carga la primera vez que se abre uno; aquí solo está la lista de rutas.
(function () {
  'use strict';
  const H = window.H;
  const { h, esc } = H;

  const rutas = ((window.CONTENIDO && window.CONTENIDO.ficheros) || []).slice();
  const existe = new Set(rutas);
  H.existeFichero = (r) => existe.has(r);

  // Ante nombres repetidos se prefiere el proyecto hexagonal, luego el legacy, el vertical slice y docs;
  // y dentro de un proyecto, el código de main antes que el de test.
  const ORDEN = ['code/pedidos-hexagonal/', 'code/pedidos-legacy/', 'code/pedidos-vertical-slice/', 'docs/'];
  const prioridad = (r) => {
    const i = ORDEN.findIndex((p) => r.startsWith(p));
    return (i < 0 ? 9 : i) * 2 + (r.includes('/src/test/') ? 1 : 0);
  };
  const proyectoDe = (r) => (r && r.startsWith('code/') ? r.split('/').slice(0, 2).join('/') : r && r.startsWith('docs/') ? 'docs' : null);
  const porNombre = new Map(); // «Pedido.java», «pom.xml» → rutas
  const porClase = new Map(); // «Pedido» → rutas .java
  const meter = (m, k, r) => (m.get(k) || m.set(k, []).get(k)).push(r);
  for (const r of rutas) {
    const base = r.slice(r.lastIndexOf('/') + 1);
    meter(porNombre, base, r);
    if (base.endsWith('.java')) meter(porClase, base.slice(0, -5), r);
  }
  for (const m of [porNombre, porClase]) for (const l of m.values()) l.sort((a, b) => prioridad(a) - prioridad(b));

  const elegir = (lista, proyecto) => (lista && lista.length ? (proyecto && lista.find((r) => proyectoDe(r) === proyecto)) || lista[0] : null);

  /** Qué fichero nombra un texto de código: ruta, nombre de fichero o clase (con método opcional). */
  function resolver(texto, proyecto) {
    const t = texto.trim().replace(/^\.\.?\//, '');
    if (!t || t.length > 140) return null;
    if (existe.has(t)) return { ruta: t };
    if (t.includes('/')) {
      const r = rutas.find((x) => x.endsWith('/' + t));
      return r ? { ruta: r } : null;
    }
    if (/\.(java|md|ya?ml|properties|sql|xml)$/.test(t)) {
      const r = elegir(porNombre.get(t), proyecto);
      return r ? { ruta: r } : null;
    }
    const m = t.match(/^([A-Z][A-Za-z0-9]*)(?:\.([a-z]\w*)\s*\([^()]*\))?$/);
    if (!m) return null;
    const r = elegir(porClase.get(m[1]), proyecto);
    return r ? { ruta: r, metodo: m[2] || null } : null;
  }
  H.resolverFichero = resolver;

  function marcar(el, ref) {
    el.classList.add('ref-fichero');
    el.setAttribute('role', 'button');
    el.setAttribute('tabindex', '0');
    el.dataset.ruta = ref.ruta;
    if (ref.metodo) el.dataset.metodo = ref.metodo;
    el.title = 'Ver ' + ref.ruta.slice(ref.ruta.lastIndexOf('/') + 1) + (ref.metodo ? ' · ' + ref.metodo + '()' : '');
  }

  /** Convierte en enlace los `código` de `raiz` que nombran un fichero del proyecto. */
  H.enlazarFicheros = function (raiz, proyectoPorDefecto) {
    if (!raiz || !rutas.length) return;
    for (const c of raiz.querySelectorAll('code')) {
      if (c.classList.contains('ref-fichero') || c.closest('pre, a, button, label, .codigo, .opciones, .ref-fichero')) continue;
      const donde = c.closest('[data-proyecto]');
      const ref = resolver(c.textContent, (donde && donde.dataset.proyecto) || proyectoPorDefecto);
      if (ref) marcar(c, ref);
    }
  };

  // ---------- colores de sintaxis ----------

  const JAVA = new RegExp(
    '(//[^\\n]*|/\\*[\\s\\S]*?\\*/)|("""[\\s\\S]*?"""|"(?:[^"\\\\\\n]|\\\\.)*"|\'(?:[^\'\\\\\\n]|\\\\.)\')|(@[A-Za-z_]\\w*)|\\b(' +
      'package|import|public|private|protected|class|interface|record|enum|implements|extends|static|final|' +
      'void|return|new|if|else|throw|throws|this|super|null|true|false|for|while|do|try|catch|finally|sealed|' +
      'permits|non-sealed|default|switch|case|break|continue|var|abstract|instanceof|int|long|boolean|char|byte|' +
      'short|double|float|synchronized|yield' +
      ')\\b|\\b([A-Z][A-Za-z0-9]*)\\b|\\b(\\d[\\d_]*(?:\\.\\d+)?[LlDdFf]?)\\b',
    'g'
  );

  /** Java coloreado; los nombres de otras clases del mismo proyecto quedan como enlaces. */
  function java(codigo, proyecto, actual) {
    let out = '';
    let ult = 0;
    let m;
    JAVA.lastIndex = 0;
    while ((m = JAVA.exec(codigo))) {
      out += esc(codigo.slice(ult, m.index));
      ult = JAVA.lastIndex;
      if (m[5]) {
        const r = proyecto ? (porClase.get(m[5]) || []).find((x) => proyectoDe(x) === proyecto && x !== actual) : null;
        out += r ? `<span class="tk-ty ref-fichero" role="button" tabindex="0" data-ruta="${esc(r)}" title="Ver ${esc(m[5])}.java">${esc(m[0])}</span>` : `<span class="tk-ty">${esc(m[0])}</span>`;
        continue;
      }
      const clase = m[1] ? 'co' : m[2] ? 'st' : m[3] ? 'an' : m[4] ? 'kw' : 'nu';
      out += `<span class="tk-${clase}">${esc(m[0])}</span>`;
    }
    return out + esc(codigo.slice(ult));
  }

  function porRegex(re, clases) {
    return (codigo) => {
      let out = '';
      let ult = 0;
      let m;
      re.lastIndex = 0;
      while ((m = re.exec(codigo))) {
        if (!m[0]) { re.lastIndex++; continue; }
        out += esc(codigo.slice(ult, m.index));
        const g = m.findIndex((x, k) => k > 0 && x != null);
        out += `<span class="tk-${clases[g - 1]}">${esc(m[0])}</span>`;
        ult = re.lastIndex;
      }
      return out + esc(codigo.slice(ult));
    };
  }
  const xml = porRegex(/(<!--[\s\S]*?-->)|(<\/?[\w:.-]+|\/?>)|("[^"]*")/g, ['co', 'kw', 'st']);
  const sql = porRegex(
    /(--[^\n]*)|('(?:[^']|'')*')|\b(SELECT|FROM|WHERE|INSERT|INTO|VALUES|UPDATE|SET|DELETE|CREATE|TABLE|ALTER|ADD|DROP|PRIMARY|KEY|FOREIGN|REFERENCES|NOT|NULL|UNIQUE|DEFAULT|CONSTRAINT|INDEX|ON|AND|OR|JOIN|LEFT|INNER|ORDER|BY|GROUP|AS|IF|EXISTS|VARCHAR|BIGINT|INT|INTEGER|NUMERIC|DECIMAL|BOOLEAN|TIMESTAMP|TEXT|UUID|CHECK|IDENTITY|GENERATED|ALWAYS|SEQUENCE)\b|\b(\d+(?:\.\d+)?)\b/gi,
    ['co', 'st', 'kw', 'nu']
  );
  const props = porRegex(/(^[ \t]*[#!][^\n]*)|(^[ \t]*[\w.\-[\]]+(?=[ \t]*[=:]))|(\$\{[^}]*\})/gm, ['co', 'an', 'st']);

  function colorear(codigo, lenguaje, proyecto, actual) {
    const l = (lenguaje || '').toLowerCase();
    if (l === 'java' || l === 'kotlin') return java(codigo, proyecto, actual);
    if (l === 'xml' || l === 'html') return xml(codigo);
    if (l === 'sql') return sql(codigo);
    if (l === 'properties' || l === 'yml' || l === 'yaml' || l === 'ini' || l === 'toml') return props(codigo);
    return esc(codigo);
  }
  const lenguajeDe = (ruta) => {
    const ext = ruta.slice(ruta.lastIndexOf('.') + 1);
    return { java: 'java', xml: 'xml', sql: 'sql', properties: 'properties', yml: 'yml', yaml: 'yml', md: 'md' }[ext] || 'texto';
  };

  // ---------- markdown (lo que usan los docs del curso) ----------

  function resolverRelativo(base, href) {
    const partes = base.split('/').slice(0, -1);
    for (const p of href.split('/')) {
      if (p === '..') partes.pop();
      else if (p && p !== '.') partes.push(p);
    }
    return partes.join('/');
  }

  function enLinea(t, ruta) {
    const codigos = [];
    let s = t.replace(/`([^`]+)`/g, (_, c) => `\u0000${codigos.push(c) - 1}\u0000`);
    s = esc(s)
      .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/\[([^\]]+)\]\(([^)\s]+)(?:\s+&quot;[^&]*&quot;)?\)/g, (_, texto, href) => {
        const crudo = href.replace(/&amp;/g, '&');
        if (/^https?:/.test(crudo)) return `<a href="${href}" target="_blank" rel="noopener">${texto}</a>`;
        if (crudo.startsWith('#')) return `<span class="md-ancla">${texto}</span>`;
        const destino = resolverRelativo(ruta, crudo.split('#')[0]);
        if (existe.has(destino)) return `<a href="#" class="ref-fichero" data-ruta="${esc(destino)}">${texto}</a>`;
        return `<a href="../${esc(destino)}" target="_blank" rel="noopener">${texto}</a>`;
      })
      // negrita, que puede llevar una cursiva dentro: **Entrega *at-least-once***
      .replace(/\*\*((?:[^*]|\*[^*]+\*)+?)\*\*(?!\*)|__([^_]+)__/g, (_, a, b) => `<strong>${a || b}</strong>`)
      .replace(/(^|[^\w*])\*([^*\s][^*]*?)\*(?!\w)/g, '$1<em>$2</em>');
    return s.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${esc(codigos[i])}</code>`);
  }

  function markdown(texto, ruta) {
    const ls = texto.split('\n');
    const out = [];
    let i = 0;
    const esInicioBloque = (l) => /^(```|#{1,6}\s|>|\s*([-*+]|\d+\.)\s|\|)/.test(l) || /^(-{3,}|\*{3,}|_{3,})\s*$/.test(l);
    while (i < ls.length) {
      const l = ls[i];
      let m;
      if (!l.trim()) { i++; continue; }
      if ((m = l.match(/^```\s*([\w+-]*)/))) {
        const cod = [];
        for (i++; i < ls.length && !/^```/.test(ls[i]); i++) cod.push(ls[i]);
        i++;
        const lang = m[1] || '';
        out.push(`<div class="codigo"><pre><code>${colorear(cod.join('\n'), lang, null, null)}</code></pre></div>`);
        continue;
      }
      if ((m = l.match(/^(#{1,6})\s+(.*?)\s*#*\s*$/))) {
        const n = Math.min(m[1].length + 1, 6);
        out.push(`<h${n} class="md-h${m[1].length}">${enLinea(m[2], ruta)}</h${n}>`);
        i++;
        continue;
      }
      if (/^(-{3,}|\*{3,}|_{3,})\s*$/.test(l)) { out.push('<hr>'); i++; continue; }
      if (/^>/.test(l)) {
        const cita = [];
        for (; i < ls.length && /^>/.test(ls[i]); i++) cita.push(ls[i].replace(/^>\s?/, ''));
        out.push(`<blockquote>${markdown(cita.join('\n'), ruta)}</blockquote>`);
        continue;
      }
      if (/^\|/.test(l) && i + 1 < ls.length && /^\|?\s*:?-{2,}/.test(ls[i + 1])) {
        const celdas = (x) => x.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map((c) => enLinea(c.trim().replace(/\\\|/g, '|'), ruta));
        const cab = celdas(l);
        i += 2;
        const filas = [];
        for (; i < ls.length && /^\|/.test(ls[i]); i++) filas.push(celdas(ls[i]));
        out.push(`<div class="md-tabla"><table><thead><tr>${cab.map((c) => `<th>${c}</th>`).join('')}</tr></thead><tbody>${filas.map((f) => `<tr>${f.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`);
        continue;
      }
      if (/^\s*([-*+]|\d+\.)\s+/.test(l)) {
        // listas, anidadas por sangría; el texto de cada elemento se junta antes de darle formato
        // (una negrita puede seguir en la línea de abajo) y admite bloques de código sangrados
        const pila = [];
        let html = '';
        let texto = [];
        const volcar = () => { if (texto.length) html += enLinea(texto.join(' '), ruta); texto = []; };
        for (; i < ls.length; i++) {
          const x = ls[i];
          const li = x.match(/^(\s*)([-*+]|\d+\.)\s+(.*)$/);
          if (!li) {
            const valla = x.match(/^\s+```\s*([\w+-]*)/);
            if (valla && pila.length) {
              const sangria = x.match(/^\s*/)[0].length;
              const cod = [];
              for (i++; i < ls.length && !/^\s*```/.test(ls[i]); i++) cod.push(ls[i].slice(Math.min(sangria, ls[i].match(/^\s*/)[0].length)));
              volcar();
              html += `<div class="codigo"><pre><code>${colorear(cod.join('\n'), valla[1], null, null)}</code></pre></div>`;
              continue;
            }
            if (x.trim() && /^\s{2,}/.test(x) && pila.length) { texto.push(x.trim()); continue; }
            break;
          }
          volcar();
          const sangria = li[1].replace(/\t/g, '    ').length;
          const tipo = /\d/.test(li[2]) ? 'ol' : 'ul';
          while (pila.length && sangria < pila[pila.length - 1].s) html += `</li></${pila.pop().t}>`;
          if (!pila.length || sangria > pila[pila.length - 1].s) { html += `<${tipo}>`; pila.push({ s: sangria, t: tipo }); }
          else html += '</li>';
          html += '<li>';
          texto.push(li[3]);
        }
        volcar();
        while (pila.length) html += `</li></${pila.pop().t}>`;
        out.push(html);
        continue;
      }
      const par = [];
      for (; i < ls.length && ls[i].trim() && !(par.length && esInicioBloque(ls[i])); i++) par.push(ls[i].trim());
      out.push(`<p>${enLinea(par.join(' '), ruta)}</p>`);
    }
    return out.join('\n');
  }

  // ---------- el panel ----------

  let carga = null;
  function cargar() {
    if (window.FICHEROS) return Promise.resolve();
    if (!carga) {
      carga = new Promise((ok, mal) => {
        const s = document.createElement('script');
        s.src = 'data/ficheros.js';
        s.onload = ok;
        s.onerror = () => { carga = null; mal(new Error('No se pudo cargar data/ficheros.js')); };
        document.head.append(s);
      });
    }
    return carga;
  }

  const NOMBRE_PROYECTO = { 'code/pedidos-hexagonal': 'pedidos-hexagonal', 'code/pedidos-legacy': 'pedidos-legacy (en capas)', 'code/pedidos-vertical-slice': 'pedidos-vertical-slice', docs: 'material del curso' };

  const titulo = h('div', { class: 'visor-titulo' });
  const atras = h('button', { class: 'visor-boton', type: 'button', 'aria-label': 'Fichero anterior', title: 'Fichero anterior', hidden: true, onclick: () => volver() }, '←');
  const cerrarBtn = h('button', { class: 'visor-boton', type: 'button', 'aria-label': 'Cerrar', title: 'Cerrar (Esc)', onclick: () => dialogo.close() }, '✕');
  const cuerpo = h('div', { class: 'visor-cuerpo', tabindex: '-1' });
  const dialogo = h('dialog', { class: 'visor', 'aria-label': 'Fichero del proyecto' }, h('header', { class: 'visor-cab' }, atras, titulo, cerrarBtn), cuerpo);
  document.body.append(dialogo);
  // clic en el fondo oscuro: cerrar
  dialogo.addEventListener('click', (ev) => { if (ev.target === dialogo) dialogo.close(); });
  dialogo.addEventListener('close', () => { historial.length = 0; document.documentElement.classList.remove('visor-abierto'); });

  const historial = [];

  function pintarTitulo(ruta) {
    const proyecto = proyectoDe(ruta);
    const dentro = proyecto === 'docs' ? ruta.slice(5) : ruta.slice(proyecto.length + 1).replace(/^src\/(main|test)\/java\/com\/curso\/pedidos\//, (_, t) => (t === 'test' ? 'test · ' : ''));
    const partes = dentro.split('/');
    const nombre = partes.pop();
    titulo.replaceChildren(
      h('span', { class: 'visor-proyecto' }, NOMBRE_PROYECTO[proyecto] || proyecto),
      h('span', { class: 'visor-fichero' }, h('span', { class: 'visor-ruta' }, partes.length ? partes.join('/') + '/' : ''), h('strong', { class: 'visor-nombre' }, nombre))
    );
  }

  /** La línea donde se declara `metodo` (no donde se llama). */
  function lineaDe(codigo, metodo) {
    const ls = codigo.split('\n');
    const decl = new RegExp(`^\\s*(?:@\\w+\\s+)*(?:(?:public|protected|private|static|final|abstract|default|synchronized)\\s+)*[\\w<>\\[\\],.? ]+\\s+${metodo}\\s*\\(`);
    let k = ls.findIndex((l) => decl.test(l) && !/^\s*(return|new|throw)\b/.test(l));
    if (k < 0) k = ls.findIndex((l) => new RegExp(`\\b${metodo}\\s*\\(`).test(l));
    return k;
  }

  function pintar(ruta, metodo) {
    pintarTitulo(ruta);
    atras.hidden = historial.length < 2;
    const texto = window.FICHEROS[ruta];
    if (texto == null) {
      cuerpo.replaceChildren(h('p', { class: 'vacio' }, 'Este fichero no está en el visor.'));
      return;
    }
    const lenguaje = lenguajeDe(ruta);
    if (lenguaje === 'md') {
      const art = h('article', { class: 'visor-md', html: markdown(texto, ruta) });
      H.enlazarFicheros(art, null);
      cuerpo.replaceChildren(art);
      cuerpo.scrollTop = 0;
      return;
    }
    const lineas = texto.replace(/\n$/, '').split('\n');
    const numeros = h('pre', { class: 'visor-numeros', 'aria-hidden': 'true' }, lineas.map((_, k) => h('span', null, String(k + 1) + '\n')));
    const marca = h('div', { class: 'visor-marca', hidden: true });
    const codigo = h('pre', { class: 'visor-pre' }, h('code', { html: colorear(texto.replace(/\n$/, ''), lenguaje, proyectoDe(ruta), ruta) }));
    cuerpo.replaceChildren(h('div', { class: 'visor-codigo' }, marca, numeros, codigo));
    cuerpo.scrollTop = 0;
    const k = metodo ? lineaDe(texto, metodo) : -1;
    if (k >= 0) {
      const n = numeros.children[k];
      marca.style.top = n.offsetTop + 'px';
      marca.style.height = n.offsetHeight + 'px';
      marca.hidden = false;
      n.classList.add('activa');
      cuerpo.scrollTop = Math.max(0, n.offsetTop - cuerpo.clientHeight / 3);
    }
  }

  function volver() {
    historial.pop();
    const prev = historial[historial.length - 1];
    if (prev) pintar(prev.ruta, prev.metodo);
  }

  H.abrirFichero = function (ruta, opciones) {
    const metodo = (opciones && opciones.metodo) || null;
    if (!dialogo.open) {
      historial.length = 0;
      dialogo.showModal();
      document.documentElement.classList.add('visor-abierto');
    }
    historial.push({ ruta, metodo });
    pintarTitulo(ruta);
    atras.hidden = historial.length < 2;
    if (!window.FICHEROS) cuerpo.replaceChildren(h('p', { class: 'vacio' }, 'Cargando los ficheros del proyecto…'));
    cargar()
      .then(() => pintar(ruta, metodo))
      .catch(() => cuerpo.replaceChildren(h('p', { class: 'vacio' }, 'No se han podido cargar los ficheros. Ejecuta node plataforma/tools/build.mjs para generar data/ficheros.js.')));
  };

  function abrirDesde(el) {
    H.abrirFichero(el.dataset.ruta, { metodo: el.dataset.metodo || null });
  }
  document.addEventListener('click', (ev) => {
    const el = ev.target.closest && ev.target.closest('.ref-fichero');
    if (!el || !el.dataset.ruta) return;
    ev.preventDefault();
    ev.stopPropagation();
    abrirDesde(el);
  }, true);
  window.addEventListener('hashchange', () => dialogo.open && dialogo.close());
  document.addEventListener('keydown', (ev) => {
    if (ev.key !== 'Enter' && ev.key !== ' ') return;
    const el = ev.target.closest && ev.target.closest('.ref-fichero');
    if (!el || !el.dataset.ruta || el.tagName === 'A') return;
    ev.preventDefault();
    abrirDesde(el);
  });
})();
