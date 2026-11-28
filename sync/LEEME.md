# Sincronizar entre dispositivos (como UNLAM-Map)

Es opcional. Sirve para tener una copia en la nube y ver tu bitácora desde otro navegador o celu.

## Cómo funciona
- Igual que UNLAM-Map: **escribe con un Google Form** y **lee con la API de Google Sheets**.
- Cada persona escribe **una clave** (texto o número, mínimo 8 caracteres) y accede a su registro. No hay que pegar nada más en la app.
- Lo que viaja y queda en la hoja va **cifrado con tu clave**: aunque la hoja sea pública, sin la clave solo se ve texto ilegible. En la hoja no se guarda la clave, sino un código derivado.
- Se sincroniza al abrir la app y al guardar o borrar. Si editás lo mismo en dos lados, gana lo último.
- **No se sincronizan las fotos** (no entran en una celda de la hoja). Quedan en cada dispositivo; para pasarlas usá la copia de seguridad.
- Si te equivocás de clave o la perdés, no hay forma de recuperar el registro de la hoja: la clave es la llave.

## Configuración de Google (una sola vez, la hace quien administra la app)
1. **Form**: en Google Forms creá un formulario con **5 preguntas de "Párrafo"** (respuesta larga), todas obligatorias, con estos títulos: `usuario`, `id`, `u`, `del`, `data`.
2. En *Respuestas* tocá **Vincular con Hojas de cálculo** (crea la hoja de respuestas). Anotá el nombre de la pestaña (por defecto `Respuestas de formulario 1`).
3. **Compartí la hoja**: Compartir → *Cualquier persona con el enlace* → **Lector**.
4. **API key**: en [Google Cloud Console](https://console.cloud.google.com/) creá un proyecto, activá **Google Sheets API**, y en *Credenciales* creá una **clave de API**. Restringila a *Google Sheets API* y a la web `https://julitaras.github.io/*`.
5. Pasá estos datos para completar `sync-config.js`:
   - el **link del formulario** (el de "Enviar", que termina en `/viewform`),
   - el **ID de la hoja** (lo que va entre `/d/` y `/edit` en su URL),
   - la **API key**.
   Los `entry.XXXX` de cada pregunta se sacan solos del link del formulario.

Los datos de `sync-config.js` pueden ser públicos (como en UNLAM-Map): todo lo que se guarda va cifrado.
