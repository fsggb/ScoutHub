(async () => {
  "use strict";
  { const connu = Hub.cachedUser(); if (connu) { Hub.renderBar(connu, "Aide"); Hub.renderTabs("", connu); Hub.montrerMain(); } }
  const user = await Hub.requireUser(); if (!user) return;
  Hub.renderBar(user, "Aide"); Hub.renderTabs("", user);

  // Messagerie d'aide : l'API est celle du Worker scouthub (jeton de session dans le corps, comme ChatGDB).
  const API = window.SCOUTHUB_CHAT_API, $ = id => document.getElementById(id);
  const fil = $("aide-fil"), ecrit = $("aide-ecrit"), texte = $("aide-texte"), form = $("aide-form"), qui = $("aide-qui"), zoneAdmin = $("aide-admin");
  if (!API) { $("aide-form").closest("section").hidden = true; return; }
  const post = async (chemin, data) => {
    const rep = await fetch(API + "/aide/" + chemin, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: Hub.token, ...data }) });
    const o = await rep.json().catch(() => ({})); if (!o.ok) throw new Error(o.error && o.error.message || "Erreur."); return o;
  };
  let id = null, dernier = 0, equipeVue = false, enCours = false, derniereFrappe = 0, admin = user.role === "admin", filAdmin = null;
  const heure = t => new Date(t).toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
  function bulle(m) {
    const b = document.createElement("div"); b.className = "aide-bulle " + (m.auteur === "moi" ? "moi" : "autre"); b.dataset.id = m.id;
    if (m.auteur !== "moi") { const n = document.createElement("strong"); n.textContent = m.nom || "Service informatique"; b.append(n); }
    const p = document.createElement("div"); p.className = "aide-texte"; p.textContent = m.texte; b.append(p);
    const h = document.createElement("small"); h.textContent = heure(m.t); b.append(h); return b;
  }
  const bas = () => { fil.scrollTop = fil.scrollHeight; };
  function remplirEquipe(eq) {
    if (equipeVue || !eq) return; equipeVue = true; const v = qui.value; qui.textContent = "";
    eq.forEach(m => qui.append(Object.assign(document.createElement("option"), { value: m.id, textContent: m.nom })));
    qui.value = v;
  }
  async function lire(forcer) {
    if (enCours) return; enCours = true;
    try {
      const o = await post("lire", { fil: id || undefined, apres: dernier });
      remplirEquipe(o.equipe);
      if (o.fil) { id = o.fil.id; if (o.fil.interlocuteur) qui.value = o.fil.interlocuteur; }
      const proche = fil.scrollHeight - fil.scrollTop - fil.clientHeight < 80;
      o.messages.forEach(m => { if (!fil.querySelector('[data-id="' + m.id + '"]')) { fil.append(bulle(m)); dernier = Math.max(dernier, m.id); } });
      if (o.messages.length && (proche || forcer)) bas();
      ecrit.hidden = !(o.ecrit && o.ecrit.length); if (!ecrit.hidden) ecrit.textContent = o.ecrit.join(", ") + " écrit…";
      if (!fil.children.length) fil.append(Object.assign(document.createElement("p"), { className: "muted aide-vide", textContent: "Aucun message pour l’instant. Écrivez ci-dessous : Claude G. vous répond." }));
      else { const v = fil.querySelector(".aide-vide"); if (v && o.messages.length) v.remove(); }
    } catch { /* hors ligne : on réessaie au prochain passage */ } finally { enCours = false; }
  }
  form.addEventListener("submit", async ev => {
    ev.preventDefault(); const t = texte.value.trim(); if (!t) return;
    const bouton = $("aide-envoi"); bouton.disabled = true;
    try {
      const o = await post("envoyer", { fil: filAdmin || id || undefined, texte: t, interlocuteur: qui.value }); id = filAdmin || o.fil; texte.value = ""; texte.style.height = "";
      await lire(true);
    } catch (e) { alert(e.message); } finally { bouton.disabled = false; texte.focus(); }
  });
  texte.addEventListener("keydown", ev => { if (ev.key === "Enter" && !ev.shiftKey && !ev.isComposing) { ev.preventDefault(); form.requestSubmit(); } });
  texte.addEventListener("input", () => {
    texte.style.height = "auto"; texte.style.height = Math.min(texte.scrollHeight, 140) + "px";
    if (id && Date.now() - derniereFrappe > 3000) { derniereFrappe = Date.now(); post("frappe", { fil: filAdmin || id }).catch(() => {}); }
  });

  // Vue du service informatique : liste de tous les fils, réponse directe, retour à l'assistant.
  async function vueAdmin() {
    if (!admin) return; zoneAdmin.hidden = false; zoneAdmin.textContent = "";
    const t = Object.assign(document.createElement("strong"), { textContent: "Conversations (service informatique)" }); zoneAdmin.append(t);
    let o; try { o = await post("admin/fils", {}); } catch { return; }
    const liste = document.createElement("div"); liste.className = "aide-liste";
    o.fils.forEach(f => {
      const b = document.createElement("button"); b.type = "button"; b.className = "aide-ligne" + (f.id === filAdmin ? " actif" : "");
      const n = document.createElement("strong"); n.textContent = f.nom + (f.statut === "escalade" ? " · à traiter" : f.statut === "humain" ? " · en cours" : "");
      const d = document.createElement("small"); d.textContent = String(f.dernier || "").slice(0, 80); b.append(n, d);
      b.onclick = () => { filAdmin = id = f.id; dernier = 0; fil.textContent = ""; lire(true); vueAdmin(); };
      liste.append(b);
    });
    zoneAdmin.append(liste);
    if (filAdmin) { const r = Object.assign(document.createElement("button"), { type: "button", className: "ghost", textContent: "Rendre la main à Claude G." }); r.onclick = async () => { await post("admin/rendre", { fil: filAdmin }); vueAdmin(); }; zoneAdmin.append(r); }
  }
  if (admin) { vueAdmin(); setInterval(() => { if (!document.hidden) vueAdmin(); }, 20000); }
  await lire(true);
  // Interrogation : 3 s quand la page est visible, arrêt quand elle est cachée.
  setInterval(() => { if (!document.hidden) lire(false); }, 3000);
})();
