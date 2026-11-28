// Configuración de la sincronización (se completa una sola vez; ver sync/LEEME.md).
// Es lo mismo que hace UNLAM-Map: escribe con un Google Form y lee con la API de Google Sheets.
// Estos datos pueden ser públicos: lo que se guarda en la hoja va CIFRADO con la clave de cada persona.
window.SYNC_CFG = {
  form: '',   // https://docs.google.com/forms/d/e/XXXXXXXX/formResponse
  entries: { user: '', id: '', u: '', del: '', data: '' },  // 'entry.123456789' de cada pregunta
  sheet: '',  // ID de la hoja de respuestas
  tab: 'Respuestas de formulario 1',
  key: ''     // API key de Google (solo Sheets API, restringida a tu dominio)
};
