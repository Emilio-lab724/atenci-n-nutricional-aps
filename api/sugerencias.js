/* Buzón de sugerencias — Atención Nutricional APS. © 2026 Emilio Alejandro Espinoza Sotomayor. Todos los derechos reservados.
   Guarda cada sugerencia como un JSON en Vercel Blob (sug/<id>.json) y cada evaluación del administrador como est/<id>-<marca>.json (gana la última).
   POST            → crea una sugerencia (cualquier usuario).
   GET ?ids=a,b    → estado y respuesta de esas sugerencias (cualquier usuario: solo las que conoce por su id).
   GET  (clave)    → todas las sugerencias con su estado (solo administrador, cabecera x-admin-key).
   PATCH (clave)   → { id, estado, respuesta } guarda la evaluación. */
const { put, list } = require("@vercel/blob");

const ESTADOS = ["Nueva", "En evaluación", "Se agrega", "No se agrega", "Hecha"];
const TIPOS = ["Sugerencia", "Falla", "Duda"];
const corta = (v, n) => String(v == null ? "" : v).trim().slice(0, n);
const esAdmin = (req) => !!process.env.SUGERENCIAS_ADMIN_KEY && req.headers["x-admin-key"] === process.env.SUGERENCIAS_ADMIN_KEY;
const nuevoId = () => Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 6);

async function listarTodo(prefix) {
  const out = []; let cursor;
  do { const r = await list({ prefix, cursor, limit: 1000 }); out.push(...r.blobs); cursor = r.hasMore ? r.cursor : undefined; } while (cursor);
  return out;
}
async function leer(url) { try { const r = await fetch(url, { cache: "no-store" }); return r.ok ? await r.json() : null; } catch (e) { return null; } }
// Última evaluación de cada id
async function evaluaciones(ids) {
  const blobs = ids ? (await Promise.all(ids.map((id) => listarTodo("est/" + id + "-")))).flat() : await listarTodo("est/");
  const ult = {};
  for (const b of blobs) { const m = /^est\/(.+)-(\d+)\.json$/.exec(b.pathname); if (!m) continue; if (!ult[m[1]] || +m[2] > ult[m[1]].t) ult[m[1]] = { t: +m[2], url: b.url }; }
  const res = {};
  await Promise.all(Object.entries(ult).map(async ([id, x]) => { const e = await leer(x.url); if (e) res[id] = e; }));
  return res;
}
async function cuerpo(req) {
  if (req.body && typeof req.body === "object") return req.body;
  if (typeof req.body === "string") { try { return JSON.parse(req.body); } catch (e) { return {}; } }
  return {};
}

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  try {
    if (req.method === "POST") {
      const b = await cuerpo(req), texto = corta(b.texto, 3000);
      if (texto.length < 5) return res.status(400).json({ error: "Escriba la sugerencia (al menos 5 caracteres)." });
      if (corta(b.web, 50)) return res.status(200).json({ id: "ok" }); // campo trampa contra bots
      const id = nuevoId();
      const s = { id, fecha: new Date().toISOString(), tipo: TIPOS.includes(b.tipo) ? b.tipo : "Sugerencia", modulo: corta(b.modulo, 80), texto,
        nombre: corta(b.nombre, 80), version: corta(b.version, 30), pantalla: corta(b.pantalla, 30) };
      await put("sug/" + id + ".json", JSON.stringify(s), { access: "public", addRandomSuffix: false, contentType: "application/json" });
      return res.status(201).json({ id });
    }
    if (req.method === "GET") {
      if (esAdmin(req)) {
        const blobs = await listarTodo("sug/"), ev = await evaluaciones();
        const items = (await Promise.all(blobs.map((b) => leer(b.url)))).filter(Boolean).map((s) => ({ ...s, estado: ev[s.id] ? ev[s.id].estado : "Nueva", respuesta: ev[s.id] ? ev[s.id].respuesta : "", evaluado: ev[s.id] ? ev[s.id].fecha : "" }));
        items.sort((a, b) => (a.fecha < b.fecha ? 1 : -1));
        return res.status(200).json({ items });
      }
      const ids = corta(req.query && req.query.ids, 2000).split(",").map((x) => x.trim()).filter((x) => /^[a-z0-9-]{8,40}$/.test(x)).slice(0, 50);
      if (req.query && req.query.admin) return res.status(401).json({ error: "Clave incorrecta." });
      if (!ids.length) return res.status(200).json({ estados: {} });
      const ev = await evaluaciones(ids), estados = {};
      for (const id of ids) estados[id] = ev[id] ? { estado: ev[id].estado, respuesta: ev[id].respuesta } : { estado: "Nueva", respuesta: "" };
      return res.status(200).json({ estados });
    }
    if (req.method === "PATCH") {
      if (!esAdmin(req)) return res.status(401).json({ error: "Clave incorrecta." });
      const b = await cuerpo(req), id = corta(b.id, 40);
      if (!/^[a-z0-9-]{8,40}$/.test(id) || !ESTADOS.includes(b.estado)) return res.status(400).json({ error: "Datos inválidos." });
      const t = Date.now(), e = { id, estado: b.estado, respuesta: corta(b.respuesta, 2000), fecha: new Date(t).toISOString() };
      await put("est/" + id + "-" + t + ".json", JSON.stringify(e), { access: "public", addRandomSuffix: false, contentType: "application/json" });
      return res.status(200).json(e);
    }
    res.setHeader("Allow", "GET, POST, PATCH");
    return res.status(405).json({ error: "Método no permitido." });
  } catch (err) {
    return res.status(500).json({ error: "No se pudo procesar la sugerencia." });
  }
};
