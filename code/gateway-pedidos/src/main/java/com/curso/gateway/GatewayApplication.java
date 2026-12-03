package com.curso.gateway;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

/**
 * Puerta de enlace del sistema de pedidos.
 * <p>
 * No tiene código: las rutas están en {@code application.yml}. Es el patrón
 * <em>Strangler Fig</em> del día 8: los clientes llaman siempre al gateway y nosotros
 * decidimos detrás qué rutas sirve el monolito legacy y cuáles el hexágono nuevo.
 */
@SpringBootApplication
public class GatewayApplication {

    public static void main(String[] args) {
        SpringApplication.run(GatewayApplication.class, args);
    }
}
