# Cooperadora HISJB V3 — validación y migración controlada

## Regla de seguridad

La rama `desarrollo-v3-pwa` y su planilla y API experimentales permanecen separadas de producción. No fusionar a main ni apuntar a la base real desde este cliente experimental. La V2 conserva el formato de impresión térmica aprobado.

## 1. Controles de aceptación de V3

1. Ejecutar `node pruebas/verificar-v3.cjs /ruta/privada/Codigo.js`. Debe terminar sin fallos. Los mocks no sustituyen las pruebas en navegador.
2. Con el navegador actualizado, servir `pwa-v3-pruebas` por localhost o HTTPS. Mantener el mismo origen y perfil; no borrar datos. Confirmar REV. 9.
3. VENTAS: iniciar sesión experimental, cerrar turno vacío si corresponde y completar pendientes. Ejecutar **Verificar estado de caja**: debe indicar cola reconciliada. La prueba integral ya validó dos bonos ficticios, $303, reintento sin duplicado y cierre; repetir únicamente si se requiere.
4. Habilitar frase local de emergencia, verificar vencimiento, cerrar la pestaña y reabrirla con Internet desconectado. Ingresar localmente, registrar un bono ficticio, imprimir y confirmar que está en cola. Reconectar e ingresar online: debe confirmarse el mismo UUID una sola vez. Verificar el cierre, el monto y los ceros iniciales.
5. Exportar respaldo JSON y probar restauración sobre la misma cola (sin cambios), así como rechazo de archivo alterado. La restauración en un dispositivo vacío requiere un respaldo completo, autorización y una terminal que no esté operando simultáneamente.
6. ADMIN: entrar desde la misma pantalla con clave ADMIN en otra pestaña. Verificar filtros, informes, PDF y cierre de sesión. Con caja inactiva, ejecutar **Verificar informes**; debe conciliar historial, estadísticas y cierres. Si detecta diferencias, investigarlas sin editar filas manualmente. Confirmar que ADMIN no tenga acceso a caja ni a autenticación offline.
7. Impresora POS-58: tamaño real, márgenes mínimos, una copia del documento. Comprobar original y duplicado, sin hoja larga. No modificar el controlador ni eliminar datos.

## 2. Puertas de migración

- Confirmar que V2 y V3 tienen todas las funciones requeridas, que los controles anteriores pasaron en el navegador real y que los resultados fueron verificados en la planilla experimental.
- Autorizar únicamente la terminal de caja real; no copiar su UUID experimental ni su IndexedDB a producción. La autorización offline experimental no es una concesión criptográfica firmada; definir políticas de acceso local y protección física del equipo o implantar enrolamiento verificable antes de producción.
- Crear respaldo de la **planilla real** y del **proyecto Apps Script real**, verificando sus IDs y permisos con el propietario. No modificar durante los preparativos.
- Crear backend y cliente de producción específicos, con identidad de entorno distinta de la experimental, base local separada, endpoint fijado y validación en ambos extremos. Conservar esquema de ventas/turnos anterior y agregar columnas V3 sin desplazar las existentes. Nunca importar registros ficticios.
- Mantener V2 como referencia hasta la ventana de corte. Antes de migrar, verificar turno cerrado, cero ventas pendientes, respaldo y ruta de reversión. No habilitar simultáneamente el receptor V3 y los métodos antiguos de escritura.
- Validar el nuevo despliegue con el responsable de Cooperadora. Habilitar una sola caja y comprobar informes históricos, primer turno y primera venta **autorizada**. No generar ventas ficticias en producción.
- Si hay problema: detener nuevas ventas, conservar y reconciliar cola local y servidor antes de volver a V2. Nunca revertir borrando operaciones o reutilizando un UUID.

Estado: desarrollo V3 y pruebas locales disponibles; la migración real todavía no está autorizada ni ejecutada.
