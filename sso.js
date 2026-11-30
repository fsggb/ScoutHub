/*
 * Connexion unifiée FSGGB : une seule ligne dans la page d'un outil.
 *
 *   <script src="https://intranet.fsggb.workers.dev/sso.js" data-app="mon-outil"></script>
 *
 * Ensuite, dans le code de l'outil :
 *
 *   const user = await ScoutHubSSO.ready;      // { email, role, name, fsggb, … } ou null
 *   // user.fsggb === false : compte hors fédération (jamais un membre de la fédération)
 *
 * Fonctionnement : si la personne est déjà connectée à l'intranet, elle est renvoyée ici en une fraction de seconde, sans rien
 * saisir ; sinon l'intranet lui demande de se connecter (Google ou code e-mail), puis la ramène. Les outils hébergés sur
 * fsggb.github.io partagent en plus le même stockage local. Voir docs/connexion-unifiee.md (le « pourquoi » et l'inscription
 * d'un nouvel outil : un identifiant, deux lignes de configuration côté fédération).
 *
 * Services Google (Drive, Agenda, Sheets, Gmail…) — seulement pour les outils qui en ont besoin :
 *
 *   const jeton = await ScoutHubSSO.google(["drive.file", "calendar"]);   // jeton d'accès Google, 1 heure
 *   const r = await ScoutHubSSO.fetchGoogle("https://www.googleapis.com/drive/v3/files?pageSize=5", { scopes: ["drive.readonly"] });
 *
 * Les droits sont demandés à la personne AU MOMENT de l'appel (fenêtre Google, une seule fois par droit) ; un outil qui n'appelle
 * jamais google() n'obtient jamais l'accès au Drive. Liste des noms courts : ScoutHubSSO.SCOPES.
 *
 * Options (attributs de la balise script) :
 *   data-app="mon-outil"   obligatoire : identifiant enregistré par la fédération
 *   data-auto="non"        ne redirige pas tout seul : ScoutHubSSO.login() ouvre la connexion (bouton « Se connecter »)
 */
(() => {
  "use strict";
  if (window.ScoutHubSSO) return;
  const script = document.currentScript, APP = script && script.dataset.app;
  const HUB = "https://intranet.fsggb.workers.dev", AUTH = "https://auth.fsggb.workers.dev";
  const K = "scouthub.token", U = "scouthub.user", ESSAI = "scouthub.sso.essai";
  const lire = k => { try { return localStorage.getItem(k); } catch { return null; } };
  const ecrire = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { /* stockage bloqué : la session ne sera pas gardée */ } };
  const api = (chemin, corps) => fetch(AUTH + chemin, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corps) }).then(r => r.json());
  const retour = () => { const u = new URL(location.href); u.searchParams.delete("code"); u.searchParams.delete("aud"); u.hash = ""; return u.href; };
  const login = () => location.replace(HUB + "/sortie/" + encodeURIComponent(APP) + "?vers=" + encodeURIComponent(retour()));
  const etat = { user: null, token: null }, CLIENT_GOOGLE = "746804418411-qp582kgsv182ljo33vs0hh3dbcu75kie.apps.googleusercontent.com";
  // Noms courts → droits Google. Un nom complet (https://www.googleapis.com/auth/…) est aussi accepté.
  const G = "https://www.googleapis.com/auth/";
  const SCOPES = {
    profil: "openid email profile",
    drive: G + "drive", "drive.file": G + "drive.file", "drive.readonly": G + "drive.readonly", "drive.appdata": G + "drive.appdata",
    sheets: G + "spreadsheets", "sheets.readonly": G + "spreadsheets.readonly", docs: G + "documents", "docs.readonly": G + "documents.readonly", slides: G + "presentations",
    calendar: G + "calendar", "calendar.readonly": G + "calendar.readonly", "calendar.events": G + "calendar.events",
    "gmail.readonly": G + "gmail.readonly", "gmail.send": G + "gmail.send", "gmail.compose": G + "gmail.compose", gmail: G + "gmail.modify",
    contacts: G + "contacts", "contacts.readonly": G + "contacts.readonly", tasks: G + "tasks", forms: G + "forms.body", "forms.reponses": G + "forms.responses.readonly",
    youtube: G + "youtube.readonly", photos: G + "photoslibrary.readonly", meet: G + "meetings.space.created", chat: G + "chat.messages"
  };
  const jetonsG = new Map();   // droit demandé (ensemble trié) → { jeton, expire }
  let gisPret = null;
  const chargerGis = () => gisPret || (gisPret = new Promise((ok, ko) => {
    if (window.google && window.google.accounts && window.google.accounts.oauth2) return ok();
    const t = document.createElement("script"); t.src = "https://accounts.google.com/gsi/client"; t.async = true; t.onload = () => ok(); t.onerror = () => ko(new Error("Google indisponible (réseau).")); document.head.append(t);
  }));
  // À appeler depuis un clic ou une action de la personne (les navigateurs bloquent sinon la fenêtre d'autorisation).
  async function google(demande, options) {
    const liste = [].concat(demande || "profil").map(x => SCOPES[x] || x), cle = [...new Set(liste)].sort().join(" ");
    const connu = jetonsG.get(cle); if (connu && connu.expire > Date.now() + 60000) return connu.jeton;
    await chargerGis();
    return new Promise((ok, ko) => {
      window.google.accounts.oauth2.initTokenClient({
        client_id: CLIENT_GOOGLE, scope: cle, hint: etat.user && etat.user.email || undefined, include_granted_scopes: true,
        callback: r => { if (!r.access_token) return ko(new Error(r.error_description || r.error || "Autorisation refusée.")); jetonsG.set(cle, { jeton: r.access_token, expire: Date.now() + (+r.expires_in || 3600) * 1000 }); ok(r.access_token); },
        error_callback: e => ko(new Error(e && e.type === "popup_failed_to_open" ? "Le navigateur a bloqué la fenêtre Google : autorisez-la puis recommencez." : "Autorisation Google impossible (" + ((e && (e.message || e.type)) || "inconnu") + ")."))
      }).requestAccessToken({ prompt: options && options.prompt || "" });
    });
  }
  // fetch avec le jeton Google déjà préparé : fetchGoogle(url, { scopes: [...], method, body, headers })
  async function fetchGoogle(url, o) {
    o = o || {}; const jeton = await google(o.scopes || ["profil"]);
    return fetch(url, { ...o, headers: { ...(o.headers || {}), Authorization: "Bearer " + jeton } });
  }

  async function demarrer() {
    if (!APP) { console.error("ScoutHubSSO : data-app manquant"); return null; }
    const p = new URLSearchParams(location.search), code = p.get("code");
    // 1. retour de l'intranet avec un code à usage unique (60 s, lié à cette application) : on l'échange contre une session
    if (code && p.get("aud") === APP) {
      try {
        const o = await api("/auth/echange/valider", { code, aud: APP, session: true });
        if (o.ok && o.token) { ecrire(K, o.token); ecrire(U, JSON.stringify(o.user)); history.replaceState(null, "", retour()); sessionStorage.removeItem(ESSAI); etat.user = o.user; etat.token = o.token; return o.user; }
      } catch { /* réseau : on retombe sur les cas suivants */ }
    }
    // 2. session déjà gardée ici (ou partagée si l'outil est sur fsggb.github.io) : on la vérifie auprès du serveur
    const jeton = lire(K);
    if (jeton) {
      try {
        const o = await api("/auth/me", { token: jeton });
        if (o.ok) { ecrire(U, JSON.stringify(o.user)); etat.user = o.user; etat.token = jeton; return o.user; }
        ecrire(K, null); ecrire(U, null);   // session expirée ou fermée ailleurs
      } catch { try { const u = JSON.parse(lire(U) || "null"); if (u) { etat.user = u; etat.token = jeton; return u; } } catch { /* ignoré */ } return null; }   // hors connexion : dernière identité connue
    }
    // 3. personne : on demande à l'intranet (silencieux si la personne y est déjà connectée). Une seule tentative toutes les 30 s : jamais de boucle.
    if (script.dataset.auto !== "non") {
      const dernier = +sessionStorage.getItem(ESSAI) || 0;
      if (Date.now() - dernier > 30000) { sessionStorage.setItem(ESSAI, String(Date.now())); login(); return new Promise(() => {}); }
    }
    return null;
  }

  window.ScoutHubSSO = {
    ready: demarrer(),
    get user() { return etat.user; },
    get token() { return etat.token; },
    login, google, fetchGoogle, SCOPES,
    async logout() { const t = etat.token || lire(K); ecrire(K, null); ecrire(U, null); etat.user = etat.token = null; try { if (t) await api("/auth/logout", { token: t }); } catch { /* déjà fermée */ } }
  };
})();
