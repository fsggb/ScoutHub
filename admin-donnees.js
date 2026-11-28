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
  let arbre = null, personnesFede = [], filtres = { role: "", groupe: "" }, repliees = new Set();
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
  // Accès de la fédération : la feuille « Groupes et unités » telle quelle (groupe › unité › personne, avec ses adresses pro et perso) ; les accès partagés sous la personne.
  async function acces() {
    const corps = $("ac-body");
    if (!arbre) {
      say($("ac-etat"), "Chargement…");
      try { arbre = await Hub.call("adminArbre"); } catch (e) { say($("ac-etat"), e.message, true); return; }
      personnesFede = []; arbre.groupes.forEach(g => g.unites.forEach(u => u.personnes.forEach(p => personnesFede.push({ ...p, groupe: g.nom, unite: u.nom })))); arbre.hors.forEach(p => personnesFede.push({ ...p, groupe: "Hors feuille", unite: "" }));
      initStats(); say($("ac-etat"), "");
    }
    const q = $("ac-filtre").value.trim().toLowerCase();
    const ok = (p, sans) => (!q || [p.nom, p.groupe, p.unite, ...p.mails.map(m => m.a), ...p.partages.flatMap(x => [x.a, x.nom])].join(" ").toLowerCase().includes(q)) && (sans === "role" || !filtres.role || p.role === filtres.role) && (sans === "groupe" || !filtres.groupe || p.groupe === filtres.groupe);
    const compter = (cle, sans) => { const m = new Map(); personnesFede.filter(p => ok(p, sans)).forEach(p => { const v = p[cle] || ""; if (v) m.set(v, (m.get(v) || 0) + 1); }); return m; };
    const fac = $("ac-facettes"); fac.textContent = "";
    fac.append(facette("Profil", "role", Hub.ROLE_ORDER.slice().reverse().map(r => ({ v: r, lib: Hub.ROLE_LABELS[r], n: compter("role", "role").get(r) || 0 })).filter(x => x.n)));
    fac.append(facette("Groupe", "groupe", [...compter("groupe", "groupe")].sort((a, b) => a[0].localeCompare(b[0], "fr")).map(([v, n]) => ({ v, lib: v, n }))));
    $("ac-effacer").hidden = !filtres.role && !filtres.groupe; $("ac-effacer").onclick = () => { filtres = { role: "", groupe: "" }; acces(); };
    corps.textContent = ""; let nb = 0;
    const entete = (niveau, cle, texte, n) => { const ferme = repliees.has(cle); const tr = el("tr", { className: "ac-niv ac-niv" + niveau }, el("td", { colSpan: 4 }, el("button", { type: "button", className: "ac-plier", textContent: (ferme ? "▸ " : "▾ ") + texte }), el("span", { className: "rg-cnt", textContent: n }))); tr.onclick = () => { ferme ? repliees.delete(cle) : repliees.add(cle); acces(); }; corps.append(tr); return ferme; };
    const ligne = p => {
      nb++; const connu = p.mails.some(m => m.connu);
      const tr = el("tr", { tabIndex: 0, className: "ac-personne" }, el("td", { className: "rg-nom", textContent: p.nom || p.mails[0].a }),
        el("td", {}, ...p.mails.map(m => el("span", { className: "ac-mail ac-" + (m.t === "officielle" ? "pro" : m.t === "personnelle" ? "perso" : "autre"), title: m.t, textContent: m.a }))),
        el("td", { textContent: Hub.ROLE_LABELS[p.role] || p.role }), el("td", { className: connu ? "ac-ok" : "rg-vide", textContent: connu ? "● connecté" : "jamais" }));
      const ouvrirFiche = () => fiche((p.mails.find(m => m.connu) || p.mails[0]).a); tr.onclick = ouvrirFiche; tr.onkeydown = e => { if (e.key === "Enter") ouvrirFiche(); }; tr.oncontextmenu = ev => { ev.preventDefault(); menuCompte(ev, { email: p.mails[0].a }); }; corps.append(tr);
      p.partages.filter(() => true).forEach(x => corps.append(el("tr", { className: "ac-partage" }, el("td", { className: "ac-indent", textContent: "↳ accès partagé" }), el("td", {}, el("span", { className: "ac-mail ac-autre", textContent: x.a })), el("td", { textContent: x.nom }), el("td", { className: "rg-vide", textContent: x.expire ? "jusqu’au " + new Date(x.expire).toLocaleDateString("fr-FR", { timeZone: "UTC" }) : "sans limite" }))));
    };
    const parGroupe = new Map(); personnesFede.filter(p => ok(p)).forEach(p => { if (!parGroupe.has(p.groupe)) parGroupe.set(p.groupe, new Map()); const g = parGroupe.get(p.groupe); if (!g.has(p.unite)) g.set(p.unite, []); g.get(p.unite).push(p); });
    for (const [gNom, unites] of [...parGroupe].sort((a, b) => (a[0] === "Hors feuille") - (b[0] === "Hors feuille") || a[0].localeCompare(b[0], "fr"))) {
      const total = [...unites.values()].reduce((t, l) => t + l.length, 0);
      if (entete(1, "g:" + gNom, gNom, total)) continue;
      for (const [uNom, ps] of unites) { if (uNom) { if (entete(2, "u:" + gNom + "|" + uNom, uNom.replace(gNom.split(" : ")[0] + " : ", ""), ps.length)) continue; } ps.forEach(ligne); }
    }
    $("ac-compte").textContent = personnesFede.filter(p => ok(p)).length + " personne" + (personnesFede.filter(p => ok(p)).length > 1 ? "s" : "");
  }
  function initStats() {
    const bar = $("ac-stats"); bar.textContent = ""; const par = {}; personnesFede.forEach(p => { par[p.role] = (par[p.role] || 0) + 1; });
    const partages = personnesFede.reduce((t, p) => t + p.partages.length, 0), ouverts = personnesFede.filter(p => p.mails.some(m => m.connu)).length;
    [["Personnes", personnesFede.length], ["Connectées", ouverts], ["Accès partagés", partages], ...Hub.ROLE_ORDER.slice().reverse().filter(r => par[r]).map(r => [Hub.ROLE_LABELS[r], par[r]])].forEach(([k, v]) => bar.append(el("div", { className: "stat" }, el("b", { textContent: v }), el("span", { textContent: k }))));
    $("ac-filtre").oninput = acces;
  }
  function menuCompte(ev, c) {
    document.querySelectorAll(".ctx-menu").forEach(n => n.remove());
    const m = el("div", { className: "ctx-menu", role: "menu" });
    const action = (txt, fn) => { const b = el("button", { type: "button", textContent: txt }); b.setAttribute("role", "menuitem"); b.onclick = () => { m.remove(); fn(); }; m.append(b); };
    action("Ouvrir la fiche", () => fiche(c.email)); action("Voir le site comme cette personne", async () => { await Hub.simulerComme(c.email); location.href = "index.html"; }); action("Copier l’adresse", () => { try { navigator.clipboard.writeText(c.email); } catch {} });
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
      const voir = el("button", { type: "button", className: "rg-d-btn texte", textContent: "Voir le site comme cette personne", onclick: async () => { await Hub.simulerComme(c.email); location.href = "index.html"; } });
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
        sel.onchange = async () => { try { await Hub.call("adminSetRole", { email: c.email, role: sel.value }); arbre = null; say($("ac-etat"), "Profil mis à jour."); } catch (e) { alert(e.message); sel.value = c.role; } };
        const sup = el("button", { type: "button", className: "text-danger", textContent: "Supprimer ce compte" }); sup.onclick = async () => { if (!confirm("Supprimer le compte " + c.email + " ?")) return; try { await Hub.call("adminDelete", { email: c.email }); fermerFiche(); arbre = null; acces(); } catch (e) { alert(e.message); } };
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
  // Téléchargement en .xlsx : la copie du serveur est lue par morceaux puis assemblée dans le navigateur (aucun droit Google nécessaire).
  async function exportExcel() {
    const b = $("dn-xlsx"), etat = $("dn-export-etat"); b.disabled = true;
    try {
      say(etat, "Préparation…");
      if (!window.XLSX) await new Promise((ok, ko) => { const s = document.createElement("script"); s.src = "https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js"; s.onload = ok; s.onerror = () => ko(new Error("Bibliothèque Excel indisponible (connexion ?).")); document.head.append(s); });
      const classeur = XLSX.utils.book_new(); let total = 0; const noms = (await api("/donnees/export", { etape: "liste" })).feuilles;
      for (const nom of noms) {
        let debut = 0, ent = []; const lignes = [];
        while (debut !== null) {
          const o = await api("/donnees/export", { etape: "lire", feuille: nom, debut });
          ent = o.entetes; o.lignes.forEach(l => { while (lignes.length + 2 < l.rang) lignes.push([]); lignes.push(l.v); }); total += o.lignes.length; debut = o.suivant; say(etat, "Lecture de « " + nom + " »… " + total.toLocaleString("fr-FR") + " lignes");
        }
        XLSX.utils.book_append_sheet(classeur, XLSX.utils.aoa_to_sheet([ent, ...lignes]), String(nom).slice(0, 31));
      }
      XLSX.writeFile(classeur, "export-intranet-" + new Date().toISOString().slice(0, 10) + ".xlsx");
      say(etat, "Fichier téléchargé (" + total.toLocaleString("fr-FR") + " lignes). Vous pouvez le glisser dans votre Drive.");
    } catch (e) { say(etat, "Export impossible : " + e.message, true); } finally { b.disabled = false; }
  }
  $("dn-xlsx").onclick = exportExcel;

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
