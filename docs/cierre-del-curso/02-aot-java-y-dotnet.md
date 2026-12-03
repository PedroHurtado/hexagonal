# 2 — La tendencia: compilación AOT en Java y en .NET

> *"There is no such thing as a free lunch."* — Milton Friedman

---

## 1. JIT frente a AOT

| | **JIT** (lo de siempre) | **AOT** (*Ahead-Of-Time*) |
|---|---|---|
| Qué se distribuye | *Bytecode* (`.jar`) / IL (`.dll`) + una máquina virtual | Un ejecutable nativo para un SO y una CPU |
| Cuándo se compila a máquina | En ejecución, con lo que se observa (perfil) | Al construir, antes de ejecutar |
| Arranque | Lento (cientos de ms – segundos): cargar clases, interpretar, calentar | Muy rápido (decenas de ms) |
| Memoria | Alta (metadatos, JIT, código compilado) | Baja |
| Rendimiento pico | Muy alto tras calentar (optimiza con datos reales) | Algo menor (sin perfil real, salvo PGO) |
| Dinamismo | Total: reflexión, *proxies*, cargar clases en caliente | Limitado: "mundo cerrado" |

**¿Por qué es tendencia?** Por cómo se despliega hoy: contenedores que escalan a cero,
*serverless*, autoescalado en segundos, cientos de microservicios pequeños pagando memoria.
Ahí importan **el arranque y los MB**, no el rendimiento pico tras diez minutos.

---

## 2. .NET: Native AOT

- **.NET 7** (2022): Native AOT para aplicaciones de consola.
- **.NET 8** (2023, LTS): ASP.NET Core con **Minimal APIs**, gRPC y *worker services*.
  Plantilla `dotnet new webapiaot`.
- **.NET 9 / 10**: más librerías compatibles y menos avisos.

```xml
<PropertyGroup>
  <PublishAot>true</PublishAot>
</PropertyGroup>
```

```bash
dotnet publish -c Release -r linux-x64     # binario nativo, sin runtime instalado
```

**Lo que .NET también prohíbe en AOT** (y conviene saberlo, porque es lo mismo que en Java):
`Reflection.Emit` (generar código en ejecución), cargar ensamblados dinámicamente, reflexión
sobre tipos que el *trimmer* ha eliminado. Por eso **MVC con controladores y Razor no están
soportados**, EF Core lo está solo en parte (modelos compilados, consultas precompiladas
experimentales) y la serialización JSON debe usar **generadores de código**
(`JsonSerializerContext`). Microsoft ha ido sustituyendo la reflexión por **source
generators** en todo el framework.

---

## 3. Java: GraalVM Native Image, Spring AOT y Project Leyden

### 3.1 GraalVM Native Image

Compila la aplicación y **todo lo que alcanza** (JDK incluido) a un ejecutable nativo.
Spring Boot 3 lo soporta oficialmente; Quarkus y Micronaut nacieron pensando en ello.

```bash
./mvnw -Pnative native:compile          # ejecutable nativo local (necesita GraalVM)
./mvnw -Pnative spring-boot:build-image # imagen OCI con el ejecutable (Buildpacks)
```

Cifras típicas de un servicio REST + JPA: arranque de **~2 s → ~0,1 s** y memoria de
**~250 MB → ~80 MB**.

### 3.2 Spring AOT

Spring Boot 3 tiene una fase de **procesamiento AOT** en el build: arranca el contexto "en
seco", evalúa las condiciones y **genera código Java** que registra los *beans* sin
reflexión, más los ficheros de metadatos que necesita GraalVM. Es el equivalente a los
*source generators* de .NET.

### 3.3 Project Leyden: la vía intermedia (JDK 24+)

En lugar de renunciar a la JVM, Leyden **adelanta trabajo** a una ejecución de
entrenamiento y lo guarda en una caché:

| JDK | JEP | Qué guarda |
|---|---|---|
| 24 | **483** — *AOT Class Loading & Linking* | Clases ya cargadas y enlazadas |
| 25 (LTS) | **514** — *AOT Command-Line Ergonomics* | Simplifica a un paso: `-XX:AOTCacheOutput=app.aot` |
| 25 (LTS) | **515** — *AOT Method Profiling* | Perfiles de métodos: el JIT calienta antes |

Mantiene **todo el dinamismo de Java** y mejora el arranque de forma notable (sin llegar al
nativo). En **Java 21** tenemos su antecesor, **AppCDS** (*Class Data Sharing*), que es lo que
usamos en el [Dockerfile](03-docker-optimizado-java-21.md).

---

## 4. ¿Qué impide (o complica) AOT en Java?

La respuesta corta: **el dinamismo de Java y de su ecosistema**. GraalVM trabaja con la
**suposición de mundo cerrado** (*closed-world assumption*): en el build tiene que conocer
**todas** las clases, métodos y campos que se usarán en ejecución. Todo lo que se decide en
ejecución lo rompe.

### 4.1 Reflexión

`Class.forName(nombre)`, `getDeclaredMethods()`, `field.set(...)`. El análisis estático no
puede saber qué clase hay en un `String` calculado en ejecución. Si no se declara, **no se
incluye** y falla en ejecución (`ClassNotFoundException`, `NoSuchMethodException`).

- Quién lo usa: **Jackson** (serializar DTOs), **JPA/Hibernate** (entidades), **Spring**
  (inyección por reflexión clásica), validadores, MapStruct no (genera código: por eso es amigo de AOT).
- Solución: metadatos (`reachability-metadata.json` / `reflect-config.json`),
  `RuntimeHints` de Spring, el **GraalVM Reachability Metadata Repository**, o el *tracing
  agent* (`-agentlib:native-image-agent`) para descubrirlos.

### 4.2 *Proxies* dinámicos de JDK

`java.lang.reflect.Proxy` crea clases en ejecución. Los **repositorios de Spring Data**
(`interface PedidoJpaRepository extends JpaRepository`) son *proxies*. En nativo hay que
generarlos en el build (Spring AOT lo hace).

### 4.3 Generación de *bytecode* en ejecución

El gran problema. Native Image **no puede definir clases nuevas en ejecución**, y muchas
librerías Java viven de eso:

- **CGLIB** — `@Configuration` con `proxyBeanMethods`, `@Transactional` / `@Cacheable` /
  AOP sobre clases.
- **ByteBuddy / Javassist** — *proxies* *lazy* de Hibernate, **Mockito**.
- Lenguajes y motores que compilan en caliente (Groovy, *scripting*, plantillas compiladas).

Solución: generar esas clases **en el build** (Spring AOT, *bytecode enhancement* de
Hibernate en el build) o no usarlas.

### 4.4 Carga dinámica de clases

`ServiceLoader` con implementaciones que no se conocen, `ClassLoader`s propios, *plugins*,
OSGi, servidores de aplicaciones, recarga en caliente. Todo lo que diga "cargo un `.jar` que
no estaba al compilar" es incompatible.

### 4.5 Configuración que decide en ejecución

En nativo, **el conjunto de *beans* se fija en el build**: `@Profile`,
`@ConditionalOnProperty` y `@ConditionalOnClass` se evalúan al compilar. Puedes cambiar el
*valor* de una propiedad al arrancar, pero **no qué *beans* existen**. Un arquetipo que
elige "Mongo, Oracle o Redis" con propiedades en ejecución no funciona igual en nativo.

### 4.6 Otros

- **Recursos** (`getResource`), **serialización Java** (`Serializable`) y **JNI**: se
  declaran.
- **Inicialización estática**: hay que decidir qué clases se inicializan en el build y cuáles
  al arrancar (un `static` que lee la hora o abre un fichero en el build es un error).
- **Agentes Java** (`-javaagent`): no existen en nativo. **El agente de OpenTelemetry, APMs
  como Dynatrace/New Relic por agente, etc. no funcionan**; hay que instrumentar con
  Micrometer/OTel SDK.
- **Coste del build:** minutos y varios GB de RAM; y un binario **por SO y arquitectura**
  (se acabó *write once, run anywhere*).
- **Rendimiento pico**: sin JIT, menor que la JVM caliente salvo con PGO (Oracle GraalVM). En
  GraalVM Community solo hay *Serial GC* (G1 solo en Oracle GraalVM, Linux).
- **Tests y depuración**: Mockito no funciona en nativo; los tests nativos van aparte
  (`-PnativeTest`).

### 4.7 Resumen en una tabla

| Lo que Java hace en ejecución | Por qué rompe AOT | Cómo se resuelve |
|---|---|---|
| Reflexión | El build no ve el nombre de la clase | Metadatos / `RuntimeHints` |
| `Proxy` dinámico | Clase creada en ejecución | Generar en el build (Spring AOT) |
| CGLIB / ByteBuddy | Bytecode nuevo en ejecución | Generar en el build o evitarlo |
| `ClassLoader`, plugins | Clases desconocidas al compilar | No soportado |
| `@Profile`, `@Conditional…` | Se evalúan una sola vez, en el build | Asumirlo en el diseño |
| `-javaagent` | No hay JVM donde engancharse | Instrumentación por código |

---

## 5. Qué recomendamos

1. **Java 21 + Spring Boot 3** en JVM, imagen optimizada y **CDS**: el 80 % del beneficio de
   arranque sin cambiar nada ([documento 3](03-docker-optimizado-java-21.md)).
2. **Java 25 (LTS)** en cuanto se pueda: **caché AOT de Leyden**, sin restricciones de mundo
   cerrado.
3. **GraalVM Native Image** solo donde el arranque o la memoria **se pagan**: *serverless*,
   CLIs, *scale-to-zero*, cientos de réplicas. Y con el equipo sabiendo lo de la sección 4.
4. Diseñar pensando en AOT aunque no se use hoy: **constructor en lugar de reflexión,
   generadores de código (MapStruct) en lugar de mapeo por reflexión, pocos `@Conditional`
   decididos en ejecución.** Es, casualmente, lo mismo que pide un buen hexágono:
   explicitar las dependencias.

---

## Mantra

> *"AOT es mundo cerrado: todo lo que Java decidía en ejecución, ahora hay que decidirlo al
> compilar. Java y .NET convergen: menos reflexión, más código generado en el build."*
