# syntax=docker/dockerfile:1.7
# =============================================================================
#  Imagen optimizada para un servicio Spring Boot con Java 21
#  Explicación paso a paso: docs/cierre-del-curso/03-docker-optimizado-java-21.md
# =============================================================================

# ---------- Etapa 1: compilar ------------------------------------------------
# JDK + Maven solo existen aquí; no llegan a la imagen final.
FROM maven:3.9-eclipse-temurin-21-alpine AS build
WORKDIR /workspace

# (1) Primero el pom: mientras no cambien las dependencias, esta capa sale de caché.
COPY pom.xml .
RUN --mount=type=cache,target=/root/.m2 mvn -B -q dependency:go-offline

# (2) Después el código, que es lo que cambia en cada commit.
COPY src src
RUN --mount=type=cache,target=/root/.m2 mvn -B -q package -DskipTests

# (3) Partir el fat jar en capas: dependencias / loader / snapshots / aplicación.
RUN java -Djarmode=tools -jar target/*.jar extract --layers --destination extracted \
 && mv extracted/application/*.jar extracted/application/app.jar

# ---------- Etapa 2: ejecutar ------------------------------------------------
# Solo JRE (sin compilador, sin Maven) sobre Alpine.
FROM eclipse-temurin:21-jre-alpine AS runtime
WORKDIR /app

# (4) Usuario sin privilegios.
RUN addgroup -S spring && adduser -S spring -G spring

# (5) Capas de menos a más volátil: un cambio de código solo sube la última (~KB).
COPY --from=build /workspace/extracted/dependencies/          ./
COPY --from=build /workspace/extracted/spring-boot-loader/    ./
COPY --from=build /workspace/extracted/snapshot-dependencies/ ./
COPY --from=build /workspace/extracted/application/           ./

# (6) CDS: arranque de entrenamiento que vuelca las clases cargadas a un archivo.
#     spring.context.exit=onRefresh -> arranca el contexto y sale (no atiende tráfico).
RUN java -XX:ArchiveClassesAtExit=app.jsa -Xlog:cds=off -Xlog:cds+dynamic=off \
         -Dspring.context.exit=onRefresh -jar app.jar

USER spring:spring

# (7) La JVM lee los límites del contenedor (cgroups); le decimos qué porcentaje usar.
ENV JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=75.0 -XX:+ExitOnOutOfMemoryError"

EXPOSE 8080

# (8) Health check contra Actuator (wget viene en Alpine/BusyBox).
HEALTHCHECK --interval=10s --timeout=3s --start-period=30s --retries=5 \
  CMD wget -qO- http://localhost:8080/actuator/health/readiness || exit 1

# (9) Forma exec: java es el PID 1 y recibe SIGTERM -> apagado ordenado.
ENTRYPOINT ["java", "-XX:SharedArchiveFile=app.jsa", "-Xlog:cds=off", "-Xlog:cds+dynamic=off", "-jar", "app.jar"]
