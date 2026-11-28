// Onglet « Données » de l'administration : état de la synchronisation du miroir (aucune donnée de personne ici).
// La consultation des inscriptions se fait dans l'onglet Inscriptions (registre.html), avec les droits de chacun.
(() => {
  "use strict";
  if (!window.Hub || !document.getElementById("tab-donnees")) return;
  const { $, say } = Hub, API = window.SCOUTHUB_DONNEES_API;
  if (!API) { for (const id of ["tb-donnees", "tb-simulation"]) { const b = document.getElementById(id); if (b) b.remove(); } return; }   // version GitHub : pas de données sensibles ni de simulation
  const date = t => t ? new Date(t).toLocaleString("fr-FR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : "jamais";
  async function api(chemin, corps) {
    let r; try { r = await fetch(API + chemin, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: Hub.token, ...corps }), cache: "no-store" }); } catch { throw new Error("Serveur injoignable."); }
    const o = await r.json().catch(() => ({})); if (!o.ok) throw new Error(o.error && o.error.message || "Erreur."); return o;
  }
  function onglet(actif) {
    for (const n of ["comptes", "acces", "donnees", "simulation", "textes"]) { const sel = n === actif; $("tb-" + n).setAttribute("aria-selected", String(sel)); $("tab-" + n).hidden = !sel; }
    if (actif === "donnees") etat();
    if (actif === "simulation") adressesSimulables();
    if (actif === "textes") textes();
    if (actif === "acces") acces();
  }
  $("tb-donnees").onclick = () => onglet("donnees");
  $("tb-simulation").onclick = () => onglet("simulation");
  $("tb-textes").onclick = () => onglet("textes");
  $("tb-acces").onclick = () => onglet("acces");
  // Accès de la fédération : tous les comptes, puis la fiche détaillée de la personne choisie.
  let comptesFede = null;
  async function acces() {
    const corps = $("ac-body"); if (!comptesFede) { say($("ac-etat"), "Chargement…"); try { comptesFede = (await Hub.call("adminComptes")).comptes; } catch (e) { say($("ac-etat"), e.message, true); return; } }
    const q = $("ac-filtre").value.trim().toLowerCase(); corps.textContent = "";
    const vus = comptesFede.filter(c => !q || [c.email, c.groupe, c.unite, c.nom, c.origine].join(" ").toLowerCase().includes(q));
    say($("ac-etat"), vus.length + " compte" + (vus.length > 1 ? "s" : "") + (q ? " affiché" + (vus.length > 1 ? "s" : "") : ""));
    vus.slice(0, 600).forEach(c => {
      const tr = document.createElement("tr"); tr.tabIndex = 0; tr.className = "cliquable";
      [c.email, Hub.ROLE_LABELS[c.role] || c.role, c.groupe || "—", c.unite || "—", c.origine || ""].forEach(t => tr.append(Object.assign(document.createElement("td"), { textContent: t })));
      tr.onclick = () => fiche(c.email); tr.onkeydown = e => { if (e.key === "Enter") fiche(c.email); };
      corps.append(tr);
    });
  }
  async function fiche(email) {
    const z = $("ac-fiche-corps"); z.textContent = "Chargement…"; $("ac-fiche").showModal();
    try {
      const o = await Hub.call("adminCompte", { email }), c = o.compte, a = o.acces, el = (t, p, ...k) => { const n = Object.assign(document.createElement(t), p || {}); n.append(...k); return n; };
      const liste = items => items.length ? el("ul", { className: "ac-liste" }, ...items.map(x => el("li", { textContent: x }))) : el("p", { className: "muted", textContent: "Aucun." });
      z.textContent = "";
      z.append(el("h2", { textContent: c.nom || c.email }), el("p", { className: "muted", textContent: c.email }),
        el("dl", { className: "facts" }, ...[["Rôle", Hub.ROLE_LABELS[c.role] || c.role], ["Groupe", c.groupe || "—"], ["Unité", c.unite || "—"], ["Origine de l’accès", c.origine || "—"], ["Compte", c.connu ? (c.google ? "Ouvert (Google)" : "Ouvert (code par e-mail)") + (c.cree ? ", le " + new Date(c.cree).toLocaleDateString("fr-FR") : "") : "Jamais connecté"]].map(([k, v]) => el("div", {}, el("dt", { textContent: k }), el("dd", { textContent: v })))),
        el("h3", { textContent: "Données d’inscription" }), el("p", { textContent: a.donnees }),
        el("h3", { textContent: "Documentation" }), liste(a.documentation),
        el("h3", { textContent: "Outils visibles (" + a.outils.length + ")" }), liste(a.outils),
        ...(a.assistants.length ? [el("h3", { textContent: "Assistants" }), liste(a.assistants.map(x => x.nom ? x.nom + " — " + x.mail : x.mail))] : []));
      const voir = el("button", { type: "button", className: "ghost", textContent: "Voir le site comme cette personne" }); voir.onclick = () => { $("ac-fiche").close(); Hub.simulerComme(c.email); };
      z.append(voir);
    } catch (e) { z.textContent = e.message; }
  }
  $("ac-fermer").onclick = () => $("ac-fiche").close(); $("ac-filtre").addEventListener("input", acces);
  // Registre des textes modifiés : lecture, et « Rétablir » pour revenir au texte d'origine.
  async function textes() {
    const corps = $("tx-body"); say($("tx-etat"), "Chargement…");
    try {
      const o = await Hub.call("textes"); corps.textContent = "";
      (o.textes || []).sort((a, b) => a.orig.localeCompare(b.orig, "fr")).forEach(t => {
        const tr = document.createElement("tr"), td = (txt, cls) => { const c = document.createElement("td"); if (cls) c.className = cls; if (txt != null) c.textContent = txt; tr.append(c); return c; };
        td(t.orig); td(t.valeur);
        const b = Object.assign(document.createElement("button"), { type: "button", className: "text-danger", textContent: "Rétablir" });
        b.onclick = async () => { try { await Hub.call("texteEcrire", { orig: t.orig, valeur: "" }); try { localStorage.removeItem("scouthub.textes"); } catch {} textes(); } catch (e) { say($("tx-etat"), e.message, true); } };
        td(null, "right").append(b); corps.append(tr);
      });
      say($("tx-etat"), (o.textes || []).length ? "" : "Aucun texte modifié pour le moment : double-cliquez sur un texte du site pour le changer.");
    } catch (e) { say($("tx-etat"), e.message, true); }
  }
  $("tb-comptes").addEventListener("click", () => onglet("comptes"));
  async function etat() {
    say($("dn-etat"), "Chargement…");
    try {
      const o = await api("/donnees/etat"), corps = $("dn-corps"); corps.textContent = "";
      for (const f of o.feuilles) {
        const tr = document.createElement("tr"), td = (t, c) => { const x = document.createElement("td"); if (c) x.className = c; x.textContent = t; tr.append(x); return x; };
        td(f.nom); td(f.lignes.toLocaleString("fr-FR")); td(date(f.maj));
        td(f.statut === "erreur" ? "Erreur : " + f.erreur : f.statut === "jamais" ? "Jamais synchronisée" : "À jour");
        td(f.orphelines === undefined ? "—" : f.orphelines ? f.orphelines + " (" + f.groupes_inconnus.join(", ") + ")" : "0");
        const a = td("", "right"), b = Object.assign(document.createElement("button"), { type: "button", className: "ghost", textContent: "Synchroniser" });
        b.onclick = () => synchroniser(f.nom); a.append(b); corps.append(tr);
      }
      say($("dn-etat"), o.feuilles.some(f => f.orphelines) ? "Des lignes portent un groupe absent de la feuille « Groupes et unités » : aucun chef ne les voit. À corriger dans la feuille." : "");
    } catch (e) { say($("dn-etat"), e.message, true); }
  }
  async function synchroniser(nom) {
    say($("dn-etat"), "Synchronisation…");
    try { const o = await api("/donnees/sync", nom ? { feuille: nom } : {}); const err = Object.entries(o.resultat).filter(([, r]) => r.statut === "erreur"); await etat(); if (err.length) say($("dn-etat"), "Échec : " + err.map(([n, r]) => n + " (" + r.erreur + ")").join(" ; "), true); else say($("dn-etat"), "Synchronisation terminée."); }
    catch (e) { say($("dn-etat"), e.message, true); }
  }
  $("dn-tout").onclick = () => synchroniser();
  // Export : un classeur Google dans le Drive de l'administrateur, copie exacte des données du serveur (créé puis rempli par morceaux).
  $("dn-export").onclick = async () => {
    const b = $("dn-export"), etat = $("dn-export-etat"); b.disabled = true;
    try {
      say(etat, "Création du classeur…");
      const c = await api("/donnees/export", { etape: "creer" }); let total = 0; const sommeLignes = c.feuilles.reduce((t, f) => t + f.lignes, 0);
      for (const f of c.feuilles) {
        let debut = 0;
        while (debut !== null) { const o = await api("/donnees/export", { etape: "ecrire", id: c.id, feuille: f.nom, debut }); total += o.fait; debut = o.suivant; say(etat, "Export de « " + f.nom + " »… " + total.toLocaleString("fr-FR") + " / " + sommeLignes.toLocaleString("fr-FR") + " lignes"); }
      }
      etat.textContent = ""; etat.append("Export terminé (" + total.toLocaleString("fr-FR") + " lignes) : ", Object.assign(document.createElement("a"), { href: c.url, target: "_blank", rel: "noopener", textContent: "ouvrir le classeur dans Google Drive" }), c.partage && c.partage !== "oui" && c.partage !== "" ? " (partage : " + c.partage + ")" : "", ". Propriétaire : " + c.proprietaire + ".");
    } catch (e) { say(etat, "Export impossible : " + e.message, true); } finally { b.disabled = false; }
  };

  // ---------- simulation : voir TOUT le site comme une adresse (saisie libre, reconnaissance automatique) ----------
  const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/;
  let minuteur = null, verif = 0, pret = false;
  const carte = (classe, ...kids) => { const c = $("sim-resultat"); c.hidden = false; c.className = "sim-carte " + classe; c.textContent = ""; c.append(...kids); };
  async function reconnaitre() {
    const adresse = $("sim-adresse").value.trim().toLowerCase(), mon = ++verif; pret = false; $("sim-go").disabled = true; say($("sim-etat"), "");
    if (!adresse) { $("sim-resultat").hidden = true; return; }
    if (!EMAIL.test(adresse)) { carte("neutre", "Saisissez une adresse e-mail complète."); return; }
    carte("neutre", Object.assign(document.createElement("span"), { className: "chargement" }), " Recherche…");
    try {
      const o = await Hub.call("profil", { comme: adresse }); if (mon !== verif) return;
      const role = Hub.ROLE_LABELS[Hub.normRole(o.user.role)] || o.user.role;
      const gras = t => Object.assign(document.createElement("b"), { textContent: t });
      if (!o.user.fsggb) carte("alerte", gras("Adresse hors fédération"), " : elle ne verrait que l’accès membre, sans les outils réservés.");
      else if (o.chef) carte("ok", gras(role), o.groupe_nom ? " · " + o.groupe_nom : "", o.unite_nom && o.user.role === "chef_unite" ? " · " + o.unite_nom : "", Object.assign(document.createElement("small"), { textContent: "Accès déduit de la feuille « Groupes et unités »." }));
      else carte("ok", gras(role), o.connu ? " : compte existant, sans rôle particulier." : " : adresse jamais connectée, vue comme simple membre.");
      pret = true; $("sim-go").disabled = false;
    } catch (e) { if (mon === verif) carte("alerte", e.message === "Simulation réservée à l'administrateur." ? "Seuls les administrateurs désignés peuvent simuler une adresse." : e.message); }
  }
  function adressesSimulables() { $("sim-adresse").focus(); }
  $("sim-adresse").oninput = () => { clearTimeout(minuteur); minuteur = setTimeout(reconnaitre, 450); };
  $("sim-adresse").onkeydown = e => { if (e.key === "Enter" && pret) $("sim-go").click(); };
  $("sim-go").onclick = async () => {
    say($("sim-etat"), "Ouverture de la simulation…");
    try { await Hub.simulerComme($("sim-adresse").value); location.href = "index.html"; }
    catch (e) { say($("sim-etat"), e.message, true); }
  };
})();
