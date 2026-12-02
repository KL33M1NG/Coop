# Contrato de sincronización V3 — propuesta, no desplegada

## Invariantes
- Una única terminal autorizada para ventas; administración online desde otros equipos.
- No usar el flujo V2 de apertura/cierre desde otra terminal mientras exista una autorización offline vigente. El servidor debe imponerlo, no solo la interfaz.
- Cada apertura, venta y cierre recibe UUID propio, secuencia local y fecha ISO UTC al ocurrir. Identificadores estables entre reintentos.
- IndexedDB confirma la transacción de estado y cola antes de imprimir. Una venta confirmada localmente no se elimina al fallar la red.
- El servidor valida permiso, terminal, secuencia, fechas, servicio, vendedor, importe, medio y titular; nunca confía en totales enviados.
- Repetir UUID con mismo contenido devuelve el resultado original; contenido distinto produce conflicto. Comprobar duplicado antes de comprobar turno activo, incluso si ya está cerrado.
- Mantener fechas originales en las hojas existentes y fecha de recepción separada en auditoría. Recalcular contadores a partir de ventas persistidas.
- Reconciliar escrituras parciales de Sheets: la escritura de varias hojas no es una transacción atómica. Usar bloqueo del servidor y claves estables, recuperar resultados tras fallo y no confirmar hasta verificar persistencia.
- Procesar secuencialmente apertura → ventas → cierre. Detener ante conflicto sin borrar cola. Solo confirmar localmente IDs expresamente aceptados.
- Sincronizar al abrir, al volver a estar online y periódicamente mientras abierta. No prometer ejecución con navegador cerrado.
- Autorización offline requiere enrolamiento online, credencial local protegida y caducidad; no almacenar contraseña en claro. La autorización de servidor y la revocación no pueden verificarse sin red. Si expira, conservar cola y solicitar ingreso online para sincronizar. No habilitar estadísticas administrativas offline sin autorización y protección de datos.
- No activar una actualización del Service Worker durante turno activo o con operaciones pendientes; conservar IndexedDB entre versiones. Solicitar persistencia, respaldos privados descargables y restauración validada.

## API V2: cambios imprescindibles
Actualmente iniciarTurno genera ID y hora en servidor; finalizarTurno usa fecha de recepción y cache de sesión para reintento; registrarVenta verifica turno activo antes del UUID duplicado. No es seguro simplemente repetir esas llamadas al recuperar conexión. Crear contrato específico de V3 y probarlo en Apps Script de pruebas antes de modificar producción.

## Pruebas de aceptación
1. Apertura, venta y cierre offline; reinicio del navegador.
2. Corte después de escribir en Sheets pero antes de recibir respuesta; reintento sin duplicados.
3. Corte durante actualización de contadores o cierre; reconciliación.
4. Varios turnos offline consecutivos; fechas y secuencia originales.
5. Sesión expirada, revocada o rol ADMIN intentando enviar ventas.
6. Segunda pestaña/terminal; evitar caja simultánea y doble sincronizador.
7. Actualización de página conservando cola; restauración desde respaldo.
8. Comparar cantidades e importes locales con las hojas de pruebas y validar impresión.

El piloto publicado en esta rama solo cubre persistencia local de datos ficticios. No incluye este contrato operativo ni puede sincronizar con ninguna API.

## Identificación de bonos (decisión aprobada)
- Número visible de seis dígitos como texto (000000–999999), generado mediante crypto.getRandomValues y reservado en la misma transacción IndexedDB que guarda la venta. Verificar colisiones contra el historial local conservado; nunca modificar el número al reintentar.
- UUID de la operación como clave técnica única e inmutable. El número visible no es clave primaria ni se utiliza para actualizar filas. Un UUID repetido con contenido idéntico es un reintento; con contenido distinto es conflicto.
- Tanto online como offline, guardar primero localmente y enviar por la misma cola FIFO. No adelantar ventas nuevas a aperturas o ventas pendientes.
- En Sheets conservar ID histórico y almacenar UUID y número visible en columnas nuevas de texto. No convertir a número ni perder ceros iniciales. No renumerar bonos históricos.
- Si dos terminales, restauraciones o registros históricos producen un mismo número visible, conservar ambos UUID y registrar la colisión para administración; no sobrescribir ni renumerar un comprobante impreso. Para búsqueda inequívoca usar también fecha/turno o UUID. Una sola terminal reduce este riesgo, no lo elimina.
- Pruebas adicionales: números con cero inicial, colisión local forzada, dos UUID con igual número visible en servidor, reintento tras respuesta perdida, alternancia offline/online y persistencia de los identificadores después de reiniciar.

## Estado del receptor privado experimental
Se preparó una adaptación privada del backend V2 para la planilla de pruebas (no incluida en el repositorio público). Pruebas Node con servicios simulados: roles, bloqueo de escrituras V2 al habilitar terminal V3, secuencia, UUID repetido, dos números visibles iguales, reintentos después del cierre y recálculo de totales. No desplegado. Pendiente integración autenticada del cliente, enrolamiento de terminal y credenciales offline, migración de encabezados, formato de texto para ceros iniciales y validación real de Google Sheets, incluyendo recuperación de escrituras parciales. No enviar datos ficticios del piloto a producción.

## Piloto de autenticación local
Verificador PBKDF2-SHA256 de 600000 iteraciones, sal aleatoria, vigencia de 8 horas, identificador local de terminal y bloqueo de interfaz. Solo datos ficticios. El piloto permite configurar una clave nueva al vencer; esto NO es autorización de producción. El identificador del navegador no demuestra identidad física. IndexedDB, reloj y JavaScript son modificables por quien controla el perfil; el bloqueo por intentos es en memoria. Producción requiere autorización emitida por servidor, enrolamiento y revocación, validación de operaciones en servidor y protección de respaldos. No reutilizar credenciales reales en el piloto.
