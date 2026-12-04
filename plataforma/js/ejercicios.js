// Los nueve tipos de ejercicio. Cada uno devuelve:
//   nodo            el DOM del ejercicio
//   inmediato       true si se corrige al pulsar (sin botón «Comprobar»)
//   puedeComprobar  () => bool, para los que necesitan botón
//   corregir        () => { ok, nota? }, pinta la solución
//   tecla           (n) => atajo con las teclas 1–9
// ctx.resolver(resultado) avisa de que un ejercicio inmediato ha terminado; ctx.cambio() de que cambió la selección.
(function () {
  'use strict';
  const H = window.H;
  const { h } = H;
  const LETRAS = 'ABCDEFGH';

  function enunciado(t) {
    return H.texto('p', 'ej-pregunta', t);
  }

  function marca(ok) {
    return h('span', { class: 'marca ' + (ok ? 'marca-ok' : 'marca-mal'), 'aria-hidden': 'true' }, ok ? '✓' : '✗');
  }

  // ---------- test ----------

  function test(ej, ctx) {
    const ops = H.barajar(ej.opciones);
    let hecho = false;
    const lista = h('div', { class: 'opciones' });
    const botones = ops.map((o, i) => {
      const b = h(
        'button',
        { class: 'opcion', type: 'button', onclick: () => elegir(i) },
        h('span', { class: 'tecla', 'aria-hidden': 'true' }, i + 1),
        h('span', { class: 'opcion-cuerpo' }, H.texto('span', 'opcion-texto', o.texto))
      );
      lista.append(b);
      return b;
    });
    const nodo = h('div', null, enunciado(ej.pregunta), ej.codigo ? H.bloqueCodigo(ej.codigo, ej.lenguaje) : null, lista);

    function elegir(i) {
      if (hecho) return;
      hecho = true;
      const ocultos = [];
      ops.forEach((o, k) => {
        const b = botones[k];
        b.disabled = true;
        const porque = H.texto('span', 'porque', o.porque);
        b.querySelector('.opcion-cuerpo').append(porque);
        if (o.correcta) b.classList.add('es-correcta');
        else if (k === i) b.classList.add('es-fallo');
        else {
          b.classList.add('atenuada');
          porque.hidden = true;
          ocultos.push(porque);
        }
      });
      if (ocultos.length) {
        const ver = h('button', { class: 'enlace', type: 'button', onclick: () => { ocultos.forEach((p) => (p.hidden = false)); ver.remove(); } }, 'Ver por qué fallan las demás');
        nodo.append(ver);
      }
      ctx.resolver({ ok: ops[i].correcta === true });
    }

    return { nodo, inmediato: true, tecla: (n) => n >= 1 && n <= ops.length && elegir(n - 1) };
  }

  // ---------- verdadero / falso ----------

  function vf(ej, ctx) {
    let hecho = false;
    const crear = (valor, etiqueta, n) =>
      h('button', { class: 'opcion opcion-grande', type: 'button', onclick: () => elegir(valor) }, h('span', { class: 'tecla', 'aria-hidden': 'true' }, n), h('span', { class: 'opcion-cuerpo' }, etiqueta));
    const bV = crear(true, 'Verdadero', 1);
    const bF = crear(false, 'Falso', 2);
    const nodo = h('div', null, H.texto('p', 'ej-pregunta ej-afirmacion', ej.afirmacion), h('div', { class: 'opciones dos' }, bV, bF));

    function elegir(valor) {
      if (hecho) return;
      hecho = true;
      for (const [b, v] of [[bV, true], [bF, false]]) {
        b.disabled = true;
        if (v === ej.respuesta) b.classList.add('es-correcta');
        else if (v === valor) b.classList.add('es-fallo');
        else b.classList.add('atenuada');
      }
      ctx.resolver({ ok: valor === ej.respuesta });
    }

    return { nodo, inmediato: true, tecla: (n) => (n === 1 ? elegir(true) : n === 2 ? elegir(false) : null) };
  }

  // ---------- dependencia ----------

  function dependencia(ej, ctx) {
    let hecho = false;
    const dibujo = H.diagramaDependencia(ej.origen.zona, ej.destino.zona);
    const pieza = (x) => h('span', { class: 'pieza fam-' + H.familiaZona(x.zona) }, h('code', null, x.nombre), h('small', null, H.NOMBRE_ZONA[x.zona]));
    const frase = h('div', { class: 'dep-frase' }, pieza(ej.origen), h('span', { class: 'dep-relacion' }, (ej.relacion || 'importa') + ' →'), pieza(ej.destino));
    const crear = (valor, etiqueta, n) =>
      h('button', { class: 'opcion opcion-grande', type: 'button', onclick: () => elegir(valor) }, h('span', { class: 'tecla', 'aria-hidden': 'true' }, n), h('span', { class: 'opcion-cuerpo' }, etiqueta));
    const bSi = crear(true, 'Permitida', 1);
    const bNo = crear(false, 'Rompe la arquitectura', 2);
    const nodo = h('div', null, enunciado('¿Respeta esta dependencia la arquitectura?'), frase, dibujo.nodo, h('div', { class: 'opciones dos' }, bSi, bNo));

    function elegir(valor) {
      if (hecho) return;
      hecho = true;
      dibujo.pintar(ej.permitida);
      for (const [b, v] of [[bSi, true], [bNo, false]]) {
        b.disabled = true;
        if (v === ej.permitida) b.classList.add('es-correcta');
        else if (v === valor) b.classList.add('es-fallo');
        else b.classList.add('atenuada');
      }
      ctx.resolver({ ok: valor === ej.permitida });
    }

    return { nodo, inmediato: true, tecla: (n) => (n === 1 ? elegir(true) : n === 2 ? elegir(false) : null) };
  }

  // ---------- multi ----------

  function multi(ej, ctx) {
    const ops = H.barajar(ej.opciones);
    const sel = new Set();
    let hecho = false;
    const lista = h('div', { class: 'opciones' });
    const botones = ops.map((o, i) => {
      const b = h(
        'button',
        { class: 'opcion opcion-multi', type: 'button', 'aria-pressed': 'false', onclick: () => alternar(i) },
        h('span', { class: 'casilla', 'aria-hidden': 'true' }),
        h('span', { class: 'opcion-cuerpo' }, H.texto('span', 'opcion-texto', o.texto))
      );
      lista.append(b);
      return b;
    });
    const nodo = h('div', null, enunciado(ej.pregunta), ej.codigo ? H.bloqueCodigo(ej.codigo, ej.lenguaje) : null, h('p', { class: 'ej-ayuda' }, 'Puede haber una o varias correctas.'), lista);

    function alternar(i) {
      if (hecho) return;
      if (sel.has(i)) sel.delete(i);
      else sel.add(i);
      botones[i].setAttribute('aria-pressed', String(sel.has(i)));
      ctx.cambio();
    }

    function corregir() {
      hecho = true;
      let ok = true;
      ops.forEach((o, i) => {
        const b = botones[i];
        b.disabled = true;
        const elegida = sel.has(i);
        const correcta = o.correcta === true;
        if (elegida !== correcta) ok = false;
        if (correcta) b.classList.add('es-correcta');
        if (elegida && !correcta) b.classList.add('es-fallo');
        if (!elegida && correcta) b.classList.add('se-escapo');
        if (!elegida && !correcta) b.classList.add('atenuada');
        const cuerpo = b.querySelector('.opcion-cuerpo');
        if (!elegida && correcta) cuerpo.append(h('span', { class: 'etiqueta-mini' }, 'También era correcta'));
        cuerpo.append(H.texto('span', 'porque', o.porque));
      });
      return { ok };
    }

    return { nodo, inmediato: false, puedeComprobar: () => sel.size > 0, corregir, tecla: (n) => n >= 1 && n <= ops.length && alternar(n - 1) };
  }

  // ---------- clasificar: una tarjeta cada vez ----------

  function clasificar(ej, ctx) {
    const items = H.barajar(ej.items);
    let actual = 0;
    let aciertos = 0;
    const tarjeta = h('div', { class: 'tarjeta-item', 'aria-live': 'polite' });
    const aviso = h('div', { class: 'clasif-aviso', 'aria-live': 'polite' });
    const cubos = new Map();
    const botones = ej.categorias.map((c, i) => {
      const lista = h('ul', { class: 'cubo-lista' });
      cubos.set(c.id, lista);
      return h(
        'div',
        { class: 'cubo' },
        h('button', { class: 'cubo-boton', type: 'button', onclick: () => asignar(c.id) }, h('span', { class: 'tecla', 'aria-hidden': 'true' }, i + 1), H.cortesLimpios(H.texto('span', null, c.nombre))),
        lista
      );
    });
    const nodo = h('div', null, enunciado(ej.enunciado), tarjeta, aviso, h('div', { class: 'cubos', style: `--n:${ej.categorias.length}` }, botones));
    pintar();

    function pintar() {
      tarjeta.replaceChildren();
      if (actual >= items.length) {
        tarjeta.hidden = true;
        return;
      }
      tarjeta.append(h('small', null, `Tarjeta ${actual + 1} de ${items.length}`), H.texto('div', 'tarjeta-texto', items[actual].texto));
    }

    function asignar(idCat) {
      if (actual >= items.length) return;
      const it = items[actual];
      const ok = it.categoria === idCat;
      if (ok) aciertos++;
      cubos.get(it.categoria).append(h('li', { class: ok ? 'ok' : 'mal' }, marca(ok), H.cortesLimpios(H.texto('span', null, it.texto))));
      aviso.replaceChildren();
      if (!ok) {
        const buena = ej.categorias.find((c) => c.id === it.categoria);
        aviso.append(h('p', { html: `${H.fmt(it.texto)} va en <strong>${H.fmt(buena.nombre)}</strong>.${it.porque ? ' ' + H.fmt(it.porque) : ''}` }));
      }
      actual++;
      pintar();
      if (actual >= items.length) {
        nodo.querySelectorAll('.cubo-boton').forEach((b) => (b.disabled = true));
        ctx.resolver({ ok: aciertos === items.length, nota: `${aciertos} de ${items.length} en su sitio` });
      }
    }

    return { nodo, inmediato: true, tecla: (n) => n >= 1 && n <= ej.categorias.length && asignar(ej.categorias[n - 1].id) };
  }

  // ---------- emparejar ----------

  function emparejar(ej, ctx) {
    const izq = ej.pares.map((p, i) => ({ texto: p.izq, par: i }));
    const der = H.barajar(ej.pares.map((p, i) => ({ texto: p.der, par: i })));
    const asignado = new Map(); // índice izq -> índice der
    let activo = 0;
    let hecho = false;

    const bIzq = izq.map((x, i) =>
      h('button', { class: 'pareja', type: 'button', 'aria-pressed': 'false', onclick: () => activar(i) }, h('span', { class: 'letra' }, LETRAS[i]), H.texto('span', 'pareja-texto', x.texto))
    );
    const bDer = der.map((x, j) =>
      h('button', { class: 'pareja pareja-der', type: 'button', onclick: () => unir(j) }, h('span', { class: 'letra letra-vacia', 'aria-hidden': 'true' }, '·'), H.texto('span', 'pareja-texto', x.texto))
    );
    const nodo = h(
      'div',
      null,
      enunciado(ej.enunciado),
      h('p', { class: 'ej-ayuda' }, 'Elige una de la izquierda y después su pareja de la derecha.'),
      h('div', { class: 'parejas' }, h('div', { class: 'parejas-col' }, bIzq), h('div', { class: 'parejas-col' }, bDer))
    );
    pintar();

    function activar(i) {
      if (hecho) return;
      activo = i;
      pintar();
    }

    function unir(j) {
      if (hecho || activo == null) return;
      for (const [i, jj] of asignado) if (jj === j) asignado.delete(i);
      asignado.set(activo, j);
      const libre = izq.findIndex((_, i) => !asignado.has(i));
      activo = libre === -1 ? null : libre;
      pintar();
      ctx.cambio();
    }

    function pintar() {
      bIzq.forEach((b, i) => {
        b.classList.toggle('activa', i === activo);
        b.setAttribute('aria-pressed', String(i === activo));
        b.classList.toggle('unida', asignado.has(i));
      });
      bDer.forEach((b, j) => {
        const dueno = [...asignado].find(([, jj]) => jj === j);
        const letra = b.querySelector('.letra');
        letra.textContent = dueno ? LETRAS[dueno[0]] : '·';
        letra.classList.toggle('letra-vacia', !dueno);
        if (dueno) letra.removeAttribute('aria-hidden');
        else letra.setAttribute('aria-hidden', 'true');
        b.classList.toggle('unida', !!dueno);
      });
    }

    function corregir() {
      hecho = true;
      activo = null;
      pintar();
      let ok = true;
      bIzq.forEach((b, i) => {
        b.disabled = true;
        const j = asignado.get(i);
        const bien = j != null && der[j].par === izq[i].par;
        if (!bien) ok = false;
        b.classList.add(bien ? 'es-correcta' : 'es-fallo');
        if (j != null) bDer[j].classList.add(bien ? 'es-correcta' : 'es-fallo');
        if (!bien) b.querySelector('.pareja-texto').append(H.texto('span', 'porque', 'Su pareja: ' + ej.pares[izq[i].par].der));
      });
      bDer.forEach((b) => (b.disabled = true));
      return { ok };
    }

    return { nodo, inmediato: false, puedeComprobar: () => asignado.size === izq.length, corregir, tecla: (n) => n >= 1 && n <= der.length && unir(n - 1) };
  }

  // ---------- ordenar: se toca cada paso en el orden correcto ----------

  function ordenar(ej, ctx) {
    let monton = H.barajar(ej.pasos.map((texto, i) => ({ texto, i })));
    if (monton.every((p, k) => p.i === k)) monton = [...monton.slice(1), monton[0]];
    const orden = [];
    let hecho = false;
    const zonaOrden = h('ol', { class: 'orden-lista' });
    const zonaMonton = h('div', { class: 'orden-monton' });
    const hueco = h('p', { class: 'ej-ayuda' }, (ej.ayuda || 'Toca los pasos en el orden en que ocurren.') + ' Toca uno ya colocado para devolverlo.');
    const solucion = h('div', { class: 'orden-solucion' });
    const nodo = h('div', null, enunciado(ej.enunciado), hueco, zonaOrden, zonaMonton, solucion);
    pintar();

    function pintar() {
      zonaOrden.replaceChildren(
        ...orden.map((p, k) => h('li', null, h('button', { class: 'paso', type: 'button', onclick: () => quitar(k) }, h('span', { class: 'letra' }, k + 1), H.texto('span', 'paso-texto', p.texto))))
      );
      zonaMonton.replaceChildren(
        ...monton.map((p, k) => h('button', { class: 'paso paso-suelto', type: 'button', onclick: () => poner(k) }, h('span', { class: 'letra letra-vacia' }, '+'), H.texto('span', 'paso-texto', p.texto)))
      );
      zonaMonton.hidden = monton.length === 0;
    }

    function poner(k) {
      if (hecho) return;
      const conFoco = nodo.contains(document.activeElement);
      orden.push(monton.splice(k, 1)[0]);
      pintar();
      if (conFoco) seguirFoco(zonaMonton, k, zonaOrden);
      ctx.cambio();
    }

    function quitar(k) {
      if (hecho) return;
      const conFoco = nodo.contains(document.activeElement);
      monton.push(orden.splice(k, 1)[0]);
      pintar();
      if (conFoco) seguirFoco(zonaOrden, k, zonaMonton);
      ctx.cambio();
    }

    // el botón pulsado ya no existe: el foco pasa al que ocupa su sitio, o al último de la otra zona
    function seguirFoco(zona, k, otra) {
      const aqui = zona.querySelectorAll('.paso');
      const b = aqui[Math.min(k, aqui.length - 1)] || [...otra.querySelectorAll('.paso')].pop();
      if (b) b.focus({ preventScroll: true });
    }

    function corregir() {
      hecho = true;
      let ok = true;
      zonaOrden.querySelectorAll('.paso').forEach((b, k) => {
        b.disabled = true;
        const bien = orden[k].i === k;
        if (!bien) ok = false;
        b.classList.add(bien ? 'es-correcta' : 'es-fallo');
      });
      // la cadena entera al revés: la relación está entendida, pero se ha empezado por el otro extremo
      const alReves = !ok && orden.every((p, k) => p.i === orden.length - 1 - k);
      if (!ok) {
        solucion.append(h('h4', null, alReves ? 'Bien encadenado, pero al revés. El orden pedido' : 'El orden correcto'), h('ol', { class: 'orden-correcto' }, ej.pasos.map((p) => H.texto('li', null, p))));
      }
      return { ok, nota: alReves ? 'la cadena está bien, pero empieza por el otro extremo' : undefined };
    }

    return { nodo, inmediato: false, puedeComprobar: () => monton.length === 0, corregir, tecla: () => null };
  }

  // ---------- huecos ----------

  function huecos(ej, ctx) {
    const claves = Object.keys(ej.huecos);
    const valores = {};
    const opciones = {};
    for (const k of claves) opciones[k] = H.barajar([ej.huecos[k].correcta, ...ej.huecos[k].distractores]);
    let activo = claves[0];
    let hecho = false;

    const pre = h('pre');
    const code = h('code');
    pre.append(code);
    const botonHueco = {};
    const trozos = ej.codigo.split(/\{\{(\d+)\}\}/);
    trozos.forEach((t, i) => {
      if (i % 2 === 0) {
        code.append(h('span', { html: ej.lenguaje === 'texto' ? H.esc(t) : H.resaltar(t) }));
      } else {
        const b = h('button', { class: 'hueco', type: 'button', 'aria-pressed': 'false', onclick: () => activar(t) }, '?');
        botonHueco[t] = b;
        code.append(b);
      }
    });
    const banco = h('div', { class: 'banco' });
    const notas = h('div', { class: 'huecos-notas' });
    const nodo = h('div', null, enunciado(ej.enunciado), h('div', { class: 'codigo' }, pre), banco, notas);
    pintar();

    function activar(k) {
      if (hecho) return;
      activo = k;
      pintar();
    }

    function elegir(k, valor) {
      if (hecho) return;
      const conFoco = banco.contains(document.activeElement);
      valores[k] = valor;
      const libre = claves.find((x) => valores[x] == null);
      activo = libre != null ? libre : k;
      pintar();
      // las fichas pulsadas se han repintado: el foco va a la primera del hueco siguiente (o a la elegida)
      if (conFoco) (banco.querySelector('.ficha.elegida') || banco.querySelector('.ficha'))?.focus({ preventScroll: true });
      ctx.cambio();
    }

    function pintar() {
      for (const k of claves) {
        const b = botonHueco[k];
        b.textContent = valores[k] != null ? valores[k] : `hueco ${k}`;
        b.classList.toggle('activo', k === activo && !hecho);
        b.setAttribute('aria-pressed', String(k === activo && !hecho));
        b.classList.toggle('relleno', valores[k] != null);
      }
      banco.replaceChildren();
      if (hecho || activo == null) return;
      banco.append(
        h('small', null, claves.length > 1 ? `Opciones para el hueco ${activo}` : 'Opciones'),
        h('div', { class: 'banco-fichas' }, opciones[activo].map((o, i) => h('button', { class: 'ficha' + (valores[activo] === o ? ' elegida' : ''), type: 'button', 'aria-pressed': String(valores[activo] === o), onclick: () => elegir(activo, o) }, h('span', { class: 'tecla', 'aria-hidden': 'true' }, i + 1), h('code', null, o))))
      );
    }

    function corregir() {
      hecho = true;
      pintar();
      let ok = true;
      for (const k of claves) {
        const hk = ej.huecos[k];
        const bien = valores[k] === hk.correcta;
        if (!bien) ok = false;
        const b = botonHueco[k];
        b.disabled = true;
        b.classList.add(bien ? 'es-correcta' : 'es-fallo');
        if (!bien) b.replaceChildren(h('s', null, valores[k]), ' ' + hk.correcta);
        if (hk.porque) notas.append(h('p', null, h('code', null, hk.correcta), ' ', H.texto('span', null, hk.porque)));
      }
      banco.hidden = true;
      return { ok };
    }

    return {
      nodo,
      inmediato: false,
      puedeComprobar: () => claves.every((k) => valores[k] != null),
      corregir,
      tecla: (n) => activo != null && n >= 1 && n <= opciones[activo].length && elegir(activo, opciones[activo][n - 1]),
    };
  }

  // ---------- cazar ----------

  function cazar(ej, ctx) {
    const lineas = ej.codigo.split('\n');
    const sel = new Set();
    let hecho = false;
    const culpables = new Map(ej.culpables.map((c) => [c.linea, c.porque]));
    const botones = lineas.map((l, i) => {
      const n = i + 1;
      const vacia = !l.trim();
      return h(
        'button',
        { class: 'linea' + (vacia ? ' linea-vacia' : ''), type: 'button', disabled: vacia, 'aria-pressed': 'false', 'aria-label': `Línea ${n}`, onclick: () => alternar(n) },
        h('span', { class: 'linea-num', 'aria-hidden': 'true' }, n),
        h('span', { class: 'linea-codigo', html: H.resaltar(l) || '&nbsp;' })
      );
    });
    const contador = h('p', { class: 'ej-ayuda' });
    const notas = h('div', { class: 'cazar-notas' });
    const nodo = h(
      'div',
      null,
      enunciado(ej.enunciado),
      ej.contexto ? h('p', { class: 'ej-contexto' }, h('span', null, 'Fichero'), h('code', null, ej.contexto)) : null,
      contador,
      h('div', { class: 'codigo codigo-lineas' }, h('div', { class: 'lineas' }, botones)),
      notas
    );
    pintar();

    function pintar() {
      const total = ej.culpables.length;
      contador.textContent = `Hay ${total} ${total === 1 ? 'línea culpable' : 'líneas culpables'}. Llevas ${sel.size} marcada${sel.size === 1 ? '' : 's'}.`;
    }

    function alternar(n) {
      if (hecho) return;
      if (sel.has(n)) sel.delete(n);
      else sel.add(n);
      botones[n - 1].setAttribute('aria-pressed', String(sel.has(n)));
      pintar();
      ctx.cambio();
    }

    function corregir() {
      hecho = true;
      let ok = sel.size === culpables.size;
      botones.forEach((b, i) => {
        const n = i + 1;
        b.disabled = true;
        const culpable = culpables.has(n);
        if (culpable && sel.has(n)) b.classList.add('es-correcta');
        else if (culpable) {
          b.classList.add('se-escapo');
          ok = false;
        } else if (sel.has(n)) {
          b.classList.add('es-fallo');
          ok = false;
        }
      });
      for (const [n, porque] of [...culpables].sort((a, b) => a[0] - b[0])) {
        notas.append(h('p', null, h('strong', null, `Línea ${n}${sel.has(n) ? '' : ' (se te escapó)'}: `), H.texto('span', null, porque)));
      }
      const inocentes = [...sel].filter((n) => !culpables.has(n)).sort((a, b) => a - b);
      if (inocentes.length) notas.append(h('p', { class: 'nota-suave' }, `${inocentes.length === 1 ? 'La línea' : 'Las líneas'} ${inocentes.join(', ')} ${inocentes.length === 1 ? 'era inocente' : 'eran inocentes'}.`));
      contador.hidden = true;
      return { ok };
    }

    return { nodo, inmediato: false, puedeComprobar: () => sel.size > 0, corregir, tecla: () => null };
  }

  const TIPOS = { test, vf, multi, clasificar, emparejar, ordenar, huecos, cazar, dependencia };

  H.montar = function (ej, ctx) {
    return TIPOS[ej.tipo](ej, ctx);
  };
})();
