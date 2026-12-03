# gateway-pedidos

Puerta de enlace del sistema con **Spring Cloud Gateway Server MVC** (Java 21 + hilos
virtuales). Enruta:

| Ruta pública | Destino |
|---|---|
| `/api/pedidos/**` | `pedidos-hexagonal` |
| `/legacy/**` (quita el prefijo) | `pedidos-legacy` |

Se arranca con el resto del sistema desde [`code/docker-compose.yml`](../docker-compose.yml).
Explicación en [docs/cierre-del-curso](../../docs/cierre-del-curso/).
