# Cierre del curso — De la arquitectura al despliegue

> *"Simplicity — the art of maximizing the amount of work not done — is essential."*
> — Manifiesto Ágil (2001)

Hemos pasado ocho sesiones separando el negocio de la tecnología. Este último bloque
responde a la pregunta que viene después: **¿con qué tecnología lo ejecutamos y cómo lo
desplegamos?** Y la respuesta sigue el mismo hilo que todo el curso: **la solución más
simple que resuelve el problema real**.

---

## Agenda

| # | Tema | Documento |
|---|---|---|
| 1 | WebFlux para llamar a un legacy: por qué es una locura, y las ventajas de **Java 21 y los hilos virtuales** | [01](01-webflux-para-llamar-a-un-legacy.md) |
| 2 | La tendencia: **compilación AOT** en Java y .NET, y **qué la impide en Java** | [02](02-aot-java-y-dotnet.md) |
| 3 | Cómo se **optimiza una imagen Docker** para Java 21 | [03](03-docker-optimizado-java-21.md) |
| 4 | El **`docker-compose`** con la puerta de enlace de Spring (Spring Cloud Gateway) | [04](04-docker-compose.md) |

---

## El código

```
code/
├── docker-compose.yml          ← gateway + hexágono + legacy
├── gateway-pedidos/            ← NUEVO: Spring Cloud Gateway Server MVC (Java 21)
│   └── Dockerfile
├── pedidos-hexagonal/          ← ahora Java 21 + hilos virtuales + Actuator
│   └── Dockerfile
└── pedidos-legacy/             ← ahora Java 21 + hilos virtuales + Actuator
    └── Dockerfile
```

```bash
cd code
docker compose up --build -d
curl http://localhost:8080/actuator/gateway/routes
```

---

## Las cuatro ideas para llevarse

1. **No uses reactivo para esperar a otro.** El límite lo pone el legacy; los hilos virtuales
   te dan la misma escalabilidad con código normal.
2. **AOT es "mundo cerrado".** Todo lo que Java decide en ejecución (reflexión, *proxies*,
   *bytecode* generado) hay que decidirlo en el build. Diseña explícito y estarás preparado.
3. **Una imagen Java bien hecha** compila fuera, va en capas, lleva solo JRE, no es root,
   usa la memoria en porcentaje y tiene a `java` como PID 1.
4. **Un solo puerto hacia fuera.** El gateway es la costura por la que se migra el monolito
   sin que los clientes se enteren.

---

> *"El dominio no sabe que existe Spring. Y el contenedor no sabe que existe el dominio.
> Cada cosa en su sitio."*
