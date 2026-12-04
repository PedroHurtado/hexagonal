# Formato del contenido

Cada día del curso es un fichero `dia-0N.json`. `explorador.json` describe el
mapa del hexágono. `frases.json` (mantras y citas del material) lo genera
`tools/frases.mjs`; no se edita a mano. Tras editar cualquiera de ellos:

```bash
node plataforma/tools/validar.mjs 3     # valida dia-03.json (sin argumento: todo)
node plataforma/tools/build.mjs         # regenera data/contenido.js, que es lo que carga la web
```

## Texto

Todos los textos son texto plano en español con dos únicas marcas: `` `código` ``
entre comillas invertidas y `**negrita**`. Nada de HTML, enlaces ni listas
Markdown. Los bloques de código van en su propio campo, con `\n` entre líneas,
espacios (no tabuladores) y líneas de 78 caracteres como mucho.

## Fichero de un día

```json
{
  "dia": 1,
  "titulo": "Fundamentos",
  "subtitulo": "Una frase que diga qué se aprende este día.",
  "mantra": "El mantra del día.",
  "conceptos": [ ... 8 a 14 ... ],
  "ejercicios": [ ... 36 o más ... ]
}
```

### Concepto

Una tarjeta que se lee en un minuto. La web la muestra pieza a pieza (idea,
cada clave, ejemplo, trampa, mantra), así que cada pieza debe entenderse sola
y contener una única idea. Lo que no quepa no va en la tarjeta: vive en las
explicaciones de los ejercicios y en el documento de `fuente`.

```json
{
  "id": "d1-regla-dependencia",
  "titulo": "La regla de dependencia",
  "esencial": true,
  "zona": "todo",
  "idea": "La idea en una frase, dos como mucho (máx. 210 caracteres).",
  "detalle": ["2 o 3 claves, una idea por clave (máx. 210 caracteres cada una).", "..."],
  "ejemplo": { "titulo": "Opcional", "codigo": "máx. 12 líneas" },
  "trampa": "Opcional: el error típico (máx. 200).",
  "mantra": "Opcional: la frase para recordarlo (máx. 170).",
  "fuente": "docs/day-01/04-introduccion-arquitectura-hexagonal.md",
  "enClase": true
}
```

- `esencial`: `true` en los 4–6 conceptos que sostienen el día. Van los
  primeros de la lista y en el orden en que conviene aprenderlos; los demás
  aparecen plegados en «Para profundizar».
- `zona`: dónde vive el concepto; es lo que colorea el mini-hexágono de la
  tarjeta. `dominio`, `aplicacion` (puertos y casos de uso), `entrada`
  (adaptadores de entrada), `salida` (adaptadores de salida), `fuera`
  (infraestructura en general: configuración, cableado, módulos, frameworks)
  o `todo` (principios y decisiones que afectan al hexágono entero).
- `id`: `d<dia>-<slug>` en minúsculas.
- `fuente`: ruta real, relativa a la raíz del repo, del documento del que sale.
- `enClase`: solo `true` si consta en las notas de clase que el formador lo
  recalcó. Si no consta, se omite.

### Ejercicio: campos comunes

```json
{
  "id": "d1-e01",
  "tipo": "test",
  "concepto": "d1-regla-dependencia",
  "dificultad": 1,
  "explicacion": "Lo que hay que llevarse, se acierte o no (30–520 caracteres)."
}
```

- `id`: `d<dia>-eNN`, único.
- `concepto`: id de un concepto del mismo día. Cada concepto necesita al menos
  2 ejercicios.
- `dificultad`: 1 (reconocer), 2 (aplicar), 3 (decidir con matices).
- `enClase`: opcional, igual que en los conceptos.

Mínimos por día: 36 ejercicios; `test` ≥ 10 (≥ 8 con `examen: true`), `vf` ≥ 3,
`multi` ≥ 2, `clasificar` ≥ 3, `emparejar` ≥ 2, `ordenar` ≥ 2, `huecos` ≥ 2,
`cazar` ≥ 3, `dependencia` ≥ 3.

### Tipos

**`test`**: una sola respuesta correcta. 3–4 opciones, cada una con su `porque`
(por qué es correcta o por qué no). La web baraja las opciones, así que no vale
«todas las anteriores». `examen: true` la mete en el simulacro de examen: exige
4 opciones y que se entienda sin contexto. `codigo` es opcional. `tema`
(minúsculas y guiones) agrupa preguntas de examen casi iguales, aunque sean de
días distintos: en un mismo simulacro solo sale una de cada `tema`.

```json
{ "tipo": "test", "examen": true,
  "pregunta": "¿Quién define un puerto de salida?",
  "codigo": "opcional",
  "opciones": [
    { "texto": "La aplicación", "correcta": true, "porque": "La interfaz es de quien la necesita." },
    { "texto": "El adaptador", "porque": "El adaptador la implementa, no la define." },
    { "texto": "El framework", "porque": "Spring solo cablea." },
    { "texto": "La base de datos", "porque": "Es un sistema externo." }
  ] }
```

**`multi`**: marcar todas las correctas. 4–7 opciones con `porque`; al menos una
correcta y una incorrecta. Va muy bien para «¿qué ficheros hay que tocar si…?».

```json
{ "tipo": "multi", "pregunta": "…", "opciones": [ { "texto": "…", "correcta": true, "porque": "…" }, { "texto": "…", "porque": "…" } ] }
```

**`vf`**: verdadero o falso.

```json
{ "tipo": "vf", "afirmacion": "El dominio puede importar `jakarta.persistence`.", "respuesta": false }
```

**`clasificar`**: repartir 4–10 tarjetas en 2–5 categorías.

```json
{ "tipo": "clasificar", "enunciado": "¿En qué paquete vive cada pieza?",
  "categorias": [ { "id": "dom", "nombre": "domain" }, { "id": "app", "nombre": "application" } ],
  "items": [ { "texto": "`Dinero`", "categoria": "dom", "porque": "Opcional." } ] }
```

**`emparejar`**: 3–6 parejas. Ningún `izq` ni `der` repetido.

```json
{ "tipo": "emparejar", "enunciado": "Une cada síntoma con su causa.",
  "pares": [ { "izq": "Modelo anémico", "der": "La lógica vive en los servicios" } ] }
```

**`ordenar`**: 4–8 pasos, escritos ya en el orden correcto. Solo puede haber un
orden defendible. Si lo que se ordena no ocurre en el tiempo (módulos,
capas…), `ayuda` (15–140 caracteres) sustituye a «Toca los pasos en el orden en
que ocurren» y dice qué va en el 1 y qué al final.

```json
{ "tipo": "ordenar", "enunciado": "Ordena el viaje de una petición.", "pasos": ["Primero", "Segundo", "Tercero", "Cuarto"] }
```

**`huecos`**: código (o texto) con huecos `{{1}}`, `{{2}}`… que se rellenan
eligiendo entre opciones. 1–5 huecos, cada uno con 2–4 distractores.

```json
{ "tipo": "huecos", "enunciado": "Completa el caso de uso.",
  "codigo": "public class ConfirmarPedidoService implements {{1}} {\n    private final {{2}} pedidos;\n}",
  "huecos": {
    "1": { "correcta": "ConfirmarPedidoUseCase", "distractores": ["PedidoRepository", "JpaRepository"], "porque": "Opcional." },
    "2": { "correcta": "PedidoRepository", "distractores": ["PedidoJpaRepository", "EntityManager"] }
  } }
```

**`cazar`**: código de 5–30 líneas en el que hay que señalar las 1–4 líneas que
rompen la arquitectura. `linea` cuenta desde 1. `contexto` dice dónde vive el
fichero, que suele ser lo que decide si una línea es culpable.

```json
{ "tipo": "cazar", "enunciado": "Marca las líneas que no deberían estar en el dominio.",
  "contexto": "domain/model/Pedido.java",
  "codigo": "package com.curso.pedidos.domain.model;\n\nimport jakarta.persistence.Entity;\n\n@Entity\npublic class Pedido {\n}",
  "culpables": [ { "linea": 3, "porque": "El dominio no importa JPA." }, { "linea": 5, "porque": "…" } ] }
```

**`dependencia`**: ¿puede la pieza de origen depender de la de destino? La web
dibuja la flecha sobre el hexágono. `relacion` es opcional (por defecto
«importa»; otras: «implementa», «inyecta», «anota con», «extiende»).

```json
{ "tipo": "dependencia",
  "origen": { "zona": "servicio", "nombre": "ConfirmarPedidoService" },
  "relacion": "inyecta",
  "destino": { "zona": "adaptador-out", "nombre": "PedidoJpaRepository" },
  "permitida": false }
```

Zonas: `dominio`, `puerto-in`, `puerto-out`, `servicio` (application.service),
`adaptador-in`, `adaptador-out`, `config`, `framework` (Spring, JPA, Jackson…),
`jdk`. El origen nunca es `framework` ni `jdk`.

## glosario.json

Los términos técnicos que la web subraya y explica al pulsarlos. Un array:

```json
[ {
  "id": "webmvctest",
  "termino": "@WebMvcTest",
  "variantes": ["@WebMvcTest", "WebMvcTest"],
  "definicion": "Qué es y para qué sirve en esta arquitectura (60–240 caracteres).",
  "dia": 5,
  "fuente": "docs/day-05/04-testing-de-infraestructura.md",
  "concepto": "d5-..."
} ]
```

- `variantes`: las formas exactas que se subrayan, como palabra completa. Si
  llevan mayúsculas o `@` (siglas, anotaciones, clases) distinguen mayúsculas;
  si no, no. Una variante solo puede pertenecer a un término.
- `concepto`: opcional; el concepto que lo explica, enlazado desde la pista.
- `basico`: opcional; `true` para el vocabulario de la propia arquitectura
  (puerto, entidad, OCP…). Se marca igual, pero con un subrayado más tenue.
- La web marca todas las apariciones de cada término, salvo dentro de bloques
  de código, botones, enlaces y títulos. En los
  ejercicios las pistas aparecen al corregir, para no regalar la respuesta.

## explorador.json

```json
{
  "nodos": [ {
    "id": "Pedido", "nombre": "Pedido", "zona": "dominio", "paquete": "domain.model",
    "rol": "Agregado raíz", "queHace": "Qué hace y por qué está ahí.",
    "depende": "De qué puede depender y de qué no.",
    "fichero": "code/pedidos-hexagonal/src/main/java/com/curso/pedidos/domain/model/Pedido.java",
    "fragmento": "código real del fichero, máx. 20 líneas",
    "claves": ["0 a 4 detalles en los que fijarse"]
  } ],
  "flujos": [ {
    "id": "confirmar-pedido", "titulo": "Confirmar un pedido", "resumen": "…",
    "pasos": [ { "nodo": "PedidoController", "accion": "Traduce HTTP a un comando", "detalle": "…", "dato": "ConfirmarPedidoCommand" } ]
  } ],
  "legacy": [ {
    "id": "PedidoServiceLegacy", "nombre": "PedidoService", "capa": "service", "queHace": "…",
    "fichero": "code/pedidos-legacy/src/main/java/com/curso/pedidos/service/PedidoService.java",
    "problemas": ["…"]
  } ],
  "cambios": [ {
    "id": "cambiar-bd", "titulo": "Cambiar la base de datos", "descripcion": "…", "moraleja": "…",
    "hexagonal": { "afectados": [ { "id": "PedidoPersistenceAdapter", "porque": "…" } ], "nota": "…" },
    "capas": { "afectados": [ { "id": "PedidoServiceLegacy", "porque": "…" } ], "nota": "…" }
  } ]
}
```

Zonas de nodo: `actor`, `adaptador-in`, `puerto-in`, `servicio`, `dominio`,
`puerto-out`, `adaptador-out`, `config`, `externo`. Los nodos `actor` y
`externo` (navegador, PostgreSQL…) no llevan `paquete`, `depende`, `fichero`
ni `fragmento`. Capas legacy: `controller`, `service`, `repository`, `entity`,
`util`.

## solid.json

La chuleta de SOLID (`#solid`): una ficha por principio, en el orden S, O, L,
I, D. Lo que dice cada ficha sale de `docs/day-01/02-principios-de-diseno-clave.md`
y de los días donde el principio reaparece en el hexágono.

```json
{
  "entradilla": "...", "bisagra": "...", "fuente": "docs/day-01/...",
  "principios": [ {
    "id": "srp", "letra": "S", "siglas": "SRP", "nombre": "Responsabilidad única",
    "cita": "La definición del material (20–170)", "autor": "Robert C. Martin",
    "resumen": "La idea en pocas palabras (10–60)",
    "sintoma": "Cómo se rompe (40–210)", "arreglo": "Cómo se arregla en Pedidos (40–210)",
    "trampa": "Opcional (40–240)",
    "hexagono": [ { "dia": 3, "texto": "Dónde reaparece (30–170)" } ],
    "ejemplo": { "titulo": "...", "codigo": "máx. 12 líneas" },
    "conceptos": ["d1-..."],
    "clave": true
  } ]
}
```

- `id`: el del término del glosario (`srp`, `ocp`…); su pista enlaza aquí.
- `hexagono`: de 1 a 3 entradas. `conceptos`: tarjetas que enlazan a la ficha.
- `clave`: marca la ficha destacada (la **D**).
