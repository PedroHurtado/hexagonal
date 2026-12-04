# Cuaderno Hexagonal

Web de estudio del curso. Cada concepto es una tarjeta corta que se va
construyendo paso a paso y tres ejercicios para comprobar que se ha entendido.
No hay que escribir código: se lee, se clasifica, se ordena y se señala qué
rompe la arquitectura.

## Abrirla

Doble clic en `index.html`. No necesita servidor, instalación ni conexión (sin
conexión solo cambian las tipografías). El progreso se guarda en el navegador;
desde el pie de la portada se puede exportar a un fichero `.json` e importarlo
en otro navegador u ordenador.

## Qué hay

| Sección | Para qué |
|---|---|
| **Curso** | Los ocho días. En cada uno, primero los conceptos esenciales y, plegados, los de profundizar. |
| **Repaso** | Solo los ejercicios fallados; en cuanto aciertas uno, sale de la lista. |
| **Examen** | Simulacro de 10 preguntas tipo test, sin pistas hasta entregar. Por defecto entra también «Para profundizar» (se puede quitar). No repite preguntas hasta que han salido todas, ni junta dos del mismo `tema` (las casi iguales). Las falladas van al repaso y se pueden repasar al momento; las que se dejan en blanco no cuentan como fallo. Cada simulacro del historial se puede revisar con tus respuestas y repetir con las mismas preguntas. |
| **SOLID** | Chuleta de los cinco principios: qué dicen, cómo se rompen, cómo se arreglan en Pedidos y dónde reaparecen en el hexágono. Se entra desde la portada y desde las pistas de SOLID, SRP, OCP, LSP, ISP y DIP. Además, el botón flotante **SOLID** (abajo a la derecha, en todas las páginas salvo el examen) abre las cinco letras sin salir de donde estás. |
| **Glosario** | Los términos técnicos en dos líneas, con buscador. En las tarjetas aparecen subrayados: al pulsarlos se abre su definición. Se entra desde la portada. |
| **Hexágono** | Mapa de `code/pedidos-hexagonal`, recorridos de una petición, radio de impacto de un cambio frente a `code/pedidos-legacy` y el agregado `Pedido` en vivo. |

Las clases y ficheros del proyecto que se nombran en el texto (`PedidoController`,
`Pedido.confirmar()`, `docs/day-02/…`) se abren en un visor con colores de
sintaxis: el código salta al método nombrado, y sus clases llevan a su fichero.
El material de `docs/` se ve maquetado.

Un concepto pasa a «dominado» al acertar tres ejercicios distintos suyos.

Se puede usar entera con el teclado. En los ejercicios, las teclas 1–9 eligen
opción e Intro comprueba y pasa al siguiente. Si llegas a un botón con Tab,
Intro lo pulsa, como en cualquier web. En el Hexágono, ← y → recorren los pasos
y cambian de pestaña. Escape cierra la chuleta, la pista del glosario y el visor.

Los aciertos seguidos forman una racha, que se guarda entre sesiones y se
reinicia al fallar. Solo cuenta la práctica de conceptos y días: el repaso y el
simulacro suman al progreso, pero no tocan la racha. Se celebra a las 3, 5 y 10 seguidas, al batir tu récord, al
dominar un concepto y en las rondas sin fallos.

El color es siempre el mismo para cada zona: ámbar el dominio, verde azulado la
aplicación, ciruela los adaptadores y gris lo de fuera. El mini-hexágono de
cada tarjeta indica dónde vive el concepto.

## Cambiar o añadir contenido

El contenido está en `contenido/*.json` (formato en
[contenido/README.md](contenido/README.md)). Después de tocarlo:

```bash
node plataforma/tools/validar.mjs    # comprueba el formato
node plataforma/tools/build.mjs      # regenera data/contenido.js, que es lo que carga la web
node plataforma/tools/probar.mjs     # recorre la web en un Chrome sin ventana (--fotos: capturas)
```

`build.mjs` también copia `code/` y `docs/` para el visor: vuelve a ejecutarlo
tras traer cambios del repo del curso.

`node plataforma/tools/frases.mjs` vuelve a extraer los mantras y las citas de
`docs/`. Solo hace falta Node; no hay dependencias.

## Estructura

```
index.html        la página
css/ js/          estilos y motor (nucleo, ejercicios, hexagono, ficheros, glosario, solid, racha, app)
data/contenido.js generado por tools/build.mjs
data/ficheros.js  generado por tools/build.mjs con code/ y docs/ (se carga al abrir el visor)
contenido/        la fuente: un JSON por día, explorador.json, frases.json, glosario.json y solid.json
tools/            validar, build, probar, frases, y ciego + corregir para revisar las claves
```

`tools/ciego.mjs N` genera los ejercicios del día N sin respuestas y
`tools/corregir.mjs N` compara las respuestas de quien los resuelva a ciegas
con la clave. Sirve para detectar claves erróneas y ejercicios ambiguos.

Para trabajar en la plataforma con un agente, la skill
[`.claude/skills/cuaderno-hexagonal`](../.claude/skills/cuaderno-hexagonal/SKILL.md)
recoge los criterios y los pasos de cada tarea habitual.
