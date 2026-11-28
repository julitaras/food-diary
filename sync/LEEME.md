# Sincronizar con Google Sheets

La app guarda todo en el dispositivo. Si querés **ver tus comidas desde otro navegador/celu** (y tener una copia en la nube), podés conectarla a una hoja de Google tuya. Es opcional.

## Cómo funciona
- La **hoja es privada**. La app no lee la hoja directamente: habla con un pequeño script (Apps Script) que corre con tu cuenta.
- Cada persona entra con **su propia clave** y ve solo sus comidas. En la hoja no se guarda la clave, sino un código derivado de ella.
- Las fotos van a una carpeta de tu Drive (`Diario de comidas (fotos)`) y en la hoja queda el link.
- Se sincroniza sola al abrir la app y al guardar o borrar. Si editás lo mismo en dos lados, gana lo último.

## Armado (una sola vez, ~5 min)
1. Creá una hoja de cálculo nueva en Google Sheets.
2. **Extensiones → Apps Script**. Borrá lo que haya y pegá todo el contenido de [`Code.gs`](Code.gs). Guardá.
3. *(Opcional)* En `CLAVES_PERMITIDAS` poné las claves que pueden entrar. Si queda vacío, cualquiera que tenga la dirección del script puede crear su registro con una clave inventada.
4. **Implementar → Nueva implementación → Aplicación web**. *Ejecutar como*: **Yo**. *Quién tiene acceso*: **Cualquier persona**. Implementar y aceptá los permisos (Hoja y Drive).
5. Copiá la **URL de la aplicación web** (termina en `/exec`).
6. En la app: ⚙️ → **Sincronizar** → pegá la URL, elegí una clave larga que no uses en otro lado → **Conectar y sincronizar**.
7. En el otro dispositivo, poné la misma URL y la **misma clave**.

## Ojo
- Quien tenga la URL **y** una clave válida accede a ese registro: usá una clave larga.
- Si cambiás el código del script tenés que hacer *Implementar → Administrar implementaciones → editar → Nueva versión*, o la URL sigue usando el código viejo.
- Las comidas borradas quedan en la hoja con `eliminada = 1` (sin fotos). Es solo un registro interno de la copia.
- Los datos de salud van a tu cuenta de Google. No compartas la hoja con nadie: es solo tu copia. Para tu nutri usá el PDF de la app.
