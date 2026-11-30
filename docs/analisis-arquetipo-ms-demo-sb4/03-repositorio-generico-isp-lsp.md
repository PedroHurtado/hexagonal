# 3 — El repositorio genérico: ISP roto y, por arrastre, LSP

> *"Clients should not be forced to depend upon interfaces that they do not use."*
> — Robert C. Martin
>
> *"Subtypes must be substitutable for their base types."* — Barbara Liskov

---

## 1. Qué hace el arquetipo

```java
// domain/shared/base/BaseRepository.java
public interface BaseRepository<T,K> {
    Mono<T> save(T entity);
    Mono<T> update(T entity);
    Mono<Void> deleteById(K id);
    Mono<T> findById(K id);
    Flux<T> findAll();
}

// domain/model/UserRepository.java
//(Puerto Out)
public interface UserRepository extends BaseRepository<User, UUID> { }
```

Y **todos** los casos de uso reciben el `UserRepository` entero:

| Caso de uso | Lo que recibe | Lo que usa |
|---|---|---|
| `GetUserUseCase` | `save`, `update`, `deleteById`, `findById`, `findAll` | `findById`, `findAll` |
| `CreateUserUseCase` | los 5 | `save` |
| `DeleteUserUseCase` | los 5 | `findById`, `deleteById` |
| `UpdateUserUseCase` | los 5 | `findById`, `update` |
| `ConsumeUserUseCase` | los 5 | `save` |

---

## 2. ISP: por qué está roto

- **El constructor miente.** `GetUserUseCase(UserRepository)` no dice si el caso de uso
  lee o escribe. Para saberlo hay que leer su código.
- **Todo adaptador implementa las cinco operaciones**, las necesite o no. Redis, que en
  cualquier sistema real sería una **caché** (solo lectura + invalidación), tiene que
  implementar `update` y `findAll`… y para `findAll` acabó usando `KEYS user:*`, un comando
  que recorre todo Redis y bloquea el servidor (prohibido en producción).
- **Cada método nuevo** que se añada a `BaseRepository` rompe a **todos** los adaptadores
  de **todos** los microservicios que copien el arquetipo.
- **Tests**: un *fake* en memoria necesita cinco métodos para probar un caso de uso que
  usa uno.

---

## 3. LSP: cómo se rompe (con el código del arquetipo)

ISP roto lleva a LSP roto por dos caminos.

### 3.1 El camino evidente: el `throw`

Cuando un adaptador no **puede** hacer una operación que la interfaz le obliga a tener, la
salida habitual es:

```java
@Override
public Mono<User> update(User user) {
    throw new UnsupportedOperationException("Redis es solo caché");   // ❌ rompe LSP
}
```

Quien recibe un `UserRepository` espera poder llamar a `update`. Si una implementación
explota, **no es sustituible**. El arquetipo ya contiene ese mismo olor en otro sitio:

```java
// infrastructure/database/mongo/entities/BaseEntityMongo.java (igual en BaseEntityOracle)
@Data
public class BaseEntityMongo {
    @Id @NotNull UUID id;
    ...
    public void setId(UUID id) {
        if (this.id != null) {
            throw new UnsupportedOperationException("ID is already defined");
        }
        this.id = id;
    }
}
```

`@Data` promete un *JavaBean* con *setters* normales; este *setter* existe pero no se
puede usar dos veces. Es el mismo patrón: **una firma que promete algo que la
implementación no cumple**. La forma honesta es no tener *setter* (id en el constructor, o
un objeto inmutable).

### 3.2 El camino silencioso: tres implementaciones, tres comportamientos

Este es el que ya está ocurriendo. Las tres implementaciones de `UserRepository`
(`mongoUserRepository`, `oracleUserRepository`, `redisUserRepository`) se intercambian con
un `@Qualifier`, así que **deberían** comportarse igual. No lo hacen:

| Operación | Mongo | Oracle (R2DBC) | Redis |
|---|---|---|---|
| `save` con `id` que **no** existe (el cliente lo manda en el DTO) | Inserta | `isNew()` es `false` → intenta `UPDATE` → **error** "row does not exist" | Inserta |
| `save` con `id` que **ya** existe | **Sobrescribe** | `UPDATE` (sobrescribe) | **Sobrescribe** |
| `update` | `findById` + `save` del documento | `findByIdBytes` + `UPDATE` SQL + devuelve el objeto *antiguo* con las fechas viejas | `get` + `SET` |
| `findAll` | Consulta | Consulta | `KEYS *` + N `GET` |

El mismo caso de uso (`CreateUserUseCase`) con la misma entrada **funciona** contra Mongo y
**falla** contra Oracle. Eso es una violación de Liskov aunque no haya ningún `throw`: el
contrato de `save` no está definido, y cada adaptador ha rellenado el hueco a su manera.

> Ver la sección LSP del [día 1](../day-01/02-principios-de-diseno-clave.md): *el adaptador
> en memoria de los tests y el adaptador de producción deben comportarse igual frente al
> caso de uso*. Eso se garantiza con **contract tests** ([día 5](../day-05/04-testing-de-infraestructura.md)),
> que el arquetipo no tiene.

### 3.3 `save` + `update`: dos verbos para lo mismo

`save` ya actualiza si el id existe (Mongo, Redis). Entonces `update` es redundante y la
frontera entre ambos depende del adaptador. Un contrato ambiguo es la fuente número uno de
violaciones de LSP.

---

## 4. Bad → Good

### ❌ Bad — un contrato para gobernarlos a todos

```java
public interface BaseRepository<T,K> {
    Mono<T> save(T entity);
    Mono<T> update(T entity);
    Mono<Void> deleteById(K id);
    Mono<T> findById(K id);
    Flux<T> findAll();
}

@RequiredArgsConstructor
public class GetUserUseCase {
    private final UserRepository userRepository;   // ¿lee? ¿escribe? ¿borra?
}
```

### ✅ Good — un puerto por operación, cada caso de uso pide lo que usa

Es exactamente el patrón del [ejercicio Pizza ISP](../ejercicio-pizza-isp/01-repositorios-isp-y-default-methods.md):

```java
public interface IAdd<T>            { void add(T entity); }
public interface IGet<T, ID>        { T get(ID id); }               // o NotFoundException
public interface IUpdate<T, ID> extends IGet<T, ID> { void update(T entity); }
public interface IRemove<ID>        { void remove(ID id); }

// Puertos del agregado
public interface IAddUser    extends IAdd<User> { }
public interface IGetUser    extends IGet<User, UserId> { }
public interface IUpdateUser extends IUpdate<User, UserId> { }
public interface IRemoveUser extends IRemove<UserId> { }
```

```java
public final class GetUserService {
    private final IGetUser users;                 // se lee en el constructor: solo lee
    ...
}

public final class RegisterUserService {
    private final IAddUser users;                 // solo añade
    ...
}
```

Y la caché de Redis implementa **lo que sabe hacer**, sin mentir:

```java
public final class UserCacheRedis implements IGetUser {   // no IAddUser, no IRemoveUser
    @Override
    public User get(UserId id) { ... }
}
```

Contratos explícitos, sin ambigüedad `save`/`update`:

- `add` **siempre** crea. Si el id ya existe → `DuplicateUserException`. Nunca sobrescribe.
- `update` **siempre** modifica uno existente. Si no existe → `NotFoundException`.
- `get` devuelve o lanza; nunca `null`.

Y un *contract test* que corre contra **cada** adaptador:

```java
abstract class IAddUserContract {
    abstract IAddUser adapter();
    abstract IGetUser reader();

    @Test
    void add_con_id_existente_no_sobrescribe() {
        var user = UserMother.any();
        adapter().add(user);
        assertThrows(DuplicateUserException.class, () -> adapter().add(user));
    }
}

class IAddUserMongoTest  extends IAddUserContract { ... }
class IAddUserOracleTest extends IAddUserContract { ... }
```

---

## 5. Qué hacer en vuestro microservicio

1. **Nada de `BaseRepository<T,K>`** en el dominio ni en la aplicación.
2. Un puerto por operación; cada servicio inyecta solo los que usa.
3. Escribid el contrato de cada puerto (qué pasa si existe, si no existe) **en el Javadoc**
   y comprobadlo con un *contract test* por adaptador.
4. Si un adaptador necesita lanzar `UnsupportedOperationException`, el problema está en la
   interfaz, no en el adaptador.

---

## Mantra

> *"Una interfaz grande obliga a mentir. Una interfaz pequeña no deja sitio para la
> mentira."*
