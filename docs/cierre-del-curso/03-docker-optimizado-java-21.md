# 3 — Cómo se optimiza una imagen Docker para Java 21

> *"Build once, run anywhere — but build it small."*

El Dockerfile completo está en cada servicio:
[`code/pedidos-hexagonal/Dockerfile`](../../code/pedidos-hexagonal/Dockerfile) (idéntico en
[`pedidos-legacy`](../../code/pedidos-legacy/Dockerfile) y
[`gateway-pedidos`](../../code/gateway-pedidos/Dockerfile)).

---

## 1. El punto de partida (lo que se ve en muchos proyectos)

```dockerfile
# ❌ Bad
FROM openjdk:21                      # JDK completo (~500 MB), imagen además obsoleta
COPY . .                             # todo: .git, target, IDE...
RUN ./mvnw package                   # descarga Internet entero en cada build
EXPOSE 8080
CMD java -Xmx1g -jar target/*.jar    # forma shell, root, heap fijo, un solo fat jar
```

Problemas:

| # | Problema | Consecuencia |
|---|---|---|
| 1 | JDK + Maven + código fuente en la imagen final | Imagen de 500–800 MB, más superficie de ataque |
| 2 | `COPY . .` antes de compilar | Cualquier cambio invalida la caché: **se bajan todas las dependencias** otra vez |
| 3 | Un *fat jar* en una sola capa | Cambias una línea → subes y descargas **60–80 MB** en cada despliegue |
| 4 | Se ejecuta como `root` | Si alguien escapa de la app, es root en el contenedor |
| 5 | `-Xmx1g` fijo | No se adapta al límite de memoria del contenedor → `OOMKilled` |
| 6 | `CMD java ...` en forma *shell* | El PID 1 es `sh`, no `java`: `SIGTERM` no llega y el apagado es a lo bruto |
| 7 | Sin *health check* | Docker/Compose no saben si la app está lista |

---

## 2. Las nueve optimizaciones

### (1) *Multi-stage build*: compilar en una imagen, ejecutar en otra

```dockerfile
FROM maven:3.9-eclipse-temurin-21-alpine AS build     # JDK 21 + Maven
...
FROM eclipse-temurin:21-jre-alpine AS runtime         # solo JRE 21
```

El JDK, Maven, el código fuente y el repositorio `.m2` se quedan en la etapa `build`. La
imagen final solo lleva **un JRE y la aplicación**.

### (2) Orden de capas: lo que menos cambia, primero

```dockerfile
COPY pom.xml .
RUN --mount=type=cache,target=/root/.m2 mvn -B -q dependency:go-offline
COPY src src
RUN --mount=type=cache,target=/root/.m2 mvn -B -q package -DskipTests
```

- Copiamos **solo el `pom.xml`** y bajamos dependencias: mientras no cambie el `pom`, esa
  capa sale de la caché.
- `--mount=type=cache` (BuildKit) mantiene el `~/.m2` **entre builds** sin meterlo en la
  imagen.
- Los tests se ejecutan en el *pipeline* de CI, no en el `docker build`.

### (3) *Layered jar*: partir el *fat jar* en capas

```dockerfile
RUN java -Djarmode=tools -jar target/*.jar extract --layers --destination extracted
```

Spring Boot 3.3+ separa el jar en cuatro carpetas, de menos a más volátil:

| Capa | Contenido | ¿Cambia en cada commit? |
|---|---|---|
| `dependencies` | Spring, Hibernate, Jackson… | No |
| `spring-boot-loader` | El *launcher* de Boot | No |
| `snapshot-dependencies` | Dependencias `-SNAPSHOT` | A veces |
| `application` | **Tus clases** | Sí (unos KB) |

Cada carpeta se copia en un `COPY` distinto = una capa de imagen distinta. Al desplegar una
nueva versión, el registro y los nodos **solo transfieren la última capa**.

> En Boot 3.2 o anterior el comando era `-Djarmode=layertools ... extract`.

### (4) Usuario sin privilegios

```dockerfile
RUN addgroup -S spring && adduser -S spring -G spring
USER spring:spring
```

### (5) Imagen base: JRE, Alpine y nada más

| Base | Tamaño aprox. |
|---|---|
| `eclipse-temurin:21-jdk` | ~450 MB |
| `eclipse-temurin:21-jre` (Ubuntu) | ~270 MB |
| **`eclipse-temurin:21-jre-alpine`** | **~190 MB** |
| JRE propio con `jlink` | ~100 MB |
| `distroless/java21` | ~200 MB, sin *shell* |

Un paso más es **`jlink`**: construir un JRE con **solo los módulos** que usa la app
(`jdeps --print-module-deps app.jar`). Ahorra espacio, pero obliga a mantener la lista de
módulos; para el curso nos quedamos con el JRE Alpine.

### (6) CDS: arrancar más rápido en Java 21 (sin GraalVM)

***Class Data Sharing*** guarda en un fichero las clases ya leídas, verificadas y
procesadas, para que el siguiente arranque las **mapee de memoria** en vez de volver a
cargarlas desde los jars.

```dockerfile
# Arranque de entrenamiento durante el build: levanta el contexto y sale
RUN java -XX:ArchiveClassesAtExit=app.jsa -Xlog:cds=off -Xlog:cds+dynamic=off \
         -Dspring.context.exit=onRefresh -jar app.jar
...
ENTRYPOINT ["java", "-XX:SharedArchiveFile=app.jsa", "-jar", "app.jar"]
```

- `spring.context.exit=onRefresh` (Boot 3.3+) arranca el contexto completo y termina, sin
  atender tráfico.
- El archivo se genera **en la imagen final**, con la misma JVM y el mismo *classpath* con
  los que se ejecutará: si no coinciden, la JVM lo ignora.
- Por eso extraemos el jar **sin** `--launcher`: queda un `app.jar` que referencia `lib/`
  por *classpath*, que es lo que CDS necesita.
- Es el antecesor directo de la caché AOT de Leyden (Java 24/25): ver el
  [documento 2](02-compilacion-aot-en-java.md).

### (7) La JVM y los límites del contenedor

Desde Java 10 la JVM **lee los límites de cgroups** (CPU y memoria del contenedor). Lo que
no hay que hacer es fijar `-Xmx`: se pone un **porcentaje**.

```dockerfile
ENV JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=75.0 -XX:+ExitOnOutOfMemoryError"
```

- `MaxRAMPercentage=75`: el *heap* usa el 75 % del límite del contenedor (el resto es para
  *metaspace*, pilas, *buffers*, CDS). Por defecto sería solo el **25 %**.
- `ExitOnOutOfMemoryError`: si hay un OOM, la JVM muere y el orquestador la reinicia, en vez
  de quedarse viva y medio rota.
- Se pone en `JAVA_TOOL_OPTIONS` para poder **sobrescribirlo desde Compose/Kubernetes** sin
  reconstruir la imagen.
- Recolector: con ≤ 1 CPU y < 1792 MB la JVM elige **Serial GC** sola, que es lo correcto
  para contenedores pequeños. Con más recursos, G1. ZGC generacional
  (`-XX:+UseZGC -XX:+ZGenerational`) si la latencia es crítica y hay memoria.

### (8) *Health check*

```dockerfile
HEALTHCHECK --interval=10s --timeout=3s --start-period=30s --retries=5 \
  CMD wget -qO- http://localhost:8080/actuator/health/readiness || exit 1
```

Usamos el grupo **`readiness`** de Actuator (`management.endpoint.health.probes.enabled=true`)
y no `/actuator/health` a secas: este último incluye, por ejemplo, el servidor de correo
del legacy, y una dependencia externa caída **no** debe marcar el contenedor como roto.

### (9) `ENTRYPOINT` en forma *exec* y apagado ordenado

```dockerfile
ENTRYPOINT ["java", "-XX:SharedArchiveFile=app.jsa", "-jar", "app.jar"]
```

En forma *exec* (array JSON) `java` es el **PID 1** y recibe `SIGTERM`. Con
`server.shutdown=graceful` Spring deja de aceptar peticiones nuevas y termina las que
estaban en curso antes de salir.

### (+) `.dockerignore`

```
target/
.mvn/
mvnw
.idea/
.git/
```

Lo que no entra en el contexto de build **no se envía al demonio** y **no invalida la caché**.

---

## 3. El Dockerfile completo

```dockerfile
# syntax=docker/dockerfile:1.7

# ---------- Etapa 1: compilar ----------
FROM maven:3.9-eclipse-temurin-21-alpine AS build
WORKDIR /workspace
COPY pom.xml .
RUN --mount=type=cache,target=/root/.m2 mvn -B -q dependency:go-offline
COPY src src
RUN --mount=type=cache,target=/root/.m2 mvn -B -q package -DskipTests
RUN java -Djarmode=tools -jar target/*.jar extract --layers --destination extracted \
 && mv extracted/application/*.jar extracted/application/app.jar

# ---------- Etapa 2: ejecutar ----------
FROM eclipse-temurin:21-jre-alpine AS runtime
WORKDIR /app
RUN addgroup -S spring && adduser -S spring -G spring

COPY --from=build /workspace/extracted/dependencies/          ./
COPY --from=build /workspace/extracted/spring-boot-loader/    ./
COPY --from=build /workspace/extracted/snapshot-dependencies/ ./
COPY --from=build /workspace/extracted/application/           ./

RUN java -XX:ArchiveClassesAtExit=app.jsa -Xlog:cds=off -Xlog:cds+dynamic=off \
         -Dspring.context.exit=onRefresh -jar app.jar

USER spring:spring
ENV JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=75.0 -XX:+ExitOnOutOfMemoryError"
EXPOSE 8080

HEALTHCHECK --interval=10s --timeout=3s --start-period=30s --retries=5 \
  CMD wget -qO- http://localhost:8080/actuator/health/readiness || exit 1

ENTRYPOINT ["java", "-XX:SharedArchiveFile=app.jsa", "-Xlog:cds=off", "-Xlog:cds+dynamic=off", "-jar", "app.jar"]
```

---

## 4. Cambios en la aplicación para que todo esto funcione

En `pom.xml`:

```xml
<java.version>21</java.version>
...
<dependency>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-actuator</artifactId>
</dependency>
```

En `application.properties`:

```properties
spring.threads.virtual.enabled=true                 # hilos virtuales (documento 1)
server.shutdown=graceful                            # apagado ordenado con SIGTERM
management.endpoint.health.probes.enabled=true      # /actuator/health/readiness y /liveness
```

---

## 5. Medirlo en clase

```bash
cd code
docker compose build

# Tamaño de cada imagen
docker images "curso/*"

# Las capas: la de la aplicación pesa KB, la de dependencias decenas de MB
docker history curso/pedidos-hexagonal:1.0

# Cambia una línea de código, reconstruye y mira qué capas se rehacen:
# solo "application" (y la del CDS); el resto sale "CACHED"
docker compose build pedidos-hexagonal

# Tiempo de arranque con y sin CDS (busca "Started ... in X seconds")
docker run --rm curso/pedidos-hexagonal:1.0
docker run --rm --entrypoint java curso/pedidos-hexagonal:1.0 -jar app.jar

# Memoria real con el límite de 512 MB
docker compose up -d && docker stats --no-stream
```

Lo que se debe observar:

- La imagen final es **mucho menor** que una con JDK, y **no contiene** ni Maven ni el código
  fuente.
- Un cambio de código **solo reconstruye y sube la última capa**.
- Con el archivo CDS el arranque baja de forma apreciable (del orden de un 20–40 % en una
  app Spring Boot típica).
- La JVM respeta el límite del contenedor: no hay `OOMKilled`.

---

## 6. Alternativa sin Dockerfile: Buildpacks

```bash
./mvnw spring-boot:build-image -Dspring-boot.build-image.imageName=curso/pedidos:1.0
```

Los *Cloud Native Buildpacks* de Paketo hacen casi todo lo anterior solos (capas, usuario no
root, cálculo de memoria, CDS con `BP_JVM_CDS_ENABLED=true`). Es una buena opción por
defecto; el Dockerfile explícito sirve para **entender** qué se está haciendo y para
controlarlo cuando hace falta.

---

## Mantra

> *"Una imagen de Java bien hecha: compilar fuera, capas de menos a más volátil, solo JRE,
> sin root, memoria en porcentaje, PID 1 = java."*
