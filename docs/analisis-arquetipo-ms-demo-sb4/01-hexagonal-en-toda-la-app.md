# 1 — Hexagonal como molde para toda la aplicación

> *"There is no silver bullet."* — Fred Brooks, 1986

---

## 1. Qué hace el arquetipo

Un `User` con dos campos de negocio (`name`, `email`) atraviesa esto:

```
UserApi (interfaz)  ──▶  UserMongoController  ──▶  CreateUserUseCase  ──▶  UserRepository (puerto)
      │                        │                         │                        │
   UserDto            UserRestMapper            Validator + User         MongoUserPersistenceAdapter
                                                (+ BaseEntity)                    │
                                                                          UserMongoMapper (BaseEntityMapper)
                                                                                  │
                                                                     UserMongo (+ BaseEntityMongo)
                                                                                  │
                                                                         UserMongoRepository
```

Contando solo el código Java: **~55 clases** para un CRUD de dos campos, **tres modelos**
del mismo concepto por almacén (`UserDto` → `User` → `UserMongo`/`UserOracle`/`UserRedis`)
y **dos mappers** por cada salto.

Y la instrucción es que **todos** los microservicios sigan este molde.

---

## 2. Por qué es un problema

La arquitectura hexagonal **es una inversión**: pagas indirección (puertos, adaptadores,
mappers, modelos duplicados) a cambio de **proteger algo valioso** —las reglas de negocio—
de los cambios de la infraestructura.

Si no hay nada valioso que proteger, pagas el coste y no cobras el beneficio.

Mirad lo que el hexágono protege en el arquetipo:

```java
// domain/model/User.java
@Data
@EqualsAndHashCode(callSuper = true)
public class User extends BaseEntity<UUID> {
    private String name;
    private String email;
}
```

Una bolsa de *getters/setters*. No hay ninguna regla. El "núcleo" está vacío, así que todo
el andamiaje que lo rodea solo traslada datos de un objeto a otro.

### ¿Cuándo compensa hexagonal?

| Señal | Hexagonal compensa | Hexagonal sobra |
|---|---|---|
| Reglas de negocio | Muchas, cambian, valen dinero (precios, estados, límites) | CRUD, "guardar y devolver" |
| Vida del núcleo | Años; la infraestructura cambiará por debajo | Servicio pequeño, desechable |
| Adaptadores intercambiables | Necesidad real (dos proveedores de pago, tests sin BD) | "Por si algún día cambiamos de BD" |
| Equipo | Varios equipos tocando el mismo dominio | Un equipo, un servicio, un dueño |

Una aplicación de microservicios tiene **de todo**: un servicio de tarificación con reglas
complejas (hexagonal le sienta bien) y un servicio de catálogo de provincias (un CRUD que
no necesita ni capa de servicio). **Imponer el mismo molde a los dos es el error**, no
hexagonal en sí.

> Ver [día 7 — comparativa Hexagonal / Clean / Vertical Slice](../day-07/04-comparativa-hexagonal-clean-vertical-slice.md).

### El síntoma más claro: "hexagonal de carpetas"

El arquetipo tiene las **carpetas** de hexagonal pero no sus **reglas**:

- El dominio depende de Reactor (`Mono`/`Flux` en los puertos) → [02](02-webflux-vs-virtual-threads.md).
- El dominio es anémico y la lógica (fechas, ids) está repartida entre casos de uso y
  adaptadores de persistencia → [04](04-dominio-y-casos-de-uso.md).
- La URL del API dice qué base de datos usas (`/mongo/users`) → [05](05-adaptadores-rest-y-errores.md).
- No hay un solo test que aproveche el aislamiento → [07](07-transversales-auditoria-seguridad-config.md).

Es decir: tenéis el coste de hexagonal y ninguna de sus garantías.

---

## 3. Bad → Good

### ❌ Bad — un único molde para todo

```
cada-microservicio/
├── domain/model/...            (aunque no haya reglas)
├── domain/port/in/...
├── domain/port/out/...
├── application/usecases/...    (que solo llaman al repositorio)
└── infrastructure/
    ├── database/<tecnología>/entities, mappers, adapters
    └── rest/api, controllers, dto, mapper
```

### ✅ Good (servicio CRUD) — *vertical slice* simple

Para un servicio sin reglas, una *feature* = una carpeta. Controlador y repositorio de
Spring Data, sin capa intermedia artificial:

```java
// users/UserEntity.java
@Entity
@Table(name = "usuarios")
class UserEntity {
    @Id UUID id;
    String name;
    String email;
    Instant createdAt;
    Instant updatedAt;
    // constructor, getters
}

// users/UserRepository.java
interface UserRepository extends JpaRepository<UserEntity, UUID> { }

// users/UserController.java
@RestController
@RequestMapping("/users")
class UserController {

    private final UserRepository users;

    UserController(UserRepository users) { this.users = users; }

    @GetMapping("/{id}")
    UserResponse get(@PathVariable UUID id) {
        return users.findById(id)
                .map(UserResponse::from)
                .orElseThrow(() -> new UserNotFound(id));
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    UserResponse create(@Valid @RequestBody CreateUserRequest req) {
        var now = Instant.now();
        return UserResponse.from(users.save(
                new UserEntity(UUID.randomUUID(), req.name(), req.email(), now, now)));
    }
}

// users/CreateUserRequest.java
record CreateUserRequest(@NotBlank String name, @NotBlank @Email String email) { }
```

Cinco ficheros, se lee de arriba abajo y se prueba con `@WebMvcTest` o `@DataJpaTest`.

### ✅ Good (servicio con dominio) — hexagonal *de verdad*

Cuando sí hay reglas, el núcleo las contiene y no depende de nada:

```java
// domain — Java puro, sin Spring, sin Reactor, sin Lombok @Data
public final class User {
    private final UserId id;
    private String name;
    private Email email;
    private UserStatus status;

    public static User register(String name, Email email, Clock clock) { ... }

    public void changeEmail(Email newEmail) {
        if (status == UserStatus.BLOCKED) {
            throw new UserBlockedException(id);
        }
        this.email = newEmail;
    }
}
```

Y entonces **sí** compensa el puerto, el adaptador y el mapper. Ver
[día 2](../day-02/01-componentes-internos-del-dominio.md).

---

## 4. Qué hacer en vuestro microservicio

1. Antes de crear carpetas, escribid **tres reglas de negocio** del servicio. Si no
   salen, es un CRUD: *vertical slice* o capas simples.
2. Si salen, hexagonal. Y entonces cumplid las reglas, no solo las carpetas: dominio sin
   *frameworks*, puertos pequeños, tests del dominio sin Spring.
3. Un servicio puede **empezar** simple y **evolucionar** a hexagonal cuando aparezcan las
   reglas. Ver [día 8 — migración arquitectónica](../day-08/02-migracion-arquitectonica.md).

---

## Mantra

> *"Hexagonal protege el dominio. Sin dominio que proteger, solo queda la burocracia."*
