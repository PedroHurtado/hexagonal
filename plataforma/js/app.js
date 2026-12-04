// Vistas y navegación. Rutas (hash): inicio · dia-N · c-<idConcepto> · practica-N · repaso · examen · hexagono
(function () {
  'use strict';
  const H = window.H;
  const { h, s } = H;
  const raiz = document.getElementById('vista');
  let limpiar = null;

  /** Añade a la vista saltándose los huecos (append convertiría un null en el texto «null»). */
  const poner = (...piezas) => raiz.append(...piezas.flat(Infinity).filter((x) => x != null && x !== false));

  // ---------- piezas visuales ----------

  /** Mini-hexágono que señala dónde vive un concepto: dominio, aplicacion, entrada, salida, fuera o todo. */
  function miniHex(zona, clase) {
    const z = zona || 'todo';
    const on = (...zonas) => (zonas.includes(z) || z === 'todo' ? ' on' : '');
    return s(
      'svg',
      { viewBox: '0 0 100 100', class: 'minihex ' + (clase || ''), 'aria-hidden': 'true' },
      s('rect', { x: 2, y: 34, width: 11, height: 32, rx: 3, class: 'mh-infra' + on('entrada', 'fuera') }),
      s('rect', { x: 87, y: 34, width: 11, height: 32, rx: 3, class: 'mh-infra' + on('salida', 'fuera') }),
      s('polygon', { points: '20,50 35,14 65,14 80,50 65,86 35,86', class: 'mh-app' + on('aplicacion') }),
      s('polygon', { points: '36,50 43,34 57,34 64,50 57,66 43,66', class: 'mh-dom' + on('dominio') })
    );
  }

  const LUGAR = {
    dominio: 'Vive en el dominio',
    aplicacion: 'Vive en la aplicación',
    entrada: 'Vive en los adaptadores de entrada',
    salida: 'Vive en los adaptadores de salida',
    fuera: 'Vive en la infraestructura',
    todo: 'Afecta a todo el hexágono',
  };

  /** Día completo al 100 %: dominados los esenciales y también todos los de «Para profundizar». */
  const aFondo = (p) => p.total > 0 && p.dominados === p.total && p.extraDominados === p.extraTotal;

  function hexDia(d) {
    const p = H.progresoDia(d);
    const pct = p.total ? Math.round((p.dominados / p.total) * 100) : 0;
    const clase = aFondo(p) ? ' completo a-fondo' : pct === 100 ? ' completo' : '';
    return h('span', { class: 'hexdia' + clase, style: `--p:${pct}` }, h('span', null, d.dia));
  }

  /** Una fila de progreso: etiqueta, barra y «n de m». `clase` elige el color (ruta o profundizar). */
  function barra(etiqueta, hechos, total, clase) {
    const pct = total ? Math.round((hechos / total) * 100) : 0;
    return h(
      'div',
      { class: 'barra-progreso ' + (clase || '') },
      h('span', { class: 'barra-etiqueta' }, etiqueta),
      h('span', { class: 'barra-pista', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': String(total), 'aria-valuenow': String(hechos), 'aria-label': etiqueta }, h('span', { class: 'barra-relleno', style: `width:${pct}%` })),
      h('span', { class: 'barra-cuenta' }, `${hechos} de ${total}`)
    );
  }

  /** El progreso de un día en dos barras: la ruta (esenciales) y lo de profundizar. */
  function progresoDia(d, compacto) {
    const p = H.progresoDia(d);
    return h(
      'div',
      { class: 'progreso' + (compacto ? ' compacto' : '') },
      barra(compacto ? `Día ${d.dia} · esenciales` : 'Esenciales', p.dominados, p.total, 'ruta'),
      p.extraTotal ? barra('Profundizar', p.extraDominados, p.extraTotal, 'extra') : null
    );
  }

  function pildoraNivel(c) {
    const n = H.nivel(c);
    if (n !== 'practicando') return h('span', { class: 'nivel nivel-' + n }, H.ETIQUETA_NIVEL[n]);
    // Lo que importa es cuánto falta: «1 de 3 acertados», no un estado genérico.
    const a = H.aciertos(c);
    return h('span', { class: 'nivel nivel-' + n, title: `Domina el concepto acertando ${a.objetivo} ejercicios distintos` }, `${a.acertados} de ${a.objetivo} acertados`);
  }

  const sinMovimiento = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  /** Vuelve arriba cuando el contenido cambia sin cambiar de página (empezar a practicar, el resumen, releer). */
  const subir = () => window.scrollTo({ top: 0, behavior: sinMovimiento() ? 'auto' : 'smooth' });

  // El esquema de la portada. Al entrar se dibuja por capas (aplicación, dominio, adaptadores, flechas, puertos);
  // después, dos peticiones cruzan el hexágono sin parar: entran por un adaptador, el dominio late al recibirlas
  // y salen por el otro lado. La llamada va hacia fuera aunque las flechas de dependencia apunten hacia dentro.
  function heroe() {
    const caja = (x, y, t, lado) => s('g', { class: 'he-caja ' + lado }, s('rect', { x, y, width: 74, height: 30, rx: 6, class: 'he-infra' }), s('text', { x: x + 37, y: y + 19, class: 'he-txt' }, t));
    const flecha = (x1, y1, x2, y2) => s('line', { x1, y1, x2, y2, class: 'he-flecha', pathLength: 1, 'marker-end': 'url(#he-punta)' });
    // Una petición: un punto que recorre `d` en la primera mitad de un ciclo de 6 s y se queda un rato en el dominio.
    const peticion = (d, empieza) =>
      s(
        'g',
        { class: 'he-peticion', opacity: 0 },
        s('circle', { r: 9, class: 'he-peticion-halo' }),
        s('circle', { r: 4.5, class: 'he-peticion-punto' }),
        s('animateMotion', { path: d, dur: '6s', begin: empieza, repeatCount: 'indefinite', calcMode: 'linear', keyTimes: '0;0.2;0.3;0.5;1', keyPoints: '0;0.42;0.58;1;1' }),
        s('animate', { attributeName: 'opacity', dur: '6s', begin: empieza, repeatCount: 'indefinite', values: '0;1;1;0;0', keyTimes: '0;0.04;0.46;0.5;1' })
      );
    const vivo = !sinMovimiento();
    return s(
      'svg',
      { viewBox: '0 0 420 286', class: 'heroe-svg', role: 'img', 'aria-label': 'Esquema del hexágono: el dominio en el centro, la aplicación alrededor y los adaptadores fuera, con las dependencias apuntando hacia dentro' },
      s('defs', null, s('marker', { id: 'he-punta', viewBox: '0 0 10 10', refX: 8, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto' }, s('path', { d: 'M0,0 L10,5 L0,10 z', class: 'he-punta' }))),
      s('polygon', { points: '108,143 159,54 261,54 312,143 261,232 159,232', class: 'he-app', pathLength: 1 }),
      s(
        'polygon',
        { points: '160,150 185,107 235,107 260,150 235,193 185,193', class: 'he-dom' },
        // el dominio late cada vez que una petición llega (a 1,5 s de cada medio ciclo)
        vivo ? s('animate', { attributeName: 'stroke-width', dur: '3s', begin: '1.6s', repeatCount: 'indefinite', values: '2.5;2.5;6;2.5;2.5', keyTimes: '0;0.38;0.5;0.62;1' }) : null
      ),
      s('text', { x: 210, y: 84, class: 'he-txt he-txt-app' }, 'casos de uso'),
      s('text', { x: 210, y: 155, class: 'he-txt he-txt-dom' }, 'dominio'),
      s('text', { x: 210, y: 218, class: 'he-txt he-txt-app' }, 'puertos'),
      caja(8, 96, 'REST', 'izq'),
      caja(8, 160, 'tests', 'izq'),
      caja(338, 96, 'JPA', 'der'),
      caja(338, 160, 'pagos', 'der'),
      flecha(84, 111, 122, 122),
      flecha(84, 175, 122, 164),
      flecha(336, 111, 298, 122),
      flecha(336, 175, 298, 164),
      s('circle', { cx: 127, cy: 123, r: 5, class: 'he-puerto' }),
      s('circle', { cx: 127, cy: 163, r: 5, class: 'he-puerto' }),
      s('circle', { cx: 293, cy: 123, r: 5, class: 'he-puerto' }),
      s('circle', { cx: 293, cy: 163, r: 5, class: 'he-puerto' }),
      vivo ? peticion('M84,111 L127,123 L182,134 L238,134 L293,123 L336,111', '1.6s') : null,
      vivo ? peticion('M84,175 L127,163 L182,166 L238,166 L293,163 L336,175', '4.6s') : null,
      s('text', { x: 45, y: 82, class: 'he-rotulo' }, 'FUERA'),
      s('text', { x: 375, y: 82, class: 'he-rotulo' }, 'FUERA'),
      s('text', { x: 210, y: 268, class: 'he-pie' }, 'Las dependencias apuntan siempre hacia dentro')
    );
  }

  function leyenda() {
    const item = (fam, t) => h('span', { class: 'leyenda-item' }, h('i', { class: 'punto fam-' + fam }), t);
    return h('p', { class: 'leyenda', 'aria-label': 'Código de colores' }, item('dom', 'Dominio'), item('app', 'Aplicación'), item('infra', 'Adaptadores'), item('ext', 'Exterior'));
  }

  /** Una frase del material: mantra de un tema o cita con autor. */
  function cita(f, clase) {
    if (!f) return null;
    return h(
      'figure',
      { class: 'cita ' + (clase || '') },
      h('blockquote', null, H.texto('p', null, f.texto)),
      h('figcaption', null, f.autor ? f.autor : h('a', { href: '#dia-' + f.dia }, `Día ${f.dia} · ${f.tema.replace(/`/g, '')}`))
    );
  }

  // ---------- sesión de ejercicios ----------

  /**
   * Pasa una lista de ejercicios de uno en uno. opts: { alTerminar(resultados), verConcepto, sinRacha }.
   * `sinRacha` (repaso y falladas del simulacro): cuenta para el progreso, pero ni suma ni corta la racha, y no se enseña.
   */
  function sesion(cont, lista, opts) {
    const resultados = [];
    let i = 0;
    let actual = null;
    let resuelto = false;
    const caja = h('div', { class: 'sesion' });
    cont.append(caja);

    function alTeclear(ev) {
      // con el visor de ficheros abierto, el teclado es suyo
      if (ev.altKey || ev.ctrlKey || ev.metaKey || !actual || document.documentElement.classList.contains('visor-abierto')) return;
      // escribiendo en un campo, o en la chuleta o la pista del glosario, las teclas no son de la práctica
      if (ev.target.closest && ev.target.closest('input, textarea, select, .chuleta, .pista')) return;
      if (ev.key === 'Enter') {
        // Intro sobre un control al que se ha llegado con el teclado lo pulsa, como siempre;
        // si se llegó con el ratón (o no hay foco), Intro comprueba y pasa al siguiente.
        const t = ev.target;
        const control = t.closest && t.closest('button, a[href], [role="button"], summary');
        if (control && control !== botonComprobar && control !== botonSiguiente && control.matches(':focus-visible')) return;
        ev.preventDefault();
        if (resuelto) siguiente();
        else if (!actual.inmediato && actual.puedeComprobar()) comprobar();
      } else if (/^[1-9]$/.test(ev.key) && !resuelto && actual.tecla) {
        actual.tecla(Number(ev.key));
      }
    }
    document.addEventListener('keydown', alTeclear);

    let pie;
    let botonComprobar;
    let botonSiguiente;
    // Contador de racha en la cabecera: aparece desde 2 aciertos seguidos y late al crecer.
    const chip = h('span', { class: 'racha', 'aria-live': 'polite' });
    function pintarRacha(late) {
      const n = H.estado().racha || 0;
      chip.hidden = opts.sinRacha || n < 2;
      chip.title = `Mejor racha: ${H.estado().mejorRacha || 0}`;
      chip.replaceChildren(h('span', { class: 'racha-hex', 'aria-hidden': 'true' }), h('strong', null, n), ' seguidas');
      chip.classList.toggle('caliente', n >= 5);
      if (late && n >= 2) {
        chip.classList.remove('late');
        void chip.offsetWidth;
        chip.classList.add('late');
      }
    }

    function pintar() {
      const ej = lista[i];
      resuelto = false;
      const c = H.conceptos.get(ej.concepto);
      pie = h('div', { class: 'sesion-pie' });
      actual = H.montar(ej, { resolver: alResolver, cambio: () => botonComprobar && (botonComprobar.disabled = !actual.puedeComprobar()) });
      botonComprobar = null;
      botonSiguiente = null;
      if (!actual.inmediato) {
        botonComprobar = h('button', { class: 'boton', type: 'button', disabled: true, onclick: comprobar }, 'Comprobar');
        pie.append(botonComprobar);
      }
      caja.replaceChildren(
        h(
          'div',
          { class: 'sesion-cab' },
          h('span', { class: 'chip chip-tipo' }, H.NOMBRE_TIPO[ej.tipo]),
          opts.verConcepto && c ? h('span', { class: 'sesion-concepto' }, c.titulo) : null,
          chip,
          h('span', { class: 'sesion-puntos', 'aria-label': `Ejercicio ${i + 1} de ${lista.length}` }, lista.map((_, k) => h('i', { class: k < i ? (resultados[k].ok ? 'ok' : 'mal') : k === i ? 'ahora' : '' })))
        ),
        h('div', { class: 'sesion-cuerpo' }, actual.nodo),
        pie
      );
      pintarRacha(false);
    }

    function comprobar() {
      if (resuelto) return;
      alResolver(actual.corregir());
    }

    function alResolver(r) {
      if (resuelto) return;
      resuelto = true;
      const ej = lista[i];
      resultados.push({ ej, ok: r.ok });
      const c = H.conceptos.get(ej.concepto);
      const nivelAntes = c && H.nivel(c);
      H.registrar(ej.id, r.ok, { sinRacha: !!opts.sinRacha });
      const dominado = c && nivelAntes !== 'dominado' && H.nivel(c) === 'dominado';
      const ultimo = i === lista.length - 1;
      // el veredicto describe al botón: al llegarle el foco, el lector de pantalla lee si se acertó y por qué
      const idVeredicto = 'veredicto-' + i;
      const boton = (botonSiguiente = h('button', { class: 'boton', type: 'button', 'aria-describedby': idVeredicto, onclick: siguiente }, ultimo ? 'Ver resultado' : 'Siguiente'));
      H.marcarResultado(caja);
      pie.replaceChildren(
        h(
          'div',
          { class: 'veredicto ' + (r.ok ? 'ok' : 'mal'), id: idVeredicto, role: 'status' },
          h('p', { class: 'veredicto-titulo' }, h('span', { class: 'marca ' + (r.ok ? 'marca-ok' : 'marca-mal'), 'aria-hidden': 'true' }, r.ok ? '✓' : '✗'), r.ok ? 'Correcto' : 'No del todo', r.nota ? h('small', null, r.nota) : null),
          H.texto('p', 'veredicto-explicacion', ej.explicacion),
          !r.ok && opts.verConcepto && c ? h('a', { class: 'enlace', href: '#c-' + c.id }, 'Repasar el concepto: ' + c.titulo) : null
        ),
        boton
      );
      H.glosar(pie);
      H.glosar(caja.querySelector('.sesion-cuerpo'));
      boton.focus({ preventScroll: true });
      pie.scrollIntoView({ block: 'nearest', behavior: sinMovimiento() ? 'auto' : 'smooth' });
      celebrar(r.ok, dominado ? c : null);
    }

    // Ánimo al acertar: chispas que crecen con la racha y un aviso en los hitos o al dominar un concepto.
    function celebrar(ok, dominado) {
      pintarRacha(ok);
      if (!ok) return;
      const n = opts.sinRacha ? 0 : H.estado().racha || 0;
      const hito = opts.sinRacha ? null : H.hitoRacha();
      const marca = pie.querySelector('.veredicto .marca');
      // tras el desplazamiento suave, para lanzarlas desde donde queda la marca
      setTimeout(() => H.chispas(marca, dominado || (hito && hito.fuerte) ? 28 : hito ? 18 : 6 + Math.min(n, 8)), 60);
      if (dominado) H.aviso('Concepto dominado', dominado.titulo);
      else if (hito) H.aviso(hito.titulo, hito.sub);
    }

    function siguiente() {
      if (i < lista.length - 1) {
        i++;
        pintar();
        // el botón pulsado ya no existe: el foco va al enunciado nuevo, y Tab sigue por sus opciones
        H.enfocar(caja.querySelector('.ej-pregunta'));
        caja.scrollIntoView({ block: 'start', behavior: sinMovimiento() ? 'auto' : 'smooth' });
      } else {
        terminar();
        opts.alTerminar(resultados);
      }
    }

    function terminar() {
      document.removeEventListener('keydown', alTeclear);
      actual = null;
    }

    pintar();
    return terminar;
  }

  /**
   * Las acciones del final de una ronda. Si hubo fallos, la principal es repetirlos ahí mismo
   * (`repetir(lista)`), y el resto pasan a secundarias.
   */
  function accionesFinales(resultados, repetir, acciones) {
    const falladas = resultados.filter((r) => !r.ok).map((r) => r.ej);
    const resto = acciones.filter(Boolean);
    if (!falladas.length) return resto;
    resto.forEach((a) => a.classList.add('secundario'));
    const n = falladas.length;
    return [h('button', { class: 'boton', type: 'button', onclick: () => { repetir(falladas); subir(); } }, n === 1 ? 'Repetir la fallada' : `Repetir las ${n} falladas`), ...resto];
  }

  function resumen(resultados, acciones, { sinRacha = false } = {}) {
    const ok = resultados.filter((r) => r.ok).length;
    const fallos = resultados.filter((r) => !r.ok);
    const conceptos = [...new Set(fallos.map((r) => r.ej.concepto))].map((id) => H.conceptos.get(id)).filter(Boolean);
    const pleno = ok === resultados.length && ok >= 3;
    const racha = H.estado().racha || 0;
    const mejor = H.estado().mejorRacha || 0;
    const nota = h('strong', null, ok);
    // Ronda sin fallos: lluvia de hexágonos desde la nota, en cuanto el resumen está en pantalla.
    if (pleno) setTimeout(() => nota.isConnected && H.chispas(nota, 30), 120);
    return h(
      'div',
      { class: 'resumen' + (pleno ? ' pleno' : '') },
      h('p', { class: 'resumen-nota' }, nota, ' de ', resultados.length),
      h('p', { class: 'resumen-frase' }, ok === resultados.length ? (pleno ? 'Pleno: ' : 'Todo bien: ') + 'nada de esta ronda va al repaso.' : 'Los que has fallado te esperan en el Repaso.'),
      !sinRacha && racha >= 2 ? h('p', { class: 'resumen-racha' }, h('span', { class: 'racha-hex', 'aria-hidden': 'true' }), `Llevas ${racha} aciertos seguidos`, racha >= mejor ? ' · tu mejor racha' : ` · tu récord: ${mejor}`) : null,
      cita(H.fraseAlAzar([...new Set(resultados.map((r) => r.ej.dia))]), 'cita-resumen'),
      conceptos.length ? h('div', { class: 'resumen-repasar' }, h('h3', null, 'Para repasar'), h('ul', null, conceptos.map((c) => h('li', null, h('a', { href: '#c-' + c.id }, c.titulo))))) : null,
      h('div', { class: 'botonera' }, acciones)
    );
  }

  // ---------- inicio ----------

  /** El botón principal: una sola cosa que hacer ahora. */
  function botonEmpezar(c, verbo) {
    return h(
      'a',
      { class: 'empezar', href: '#c-' + c.id },
      h('span', { class: 'empezar-verbo' }, verbo),
      h('span', { class: 'empezar-que' }, h('small', null, `Día ${c.dia} · concepto ${H.dia(c.dia).esenciales.indexOf(c) + 1} de ${H.dia(c.dia).esenciales.length}`), h('strong', null, c.titulo)),
      h('span', { class: 'empezar-flecha', 'aria-hidden': 'true' }, '→')
    );
  }

  /** Los conceptos esenciales de un día como pasos numerados, con el siguiente marcado. */
  function pasosDia(d, sig) {
    return h(
      'ol',
      { class: 'pasos-ruta' },
      d.esenciales.map((c, k) => {
        const nivel = H.nivel(c);
        const aqui = c === sig;
        return h(
          'li',
          null,
          h(
            'a',
            { class: 'paso-ruta' + (aqui ? ' aqui' : '') + (nivel === 'dominado' ? ' hecho' : ''), href: '#c-' + c.id },
            h('span', { class: 'paso-ruta-num', 'aria-hidden': 'true' }, nivel === 'dominado' ? '✓' : k + 1),
            h('span', { class: 'paso-ruta-texto' }, h('strong', null, c.titulo), aqui ? H.texto('span', null, c.idea) : null),
            aqui ? h('span', { class: 'etiqueta-aqui' }, nivel === 'nuevo' ? 'Empieza aquí' : 'Sigue aquí') : nivel === 'practicando' || nivel === 'visto' ? pildoraNivel(c) : null
          )
        );
      })
    );
  }

  function progresoCurso() {
    const r = H.progresoCurso();
    return h(
      'section',
      { class: 'progreso progreso-curso', 'aria-label': 'Tu progreso en el curso' },
      h('p', { class: 'progreso-titulo' }, 'Tu progreso'),
      barra('Esenciales', r.dominados, r.total, 'ruta'),
      barra('Profundizar', r.extraDominados, r.extraTotal, 'extra'),
      h('p', { class: 'progreso-nota' }, `${r.hechos} de ${r.ejercicios} ejercicios hechos · ${r.acertados} acertados`)
    );
  }

  function vistaInicio() {
    if (!H.dias.length) {
      poner(h('div', { class: 'aviso-vacio' }, h('h1', null, 'Aún no hay contenido'), h('p', null, 'Genera los datos con ', h('code', null, 'node plataforma/tools/build.mjs'), ' y recarga la página.')));
      return;
    }
    const sig = H.siguienteConcepto();
    const pendientes = H.pendientes().length;
    const empezado = Object.keys(H.estado().ej).length > 0 || Object.keys(H.estado().vistos).length > 0;
    const diaActual = sig ? sig.dia : null;

    poner(
      h(
        'section',
        { class: 'portada' },
        h(
          'div',
          { class: 'portada-texto' },
          h('p', { class: 'sobretitulo' }, 'Arquitectura hexagonal · Java y Spring Boot'),
          h('h1', null, 'Dentro, el negocio. Fuera, la tecnología.'),
          h('p', { class: 'entradilla' }, 'El curso, concepto a concepto. Sin picar código.'),
          sig ? botonEmpezar(sig, empezado ? 'Continuar' : 'Empezar') : h('p', { class: 'empezar hecho' }, 'Has dominado todos los conceptos esenciales. Mantén el repaso al día.'),
          empezado ? progresoCurso() : null
        ),
        h('div', { class: 'portada-dibujo' }, heroe(), leyenda())
      ),
      h(
        'ol',
        { class: 'como', 'aria-label': 'Cómo funciona' },
        h('li', null, h('strong', null, 'Lee la tarjeta'), h('span', null, 'Un concepto, pieza a pieza. Un minuto.')),
        h('li', null, h('strong', null, 'Ponlo a prueba'), h('span', null, 'Tres ejercicios cortos para comprobar que lo has entendido.')),
        h('li', null, h('strong', null, 'Pasa al siguiente'), h('span', null, 'Lo que falles vuelve solo en el repaso.'))
      ),
      h(
        'section',
        null,
        h('h2', null, 'Tu ruta'),
        h(
          'ol',
          { class: 'dias' },
          H.dias.map((d) => {
            const pr = H.progresoDia(d);
            const fondo = aFondo(pr);
            // Lo de profundizar solo se cuenta cuando ya están los esenciales: antes distraería de la ruta.
            const faltaExtra = !fondo && pr.total > 0 && pr.dominados === pr.total;
            const cuenta = fondo
              ? h('span', { class: 'chip-a-fondo', title: 'Todo dominado: lo esencial y «Para profundizar»' }, '✓ 100 %')
              : h(
                  'span',
                  { class: 'dia-cuenta' },
                  `${pr.dominados}/${pr.total}`,
                  faltaExtra ? h('small', { class: 'dia-cuenta-extra', title: 'Conceptos de «Para profundizar» dominados' }, h('span', null, 'profundizar '), h('span', null, `${pr.extraDominados}/${pr.extraTotal}`)) : null
                );
            const cabecera = h('a', { class: 'dia' + (fondo ? ' a-fondo' : ''), href: '#dia-' + d.dia }, hexDia(d), h('span', { class: 'dia-texto' }, h('strong', null, d.titulo), H.texto('span', null, d.subtitulo)), cuenta);
            if (d.dia !== diaActual) return h('li', null, cabecera);
            return h('li', { class: 'dia-actual' }, cabecera, pasosDia(d, sig));
          })
        )
      ),
      h(
        'section',
        null,
        h('h2', null, 'Cuando quieras'),
        h(
          'div',
          { class: 'atajos' },
          h('a', { class: 'atajo', href: '#repaso' }, h('strong', null, 'Repaso'), h('span', null, pendientes ? `${pendientes} ejercicio${pendientes === 1 ? '' : 's'} fallado${pendientes === 1 ? '' : 's'} por repasar` : 'Aquí vuelven los que falles')),
          h('a', { class: 'atajo', href: '#examen' }, h('strong', null, 'Simulacro de examen'), h('span', null, '10 preguntas tipo test, como el último día')),
          h('a', { class: 'atajo', href: '#hexagono' }, h('strong', null, 'El hexágono, por dentro'), h('span', null, 'El código de referencia, pieza a pieza')),
          H.glosario.length ? h('a', { class: 'atajo', href: '#glosario' }, h('strong', null, 'Glosario'), h('span', null, `${H.glosario.length} términos técnicos en dos líneas`)) : null,
          H.solid ? h('a', { class: 'atajo', href: '#solid' }, h('strong', null, 'SOLID, de un vistazo'), h('span', null, 'Los cinco principios y dónde reaparecen en el hexágono')) : null
        )
      ),
      cita(H.fraseAlAzar(diaActual ? [diaActual] : null), 'cita-portada'),
      pieProgreso()
    );
  }

  /** Pie de la portada: dónde vive el progreso y cómo sacarlo a un fichero, traerlo de vuelta o borrarlo. */
  function pieProgreso() {
    const caja = h('p', { class: 'pie-progreso' });
    const sep = () => ' · ';
    const enlace = (texto, onclick, clase) => h('button', { class: 'enlace' + (clase ? ' ' + clase : ''), type: 'button', onclick }, texto);
    const selector = h('input', { type: 'file', accept: '.json,application/json', hidden: true });

    const normal = () =>
      caja.replaceChildren(
        'Tu progreso se guarda solo en este navegador. ',
        enlace('Exportar', exportar), sep(),
        enlace('Importar', () => { selector.value = ''; selector.click(); }), sep(),
        enlace('Borrar progreso', confirmarBorrar),
        selector
      );

    function exportar() {
      const datos = JSON.stringify(H.exportarProgreso(), null, 2);
      const url = URL.createObjectURL(new Blob([datos], { type: 'application/json' }));
      const a = h('a', { href: url, download: `cuaderno-hexagonal-progreso-${new Date().toISOString().slice(0, 10)}.json` });
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000); // con margen, para no cortar una descarga lenta
      caja.replaceChildren('Progreso exportado a un fichero .json: guárdalo donde quieras. ', enlace('Vale', normal));
    }

    selector.addEventListener('change', async () => {
      const f = selector.files && selector.files[0];
      if (!f) return;
      let leido;
      try {
        leido = H.leerProgreso(await f.text());
      } catch (e) {
        caja.replaceChildren(e.message + ' ', enlace('Vale', normal));
        return;
      }
      const cuando = leido.fecha ? ` del ${new Date(leido.fecha).toLocaleDateString('es-ES')}` : '';
      caja.replaceChildren(
        `¿Sustituir tu progreso por el del fichero${cuando} (${leido.hechos} ejercicios hechos, ${leido.leidos} conceptos leídos)? `,
        enlace('Sí, importar', () => {
          H.importarProgreso(leido);
          pintar();
          if (H.aviso) H.aviso('Progreso importado', `${leido.hechos} ejercicios y ${leido.leidos} conceptos`);
        }, 'peligro'),
        sep(),
        enlace('Cancelar', normal)
      );
    });

    // Borrar no tiene vuelta atrás: se confirma y se ofrece sacar antes una copia.
    const confirmarBorrar = () =>
      caja.replaceChildren(
        h('strong', null, '¿Borrar todo el progreso?'),
        ' No se puede deshacer, salvo que tengas una copia exportada. ',
        enlace('Exportar una copia antes', exportar),
        sep(),
        enlace('Sí, borrar todo', () => { H.borrarProgreso(); pintar(); if (H.aviso) H.aviso('Progreso borrado', 'Empiezas de cero'); }, 'peligro'),
        sep(),
        enlace('Cancelar', normal)
      );
    normal();
    return caja;
  }

  // ---------- día ----------

  function filaConcepto(c) {
    return h(
      'li',
      null,
      h('a', { class: 'concepto-fila', href: '#c-' + c.id }, miniHex(c.zona), h('span', { class: 'concepto-fila-texto' }, h('strong', null, c.titulo), H.texto('span', null, c.idea)), pildoraNivel(c))
    );
  }

  function vistaDia(n) {
    const d = H.dia(n);
    if (!d) return noExiste();
    const p = H.progresoDia(d);
    const sig = d.esenciales.find((c) => H.nivel(c) !== 'dominado') || null;
    const empezado = d.esenciales.some((c) => H.nivel(c) !== 'nuevo');
    poner(
      h('a', { class: 'volver', href: '#inicio' }, '← Tu ruta'),
      h('header', { class: 'cabecera-vista cabecera-dia' }, hexDia(d), h('div', null, h('p', { class: 'sobretitulo' }, `Día ${d.dia}`), h('h1', null, d.titulo), H.texto('p', 'entradilla', d.subtitulo), progresoDia(d))),
      sig
        ? botonEmpezar(sig, empezado ? 'Continuar' : 'Empezar')
        : aFondo(p)
          ? h('p', { class: 'empezar hecho a-fondo' }, '✓ Día completo al 100 %: lo esencial y todo lo de «Para profundizar». El simulacro de examen te dirá si se queda.')
          : h('p', { class: 'empezar hecho' }, `Lo esencial está dominado. Para completar el día al 100 %, te ${p.extraTotal - p.extraDominados === 1 ? 'queda 1 concepto' : `quedan ${p.extraTotal - p.extraDominados} conceptos`} de «Para profundizar», abajo.`),
      h('h2', null, 'Lo esencial, en orden'),
      pasosDia(d, sig),
      d.extra.length ? plegableProfundizar(d, p) : null,
      h('div', { class: 'botonera' }, h('a', { class: 'boton secundario', href: '#practica-' + d.dia }, 'Práctica mezclada del día')),
      frasesDia(d)
    );
  }

  /** «Para profundizar»: sigue abierto si lo dejaste así, o si vuelves de uno de sus conceptos. */
  function plegableProfundizar(d, p) {
    const vieneDeUno = d.extra.some((c) => recuerdo.anterior === 'c-' + c.id);
    const det = h(
      'details',
      { class: 'profundizar', open: recuerdo.profundizar.has(d.dia) || vieneDeUno },
      h('summary', null, `Para profundizar · ${p.extraDominados} de ${p.extraTotal} dominados`),
      h('ol', { class: 'conceptos' }, d.extra.map(filaConcepto))
    );
    det.addEventListener('toggle', () => (det.open ? recuerdo.profundizar.add(d.dia) : recuerdo.profundizar.delete(d.dia)));
    return det;
  }

  /** Los mantras de cada tema del día: el día entero en media docena de frases. */
  function frasesDia(d) {
    const norm = (t) => t.toLowerCase().replace(/[^a-záéíóúñ]/g, '').slice(0, 40);
    const lista = H.mantrasDia(d.dia).filter((f) => norm(f.texto) !== norm(d.mantra));
    if (!lista.length) return null;
    return h('section', null, h('h2', null, 'El día en frases'), h('ul', { class: 'frases-dia' }, lista.map((f) => h('li', null, H.texto('p', null, f.texto), h('small', null, f.tema.replace(/`/g, ''))))));
  }

  // ---------- concepto: leer y ponerlo a prueba ----------

  function vistaConcepto(id) {
    const c = H.conceptos.get(id);
    if (!c) return noExiste();
    const d = H.dia(c.dia);
    const orden = [...d.esenciales, ...d.extra];
    const pos = orden.indexOf(c);
    const sig = orden[pos + 1] || null;
    let terminarSesion = null;
    // La primera vez la tarjeta se construye pieza a pieza; al releer se muestra entera.
    let pasoAPaso = !H.estado().vistos[c.id];

    const cuerpo = h('div');
    const cabecera = h('div', { class: 'cabecera-leccion' });
    // si se llega desde el examen o el repaso (el enlace «Concepto: …» de una corrección), se vuelve allí
    const deVuelta = { examen: 'Volver al examen', repaso: 'Volver al repaso' }[(recuerdo.anterior || '').split('/')[0]];
    const volver = deVuelta ? h('a', { class: 'volver', href: '#' + recuerdo.anterior }, '← ' + deVuelta) : h('a', { class: 'volver', href: '#dia-' + d.dia }, `← Día ${d.dia} · ${d.titulo}`);
    const pintarCabecera = () => cabecera.replaceChildren(volver, progresoDia(d, true));
    pintarCabecera();
    poner(cabecera, cuerpo);

    function leer() {
      const claves = h('ul', { class: 'leccion-detalle' });
      const extras = h('div', { class: 'leccion-extras' });
      const pie = h('div', { class: 'leccion-pie' });
      // Cada pieza se añade a la tarjeta cuando le toca y devuelve el elemento recién puesto.
      const poner = (donde, el) => { donde.append(el); H.glosar(el); return el; };
      const piezas = [
        ...c.detalle.map((t) => () => poner(claves, H.texto('li', null, t))),
        c.ejemplo ? () => poner(extras, h('figure', { class: 'leccion-ejemplo' }, h('figcaption', null, c.ejemplo.titulo), H.bloqueCodigo(c.ejemplo.codigo, c.ejemplo.lenguaje))) : null,
        c.trampa ? () => poner(extras, h('aside', { class: 'trampa' }, h('h3', null, 'Trampa'), H.texto('p', null, c.trampa))) : null,
        c.mantra ? () => poner(extras, h('blockquote', { class: 'mantra' }, H.texto('span', null, c.mantra))) : null,
      ].filter(Boolean);
      // si ya se había avanzado en la tarjeta y se salió a otra pantalla, se sigue donde se dejó
      let puestas = 0;

      function cerrar() {
        pasoAPaso = false;
        recuerdo.piezas.delete(c.id);
        H.marcarVisto(c.id);
        pie.replaceChildren(
          // el material se abre en el visor de la web; si no está empaquetado, el .md tal cual
          h('p', { class: 'fuente' }, 'Más en ', H.existeFichero && H.existeFichero(c.fuente) ? h('a', { href: '#', class: 'ref-fichero', 'data-ruta': c.fuente }, c.fuente) : h('a', { href: '../' + c.fuente, target: '_blank', rel: 'noopener' }, c.fuente), H.solidDeConcepto && H.solidDeConcepto(c.id) ? [' · ', h('a', { href: '#solid' }, 'SOLID, de un vistazo')] : null),
          h(
            'div',
            { class: 'botonera' },
            h('button', { class: 'boton grande', type: 'button', disabled: !c.ejercicios.length, onclick: practicar }, 'Ponlo a prueba'),
            h('span', { class: 'nota-suave' }, c.ejercicios.length ? `${Math.min(3, c.ejercicios.length)} ejercicios, un par de minutos` : 'Este concepto aún no tiene ejercicios')
          )
        );
      }

      function seguir() {
        const el = piezas[puestas++]();
        el.classList.add('entra');
        recuerdo.piezas.set(c.id, puestas);
        if (puestas >= piezas.length) cerrar();
        else pintarPie();
        el.scrollIntoView({ block: 'center', behavior: sinMovimiento() ? 'auto' : 'smooth' });
      }

      function pintarPie() {
        pie.replaceChildren(
          h(
            'div',
            { class: 'botonera' },
            h('button', { class: 'boton grande', type: 'button', onclick: seguir }, 'Seguir'),
            h('span', { class: 'sesion-puntos', 'aria-label': `Parte ${puestas + 1} de ${piezas.length + 1}` }, [0, ...piezas].map((_, k) => h('i', { class: k <= puestas ? 'ok' : '' }))),
            h('button', { class: 'enlace', type: 'button', onclick: () => { while (puestas < piezas.length) piezas[puestas++](); cerrar(); } }, 'Verlo todo')
          )
        );
      }

      cuerpo.replaceChildren(
        h(
          'article',
          { class: 'leccion' },
          // la figura flota a la derecha y el texto la rodea: la idea empieza justo bajo el título
          h('figure', { class: 'leccion-lugar' }, miniHex(c.zona), h('figcaption', null, LUGAR[c.zona || 'todo'])),
          h(
            'header',
            { class: 'leccion-cab' },
            h('div', null, h('p', { class: 'sobretitulo' }, c.esencial === true ? `Concepto ${pos + 1} de ${d.esenciales.length}` : `Para profundizar · ${d.extra.indexOf(c) + 1} de ${d.extra.length}`, c.enClase ? h('span', { class: 'chip chip-clase' }, 'Recalcado en clase') : null), h('h1', null, c.titulo))
          ),
          H.texto('p', 'leccion-idea', c.idea),
          claves,
          extras,
          pie
        )
      );
      H.glosar(cuerpo.querySelector('.leccion-idea'));
      if (pasoAPaso && piezas.length) {
        const hechas = Math.min(recuerdo.piezas.get(c.id) || 0, piezas.length - 1);
        while (puestas < hechas) piezas[puestas++]();
        pintarPie();
      } else {
        while (puestas < piezas.length) piezas[puestas++]();
        cerrar();
      }
    }

    /**
     * Los botones al acabar una ronda. Sin dominar, lo primero es otra ronda. Dominado, seguir: al
     * siguiente concepto; tras el último, al día siguiente si este ya está entero, o de vuelta al día.
     */
    function accionesConcepto(dominado) {
      const otraRonda = (clase) => h('button', { class: clase, type: 'button', onclick: () => practicar() }, 'Otra ronda');
      const volverDia = (clase) => h('a', { class: clase, href: '#dia-' + d.dia }, 'Volver al día');
      const siguiente = (clase) => h('a', { class: clase, href: '#c-' + sig.id }, 'Siguiente concepto →');
      if (!dominado) return [otraRonda('boton'), sig ? siguiente('boton secundario') : null, volverDia('boton secundario')];
      if (sig) return [siguiente('boton'), otraRonda('boton secundario'), volverDia('boton secundario')];
      const diaEntero = orden.every((x) => H.nivel(x) === 'dominado');
      const manana = H.dia(d.dia + 1);
      if (diaEntero && manana) return [h('a', { class: 'boton', href: '#dia-' + manana.dia }, `Empezar el día ${manana.dia} →`), otraRonda('boton secundario'), volverDia('boton secundario')];
      return [volverDia('boton'), otraRonda('boton secundario')];
    }

    /** Una ronda de ejercicios del concepto; con `repetir` (una lista), solo esos: las falladas. */
    function practicar(repetir) {
      const lista = Array.isArray(repetir) ? repetir : H.elegir(c.ejercicios, 3);
      const zona = h('div');
      cuerpo.replaceChildren(
        h('header', { class: 'practica-cab' }, miniHex(c.zona), h('div', null, h('p', { class: 'sobretitulo' }, 'Poniendo a prueba'), h('h1', null, c.titulo)), h('button', { class: 'enlace', type: 'button', onclick: () => { if (terminarSesion) terminarSesion(); leer(); subir(); } }, 'Releer la tarjeta')),
        zona
      );
      subir();
      terminarSesion = sesion(zona, lista, {
        alTerminar(resultados) {
          terminarSesion = null;
          pintarCabecera();
          const nivel = H.nivel(c);
          cuerpo.replaceChildren(
            h('header', { class: 'practica-cab' }, miniHex(c.zona), h('div', null, h('p', { class: 'sobretitulo' }, nivel === 'dominado' ? 'Concepto dominado' : (() => { const a = H.aciertos(c); const f = a.objetivo - a.acertados; return `${a.acertados} de ${a.objetivo} acertados · te falta${f === 1 ? '' : 'n'} ${f} para dominarlo`; })()), h('h1', null, c.titulo))),
            resumen(
              resultados,
              accionesFinales(resultados, practicar, accionesConcepto(nivel === 'dominado'))
            )
          );
          subir();
        },
      });
    }

    leer();
    return () => terminarSesion && terminarSesion();
  }

  // ---------- práctica mezclada y repaso ----------

  function vistaLista(titulo, sobretitulo, elegirLista, vacio, volver, { sinRacha = false } = {}) {
    let terminarSesion = null;
    const cuerpo = h('div');
    poner(h('a', { class: 'volver', href: volver[0] }, volver[1]), h('header', { class: 'cabecera-vista' }, h('p', { class: 'sobretitulo' }, sobretitulo), h('h1', null, titulo)), cuerpo);

    /** Una ronda nueva; con `repetir` (una lista), solo esos ejercicios: las falladas de la anterior. */
    function empezar(repetir) {
      const lista = Array.isArray(repetir) ? repetir : elegirLista();
      if (!lista.length) {
        cuerpo.replaceChildren(vacio());
        return;
      }
      cuerpo.replaceChildren();
      terminarSesion = sesion(cuerpo, lista, {
        verConcepto: true,
        sinRacha,
        alTerminar(resultados) {
          terminarSesion = null;
          cuerpo.replaceChildren(resumen(resultados, accionesFinales(resultados, empezar, [h('button', { class: 'boton', type: 'button', onclick: () => { empezar(); subir(); } }, 'Otra ronda'), h('a', { class: 'boton secundario', href: volver[0] }, 'Volver')]), { sinRacha }));
          subir();
        },
      });
    }
    empezar();
    return () => terminarSesion && terminarSesion();
  }

  function vistaPractica(n) {
    const d = H.dia(n);
    if (!d) return noExiste();
    return vistaLista(d.titulo, `Día ${d.dia} · práctica mezclada`, () => H.elegir(d.ejercicios, 8), () => h('p', null, 'Este día aún no tiene ejercicios.'), ['#dia-' + d.dia, `← Día ${d.dia}`]);
  }

  function vistaRepaso() {
    return vistaLista(
      'Repaso',
      'Lo que has fallado',
      () => H.pendientes().slice(0, 10),
      () =>
        h(
          'div',
          { class: 'aviso-vacio' },
          h('p', null, 'No tienes nada pendiente. Aquí aparecen los ejercicios que fallas; en cuanto aciertas uno, sale del repaso.'),
          h('div', { class: 'botonera' }, h('a', { class: 'boton', href: '#inicio' }, 'Seguir con los conceptos'))
        ),
      ['#inicio', '← Inicio'],
      { sinRacha: true }
    );
  }

  // ---------- simulacro de examen ----------

  /** `sub`: la fecha de un simulacro ya hecho, para abrir su revisión (#examen/<fecha>). */
  function vistaExamen(sub) {
    const conExamen = H.dias.filter((d) => d.ejercicios.some((e) => e.tipo === 'test' && e.examen));
    // De entrada, solo los días completados (todos sus esenciales dominados); el resto se añade a mano.
    const completado = (d) => { const p = H.progresoDia(d); return p.total > 0 && p.dominados === p.total; };
    const completados = conExamen.filter(completado);
    // si ya elegiste días en esta sesión, se respetan
    const elegidos = recuerdo.diasExamen || new Set(completados.map((d) => d.dia));
    const cuerpo = h('div');
    let reloj = null;
    let terminarSesion = null;
    poner(h('a', { class: 'volver', href: '#inicio' }, '← Inicio'), h('header', { class: 'cabecera-vista' }, h('p', { class: 'sobretitulo' }, 'Como el último día'), h('h1', null, 'Simulacro de examen')), cuerpo);

    // De entrada entra también «Para profundizar»; se puede quitar para quedarse con lo esencial.
    const deProfundizar = new Set(H.dias.flatMap((d) => d.extra.map((c) => c.id)));
    const conProfundizar = () => recuerdo.examenProfundizar !== false;

    function banco() {
      return H.dias.filter((d) => elegidos.has(d.dia)).flatMap((d) => d.ejercicios.filter((e) => e.tipo === 'test' && e.examen && (conProfundizar() || !deProfundizar.has(e.concepto))));
    }

    /**
     * Las 10 del simulacro: primero las que nunca han salido en uno, luego las que salieron hace más tiempo.
     * Las preguntas con el mismo `tema` se parecen demasiado: solo entra una, salvo que no haya de dónde elegir.
     */
    function elegirPreguntas() {
      const ultima = new Map();
      H.estado().examenes.forEach((x, i) => (x.ids || []).forEach((id) => ultima.set(id, i)));
      const cuando = (e) => (ultima.has(e.id) ? ultima.get(e.id) : -1);
      const ordenadas = H.barajar(banco()).sort((a, b) => cuando(a) - cuando(b));
      const elegidas = [];
      const temas = new Set();
      for (const e of ordenadas) {
        if (elegidas.length === 10) break;
        const t = e.tema || e.id;
        if (!temas.has(t)) (temas.add(t), elegidas.push(e));
      }
      for (const e of ordenadas) if (elegidas.length < 10 && !elegidas.includes(e)) elegidas.push(e);
      return H.barajar(elegidas);
    }

    const fechaDe = (x) => new Date(x.fecha).toLocaleDateString('es-ES', { day: 'numeric', month: 'long' });
    const diasDe = (x) => {
      const ds = [...(x.dias || [])].sort((a, b) => a - b);
      return !ds.length ? '' : ds.length === 1 ? `día ${ds[0]}` : `días ${ds.slice(0, -1).join(', ')} y ${ds.at(-1)}`;
    };
    const minutos = (seg) => `${Math.floor(seg / 60)}:${String(seg % 60).padStart(2, '0')}`;

    function configurar() {
      recuerdo.examenPantalla = null;
      const historial = H.estado().examenes.slice(-10).reverse();
      const enJuego = banco().length;
      const n = Math.min(10, enJuego);
      const extra = conProfundizar();
      cuerpo.replaceChildren(
        h('p', { class: 'entradilla' }, '10 preguntas tipo test de los días que elijas. No verás si aciertas hasta entregar.'),
        h('h2', null, 'Días que entran'),
        h('p', { class: 'nota-suave' }, completados.length ? 'Marcados, los días que has completado. Pulsa cualquiera para añadirlo o quitarlo.' : 'Aún no has completado ningún día: elige los que quieras repasar.'),
        h(
          'div',
          { class: 'fichas-selector' },
          conExamen.map((d) =>
            h(
              'button',
              { class: 'ficha' + (elegidos.has(d.dia) ? ' elegida' : ''), type: 'button', 'aria-pressed': String(elegidos.has(d.dia)), title: completado(d) ? 'Día completado' : null, onclick: () => { if (elegidos.has(d.dia)) elegidos.delete(d.dia); else elegidos.add(d.dia); recuerdo.diasExamen = elegidos; configurar(); } },
              `Día ${d.dia} · ${d.titulo}`,
              completado(d) ? h('span', { class: 'ficha-hecho', 'aria-label': 'completado' }, '✓') : null
            )
          )
        ),
        h('p', { class: 'nota-suave' }, (extra ? 'Entra lo esencial de esos días y también lo de «Para profundizar».' : 'Entra solo lo esencial de esos días, lo que cuenta para completarlos.') + (enJuego ? ` ${enJuego} preguntas en juego; no se repiten hasta que salgan todas.` : '')),
        h('div', { class: 'fichas-selector' }, h('button', { class: 'ficha' + (extra ? ' elegida' : ''), type: 'button', 'aria-pressed': String(extra), onclick: () => { recuerdo.examenProfundizar = !extra; configurar(); } }, 'Incluir «Para profundizar»')),
        h('div', { class: 'botonera' }, h('button', { class: 'boton grande', type: 'button', disabled: n === 0, onclick: () => empezar() }, n ? `Empezar (${n} preguntas)` : 'Elige al menos un día')),
        h(
          'div',
          { class: 'historial', hidden: historial.length === 0 },
          h('h2', null, 'Tus últimos simulacros'),
          h(
            'ul',
            null,
            historial.map((x) => {
              const ejs = (x.ids || []).map((id) => H.ejercicios.get(id)).filter(Boolean);
              return h(
                'li',
                null,
                h('span', { class: 'historial-dato' }, h('strong', null, `${x.aciertos}/${x.total}`), ` · ${fechaDe(x)}`, diasDe(x) ? ` · ${diasDe(x)}` : ''),
                // los simulacros antiguos no guardaban sus preguntas: ni se revisan ni se repiten
                ejs.length
                  ? h('span', { class: 'historial-acciones' }, h('a', { class: 'enlace', href: '#examen/' + x.fecha }, 'Ver respuestas'), h('button', { class: 'enlace', type: 'button', onclick: () => empezar(ejs, x.dias) }, 'Repetir'))
                  : null
              );
            })
          )
        )
      );
    }

    /** Lo que se ve al corregir: la pregunta, la respuesta dada (si se sabe), la buena y la explicación. */
    function revision(items) {
      const lista = h(
        'ol',
        { class: 'revision' },
        items.map(({ ej, tuya, sabida }) => {
          const ok = sabida && tuya != null && tuya.correcta === true;
          const buena = ej.opciones.find((o) => o.correcta);
          const c = H.conceptos.get(ej.concepto);
          return h(
            'li',
            { class: !sabida ? 'sin-dato' : ok ? 'ok' : 'mal' },
            H.texto('p', 'revision-pregunta', ej.pregunta),
            ej.codigo ? H.bloqueCodigo(ej.codigo, ej.lenguaje) : null,
            sabida && !ok ? h('p', { class: 'revision-tuya' }, h('span', { class: 'marca marca-mal', 'aria-hidden': 'true' }, '✗'), h('span', { class: 'solo-lector' }, 'Tu respuesta, incorrecta: '), tuya == null ? 'Sin responder' : H.texto('span', null, tuya.texto)) : null,
            sabida && !ok && tuya != null ? H.texto('p', 'porque', tuya.porque) : null,
            h('p', { class: 'revision-buena' }, h('span', { class: 'marca marca-ok', 'aria-hidden': 'true' }, '✓'), h('span', { class: 'solo-lector' }, 'Respuesta correcta: '), H.texto('span', null, buena.texto)),
            H.texto('p', 'veredicto-explicacion', ej.explicacion),
            c ? h('a', { class: 'enlace', href: '#c-' + c.id }, 'Concepto: ' + c.titulo) : null
          );
        })
      );
      return lista;
    }

    /**
     * Un simulacro ya hecho, en modo lectura, con la opción de repetirlo con las mismas preguntas.
     * Queda apuntado en `recuerdo` para reabrirlo al volver de un concepto; `restaurar` no sube la página,
     * porque al volver se recupera el scroll que había.
     */
    function verExamen(x, restaurar) {
      recuerdo.examenPantalla = x.fecha;
      const sabida = Array.isArray(x.respuestas);
      const items = x.ids
        .map((id, k) => {
          const ej = H.ejercicios.get(id);
          if (!ej) return null;
          const r = sabida ? x.respuestas[k] : null;
          return { ej, tuya: r == null ? null : ej.opciones[r] || null, sabida };
        })
        .filter(Boolean);
      const falladas = items.filter((it) => it.sabida && it.tuya != null && it.tuya.correcta !== true).map((it) => it.ej);
      const frase = [`Del ${fechaDe(x)}`, diasDe(x) ? `, ${diasDe(x)}` : '', x.segundos != null ? `. Tiempo: ${minutos(x.segundos)}.` : '.'].join('');
      cuerpo.replaceChildren(
        h(
          'div',
          { class: 'resumen' },
          h('p', { class: 'resumen-nota' }, h('strong', null, x.aciertos), ' de ', x.total),
          h('p', { class: 'resumen-frase' }, frase, sabida ? '' : ' Este simulacro es de antes de que se guardaran las respuestas: ves las preguntas con la buena.'),
          h(
            'div',
            { class: 'botonera' },
            h('button', { class: 'boton', type: 'button', onclick: () => empezar(items.map((it) => it.ej), x.dias) }, 'Repetir este examen'),
            falladas.length ? h('button', { class: 'boton secundario', type: 'button', onclick: () => repasar(falladas) }, falladas.length === 1 ? 'Repasar la fallada' : `Repasar las ${falladas.length} falladas`) : null,
            h('button', { class: 'boton secundario', type: 'button', onclick: volverAPortada }, 'Volver')
          )
        ),
        h('h2', null, 'Revisión'),
        revision(items)
      );
      H.glosar(cuerpo.querySelector('.revision'));
      if (!restaurar) subir();
    }

    /** Desde la revisión, «Volver» deshace el paso (atrás) en vez de apilar otra entrada en el historial. */
    function volverAPortada() {
      if (!sub) return configurar(), subir();
      if (recuerdo.pila[recuerdo.pila.length - 2] === 'examen') history.back();
      else location.hash = '#examen';
    }

    /** Repetir o repasar desde una revisión es un simulacro nuevo: la dirección vuelve a #examen, sin otra entrada. */
    function enPortada() {
      if (!sub) return;
      sub = null;
      history.replaceState(history.state, '', '#examen');
      recuerdo.pila[recuerdo.pila.length - 1] = 'examen';
      if (H.chuletaEn) H.chuletaEn('examen');
    }

    /** `lista` y `dias` repiten un simulacro ya hecho; sin ellos, se eligen preguntas nuevas de los días marcados. */
    function empezar(lista, dias) {
      enPortada();
      recuerdo.examenPantalla = null;
      const preguntas = (lista ? H.barajar(lista) : elegirPreguntas()).map((ej) => ({ ej, ops: H.barajar(ej.opciones), elegida: null }));
      const diasExamen = dias || [...elegidos];
      let i = 0;
      const inicio = Date.now();
      const crono = h('span', { class: 'crono' }, '0:00');
      reloj = setInterval(() => {
        const seg = Math.floor((Date.now() - inicio) / 1000);
        crono.textContent = `${Math.floor(seg / 60)}:${String(seg % 60).padStart(2, '0')}`;
      }, 1000);

      // foco: 'op-N' devuelve el foco a esa opción; 'pregunta', al enunciado. Al repintar, el botón pulsado desaparece.
      function pintarPregunta(foco) {
        const q = preguntas[i];
        const sinResponder = preguntas.filter((x) => x.elegida == null).length;
        cuerpo.replaceChildren(
          h(
            'div',
            { class: 'sesion' },
            h('div', { class: 'sesion-cab' }, h('span', { class: 'chip chip-tipo' }, `Pregunta ${i + 1} de ${preguntas.length}`), crono, h('span', { class: 'sesion-puntos' }, preguntas.map((x, k) => h('i', { class: k === i ? 'ahora' : x.elegida != null ? 'hecha' : '' })))),
            h(
              'div',
              { class: 'sesion-cuerpo' },
              H.texto('p', 'ej-pregunta', q.ej.pregunta),
              q.ej.codigo ? H.bloqueCodigo(q.ej.codigo, q.ej.lenguaje) : null,
              h('div', { class: 'opciones' }, q.ops.map((o, k) => h('button', { class: 'opcion' + (q.elegida === k ? ' marcada' : ''), type: 'button', 'aria-pressed': String(q.elegida === k), 'data-foco': 'op-' + k, onclick: () => { q.elegida = k; pintarPregunta('op-' + k); } }, h('span', { class: 'tecla', 'aria-hidden': 'true' }, 'ABCD'[k]), h('span', { class: 'opcion-cuerpo' }, H.texto('span', 'opcion-texto', o.texto)))))
            ),
            h(
              'div',
              { class: 'sesion-pie' },
              h('div', { class: 'botonera' }, h('button', { class: 'boton secundario', type: 'button', disabled: i === 0, onclick: () => { i--; pintarPregunta('pregunta'); } }, '← Anterior'), i < preguntas.length - 1 ? h('button', { class: 'boton', type: 'button', onclick: () => { i++; pintarPregunta('pregunta'); } }, 'Siguiente →') : null, h('button', { class: 'boton' + (i < preguntas.length - 1 ? ' secundario' : ''), type: 'button', onclick: entregar }, 'Entregar')),
              sinResponder ? h('span', { class: 'nota-suave' }, `${sinResponder} sin responder`) : null
            )
          )
        );
        if (foco === 'pregunta') H.enfocar(cuerpo.querySelector('.ej-pregunta'));
        else if (foco) cuerpo.querySelector(`[data-foco="${foco}"]`)?.focus({ preventScroll: true });
      }

      function entregar() {
        clearInterval(reloj);
        reloj = null;
        let aciertos = 0;
        for (const q of preguntas) {
          q.ok = q.elegida != null && q.ops[q.elegida].correcta === true;
          if (q.ok) aciertos++;
          // en blanco cuenta para la nota, pero no es un error: no se registra ni va al repaso
          if (q.elegida != null) H.registrar(q.ej.id, q.ok, { sinRacha: true });
        }
        // la respuesta se guarda por su posición en el ejercicio, no en el orden barajado de la pantalla
        const respuestas = preguntas.map((q) => (q.elegida == null ? null : q.ej.opciones.indexOf(q.ops[q.elegida])));
        H.registrarExamen(aciertos, preguntas.length, diasExamen, preguntas.map((q) => q.ej.id), respuestas, Math.floor((Date.now() - inicio) / 1000));
        recuerdo.examenPantalla = H.estado().examenes.at(-1).fecha;
        const falladas = preguntas.filter((q) => q.elegida != null && !q.ok).map((q) => q.ej);
        const blancas = preguntas.filter((q) => q.elegida == null).length;
        const n = falladas.length;
        const frase = [
          `Tiempo: ${crono.textContent}.`,
          n ? (n === 1 ? 'La fallada pasa a tu repaso.' : 'Las falladas pasan a tu repaso.') : null,
          blancas ? (blancas === 1 ? 'La que dejaste en blanco no cuenta como fallo.' : `Las ${blancas} que dejaste en blanco no cuentan como fallo.`) : null,
        ].filter(Boolean).join(' ');
        cuerpo.replaceChildren(
          h(
            'div',
            { class: 'resumen' },
            h('p', { class: 'resumen-nota' }, h('strong', null, aciertos), ' de ', preguntas.length),
            h('p', { class: 'resumen-frase' }, frase),
            h(
              'div',
              { class: 'botonera' },
              n ? h('button', { class: 'boton', type: 'button', onclick: () => repasar(falladas) }, n === 1 ? 'Repasar la fallada' : `Repasar las ${n} falladas`) : null,
              h('button', { class: 'boton' + (n ? ' secundario' : ''), type: 'button', onclick: configurar }, 'Otro simulacro'),
              h('a', { class: 'boton secundario', href: '#inicio' }, 'Volver al inicio')
            )
          ),
          h('h2', null, 'Revisión'),
          revision(preguntas.map((q) => ({ ej: q.ej, tuya: q.elegida == null ? null : q.ops[q.elegida], sabida: true })))
        );
        H.glosar(cuerpo.querySelector('.revision'));
        window.scrollTo(0, 0);
      }

      pintarPregunta();
    }

    /** Las falladas del simulacro, como una ronda normal con corrección al momento. */
    function repasar(lista) {
      enPortada();
      cuerpo.replaceChildren();
      terminarSesion = sesion(cuerpo, lista, {
        verConcepto: true,
        sinRacha: true,
        alTerminar(resultados) {
          terminarSesion = null;
          cuerpo.replaceChildren(resumen(resultados, accionesFinales(resultados, repasar, [h('button', { class: 'boton', type: 'button', onclick: () => { configurar(); subir(); } }, 'Otro simulacro'), h('a', { class: 'boton secundario', href: '#inicio' }, 'Volver al inicio')]), { sinRacha: true }));
          subir();
        },
      });
      subir();
    }

    // al volver de un concepto abierto desde una corrección, se reabre esa corrección y no la portada del examen
    const previo = recuerdo.examenPantalla && /^c-/.test(recuerdo.anterior || '') ? H.estado().examenes.find((x) => x.fecha === recuerdo.examenPantalla) : null;
    const pedido = sub ? H.estado().examenes.find((x) => String(x.fecha) === sub) : null;
    if (pedido) verExamen(pedido, true);
    else if (previo) verExamen(previo, true);
    else {
      // una revisión que ya no existe (progreso importado, borrado): a la portada del examen
      if (sub) enPortada();
      configurar();
    }
    return () => {
      if (reloj) clearInterval(reloj);
      if (terminarSesion) terminarSesion();
    };
  }

  function noExiste() {
    poner(h('div', { class: 'aviso-vacio' }, h('h1', null, 'Esa página no existe'), h('p', null, h('a', { href: '#inicio' }, 'Volver al inicio'))));
  }

  // ---------- navegación ----------

  // Memoria de la navegación (dura lo que la pestaña del navegador): dónde estabas en cada página.
  // Al volver a una página (atrás, o un enlace a la que acabas de dejar) se recupera el scroll;
  // las páginas de índice (portada, días, glosario, SOLID, hexágono, examen) lo recuperan siempre.
  const recuerdo = { scroll: new Map(), pila: [], anterior: null, profundizar: new Set(), diasExamen: null, examenPantalla: null, piezas: new Map() };
  const INDICE = /^(inicio|dia-\d|glosario|solid|hexagono|examen)$/;
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  // las pestañas del Hexágono son una misma página; la revisión de un simulacro (examen/<fecha>), no: tiene su scroll y su «atrás»
  const claveDe = (ruta) => (ruta.startsWith('hexagono/') ? 'hexagono' : ruta);

  function pintar() {
    if (limpiar) limpiar();
    limpiar = null;
    const ruta = decodeURIComponent(location.hash.replace(/^#/, '')) || 'inicio';
    const clave = claveDe(ruta);
    const { pila } = recuerdo;
    const actual = pila[pila.length - 1];
    if (actual) recuerdo.scroll.set(actual, window.scrollY);
    const vuelve = pila.length > 1 && pila[pila.length - 2] === clave;
    if (vuelve) pila.pop();
    else if (actual !== clave) pila.push(clave);
    if (pila.length > 50) pila.splice(0, pila.length - 50);
    recuerdo.anterior = actual && actual !== clave ? actual : recuerdo.anterior;
    raiz.replaceChildren();
    let m;
    let seccion = 'inicio';
    if (ruta === 'inicio') limpiar = vistaInicio();
    else if ((m = ruta.match(/^dia-(\d)$/))) limpiar = vistaDia(m[1]);
    else if ((m = ruta.match(/^c-(.+)$/))) limpiar = vistaConcepto(m[1]);
    else if ((m = ruta.match(/^practica-(\d)$/))) limpiar = vistaPractica(m[1]);
    else if (ruta === 'repaso') (limpiar = vistaRepaso()), (seccion = 'repaso');
    else if (clave === 'examen' || clave.startsWith('examen/')) (limpiar = vistaExamen(ruta.split('/')[1])), (seccion = 'examen');
    else if (clave === 'hexagono') (limpiar = H.vistaHexagono(raiz, ruta.split('/')[1])), (seccion = 'hexagono');
    else if (ruta === 'glosario') H.vistaGlosario(raiz);
    else if (ruta === 'solid') H.vistaSolid(raiz);
    else noExiste();
    if (H.chuletaEn) H.chuletaEn(clave);
    raiz.classList.toggle('ancha', seccion === 'hexagono');
    document.documentElement.classList.toggle('pagina-ancha', seccion === 'hexagono');
    document.querySelectorAll('.nav a').forEach((a) => {
      if (a.dataset.seccion === seccion) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
    actualizarGlobo();
    const y = vuelve || INDICE.test(clave) ? recuerdo.scroll.get(clave) || 0 : 0;
    window.scrollTo(0, y);
    // la pestaña del navegador y el lector de pantalla saben en qué página se está
    const titulo = raiz.querySelector('h1');
    document.title = titulo && ruta !== 'inicio' ? `${titulo.textContent.trim()} · Cuaderno Hexagonal` : 'Cuaderno Hexagonal';
    // el enlace pulsado ya no existe: el foco empieza en el título de la página nueva (al abrir la web, no se toca)
    if (yaPintada) H.enfocar(titulo || raiz);
    yaPintada = true;
  }
  let yaPintada = false;

  // «Saltar al contenido»: no puede ser un #ancla normal, porque el hash es la ruta
  document.querySelector('.saltar').addEventListener('click', (ev) => {
    ev.preventDefault();
    H.enfocar(raiz.querySelector('h1') || raiz);
  });

  /** El número del menú Repaso: los fallados pendientes. Se recalcula tras cada ejercicio, no solo al cambiar de página. */
  function actualizarGlobo() {
    const n = H.pendientes().length;
    const globo = document.getElementById('globo-repaso');
    globo.textContent = n;
    globo.hidden = n === 0;
  }
  H.alRegistrar = actualizarGlobo;

  // Transiciones con la View Transitions API del navegador: la página sale y entra con un fundido corto.
  // Donde no existe, o si se pide menos movimiento, se cambia sin más.
  const transiciones = () => !!document.startViewTransition && !sinMovimiento();

  function navegar() {
    if (!transiciones()) return pintar();
    // si se navega muy deprisa, la transición nueva corta la anterior (que se salta, pero pinta igual)
    document.startViewTransition(pintar).ready.catch(() => {});
  }

  // Cambio de tema: el nuevo se abre en círculo desde el botón.
  // El círculo lo anima el CSS (.cambio-tema), no JS en `ready`: así el tema nuevo nace ya recortado
  // y no hay un fotograma con la página entera cambiada antes de que empiece la animación.
  let transicionTema = null;
  function cambiarTema(ev) {
    if (!transiciones()) return H.alternarTema();
    const r = ev.currentTarget.getBoundingClientRect();
    const x = r.left + r.width / 2;
    const y = r.top + r.height / 2;
    const html = document.documentElement;
    html.style.setProperty('--tema-x', x + 'px');
    html.style.setProperty('--tema-y', y + 'px');
    html.style.setProperty('--tema-r', Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)) + 'px');
    html.classList.add('cambio-tema');
    const t = (transicionTema = document.startViewTransition(H.alternarTema));
    t.ready.catch(() => {});
    // si se pulsa otra vez a medias, la transición nueva sustituye a esta: solo limpia la última
    t.finished.finally(() => {
      if (transicionTema !== t) return;
      html.classList.remove('cambio-tema');
      ['--tema-x', '--tema-y', '--tema-r'].forEach((p) => html.style.removeProperty(p));
    });
  }

  H.aplicarTema();
  document.getElementById('boton-tema').addEventListener('click', cambiarTema);
  window.addEventListener('hashchange', navegar);
  pintar();
})();
