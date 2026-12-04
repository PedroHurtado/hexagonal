// Chuleta de SOLID (#solid): una ficha por principio para consultarla cuando haga falta.
// El contenido sale de contenido/solid.json. H.solidDeTermino(id) y H.solidDeConcepto(id) dicen si un término del glosario
// o un concepto tienen ficha aquí, para enlazarla desde las pistas y las tarjetas.
(function () {
  'use strict';
  const H = window.H;
  const { h } = H;

  const S = (window.CONTENIDO && window.CONTENIDO.solid) || null;
  H.solid = S;
  const porTermino = new Set(S ? ['solid', ...S.principios.map((p) => p.id)] : []);
  const porConcepto = new Set(S ? S.principios.flatMap((p) => p.conceptos || []) : []);
  H.solidDeTermino = (id) => porTermino.has(id);
  H.solidDeConcepto = (id) => porConcepto.has(id);

  const sinMovimiento = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function ficha(p) {
    const tarjetas = (p.conceptos || []).map((id) => H.conceptos.get(id)).filter(Boolean);
    const cab = h(
        'header',
        { class: 'solid-cab' },
        h('span', { class: 'solid-letra', 'aria-hidden': 'true' }, p.letra),
        h('div', null, h('p', { class: 'sobretitulo' }, p.siglas), h('h2', null, p.nombre), h('p', { class: 'solid-resumen' }, p.resumen)),
        p.clave ? h('span', { class: 'chip chip-clave' }, 'La importante') : null
      );
    const el = h(
      'article',
      { class: 'solid-ficha' + (p.clave ? ' clave' : ''), id: 'solid-' + p.id },
      h('figure', { class: 'cita solid-cita' }, h('blockquote', null, H.texto('span', null, p.cita)), h('figcaption', null, '— ' + p.autor)),
      h(
        'div',
        { class: 'solid-par' },
        h('section', { class: 'solid-mal' }, h('h3', null, 'Se rompe cuando'), H.texto('p', null, p.sintoma)),
        h('section', { class: 'solid-bien' }, h('h3', null, 'Se arregla así'), H.texto('p', null, p.arreglo))
      ),
      p.trampa ? h('aside', { class: 'trampa' }, h('h3', null, 'Trampa'), H.texto('p', null, p.trampa)) : null,
      h(
        'section',
        { class: 'solid-hex' },
        h('h3', null, 'En el hexágono'),
        h('ul', null, p.hexagono.map((x) => h('li', null, h('a', { class: 'chip solid-dia', href: '#dia-' + x.dia, title: 'Ir al día ' + x.dia }, 'Día ' + x.dia), H.texto('span', null, x.texto))))
      ),
      p.ejemplo ? h('details', { class: 'solid-codigo' }, h('summary', null, 'Ver el código'), h('figure', { class: 'leccion-ejemplo' }, h('figcaption', null, p.ejemplo.titulo), H.bloqueCodigo(p.ejemplo.codigo, p.ejemplo.lenguaje))) : null,
      tarjetas.length
        ? h('p', { class: 'fuente solid-tarjetas' }, 'Tarjetas: ', tarjetas.flatMap((c, i) => [i ? ' · ' : null, h('a', { href: '#c-' + c.id }, `Día ${c.dia} · ${c.titulo}`)]))
        : null
    );
    // la cabecera va sin pistas: subrayar «SRP» en la ficha de SRP solo estorba
    H.glosar(el);
    el.prepend(cab);
    return el;
  }

  H.vistaSolid = function (raiz) {
    if (!S) {
      raiz.append(h('div', { class: 'aviso-vacio' }, h('h1', null, 'Sin chuleta de SOLID'), h('p', null, h('a', { href: '#inicio' }, 'Volver al inicio'))));
      return;
    }
    const fichas = S.principios.map(ficha);
    const ir = (i) => fichas[i].scrollIntoView({ behavior: sinMovimiento() ? 'auto' : 'smooth', block: 'start' });
    const fuente = S.fuente;
    raiz.append(
      h('a', { class: 'volver', href: '#inicio' }, '← Tu ruta'),
      h('header', { class: 'cabecera-vista' }, h('p', { class: 'sobretitulo' }, 'Referencia'), h('h1', null, 'SOLID'), H.texto('p', 'entradilla', S.entradilla)),
      h(
        'nav',
        { class: 'solid-indice', 'aria-label': 'Los cinco principios' },
        S.principios.map((p, i) =>
          h('button', { class: 'solid-tesela' + (p.clave ? ' clave' : ''), type: 'button', 'aria-label': `${p.siglas}: ${p.nombre}`, onclick: () => ir(i) }, h('span', { class: 'solid-letra' }, p.letra), h('strong', null, p.nombre), h('span', { class: 'solid-resumen' }, p.resumen))
        )
      ),
      H.texto('p', 'solid-bisagra', S.bisagra),
      h('div', { class: 'solid-fichas' }, fichas),
      h('p', { class: 'fuente' }, 'Más en ', H.existeFichero && H.existeFichero(fuente) ? h('a', { href: '#', class: 'ref-fichero', 'data-ruta': fuente }, fuente) : h('a', { href: '../' + fuente, target: '_blank', rel: 'noopener' }, fuente))
    );
    // si se llega desde la chuleta flotante, se baja a la ficha pedida (después de que la navegación
    // haya recolocado el scroll)
    const i = S.principios.findIndex((p) => p.id === irA);
    irA = null;
    if (i >= 0) requestAnimationFrame(() => fichas[i].scrollIntoView({ block: 'start' }));
  };

  // ---------- chuleta flotante ----------
  // Un botón fijo abajo a la derecha abre las cinco letras sin salir de la página. Cada letra se
  // despliega (una a la vez) con cómo se rompe y cómo se arregla; al cerrar se pliega todo.
  // No sale en el examen ni en #solid.

  let irA = null;
  let abierta = null; // la letra desplegada; al cerrar la chuleta se pliega todo
  let boton = null;
  let panel = null;

  function filas() {
    return S.principios.map((p) => {
      const esta = abierta === p.id;
      const mas = h(
        'div',
        { class: 'chuleta-mas', id: 'chuleta-' + p.id, hidden: !esta },
        h('p', { class: 'chuleta-mal' }, h('strong', null, 'Se rompe: '), H.texto('span', null, p.sintoma)),
        h('p', { class: 'chuleta-bien' }, h('strong', null, 'Se arregla: '), H.texto('span', null, p.arreglo)),
        h('a', { class: 'chuleta-ficha', href: '#solid', onclick: () => { irA = p.id; cerrar(); } }, 'Ficha completa →')
      );
      const fila = h(
        'button',
        { class: 'chuleta-fila' + (p.clave ? ' clave' : ''), type: 'button', 'aria-expanded': String(esta), 'aria-controls': 'chuleta-' + p.id, onclick: () => { abierta = esta ? null : p.id; pintarPanel(p.id); } },
        h('span', { class: 'chuleta-letra', 'aria-hidden': 'true' }, p.letra),
        h('span', { class: 'chuleta-texto' }, h('strong', null, p.nombre), h('span', null, p.resumen))
      );
      return h('li', { class: esta ? 'abierta' : null }, fila, mas);
    });
  }

  function pintarPanel(foco) {
    panel.replaceChildren(
      h('div', { class: 'chuleta-cab' }, h('strong', null, 'SOLID'), h('span', null, 'de un vistazo'), h('button', { class: 'chuleta-cerrar', type: 'button', 'aria-label': 'Cerrar la chuleta', onclick: () => cerrar(true) }, '×')),
      h('ol', { class: 'chuleta-lista' }, filas()),
      h('a', { class: 'chuleta-todo', href: '#solid', onclick: () => cerrar() }, 'Abrir la chuleta completa →')
    );
    if (foco) {
      const b = panel.querySelector(`[aria-controls="chuleta-${foco}"]`);
      if (b) b.focus({ preventScroll: true });
    }
  }

  function abrir() {
    pintarPanel();
    panel.hidden = false;
    boton.setAttribute('aria-expanded', 'true');
    const primero = panel.querySelector('.chuleta-fila');
    if (primero) primero.focus({ preventScroll: true });
  }

  function cerrar(devolverFoco) {
    if (!panel || panel.hidden) return;
    panel.hidden = true;
    abierta = null;
    boton.setAttribute('aria-expanded', 'false');
    if (devolverFoco) boton.focus({ preventScroll: true });
  }

  function montarChuleta() {
    if (!S || boton) return;
    boton = h(
      'button',
      { class: 'chuleta-boton', type: 'button', 'aria-label': 'Chuleta de SOLID', 'aria-expanded': 'false', 'aria-controls': 'chuleta', title: 'Chuleta de SOLID', onclick: () => (panel.hidden ? abrir() : cerrar()) },
      S.principios.map((p) => h('span', { class: p.clave ? 'clave' : null, 'aria-hidden': 'true' }, p.letra))
    );
    panel = h('aside', { class: 'chuleta', id: 'chuleta', role: 'dialog', 'aria-label': 'Chuleta de SOLID', hidden: true });
    document.body.append(panel, boton);
    document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && !panel.hidden) cerrar(true); });
    document.addEventListener('pointerdown', (ev) => { if (!panel.hidden && !panel.contains(ev.target) && !boton.contains(ev.target)) cerrar(); });
  }

  /** Lo llama la navegación en cada cambio de página: la chuleta se cierra y se esconde donde estorba. */
  H.chuletaEn = function (clave) {
    montarChuleta();
    if (!boton) return;
    cerrar();
    boton.hidden = clave === 'solid' || clave === 'examen';
  };
})();
