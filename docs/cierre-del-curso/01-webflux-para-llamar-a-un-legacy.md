# 1 — WebFlux para llamar a un legacy: la locura

> *"Premature optimization is the root of all evil."* — Donald Knuth (1974)

> Complementa el análisis del arquetipo:
> [02 — WebFlux vs hilos virtuales](../analisis-arquetipo-ms-demo-sb4/02-webflux-vs-virtual-threads.md).
> Allí se habla de WebFlux en general. Aquí, del caso concreto del cliente.

---

## 1. El escenario

El cliente tiene un microservicio con **Spring WebFlux** (Reactor, Netty, `Mono`/`Flux`).
Y ese servicio hace **una sola cosa**: recibir una petición, **llamar a un sistema
legacy** (un monolito, un SOAP, un mainframe detrás de un bus, una base de datos
antigua…) y devolver la respuesta.

```
 Cliente ──HTTP──▶ [ Microservicio WebFlux ] ──HTTP/SOAP/JDBC──▶ [ LEGACY ]
                     event loop Netty                             200 hilos
                     4 hilos (1 por core)                         3 s por petición
```

La pregunta que hay que hacer en voz alta es: **¿qué problema resuelve aquí la
programación reactiva?** La respuesta es: ninguno. Veamos por qué.

---

## 2. Por qué es una locura

### 2.1 El cuello de botella es el legacy, y Reactor no lo acelera

La **ley de Little** dice: `concurrencia = throughput × latencia`.

Si el legacy tarda **3 s** por petición y solo acepta **200** peticiones a la vez, su
techo es **~66 peticiones/segundo**. Da igual que delante pongas WebFlux, hilos virtuales
o un servidor de 1990: **el sistema entero no pasará de 66 req/s**.

Lo único que consigue un frontal capaz de aceptar 10 000 peticiones concurrentes delante de
un legacy que acepta 200 es **acumular 9 800 peticiones esperando** hasta que salten los
*timeouts*. No es escalar: es tener una cola más grande delante del mismo embudo.

### 2.2 La *backpressure* no cruza la red hasta el legacy

El gran argumento de Reactive Streams es la **contrapresión**: el consumidor le dice al
productor "dame solo N". Eso funciona **dentro** de la JVM, entre operadores. Pero:

- el legacy no habla Reactive Streams; habla HTTP/1.1, SOAP o JDBC,
- HTTP/1.1 petición-respuesta no tiene un canal para decir "más despacio",
- el cliente que llama al microservicio tampoco la respeta: reintenta.

Resultado: pagas el modelo de programación de la *backpressure* y **no tienes
backpressure** donde importa.

### 2.3 El cliente del legacy casi siempre es bloqueante

JAX-WS para SOAP, JDBC para la base de datos antigua, el SDK del proveedor, el `RestTemplate`
heredado… Todos **bloquean el hilo**. En WebFlux hay tres maneras de llamarlos, y las tres
son malas:

**a) Llamarlo directamente** → bloqueas uno de los 4 hilos del *event loop* de Netty. Con 4
peticiones lentas a la vez, **el servicio entero deja de responder**, incluido el
`/actuator/health`. Kubernetes lo reinicia. Bucle de reinicios.

**b) Usar `.block()`** → en un hilo de Netty, Reactor lanza
`IllegalStateException: block()/blockFirst()/blockLast() are blocking, which is not supported in thread reactor-http-nio-2`.
Si no lo lanza (porque estás en otro *scheduler*), estás en el caso (a).

**c) Envolverlo "bien"** con `Mono.fromCallable(...).subscribeOn(Schedulers.boundedElastic())`:

```java
// ❌ Lo "correcto" en reactivo… que es un pool de hilos de plataforma de toda la vida
public Mono<PedidoLegacy> consultar(String id) {
    return Mono.fromCallable(() -> soapClient.consultarPedido(id))   // bloquea
               .subscribeOn(Schedulers.boundedElastic())             // 10 × núcleos hilos
               .timeout(Duration.ofSeconds(5));
}
```

`boundedElastic` es un **pool de hilos de plataforma** (por defecto 10 × núcleos, con cola
de 100 000 tareas). Has **reconstruido el modelo "un hilo por petición"** que querías
evitar, solo que ahora:

- con 4 núcleos tienes **40 hilos** para llamar al legacy (Tomcat clásico tenía 200),
- cada petición salta de hilo dos veces (Netty → elastic → Netty),
- y encima tienes que escribir y mantener código reactivo.

### 2.4 El coste: lo pagas todo el rato, en todo el equipo

| Concepto | Imperativo | Reactivo |
|---|---|---|
| Leer el código | El orden de las líneas es el orden de ejecución | Hay que leer una cadena de operadores |
| Trazas de error | Pila completa: controlador → servicio → cliente | Pila de Reactor (`onNext`, `FluxMap`…) sin tu código |
| Depurar | *Breakpoint* y paso a paso | El *breakpoint* se ejecuta al ensamblar, no al ejecutar |
| Logs con *trace id* (MDC) | `ThreadLocal` funciona | Hay que configurar *context propagation* |
| Transacciones | `@Transactional` | Transacciones reactivas (R2DBC), más delicadas |
| Tests | JUnit + AssertJ | `StepVerifier`, tiempo virtual… |
| Errores típicos | — | Efectos al ensamblar, `subscribe()` olvidado, bloqueos escondidos |
| Contratar / formar | Cualquier dev Java | Hace falta experiencia específica |
| Hexagonal | Los puertos devuelven tipos de dominio | `Mono`/`Flux` acaban en los puertos del dominio |

Y todo esto **para no ganar nada**, porque el límite lo pone el legacy (2.1).

### 2.5 Lo que de verdad protege al legacy

El legacy no necesita que el frontal sea reactivo. Necesita que **no le lleguen más
peticiones de las que aguanta**. Eso se hace con:

- un **límite de concurrencia** (*bulkhead*) igual a la capacidad del legacy,
- **timeouts** de conexión y de lectura,
- un ***circuit breaker*** para dejar de llamar cuando está caído,
- y, si hace falta, **caché** de lo que no cambia.

Ninguna de esas cosas requiere Reactor.

---

## 3. Java 21 y los hilos virtuales

### 3.1 Qué son

Un **hilo virtual** (JEP 444, estable en Java 21) es un `java.lang.Thread` que **no está
atado a un hilo del sistema operativo**. La JVM lo monta sobre un pequeño grupo de hilos
"portadores" (uno por núcleo, un `ForkJoinPool`). Cuando el hilo virtual se bloquea en E/S
(socket, fichero, `sleep`, `lock`), la JVM **lo desmonta**: guarda su pila en el *heap* y el
hilo portador queda libre para otro hilo virtual. Cuando llega la respuesta, se vuelve a
montar y continúa.

```
Hilos de plataforma (clásico)              Hilos virtuales (Java 21)
  1 petición = 1 hilo del SO                 1 petición = 1 hilo virtual
  ~1 MB de pila reservada                    unos cientos de bytes – pocos KB, en el heap
  bloquear = hilo del SO parado              bloquear = desmontar, el portador sigue
  máx. práctico: miles                       máx. práctico: millones
```

Es exactamente lo que WebFlux hace por debajo (liberar el hilo mientras se espera E/S),
**pero lo hace la JVM, no tu código**.

### 3.2 Ventajas frente a WebFlux

1. **Código imperativo normal.** `var p = legacy.consultar(id); return map(p);`. Sin `Mono`,
   sin `flatMap`, sin `subscribeOn`.
2. **Las librerías bloqueantes vuelven a ser válidas:** JDBC, JPA, JAX-WS, `RestClient`,
   SDKs de terceros. No hace falta un driver "reactivo" de cada cosa.
3. **Trazas, depuración y perfiladores** funcionan como siempre (JFR, `jstack`, *breakpoints*).
4. **`ThreadLocal`/MDC/`@Transactional`/Spring Security** siguen funcionando.
5. **Activarlo en Spring Boot 3.2+ es una línea:**

   ```properties
   spring.threads.virtual.enabled=true
   ```

   Tomcat, `@Async`, `@Scheduled`, los *listeners* de Kafka/RabbitMQ y el
   `SimpleAsyncTaskExecutor` pasan a usar hilos virtuales.
6. **El dominio no se entera.** Los puertos devuelven `Pedido`, no `Mono<Pedido>`: la regla
   de dependencias del hexágono se mantiene.
7. **Concurrencia estructurada** para llamar a varios sistemas en paralelo
   (`StructuredTaskScope`, *preview* en 21) o simplemente
   `Executors.newVirtualThreadPerTaskExecutor()`.

### 3.3 Lo que no hacen (matices honestos)

- **No aceleran el legacy** ni el código que consume CPU. Solo hacen barato **esperar**.
- **El límite sigue siendo el recurso de abajo**: el pool de conexiones a BD o la capacidad
  del legacy. Por eso hay que poner el *bulkhead* (abajo).
- ***Pinning* en Java 21–23:** un hilo virtual que hace E/S **dentro de un bloque
  `synchronized`** no se desmonta y bloquea su portador. Se detecta con el evento JFR
  `jdk.VirtualThreadPinned` (o `-Djdk.tracePinnedThreads=full`). **Java 24 lo resolvió**
  (JEP 491). En 21: usar `ReentrantLock` en el código propio y librerías actualizadas.
- **No se meten en un pool.** Un hilo virtual se crea por tarea y se tira. Para limitar
  concurrencia se usa un `Semaphore`, no un pool pequeño.
- **Cuidado con `ThreadLocal` como caché** de objetos pesados: con un millón de hilos hay un
  millón de copias.

---

## 4. Bad → Good

### ❌ Bad — WebFlux para hacer de pasarela a un legacy

```java
@RestController
@RequestMapping("/api/pedidos")
class PedidoController {

    private final WebClient legacy;

    @GetMapping("/{id}")
    Mono<PedidoResponse> consultar(@PathVariable String id) {
        return legacy.get().uri("/pedidos/{id}", id)
                .retrieve()
                .bodyToMono(PedidoLegacyDto.class)
                .map(PedidoResponse::from)
                .doOnNext(r -> auditoria.registrar(id))   // ¿bloquea? nadie lo sabe
                .onErrorResume(WebClientResponseException.NotFound.class,
                               e -> Mono.error(new PedidoNoEncontrado(id)));
    }
}
```

Problemas: `auditoria.registrar` puede bloquear el *event loop*; el legacy recibe
**tantas peticiones como lleguen**, sin límite; `Mono` se propaga hacia el caso de uso; y el
equipo tiene que mantener Reactor para hacer un `GET`.

### ✅ Good — Spring MVC + Java 21 + hilos virtuales + protección del legacy

```properties
spring.threads.virtual.enabled=true
```

```java
// Puerto (dominio/aplicación): sin Reactor
public interface PedidosLegacy {
    Optional<Pedido> buscar(PedidoId id);
}

// Adaptador de salida: imperativo, con timeouts y bulkhead
@Component
class PedidosLegacyHttpAdapter implements PedidosLegacy {

    // El legacy aguanta 50 peticiones a la vez: no le mandamos más.
    private final Semaphore bulkhead = new Semaphore(50);
    private final RestClient legacy;

    PedidosLegacyHttpAdapter(RestClient.Builder builder,
                             @Value("${legacy.url}") String url) {
        var http = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(2))
                .build();
        var factory = new JdkClientHttpRequestFactory(http);
        factory.setReadTimeout(Duration.ofSeconds(5));
        this.legacy = builder.baseUrl(url).requestFactory(factory).build();
    }

    @Override
    public Optional<Pedido> buscar(PedidoId id) {
        if (!adquirir()) {
            throw new LegacySaturado();              // 503 en el borde, en vez de encolar
        }
        try {
            return legacy.get().uri("/pedidos/{id}", id.valor())
                    .exchange((req, res) -> {
                        if (res.getStatusCode().value() == 404) {
                            return Optional.<Pedido>empty();
                        }
                        if (res.getStatusCode().isError()) {
                            throw new LegacyNoDisponible(res.getStatusCode());
                        }
                        return Optional.ofNullable(res.bodyTo(PedidoLegacyDto.class))
                                       .map(PedidoLegacyMapper::aDominio);
                    });
        } finally {
            bulkhead.release();
        }
    }

    private boolean adquirir() {
        try {
            return bulkhead.tryAcquire(200, TimeUnit.MILLISECONDS);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return false;
        }
    }
}

// Controlador Spring MVC: código de siempre
@GetMapping("/{id}")
PedidoResponse consultar(@PathVariable String id) {
    return consultarPedido.ejecutar(new PedidoId(id))
            .map(PedidoResponse::from)
            .orElseThrow(() -> new PedidoNoEncontrado(id));
}
```

Cada petición ocupa un hilo virtual que, mientras espera al legacy, **no ocupa ningún hilo
del sistema operativo**. Misma escalabilidad que WebFlux, código que entiende cualquiera, y
el legacy **protegido** (que es lo que WebFlux no hacía). En producción el `Semaphore` se
sustituye por el `Bulkhead` y el `CircuitBreaker` de Resilience4j.

---

## 5. ¿Cuándo sí WebFlux?

| Caso | ¿Reactivo? |
|---|---|
| Servicio que llama a un legacy y devuelve la respuesta | ❌ Hilos virtuales |
| API REST CRUD contra una base de datos | ❌ Hilos virtuales |
| *Streaming* real (SSE, WebSocket) con *backpressure* extremo a extremo | ✅ |
| Gateway/proxy con muchísimo tráfico y lógica mínima | ✅ (aunque ver la nota) |
| Composición de muchas fuentes con operadores temporales (`window`, `buffer`, `debounce`) | ✅ |

> **Nota:** hasta hace poco el *gateway* era el ejemplo de manual de "aquí sí reactivo".
> Hoy Spring Cloud Gateway tiene también una versión **Server MVC** que corre sobre Tomcat
> y, con Java 21, sobre hilos virtuales. Es la que usamos en el
> [`docker-compose`](04-docker-compose.md) del curso.

---

## 6. Cómo explicárselo al cliente (en tres frases)

1. "Vuestro servicio no puede ir más rápido que el legacy; WebFlux no cambia eso."
2. "Lo que protege al legacy es limitar la concurrencia y poner *timeouts*, y eso se hace
   igual en imperativo."
3. "Con Java 21 tenéis la misma escalabilidad con código que entiende todo el equipo, y con
   una línea de configuración."

---

## Mantra

> *"El reactivo no hace rápido al legacy: solo hace difícil tu código. Los hilos virtuales
> hacen barato esperar sin cambiar cómo escribes."*
