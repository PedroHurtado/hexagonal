# 7 — Aspectos transversales: auditoría, seguridad, configuración, *health* y tests

---

## 7.1 Auditoría: estática, adelantada y en la capa equivocada

### Qué hace el arquetipo

```java
// MongoUserPersistenceAdapter (igual en Oracle, Redis y el productor Kafka)
@Override
public Mono<Void> deleteById(UUID id) {
    //Mandar registro a auditorias
    AuditProducer.sendRegistro(id.toString(), "Borrado de usuario", "Eliminar usuario en mongo", "204");
    return mongoRepository.deleteById(id);
}
```

### Por qué es un problema

1. **Se audita antes de que ocurra.** La llamada se ejecuta al construir el `Mono`, no al
   ejecutarlo (ver [02](02-webflux-vs-virtual-threads.md)). Si el borrado falla, la
   auditoría ya dice "204". Una auditoría que registra cosas que no han pasado **no sirve
   como auditoría**.
2. **La persistencia conoce códigos HTTP** (`"201"`, `"200"`, `"204"`). El adaptador de
   base de datos no sabe ni debe saber que hay un API REST encima.
3. **Llamada estática**: no se puede sustituir en tests, no se ve en el constructor
   (dependencia oculta) y no se sabe si bloquea.
4. **Responsabilidad mezclada (SRP)**: el adaptador de persistencia persiste **y** audita.
   Y como está copiado en tres adaptadores, hay tres auditorías distintas ("en mongo",
   "en oracle"…) para el mismo hecho de negocio.

### ❌ Bad

```java
AuditProducer.sendRegistro(user.getId().toString(), "Creacion de usuario", "Crear usuario en mongo", "201");
return mongoRepository.save(...);
```

### ✅ Good — la auditoría es un puerto, y se llama cuando el hecho ya ha ocurrido

```java
// application/port/out
public interface AuditLog {
    void record(AuditEvent event);
}

// application/service
public User register(UserName name, Email email) {
    var user = User.register(name, email, clock);
    users.add(user);
    audit.record(AuditEvent.userRegistered(user.id()));   // después del hecho, una sola vez
    return user;
}

// infrastructure/adapter/out/audit — aquí sí se usa la librería corporativa
class CorporateAuditLog implements AuditLog {
    @Override
    public void record(AuditEvent e) {
        AuditProducer.sendRegistro(e.subjectId(), e.action(), e.description(), e.outcome());
    }
}
```

En tests se sustituye por un *fake* que guarda los eventos en una lista.

---

## 7.2 Seguridad

### ✅ Lo que está bien

- *Resource server* OAuth2 con JWT validado contra el JWKS del proveedor de identidad.
- `JwtAuthConverter` que combina los *scopes* con los roles del *realm* como
  `GrantedAuthority`: es la forma correcta de integrar Keycloak con Spring Security.
- Autorización por método con `@PreAuthorize`.
- *Health* público y todo lo demás autenticado.
- CSRF desactivado: correcto para un API *stateless* con *bearer token*.

### ❌ Lo que sobra o está mal

**a) `AuthenticationFilter` decodifica el token por segunda vez y no hace nada con él.**

```java
// infrastructure/config/AuthenticationFilter.java
return tokenUtil.decodeToken(token)
        .doOnNext(user -> log.debug("NIF: {}", user.getUserName()))
        .onErrorResume(e -> { log.error("Error decoding token", e); return Mono.empty(); })
        .then(chain.filter(exchange));
```

- La cadena de Spring Security **ya** ha validado el token. Este filtro repite la
  validación criptográfica en cada petición y descarta el resultado.
- Registra el **NIF** (dato personal) en el log.
- Un token inválido escribe un `ERROR` con traza completa en cada petición.

**b) `TokenUtil` es frágil.** `realmAccess.get("roles")` sin comprobar `null` →
`NullPointerException` si el token no trae `realm_access`. Veinte líneas de
`StringUtils.isNotBlank(jwt.getClaim(x)) ? jwt.getClaim(x) : ""` repetidas.

**c) Configuración redundante.** `JwtConfig` crea un `ReactiveJwtDecoder` que Spring Boot
ya autoconfigura a partir de `jwk-set-uri`. `JwtAuthConverterProperties.resourceId` no se
usa.

**d) Tres librerías de log distintas**: `@Slf4j`, `@JBossLog` y `LoggerFactory.getLogger`
en el mismo proyecto.

### ✅ Good — el usuario autenticado se pide, no se vuelve a decodificar

```java
@GetMapping("/me")
UserResponse me(@AuthenticationPrincipal Jwt jwt) {
    return ...;   // Spring ya ha validado el token
}
```

Si se necesita un objeto propio con los *claims*, un `Converter<Jwt, CurrentUser>` registrado
una vez, con `null`-safety, y sin registrar datos personales.

---

## 7.3 Configuración

### ❌ Credenciales e infraestructura interna en el repositorio

`application-local.yml` contiene **usuarios y contraseñas** de Oracle y MongoDB e
**IPs internas** de bases de datos, Kafka y Redis Sentinel. (No las reproducimos aquí.)

Un arquetipo se **copia**: esas credenciales acabarán en el historial de Git de cada
microservicio. Aunque sean de un entorno de integración, hay que **rotarlas**.

### ✅ Good

```yaml
spring:
  datasource:
    url: ${DB_URL}
    username: ${DB_USER}
    password: ${DB_PASSWORD}
```

Valores en variables de entorno, *secrets* del orquestador o el servidor de configuración
(el arquetipo ya usa Spring Cloud Config: que lo use para esto). Para local, Docker Compose
o Testcontainers con credenciales desechables.

### ❌ Otros

- `spring.main.allow-bean-definition-overriding: true`: oculta conflictos de *beans* en
  lugar de resolverlos.
- `spring.sql.init.mode: always` en un perfil que apunta a una BD compartida.
- `UserRedisRepositoryImpl` crea su propio `new ObjectMapper()` en vez de usar el
  configurado por Spring (pierde módulos y configuración de fechas). La anotación
  `@RedisHash` de `UserRedis` y `key-prefix` de la configuración **no se usan**, porque el
  repositorio es manual con `ReactiveStringRedisTemplate`.
- `OpenApiConfiguration` usa inyección por campo (`@Autowired` en el atributo) y deja el
  contacto vacío.
- `SecurityConfig` permite `/v2/api-docs/**` pero tiene comentada la UI de Swagger.

---

## 7.4 *Health checks*

### Qué hace el arquetipo

```java
// infrastructure/health/...HealthIndicator.java
public class ...HealthIndicator implements ReactiveHealthIndicator {
    // llama por HTTP a un servicio externo (el "bus") y devuelve DOWN si no responde
}
```

Y además un `HealthController` con `/management/custom-health` que devuelve siempre `UP`.

### Por qué es un problema

Un indicador que depende de un **servicio externo** dentro del *health* por defecto hace que,
si el bus se cae, **todos** los pods de **todos** los microservicios se marquen `DOWN`. Si
ese *endpoint* se usa como *liveness probe*, el orquestador los reinicia en bucle: un fallo
ajeno se convierte en una caída general.

El `custom-health` que siempre devuelve `UP` es lo opuesto: no comprueba nada.

**Bien hecho aquí:** timeouts explícitos en el cliente HTTP (`WebClientConfig`) y en la
comprobación (`timeout(5s)`), y `onErrorResume` para no propagar la excepción.

### ✅ Good — grupos de *health* separados

```yaml
management:
  endpoint:
    health:
      probes:
        enabled: true
      group:
        liveness:
          include: livenessState                 # ¿está vivo el proceso? nada externo
        readiness:
          include: readinessState, db            # ¿puedo recibir tráfico? solo MIS dependencias
```

El estado del bus, como **métrica** o en un grupo informativo que no reinicie ni saque pods.

---

## 7.5 Tests

### Qué hace el arquetipo

```java
@SpringBootTest
class Sb4ApplicationTests {
    @Test
    void contextLoads() { }
}
```

Es el único test. Y para pasar necesita Oracle, MongoDB, Redis Sentinel, Kafka, el
servidor de identidad (JWKS) y el *config server* **accesibles**.

### Por qué es un problema

La principal razón de ser de hexagonal es **poder probar el núcleo sin infraestructura**.
Un arquetipo hexagonal sin un solo test del dominio o de un caso de uso enseña la forma y
se salta el objetivo. Los equipos copiarán **cero tests**.

### ✅ Good — lo mínimo que debería traer la plantilla

| Nivel | Ejemplo | Herramienta |
|---|---|---|
| Dominio | `Email` rechaza valores inválidos; `User.rename` actualiza `updatedAt` | JUnit puro |
| Servicio de aplicación | `RegisterUserService` con *fakes* en memoria de `IAddUser` y `AuditLog` | JUnit puro |
| Adaptador de persistencia | *Contract test* compartido por cada adaptador | `@DataJpaTest` / `@DataMongoTest` + Testcontainers |
| Adaptador REST | 201, 400, 404, 409 y 403 | `@WebMvcTest` + `spring-security-test` (`jwt()`) |
| Kafka | Mensaje procesado → confirmado; mensaje roto → DLT | `@EmbeddedKafka` o Testcontainers |
| Arquitectura | `domain` no depende de Spring ni de Reactor | ArchUnit |

Ver [día 5](../day-05/00-README.md).

---

## Qué hacer en vuestro microservicio

1. Auditoría como puerto, llamada después del hecho, desde la aplicación.
2. Seguridad: quedaos con el *resource server* y el conversor de roles; quitad el filtro
   duplicado; no registréis datos personales.
3. Ningún secreto en el repositorio. Rotad los que ya están.
4. *Liveness* sin dependencias externas.
5. La plantilla trae tests de todos los niveles. Sin tests no es una plantilla, es un
   esqueleto.

---

## Mantra

> *"Una auditoría que se escribe antes del hecho no audita: predice."*
