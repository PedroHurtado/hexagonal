# 4 — El `docker-compose`: gateway de Spring + hexágono + legacy

> *"Make the change easy, then make the easy change."* — Kent Beck

Fichero: [`code/docker-compose.yml`](../../code/docker-compose.yml).

---

## 1. Qué levantamos

```
                      host :8080
                          │
                ┌─────────▼──────────┐   red "frontend"
                │      gateway       │   Spring Cloud Gateway Server MVC
                │ Java 21 + virtual  │   (la puerta de enlace de Spring)
                └────┬──────────┬────┘
   /api/pedidos/**   │          │   /legacy/**  (StripPrefix=1)
          ┌──────────▼───┐  ┌───▼────────────┐   red "backend" (internal)
          │  pedidos-    │  │  pedidos-      │   sin puertos publicados,
          │  hexagonal   │  │  legacy        │   sin salida a Internet
          └──────────────┘  └────────────────┘
```

Es el patrón **Strangler Fig** del [día 8](../day-08/02-migracion-arquitectonica.md) hecho
infraestructura: el cliente **solo conoce el gateway**. Detrás decidimos qué rutas sirve el
monolito y cuáles el hexágono nuevo; migrar una funcionalidad es **cambiar una ruta**, no
avisar a los consumidores.

---

## 2. La puerta de enlace de Spring

Spring Cloud Gateway tiene dos sabores:

| | Gateway (reactivo) | **Gateway Server MVC** |
|---|---|---|
| Base | WebFlux + Netty | Spring MVC + Tomcat |
| Artefacto (Spring Cloud 2023.0) | `spring-cloud-starter-gateway` | `spring-cloud-starter-gateway-mvc` |
| Modelo | `Mono`/`Flux` en filtros propios | Código imperativo |
| Con Java 21 | — | Hilos virtuales: cada petición proxificada en un hilo virtual |

Usamos **el MVC**, coherente con el [documento 1](01-webflux-para-llamar-a-un-legacy.md):
el gateway es el caso de libro donde "el reactivo sí tenía sentido", y aun así, con hilos
virtuales, ya no hace falta.

> Desde Spring Cloud 2025.0 los artefactos se renombran a
> `spring-cloud-starter-gateway-server-webmvc` y las propiedades pasan a
> `spring.cloud.gateway.server.webmvc.*`. El curso usa Boot 3.3 → Spring Cloud 2023.0.

El gateway **no tiene código**, solo configuración
([`application.yml`](../../code/gateway-pedidos/src/main/resources/application.yml)):

```yaml
spring:
  threads:
    virtual:
      enabled: true
  cloud:
    gateway:
      mvc:
        http-client:
          connect-timeout: 2s
          read-timeout: 10s
        routes:
          - id: pedidos-hexagonal
            uri: ${PEDIDOS_HEXAGONAL_URL:http://localhost:8081}
            predicates:
              - Path=/api/pedidos/**
          - id: pedidos-legacy
            uri: ${PEDIDOS_LEGACY_URL:http://localhost:8082}
            predicates:
              - Path=/legacy/**
            filters:
              - StripPrefix=1        # /legacy/api/pedidos/1 -> /api/pedidos/1
```

- Las URLs de destino llegan por **variables de entorno** desde Compose: la misma imagen
  sirve en local, en *staging* y en producción.
- **Timeouts siempre**: un gateway sin *timeout* de lectura contagia la lentitud de un
  servicio a todos los demás.
- Siguiente paso natural (no incluido): `CircuitBreaker` con Resilience4j y `RateLimiter`
  delante del legacy.

---

## 3. El fichero, por partes

### 3.1 Bloque común con anclas YAML

```yaml
x-java-service: &java-service
  restart: unless-stopped
  read_only: true
  tmpfs:
    - /tmp
  security_opt:
    - no-new-privileges:true
  deploy:
    resources:
      limits:
        cpus: "1.0"
        memory: 512M
  networks:
    - backend
  stop_grace_period: 30s
```

Los tres servicios Java comparten configuración con `<<: *java-service` (**DRY** también en
YAML). Las claves `x-…` son extensiones que Compose ignora.

| Opción | Por qué |
|---|---|
| `restart: unless-stopped` | Si la JVM muere (por ejemplo, `ExitOnOutOfMemoryError`), Docker la levanta |
| `read_only: true` + `tmpfs: /tmp` | Nadie puede escribir en la imagen; Tomcat solo necesita `/tmp` |
| `no-new-privileges` | El proceso no puede escalar privilegios (`setuid`) |
| `memory: 512M` | **Límite del contenedor** que la JVM lee: `MaxRAMPercentage=75` → ~384 MB de *heap* |
| `cpus: "1.0"` | La JVM ve 1 CPU → dimensiona hilos de GC y del `ForkJoinPool` en consecuencia |
| `stop_grace_period: 30s` | Tiempo para el apagado ordenado (`server.shutdown=graceful`) antes de `SIGKILL` |

### 3.2 El gateway: el único puerto publicado

```yaml
  gateway:
    <<: *java-service
    build:
      context: ./gateway-pedidos
    image: curso/gateway-pedidos:1.0
    ports:
      - "8080:8080"
    environment:
      PEDIDOS_HEXAGONAL_URL: http://pedidos-hexagonal:8080
      PEDIDOS_LEGACY_URL: http://pedidos-legacy:8080
    depends_on:
      pedidos-hexagonal:
        condition: service_healthy
      pedidos-legacy:
        condition: service_healthy
    networks:
      - frontend
      - backend
```

- `http://pedidos-hexagonal:8080`: dentro de la red de Compose, **el nombre del servicio es
  el nombre DNS**.
- `depends_on` con `condition: service_healthy`: el gateway no arranca hasta que el
  `HEALTHCHECK` del Dockerfile de cada servicio dice que está listo (y no solo "arrancado").
- Es el único que está en las dos redes.

### 3.3 Los servicios: sin puertos hacia fuera

```yaml
  pedidos-hexagonal:
    <<: *java-service
    build:
      context: ./pedidos-hexagonal
    image: curso/pedidos-hexagonal:1.0
    expose:
      - "8080"
```

`expose` documenta el puerto, pero **no lo publica en el host**: el único camino para
llegar al servicio es el gateway.

El legacy recibe su configuración por entorno, y la clave con un valor por defecto que se
sobrescribe desde un `.env` (que está en `.gitignore`):

```yaml
    environment:
      PAGOS_URL: http://pasarela-pagos:9090
      MAIL_HOST: smtp
      PAGOS_API_KEY: ${PAGOS_API_KEY:-sk_test_legacy_123}
```

> En producción, las credenciales van en *secrets* (Docker/Kubernetes, Vault), **nunca** en el
> YAML del repositorio.

### 3.4 Redes

```yaml
networks:
  frontend:
  backend:
    internal: true
```

`internal: true` → la red `backend` no tiene salida a Internet ni se puede alcanzar desde el
host. Segmentación de red con dos líneas.

---

## 4. Cómo usarlo

```bash
cd code
docker compose up --build -d          # construye las 3 imágenes y arranca
docker compose ps                      # estado y health de cada servicio
docker compose logs -f gateway         # logs del gateway

# Rutas
curl http://localhost:8080/actuator/gateway/routes          # rutas configuradas

# -> hexágono
curl -i -X POST http://localhost:8080/api/pedidos \
     -H "Content-Type: application/json" \
     -d '{"clienteId":"11111111-1111-1111-1111-111111111111"}'

# -> legacy (el gateway quita /legacy)
curl -i -X POST http://localhost:8080/legacy/api/pedidos \
     -H "Content-Type: application/json" \
     -d '{"clienteId":"11111111-1111-1111-1111-111111111111","clienteEmail":"ana@example.com",
          "lineas":[{"sku":"LIBRO-001","cantidad":2}]}'
curl http://localhost:8080/legacy/api/pedidos/{id}

docker stats                            # memoria y CPU reales de cada JVM
docker compose down                     # parar y borrar contenedores
```

---

## 5. Qué hemos aplicado del curso

| Idea del curso | Dónde aparece |
|---|---|
| Strangler Fig (día 8) | Gateway delante del legacy y del hexágono |
| Configuración fuera del código | URLs y credenciales por entorno |
| Aislar lo externo | Red `backend` interna; solo el gateway expone puerto |
| Fallar rápido y recuperarse | *Health checks*, `ExitOnOutOfMemoryError`, `restart` |
| Simplicidad (documento 1) | Gateway MVC con hilos virtuales, sin Reactor |

---

## Mantra

> *"Un solo puerto hacia fuera, todo lo demás en la red de dentro. El gateway es la costura
> por la que se estrangula al monolito."*
