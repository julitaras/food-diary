# Sincronización entre dispositivos

Opcional: copia en la nube para ver la bitácora desde otro navegador. Cada persona entra con su propia clave y ve solo lo suyo.

- Lo que se guarda en la nube va **cifrado con la clave** de cada persona; la clave nunca se guarda.
- Se sincroniza al abrir la app y al guardar o borrar. Si se edita lo mismo en dos lados, gana lo último.
- Las fotos se guardan achicadas (800 px). Perder la clave = perder el acceso a ese registro.

## Arquitectura
- `sync-engine.js`: motor (qué subir, bajar o borrar). No sabe dónde se guarda nada; la interfaz del proveedor está documentada al principio del archivo.
- `sync-sheets.js`: proveedor actual (Google Form + Google Sheets API).
- `sync-config.js`: elige el proveedor y guarda sus datos.

Para migrar a otro almacenamiento (por ejemplo un servidor con login) se escribe un proveedor nuevo con la misma interfaz y se cambia `provider` en `sync-config.js`.
