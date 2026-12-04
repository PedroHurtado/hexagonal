#!/usr/bin/env node
// Prueba de humo de la web en un Chrome sin ventana (DevTools Protocol, sin dependencias).
// Abre index.html por file://, igual que el doble clic, con un perfil limpio, y comprueba:
//   - cada ejercicio se monta y se puede corregir;
//   - cada tarjeta de concepto se pinta entera;
//   - todas las páginas (días, práctica, repaso, examen, glosario, SOLID, las 4 pestañas del Hexágono) se pintan;
//   - el visor abre un .java y un .md;
//   - el progreso exportado vuelve igual al importarlo;
//   - no hay desbordes horizontales en escritorio ni en móvil (390 px);
//   - ninguna excepción ni error en la consola.
// Uso:  node plataforma/tools/probar.mjs            (sale con código 1 si algo falla)
//       node plataforma/tools/probar.mjs --fotos    (además guarda capturas en plataforma/.tmp/capturas)
// Chrome: se busca en las rutas habituales; si no, CHROME=/ruta/al/chrome. Necesita Node 22+.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { DIR_TMP, RAIZ } from './lib.mjs';

const FOTOS = process.argv.includes('--fotos');
const PUERTO = 9300 + Math.floor(Math.random() * 400);
const URL_WEB = pathToFileURL(join(RAIZ, 'index.html')).href;

const CANDIDATOS = [
  process.env.CHROME,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
].filter(Boolean);
const CHROME = CANDIDATOS.find((r) => existsSync(r));
if (!CHROME) {
  console.error('No encuentro Chrome. Indica la ruta con CHROME=/ruta/al/chrome.');
  process.exit(2);
}

const perfil = join(DIR_TMP, 'perfil-chrome');
const capturas = join(DIR_TMP, 'capturas');
rmSync(perfil, { recursive: true, force: true });
mkdirSync(capturas, { recursive: true });
const proc = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${PUERTO}`, `--user-data-dir=${perfil}`, '--no-first-run', '--disable-gpu', '--hide-scrollbars', '--allow-file-access-from-files', 'about:blank'], { stdio: 'ignore' });

const espera = (ms) => new Promise((r) => setTimeout(r, ms));
let destino;
for (let i = 0; i < 60 && !destino; i++) {
  await espera(200);
  try {
    destino = (await (await fetch(`http://127.0.0.1:${PUERTO}/json`)).json()).find((x) => x.type === 'page');
  } catch {}
}
if (!destino) {
  proc.kill();
  console.error('Chrome no arrancó.');
  process.exit(2);
}

// ---------- el canal con Chrome ----------
const ws = new WebSocket(destino.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let n = 0;
const pendientes = new Map();
const erroresPagina = [];
ws.onmessage = (m) => {
  const msg = JSON.parse(m.data);
  if (msg.id && pendientes.has(msg.id)) {
    pendientes.get(msg.id)(msg);
    pendientes.delete(msg.id);
  }
  if (msg.method === 'Runtime.exceptionThrown') erroresPagina.push('excepción: ' + (msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text));
  if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') erroresPagina.push('consola: ' + msg.params.args.map((a) => a.value ?? a.description).join(' '));
  if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error') erroresPagina.push('log: ' + msg.params.entry.text + ' ' + (msg.params.entry.url || ''));
};
const cmd = (method, params = {}) =>
  new Promise((res) => {
    const id = ++n;
    pendientes.set(id, res);
    ws.send(JSON.stringify({ id, method, params }));
  });
await cmd('Runtime.enable');
await cmd('Page.enable');
await cmd('Log.enable');

async function ev(expr) {
  const r = await cmd('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
  const d = r.result?.exceptionDetails;
  if (d) throw new Error((d.exception?.description || d.text) + '\n    en: ' + expr.slice(0, 160));
  return r.result?.result?.value;
}
const tam = (w, h) => cmd('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: w < 600 });
const ir = async (hash, ms = 350) => {
  await ev(`location.hash = ${JSON.stringify(hash)}`);
  await espera(ms);
};
async function foto(nombre) {
  if (!FOTOS) return;
  const s = (await cmd('Page.getLayoutMetrics')).result.cssContentSize;
  const r = await cmd('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: 0, y: 0, width: s.width, height: Math.min(s.height, 6000), scale: 1 } });
  writeFileSync(join(capturas, nombre + '.png'), Buffer.from(r.result.data, 'base64'));
}
const desborda = () => ev('document.documentElement.scrollWidth > document.documentElement.clientWidth + 1');

// ---------- las comprobaciones ----------
const fallos = [];
const bien = (texto) => console.log('  ✔ ' + texto);
const mal = (texto) => {
  fallos.push(texto);
  console.log('  ✘ ' + texto);
};
async function paso(nombre, fn) {
  try {
    await fn();
  } catch (e) {
    mal(nombre + ': ' + e.message);
  }
}

console.log('Probando ' + URL_WEB);
await tam(1280, 900);
await cmd('Page.navigate', { url: URL_WEB });
await espera(900);
await ev('localStorage.clear()');
await cmd('Page.reload');
await espera(900);

await paso('carga', async () => {
  const r = await ev('({ dias: (window.H && H.dias || []).length, ej: window.H ? H.ejercicios.size : 0 })');
  if (!r.dias) throw new Error('la web no tiene días: ¿falta node plataforma/tools/build.mjs?');
  bien(`carga: ${r.dias} días, ${r.ej} ejercicios`);
});

await paso('ejercicios', async () => {
  const r = await ev(`(() => {
    const fallos = []; let n = 0;
    const zona = document.createElement('div'); document.body.append(zona);
    for (const e of H.ejercicios.values()) {
      try {
        let resuelto = null;
        const m = H.montar(e, { resolver: (r) => (resuelto = r), cambio: () => {} });
        zona.replaceChildren(m.nodo);
        if (m.inmediato) { for (let k = 0; k < 12 && !resuelto; k++) m.tecla(1); if (!resuelto) fallos.push(e.id + ': no se resuelve'); }
        else {
          zona.querySelectorAll('.opcion, .pareja-der, .linea:not(:disabled)').forEach((b, i) => { if (i < 3) b.click(); });
          for (let k = 0; k < 12; k++) { const p = zona.querySelector('.paso-suelto'); if (p) p.click(); }
          for (let k = 0; k < 8; k++) m.tecla(1);
          if (e.tipo === 'emparejar') zona.querySelectorAll('.pareja-der').forEach((b) => b.click());
          if (!m.puedeComprobar()) fallos.push(e.id + ' [' + e.tipo + ']: no se puede comprobar');
          else m.corregir();
        }
        if (zona.scrollWidth > document.documentElement.clientWidth) fallos.push(e.id + ': se sale del ancho');
        n++;
      } catch (err) { fallos.push(e.id + ' [' + e.tipo + ']: ' + err.message); }
    }
    zona.remove();
    return { n, fallos };
  })()`);
  if (r.fallos.length) mal(`ejercicios: ${r.fallos.length} fallan → ${r.fallos.slice(0, 8).join(' | ')}`);
  else bien(`${r.n} ejercicios se montan y se corrigen`);

  // ordenar: la cadena entera al revés se falla, pero se avisa de que solo falla la dirección
  const reves = await ev(`(() => {
    const e = H.ejercicios.get('d4-e44');
    const m = H.montar(e, { resolver: () => {}, cambio: () => {} });
    const zona = document.createElement('div'); zona.append(m.nodo); document.body.append(zona);
    const ayuda = zona.querySelector('.ej-ayuda').textContent;
    const limpio = (s) => s.replace(/\`/g, '');
    for (const paso of [...e.pasos].reverse()) [...zona.querySelectorAll('.paso-suelto')].find((b) => b.textContent.includes(limpio(paso))).click();
    const r = m.corregir();
    zona.remove();
    return { ok: r.ok, nota: r.nota || '', ayuda };
  })()`);
  if (reves.ok || !reves.nota.includes('otro extremo') || !reves.ayuda.includes('En el 1')) mal(`ordenar al revés: ${JSON.stringify(reves)}`);
  else bien('un ordenar al revés se marca como tal, y la ayuda propia sustituye a la genérica');
});

await paso('tarjetas', async () => {
  const r = await ev(`(async () => {
    const fallos = []; let n = 0;
    for (const c of H.conceptos.values()) {
      location.hash = 'c-' + c.id;
      // se espera a que la tarjeta esté pintada (hasta medio segundo): la primera puede tardar más
      let titulo = null;
      for (let k = 0; k < 50 && !(titulo = document.querySelector('.leccion h1')); k++) await new Promise((r) => setTimeout(r, 10));
      if (!titulo || !location.hash.endsWith(c.id)) { fallos.push(c.id + ': no se pinta'); continue; }
      const todo = [...document.querySelectorAll('.leccion-pie .enlace')].find((b) => b.textContent === 'Verlo todo');
      if (todo) todo.click();
      if (!document.querySelector('.leccion-pie .boton.grande')) fallos.push(c.id + ': sin «Ponlo a prueba»');
      n++;
    }
    return { n, fallos };
  })()`);
  if (r.fallos.length) mal('tarjetas: ' + r.fallos.join(' | '));
  else bien(`${r.n} tarjetas de concepto se pintan enteras`);
});

await paso('páginas', async () => {
  const dias = await ev('H.dias.map((d) => d.dia)');
  const rutas = ['inicio', ...dias.map((d) => 'dia-' + d), 'practica-' + dias[0], 'repaso', 'examen', 'glosario', 'solid', 'hexagono/mapa', 'hexagono/recorridos', 'hexagono/impacto', 'hexagono/pedido'];
  const vacias = [];
  const anchas = [];
  for (const r of rutas) {
    await ir(r);
    const largo = await ev(`document.getElementById('vista').innerText.trim().length`);
    if (largo < 40 || (await ev(`!!document.querySelector('.aviso-vacio h1')`))) vacias.push(r);
    if (await desborda()) anchas.push(r);
  }
  if (vacias.length) mal('páginas vacías o inexistentes: ' + vacias.join(', '));
  if (anchas.length) mal('páginas que se salen del ancho en escritorio: ' + anchas.join(', '));
  if (!vacias.length && !anchas.length) bien(`${rutas.length} páginas se pintan sin desbordes`);
  await ir('inicio');
  await foto('escritorio-inicio');
});

await paso('visor', async () => {
  const probar = async (ruta) => {
    await ev(`H.abrirFichero(${JSON.stringify(ruta)})`);
    await espera(1200); // la primera vez carga data/ficheros.js
    const r = await ev(`({ abierto: !!document.querySelector('dialog.visor[open]'), largo: document.querySelector('.visor-cuerpo').innerText.length })`);
    await ev(`document.querySelector('dialog.visor').close()`);
    if (!r.abierto || r.largo < 100) throw new Error(ruta + ' no se ve');
  };
  await probar('docs/day-01/00-README.md');
  const unJava = await ev(`Object.keys(window.FICHEROS).find((r) => r.endsWith('.java'))`);
  await probar(unJava);
  bien(`el visor abre .md y .java (${await ev('Object.keys(window.FICHEROS).length')} ficheros empaquetados)`);
});

await paso('progreso', async () => {
  const r = await ev(`(() => {
    const id = H.ejercicios.keys().next().value;
    H.registrar(id, false);
    const copia = JSON.stringify(H.exportarProgreso());
    H.borrarProgreso();
    const leido = H.leerProgreso(copia);
    H.importarProgreso(leido);
    let rechaza = false;
    try { H.leerProgreso('{"hola": 1}'); } catch (e) { rechaza = true; }
    const vuelve = !!H.estado().ej[id];
    H.borrarProgreso();
    return { vuelve, rechaza };
  })()`);
  if (!r.vuelve) mal('progreso: lo exportado no vuelve al importarlo');
  else if (!r.rechaza) mal('progreso: se acepta un fichero que no es un progreso');
  else bien('exportar e importar el progreso ida y vuelta');
});

await paso('chuleta SOLID', async () => {
  await ir('dia-1');
  const r = await ev(`(async () => {
    const b = document.querySelector('.chuleta-boton');
    if (!b || b.hidden) return 'no se ve el botón';
    b.click();
    const panel = document.getElementById('chuleta');
    if (panel.hidden) return 'el panel no se abre';
    const filas = panel.querySelectorAll('.chuleta-fila');
    if (filas.length !== 5) return filas.length + ' letras en vez de 5';
    filas[4].click();
    if (!document.querySelector('#chuleta-dip:not([hidden])')) return 'la D no se despliega';
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    if (!panel.hidden) return 'Escape no la cierra';
    b.click();
    if (panel.querySelector('.chuleta-mas:not([hidden])')) return 'al reabrirla sigue desplegada una letra';
    b.click();
    return 'ok';
  })()`);
  await ir('examen');
  const enExamen = await ev(`!document.querySelector('.chuleta-boton').hidden`);
  if (r !== 'ok') mal('chuleta flotante: ' + r);
  else if (enExamen) mal('chuleta flotante: se ve durante el examen');
  else bien('la chuleta flotante se abre, despliega una letra, se cierra plegada y no sale en el examen');
});

// Teclas de verdad (no eventos sintéticos): así el foco es «de teclado» (:focus-visible), como con una persona.
const TECLAS = { Enter: { code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' }, Tab: { code: 'Tab', windowsVirtualKeyCode: 9 }, ArrowRight: { code: 'ArrowRight', windowsVirtualKeyCode: 39 } };
async function tecla(key) {
  await cmd('Input.dispatchKeyEvent', { type: 'keyDown', key, ...TECLAS[key] });
  await cmd('Input.dispatchKeyEvent', { type: 'keyUp', key, code: TECLAS[key].code, windowsVirtualKeyCode: TECLAS[key].windowsVirtualKeyCode });
  await espera(60);
}

await paso('teclado', async () => {
  // 1. Práctica: Tab hasta una opción, Intro la elige; Intro en «Siguiente» pasa y el foco cae en el enunciado nuevo.
  await ir('practica-1', 500);
  // la ronda son 8 al azar: salta (a ratón) los que no son de una opción, y el último de cada ronda
  // (tras él no hay «Siguiente»), pasando a otra ronda si hace falta
  const hay = await ev(`(async () => {
    for (let n = 0; n < 80; n++) {
      const c = document.querySelector('.sesion-cuerpo');
      if (!c) {
        const otra = [...document.querySelectorAll('.vista button')].find((x) => x.textContent === 'Otra ronda');
        if (!otra) return false;
        otra.click();
        continue;
      }
      const puntos = [...document.querySelectorAll('.sesion-puntos i')];
      const ultimo = puntos[puntos.length - 1].classList.contains('ahora');
      if (!ultimo && c.querySelector('.opcion:not(.opcion-multi):not(:disabled)')) return true;
      for (let k = 0; k < 25 && !document.querySelector('.veredicto'); k++) {
        const comp = [...document.querySelectorAll('.sesion-pie .boton')].find((x) => x.textContent === 'Comprobar');
        if (comp && !comp.disabled) { comp.click(); break; }
        const b = c.querySelector('.cubo-boton:not(:disabled), .pareja-der:not(:disabled), .paso-suelto, .ficha:not(.elegida), .linea:not(:disabled):not([aria-pressed="true"]), .opcion:not(:disabled):not([aria-pressed="true"])');
        if (!b) break;
        b.click();
      }
      const sig = document.querySelector('.sesion-pie .boton');
      if (!sig || !['Siguiente', 'Ver resultado'].includes(sig.textContent)) return false;
      sig.click();
    }
    return false;
  })()`);
  if (!hay) return mal('teclado: no hay un ejercicio de una opción en la práctica del día 1');
  await ev(`(() => { const p = document.querySelector('.ej-pregunta'); p.tabIndex = -1; p.focus(); })()`);
  for (let k = 0; k < 20 && !(await ev(`document.activeElement.matches('.opcion')`)); k++) await tecla('Tab');
  if (!(await ev(`document.activeElement.matches('.opcion')`))) return mal('teclado: Tab no llega a las opciones');
  await ev(`window.__elegida = document.activeElement`);
  await tecla('Enter');
  const tras = await ev(`(() => {
    if (!document.querySelector('.veredicto')) return 'Intro sobre la opción enfocada no la elige';
    const e = window.__elegida;
    if (!e.matches('.es-correcta, .es-fallo')) return 'se ha elegido otra opción que no es la enfocada';
    if (!e.querySelector('.solo-lector')) return 'la opción corregida no dice al lector si es correcta';
    const a = document.activeElement;
    if (!a.matches('.sesion-pie .boton') || !document.getElementById(a.getAttribute('aria-describedby'))) return 'el foco no pasa a «Siguiente» con el veredicto asociado';
    return 'ok';
  })()`);
  if (tras !== 'ok') return mal('teclado: ' + tras);
  const antes = await ev(`[...document.querySelectorAll('.sesion-puntos i')].findIndex((x) => x.classList.contains('ahora'))`);
  await tecla('Enter');
  const despues = await ev(`[...document.querySelectorAll('.sesion-puntos i')].findIndex((x) => x.classList.contains('ahora'))`);
  if (despues !== antes + 1) return mal('teclado: Intro en «Siguiente» no pasa al ejercicio siguiente');
  if (!(await ev(`document.activeElement.matches('.ej-pregunta')`))) return mal('teclado: tras «Siguiente», el foco no está en el enunciado nuevo');

  // 2. Al cambiar de página, el foco va al título y la pestaña del navegador lo dice.
  await ir('solid', 400);
  const pagina = await ev(`(() => document.activeElement.tagName === 'H1' && document.title.startsWith(document.activeElement.textContent.trim()) ? 'ok' : 'foco en ' + document.activeElement.tagName + ', título «' + document.title + '»')()`);
  if (pagina !== 'ok') return mal('teclado: al cambiar de página, ' + pagina);

  // 3. Pestañas del Hexágono: → pasa a la siguiente y el foco la acompaña.
  await ir('hexagono/mapa', 500);
  await ev(`document.querySelector('.pestana[aria-selected="true"]').focus()`);
  await tecla('ArrowRight');
  const pest = await ev(`(() => { const a = document.activeElement; return a.matches('.pestana[aria-selected="true"]') && a.id === 'pestana-1' && a.tabIndex === 0 ? 'ok' : 'foco en ' + (a.id || a.tagName); })()`);
  if (pest !== 'ok') return mal('teclado: las flechas no mueven las pestañas del Hexágono (' + pest + ')');

  bien('teclado: Intro elige la opción enfocada y pasa de ejercicio, el foco sigue al enunciado y al título de cada página, y las pestañas van con flechas');
});

await paso('cambio de tema', async () => {
  await ir('inicio');
  const r = await ev(`(async () => {
    const html = document.documentElement;
    const antes = getComputedStyle(html).getPropertyValue('--papel');
    document.getElementById('boton-tema').click();
    // el primer fotograma de la transición: el tema nuevo tiene que nacer ya recortado
    let anim;
    for (let i = 0; i < 60 && !anim; i++) {
      await new Promise(requestAnimationFrame);
      anim = document.getAnimations().find((a) => a.effect && a.effect.pseudoElement === '::view-transition-new(root)');
    }
    if (!anim) return 'no hay animación del tema nuevo';
    // si la pone JS en ready, puede colarse un fotograma sin recortar: tiene que venir del CSS
    if (!(anim instanceof CSSAnimation) || anim.animationName !== 'revelarTema') return 'el círculo no lo anima el CSS (revelarTema)';
    const clip = getComputedStyle(html, '::view-transition-new(root)').clipPath;
    const radio = parseFloat((clip.match(/circle\\(([\\d.]+)px/) || [])[1]);
    if (!(radio < 50)) return 'el tema nuevo no nace recortado (clip-path: ' + clip + ')';
    await anim.finished;
    for (let i = 0; i < 30 && html.classList.contains('cambio-tema'); i++) await new Promise(requestAnimationFrame);
    if (html.classList.contains('cambio-tema')) return 'se queda la clase cambio-tema';
    if (getComputedStyle(html).getPropertyValue('--papel') === antes) return 'el tema no cambia';
    H.alternarTema();
    return 'ok';
  })()`);
  if (r !== 'ok') mal('cambio de tema: ' + r);
  else bien('el cambio de tema se abre en círculo desde el botón, sin fotograma previo con la página entera cambiada');
});

await paso('simulacro', async () => {
  await ir('examen');
  const r = await ev(`(() => {
    H.borrarProgreso();
    const plano = (s) => s.replace(/\\*\\*|\`/g, '');
    const boton = (texto) => [...document.querySelectorAll('#vista button')].find((b) => b.textContent.trim().startsWith(texto));
    document.querySelector('.fichas-selector .ficha').click();
    boton('Empezar').click();
    // la pregunta en pantalla y su ejercicio; se marca una opción buena o mala
    const marcar = (buena) => {
      const enunciado = document.querySelector('.ej-pregunta').textContent;
      const ej = [...H.ejercicios.values()].find((e) => e.tipo === 'test' && plano(e.pregunta) === enunciado);
      const quiero = plano(ej.opciones.find((o) => !!o.correcta === buena).texto);
      [...document.querySelectorAll('.opcion')].find((b) => b.querySelector('.opcion-texto').textContent === quiero).click();
      return ej.id;
    };
    const fallada = marcar(false);
    boton('Siguiente').click();
    const acertada = marcar(true);
    boton('Entregar').click();
    const ej = H.estado().ej;
    if ((H.estado().racha || 0) !== 0 || (H.estado().mejorRacha || 0) !== 0) return 'el simulacro toca la racha';
    if (Object.keys(ej).length !== 2) return Object.keys(ej).length + ' ejercicios registrados en vez de 2: las de en blanco cuentan';
    if (ej[fallada].caja !== 0 || ej[acertada].caja !== 1) return 'la fallada o la acertada no quedan bien registradas';
    if (!H.pendientes().some((e) => e.id === fallada)) return 'la fallada no va al repaso';
    if (!document.querySelector('.resumen-frase').textContent.includes('en blanco')) return 'el resumen no avisa de las que quedaron en blanco';
    const repasar = boton('Repasar la fallada');
    if (!repasar || repasar.classList.contains('secundario')) return 'falta «Repasar la fallada» como acción principal';
    repasar.click();
    if (document.querySelector('.resumen') || !document.querySelector('#vista .opcion')) return '«Repasar la fallada» no abre la ronda';
    return 'ok';
  })()`);
  // «Para profundizar» entra por defecto, y con él el día 1 tiene más de 10: el segundo simulacro saca primero las que no salieron
  await ir('inicio');
  await ir('examen');
  const r2 = await ev(`(() => {
    const boton = (texto) => [...document.querySelectorAll('#vista button')].find((b) => b.textContent.trim().startsWith(texto));
    if (boton('Incluir').getAttribute('aria-pressed') !== 'true') return '«Incluir Para profundizar» no está activo por defecto';
    const conTodo = boton('Empezar').textContent;
    boton('Incluir').click();
    if (conTodo === boton('Empezar').textContent) return 'el interruptor no cambia las preguntas en juego';
    boton('Incluir').click();
    const todas = H.dias[0].ejercicios.filter((e) => e.tipo === 'test' && e.examen);
    if (todas.length <= 10) return 'el día 1 necesita más de 10 preguntas de examen para probar la rotación';
    const temaDe = (id) => H.ejercicios.get(id).tema || id;
    const repiteTema = (ids) => new Set(ids.map(temaDe)).size !== ids.length;
    boton('Empezar').click(); boton('Entregar').click();
    const primera = H.estado().examenes.at(-1).ids;
    boton('Otro simulacro').click(); boton('Empezar').click(); boton('Entregar').click();
    const segunda = H.estado().examenes.at(-1).ids;
    if (primera.length !== 10) return 'el simulacro no guarda sus preguntas';
    if (repiteTema(primera) || repiteTema(segunda)) return 'sale más de una pregunta del mismo tema';
    // las que no salieron vuelven en el siguiente, salvo que otra de su tema ya ocupe el sitio
    const faltaban = todas.map((e) => e.id).filter((id) => !primera.includes(id));
    if (!faltaban.every((id) => segunda.some((s) => temaDe(s) === temaDe(id)))) return 'el segundo simulacro no saca las que aún no habían salido';
    return 'ok';
  })()`);
  // desde el historial: ver un simulacro con sus respuestas y repetirlo con las mismas preguntas
  await ir('inicio');
  await ir('examen');
  const r3 = await ev(`(() => {
    const boton = (texto) => [...document.querySelectorAll('#vista button')].find((b) => b.textContent.trim().startsWith(texto));
    boton('Empezar').click();
    document.querySelector('.opcion').click();
    boton('Entregar').click();
    const x = H.estado().examenes.at(-1);
    if (!Array.isArray(x.respuestas) || x.respuestas.filter((r) => r != null).length !== 1 || typeof x.segundos !== 'number') return 'el simulacro no guarda las respuestas ni el tiempo';
    boton('Otro simulacro').click();
    window.__ids = x.ids;
    return 'ok';
  })()`);
  // «Ver respuestas» es una página (#examen/<fecha>): atrás vuelve a la portada del examen, adelante a la revisión
  const r3b = r3 !== 'ok' ? r3 : await (async () => {
    await ev(`[...document.querySelectorAll('#vista a')].find((a) => a.textContent === 'Ver respuestas').click()`);
    await espera(400);
    const en = await ev(`(() => {
      if (!location.hash.startsWith('#examen/')) return '«Ver respuestas» no cambia la dirección (' + location.hash + ')';
      if (document.querySelectorAll('.revision li').length !== 10) return '«Ver respuestas» no enseña las 10 preguntas';
      if (document.querySelectorAll('.revision .revision-tuya').length < 9) return 'la revisión no marca las de en blanco';
      return 'ok';
    })()`);
    if (en !== 'ok') return en;
    await ev('history.back()');
    await espera(400);
    const atras = await ev(`location.hash === '#examen' && !document.querySelector('.revision') && [...document.querySelectorAll('#vista button')].some((b) => b.textContent.startsWith('Empezar')) ? 'ok' : 'atrás desde la revisión no vuelve a la portada del examen (' + location.hash + ')'`);
    if (atras !== 'ok') return atras;
    await ev('history.forward()');
    await espera(400);
    return ev(`(() => {
      if (!document.querySelector('.revision li')) return 'adelante no reabre la revisión';
      const boton = (texto) => [...document.querySelectorAll('#vista button')].find((b) => b.textContent.trim().startsWith(texto));
      boton('Repetir este examen').click();
      if (location.hash !== '#examen') return '«Repetir» deja la dirección de la revisión';
      if (!document.querySelector('.chuleta-boton').hidden) return 'al repetir desde la revisión se ve la chuleta';
      boton('Entregar').click();
      const y = H.estado().examenes.at(-1);
      if ([...y.ids].sort().join() !== [...window.__ids].sort().join()) return '«Repetir» no saca las mismas preguntas';
      return 'ok';
    })()`);
  })();
  // desde la corrección, el concepto ofrece volver al examen, y al volver la corrección sigue ahí
  await ev(`document.querySelector('.revision a.enlace').click()`);
  await espera(400);
  const r4 = await ev(`(() => {
    const v = document.querySelector('.volver');
    if (!v || !v.textContent.includes('Volver al examen')) return 'el concepto abierto desde la corrección no ofrece volver al examen';
    v.click();
    return 'ok';
  })()`);
  await espera(400);
  const r5 = r4 !== 'ok' ? r4 : await ev(`document.querySelector('.revision li') ? 'ok' : 'al volver del concepto no se reabre la corrección'`);
  await ir('inicio');
  await ev('H.borrarProgreso()');
  const fallo = [r, r2, r3b, r5].find((x) => x !== 'ok');
  if (fallo) mal('simulacro: ' + fallo);
  else bien('el simulacro entra con profundizar, no repite tema ni pregunta hasta agotarlas, no toca la racha ni registra las de en blanco, ofrece repasar las falladas, se puede revisar (atrás vuelve a la portada del examen) y repetir, y se vuelve a él desde un concepto');
});

await paso('repaso sin racha', async () => {
  // una fallada pendiente (un verdadero/falso) y una racha de 2 de la práctica normal
  await ev(`(() => {
    H.borrarProgreso();
    const ejs = [...H.ejercicios.values()];
    const vf = ejs.find((e) => e.tipo === 'vf');
    H.registrar(vf.id, false);
    ejs.filter((e) => e !== vf).slice(0, 2).forEach((e) => H.registrar(e.id, true));
  })()`);
  await ir('repaso');
  const r = await ev(`(() => {
    if (H.estado().racha !== 2) return 'la preparación no deja una racha de 2';
    const chip = document.querySelector('.sesion .racha');
    if (chip && !chip.hidden) return 'el repaso enseña la racha';
    document.dispatchEvent(new KeyboardEvent('keydown', { key: '2' }));
    if (!document.querySelector('.veredicto')) return 'no se ha podido responder el ejercicio del repaso';
    return H.estado().racha === 2 ? 'ok' : 'el repaso cambia la racha (' + H.estado().racha + ')';
  })()`);
  await ir('inicio');
  await ev('H.borrarProgreso()');
  if (r !== 'ok') mal('repaso: ' + r);
  else bien('el repaso cuenta para el progreso, pero no enseña ni toca la racha');
});

await paso('móvil', async () => {
  await tam(390, 800);
  const primero = await ev('H.dias[0].esenciales[0].id');
  const anchas = [];
  for (const r of ['inicio', 'dia-1', 'c-' + primero, 'glosario', 'solid', 'hexagono/mapa', 'hexagono/recorridos', 'examen']) {
    await ir(r);
    if (await desborda()) anchas.push(r);
    if (r === 'c-' + primero) await foto('movil-concepto');
  }
  if (anchas.length) mal('en móvil se salen del ancho: ' + anchas.join(', '));
  else bien('en móvil (390 px) nada se sale del ancho');
});

if (erroresPagina.length) mal('errores de la página:\n    ' + [...new Set(erroresPagina)].join('\n    '));
else bien('sin errores en la consola');

ws.close();
proc.kill();
console.log(fallos.length ? `\n${fallos.length} problema(s).` : '\nTodo bien.' + (FOTOS ? ' Capturas en ' + capturas : ''));
process.exit(fallos.length ? 1 : 0);
