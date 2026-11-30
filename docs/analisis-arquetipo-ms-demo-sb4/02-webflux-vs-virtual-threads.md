# 2 — WebFlux para un API REST: coste sin beneficio

> *"Make it work, make it right, make it fast."* — Kent Beck

---

## 1. Qué hace el arquetipo

Todo es reactivo: `spring.main.web-application-type: reactive`, controladores que
devuelven `Mono`/`Flux`, Mongo reactivo, Oracle por **R2DBC**, Redis reactivo,
`WebClient`, `WebFilter`… y **el dominio también**:

```java
// domain/shared/base/BaseRepository.java
public interface BaseRepository<T,K> {
    Mono<T> save(T entity);
    Mono<T> update(T entity);
    Mono<Void> deleteById(K id);
    Mono<T> findById(K id);
    Flux<T> findAll();
}
```

---

## 2. Por qué es un problema

### 2.1 ¿Qué resuelve la programación reactiva?

Una sola cosa, fundamentalmente: **no bloquear un hilo de plataforma mientras se espera
E/S**. Los hilos del sistema operativo son caros (~1 MB de pila, cambio de contexto), así
que con miles de peticiones concurrentes esperando a la BD, el modelo "un hilo por
petición" se quedaba sin hilos.

### 2.2 Java 21 ya lo resuelve sin cambiar de modelo

Con los **hilos virtuales** (JEP 444, Java 21) un hilo bloqueado en E/S **libera** su hilo
portador. Podéis tener cientos de miles de peticiones concurrentes escribiendo código
**imperativo normal**. En Spring Boot basta con:

```yaml
spring:
  threads:
    virtual:
      enabled: true
```

Mismo beneficio de escalabilidad, sin `Mono`, sin `flatMap`, sin `Schedulers`.

### 2.3 El precio que paga el arquetipo (con su propio código)

**a) El dominio queda atado a una librería de ejecución.** `Mono`/`Flux` en los puertos
del dominio significa que la regla de dependencias de hexagonal se rompe: el núcleo depende
de Reactor. Cambiar a imperativo es reescribir el dominio.

**b) `subscribe()` dentro de un *listener*: *fire-and-forget*.**

```java
// infrastructure/kafka/consumer/UserKafkaConsumerAdapter.java
public void consume(ConsumerRecord<String, String> record) {
    processMessageReactively(record)
            .subscribeOn(Schedulers.boundedElastic())
            .subscribe(...);          // el listener retorna YA; el offset se confirma
}
```

El código reactivo se "sale" del flujo y Kafka confirma el mensaje antes de procesarlo.
Detalle en [06](06-mensajeria-kafka.md).

**c) Efectos secundarios en tiempo de ensamblado, no de suscripción.** El error más
típico en Reactor, y está en los tres adaptadores:

```java
// infrastructure/database/mongo/MongoUserPersistenceAdapter.java
public Mono<User> save(User user) {
    ...
    AuditProducer.sendRegistro(user.getId().toString(), "Creacion de usuario", ...); // ← se ejecuta YA
    return mongoRepository.save(mapper.toModel(user))                               // ← se ejecuta al suscribirse
            .map(mapper::toModel);
}
```

La auditoría se envía **al construir** el `Mono`, no al ejecutarlo. Si el guardado falla,
o nadie se suscribe, la auditoría ya dice "201 creado". En código imperativo este error
**no se puede cometer**.

**d) Bloqueos escondidos.** `AuditProducer.sendRegistro` es una llamada estática síncrona a
una librería. Desde el adaptador no se sabe si bloquea; si lo hace, está bloqueando un hilo
del *event loop* de Netty, que es exactamente lo que WebFlux prohíbe.

**e) Ruido.** `try/catch` dentro de `flatMap` en Redis, `Mono.fromCallable(...).subscribeOn(boundedElastic())`
en el productor Kafka, `Optional` dentro de `fromCallable` devolviendo `null` en el
consumidor… Código que existe solo para adaptar el modelo reactivo.

**f) Depuración y contexto.** Trazas de pila de Reactor ilegibles, MDC/`ThreadLocal` que
no viajan entre operadores (logs sin *trace id* si no se configura *context propagation*),
transacciones reactivas más delicadas.

**g) Drivers.** Oracle por R2DBC obligó a escribir conversores de `UUID ↔ ByteBuffer`,
`UUID ↔ String`, y consultas a mano `findByIdBytes`, `deleteByIdBytes`, `updateByIdBytes`
con conversión manual de bytes (duplicada en el adaptador y en la configuración). Con JDBC y
JPA el mapeo de `UUID` a `RAW(16)` está resuelto.

### 2.4 ¿Entonces WebFlux nunca?

Sí tiene su sitio, pero es un sitio pequeño:

| Caso | Reactivo aporta |
|---|---|
| *Streaming* real (SSE, WebSocket, ficheros enormes) con *backpressure* | ✅ |
| *Gateway*/proxy con muchísimo *fan-out* y lógica mínima | ✅ |
| Composición de muchas llamadas remotas en paralelo con operadores temporales | ✅ (aunque `StructuredTaskScope` cubre parte) |
| **API REST CRUD contra una base de datos** | ❌ |

> Matiz honesto: en Java 21–23 un hilo virtual queda "anclado" (*pinned*) dentro de un
> bloque `synchronized` que hace E/S. Java 24 lo resolvió (JEP 491). Y en ambos modelos el
> límite real suele ser el **pool de conexiones** de la BD, no los hilos: ni reactivo ni
> virtual hacen que Oracle acepte más conexiones.

---

## 3. Bad → Good

### ❌ Bad — reactivo de punta a punta, dominio incluido

```java
public interface UserRepository extends BaseRepository<User, UUID> { }   // Mono/Flux

public Mono<User> execute(User user) {
    Set<ConstraintViolation<User>> violations = validator.validate(user);
    if (!violations.isEmpty()) {
        return Mono.error(new ConstraintViolationException(violations));
    }
    ...
    return userRepository.save(user);
}

public Mono<Void> deleteById(UUID id) {
    AuditProducer.sendRegistro(id.toString(), "Borrado de usuario", ...);   // antes de borrar
    return mongoRepository.deleteById(id);
}
```

### ✅ Good — imperativo + hilos virtuales

```yaml
spring:
  threads:
    virtual:
      enabled: true      # Tomcat, @Async y listeners usan hilos virtuales
```

```java
// Puerto: sin Reactor
public interface DeleteUser {
    void delete(UserId id);
}

// Adaptador: el orden de las líneas ES el orden de ejecución
@Override
public void delete(UserId id) {
    repository.deleteById(id.value());
    audit.record(AuditEvent.userDeleted(id));    // solo si el borrado ha ido bien
}

// Controlador Spring MVC
@DeleteMapping("/{id}")
@ResponseStatus(HttpStatus.NO_CONTENT)
void delete(@PathVariable UUID id) {
    deleteUser.delete(new UserId(id));
}

// Cliente HTTP (el health check del arquetipo usaba WebClient)
RestClient client = RestClient.builder()
        .requestFactory(new JdkClientHttpRequestFactory(
                HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build()))
        .build();
```

Mismo rendimiento bajo concurrencia de E/S, la mitad de código y los errores de
ensamblado/suscripción desaparecen porque **no hay** ensamblado ni suscripción.

---

## 4. Qué hacer en vuestro microservicio

1. Por defecto: **Spring MVC + Java 21 + `spring.threads.virtual.enabled=true`**.
2. WebFlux solo con una justificación escrita (streaming, *backpressure*, *gateway*).
3. Si algún servicio es reactivo, **que no llegue al dominio**: los puertos devuelven tipos
   de dominio; `Mono`/`Flux` se quedan en el adaptador.
4. Dimensionad el pool de conexiones: es el cuello de botella real.

---

## Mantra

> *"Los hilos virtuales hacen barato bloquear. Ya no hace falta escribir como si bloquear
> estuviera prohibido."*
