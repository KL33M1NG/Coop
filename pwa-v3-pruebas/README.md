# Cooperadora HISJB V3 · Caja integrada experimental

**No utilizar en producción.** Esta carpeta es independiente de `pwa-piloto` y de V2. Servir por HTTPS o localhost. La base IndexedDB `coop-v3-authorized-test-only` no importa datos de otros entornos. Únicamente datos ficticios.

Requiere el backend privado **COOP-V3-BACKEND-INTEGRADO-PRUEBAS.zip** (protocolo 1). El backend viejo no anuncia este protocolo: el cliente lo rechaza antes de enviar la clave.

1. Preparar el proyecto y planilla de pruebas según docs/INTEGRACION-V3-PRUEBAS.md. Configurar las claves de prueba exclusivamente en el proyecto privado.
2. Abrir esta carpeta en Chrome o Edge, copiar el UUID de terminal desde la pantalla, y configurar en el proyecto experimental las propiedades `COOP_V3_ENVIRONMENT=coop-v3-test` y `COOP_V3_TERMINAL=<UUID>`. No hacerlo en producción.
3. Desplegar el proyecto experimental y copiar su URL /exec. Introducirla en esta pantalla y usar la clave VENTAS experimental. El cliente exige un marcador de entorno, rol VENTAS, terminal registrada, catálogo y secuencia compatibles.
4. Abrir turno, desconectar red, registrar dos ventas de ejemplo, reconectar y comprobar las confirmaciones en Sheets. Cerrar turno y comprobar total. Los UUID son la identidad, no los seis dígitos visibles.

La sesión local dura hasta ocho horas desde una validación online. Rev. 6 permite habilitar una frase local separada de VENTAS después de verificar la terminal en el servidor. IndexedDB guarda únicamente un verificador PBKDF2-SHA256 (600.000 iteraciones), sal aleatoria, vínculo a terminal y endpoint, ventana temporal y contador persistente de fallos. No persiste claves en claro ni tokens. Cinco fallos bloquean el acceso local hasta validación online. Un cambio de reloj hacia atrás por más de un minuto requiere validación online. Al reiniciar, se necesita la frase local y una autorización vigente; no se renueva offline. El usuario debe haber cargado la PWA y sus archivos antes del corte. Cuando vuelva la conexión se debe reingresar con VENTAS para sincronizar si se perdió el token en un reinicio. La cola persiste. No borrar IndexedDB, no cambiar terminal ni URL para resolver conflictos. Se bloquea una segunda pestaña mediante Web Locks.

**Límite de seguridad:** este acceso local experimental no equivale a una autorización firmada por el servidor ni protege contra un operador con capacidad de modificar el navegador o su almacenamiento. La revocación central solo se conoce cuando vuelve la comunicación. Antes de producción se debe evaluar enrolamiento verificable, políticas de terminal, protección del equipo y recuperación segura.

Prueba Rev. 6: ingresar online en VENTAS, habilitar una frase local de prueba diferente, comprobar su fecha de vencimiento, cerrar la pestaña, desconectar Internet y reabrir en el mismo perfil/origen. Ingresar con frase local, registrar un bono ficticio y comprobar el pendiente; reconectar, validar online con VENTAS y verificar su UUID en Sheets. No borrar datos ni importar la autorización desde una copia de seguridad.

### Recuperación de respaldo · Rev. 7

Exportar respaldo local desde una sesión VENTAS. El formato 2 contiene solamente operaciones, identidad de terminal, secuencias y turno reconstruido, con comprobación SHA-256 de integridad (no es firma digital). También admite el formato 1 anterior. No contiene claves, tokens, autorización local ni URL de la API. El archivo incluye información de ventas; custodiarlo en una ubicación privada.

Recuperar desde la pantalla de acceso, con conexión al backend experimental, clave VENTAS y el archivo JSON. La aplicación valida todas las operaciones, el catálogo y la terminal registrada. Un equipo vacío puede recuperar el UUID de la terminal original; los datos existentes nunca se eliminan ni sobrescriben y se exige que coincida todo el prefijo de operaciones. Se rechazan respaldos anteriores, conflictos, secuencias faltantes, terminales no autorizadas o divergencias con el turno remoto. Solo después de confirmar se añaden operaciones ausentes en una transacción IndexedDB. No se importan confirmaciones del archivo: las operaciones recuperadas deben reenviarse con sus UUID originales para confirmar su recepción idempotente. Hay que iniciar sesión online después de recuperar y volver a habilitar el acceso local. No se reclona ni reinicia una terminal activa. No recuperar simultáneamente en dos equipos.

Prueba segura sin borrar la cola: exportar un respaldo y recuperarlo sobre la misma cola local (resultado sin cambios); probar un archivo alterado y verificar rechazo; probar recuperación completa únicamente en una terminal experimental separada y previamente autorizada, con respaldo y reconciliación. La recuperación de operaciones que no estén en ningún respaldo queda fuera del alcance.

## Funciones originales incorporadas

- Caja: catálogo en caché local, alta de servicios con conexión, impresión de cada bono opcional, reimpresión, cierre local con desglose por servicio y medio de pago, impresión/guardar PDF del resumen, indicando si está pendiente o confirmado.
- Administración: página independiente `admin.html`, login ADMIN online, historial con número visible y UUID, filtros por día/semana/mes/año/todo, ingresos por día/medio/servicio/vendedor, gráficos simples, cierres e impresión/guardar PDF. Solo consulta registros confirmados del backend; no persiste informes ni credenciales en almacenamiento local.
- No usar datos reales. La administración online no habilita venta offline ni reutiliza token VENTAS. El navegador permite guardar PDF desde la impresión.

### Acceso unificado · Rev. 8

Abrir `index.html` (entrada común). La contraseña online es validada por el backend: rol VENTAS abre la caja, rol ADMIN abre historial, estadísticas y cierres en la misma interfaz. El rol ADMIN no accede a IndexedDB ni puede iniciar sesión offline. No se persisten tokens. Una pestaña administrativa libera el bloqueo de caja; otra pestaña puede operar como VENTAS sin que administración modifique su cola. El bloqueo exclusivo sigue impidiendo dos cajas simultáneas de una misma terminal. `admin.html` se conserva como entrada de compatibilidad experimental; no es necesario para la operación normal.

Validar en navegador: acceso VENTAS, acceso ADMIN en nueva pestaña de la misma entrada, cambio de filtro y exportación de informes, rechazo de segunda caja, cierre de sesión y regreso a la pantalla común. La autorización local, el respaldo y los tickets siguen exclusivos de VENTAS.

### Impresión térmica POS-58

Rev. 5: original y copia en una única tira, área imprimible de 48 mm, longitud calculada según el contenido y línea de corte. Ambos llevan el mismo número de seis dígitos y monto; se identifica si la venta está confirmada o guardada localmente. La caja de pruebas imprime explícitamente SIN VALOR CONTABLE. Seleccionar una copia en Chrome, tamaño real, márgenes mínimos, sin gráficos de fondo; verificar el formato físico del controlador POS-58. El formato especial se aplica solo al bono y no a los informes.

No es todavía un sistema de enrolamiento criptográfico ni una garantía de seguridad contra manipulación local del navegador. Tampoco implementa restauración de respaldo. Validar CORS, Service Worker, almacenamiento, permisos de despliegue, comportamiento real de Sheets y recuperación ante fallas antes de incorporar otros usuarios. No desplegar a caja V2.

Pruebas sin red:

```sh
node pruebas/test-core-v3.cjs
node pruebas/test-sync.cjs
node pruebas/test-transport.cjs
node pruebas/test-integracion-v3.cjs /ruta/privada/Codigo.js
```
