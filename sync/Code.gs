/**
 * Diario de comidas — sincronización con Google Sheets.
 *
 * Se pega en la hoja: Extensiones → Apps Script. Ver LEEME.md.
 * La hoja queda PRIVADA: la app habla con este script y no con Google directamente.
 * Cada persona entra con SU clave y solo ve/escribe sus propias comidas
 * (en la hoja se guarda un código derivado de la clave, nunca la clave).
 */

// Claves habilitadas. Vacío = cualquiera que invente una clave (mín. 8 caracteres) arma su registro.
// Con lista = solo esas claves pueden entrar. Ej: ['clave-de-julia-2026', 'clave-de-mi-mama-77']
const CLAVES_PERMITIDAS = [];
const MIN_CLAVE = 8;
const SAL = 'diario-comidas-v1';

const HOJA = 'comidas';
const CARPETA = 'Diario de comidas (fotos)';
const COLS = ['id', 'fecha', 'hora', 'tipo', 'titulo', 'detalle', 'glucemia', 'carbohidratos', 'insulina', 'nota', 'fotos', 'actualizado', 'eliminada', 'usuario'];
// columnas de texto (B..F y J): formato "texto plano" para que Sheets no las convierta ni las tome como fórmulas
const TEXTO = [1, 2, 3, 4, 5, 6, 10];

function doGet() {
  return out_({ ok: true, msg: 'Diario de comidas: el script está activo.' });
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(25000);
    const req = JSON.parse(e.postData.contents);
    const clave = String(req.key || '');
    if (clave.length < MIN_CLAVE || (CLAVES_PERMITIDAS.length && CLAVES_PERMITIDAS.indexOf(clave) < 0)) return out_({ ok: false, error: 'clave' });
    const u = usuario_(clave);
    const sh = hoja_();
    switch (req.action) {
      case 'index': return out_({ ok: true, index: index_(sh, u) });
      case 'pull': return out_({ ok: true, meals: pull_(sh, req.ids || [], u) });
      case 'photos': return out_({ ok: true, photos: fotos_(sh, req.id, u) });
      case 'push': push_(sh, req.meal, u); return out_({ ok: true });
      case 'del': borrar_(sh, req.id, Number(req.u) || Date.now(), u); return out_({ ok: true });
      default: return out_({ ok: false, error: 'accion' });
    }
  } catch (err) {
    return out_({ ok: false, error: String(err && err.message || err) });
  } finally {
    try { lock.releaseLock(); } catch (x) {}
  }
}

/* ---------- helpers ---------- */
function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

function usuario_(clave) { // código del usuario = SHA-256(sal + clave)
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, SAL + clave)
    .map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join('');
}

function hoja_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(HOJA);
  if (!sh) sh = ss.insertSheet(HOJA);
  if (sh.getLastRow() === 0) {
    sh.getRange(1, 1, 1, COLS.length).setValues([COLS]).setFontWeight('bold');
    sh.setFrozenRows(1);
    TEXTO.forEach(function (c) { sh.getRange(2, c, sh.getMaxRows() - 1, 1).setNumberFormat('@'); });
  }
  return sh;
}

function filas_(sh) {
  const n = sh.getLastRow() - 1;
  return n > 0 ? sh.getRange(2, 1, n, COLS.length).getValues() : [];
}

function fila_(sh, id, u) { // número de fila (1-based) o 0; solo filas de ese usuario
  const n = sh.getLastRow() - 1;
  if (n < 1) return 0;
  const ids = sh.getRange(2, 1, n, COLS.length).getValues();
  for (let i = 0; i < n; i++) if (String(ids[i][0]) === id && ids[i][13] === u) return i + 2;
  return 0;
}

function index_(sh, u) {
  const idx = {};
  filas_(sh).forEach(function (r) { if (r[13] === u) idx[r[0]] = { u: Number(r[11]) || 0, d: r[12] ? 1 : 0 }; });
  return idx;
}

function pull_(sh, ids, u) {
  const set = {};
  ids.forEach(function (i) { set[i] = 1; });
  return filas_(sh).filter(function (r) { return set[r[0]] && r[13] === u; }).map(function (r) {
    const num = function (v) { return v === '' || v === null ? null : Number(v); };
    return {
      id: String(r[0]), date: String(r[1]), time: String(r[2]), type: String(r[3]), title: String(r[4]),
      detail: String(r[5]), glu: num(r[6]), carb: num(r[7]), ins: num(r[8]), note: String(r[9]),
      nphotos: idsFotos_(r[10]).length, updated: Number(r[11]) || 0
    };
  });
}

function idsFotos_(celda) { return String(celda || '').match(/[-\w]{25,}/g) || []; }

function fotos_(sh, id, u) {
  const row = fila_(sh, id, u);
  if (!row) return [];
  return idsFotos_(sh.getRange(row, 11).getValue()).map(function (fid) {
    const b = DriveApp.getFileById(fid).getBlob();
    return 'data:image/jpeg;base64,' + Utilities.base64Encode(b.getBytes());
  });
}

function carpeta_() {
  const it = DriveApp.getFoldersByName(CARPETA);
  return it.hasNext() ? it.next() : DriveApp.createFolder(CARPETA);
}

function borrarFotos_(celda) {
  idsFotos_(celda).forEach(function (fid) { try { DriveApp.getFileById(fid).setTrashed(true); } catch (x) {} });
}

function push_(sh, m, u) {
  if (!m || !m.id) throw new Error('comida sin id');
  const id = String(m.id);
  let row = fila_(sh, id, u);
  const viejas = row ? sh.getRange(row, 11).getValue() : '';
  borrarFotos_(viejas);
  const urls = [];
  const dir = carpeta_();
  (m.photos || []).forEach(function (d, i) {
    const b64 = String(d).split(',')[1];
    if (!b64) return;
    const f = dir.createFile(Utilities.newBlob(Utilities.base64Decode(b64), 'image/jpeg', m.date + '_' + String(m.time).replace(':', '') + '_' + (i + 1) + '_' + id.slice(0, 6) + '.jpg'));
    urls.push('https://drive.google.com/file/d/' + f.getId() + '/view');
  });
  const val = function (v) { return v === null || v === undefined ? '' : v; };
  const datos = [id, m.date, m.time, m.type, m.title || '', m.detail || '', val(m.glu), val(m.carb), val(m.ins), m.note || '', urls.join('\n'), Number(m.updated) || 0, '', u];
  if (!row) { row = sh.getLastRow() + 1; sh.getRange(row, 1, 1, COLS.length).setNumberFormat('General'); TEXTO.forEach(function (c) { sh.getRange(row, c).setNumberFormat('@'); }); }
  sh.getRange(row, 1, 1, COLS.length).setValues([datos]);
}

function borrar_(sh, id, t, u) {
  const row = fila_(sh, id, u);
  if (!row) { // lápida de una comida que nunca llegó acá
    sh.appendRow([id, '', '', '', '', '', '', '', '', '', '', t, 1, u]);
    return;
  }
  borrarFotos_(sh.getRange(row, 11).getValue());
  sh.getRange(row, 11).setValue('');
  sh.getRange(row, 12, 1, 2).setValues([[t, 1]]);
}
