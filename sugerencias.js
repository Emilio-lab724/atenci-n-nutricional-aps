/* Atención Nutricional APS — © 2026 Emilio Alejandro Espinoza Sotomayor, estudiante de Nutrición y Dietética, Universidad San Sebastián, sede De la Patagonia. Todos los derechos reservados. Prohibida su reproducción, distribución o modificación sin autorización escrita del autor. */
/* Buzón de sugerencias y fallas. Los envíos van a /api/sugerencias (versión web en Vercel).
   En claude.ai el botón abre la versión web, para que todo llegue a un mismo buzón.
   Administrador: «Revisar sugerencias» con la clave; elige qué se agrega y qué no, y puede responder. */
(function (root) {
  "use strict";
  const WEB = "https://atencion-nutricional-aps.vercel.app";
  const API = "/api/sugerencias";
  const KMIS = "ana_sugerencias", KADM = "ana_admin_key";
  const ESTADOS = ["Nueva", "En evaluación", "Se agrega", "No se agrega", "Hecha"];
  const COLOR = { "Nueva": "", "En evaluación": "riesgo", "Se agrega": "normal", "No se agrega": "alterado", "Hecha": "normal" };
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const enWeb = () => /vercel\.app$/.test(location.hostname) || location.hostname === "localhost" || location.hostname === "127.0.0.1";
  const leerLS = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || "null") ?? d; } catch (e) { return d; } };
  const escLS = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* sin almacenamiento */ } };
  const fecha = (iso) => { const d = new Date(iso); return isNaN(d) ? "" : d.toLocaleDateString("es-CL") + " " + d.toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit" }); };
  const chip = (e) => `<span class="estado ${COLOR[e] || ""}">${esc(e)}</span>`;
  let ctx = { version: "", paginas: [], toast: (m) => alert(m) };

  function cerrar() { document.getElementById("sugModal")?.remove(); if (/^#(sugerencias|admin-sugerencias)$/.test(location.hash)) history.replaceState(null, "", location.pathname + location.search); }
  function modal(html, ancho) {
    document.getElementById("sugModal")?.remove();
    document.body.insertAdjacentHTML("beforeend", `<div class="modal-fondo" id="sugModal" role="dialog" aria-modal="true" aria-labelledby="sugT"><div class="modal sug-modal"${ancho ? ` style="max-width:${ancho}px"` : ""}>${html}</div></div>`);
    const m = document.getElementById("sugModal");
    m.addEventListener("click", (e) => { if (e.target === m) cerrar(); });
    return m;
  }

  // ---------- formulario para usuarios ----------
  function abrir() {
    if (!enWeb()) {
      modal(`<h2 id="sugT">Sugerencias y fallas</h2>
        <p>El buzón funciona en la versión web de la app, para que todas las sugerencias lleguen a un mismo lugar. Se abre en otra pestaña; sus pacientes de aquí no se mueven.</p>
        <div class="acciones sug-acc"><button class="btn" data-s="cerrar">Cerrar</button><a class="btn pri" href="${WEB}/#sugerencias" target="_blank" rel="noopener">Abrir el buzón</a></div>`);
      return;
    }
    const mis = leerLS(KMIS, []);
    const m = modal(`<h2 id="sugT">Sugerencias y fallas</h2>
      <p class="sec-nota" style="margin:0 0 10px">Cuéntenos qué necesita, qué mejoraría o qué falla encontró. El administrador revisa cada envío y decide qué se agrega. No escriba datos de pacientes reales.</p>
      <form id="sugForm" class="sug-form">
        <div class="sug-fila">
          <label>Tipo<select name="tipo"><option>Sugerencia</option><option>Falla</option><option>Duda</option></select></label>
          <label>Parte de la app<select name="modulo"><option value="">General</option>${ctx.paginas.map((p) => `<option>${esc(p)}</option>`).join("")}</select></label>
        </div>
        <label>Descripción<textarea name="texto" rows="5" maxlength="3000" required placeholder="Ej.: en el R24 no puedo borrar una fila; o: sería útil que la PD del adolescente…"></textarea></label>
        <label>Nombre (opcional)<input name="nombre" maxlength="80" autocomplete="name"></label>
        <input name="web" class="sug-trampa" tabindex="-1" autocomplete="off" aria-hidden="true">
        <div class="acciones sug-acc"><button type="button" class="btn" data-s="cerrar">Cerrar</button><button class="btn pri" type="submit">Enviar</button></div>
      </form>
      <div id="sugMis">${mis.length ? "<h3 class=\"sub\">Mis envíos</h3><p class=\"sec-nota\">Cargando estado…</p>" : ""}</div>
      <p class="sec-nota sug-admin-l"><button class="link" data-s="admin">Revisar sugerencias (administrador)</button></p>`);
    m.querySelector("textarea").focus();
    m.querySelector("#sugForm").addEventListener("submit", enviar);
    if (mis.length) cargarMis();
  }
  async function enviar(e) {
    e.preventDefault();
    const f = e.target, btn = f.querySelector('[type="submit"]'), d = Object.fromEntries(new FormData(f));
    if (String(d.texto || "").trim().length < 5) { ctx.toast("Escriba la sugerencia antes de enviarla."); return; }
    btn.disabled = true; btn.textContent = "Enviando…";
    try {
      const r = await fetch(API, { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...d, version: ctx.version, pantalla: innerWidth + "×" + innerHeight }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || "error");
      const mis = leerLS(KMIS, []); mis.unshift({ id: j.id, fecha: new Date().toISOString(), tipo: d.tipo, modulo: d.modulo, texto: String(d.texto).slice(0, 300) }); escLS(KMIS, mis.slice(0, 50));
      f.reset(); ctx.toast("¡Gracias! Su sugerencia fue enviada."); cargarMis();
    } catch (err) { ctx.toast(err.message && err.message !== "error" ? err.message : "No se pudo enviar. Revise su conexión e intente de nuevo."); }
    btn.disabled = false; btn.textContent = "Enviar";
  }
  async function cargarMis() {
    const box = document.getElementById("sugMis"); if (!box) return;
    const mis = leerLS(KMIS, []); if (!mis.length) { box.innerHTML = ""; return; }
    let est = {};
    try { const r = await fetch(API + "?ids=" + encodeURIComponent(mis.map((x) => x.id).join(","))); if (r.ok) est = (await r.json()).estados || {}; } catch (e) { /* sin conexión */ }
    box.innerHTML = `<h3 class="sub">Mis envíos</h3><ul class="sug-lista">${mis.map((x) => { const s = est[x.id] || {};
      return `<li><div class="sug-cab">${chip(s.estado || "Nueva")} <b>${esc(x.tipo)}</b>${x.modulo ? " · " + esc(x.modulo) : ""} <span class="ayuda">${esc(fecha(x.fecha))}</span></div>
        <div>${esc(x.texto)}</div>${s.respuesta ? `<div class="sug-resp"><b>Respuesta:</b> ${esc(s.respuesta)}</div>` : ""}</li>`; }).join("")}</ul>`;
  }

  // ---------- vista del administrador ----------
  let items = [], filtro = "Pendientes";
  async function admin(clave) {
    if (!enWeb()) { window.open(WEB + "/#admin-sugerencias", "_blank", "noopener"); return; }
    const k = clave || leerLS(KADM, "");
    if (!k) return pedirClave();
    modal(`<h2 id="sugT">Revisar sugerencias</h2><p class="sec-nota">Cargando…</p>`, 900);
    try {
      const r = await fetch(API + "?admin=1", { headers: { "x-admin-key": k } });
      if (r.status === 401) { escLS(KADM, ""); return pedirClave("Clave incorrecta."); }
      if (!r.ok) throw new Error();
      items = (await r.json()).items || []; escLS(KADM, k); pintarAdmin();
    } catch (e) { modal(`<h2 id="sugT">Revisar sugerencias</h2><p>No se pudieron cargar las sugerencias. Revise la conexión.</p><div class="acciones sug-acc"><button class="btn" data-s="cerrar">Cerrar</button></div>`); }
  }
  function pedirClave(err) {
    const m = modal(`<h2 id="sugT">Revisar sugerencias</h2><p>Solo para el administrador de la app.</p>
      <form id="sugClave" class="sug-form"><label>Clave de administrador<input type="password" name="k" autocomplete="current-password" required></label>
      ${err ? `<p class="estado alterado" style="display:inline-block">${esc(err)}</p>` : ""}
      <div class="acciones sug-acc"><button type="button" class="btn" data-s="cerrar">Cancelar</button><button class="btn pri">Entrar</button></div></form>`);
    m.querySelector("input").focus();
    m.querySelector("#sugClave").addEventListener("submit", (e) => { e.preventDefault(); admin(new FormData(e.target).get("k")); });
  }
  function pintarAdmin() {
    const cuenta = (f) => items.filter((x) => f === "Todas" || (f === "Pendientes" ? x.estado === "Nueva" || x.estado === "En evaluación" : x.estado === f)).length;
    const vis = items.filter((x) => filtro === "Todas" || (filtro === "Pendientes" ? x.estado === "Nueva" || x.estado === "En evaluación" : x.estado === filtro));
    const filtros = ["Pendientes", ...ESTADOS, "Todas"];
    const m = modal(`<h2 id="sugT">Revisar sugerencias <span class="tag">${items.length} en total</span></h2>
      <div class="sug-filtros">${filtros.map((f) => `<button class="btn peq${f === filtro ? " pri" : ""}" data-f="${esc(f)}">${esc(f)} (${cuenta(f)})</button>`).join("")}</div>
      ${vis.length ? `<ul class="sug-lista adm">${vis.map((x) => `<li data-id="${esc(x.id)}">
        <div class="sug-cab">${chip(x.estado)} <b>${esc(x.tipo)}</b>${x.modulo ? " · " + esc(x.modulo) : ""} <span class="ayuda">${esc(fecha(x.fecha))}${x.nombre ? " · " + esc(x.nombre) : ""}${x.version ? " · versión " + esc(x.version) : ""}</span></div>
        <div class="sug-txt">${esc(x.texto)}</div>
        <div class="sug-eval"><select>${ESTADOS.map((e) => `<option${e === x.estado ? " selected" : ""}>${esc(e)}</option>`).join("")}</select>
          <input placeholder="Respuesta para quien la envió (opcional)" maxlength="2000" value="${esc(x.respuesta || "")}"><button class="btn peq pri" data-s="guardar">Guardar</button></div></li>`).join("")}</ul>`
        : `<p class="sec-nota">No hay sugerencias en «${esc(filtro)}».</p>`}
      <div class="acciones sug-acc"><button class="btn" data-s="salir-admin">Cerrar sesión de administrador</button><button class="btn" data-s="csv">Descargar CSV</button><button class="btn pri" data-s="cerrar">Cerrar</button></div>`, 900);
    m.querySelectorAll("[data-f]").forEach((b) => b.addEventListener("click", () => { filtro = b.dataset.f; pintarAdmin(); }));
  }
  async function guardarEval(li) {
    const id = li.dataset.id, estado = li.querySelector("select").value, respuesta = li.querySelector("input").value, btn = li.querySelector("[data-s=guardar]");
    btn.disabled = true; btn.textContent = "Guardando…";
    try {
      const r = await fetch(API, { method: "PATCH", headers: { "Content-Type": "application/json", "x-admin-key": leerLS(KADM, "") }, body: JSON.stringify({ id, estado, respuesta }) });
      if (!r.ok) throw new Error();
      const x = items.find((i) => i.id === id); if (x) { x.estado = estado; x.respuesta = respuesta; }
      ctx.toast("Evaluación guardada."); pintarAdmin();
    } catch (e) { ctx.toast("No se pudo guardar. Intente de nuevo."); btn.disabled = false; btn.textContent = "Guardar"; }
  }
  function csv() {
    const q = (v) => '"' + String(v ?? "").replace(/"/g, '""') + '"';
    const filas = [["Fecha", "Tipo", "Parte de la app", "Nombre", "Versión", "Descripción", "Estado", "Respuesta"], ...items.map((x) => [fecha(x.fecha), x.tipo, x.modulo, x.nombre, x.version, x.texto, x.estado, x.respuesta])];
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["﻿" + filas.map((f) => f.map(q).join(";")).join("\r\n")], { type: "text/csv;charset=utf-8" }));
    a.download = "sugerencias_" + new Date().toISOString().slice(0, 10) + ".csv"; document.body.appendChild(a); a.click(); a.remove();
  }

  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-s]"); if (!b || !b.closest("#sugModal")) return;
    const s = b.dataset.s;
    if (s === "cerrar") cerrar();
    else if (s === "admin") admin();
    else if (s === "guardar") guardarEval(b.closest("li"));
    else if (s === "csv") csv();
    else if (s === "salir-admin") { escLS(KADM, ""); cerrar(); }
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && document.getElementById("sugModal")) cerrar(); });

  function iniciar(c) {
    ctx = Object.assign(ctx, c || {});
    if (location.hash === "#sugerencias") abrir();
    else if (location.hash === "#admin-sugerencias") admin();
  }
  root.Sugerencias = { abrir, admin, iniciar };
})(this);
