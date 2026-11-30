# 9 — Propuesta: qué debería ser el arquetipo

> *"Una plantilla debe eliminar el trabajo repetitivo, no las decisiones."*

---

## 9.1 Dos plantillas, no una

| | Plantilla **A — CRUD / integración** | Plantilla **B — dominio** |
|---|---|---|
| Cuándo | No salen tres reglas de negocio | Hay reglas, estados, invariantes |
| Estilo | *Vertical slice* (una carpeta por *feature*) | Hexagonal (dominio / aplicación / infraestructura) |
| Capas | Controlador → repositorio Spring Data | Controlador → servicio → puertos ISP → adaptadores |
| Modelos | Entidad + DTOs | Dominio rico + entidad de persistencia + DTOs |
| Referencia en el curso | [`code/pedidos-vertical-slice`](../../code/pedidos-vertical-slice/) | [`code/pedidos-hexagonal`](../../code/pedidos-hexagonal/) |

Lo que **comparten** las dos (eso es lo que de verdad debe estandarizar la empresa):

- Java 21, Spring MVC, `spring.threads.virtual.enabled=true`.
- Seguridad: *resource server* JWT + conversor de roles (lo bueno del arquetipo actual).
- `@RestControllerAdvice` con `ProblemDetail`.
- Configuración tipada; secretos fuera del repositorio.
- Actuator con grupos *liveness* / *readiness*; logs por perfil.
- Puerto `AuditLog` + adaptador de la librería corporativa.
- Plantilla de Kafka con *commit* manual, reintentos, DLT y mensajes como `record`.
- Tests de todos los niveles y reglas ArchUnit.

---

## 9.2 Estructura de la plantilla B

```
com.empresa.<servicio>
├── domain
│   ├── User, UserId, UserName, Email          (sin Spring, sin Reactor, sin Lombok @Data)
│   └── UserNotFoundException, DuplicateUserException, InvalidEmailException
├── application
│   ├── port/out    IAddUser, IGetUser, IUpdateUser, IRemoveUser, AuditLog, PublishUserEvents
│   └── service     RegisterUserService, GetUserService, UpdateUserService, RemoveUserService
└── infrastructure
    ├── adapter/in/rest       UserController, CreateUserRequest, UpdateUserRequest, UserResponse, ApiErrors
    ├── adapter/in/kafka      UserRegisteredListener, UserRegisteredMessage
    ├── adapter/out/persistence  UserJpa, UserJpaMapper, UserRepositoryJpa (IAddUser, IGetUser…)
    ├── adapter/out/audit     CorporateAuditLog
    ├── adapter/out/kafka     UserEventsKafkaPublisher
    └── config                BeanConfiguration, SecurityConfig
```

Un almacén por agregado. Una ruta por recurso. Un *bean* por servicio.

---

## 9.3 Antes / después, de un vistazo

| Arquetipo actual | Propuesta |
|---|---|
| Un molde hexagonal para todos | A (CRUD) o B (dominio) según el servicio |
| WebFlux + R2DBC + Reactor en el dominio | MVC + JDBC/JPA + hilos virtuales; dominio sin Reactor |
| `BaseRepository<T,K>` con 5 operaciones | `IAdd`/`IGet`/`IUpdate`/`IRemove` por agregado |
| `save` y `update` con semántica distinta por adaptador | Contrato escrito + *contract tests* |
| `User` con `@Data` | Agregado con invariantes y *value objects* |
| `validator.validate()` sobre clase sin restricciones | Bean Validation en DTOs + invariantes en dominio |
| `/mongo/users`, `/oracle/users`, `/redis/users` | `/users` |
| `UserDto` con `id` para todo | `CreateUserRequest` / `UpdateUserRequest` / `UserResponse` |
| `PATCH` que pone `null` | `PATCH` parcial real |
| Excepciones → 500 | `ProblemDetail` 400/404/409 |
| Kafka *auto-commit* + `subscribe()` + errores tragados | *Commit* tras procesar, reintentos, DLT, idempotencia |
| Auditoría estática antes del hecho, en persistencia | Puerto `AuditLog` llamado tras el hecho |
| Credenciales en `application-local.yml` | Variables de entorno / *secrets* |
| *Health* depende del bus externo | *Liveness* sin dependencias externas |
| 1 test `contextLoads()` | Tests de dominio, aplicación, adaptadores, API y arquitectura |

---

## 9.4 Checklist para cada microservicio nuevo

- [ ] He escrito las reglas de negocio del servicio y he elegido plantilla A o B.
- [ ] Ningún `Mono`/`Flux` fuera de un adaptador (y ninguno si no hay justificación escrita).
- [ ] Ningún repositorio genérico; cada servicio inyecta solo los puertos que usa.
- [ ] Ningún `throw new UnsupportedOperationException` en un adaptador.
- [ ] El dominio no importa nada de `org.springframework`, `jakarta`, `reactor` ni `lombok.Data` (ArchUnit).
- [ ] Los ids y fechas los genera el dominio con un `Clock` inyectado.
- [ ] El cliente no puede enviar el `id` al crear.
- [ ] Hay `@RestControllerAdvice` y cada excepción de dominio tiene su código HTTP.
- [ ] Los *listeners* de Kafka confirman tras procesar, tienen DLT y son idempotentes.
- [ ] La auditoría se registra después de que la operación haya tenido éxito.
- [ ] No hay secretos ni IPs en el repositorio.
- [ ] Hay tests de dominio y de servicio que corren **sin Spring** y en milisegundos.

---

## 9.5 Ejercicio para el equipo

1. Tomad el arquetipo y elegid **un** almacén (el que use vuestro servicio). Borrad los
   otros dos, sus controladores y sus *beans*.
2. Sustituid `BaseRepository` por puertos ISP siguiendo el [ejercicio Pizza](../ejercicio-pizza-isp/).
3. Pasad de WebFlux a MVC con hilos virtuales. Medid las líneas de código antes y después.
4. Corregid los cuatro bugs: `POST` con id, `PATCH` con `null`, 404 → 500 y `fechaActualizacion`.
5. Escribid un *contract test* para `IAddUser` que falle con el comportamiento actual de
   `save` y pase con el vuestro.
6. Arreglad el consumidor Kafka y demostrad con un test que un mensaje que falla acaba en
   la DLT.

**Pregunta para el debate:** ¿cuál de vuestros microservicios tiene de verdad tres reglas
de negocio? Para los que no, ¿qué os ahorráis con la plantilla A?

---

## Mantra

> *"Estandarizad lo transversal. Decidid la arquitectura servicio a servicio."*
