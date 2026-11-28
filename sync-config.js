// Configuración de la sincronización (se completa una sola vez; ver sync/LEEME.md).
// Es lo mismo que hace UNLAM-Map: escribe con un Google Form y lee con la API de Google Sheets.
// Estos datos pueden ser públicos: lo que se guarda en la hoja va CIFRADO con la clave de cada persona.
window.SYNC_CFG = {
  provider: 'sheets',  // dónde se guarda: ver sync-engine.js (interfaz) y sync-sheets.js (proveedor actual)
  form: 'https://docs.google.com/forms/d/e/1FAIpQLScis7Y7L03IbaLJr5EfQATUUH3H2CEu8_tLB3eIUbqgKe3bUA/formResponse',   // https://docs.google.com/forms/d/e/XXXXXXXX/formResponse
  entries: { user: 'entry.2123482541', id: 'entry.685043051', u: 'entry.1036122595', del: 'entry.1965651544', data: 'entry.2089955186' },  // 'entry.123456789' de cada pregunta
  sheet: '1KcFFMAD1TS_VVliD1Mt3_ysJhGp6K6EvVcd6xDZGibU',  // ID de la hoja de respuestas
  tab: 'Respuestas de formulario 1',
  key: 'AIzaSyB7zuZhdJ1IqaePEbfwzyG5efLrqSrk2ws'     // API key de Google (solo Sheets API, restringida a tu dominio)
};
