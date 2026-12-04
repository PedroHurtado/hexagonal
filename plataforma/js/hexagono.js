// El hexágono: diagrama de dependencias para los ejercicios, mapa de la aplicación de referencia,
// recorridos de una petición, radio de impacto de un cambio y simulador del agregado Pedido.
(function () {
  'use strict';
  const H = window.H;
  const { h, s } = H;

  H.NOMBRE_ZONA = {
    dominio: 'Dominio',
    'puerto-in': 'Puerto de entrada',
    'puerto-out': 'Puerto de salida',
    servicio: 'Servicio de aplicación',
    'adaptador-in': 'Adaptador de entrada',
    'adaptador-out': 'Adaptador de salida',
    config: 'Configuración',
    framework: 'Framework o librería',
    jdk: 'JDK',
    actor: 'Actor externo',
    externo: 'Sistema externo',
  };

  /** dom (dominio) · app (aplicación) · infra (adaptadores y configuración) · ext (lo de fuera). */
  H.familiaZona = (z) =>
    z === 'dominio' ? 'dom' : ['puerto-in', 'puerto-out', 'servicio'].includes(z) ? 'app' : ['adaptador-in', 'adaptador-out', 'config'].includes(z) ? 'infra' : 'ext';

  // ---------- diagrama para los ejercicios de dependencia ----------

  const CAJAS = {
    config: { x: 320, y: 26, w: 150, h: 30, t: ['configuración'] },
    'adaptador-in': { x: 68, y: 178, w: 116, h: 48, t: ['adaptador', 'de entrada'] },
    'puerto-in': { x: 214, y: 178, w: 80, h: 44, t: ['puerto', 'de entrada'] },
    servicio: { x: 320, y: 124, w: 116, h: 44, t: ['servicio de', 'aplicación'] },
    dominio: { x: 320, y: 228, w: 116, h: 44, t: ['dominio'] },
    'puerto-out': { x: 426, y: 178, w: 80, h: 44, t: ['puerto', 'de salida'] },
    'adaptador-out': { x: 572, y: 178, w: 116, h: 48, t: ['adaptador', 'de salida'] },
    framework: { x: 104, y: 310, w: 172, h: 30, t: ['Spring · JPA · Jackson'] },
    jdk: { x: 548, y: 310, w: 96, h: 30, t: ['JDK'] },
  };

  function borde(c, haciaX, haciaY, margen) {
    const dx = haciaX - c.x;
    const dy = haciaY - c.y;
    const k = Math.min(dx ? (c.w / 2 + margen) / Math.abs(dx) : Infinity, dy ? (c.h / 2 + margen) / Math.abs(dy) : Infinity);
    return [c.x + dx * k, c.y + dy * k];
  }

  function punta(x, y, ang) {
    const L = 11;
    const A = 0.42;
    const p = (a) => `${(x - L * Math.cos(a)).toFixed(1)},${(y - L * Math.sin(a)).toFixed(1)}`;
    return `${x.toFixed(1)},${y.toFixed(1)} ${p(ang - A)} ${p(ang + A)}`;
  }

  H.diagramaDependencia = function (origen, destino) {
    const svg = s('svg', { viewBox: '0 0 640 336', class: 'dep-svg', role: 'img', 'aria-label': `Flecha de ${H.NOMBRE_ZONA[origen]} a ${H.NOMBRE_ZONA[destino]} sobre el esquema del hexágono` });
    svg.append(
      s('polygon', { points: '160,178 240,62 400,62 480,178 400,294 240,294', class: 'dep-hex' }),
      s('text', { x: 320, y: 86, class: 'dep-rotulo' }, 'APLICACIÓN')
    );
    for (const [zona, c] of Object.entries(CAJAS)) {
      const marcada = zona === origen || zona === destino;
      const g = s('g', { class: `dep-caja fam-${H.familiaZona(zona)}${marcada ? ' marcada' : ''}` });
      g.append(s('rect', { x: c.x - c.w / 2, y: c.y - c.h / 2, width: c.w, height: c.h, rx: 7 }));
      c.t.forEach((linea, i) => g.append(s('text', { x: c.x, y: c.y + 4 + (i - (c.t.length - 1) / 2) * 14 }, linea)));
      svg.append(g);
    }
    const a = CAJAS[origen];
    const b = CAJAS[destino];
    const flecha = s('g', { class: 'dep-flecha' });
    let medio;
    if (origen === destino) {
      const y0 = a.y - a.h / 2 - 3;
      flecha.append(
        s('path', { d: `M ${a.x - 26} ${y0} C ${a.x - 30} ${y0 - 40}, ${a.x + 30} ${y0 - 40}, ${a.x + 26} ${y0 - 3}`, fill: 'none' }),
        s('polygon', { points: punta(a.x + 26, y0, Math.PI / 2 - 0.25) })
      );
      medio = [a.x, y0 - 30];
    } else {
      const [x1, y1] = borde(a, b.x, b.y, 3);
      const [x2, y2] = borde(b, a.x, a.y, 5);
      flecha.append(s('line', { x1, y1, x2, y2 }), s('polygon', { points: punta(x2, y2, Math.atan2(y2 - y1, x2 - x1)) }));
      medio = [(x1 + x2) / 2, (y1 + y2) / 2];
    }
    svg.append(flecha);
    const nodo = h('div', { class: 'dep-dibujo' }, svg);
    return {
      nodo,
      pintar(permitida) {
        flecha.classList.add(permitida ? 'ok' : 'mal');
        flecha.append(
          s('circle', { cx: medio[0], cy: medio[1], r: 12, class: 'dep-sello' }),
          s('text', { x: medio[0], y: medio[1] + 5, class: 'dep-sello-texto' }, permitida ? '✓' : '✗')
        );
      },
    };
  };

  // ---------- mapa de la aplicación de referencia ----------

  const COLUMNAS = [
    ['actor', 'Quién la usa'],
    ['adaptador-in', 'Adaptadores de entrada'],
    ['puerto-in', 'Puertos de entrada'],
    ['servicio', 'Casos de uso'],
    ['dominio', 'Dominio'],
    ['puerto-out', 'Puertos de salida'],
    ['adaptador-out', 'Adaptadores de salida'],
    ['externo', 'A quién usa'],
    ['config', 'Configuración: quien cablea las piezas'],
  ];

  // A partir de este ancho, mapa y explicación van lado a lado (igual que la @media del CSS).
  const LADO_A_LADO = window.matchMedia('(min-width: 1100px)');

  // El laboratorio es denso (mapa, fichas, registro): en pantallas anchas su contenido no pasa de esta
  // letra base aunque el resto de la web crezca más. Se aplica con `zoom` sobre el cuerpo de las pestañas.
  const BASE_LAB = 25;
  let cuerpoLab = null;

  function aplicarDensidad() {
    if (!cuerpoLab) return;
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    cuerpoLab.style.zoom = LADO_A_LADO.matches && rem > BASE_LAB ? String(BASE_LAB / rem) : '';
  }

  /**
   * Fila de recorridos o de cambios: en pantallas anchas va en una línea con scroll horizontal. Lleva
   * a la vista la ficha elegida y marca con un difuminado los lados donde quedan más por ver.
   */
  function ajustarFila(selector) {
    const elegida = selector.querySelector('.ficha.elegida');
    if (elegida && selector.scrollWidth > selector.clientWidth) {
      const izq = elegida.offsetLeft - selector.offsetLeft;
      if (izq < selector.scrollLeft || izq + elegida.offsetWidth > selector.scrollLeft + selector.clientWidth) selector.scrollLeft = izq - 16;
    }
    marcarBordes(selector);
  }
  function marcarBordes(selector) {
    const max = selector.scrollWidth - selector.clientWidth;
    selector.classList.toggle('mas-izq', max > 1 && selector.scrollLeft > 1);
    selector.classList.toggle('mas-der', max > 1 && selector.scrollLeft < max - 1);
  }
  function filaDeFichas() {
    const selector = h('div', { class: 'fichas-selector' });
    selector.addEventListener('scroll', () => marcarBordes(selector), { passive: true });
    arrastrable(selector);
    return selector;
  }

  /**
   * Con el ratón, la fila se mueve también arrastrando. Un clic sin arrastre sigue eligiendo la ficha;
   * si ha habido arrastre, el clic que llega al soltar se descarta. En táctil ya se desliza sola.
   */
  function arrastrable(fila) {
    let inicio = null;
    let movido = false;
    fila.addEventListener('pointerdown', (ev) => {
      if (ev.pointerType !== 'mouse' || ev.button !== 0 || fila.scrollWidth <= fila.clientWidth) return;
      inicio = { x: ev.clientX, scroll: fila.scrollLeft, id: ev.pointerId };
      movido = false;
    });
    fila.addEventListener('pointermove', (ev) => {
      if (!inicio || ev.pointerId !== inicio.id) return;
      const dx = ev.clientX - inicio.x;
      if (!movido && Math.abs(dx) < 5) return;
      if (!movido) {
        movido = true;
        fila.setPointerCapture(inicio.id);
        fila.classList.add('arrastrando');
      }
      fila.scrollLeft = inicio.scroll - dx / zoomDe(fila);
    });
    const soltar = () => {
      inicio = null;
      fila.classList.remove('arrastrando');
    };
    fila.addEventListener('pointerup', soltar);
    fila.addEventListener('pointercancel', soltar);
    fila.addEventListener(
      'click',
      (ev) => {
        if (!movido) return;
        movido = false;
        ev.preventDefault();
        ev.stopPropagation();
      },
      true
    );
  }

  /** Zoom acumulado con el que se pinta `el`: lo que mide en pantalla frente a lo que mide en su CSS. */
  function zoomDe(el) {
    const w = el && el.offsetWidth;
    return w ? el.getBoundingClientRect().width / w : 1;
  }

  /** Alto de ventana que queda debajo de donde empieza `el` (con la página arriba del todo). */
  function altoDisponible(el) {
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    const arriba = el.getBoundingClientRect().top + window.scrollY;
    return Math.max(window.innerHeight * 0.55, window.innerHeight - arriba - rem);
  }

  /**
   * Llama a `fn` ahora, cuando acaben de cargar las tipografías, al cambiar el tamaño de la ventana y al
   * cambiar el ancho de `el`. Devuelve la función que deja de vigilar.
   */
  function vigilar(el, fn) {
    let vivo = true;
    let ancho = 0;
    const una = () => {
      if (!vivo) return;
      aplicarDensidad();
      fn();
    };
    requestAnimationFrame(una);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(una);
    const ro = window.ResizeObserver
      ? new ResizeObserver(([e]) => {
          const w = Math.round(e.contentRect.width);
          if (w !== ancho) {
            ancho = w;
            una();
          }
        })
      : null;
    if (ro) ro.observe(el);
    window.addEventListener('resize', una);
    return () => {
      vivo = false;
      if (ro) ro.disconnect();
      window.removeEventListener('resize', una);
    };
  }

  /** El panel de la derecha mide lo mismo que el hueco del mapa: sus botones se ven sin bajar. */
  function encajarPanel(panel) {
    // la altura se fija en las unidades del panel: si el laboratorio va con zoom, se descuenta
    panel.style.maxHeight = LADO_A_LADO.matches ? altoDisponible(panel) / zoomDe(panel) + 'px' : '';
  }

  /** Deja que un nombre en CamelCase se parta por sus mayúsculas en vez de por cualquier letra. */
  const partible = (nombre) => String(nombre).replace(/([a-z0-9])([A-Z])/g, '$1\u200b$2');

  function crearMapa(nodos, alPulsar) {
    const botones = new Map();
    const zonas = {};
    for (const [zona, titulo] of COLUMNAS) {
      const lista = h('div', { class: 'mapa-nodos' });
      for (const n of nodos.filter((x) => x.zona === zona)) {
        const b = h('button', { class: `nodo fam-${H.familiaZona(zona)}`, type: 'button', title: n.rol, onclick: () => alPulsar(n) }, partible(n.nombre));
        botones.set(n.id, b);
        lista.append(b);
      }
      zonas[zona] = h('div', { class: `mapa-zona mz-${zona}` }, h('h4', null, titulo), lista);
    }
    const lienzo = s('svg', { class: 'mapa-lienzo', 'aria-hidden': 'true' });
    const mapa = h(
      'div',
      { class: 'mapa' },
      zonas.actor,
      zonas['adaptador-in'],
      h('div', { class: 'mapa-hex' }, h('span', { class: 'mapa-hex-rotulo' }, 'Aplicación'), zonas['puerto-in'], h('div', { class: 'mapa-centro' }, zonas.servicio, zonas.dominio), zonas['puerto-out']),
      zonas['adaptador-out'],
      zonas.externo,
      zonas.config,
      lienzo
    );
    // El contenedor mide el ancho disponible: el mapa se apila cuando no cabe en horizontal.
    const nodo = h('div', { class: 'mapa-caja' }, mapa);

    function centro(id) {
      const b = botones.get(id);
      if (!b) return null;
      const r = b.getBoundingClientRect();
      const m = mapa.getBoundingClientRect();
      return [r.left - m.left + r.width / 2, r.top - m.top + r.height / 2];
    }

    /**
     * En pantallas anchas el mapa se escala (CSS `zoom`) para no apilarse y, con `conAlto`, para caber
     * entero en la ventana sin bajar: así el recorrido se sigue sin hacer scroll. En estrechas, tal cual.
     * Las flechas de `trazar` se calculan con medidas en pantalla, así que siguen cuadrando con el zoom.
     */
    function ajustar(conAlto) {
      nodo.style.zoom = '';
      if (!LADO_A_LADO.matches) return;
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
      const ancho = nodo.getBoundingClientRect().width;
      // zoom que ya trae de fuera (la densidad del laboratorio): cuenta para el ancho y para la letra
      const fuera = zoomDe(nodo.parentElement);
      // por debajo de 56.25rem de ancho interior el mapa se apila (ver la @container del CSS)
      const maximo = Math.min(1, ancho / (57.5 * rem * fuera));
      // nunca tan pequeño que no se lea: las piezas no bajan de unos 11 px de letra en pantalla
      const minimo = Math.min(maximo, Math.max(0.5, 11 / (0.72 * rem * fuera)));
      nodo.style.zoom = maximo;
      if (!conAlto) return;
      const cabe = (z) => {
        nodo.style.zoom = z;
        const r = nodo.getBoundingClientRect();
        return r.height <= altoDisponible(nodo) + 1;
      };
      if (cabe(maximo)) return;
      // al encogerlo gana ancho y parte menos líneas: el alto no es proporcional, se busca por bisección
      let bien = minimo;
      let mal = maximo;
      for (let k = 0; k < 7; k++) {
        const z = (bien + mal) / 2;
        if (cabe(z)) bien = z;
        else mal = z;
      }
      nodo.style.zoom = bien;
    }

    return {
      nodo,
      ajustar,
      /** estados: Map id -> clase ('activo', 'visitado', 'afectado'). El resto se atenúa si atenuar=true. */
      pintar(estados, atenuar) {
        for (const [id, b] of botones) {
          b.classList.remove('activo', 'visitado', 'afectado', 'apagado');
          const e = estados.get(id);
          if (e) b.classList.add(e);
          else if (atenuar) b.classList.add('apagado');
        }
      },
      /** Dibuja el último salto: de la pieza anterior a la actual. */
      trazar(ids) {
        lienzo.replaceChildren();
        const m = mapa.getBoundingClientRect();
        lienzo.setAttribute('viewBox', `0 0 ${m.width} ${m.height}`);
        const a = centro(ids[ids.length - 2]);
        const b = centro(ids[ids.length - 1]);
        if (!a || !b || ids[ids.length - 2] === ids[ids.length - 1]) return;
        const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
        const ini = [a[0] + 14 * Math.cos(ang), a[1] + 14 * Math.sin(ang)];
        const fin = [b[0] - 14 * Math.cos(ang), b[1] - 14 * Math.sin(ang)];
        lienzo.append(s('line', { x1: ini[0], y1: ini[1], x2: fin[0], y2: fin[1], class: 'tramo actual', pathLength: 1 }), s('polygon', { points: punta(fin[0], fin[1], ang), class: 'tramo-punta' }));
      },
    };
  }

  function fichaNodo(n) {
    const externo = n.zona === 'actor' || n.zona === 'externo';
    return h(
      'article',
      { class: 'ficha-nodo' },
      h('header', null, h('span', { class: `chip fam-${H.familiaZona(n.zona)}` }, H.NOMBRE_ZONA[n.zona]), h('h3', null, n.nombre), h('p', { class: 'ficha-rol' }, n.rol)),
      H.texto('p', null, n.queHace),
      externo ? null : h('p', { class: 'ficha-depende' }, h('strong', null, 'De qué depende. '), H.texto('span', null, n.depende)),
      n.claves && n.claves.length ? h('ul', { class: 'ficha-claves' }, n.claves.map((c) => H.texto('li', null, c))) : null,
      externo ? null : h('div', null, h('p', { class: 'ficha-ruta' }, h('code', null, n.paquete)), H.bloqueCodigo(n.fragmento)),
      verCompleto(n.nombre, 'code/pedidos-hexagonal')
    );
  }

  /** Botón «Ver el fichero completo» si la pieza es una clase del proyecto. */
  function verCompleto(nombre, proyecto) {
    const ref = H.resolverFichero && H.resolverFichero(nombre, proyecto);
    if (!ref) return null;
    return h('button', { class: 'boton secundario ver-fichero', type: 'button', onclick: () => H.abrirFichero(ref.ruta) }, 'Ver el fichero completo');
  }

  // Lo que se tenía abierto en cada pestaña: al salir del laboratorio y volver, sigue ahí.
  const recuerdo = { pestana: 0, nodo: null, flujo: 0, paso: 0, cambio: 0 };

  // ---------- pestaña: mapa ----------

  function pestanaMapa(cont, X) {
    const detalle = h('div', { class: 'panel-detalle' }, h('p', { class: 'vacio' }, 'Pulsa una pieza para ver qué es, de qué depende y un trozo de su código real.'));
    const elegir = (n, desplazar) => {
      recuerdo.nodo = n.id;
      mapa.pintar(new Map([[n.id, 'activo']]), false);
      detalle.replaceChildren(fichaNodo(n));
      H.glosar(detalle);
      // lado a lado la ficha ya está a la vista; apilado, queda debajo del mapa
      if (desplazar && !LADO_A_LADO.matches) detalle.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    };
    const mapa = crearMapa(X.nodos, (n) => elegir(n, true));
    const panel = h(
      'div',
      { class: 'hex-panel' },
      h('p', { class: 'intro' }, 'La aplicación de referencia del curso, ', h('code', null, 'code/pedidos-hexagonal'), ', pieza a pieza. Fuera, la tecnología; dentro, el negocio. Todas las dependencias apuntan hacia dentro.'),
      detalle
    );
    const lado = h('div', { class: 'hex-lado' }, mapa.nodo, panel);
    cont.append(lado);
    const previo = recuerdo.nodo && X.nodos.find((n) => n.id === recuerdo.nodo);
    if (previo) elegir(previo, false);
    const encajar = () => {
      mapa.ajustar(true);
      encajarPanel(panel);
    };
    encajar();
    return vigilar(lado, encajar);
  }

  // ---------- pestaña: recorridos ----------

  function pestanaRecorridos(cont, X) {
    let flujo = X.flujos[recuerdo.flujo] || X.flujos[0];
    let paso = Math.min(recuerdo.paso, flujo.pasos.length - 1);
    const mapa = crearMapa(X.nodos, (n) => {
      const k = flujo.pasos.findIndex((p) => p.nodo === n.id);
      if (k !== -1) {
        paso = k;
        pintar();
      }
    });
    const selector = filaDeFichas();
    const tarjeta = h('div', { class: 'paso-tarjeta', 'aria-live': 'polite' });
    const resumenFlujo = h('p', { class: 'intro' });
    // lado a lado: el mapa a la izquierda y, fijo a la derecha, el flujo y su paso; apilado, el paso va primero
    // los recorridos, en una fila a la vista; debajo, el mapa y el paso (primero lo que se usa a cada momento)
    const panel = h('div', { class: 'hex-panel' }, tarjeta, resumenFlujo);
    const lado = h('div', { class: 'hex-lado panel-primero' }, mapa.nodo, panel);
    cont.append(h('div', { class: 'hex-selector' }, h('span', { class: 'sobretitulo' }, 'Recorrido'), selector), lado);

    function pintar() {
      recuerdo.flujo = X.flujos.indexOf(flujo);
      recuerdo.paso = paso;
      selector.replaceChildren(
        ...X.flujos.map((f) => h('button', { class: 'ficha' + (f === flujo ? ' elegida' : ''), type: 'button', onclick: () => { flujo = f; paso = 0; pintar(); } }, f.titulo))
      );
      ajustarFila(selector);
      resumenFlujo.replaceChildren(H.texto('span', null, flujo.resumen));
      // el resumen y la tarjeta se marcan por separado: la tarjeta cambia en cada paso y es lo que se lee
      H.glosar(resumenFlujo);
      const estados = new Map();
      flujo.pasos.slice(0, paso).forEach((p) => estados.set(p.nodo, 'visitado'));
      const p = flujo.pasos[paso];
      estados.set(p.nodo, 'activo');
      mapa.pintar(estados, true);
      mapa.trazar(flujo.pasos.slice(0, paso + 1).map((x) => x.nodo));
      const n = X.nodos.find((x) => x.id === p.nodo);
      tarjeta.replaceChildren(
        h('div', { class: 'paso-cab' }, h('span', { class: 'paso-num' }, `Paso ${paso + 1} de ${flujo.pasos.length}`), h('span', { class: `chip fam-${H.familiaZona(n.zona)}` }, H.NOMBRE_ZONA[n.zona])),
        h('h3', null, h('code', null, n.nombre), ' ', H.texto('span', null, p.accion)),
        H.texto('p', null, p.detalle),
        h('p', { class: 'paso-dato' }, p.dato ? ['Viaja: ', h('code', null, p.dato)] : '\u00a0'),
        h(
          'div',
          { class: 'botonera' },
          h('button', { class: 'boton secundario', type: 'button', disabled: paso === 0, onclick: () => { paso--; pintar(); } }, '← Anterior'),
          h('button', { class: 'boton', type: 'button', disabled: paso === flujo.pasos.length - 1, onclick: () => { paso++; pintar(); } }, 'Siguiente →'),
          // el atajo, junto a los botones y con aspecto de tecla para que se vea
          LADO_A_LADO.matches ? h('span', { class: 'paso-teclas', title: 'Puedes avanzar y retroceder con las flechas del teclado' }, 'o usa ', h('kbd', null, '←'), h('kbd', null, '→')) : null
        )
      );
      H.glosar(tarjeta);
    }

    const encajar = () => {
      ajustarFila(selector);
      mapa.ajustar(true);
      encajarPanel(panel);
      mapa.trazar(flujo.pasos.slice(0, paso + 1).map((x) => x.nodo));
    };
    pintar();
    encajar();
    const dejarDeVigilar = vigilar(lado, encajar);
    // ← y → recorren los pasos sin tener que ir a los botones
    const alTeclear = (ev) => {
      if (ev.altKey || ev.ctrlKey || ev.metaKey || document.documentElement.classList.contains('visor-abierto')) return;
      if (ev.target.closest && ev.target.closest('input, textarea, select')) return;
      const nuevo = ev.key === 'ArrowRight' ? paso + 1 : ev.key === 'ArrowLeft' ? paso - 1 : null;
      if (nuevo === null || nuevo < 0 || nuevo >= flujo.pasos.length) return;
      ev.preventDefault();
      paso = nuevo;
      pintar();
    };
    document.addEventListener('keydown', alTeclear);
    return () => {
      dejarDeVigilar();
      document.removeEventListener('keydown', alTeclear);
    };
  }

  // ---------- pestaña: radio de impacto ----------

  const CAPAS = [
    ['controller', 'Controller'],
    ['service', 'Service'],
    ['repository', 'Repository'],
    ['entity', 'Entity'],
    ['util', 'Util'],
  ];

  function pestanaImpacto(cont, X) {
    let cambio = X.cambios[recuerdo.cambio] || X.cambios[0];
    const selector = filaDeFichas();
    const cuerpo = h('div');
    const mapa = crearMapa(X.nodos, () => {});
    const totalHex = X.nodos.filter((n) => n.zona !== 'actor' && n.zona !== 'externo').length;
    const intro = () => h('p', { class: 'intro' }, 'Elige un cambio y compara cuántas piezas hay que tocar en la versión hexagonal y en la versión en capas (', h('code', null, 'code/pedidos-legacy'), ').');
    cont.append(h('div', { class: 'hex-selector' }, h('span', { class: 'sobretitulo' }, 'Cambio'), selector), cuerpo);

    function lista(afectados, buscar) {
      return h('ul', { class: 'impacto-lista' }, afectados.map((a) => h('li', null, h('code', null, buscar(a.id)), ' ', H.texto('span', null, a.porque))));
    }

    function pintar() {
      recuerdo.cambio = X.cambios.indexOf(cambio);
      selector.replaceChildren(...X.cambios.map((c) => h('button', { class: 'ficha' + (c === cambio ? ' elegida' : ''), type: 'button', onclick: () => { cambio = c; pintar(); } }, c.titulo)));
      ajustarFila(selector);
      const idsHex = new Set(cambio.hexagonal.afectados.map((a) => a.id));
      const idsCapas = new Set(cambio.capas.afectados.map((a) => a.id));
      mapa.pintar(new Map([...idsHex].map((id) => [id, 'afectado'])), true);
      const pila = h(
        'div',
        { class: 'pila-capas' },
        CAPAS.map(([capa, titulo]) => {
          const piezas = X.legacy.filter((l) => l.capa === capa);
          if (!piezas.length) return null;
          return h('div', { class: 'capa' }, h('h4', null, titulo), h('div', { class: 'mapa-nodos' }, piezas.map((l) => h('span', { class: 'nodo fam-ext ' + (idsCapas.has(l.id) ? 'afectado' : 'apagado'), title: l.queHace }, partible(l.nombre)))));
        })
      );
      const tituloHex = h('h3', null, 'Hexagonal ', h('span', { class: 'contador' }, `${idsHex.size} de ${totalHex} piezas`));
      const tituloCapas = h('h3', null, 'En capas ', h('span', { class: 'contador' }, `${idsCapas.size} de ${X.legacy.length} piezas`));
      const listaHex = lista(cambio.hexagonal.afectados, (id) => (X.nodos.find((n) => n.id === id) || {}).nombre || id);
      const listaCapas = lista(cambio.capas.afectados, (id) => (X.legacy.find((l) => l.id === id) || {}).nombre || id);
      const descripcion = H.texto('p', 'impacto-descripcion', cambio.descripcion);
      const moraleja = h('blockquote', { class: 'mantra' }, H.texto('span', null, cambio.moraleja));
      if (LADO_A_LADO.matches) {
        // lado a lado: el mapa hexagonal a la izquierda y, fijo a la derecha, qué cambia en cada versión
        cuerpo.replaceChildren(
          h(
            'div',
            { class: 'hex-lado' },
            mapa.nodo,
            h(
              'div',
              { class: 'hex-panel impacto-panel' },
              descripcion,
              h('section', { 'data-proyecto': 'code/pedidos-hexagonal' }, tituloHex, listaHex, H.texto('p', 'nota-suave', cambio.hexagonal.nota)),
              h('section', { 'data-proyecto': 'code/pedidos-legacy' }, tituloCapas, pila, listaCapas, H.texto('p', 'nota-suave', cambio.capas.nota)),
              moraleja,
              intro()
            )
          )
        );
      } else {
        cuerpo.replaceChildren(
          intro(),
          descripcion,
          h(
            'div',
            { class: 'impacto' },
            h('section', { 'data-proyecto': 'code/pedidos-hexagonal' }, tituloHex, mapa.nodo, listaHex, H.texto('p', 'nota-suave', cambio.hexagonal.nota)),
            h('section', { 'data-proyecto': 'code/pedidos-legacy' }, tituloCapas, pila, listaCapas, H.texto('p', 'nota-suave', cambio.capas.nota))
          ),
          moraleja
        );
      }
      H.glosar(cuerpo);
      encajar();
    }
    function encajar() {
      ajustarFila(selector);
      mapa.ajustar(true);
      const panel = cuerpo.querySelector('.hex-panel');
      if (panel) encajarPanel(panel);
    }
    pintar();
    // al cruzar el ancho de «lado a lado» se vuelve a montar con la otra disposición
    LADO_A_LADO.addEventListener('change', pintar);
    const dejarDeVigilar = vigilar(cuerpo, encajar);
    return () => {
      dejarDeVigilar();
      LADO_A_LADO.removeEventListener('change', pintar);
    };
  }

  // ---------- pestaña: el agregado Pedido en vivo (fiel a domain/model/Pedido.java) ----------

  const ESTADOS = ['BORRADOR', 'CONFIRMADO', 'PAGADO', 'ENVIADO'];
  const dinero = (n, moneda) => n.toFixed(2).replace('.', ',') + (moneda === 'EUR' ? ' €' : ' $');

  function pestanaPedido(cont) {
    const ID = '7c1e';
    let p;
    let registro = [];

    function crear() {
      p = { estado: 'BORRADOR', lineas: [], eventos: [] };
      registro = [{ tipo: 'ok', llamada: 'Pedido.crear(clienteId)', mensaje: 'Pedido nuevo en BORRADOR y sin líneas.', leccion: 'La factoría es la única forma de crear un pedido: nace siempre en un estado válido.' }];
    }

    class PedidoException extends Error {}
    class TransicionDeEstadoInvalidaException extends Error {}

    function exigirEstado(esperado, destino) {
      if (p.estado !== esperado) throw new TransicionDeEstadoInvalidaException(`El pedido ${ID} no puede pasar de ${p.estado} a ${destino}`);
    }

    const metodos = {
      anadirLinea(producto, cantidad, precio, moneda) {
        if (p.estado !== 'BORRADOR') throw new PedidoException(`No se pueden anadir lineas a un pedido en estado ${p.estado} (pedido ${ID})`);
        if (p.lineas.length && p.lineas[0].moneda !== moneda) throw new PedidoException('Todas las lineas de un pedido deben tener la misma moneda');
        const existente = p.lineas.find((l) => l.producto === producto);
        if (existente) {
          existente.cantidad += cantidad;
          return ['La línea de ese producto ya existía: se incrementa su cantidad.', 'El agregado decide cómo se añade una línea. Nadie de fuera toca la lista.'];
        }
        p.lineas.push({ producto, cantidad, precio, moneda });
        return ['Línea añadida.', 'El agregado controla su colección: `lineas()` devuelve una lista de solo lectura.'];
      },
      confirmar() {
        exigirEstado('BORRADOR', 'CONFIRMADO');
        if (!p.lineas.length) throw new PedidoException(`No se puede confirmar un pedido vacio (pedido ${ID})`);
        p.estado = 'CONFIRMADO';
        p.eventos.push('PedidoConfirmado');
        return ['Estado CONFIRMADO. Se acumula el evento `PedidoConfirmado`.', 'El evento queda guardado dentro del agregado: todavía no se ha publicado nada.'];
      },
      marcarComoPagado() {
        exigirEstado('CONFIRMADO', 'PAGADO');
        p.estado = 'PAGADO';
        p.eventos.push('PedidoPagado');
        return ['Estado PAGADO. Se acumula el evento `PedidoPagado`.', 'Cobrar es cosa del caso de uso y de la pasarela; el pedido solo registra que está pagado.'];
      },
      marcarComoEnviado() {
        exigirEstado('PAGADO', 'ENVIADO');
        p.estado = 'ENVIADO';
        return ['Estado ENVIADO.', 'No toda transición genera un evento: depende de lo que le interese al negocio.'];
      },
      cancelar() {
        if (p.estado === 'ENVIADO' || p.estado === 'CANCELADO') throw new TransicionDeEstadoInvalidaException(`El pedido ${ID} no puede pasar de ${p.estado} a CANCELADO`);
        p.estado = 'CANCELADO';
        p.eventos.push('PedidoCancelado');
        return ['Estado CANCELADO. Se acumula el evento `PedidoCancelado`.', 'Se puede cancelar desde BORRADOR, CONFIRMADO o PAGADO, pero no un pedido ENVIADO ni uno ya cancelado.'];
      },
      extraerEventos() {
        const n = p.eventos.length;
        const nombres = p.eventos.join(', ');
        p.eventos = [];
        return [n ? `Devuelve ${n} evento${n === 1 ? '' : 's'} (${nombres}) y vacía la lista.` : 'No había eventos pendientes.', 'Lo llama el servicio de aplicación después de guardar, y entrega los eventos al puerto `PublicadorDeEventos`. Así se publican una sola vez.'];
      },
    };

    const acciones = [
      ['anadirLinea(LIBRO-DDD, 1, 45,00 €)', () => metodos.anadirLinea('LIBRO-DDD', 1, 45, 'EUR')],
      ['anadirLinea(TAZA-JAVA, 2, 12,50 €)', () => metodos.anadirLinea('TAZA-JAVA', 2, 12.5, 'EUR')],
      ['anadirLinea(GUIA-NY, 1, 30,00 $)', () => metodos.anadirLinea('GUIA-NY', 1, 30, 'USD')],
      ['confirmar()', () => metodos.confirmar()],
      ['marcarComoPagado()', () => metodos.marcarComoPagado()],
      ['marcarComoEnviado()', () => metodos.marcarComoEnviado()],
      ['cancelar()', () => metodos.cancelar()],
      ['extraerEventos()', () => metodos.extraerEventos()],
    ];

    function ejecutar(llamada, fn) {
      try {
        const [mensaje, leccion] = fn();
        registro.unshift({ tipo: 'ok', llamada, mensaje, leccion });
      } catch (e) {
        const nombre = e instanceof TransicionDeEstadoInvalidaException ? 'TransicionDeEstadoInvalidaException' : 'PedidoException';
        registro.unshift({ tipo: 'error', llamada, mensaje: `${nombre}: ${e.message}`, leccion: 'Patrón Guard: el método valida, lanza la excepción de dominio y deja el estado como estaba. La regla vive en el agregado, no en el servicio.' });
      }
      pintar();
    }

    // Lo que no ofrece el agregado: se «llama» igual, para ver por qué no se puede.
    const prohibidas = [
      ['setEstado(PAGADO)', { mensaje: 'No compila: Pedido no tiene setters.', leccion: 'El estado solo cambia con métodos de negocio (`confirmar()`, `marcarComoPagado()`…), que son los que comprueban las reglas.' }],
      ['lineas().add(linea)', { mensaje: 'UnsupportedOperationException: lineas() devuelve una lista de solo lectura.', leccion: 'Si la colección se pudiera modificar desde fuera, cualquiera podría saltarse «solo se añaden líneas en BORRADOR».' }],
    ];
    // Los métodos, agrupados por intención: así se lee qué hace cada uno antes de pulsarlo.
    const GRUPOS = [
      ['Añadir líneas', acciones.slice(0, 3)],
      ['Ciclo de vida', acciones.slice(3, 7)],
      ['Eventos', acciones.slice(7)],
    ];

    // Izquierda, lo que haces (los métodos); derecha, lo que provoca: estado, la última llamada y el historial.
    const vista = h('div', { class: 'pedido-vivo' });
    cont.append(vista);

    function boton([llamada, fn]) {
      return h('button', { class: 'metodo', type: 'button', onclick: () => ejecutar('pedido.' + llamada, fn) }, llamada);
    }
    function botonProhibido([llamada, r]) {
      return h('button', { class: 'metodo prohibido', type: 'button', onclick: () => { registro.unshift({ tipo: 'error', llamada: 'pedido.' + llamada, ...r }); pintar(); } }, llamada);
    }

    function pintar() {
      const total = p.lineas.reduce((n, l) => n + l.cantidad * l.precio, 0);
      const moneda = p.lineas.length ? p.lineas[0].moneda : 'EUR';
      const [ultima, ...antes] = registro;
      vista.replaceChildren(
        h(
          'section',
          { class: 'pedido-metodos' },
          h('h3', null, 'Llama a un método'),
          h('p', { class: 'intro' }, 'El agregado ', h('code', null, 'Pedido'), ' tal como está en el código del curso. Intenta romper sus reglas: no podrás, y de eso se trata.'),
          GRUPOS.map(([titulo, lista]) => h('div', { class: 'grupo-metodos' }, h('h4', null, titulo), h('div', { class: 'metodos' }, lista.map(boton)))),
          h('div', { class: 'grupo-metodos' }, h('h4', null, 'Lo que el agregado no ofrece'), h('div', { class: 'metodos' }, prohibidas.map(botonProhibido)))
        ),
        h(
          'div',
          { class: 'pedido-efecto' },
          h(
            'section',
            { class: 'pedido-estado' },
            h('div', { class: 'pedido-cab' }, h('h3', null, 'Estado del agregado'), h('button', { class: 'boton secundario pequeno', type: 'button', onclick: () => { crear(); pintar(); } }, '↺ Pedido nuevo')),
            h(
              'div',
              { class: 'estados' },
              ESTADOS.map((e, i) => [i ? h('span', { class: 'estado-flecha', 'aria-hidden': 'true' }, '→') : null, h('span', { class: 'estado' + (p.estado === e ? ' actual' : '') }, e)]),
              h('span', { class: 'estado cancelado' + (p.estado === 'CANCELADO' ? ' actual' : '') }, 'CANCELADO')
            ),
            h(
              'table',
              { class: 'lineas-pedido' },
              h('thead', null, h('tr', null, h('th', null, 'Producto'), h('th', null, 'Cantidad'), h('th', null, 'Precio'), h('th', null, 'Subtotal'))),
              h(
                'tbody',
                null,
                p.lineas.length
                  ? p.lineas.map((l) => h('tr', null, h('td', null, h('code', null, l.producto)), h('td', null, l.cantidad), h('td', null, dinero(l.precio, l.moneda)), h('td', null, dinero(l.cantidad * l.precio, l.moneda))))
                  : h('tr', null, h('td', { colspan: 4, class: 'vacio' }, 'Sin líneas'))
              ),
              h('tfoot', null, h('tr', null, h('td', { colspan: 3 }, h('code', null, 'total()')), h('td', null, dinero(total, moneda))))
            ),
            h('p', { class: 'eventos' }, h('strong', null, 'Eventos pendientes de publicar: '), p.eventos.length ? p.eventos.map((e) => h('code', null, e)) : h('span', { class: 'vacio' }, 'ninguno'))
          ),
          // la última llamada, en grande: es lo que hay que leer después de cada clic
          h(
            'section',
            { class: 'pedido-ultima ' + ultima.tipo, 'aria-live': 'polite' },
            h('h3', null, ultima.tipo === 'error' ? 'Última llamada: rechazada' : 'Última llamada'),
            h('code', { class: 'ultima-llamada' }, ultima.llamada),
            H.texto('p', 'registro-mensaje', ultima.mensaje),
            H.texto('p', 'registro-leccion', ultima.leccion)
          ),
          antes.length
            ? h(
                'section',
                { class: 'pedido-registro' },
                h('h3', null, 'Antes'),
                h('ol', { class: 'registro' }, antes.slice(0, 40).map((r) => h('li', { class: r.tipo }, h('code', null, r.llamada), H.texto('p', 'registro-mensaje', r.mensaje))))
              )
            : null
        )
      );
      encajar(false);
    }

    // Lado a lado, las dos columnas se escalan lo justo para caber en la ventana (sin bajar del 75 %).
    // Para que no dé saltos al pulsar, mientras se usa la pestaña solo puede encoger; al cambiar el
    // tamaño de la ventana se recalcula. El historial («Antes») crece hacia abajo con la página.
    let zoomPedido = null;
    function encajar(desdeCero) {
      if (!LADO_A_LADO.matches) {
        vista.style.zoom = '';
        return;
      }
      if (desdeCero) zoomPedido = null;
      vista.style.zoom = zoomPedido || '';
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) * zoomDe(vista);
      const alto = (sel, extra = 0) => {
        const r = vista.querySelector(sel).getBoundingClientRect();
        return r.bottom + window.scrollY + extra;
      };
      const arriba = vista.getBoundingClientRect().top + window.scrollY;
      // la columna de la derecha se mide con hueco para una «última llamada» larga (unas 9 líneas)
      const fondo = Math.max(alto('.pedido-metodos'), alto('.pedido-estado', 9 * rem));
      const disponible = window.innerHeight - rem;
      if (fondo > disponible) {
        const actual = zoomPedido || 1;
        const z = Math.max(0.75, (actual * (disponible - arriba)) / (fondo - arriba));
        zoomPedido = Math.min(actual, z);
        vista.style.zoom = zoomPedido;
      }
    }
    crear();
    pintar();
    return vigilar(vista, () => encajar(true));
  }

  // ---------- vista ----------

  /** `sub` es la pestaña de la URL (#hexagono/recorridos); sin ella, la última que se abrió. */
  H.vistaHexagono = function (raiz, sub) {
    const X = H.explorador;
    const pestanas = [];
    if (X) pestanas.push(['Mapa', pestanaMapa, 'mapa'], ['Recorridos', pestanaRecorridos, 'recorridos'], ['Radio de impacto', pestanaImpacto, 'impacto']);
    pestanas.push(['Pedido en vivo', pestanaPedido, 'pedido']);
    let limpiar = null;
    const barra = h('div', { class: 'pestanas', role: 'tablist', 'aria-label': 'Vistas del laboratorio' });
    const cuerpo = h('div', { class: 'pestana-cuerpo', id: 'pestana-cuerpo', role: 'tabpanel' });
    // pestañas como manda el patrón: ← → Inicio Fin cambian de pestaña y solo la activa entra en el orden de Tab.
    // stopPropagation: que las flechas no muevan también los pasos de Recorridos
    barra.addEventListener('keydown', (ev) => {
      const n = pestanas.length;
      const i = recuerdo.pestana;
      const nueva = { ArrowRight: (i + 1) % n, ArrowLeft: (i - 1 + n) % n, Home: 0, End: n - 1 }[ev.key];
      if (nueva == null) return;
      ev.preventDefault();
      ev.stopPropagation();
      abrir(nueva, true);
    });
    cuerpoLab = cuerpo;
    // título y pestañas en una fila: lo que importa es el mapa, que empiece cuanto más arriba mejor
    raiz.append(h('header', { class: 'cabecera-vista cabecera-hex' }, h('div', null, h('p', { class: 'sobretitulo' }, 'Laboratorio'), h('h1', null, 'El hexágono, por dentro')), barra), cuerpo);

    function abrir(i, enfocar) {
      if (limpiar) limpiar();
      recuerdo.pestana = i;
      // la pestaña va en la URL sin crear otra entrada en el historial: «atrás» sale del laboratorio
      const hash = '#hexagono/' + pestanas[i][2];
      if (location.hash !== hash) history.replaceState(history.state, '', hash);
      barra.replaceChildren(...pestanas.map(([nombre], k) => h('button', { class: 'pestana' + (k === i ? ' activa' : ''), type: 'button', role: 'tab', id: 'pestana-' + k, 'aria-selected': String(k === i), 'aria-controls': 'pestana-cuerpo', tabindex: k === i ? '0' : '-1', onclick: () => abrir(k, true) }, nombre)));
      cuerpo.setAttribute('aria-labelledby', 'pestana-' + i);
      // las pestañas se acaban de repintar: la pulsada (o elegida con flechas) recupera el foco
      if (enfocar) barra.querySelector('[aria-selected="true"]').focus({ preventScroll: true });
      cuerpo.replaceChildren();
      aplicarDensidad();
      limpiar = pestanas[i][1](cuerpo, X) || null;
      // la entradilla fija de cada pestaña (la de Recorridos cambia con el flujo y se marca allí)
      const intro = cuerpo.querySelector('p.intro');
      if (intro && !intro.querySelector('.termino')) H.glosar(intro);
    }
    const pedida = pestanas.findIndex((p) => p[2] === sub);
    abrir(pedida >= 0 ? pedida : Math.min(recuerdo.pestana, pestanas.length - 1));
    return () => limpiar && limpiar();
  };
})();
