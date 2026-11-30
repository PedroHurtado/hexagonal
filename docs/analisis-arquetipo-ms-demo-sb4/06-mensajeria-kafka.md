# 6 — Mensajería Kafka: pérdida silenciosa de mensajes

---

## 6.1 El consumidor confirma antes de procesar

### Qué hace el arquetipo

```java
// infrastructure/config/KafkaConfig.java
props.put(ConsumerConfig.ENABLE_AUTO_COMMIT_CONFIG, true);        // ACK automático
...
factory.getContainerProperties().setAckMode(ContainerProperties.AckMode.BATCH);

// infrastructure/kafka/consumer/UserKafkaConsumerAdapter.java
@KafkaListener(topics = "${kafka.topics.users.name:users}", ...)
public void consume(ConsumerRecord<String, String> record) {
    processMessageReactively(record)
            .subscribeOn(Schedulers.boundedElastic())
            .subscribe(...);                         // retorna inmediatamente
}

private Mono<Void> processMessageReactively(...) {
    return ...
            .doOnError(e -> log.error(...))
            .onErrorResume(e -> Mono.empty());       // el error se traga
}
```

### Por qué es un problema

Tres decisiones que, juntas, garantizan **at-most-once** (como mucho una vez; a veces
ninguna):

1. **`enable.auto.commit = true`**: el cliente de Kafka confirma *offsets* por tiempo, sin
   saber si el mensaje se ha procesado. Con *auto-commit* activo, Spring Kafka **ignora** el
   `AckMode` configurado, así que el `BATCH` no hace nada.
2. **`subscribe()` dentro del *listener***: el método `consume` termina en microsegundos
   y el procesamiento sigue en otro hilo. Para el contenedor, el mensaje ya está procesado.
   Si el pod se reinicia en ese momento, el mensaje se pierde.
3. **`onErrorResume(e -> Mono.empty())`**: si falla la BD o el JSON está mal, se escribe un
   log y se sigue. Ni reintento, ni *dead-letter topic*.

Además, como el procesamiento es asíncrono y sin límite, un pico en el *topic* lanza
trabajo ilimitado contra la BD: no hay *backpressure* (justo lo que se supone que da
Reactor).

### ❌ Bad

```java
public void consume(ConsumerRecord<String, String> record) {
    process(record).subscribe();   // fire-and-forget con auto-commit
}
```

### ✅ Good — procesar y luego confirmar, con reintentos y DLT

```yaml
spring:
  threads:
    virtual:
      enabled: true
  kafka:
    consumer:
      enable-auto-commit: false
    listener:
      ack-mode: record
```

```java
@Component
class UserRegisteredListener {

    private final RegisterUser registerUser;

    @KafkaListener(topics = "${app.topics.user-registered}")
    void on(UserRegisteredMessage msg) {           // bloqueante: el offset se confirma al RETORNAR
        registerUser.register(msg.name(), msg.email());
    }
}

@Bean
DefaultErrorHandler errorHandler(KafkaTemplate<Object, Object> template) {
    return new DefaultErrorHandler(
            new DeadLetterPublishingRecoverer(template),     // tras agotar reintentos → <topic>.DLT
            new FixedBackOff(1_000L, 3));
}
```

Y como los mensajes **se pueden repetir** (at-least-once), el consumidor debe ser
**idempotente** (p. ej. comprobar si el usuario ya existe por una clave de negocio).

---

## 6.2 Lógica de selección que oculta código muerto

### Qué hace el arquetipo

```java
public UserKafkaConsumerAdapter(ObjectMapper mapper,
                                ObjectProvider<UserConsumerPort> consumerPortProvider,
                                @Qualifier("createUserMongo") ObjectProvider<CreateUserUseCase> createUserUseCaseProvider) { ... }

// en processMessageReactively:
if (createUserUseCase != null) {
    return createUserUseCase.execute(user)...;
} else if (consumerPort != null) {
    return consumerPort.consume(user)...;
}
```

Los **dos** *beans* existen siempre (`UserUseCaseConfig` los declara), así que la primera
rama se ejecuta siempre. `UserConsumerPort` y `ConsumeUserUseCase` —el único puerto de
entrada del arquetipo— **no se ejecutan nunca**. Además los `getIfAvailable()` se llaman
dos veces por mensaje.

### ✅ Good

El adaptador de entrada depende de **un** puerto, obligatorio, por constructor. Sin
`ObjectProvider`, sin ramas "por si no existe".

---

## 6.3 El dominio viaja tal cual por el cable

### Qué hace el arquetipo

```java
// consumidor
return mapper.readValue(record.value(), User.class);       // JSON → objeto de dominio

// productor
String payload = mapper.writeValueAsString(user);          // objeto de dominio → JSON
```

### Por qué es un problema

El formato del mensaje **es** la clase de dominio. Renombrar un campo de `User` rompe a
todos los consumidores de otros equipos. Y al revés: un productor externo puede rellenar
`fechaCreacion` o `id` porque `User` tiene *setters* para todo.

### ✅ Good

```java
// contrato de integración, versionado, en el adaptador
record UserRegisteredMessage(int version, UUID userId, String name, String email, Instant occurredAt) { }
```

El adaptador traduce mensaje ↔ dominio, igual que un DTO REST. Ver
[día 4 — notificación y mensajería](../day-04/04-adaptadores-notificacion-y-mensajeria.md).

---

## 6.4 El productor

### Qué hace el arquetipo

```java
// infrastructure/kafka/producer/UserKafkaProducerAdapter.java
public Mono<Void> sendUser(User user) {
    AuditProducer.sendRegistro(user.getId().toString(), "Enviar usuario kafka", "Envviar usuario a kafka", "200");
    return Mono.fromCallable(() -> {
                ...
                String key = user.getId() != null ? user.getId().toString() : null;   // ← comprueba null
                return kafkaTemplate.send(topic, key, payload);
            })
            ...
            .doOnSuccess(result -> {
                SendResult<String, String> sr = result;
                // Log opcional del resultado
            })
            .doOnError(ex -> {
                // Log del error
            })
            .then();
}
```

- **`NullPointerException`**: la línea de auditoría hace `user.getId().toString()`
  **antes** de la comprobación `user.getId() != null`. Y `UserKafkaController` manda el
  `User` recién mapeado del DTO, cuyo `id` normalmente es `null` → el `POST /kafka/users`
  falla con 500 si el cliente no manda id.
- Se audita "200" antes de enviar (mismo problema que en [07](07-transversales-auditoria-seguridad-config.md)).
- `doOnSuccess`/`doOnError` vacíos con comentarios: código de relleno.
- La errata `"Envviar"` acabará en los registros de auditoría de todos los servicios que
  copien esto.

**Bien hecho aquí:** usar el id como **clave** del mensaje garantiza el orden por usuario
dentro de una partición; `acks=all` y reintentos en el productor son la configuración
correcta para no perder envíos.

### ✅ Good

```java
@Override
public void publish(UserRegistered event) {
    var msg = UserRegisteredMessage.from(event);
    kafkaTemplate.send(topic, msg.userId().toString(), msg).join();   // en hilo virtual, bloquear es barato
}
```

> Si el mensaje debe salir **sí o sí** cuando se guarda el usuario, ni esto basta: hace
> falta el patrón *Transactional Outbox*. Ver [día 6 — eventos de dominio y consistencia](../day-06/04-eventos-de-dominio-y-consistencia.md).

---

## Qué hacer en vuestro microservicio

1. *Auto-commit* desactivado; el *offset* se confirma **después** de procesar.
2. *Listeners* síncronos (con hilos virtuales). Nunca `subscribe()` dentro de un *listener*.
3. `DefaultErrorHandler` con reintentos y *dead-letter topic*. Ningún error se traga.
4. Consumidores idempotentes.
5. Mensajes como contratos propios (`record` versionado), nunca la clase de dominio.
6. Outbox si guardar y publicar deben ser atómicos.

---

## Mantra

> *"Un mensaje confirmado y no procesado no es un error: es una pérdida que nadie verá."*
