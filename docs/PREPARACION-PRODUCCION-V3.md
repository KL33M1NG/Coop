# Preparación de candidata de producción V3

La candidata se genera localmente a partir de la rama V3 validada y el backend privado experimental. No modifica proyectos Google, no publica sitios, no escribe en la planilla ni modifica V2. Requiere identificar el ID de la planilla real y verificar el respaldo. No activar todavía.

## Generación local (cuando el propietario confirme el ID real)

```powershell
node .\tools\preparar-produccion-v3.cjs --backend "C:\ruta\privada\Codigo.js" --sheet-id "ID_REAL_VERIFICADO" --out "C:\ruta\privada\COOP-V3-CANDIDATA"
```

La carpeta de salida debe ser nueva y quedar fuera del repositorio. El generador rechaza la planilla experimental y la URL conocida de V2. Opcionalmente acepta `--endpoint` cuando se cree una URL /exec nueva; no usar una implementación de pruebas ni la existente de V2.

- `backend-privado`: Codigo.js, clave privada RSA y configuración de propiedades. **Nunca subir esta carpeta a GitHub ni compartir la clave privada por chat.**
- `sitio`: cliente estático sin secretos, configuración deshabilitada y clave pública para comprobar autorizaciones offline. La base IndexedDB, el entorno, los respaldos y los identificadores de operaciones son distintos de los de pruebas. Se elimina la prueba que genera ventas ficticias.

El backend requiere `COOP_V3_ENVIRONMENT=coop-v3-prod`, `COOP_V3_ENABLED=YES`, clave de firma privada y UUID de terminal real autorizado. La configuración se genera con `COOP_V3_ENABLED=NO` y cliente deshabilitado. No activar antes de la ventana de corte.

## Seguridad local

La autorización de emergencia de producción candidata utiliza una firma RSA-SHA256 emitida por el servidor para VENTAS, vinculada a instancia, terminal, vigencia de ocho horas y un compromiso del verificador local. No transmite la frase local. La aplicación comprueba firma y compromiso antes del desbloqueo offline. La clave privada se genera únicamente en la máquina que prepara el paquete. La firma no protege frente a modificación maliciosa del navegador o de su código por un administrador del equipo; mantener protección física, perfiles restringidos y políticas de acceso. La revocación requiere comunicación con el servidor. Esta nueva función debe validarse con Apps Script real en un entorno aislado antes de producción.

## Validaciones

```powershell
node pruebas/verificar-v3.cjs "C:\ruta\privada\Codigo.js"
node pruebas/test-produccion-candidata.cjs "C:\ruta\privada\Codigo.js"
```

La prueba de candidata usa un ID y una API ficticios, genera claves efímeras, comprueba sintaxis y usa mocks de Apps Script con firma RSA real de Node. No realiza operaciones en Google ni genera ventas reales. Falta verificar la candidata con Google real, respaldo, impresión y controles de acceso antes de autorizar un cambio en producción.

## Corte

1. Identificar proyecto Apps Script y planilla reales; respaldar ambos. Validar columnas y turnos. No eliminar datos históricos ni copiar filas de pruebas.
2. Crear backend nuevo deshabilitado; validar identidad de planilla y permisos. Preparar terminal real nueva y configurar el endpoint exacto en el cliente.
3. Cerrar turno y verificar que V2 no tenga pendientes. Desactivar la **antigua implementación de escritura**, porque un despliegue antiguo puede continuar ejecutando su versión aunque se cambie el código del proyecto.
4. Solo con aprobación del responsable, habilitar backend y cliente de producción, publicar el sitio y comprobar primero acceso y consultas de solo lectura; luego registrar la primera venta autorizada real. No ejecutar ventas ficticias.
5. Conservar V2 como recuperación de código. Si falla V3, detener nuevas ventas y reconciliar sus operaciones pendientes antes de volver a habilitar V2. No permitir dos receptores de escritura simultáneos.
