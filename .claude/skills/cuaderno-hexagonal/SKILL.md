---
name: cuaderno-hexagonal
description: Mantener la web de estudio de `plataforma/` (Cuaderno Hexagonal) a partir de `docs/` y `code/`. Úsala para cualquier cambio en `plataforma/`, para actualizarla cuando cambien `docs/` o `code/`, para llevar a las tarjetas lo que se recalcó en una clase, para añadir o rehacer el contenido de un día, o para tocar su motor (JS/CSS).
---

# Cuaderno Hexagonal

Web estática de autoestudio del curso «Arquitectura Hexagonal con Java y Spring
Boot». El contenido sale del material del curso (`docs/day-0N/`, `code/`) y se
abre con doble clic en `plataforma/index.html`, por `file://`.

Esta skill dice **cómo trabajar**. El formato de los datos y las herramientas
están documentados en sus README; léelos en vez de suponerlo:

- [plataforma/README.md](../../../plataforma/README.md): qué hace la web, estructura y herramientas.
- [plataforma/contenido/README.md](../../../plataforma/contenido/README.md): formato de cada JSON y límites (los aplica `validar.mjs`).

## Criterios de la plataforma (no negociables)

- **Digerible**: pocas ideas, una por pieza, paso a paso. Antes recortar que añadir.
  4–6 conceptos esenciales por día y el resto plegado en «Para profundizar».
- **Sin picar código realista**: se lee, se clasifica, se ordena, se señala la
  línea que rompe la arquitectura. Solo el código necesario para un concepto.
- **El material manda**: `docs/` y `code/` son la fuente de verdad. Lo que se dice
  en clase solo complementa (énfasis, ejemplos, matices). Si chocan, gana el
  material; el choque puede convertirse en un ejercicio trampa que lo aclare.
- **Una acción clara por pantalla** y buena presentación: entra por los ojos.
- Textos en español claro, sin HTML; solo `` `código` `` y `**negrita**`.
- **Un ejercicio solo pregunta lo que su tarjeta cuenta.** Si la respuesta
  depende de algo que la tarjeta no explica, o cada opción del ejercicio
  necesita un código o término que no se ha explicado, falta una clave o sobra
  la opción. Mientras se responde no hay pistas de glosario, así que un código
  HTTP lleva su significado entre paréntesis: «HTTP 429 (demasiadas peticiones)».

## Reglas que protegen el progreso de quien estudia

El progreso se guarda en `localStorage` (clave `cuaderno-hexagonal-v1`) por id.

- **No cambies ni borres ids** de conceptos ni de ejercicios. Para quitar un
  ejercicio malo, reescríbelo manteniendo su id y tipo.
- Los ejercicios nuevos van **al final** del día con el siguiente id libre
  (`d3-e58` → `d3-e59`).
- Si añades campos al estado, dales un valor por defecto en `vacio()` de
  `js/nucleo.js`, para que los estados antiguos sigan cargando.

## Flujo de trabajo común

1. Edita `plataforma/contenido/*.json` (o el motor en `js/`, `css/`).
2. `node plataforma/tools/validar.mjs [N]` comprueba el formato y los límites.
3. `node plataforma/tools/build.mjs` regenera `data/contenido.js` y
   `data/ficheros.js`, que son lo que carga la web. Se commitean.
4. `node plataforma/tools/probar.mjs` abre la web en un Chrome sin ventana y la
   recorre entera. `--fotos` guarda capturas en `plataforma/.tmp/capturas/`,
   para mirarlas con la herramienta de leer imágenes cuando cambies el aspecto.
5. Commit pequeño y de un solo tema. No hagas push sin que te lo pidan.

## Tareas

### Actualizar cuando cambie el material

Cada vez que cambien `docs/` o `code/` (un commit del curso, un `git pull`…):

1. `git diff --stat <antes>..HEAD -- docs code` para ver qué cambió.
2. Ejecuta `build.mjs` siempre: el visor de ficheros es una copia de `code/` y
   `docs/` hecha al compilar, y no se actualiza sola.
3. `validar.mjs` avisa si un `fuente` o un `fichero` apunta a una ruta que ya no
   existe.
4. Si cambió un documento de un día, revisa los conceptos cuyo `fuente` lo usa.
   Si un `.java` del ejemplo cambió, revisa los nodos de `explorador.json` que
   lo citan, porque su `fragmento` es una copia.
5. Si hay un día nuevo en `docs/`, ve a «Contenido de un día».

### Llevar a las tarjetas lo que se recalcó en clase

Parte de lo que te den: notas, un resumen o la transcripción de la sesión.
Pídelas si no las tienes; no te inventes lo que se dijo en clase. Si hay
transcripción, úsala solo para aclarar lo que las notas dejen ambiguo.

1. Lista los conceptos del día con su idea y sus claves, y los temas de los
   ejercicios. Así sabes qué ya está cubierto.
2. Busca solo los **huecos**: lo que el formador recalcó o matizó y no aparece.
   Compruébalo en `docs/` antes de darlo por bueno.
3. Usa la vía más ligera:
   - poner `enClase: true` en los conceptos que el formador recalcó;
   - reescribir una clave existente, sin pasar de 3 claves ni de 210 caracteres;
   - añadir ejercicios nuevos con `enClase: true`, por ejemplo un `vf` o un `test`
     sobre el matiz, con una explicación que cite lo de clase.
4. Deja fuera las anécdotas, la logística, la trivia y los adelantos de otros días.
5. Cuenta qué entró, qué dejaste fuera y si hubo choques con el material.

### Contenido de un día (nuevo o rehecho)

1. Lee `docs/day-0N/` entero y el código que cita.
2. Escribe `contenido/dia-0N.json` según el formato del README: conceptos
   esenciales primero, en orden de aprendizaje; 36 ejercicios o más que mezclen
   tipos, unos 3 o más por concepto.
3. Añade al `glosario.json` los términos técnicos nuevos del día.
4. `node plataforma/tools/frases.mjs` vuelve a extraer los mantras de `docs/`.
5. Revisa las claves a ciegas: `tools/ciego.mjs N` genera los ejercicios sin
   respuestas. Pide a un subagente que los resuelva sin ver la clave y que
   escriba `plataforma/.tmp/respuestas-dia-0N.json`. `tools/corregir.mjs N`
   lista las discrepancias. Cada discrepancia es una clave errónea o un
   ejercicio ambiguo: corrígelo hasta que no quede ninguna.

### Tocar el motor (js/css)

- JavaScript sin dependencias ni compilación, todo colgado de `window.H`. La web
  se abre por `file://`, así que no puede hacer `fetch` a ficheros locales: los
  datos llegan como `<script>` generados por `build.mjs`.
- El orden de los scripts en `index.html` importa:
  `nucleo → hexagono → ejercicios → ficheros → glosario → solid → racha → app`.
- Lo que se pinta con texto del contenido pasa por `H.texto` (las dos marcas) y,
  después, por `H.glosar(nodo)`, que pone las pistas del glosario y enlaza los
  ficheros al visor. Nunca dentro de un SVG.
- La memoria de navegación (scroll, secciones abiertas, pestañas, la tarjeta a
  medias) vive en el objeto `recuerdo` de `app.js`, en memoria y no en la URL.
  Solo usan la URL las pestañas del Hexágono (`#hexagono/<pestaña>`) y la
  revisión de un simulacro (`#examen/<fecha>`), que así tiene su «atrás».
- Respeta `prefers-reduced-motion` en las animaciones nuevas y prueba los dos
  temas, claro y oscuro. Los `scrollIntoView` y `scrollTo` con `smooth` también:
  el CSS no los para.
- Accesibilidad con teclado y lector de pantalla:
  - Si repintas y el botón pulsado desaparece, devuelve el foco: al control
    equivalente, o con `H.enfocar(el)` al enunciado o al título.
  - Intro solo es «comprobar / siguiente» si el foco no está en un control
    al que se ha llegado con el teclado (`:focus-visible`).
  - Un estado que solo se ve por color lleva `aria-pressed`, o texto en `.solo-lector`.
  - Para el resultado, usa las clases `es-correcta` y `es-fallo`:
    `H.marcarResultado` les añade el texto para el lector.
- Para un comportamiento nuevo, añade su comprobación a `probar.mjs` si se puede
  automatizar en pocas líneas.
