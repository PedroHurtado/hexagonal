# 8 — Lo que el arquetipo hace bien

> Criticar sin reconocer lo bueno no enseña nada. Esto **sí** se copia.

---

## 8.1 Casos de uso sin anotaciones de Spring ✅

```java
// application/usecases/user/GetUserUseCase.java
@RequiredArgsConstructor
public class GetUserUseCase {          // sin @Service, sin @Component
    private final UserRepository userRepository;
    ...
}

// infrastructure/config/UserUseCaseConfig.java
@Bean("getUserMongo")
public GetUserUseCase getUserUseCaseMongo(@Qualifier("mongoUserRepository") UserRepository userRepo) {
    return new GetUserUseCase(userRepo);
}
```

La capa de aplicación no conoce Spring: los *beans* se cablean desde `infrastructure/config`.
Es exactamente lo que se enseña en el [día 4 — gestión de dependencias](../day-04/05-gestion-de-dependencias.md).
(El problema no es la técnica, es que se usó para doce *beans* casi iguales; ver [05](05-adaptadores-rest-y-errores.md).)

## 8.2 Inyección por constructor y campos `final` ✅

En casi todo el proyecto (`@RequiredArgsConstructor` + `private final`). Dependencias
explícitas, objetos inmutables tras construirse, fáciles de instanciar en un test.

## 8.3 Modelo de persistencia separado del dominio ✅

`User` (dominio) ≠ `UserMongo` / `UserOracle` / `UserRedis` (infraestructura), con un
*mapper* entre ellos. Las anotaciones `@Document`, `@Table`, `@Column` no contaminan el
dominio. Es la decisión correcta **cuando hay un dominio que proteger**.

## 8.4 `Persistable` para ids asignados en R2DBC ✅

```java
// infrastructure/database/oracle/entities/UserOracle.java
public class UserOracle extends BaseEntityOracle implements Persistable<UUID> {
    @Transient private boolean isNew = false;
    @Override public boolean isNew() { return this.isNew || getId() == null; }
}
```

Spring Data decide `INSERT` o `UPDATE` según si el id es `null`. Con ids generados en la
aplicación siempre hay id, así que hay que decirle explícitamente que es nuevo. Técnica
correcta (aunque, como se vio en [03](03-repositorio-generico-isp-lsp.md), no se aplica
de forma coherente cuando el id viene del cliente).

## 8.5 Seguridad como *resource server* ✅

- Validación de JWT contra el JWKS del proveedor de identidad.
- `JwtAuthConverter` que traduce los roles del *realm* a `GrantedAuthority`.
- `@PreAuthorize` por método, `anyExchange().authenticated()` por defecto y solo el *health*
  público.
- CSRF desactivado en un API *stateless*.

Ver detalle y lo que sobra en [07](07-transversales-auditoria-seguridad-config.md).

## 8.6 Configuración tipada ✅

```java
@ConfigurationProperties(prefix = "kafka")
public class KafkaProperties { ... Consumer, Producer, Topics ... }

@ConfigurationProperties(prefix = "webclient")
public static class WebClientProperties { int connectTimeout = 5000; ... }
```

Propiedades agrupadas en clases con valores por defecto, en lugar de `@Value` sueltos.
(Mejora: hacerlas `record` inmutables y validarlas con `@Validated`.)

## 8.7 Timeouts explícitos en las llamadas salientes ✅

`WebClientConfig` configura *connect*, *response*, *read* y *write timeout*, y el *health
indicator* añade `timeout(5s)`. Una llamada remota sin *timeout* es una caída en cascada
esperando a ocurrir; aquí está bien resuelto.

## 8.8 Productor Kafka bien configurado ✅

`acks=all`, reintentos y el id del usuario como **clave** del mensaje (orden garantizado por
usuario dentro de la partición). Creación de *topics* condicionada a una propiedad
(`@ConditionalOnProperty`).

## 8.9 Contrato REST en una interfaz ✅

`UserApi` / `KafkaApi` agrupan las anotaciones del contrato (rutas, códigos, seguridad) y
el controlador solo implementa. Facilita leer el API de un vistazo y es compatible con un
enfoque *contract-first* (generar la interfaz desde OpenAPI).

## 8.10 Observabilidad y operación ✅

- Actuator bajo `/management` y OpenAPI documentado (`springdoc`).
- `logback-spring.xml` por perfil: consola en local; fichero con rotación por tamaño y día,
  compresión y límites de historial y tamaño total en el resto.
- Registro en el descubrimiento de servicios y configuración centralizada preparados.

## 8.11 Organización de la infraestructura por tecnología ✅

`infrastructure/database/{mongo,oracle,redis}`, `infrastructure/kafka/{consumer,producer}`,
`infrastructure/rest/{api,controllers,dto,mapper}`: se encuentra cualquier adaptador sin
buscar.

---

## Resumen

| Copiad esto | Pero cambiad esto |
|---|---|
| Casos de uso sin Spring, cableados en `@Configuration` | Un *bean* por caso de uso, no por caso de uso × BD |
| Constructor + `final` | — |
| Modelo de persistencia separado | Solo cuando el dominio lo justifique |
| *Resource server* + conversor de roles | Quitar el filtro que re-decodifica |
| `@ConfigurationProperties` | Como `record` validados |
| *Timeouts* | — |
| `acks=all` + clave por id | Consumidor con *commit* manual y DLT |
| Interfaz de API | DTOs por intención y `ProblemDetail` |
| Logback por perfil, Actuator | *Liveness* sin dependencias externas |
