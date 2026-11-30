# Análisis del arquetipo `ms-demo-sb4`

> Material complementario. **Requisitos:** días 1 (SOLID), 2 (puertos), 4 (adaptadores de
> salida), 6 (persistencia) y 7 (hexagonal vs vertical slice), y el
> [ejercicio Pizza ISP](../ejercicio-pizza-isp/).

---

## El contexto

Una empresa **X** entrega a otra empresa **Y** un arquetipo (`ms-demo-sb4`) con una
instrucción: **todos los microservicios de la aplicación se hacen así**.

El arquetipo es un CRUD de `User` (`id`, `name`, `email`) que:

- sigue una estructura hexagonal (`domain` / `application` / `infrastructure`),
- usa **Spring WebFlux** (Reactor, `Mono`/`Flux`) de punta a punta,
- guarda el mismo `User` en **tres** almacenes (MongoDB, Oracle por R2DBC y Redis), con tres
  controladores REST y doce *beans* de casos de uso para elegir cuál,
- publica y consume usuarios por **Kafka**,
- se protege como *resource server* OAuth2/JWT y audita con una librería corporativa.

Vosotros sois el equipo de **Y**: sois quienes vais a construir la aplicación a partir de
esa plantilla. Este análisis no es para burlarse de nadie. Es para que entendáis **qué
copiar, qué no y por qué**, con el código del arquetipo delante.

> Las rutas de fichero que se citan son relativas a
> `src/main/java/com/demo/sb4/` del arquetipo.

---

## Veredicto en una tabla

| # | Tema | Veredicto | Documento |
|---|---|---|---|
| 1 | Hexagonal como molde obligatorio para **todos** los microservicios | ❌ Error de base | [01](01-hexagonal-en-toda-la-app.md) |
| 2 | WebFlux/Reactor para APIs REST CRUD | ❌ Coste sin beneficio; Java 21 + *virtual threads* | [02](02-webflux-vs-virtual-threads.md) |
| 3 | `BaseRepository<T,K>` genérico | ❌ Rompe ISP y, por arrastre, LSP | [03](03-repositorio-generico-isp-lsp.md) |
| 4 | Dominio anémico, validación que no valida, ids y fechas | ❌ El hexágono no protege nada | [04](04-dominio-y-casos-de-uso.md) |
| 5 | Controladores por tecnología, errores y `PATCH` | ❌ La infraestructura se filtra al contrato | [05](05-adaptadores-rest-y-errores.md) |
| 6 | Consumidor Kafka *fire-and-forget* | ❌ Pérdida silenciosa de mensajes | [06](06-mensajeria-kafka.md) |
| 7 | Auditoría, seguridad, configuración, *health* y tests | ⚠️ Mezcla de cosas buenas y fallos serios | [07](07-transversales-auditoria-seguridad-config.md) |
| 8 | Lo que **sí** está bien | ✅ Copiadlo | [08](08-lo-que-esta-bien.md) |
| 9 | Propuesta: cómo debería ser el arquetipo | 🛠️ Qué construir en su lugar | [09](09-propuesta-de-arquetipo.md) |

---

## Los hallazgos más graves (resumen)

Además de los tres puntos de partida (hexagonal en todo, WebFlux, repositorio genérico),
el código tiene **bugs reales** que se replicarán en cada microservicio que se copie:

1. **Un `POST` puede sobrescribir a otro usuario.** El DTO acepta `id` del cliente y
   `save` hace *upsert* en Mongo y Redis. → [05](05-adaptadores-rest-y-errores.md)
2. **El mismo puerto se comporta distinto según el adaptador** (crear con id: Mongo inserta,
   Oracle falla). Eso es LSP roto en producción, no en teoría. → [03](03-repositorio-generico-isp-lsp.md)
3. **`PATCH` borra campos**: lo que no envías se guarda como `null`. → [05](05-adaptadores-rest-y-errores.md)
4. **`NotFoundException` devuelve 500**: no hay manejador de errores. → [05](05-adaptadores-rest-y-errores.md)
5. **Se pierden mensajes de Kafka**: *auto-commit* + `subscribe()` *fire-and-forget* +
   errores tragados. → [06](06-mensajeria-kafka.md)
6. **Se audita lo que no ha pasado**: la auditoría se dispara *antes* de que la operación
   se ejecute (y aunque falle). → [07](07-transversales-auditoria-seguridad-config.md)
7. **La validación es decorativa**: `validator.validate(user)` sobre una clase sin una sola
   restricción. → [04](04-dominio-y-casos-de-uso.md)
8. **Credenciales e IPs internas en el repositorio** (`application-local.yml`). →
   [07](07-transversales-auditoria-seguridad-config.md)
9. **Cero tests reales**: un `contextLoads()` que necesita Oracle, Mongo, Redis, Kafka y el
   servidor de identidad levantados. → [07](07-transversales-auditoria-seguridad-config.md)

---

## Cómo leer cada documento

Todos siguen el mismo esquema que el resto del curso:

1. **Qué hace el arquetipo**, con su código.
2. **Por qué es un problema** (o por qué está bien).
3. **Bad** → **Good** con código.
4. **Qué hacer en vuestro microservicio** (regla práctica).

---

## Mantra

> *"Una plantilla no es una arquitectura. La arquitectura se decide por servicio,
> mirando el problema; la plantilla solo debería quitar el trabajo repetitivo."*
