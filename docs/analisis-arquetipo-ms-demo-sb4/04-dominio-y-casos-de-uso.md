# 4 — Dominio y casos de uso: el hexágono está vacío

---

## 4.1 Modelo anémico con `@Data`

### Qué hace el arquetipo

```java
// domain/shared/base/BaseEntity.java
@Data
public class BaseEntity<I> {
    I id;
    Date fechaCreacion;
    Date fechaActualizacion;
}

// domain/model/User.java
@Data
@EqualsAndHashCode(callSuper = true)
public class User extends BaseEntity<UUID> {
    private String name;
    private String email;
}
```

### Por qué es un problema

- `@Data` genera *setters* públicos para todo: **cualquiera** puede dejar el objeto en un
  estado inválido (`user.setEmail(null)`, `user.setId(otroId)`).
- `equals/hashCode` por **todos los campos**: dos instancias del mismo usuario con distinto
  `name` no son iguales. Una entidad se identifica por su **id**.
- `Date` es una API heredada y mutable. Para instantes: `Instant`.
- La herencia `BaseEntity<I>` mete en el dominio un concepto técnico (fechas de auditoría)
  y obliga a todos los agregados a tenerlo.
- Las reglas (cuándo se pone la fecha, quién genera el id) viven **fuera** del objeto, en
  casos de uso y adaptadores (ver 4.3 y 4.4).

### ❌ Bad

```java
@Data
public class User extends BaseEntity<UUID> {
    private String name;
    private String email;
}
```

### ✅ Good

```java
public final class User {

    private final UserId id;
    private UserName name;
    private Email email;
    private final Instant createdAt;
    private Instant updatedAt;

    private User(UserId id, UserName name, Email email, Instant createdAt, Instant updatedAt) { ... }

    public static User register(UserName name, Email email, Clock clock) {
        var now = clock.instant();
        return new User(UserId.random(), name, email, now, now);
    }

    public void rename(UserName newName, Clock clock) {
        this.name = newName;
        this.updatedAt = clock.instant();
    }

    @Override public boolean equals(Object o) { return o instanceof User u && id.equals(u.id); }
    @Override public int hashCode() { return id.hashCode(); }
}

public record Email(String value) {
    public Email {
        if (value == null || !value.matches("^[^@\\s]+@[^@\\s]+$")) {
            throw new InvalidEmailException(value);
        }
    }
}
```

Las invariantes están **dentro** del dominio: un `User` con email inválido no puede
existir. Ver [día 2 — componentes internos del dominio](../day-02/01-componentes-internos-del-dominio.md).

---

## 4.2 Validación que no valida

### Qué hace el arquetipo

```java
// application/usecases/user/CreateUserUseCase.java (igual en UpdateUserUseCase)
Set<ConstraintViolation<User>> violations = validator.validate(user);
if (!violations.isEmpty()) {
    return Mono.error(new ConstraintViolationException(violations));
}
```

### Por qué es un problema

`User` **no tiene ni una anotación** de Bean Validation. `validator.validate(user)` siempre
devuelve un conjunto vacío. Igual con `@Valid @RequestBody UserDto`: `UserDto` tampoco tiene
restricciones.

Resultado: se puede crear un usuario con `name` y `email` a `null`. El código **parece**
validar, que es peor que no validar, porque nadie lo revisa.

Además, si alguien añade anotaciones al dominio, el dominio pasa a depender de
`jakarta.validation` y el caso de uso de un `Validator` del *framework*.

### ❌ Bad

```java
public class CreateUserUseCase {
    private final UserRepository userRepository;
    private final Validator validator;            // valida una clase sin restricciones
    ...
}
```

### ✅ Good — dos niveles, cada uno en su sitio

```java
// Borde (adaptador REST): forma del mensaje
record CreateUserRequest(@NotBlank String name, @NotBlank @Email String email) { }

// Dominio: invariantes de negocio (value objects que no se pueden construir inválidos)
var user = User.register(new UserName(req.name()), new Email(req.email()), clock);
```

---

## 4.3 Fechas: unas veces sí, otras no

### Qué hace el arquetipo

```java
// CreateUserUseCase
Date now = Date.from(Instant.now());
user.setFechaCreacion(now);
user.setFechaActualizacion(now);
```

`UpdateUserUseCase` **no** actualiza `fechaActualizacion`, y los tres adaptadores de
`update` solo copian `name` y `email`. La fecha de actualización **nunca cambia**.

Además, `Instant.now()` directo hace el caso de uso no determinista en tests.

### ✅ Good

La fecha la gestiona el agregado (ver 4.1) y el reloj se inyecta (`Clock`), así que en un
test se fija con `Clock.fixed(...)`.

---

## 4.4 El id lo genera… el adaptador de persistencia

### Qué hace el arquetipo

```java
// MongoUserPersistenceAdapter, OracleUserPersistenceAdapter, RedisUserPersistenceAdapter
if (user.getId() == null) {
    user.setId(UUID.randomUUID());     // muta el objeto de dominio que le pasan
}
```

### Por qué es un problema

- La identidad de un agregado es un concepto de **dominio**; aquí la decide la
  infraestructura, triplicada en tres adaptadores.
- El adaptador **muta** el objeto que recibe (efecto lateral sobre el argumento).
- Combinado con que `UserDto` trae un `id` del cliente, el `if` deja pasar ids externos →
  sobrescritura de usuarios (ver [05](05-adaptadores-rest-y-errores.md)).

### ✅ Good

`User.register(...)` crea el `UserId`. El adaptador solo persiste lo que recibe.

---

## 4.5 Puertos desordenados

### Qué hace el arquetipo

```
domain/model/UserRepository.java        ← puerto de salida (comentario "//(Puerto Out)")
domain/port/out/UserProducerPort.java   ← otro puerto de salida, en otra carpeta
domain/port/in/UserConsumerPort.java    ← único puerto de entrada
application/usecases/user/*UseCase      ← cuatro casos de uso SIN puerto de entrada
```

- Los puertos de salida están en dos carpetas distintas.
- Solo un caso de uso (`ConsumeUserUseCase`) tiene puerto de entrada, y además **no se
  usa** (ver [06](06-mensajeria-kafka.md)). Los controladores dependen de las clases
  concretas `CreateUserUseCase`, etc.
- `NotFoundException` está en `application`, pero "el usuario no existe" es un concepto de
  dominio.

No hay una regla, hay costumbre. Un arquetipo debe **fijar** la regla.

### ✅ Good — una convención y siempre la misma

```
domain/         User, UserId, Email, UserNotFoundException
application/
  port/in/      RegisterUser, GetUser, ...          (si decidís usar puertos de entrada)
  port/out/     IAddUser, IGetUser, PublishUser...
  service/      RegisterUserService, ...
infrastructure/ adapter/in/rest, adapter/out/persistence, adapter/out/kafka, config
```

Y una regla de ArchUnit que lo haga cumplir ([día 4](../day-04/06-verificar-la-arquitectura-con-archunit.md)).

---

## 4.6 Mappers con nombres al revés y código especulativo

### Qué hace el arquetipo

```java
// infrastructure/database/mappers/BaseEntityMapper.java
public interface BaseEntityMapper<M, E> {
    M toModel(E e);     // entidad → dominio
    E toEntity(M m);    // dominio → entidad
    default Mono<E> toEntity(Mono<M> mMono) { ... }
    default Flux<M> toModelList(Flux<E> eFlux) { ... }
    default Mono<E> toEntity(Optional<M> mOptional) { ... }
    ...
}

// infrastructure/database/mongo/mappers/UserMongoMapper.java
public interface UserMongoMapper extends BaseEntityMapper<User, UserMongo> {
    UserMongo toModel(User user);       // ← "toModel" ahora va de dominio → documento
    User toDomain(UserMongo userMongo); // ← nunca se usa
}
```

- `toModel` significa una cosa en la interfaz base y **la contraria** en la hija. Funciona
  por sobrecarga, pero leer `mapper.toModel(user)` y `.map(mapper::toModel)` en la misma
  línea del adaptador (que van en sentidos opuestos) es una trampa.
- `toDomain` declarado y no usado.
- Los seis *default methods* reactivos/`Optional` no los usa nadie (YAGNI).
- `UserOracleMapper` silencia campos no mapeados con `unmappedTargetPolicy = IGNORE`: si
  mañana se añade un campo y no se mapea, MapStruct no avisará.

### ✅ Good

```java
@Mapper(componentModel = "spring")   // sin IGNORE: que falle la compilación si falta un campo
interface UserMongoMapper {
    UserDocument toDocument(User user);
    User toDomain(UserDocument doc);
}
```

Un nombre por dirección, sin genéricos especulativos. Si el dominio es rico (constructor
privado, *factory*), el mapper de vuelta usa una rehidratación explícita como el `Hydrate`
del [ejercicio Pizza](../ejercicio-pizza-isp/02-pizza-adaptador-de-persistencia.md).

---

## Qué hacer en vuestro microservicio

1. Dominio sin `@Data`, sin `Date`, sin `jakarta.validation`, sin Reactor.
2. Invariantes en *value objects* y en métodos del agregado; ids y fechas los crea el
   dominio con un `Clock` inyectado.
3. Una sola convención de carpetas para puertos, verificada con ArchUnit.
4. Mappers con un nombre por dirección y sin políticas que oculten campos.

---

## Mantra

> *"Si el dominio tiene setters para todo, las reglas están en todas partes menos en el
> dominio."*
