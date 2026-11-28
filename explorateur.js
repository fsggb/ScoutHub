// Explorateur de documents (rubriques de Documentation) : affichage en icônes ou en liste, ouverture dans l'interface (visionneuse),
// vignettes, et — en mode édition — modification de toutes les colonnes de la feuille, avec mise en forme simple (gras, italique, souligné).
(() => {
  "use strict";
  const el = (t, p, ...k) => { const n = Object.assign(document.createElement(t), p || {}); n.append(...k); return n; };
  const intranet = () => !!window.SCOUTHUB_INTRANET && location.hostname === window.SCOUTHUB_INTRANET;

  // ---------- mise en forme simple : **gras**  *italique*  __souligné__ ----------
  function riche(cible, texte) {
    cible.textContent = "";
    String(texte || "").split(/\n+/).forEach((ligne, i) => {
      const p = el("p", { className: "ex-p" }); let reste = ligne;
      const re = /\*\*(.+?)\*\*|__(.+?)__|\*(.+?)\*/;
      while (reste) { const m = re.exec(reste); if (!m) { p.append(reste); break; } if (m.index) p.append(reste.slice(0, m.index)); p.append(el(m[1] !== undefined ? "b" : m[2] !== undefined ? "u" : "i", { textContent: m[1] || m[2] || m[3] })); reste = reste.slice(m.index + m[0].length); }
      cible.append(p);
    });
    return cible;
  }
  const sansMarques = t => String(t || "").replace(/\*\*|__|\*/g, "");

  // ---------- adresses affichables dans l'interface ----------
  function idYoutube(u) { const m = /(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/))([\w-]{11})/.exec(String(u || "")); return m ? m[1] : ""; }
  function urlIntegree(u) {
    u = String(u || ""); const y = idYoutube(u); if (y) return "https://www.youtube-nocookie.com/embed/" + y + "?rel=0";
    let m = /drive\.google\.com\/file\/d\/([\w-]{20,})/.exec(u) || /drive\.google\.com\/open\?id=([\w-]{20,})/.exec(u); if (m) return "https://drive.google.com/file/d/" + m[1] + "/preview";
    m = /docs\.google\.com\/(document|spreadsheets|presentation)\/d\/([\w-]{20,})/.exec(u); if (m) return "https://docs.google.com/" + m[1] + "/d/" + m[2] + "/preview";
    if (/^\/fichier\//.test(u)) return u;
    return "";
  }
  const vignetteYoutube = u => { const y = idYoutube(u); return y ? "https://img.youtube.com/vi/" + y + "/hqdefault.jpg" : ""; };

  // ---------- visionneuse : le document s'ouvre dans l'interface ----------
  function ouvrir(url, titre) {
    const src = urlIntegree(url);
    if (!src) { window.open(url, "_blank", "noopener"); return; }
    document.getElementById("ex-visio")?.remove();
    const v = el("div", { id: "ex-visio", className: "ex-visio", role: "dialog", ariaModal: "true", ariaLabel: titre || "Document" });
    const fermer = () => { v.remove(); document.removeEventListener("keydown", cle); };
    const cle = e => { if (e.key === "Escape") fermer(); };
    const externe = el("a", { className: "ghost small", href: /^\/fichier\//.test(url) ? url : url, target: "_blank", rel: "noopener", textContent: "Ouvrir dans un onglet" });
    v.append(el("header", {}, el("strong", { textContent: titre || "Document" }), el("span", { className: "ex-esp" }), externe, el("button", { type: "button", className: "ghost small", textContent: "Fermer ✕", onclick: fermer })),
      el("iframe", { src, title: titre || "Document", allow: "autoplay; fullscreen; encrypted-media", allowFullscreen: true }));
    v.addEventListener("click", e => { if (e.target === v) fermer(); });
    document.body.append(v); document.addEventListener("keydown", cle);
  }

  // ---------- fiche d'un élément sans document (livre…) ----------
  function fiche(it) {
    const d = el("dialog", { className: "entree-dlg ex-fiche" });
    d.append(el("h2", { textContent: it.titre }), ...(it.sous ? [el("p", { className: "muted", textContent: it.sous })] : []), riche(el("div", { className: "ex-desc" }), it.desc || "Pas de description."), el("div", { className: "dlg-actions" }, el("button", { type: "button", className: "ghost", textContent: "Fermer", onclick: () => { d.close(); d.remove(); } })));
    document.body.append(d); d.showModal(); d.addEventListener("close", () => d.remove());
  }

  // ---------- modification (administrateur, mode édition) ----------
  function dialogueEdition(it, ctx, apres) {
    const d = el("dialog", { className: "entree-dlg ex-edition" }), f = el("form", { method: "dialog" });
    const LIB = { branches: "Branches", categorie: "Catégorie", titre: "Titre", auteur: "Auteur / éditeur", remarques: "Description", menu: "Thème", lien: "Lien", nom: "Nom", numero: "Numéro", fichier: "Fichier", type: "Type", video: "Vidéo (lien)", miniature: "Miniature", description: "Description", tache: "Tâche", mois: "Mois", personne: "Personne en charge", faite: "Faite" };
    const champs = {}; f.append(el("h2", { textContent: "Modifier « " + sansMarques(it.titre) + " »" }));
    ctx.colonnes.forEach(c => {
      const long = /^(remarques|description)$/.test(c), saisie = long ? el("textarea", { rows: 6, value: it.brut[c] || "" }) : el("input", { type: "text", value: it.brut[c] || "", maxLength: 2000 });
      champs[c] = saisie; f.append(el("label", { textContent: LIB[c] || c }));
      if (long) { const b = el("div", { className: "ex-barre" }); [["B", "**", "Gras"], ["I", "*", "Italique"], ["U", "__", "Souligné"]].forEach(([t, m, ti]) => b.append(el("button", { type: "button", textContent: t, title: ti, className: "ghost small", onclick: () => { const a = saisie.selectionStart, z = saisie.selectionEnd; saisie.setRangeText(m + saisie.value.slice(a, z) + m, a, z, "end"); saisie.focus(); } }))); f.append(b); }
      f.append(saisie);
    });
    const statut = el("p", { className: "status", role: "status" }), ok = el("button", { type: "submit", className: "primary", textContent: "Enregistrer" }), non = el("button", { type: "button", className: "ghost", textContent: "Annuler" });
    f.append(statut, el("div", { className: "dlg-actions" }, non, ok)); d.append(f); document.body.append(d); d.showModal();
    non.onclick = () => { d.close(); d.remove(); }; d.addEventListener("close", () => d.remove());
    f.onsubmit = async ev => {
      ev.preventDefault(); ok.disabled = true; statut.textContent = "Enregistrement…";
      const changes = ctx.colonnes.filter(c => champs[c].value.trim() !== String(it.brut[c] || "").trim()).map(c => ({ c, avant: it.brut[c] || "", apres: champs[c].value.trim() }));
      const ecrire = async (liste, sens) => { for (const x of liste) { const cible = sens > 0 ? x.apres : x.avant, ancien = sens > 0 ? x.avant : x.apres; await Hub.call("cellule", { rubrique: ctx.rubrique, n: it.brut._n, colonne: x.c, valeur: cible, ancien }); it.brut[x.c] = cible; } };
      try { await ecrire(changes, 1); if (changes.length) Hub.enregistrerAction({ libelle: "modification de « " + sansMarques(it.titre) + " »", annuler: async () => { await ecrire(changes, -1); ctx.rafraichir(); }, refaire: async () => { await ecrire(changes, 1); ctx.rafraichir(); } }); d.close(); d.remove(); ctx.rafraichir(); }
      catch (e) { statut.textContent = e.message; ok.disabled = false; }
    };
  }

  // ---------- affichage : icônes ou liste ----------
  function icone(it) { return /youtu/i.test(it.lien || it.video || "") ? "▶" : /\.pdf|fichier|Revues_Files/i.test(it.fichier || it.lien || "") ? "PDF" : it.lien ? "↗" : "📖"; }
  function rendre(items, ctx) {
    const mode = (() => { try { return localStorage.getItem("scouthub.docs.mode") || "icones"; } catch { return "icones"; } })();
    const zone = el("div", { className: "ex ex-" + mode });
    const groupes = new Map(); items.forEach(it => { const k = it.groupe || "Autres"; if (!groupes.has(k)) groupes.set(k, []); groupes.get(k).push(it); });
    for (const [g, its] of groupes) {
      const s = el("section", { className: "rb-groupe" }, el("h2", { textContent: g })), liste = el("div", { className: mode === "liste" ? "ex-liste" : "ex-grille" });
      its.forEach(it => {
        const edition = Hub.edition(), ouvrable = !!(it.lien || it.fichier || it.video);
        const src = it.mini || vignetteYoutube(it.video || it.lien) || it.miniature || "";
        const cadre = el("div", { className: "ex-mini" }); if (src) { const im = el("img", { alt: "", loading: "lazy", decoding: "async" }); im.onerror = () => { im.remove(); cadre.textContent = icone(it); }; im.src = src; cadre.append(im); } else cadre.textContent = icone(it);
        const carte = el("div", { className: "ex-item" + (ouvrable ? " ouvrable" : ""), tabIndex: 0, role: "button" }, cadre,
          el("div", { className: "ex-texte" }, el("strong", { textContent: sansMarques(it.titre) }), ...(it.sous ? [el("small", { className: "muted", textContent: it.sous })] : []), ...(it.desc ? [riche(el("div", { className: "ex-resume" }), it.desc)] : [])));
        const agir = () => { if (edition) dialogueEdition(it, ctx, ctx.rafraichir); else if (it.fichier && intranet()) ouvrir("/fichier/" + it.fichier.split("/").map(encodeURIComponent).join("/"), it.titre); else if (it.video || it.lien) ouvrir(it.video || it.lien, it.titre); else fiche(it); };
        carte.onclick = agir; carte.onkeydown = e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); agir(); } };
        if (edition) carte.title = "Cliquer pour modifier"; liste.append(carte);
      });
      s.append(liste); zone.append(s);
    }
    return zone;
  }
  function barreMode(rafraichir) {
    if (document.getElementById("ex-mode")) return;
    const b = el("div", { id: "ex-mode", className: "ex-mode", role: "group", ariaLabel: "Affichage" }), mode = () => { try { return localStorage.getItem("scouthub.docs.mode") || "icones"; } catch { return "icones"; } };
    [["icones", "▦", "Icônes"], ["liste", "☰", "Liste"]].forEach(([m, sym, lib]) => { const x = el("button", { type: "button", className: "ghost small", textContent: sym + " " + lib, ariaPressed: String(mode() === m) }); x.onclick = () => { try { localStorage.setItem("scouthub.docs.mode", m); } catch {} b.querySelectorAll("button").forEach(y => y.setAttribute("aria-pressed", String(y === x))); rafraichir(); }; b.append(x); });
    const o = document.getElementById("rb-outils"); if (o) o.append(b);
  }
  window.Explorateur = { rendre, ouvrir, riche, sansMarques, barreMode, urlIntegree };
})();
