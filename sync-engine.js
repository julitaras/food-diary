/* Motor de sincronización: NO sabe dónde se guardan los datos.
 * Decide qué subir / bajar / borrar comparando "updated" de cada comida, y delega el guardado en un PROVEEDOR.
 *
 * Un proveedor es un objeto registrado en window.SyncProviders[nombre] con esta interfaz (todo async):
 *   ready()                              -> bool   (¿está configurado?)
 *   open(clave)                          -> conn   (sesión; opaca para el motor. Con login iría acá)
 *   index(conn)                          -> { [id]: { u, d } }      u = updated, d = true si está borrada
 *   pull(conn, ids)                      -> { [id]: comidaSinFotos }
 *   pushMeal(conn, comidaSinFotos, u)
 *   remove(conn, id, u)
 *   pushPhotos(conn, id, token, [dataURL])
 *   pullPhotos(conn, id, token, n)       -> [dataURL] | null (si todavía no están completas)
 *
 * La comida viaja con un campo ph = { token, n } que identifica la versión de sus fotos.
 * El proveedor activo se elige con SYNC_CFG.provider (por defecto 'sheets').
 */
window.SyncProviders = window.SyncProviders || {};
window.Sync = (() => {
  const PHV = 2; // versión del formato de fotos en la nube (si cambia, se vuelven a subir)
  let H = null; // ganchos de la app: allMeals, putMeal, delMeal, getTomb, setTomb, photosOf
  const prov = () => window.SyncProviders[(window.SYNC_CFG || {}).provider || 'sheets'];
  const ready = () => { const p = prov(); return !!(p && p.ready()); };
  const sig = ph => ph.map(p => p.length + ':' + p.slice(-40)).join('|');
  const shrinkData = (src, max = 800, q = 0.6) => new Promise((res, rej) => {
    const i = new Image();
    i.onload = () => {
      const r = Math.min(1, max / Math.max(i.width, i.height)), c = document.createElement('canvas');
      c.width = Math.round(i.width * r); c.height = Math.round(i.height * r);
      c.getContext('2d').drawImage(i, 0, 0, c.width, c.height);
      res(c.toDataURL('image/jpeg', q));
    };
    i.onerror = rej; i.src = src;
  });

  async function run(clave) {
    const P = prov(), conn = await P.open(clave), index = await P.index(conn);
    let up = 0, down = 0, gone = 0;

    // 1) borrados hechos acá
    const tomb = H.getTomb();
    for (const [id, t] of Object.entries(tomb)) {
      const r = index[id];
      if (!r || r.u < t) { await P.remove(conn, id, t); index[id] = { u: t, d: true }; gone++; }
      delete tomb[id];
    }
    H.setTomb(tomb);

    // 2) cambios hechos acá
    const local = await H.allMeals(), byId = new Map(local.map(m => [m.id, m]));
    for (const m of local) {
      const r = index[m.id], u0 = m.updated || 0;
      const { photo, photos, psync, phPending, ...txt } = m, ph = H.photosOf(m);
      const falta = ph.length && (!psync || psync.v !== PHV); // tiene fotos que nunca se subieron (p. ej. se sincronizó antes de existir las fotos)
      if (r && u0 <= r.u && !falta) continue;
      const u = (r && u0 <= r.u) ? Date.now() : u0; // si solo faltan las fotos, cuenta como edición para que los demás dispositivos las bajen
      let info = null, newSync = null;
      if (ph.length) {
        const s = sig(ph);
        const ok = psync && psync.sig === s && psync.v === PHV;
        const token = ok ? psync.token : Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
        if (!ok) await P.pushPhotos(conn, m.id, token, await Promise.all(ph.map(x => shrinkData(x))));
        info = { token, n: ph.length }; newSync = { sig: s, token, v: PHV };
      }
      await P.pushMeal(conn, { ...txt, updated: u, ph: info }, u);
      await H.putMeal({ ...m, updated: u, psync: newSync, phPending: null });
      up++;
    }

    // 3) cambios hechos en otro lado
    const want = [];
    for (const [id, r] of Object.entries(index)) {
      const l = byId.get(id), lu = l ? (l.updated || 0) : -1;
      if (r.d) { if (l && lu <= r.u) { await H.delMeal(id); down++; } }
      else if (!l || r.u > lu) want.push(id);
    }
    const got = want.length ? await P.pull(conn, want) : {};
    for (const id of want) {
      const m = got[id]; if (!m) continue;
      const l = byId.get(id), { ph, ...rest } = m;
      let photos = l ? H.photosOf(l) : [], psync = (l && l.psync) || null, phPending = null;
      if (!ph) { photos = []; psync = null; }
      else if (!psync || psync.token !== ph.token) {
        const f = await P.pullPhotos(conn, id, ph.token, ph.n);
        if (f) { photos = f; psync = { sig: sig(f), token: ph.token, v: PHV }; }
        else phPending = ph; // las fotos todavía no están completas en la nube: se reintenta en la próxima sincronización
      }
      await H.putMeal({ ...rest, id, updated: index[id].u, photos, photo: photos[0] || null, psync, phPending });
      down++;
    }
    // fotos que quedaron pendientes en sincronizaciones anteriores
    for (const m of local) {
      if (!m.phPending || want.includes(m.id) || !index[m.id] || index[m.id].d) continue;
      const f = await P.pullPhotos(conn, m.id, m.phPending.token, m.phPending.n);
      if (f) { await H.putMeal({ ...m, photos: f, photo: f[0] || null, psync: { sig: sig(f), token: m.phPending.token, v: PHV }, phPending: null }); down++; }
    }
    return { up, down, gone };
  }
  return { init: h => { H = h; }, ready, run };
})();
