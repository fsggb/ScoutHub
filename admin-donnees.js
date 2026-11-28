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
  // Accès de la fédération : même présentation que les inscriptions (filtres repliables à gauche, liste, fiche qui remplace la liste).
  let comptesFede = null, statsFede = null, tri = { cle: "email", sens: 1 }, filtres = { role: "", groupe: "" };
  const el = (t, p, ...k) => { const n = Object.assign(document.createElement(t), p || {}); n.append(...k); return n; };
  function facette(titre, cle, items) {
    const sec = el("section", { className: "rg-fx" }), cleR = "scouthub.ac.replie." + cle;
    const t = el("button", { type: "button", className: "rg-fx-titre" }), maj = () => { t.textContent = (sec.classList.contains("replie") ? "▸ " : "▾ ") + titre; };
    try { if (sessionStorage.getItem(cleR) === "1") sec.classList.add("replie"); } catch {} maj();
    t.onclick = () => { sec.classList.toggle("replie"); try { sessionStorage.setItem(cleR, sec.classList.contains("replie") ? "1" : "0"); } catch {} maj(); };
    sec.append(el("div", { className: "rg-fx-tete" }, el("h3", {}, t)));
    const boite = el("div", { className: "rg-fx-liste", role: "listbox" });
    const ligne = (v, lib, n) => { const choisi = filtres[cle] === v; const b = el("button", { type: "button", className: "rg-fx-ligne" + (choisi ? " choisi" : ""), onclick: () => { filtres[cle] = choisi ? "" : v; acces(); } }); b.setAttribute("role", "option"); b.append(el("span", { className: "rg-fx-coche", textContent: choisi ? "✓" : "" }), el("span", { className: "rg-fx-lib", textContent: lib }), el("span", { className: "rg-cnt", textContent: n })); return b; };
    boite.append(ligne("", "Tous", items.reduce((s2, x) => s2 + x.n, 0))); items.forEach(x => boite.append(ligne(x.v, x.lib, x.n))); sec.append(boite); return sec;
  }
  async function acces() {
    const corps = $("ac-body");
    if (!comptesFede) { say($("ac-etat"), "Chargement…"); try { const o = await Hub.call("adminComptes"); comptesFede = o.comptes; statsFede = o.stats; } catch (e) { say($("ac-etat"), e.message, true); return; } initStats(); say($("ac-etat"), ""); }
    const q = $("ac-filtre").value.trim().toLowerCase(), regroupe = $("ac-regrouper").checked, rang = r => Hub.ROLE_ORDER.indexOf(r);
    const filtre = (c, sans) => (!q || [c.email, c.adresses.join(" "), c.groupe, c.unite, c.nom, c.origine].join(" ").toLowerCase().includes(q)) && (sans === "role" || !filtres.role || c.role === filtres.role) && (sans === "groupe" || !filtres.groupe || c.groupe === filtres.groupe);
    const compter = (cle, sans) => { const m = new Map(); comptesFede.filter(c => filtre(c, sans)).forEach(c => { const v = c[cle] || ""; if (v) m.set(v, (m.get(v) || 0) + 1); }); return m; };
    const fac = $("ac-facettes"); fac.textContent = "";
    fac.append(facette("Profil", "role", Hub.ROLE_ORDER.slice().reverse().map(r => ({ v: r, lib: Hub.ROLE_LABELS[r], n: compter("role", "role").get(r) || 0 })).filter(x => x.n)));
    fac.append(facette("Groupe", "groupe", [...compter("groupe", "groupe")].sort((a, b) => a[0].localeCompare(b[0], "fr")).map(([v, n]) => ({ v, lib: v, n }))));
    $("ac-effacer").hidden = !filtres.role && !filtres.groupe; $("ac-effacer").onclick = () => { filtres = { role: "", groupe: "" }; acces(); };
    corps.textContent = "";
    const vus = comptesFede.filter(c => filtre(c)).sort((a, b) => (regroupe ? (a.groupe || "~").localeCompare(b.groupe || "~", "fr") || (a.unite || "").localeCompare(b.unite || "", "fr") : 0) || (tri.cle === "role" ? rang(b.role) - rang(a.role) : String(a[tri.cle] || "").localeCompare(String(b[tri.cle] || ""), "fr")) * tri.sens);
    $("ac-compte").textContent = vus.length + " personne" + (vus.length > 1 ? "s" : "");
    let courant = null;
    vus.slice(0, 800).forEach(c => {
      if (regroupe && c.groupe !== courant) { courant = c.groupe; corps.append(el("tr", { className: "ac-groupe-ligne" }, el("td", { colSpan: 5, textContent: courant || "Sans groupe" }))); }
      const tr = el("tr", { tabIndex: 0, className: c.assistant ? "ac-assistant" : "" });
      [c.email + (c.adresses.length > 1 ? "  (+" + (c.adresses.length - 1) + ")" : ""), Hub.ROLE_LABELS[c.role] || c.role, c.groupe || "—", c.unite || "—", c.origine || ""].forEach((t, n) => tr.append(el("td", { textContent: t, className: n === 0 ? "rg-nom" : (t === "—" ? "rg-vide" : "") })));
      tr.onclick = () => fiche(c.email); tr.onkeydown = e => { if (e.key === "Enter") fiche(c.email); };
      tr.oncontextmenu = ev => { ev.preventDefault(); menuCompte(ev, c); };
      corps.append(tr);
    });
    document.querySelectorAll("#ac-table th[data-tri]").forEach(th => { const go = () => { tri = { cle: th.dataset.tri, sens: tri.cle === th.dataset.tri ? -tri.sens : 1 }; acces(); }; th.onclick = go; th.onkeydown = e => { if (e.key === "Enter") go(); }; th.setAttribute("aria-sort", tri.cle === th.dataset.tri ? (tri.sens > 0 ? "ascending" : "descending") : "none"); });
  }
  function initStats() {
    const s = statsFede, bar = $("ac-stats"); bar.textContent = "";
    [["Personnes", s.total], ["Comptes ouverts", s.ouverts], ["Partages actifs", s.partages], ...Hub.ROLE_ORDER.slice().reverse().filter(r => s.parRole[r]).map(r => [Hub.ROLE_LABELS[r], s.parRole[r]])].forEach(([k, v]) => bar.append(el("div", { className: "stat" }, el("b", { textContent: v }), el("span", { textContent: k }))));
    $("ac-filtre").oninput = acces; $("ac-regrouper").onchange = acces;
  }
  function menuCompte(ev, c) {
    document.querySelectorAll(".ctx-menu").forEach(n => n.remove());
    const m = el("div", { className: "ctx-menu", role: "menu" });
    const action = (txt, fn) => { const b = el("button", { type: "button", textContent: txt }); b.setAttribute("role", "menuitem"); b.onclick = () => { m.remove(); fn(); }; m.append(b); };
    action("Ouvrir la fiche", () => fiche(c.email)); action("Voir le site comme cette personne", () => Hub.simulerComme(c.email)); action("Copier l’adresse", () => { try { navigator.clipboard.writeText(c.email); } catch {} });
    document.body.append(m); m.style.left = Math.min(ev.clientX, innerWidth - m.offsetWidth - 8) + "px"; m.style.top = Math.min(ev.clientY, innerHeight - m.offsetHeight - 8) + "px";
    const fermer = e => { if (!m.contains(e.target) || e.type === "keydown") { m.remove(); removeEventListener("click", fermer, true); removeEventListener("keydown", fermer, true); } };
    setTimeout(() => { addEventListener("click", fermer, true); addEventListener("keydown", fermer, true); }, 0);
  }
  const fermerFiche = () => { $("ac-detail").hidden = true; $("ac-detail").textContent = ""; $("ac-corps").classList.remove("avec-detail"); };
  async function fiche(email) {
    const z = $("ac-detail"); z.textContent = "Chargement…"; z.hidden = false; $("ac-corps").classList.add("avec-detail");
    try {
      const o = await Hub.call("adminCompte", { email }), c = o.compte, a = o.acces;
      const liste = items => items.length ? el("ul", { className: "ac-liste" }, ...items.map(x => el("li", { textContent: x }))) : el("p", { className: "muted", textContent: "Aucun." });
      z.textContent = "";
      const voir = el("button", { type: "button", className: "rg-d-btn texte", textContent: "Voir le site comme cette personne", onclick: () => Hub.simulerComme(c.email) });
      z.append(el("div", { className: "rg-detail-tete" }, el("button", { type: "button", className: "rg-d-btn texte", textContent: "← Liste", onclick: fermerFiche }), el("span", { className: "rg-d-espace" }), voir, el("button", { type: "button", className: "rg-d-btn", textContent: "✕", title: "Fermer", onclick: fermerFiche })));
      const carte = el("div", { className: "rg-carte" });
      carte.append(el("div", { className: "rg-id" }, el("span", { className: "rg-rond", textContent: (c.nom || c.email).slice(0, 2).toUpperCase() }), el("div", {}, el("h2", { textContent: c.nom || c.email }), el("p", { textContent: [Hub.ROLE_LABELS[c.role] || c.role, c.unite, c.groupe].filter(Boolean).join(" · ") }))));
      const bloc = (titre, ...contenu) => carte.append(el("section", { className: "rg-bloc" }, el("h3", { textContent: titre }), ...contenu));
      bloc("Identité", el("dl", { className: "rg-champs" }, ...[["Adresse", c.email], ["Rôle", Hub.ROLE_LABELS[c.role] || c.role], ["Groupe", c.groupe || "—"], ["Unité", c.unite || "—"], ["Origine de l’accès", c.origine || "—"], ["Compte", c.connu ? (c.google ? "Ouvert (Google)" : "Ouvert (code par e-mail)") + (c.cree ? ", le " + new Date(c.cree).toLocaleDateString("fr-FR") : "") : "Jamais connecté"]].flatMap(([k, v]) => [el("dt", { textContent: k }), el("dd", { textContent: v })])));
      if (c.adresses && c.adresses.length > 1) bloc("Adresses de cette personne", liste(c.adresses));
      bloc("Données d’inscription", el("p", { textContent: a.donnees }));
      bloc("Documentation", liste(a.documentation)); bloc("Outils visibles (" + a.outils.length + ")", liste(a.outils));
      if (a.assistants.length) bloc("Accès partagés", liste(a.assistants.map(x => x.nom ? x.nom + " — " + x.mail : x.mail)));
      if (c.connu && !(c.role === "admin" && ["jb.combet@fsggb.fr", "president@fsggb.fr", "service-informatique@fsggb.fr"].includes(c.email))) {
        const sel = el("select", { className: "role-select", ariaLabel: "Profil" }); Hub.ROLE_ORDER.forEach(r => sel.append(el("option", { value: r, textContent: Hub.ROLE_LABELS[r], selected: r === c.role })));
        sel.onchange = async () => { try { await Hub.call("adminSetRole", { email: c.email, role: sel.value }); comptesFede = null; say($("ac-etat"), "Profil mis à jour."); } catch (e) { alert(e.message); sel.value = c.role; } };
        const sup = el("button", { type: "button", className: "text-danger", textContent: "Supprimer ce compte" }); sup.onclick = async () => { if (!confirm("Supprimer le compte " + c.email + " ?")) return; try { await Hub.call("adminDelete", { email: c.email }); fermerFiche(); comptesFede = null; acces(); } catch (e) { alert(e.message); } };
        bloc("Profil du compte", sel, el("p", {}, sup));
      }
      z.append(carte);
    } catch (e) { z.textContent = e.message; }
  }
  // Registre des textes modifiés : lecture, et « Rétablir » pour revenir au texte d'origine.
  async function textes() {
    try {
      const j = await Hub.call("journal"), LIB = { texte: "Texte modifié", outil: "Outil modifié", disposition: "Réorganisation", "partage+": "Accès partagé", "partage-": "Accès retiré", cellule: "Cellule modifiée", "ligne+": "Élément ajouté" };
      const jb = $("jr-body"); jb.textContent = "";
      j.actions.forEach(x => { let d = {}; try { d = JSON.parse(x.detail); } catch {} const tr = document.createElement("tr"); [new Date(x.ts).toLocaleString("fr-FR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }), x.email, LIB[x.type] || x.type, Object.entries(d).filter(([, v]) => v !== "" && v !== undefined).map(([k, v]) => k + " : " + v).join(" · ").slice(0, 160)].forEach(t => tr.append(Object.assign(document.createElement("td"), { textContent: t }))); jb.append(tr); });
    } catch { /* journal indisponible */ }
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
      let cible = ""; let c;
      try { c = await api("/donnees/export", { etape: "creer" }); }
      catch (e0) {
        if (!/classeur|Google refuse/.test(e0.message)) throw e0;
        cible = prompt(e0.message + "\n\nLien du classeur vide partagé avec le compte de service :") || ""; if (!cible) { say(etat, e0.message, true); return; }
        c = await api("/donnees/export", { etape: "creer", cible });
      } let total = 0; const sommeLignes = c.feuilles.reduce((t, f) => t + f.lignes, 0);
      for (const f of c.feuilles) {
        let debut = 0;
        while (debut !== null) { const o = await api("/donnees/export", { etape: "ecrire", id: c.id, feuille: f.nom, debut }); total += o.fait; debut = o.suivant; say(etat, "Export de « " + f.nom + " »… " + total.toLocaleString("fr-FR") + " / " + sommeLignes.toLocaleString("fr-FR") + " lignes"); }
      }
      try { window.open(c.url, "_blank", "noopener"); } catch {}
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
  onglet("acces");
})();
