# 5 — Adaptadores REST: la infraestructura se filtra al contrato

---

## 5.1 La URL dice qué base de datos usas

### Qué hace el arquetipo

```java
@RestController @RequestMapping("/mongo/users")  public class UserMongoController  implements UserApi { ... }
@RestController @RequestMapping("/oracle/users") public class UserOracleController implements UserApi { ... }
@RestController @RequestMapping("/redis/users")  public class UserRedisController  implements UserApi { ... }
```

Tres controladores **idénticos** (77 líneas cada uno, copiados) que solo cambian el
`@Qualifier`. Para alimentarlos, `UserUseCaseConfig` declara **doce** *beans*
(`createUserRedis`, `createUserMongo`, `createUserOracle`, `getUserRedis`…).

### Por qué es un problema

- **Es lo contrario de hexagonal.** La idea de puertos y adaptadores es que quien llama
  **no sepa** qué hay detrás. Aquí el cliente del API elige la base de datos en la URL. Si
  mañana Oracle se sustituye, se rompe el contrato público.
- **Ningún microservicio real** guarda el mismo agregado en tres almacenes a elección del
  cliente. Como demo de "mirad, conecta con todo" vale; como **plantilla para copiar**,
  los equipos copiarán la estructura con tres variantes y doce *beans*.
- Duplicación: un cambio en el controlador hay que hacerlo tres veces.
- `spring.main.allow-bean-definition-overriding: true` en `application.yml` esconde los
  choques de nombres que este tipo de configuración provoca.

### ❌ Bad

```java
@Bean("createUserRedis")  public CreateUserUseCase createUserUseCaseRedis(@Qualifier("redisUserRepository")  UserRepository r, Validator v) { ... }
@Bean("createUserMongo")  public CreateUserUseCase createUserUseCaseMongo(@Qualifier("mongoUserRepository")  UserRepository r, Validator v) { ... }
@Bean("createUserOracle") public CreateUserUseCase createUserUseCaseOracle(@Qualifier("oracleUserRepository") UserRepository r, Validator v) { ... }
// × 4 casos de uso
```

### ✅ Good

Un servicio, **un** almacén para su agregado, **un** controlador:

```java
@RestController
@RequestMapping("/users")
class UserController { ... }
```

Si de verdad hay dos almacenes (p. ej. BD + caché), es **un** adaptador que compone
ambos (o un decorador de caché), elegido en configuración, nunca en la URL:

```java
@Bean
IGetUser getUser(UserJpaAdapter db, UserCacheRedis cache) {
    return new CachedGetUser(cache, db);   // decorador: mira la caché y, si no, la BD
}
```

---

## 5.2 `POST` con `id` del cliente: sobrescritura de usuarios

### Qué hace el arquetipo

```java
// infrastructure/rest/dto/UserDto.java
@Data
public class UserDto {
    private String id;      // ← el cliente puede mandarlo
    private String name;
    private String email;
}
```

`UserRestMapper.toDomain` copia el `id`, `CreateUserUseCase` no lo comprueba y el adaptador
solo genera uno si viene `null`. Con Mongo y Redis, `save` con un id existente **reemplaza**
el registro.

**Consecuencia:** `POST /mongo/users {"id":"<id de otro>", "name":"x", "email":"y"}`
sobrescribe a otro usuario. Contra Oracle, en cambio, un id nuevo enviado por el cliente
**falla** (ver la tabla de LSP en [03](03-repositorio-generico-isp-lsp.md)).

Además `id` es `String`: un valor que no sea UUID lanza `IllegalArgumentException` en el
mapper → **500**.

### ❌ Bad

```java
public class UserDto { private String id; private String name; private String email; }   // sirve para entrada y salida
```

### ✅ Good — DTOs separados por intención

```java
record CreateUserRequest(@NotBlank String name, @NotBlank @Email String email) { }   // sin id
record UpdateUserRequest(String name, @Email String email) { }                      // parcial, sin id
record UserResponse(UUID id, String name, String email, Instant createdAt) { }
```

El id **lo genera el servidor** (dominio). El cliente no puede ni intentarlo.

---

## 5.3 `PATCH` que borra campos

### Qué hace el arquetipo

```java
// UserApi
@PatchMapping("/{id}")
Mono<UserDto> updateUser(@PathVariable UUID id, @RequestBody UserDto userDto);

// MongoUserPersistenceAdapter.update (igual en Redis; Oracle con UPDATE ... SET NAME = :name, EMAIL = :email)
existing.setName(user.getName());
existing.setEmail(user.getEmail());
```

`PATCH` significa **modificación parcial**. Si el cliente manda solo `{"name": "Ana"}`,
`email` llega a `null` y se **guarda como `null`**. Se comporta como un `PUT` mal hecho.

### ✅ Good

O se usa `PUT` con reemplazo completo (y validación de que vienen todos los campos), o un
`PATCH` real que solo toca lo enviado, expresado como operaciones de dominio:

```java
@PatchMapping("/{id}")
UserResponse patch(@PathVariable UUID id, @Valid @RequestBody UpdateUserRequest req) {
    return UserResponse.from(updateUser.update(new UserId(id), req.name(), req.email()));
}

// en el servicio de aplicación
if (name != null)  user.rename(new UserName(name), clock);
if (email != null) user.changeEmail(new Email(email), clock);
```

---

## 5.4 Errores: todo acaba en 500

### Qué hace el arquetipo

- Los casos de uso lanzan `NotFoundException` (de `application`) y
  `ConstraintViolationException`.
- **No hay** `@RestControllerAdvice` ni manejador de errores → ambas llegan al cliente como
  **500 Internal Server Error**.
- Los controladores añaden `switchIfEmpty(Mono.error(new ResponseStatusException(NOT_FOUND)))`,
  pero es **código muerto**: el caso de uso nunca devuelve vacío, ya ha lanzado
  `NotFoundException` antes.
- `DeleteUserUseCase` hace `findById` + `deleteById`: dos viajes a la BD y una carrera
  entre ambos.

### ❌ Bad

```java
return getUserUseCase.getById(id)
        .map(userMapper::toDto)
        .switchIfEmpty(Mono.error(new ResponseStatusException(HttpStatus.NOT_FOUND, "Usuario no encontrado"))); // nunca ocurre
```

### ✅ Good — un traductor de errores en el borde

```java
@RestControllerAdvice
class ApiErrors {

    @ExceptionHandler(UserNotFoundException.class)
    ProblemDetail notFound(UserNotFoundException e) {
        return ProblemDetail.forStatusAndDetail(HttpStatus.NOT_FOUND, e.getMessage());
    }

    @ExceptionHandler({InvalidEmailException.class, MethodArgumentNotValidException.class})
    ProblemDetail badRequest(Exception e) {
        return ProblemDetail.forStatusAndDetail(HttpStatus.BAD_REQUEST, e.getMessage());
    }

    @ExceptionHandler(DuplicateUserException.class)
    ProblemDetail conflict(DuplicateUserException e) {
        return ProblemDetail.forStatusAndDetail(HttpStatus.CONFLICT, e.getMessage());
    }
}
```

Ver [día 3 — gestión de errores en el borde](../day-03/04-gestion-de-errores-en-el-borde.md).

---

## 5.5 Detalles menores

- `GET /users` devuelve **todos** los usuarios sin paginar.
- Importaciones sin usar (`AuditProducer`, `User`) en los tres controladores.
- `@PreAuthorize("hasAnyAuthority('GESTOR')")` repetido en cada método: si todo el
  controlador requiere el mismo rol, se pone una vez a nivel de clase o en la cadena de
  seguridad.

---

## Qué hacer en vuestro microservicio

1. Rutas por **recurso**, nunca por tecnología.
2. DTOs separados: *request* de creación (sin id), *request* de actualización y *response*.
3. `PATCH` parcial de verdad o `PUT` completo; nunca un híbrido.
4. Un `@RestControllerAdvice` con `ProblemDetail` desde el primer día.
5. Paginación en los listados.

---

## Mantra

> *"El contrato del API habla del negocio. Si en la URL aparece el nombre de una base de
> datos, el hexágono tiene una fuga."*
