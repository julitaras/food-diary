/* Proveedor "sheets": Google Form para escribir + Google Sheets API para leer.
 * Todo lo que se guarda va cifrado (AES-GCM) con una llave derivada de la clave del usuario; la hoja
 * solo ve un código de usuario derivado y texto ilegible. Las fotos se parten en trozos de texto.
 *
 * Columnas del formulario (la hoja suma "Marca temporal" en A):  B usuario | C id | D u | E del | F data
 *   del = 0 comida · 1 borrada · 2 trozo de foto (id = comida.token.nFoto.totalTrozos, u = nº de trozo)
 * El índice se lee solo de B:E (liviano); F (pesado) se pide por fila solo cuando hace falta.
 */
(() => {
  const C = () => window.SYNC_CFG || {};
  const TE = new TextEncoder(), TD = new TextDecoder(), CHUNK = 20000; // Google Forms rechaza en silencio respuestas muy largas (40.000 no entran)
  const ready = () => { const c = C(), e = c.entries || {}; return !!(c.form && c.sheet && c.key && e.user && e.id && e.u && e.del && e.data); };
  const toB64 = u => { let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s); };
  const fromB64 = t => Uint8Array.from(atob(t), c => c.charCodeAt(0));
  const net = () => new Error('Sin conexión.');

  let cache = null;
  async function open(clave) {
    if (cache && cache.clave === clave) return { ...cache, rows: null };
    const base = await crypto.subtle.importKey('raw', TE.encode(clave), 'PBKDF2', false, ['deriveKey', 'deriveBits']);
    const pb = salt => ({ name: 'PBKDF2', salt: TE.encode(salt), iterations: 150000, hash: 'SHA-256' });
    const aes = await crypto.subtle.deriveKey(pb('fd-aes-v1'), base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    const uid = [...new Uint8Array(await crypto.subtle.deriveBits(pb('fd-id-v1'), base, 128))].map(b => b.toString(16).padStart(2, '0')).join('');
    cache = { clave, aes, uid };
    return { ...cache, rows: null };
  }
  async function enc(k, bytes) {
    const iv = crypto.getRandomValues(new Uint8Array(12)), ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k.aes, bytes));
    const all = new Uint8Array(12 + ct.length); all.set(iv); all.set(ct, 12); return toB64(all);
  }
  async function dec(k, t) { const all = fromB64(t); return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: all.subarray(0, 12) }, k.aes, all.subarray(12))); }

  async function gget(path) {
    let r; try { r = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${C().sheet}/${path}`); } catch { throw net(); }
    const j = await r.json().catch(() => ({}));
    if (j.error) throw new Error('Google no dejó leer la hoja (' + (j.error.status || j.error.code) + ').');
    return j;
  }
  async function post(k, id, u, del, data) {
    const fd = new FormData(), E = C().entries;
    fd.append(E.user, k.uid); fd.append(E.id, id); fd.append(E.u, String(u)); fd.append(E.del, String(del)); fd.append(E.data, data || '-');
    try { await fetch(C().form, { method: 'POST', body: fd, mode: 'no-cors' }); } catch { throw net(); }
  }
  // F{fila} de varias filas -> { fila: texto }
  async function cells(rows) {
    const out = {}, tab = encodeURIComponent(C().tab);
    for (let i = 0; i < rows.length; i += 40) {
      const part = rows.slice(i, i + 40);
      const j = await gget(`values:batchGet?key=${C().key}` + part.map(r => `&ranges=${tab}!F${r}`).join(''));
      (j.valueRanges || []).forEach((v, n) => { out[part[n]] = v.values && v.values[0] ? v.values[0][0] : ''; });
    }
    return out;
  }

  async function index(k) {
    const j = await gget(`values/${encodeURIComponent(C().tab)}!B:E?key=${C().key}`);
    const idx = {}, mealRow = {}, photoRows = {};
    (j.values || []).forEach((r, i) => {
      if (r[0] !== k.uid) return;
      const row = i + 1, id = r[1], u = +r[2] || 0;
      if (r[3] === '2') { // trozo de foto
        const [mid, tok, n, total] = id.split('.');
        const key = `${mid}.${tok}.${n}`, e = photoRows[key] || (photoRows[key] = { total: +total, rows: {} });
        e.rows[u] = row;
      } else {
        const cur = idx[id];
        if (!cur || u >= cur.u) { idx[id] = { u, d: r[3] === '1' }; mealRow[id] = row; }
      }
    });
    k.mealRow = mealRow; k.photoRows = photoRows;
    return idx;
  }
  async function pull(k, ids) {
    const rows = ids.map(id => k.mealRow[id]), got = await cells(rows), out = {};
    for (const id of ids) {
      try { out[id] = JSON.parse(TD.decode(await dec(k, got[k.mealRow[id]]))); } catch { /* fila ilegible: se ignora */ }
    }
    return out;
  }
  const pushMeal = (k, m, u) => enc(k, TE.encode(JSON.stringify(m))).then(d => post(k, m.id, u, 0, d));
  const remove = (k, id, u) => post(k, id, u, 1, '-');
  async function pushPhotos(k, id, token, photos) {
    const need = new Set();
    for (let n = 0; n < photos.length; n++) {
      const bytes = fromB64(photos[n].split(',')[1]), text = await enc(k, bytes);
      const total = Math.ceil(text.length / CHUNK);
      for (let c = 0; c < total; c++) {
        const pid = `${id}.${token}.${n}.${total}`;
        await post(k, pid, c, 2, text.slice(c * CHUNK, (c + 1) * CHUNK)); need.add(pid + '#' + c);
      }
    }
    // El envío al formulario es "a ciegas": confirmamos leyendo que llegaron TODOS los trozos
    for (let t = 0; t < 4; t++) {
      const j = await gget(`values/${encodeURIComponent(C().tab)}!B:E?key=${C().key}`), have = new Set();
      (j.values || []).forEach(r => { if (r[0] === k.uid && r[3] === '2') have.add(r[1] + '#' + (+r[2])); });
      if ([...need].every(x => have.has(x))) return;
      await new Promise(r => setTimeout(r, 1500));
    }
    throw new Error('Google no guardó todas las partes de una foto. Probá sincronizar de nuevo.');
  }
  async function pullPhotos(k, id, token, n) {
    const plan = [];
    for (let i = 0; i < n; i++) {
      const e = k.photoRows[`${id}.${token}.${i}`];
      if (!e) return null;
      const rs = []; for (let c = 0; c < e.total; c++) { if (!e.rows[c]) return null; rs.push(e.rows[c]); }
      plan.push(rs);
    }
    const got = await cells(plan.flat()), out = [];
    for (const rs of plan) out.push('data:image/jpeg;base64,' + toB64(await dec(k, rs.map(r => got[r]).join(''))));
    return out;
  }

  window.SyncProviders.sheets = { ready, open, index, pull, pushMeal, remove, pushPhotos, pullPhotos };
})();
