# Cooperadora HISJB V3 — integración experimental

## Alcance y aislamiento

- Solamente rama `desarrollo-v3-pwa`, Apps Script y planilla experimental. No modificar ni fusionar con `main`; no publicar el piloto en el sitio de caja V2.
- El ZIP privado `COOP-V3-BACKEND-PRUEBAS.zip` es la fuente del backend. No incorporar su código, IDs privados, claves ni tokens al repositorio público.
- El piloto `coop-v3-pilot-only` usa datos ficticios y debe seguir desconectado. No reenviar su cola histórica ni cambiarle la etiqueta de entorno.
- La futura caja integrada debe tener un almacenamiento IndexedDB exclusivo de V3 experimental, una terminal estable y secuencias persistentes. No eliminar ni reiniciar su cola para resolver errores.

## Preparación del backend experimental

1. Con la cuenta propietaria, abrir el proyecto y comprobar el ID de la planilla configurado en el ZIP contra la planilla experimental. Respaldar ambos recursos de pruebas.
2. Confirmar que no existe un turno abierto y que las hojas Ventas, Turnos y Servicios corresponden al entorno de pruebas.
3. Mantener encabezados existentes y añadir en Ventas J:M: Numero_Bono, Secuencia_V3, Huella_V3, Terminal_V3. En Turnos J:O: UUID_Apertura, Secuencia_Apertura, Huella_Apertura, UUID_Cierre, Secuencia_Cierre, Huella_Cierre. Formatear Numero_Bono como texto antes de probar ceros iniciales.
4. Incorporar Codigo.js y appsscript.json al proyecto experimental. Configurar las dos claves de prueba diferentes en propiedades del proyecto, bajo control del propietario; ejecutar prepararCredenciales. No incluir valores en código ni capturas.
5. Crear una implementación web exclusivamente de pruebas, revisar permisos y obtener la URL /exec de esa implementación. No cambiar la implementación V2.
6. Mantener COOP_V3_TERMINAL sin definir hasta que exista el cliente experimental separado, autenticado y revisado. El propietario enrolará su UUID. Un UUID por sí solo no es una credencial: la sesión VENTAS sigue siendo obligatoria. La autorización offline real necesita validación adicional.

## Validación local ya disponible

Desde la raíz de la rama V3:

```sh
node pruebas/test-sync.cjs
node pruebas/test-transport.cjs
node pruebas/test-integracion-v3.cjs /ruta/privada/Codigo.js
```

El último comando ejecuta el código real del ZIP contra mocks de Google, con el adaptador y motor FIFO de la rama. No hace llamadas de red ni escribe en Google. Verifica pérdida de respuesta posterior a guardar, renovación de sesión, secuencias, UUID, dos ventas con el mismo número visible y total de cierre.

## Puertas de aceptación antes del uso operativo

- Validar URL experimental y sesión VENTAS; el catálogo debe proceder del backend y quedar disponible durante la desconexión.
- Crear una base cliente separada y autorización de terminal; conservar UUID, secuencia, fecha y número al reintentar.
- Probar apertura, dos ventas offline, reconexión y cierre con datos ficticios nuevos. Interrumpir la red durante el envío. Confirmar exactamente dos ventas por UUID y total correcto.
- Repetir un envío idéntico tras el cierre: no añade fila ni importe. La prueba de dos números visibles iguales debe producir dos UUID distintos y dos filas; no utilizar el número para deduplicar.
- Comprobar el formato de seis dígitos en Sheets, incluido 000012. Verificar informes y cierre con registros confirmados.
- La cola no debe confirmar una respuesta incompleta, errónea o con UUID/secuencia distintos. Ante una sesión vencida, conservar pendientes hasta reautenticación.
- Probar recarga, reapertura, almacenamiento, pérdida de respuesta, restauración y reconciliación de secuencia. Validar que el piloto ficticio no pueda transmitir filas.
- No afirmar que Sheets ofrece transacciones atómicas, que el número de seis dígitos es globalmente único ni que una prueba local garantiza el despliegue real.

Estado: pruebas locales de contrato superadas; acceso a Google, despliegue experimental, configuración de terminal e integración real pendientes. V2 fuera del alcance.
