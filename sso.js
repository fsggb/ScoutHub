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
  const etat = { user: null, token: null };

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
    login,
    async logout() { const t = etat.token || lire(K); ecrire(K, null); ecrire(U, null); etat.user = etat.token = null; try { if (t) await api("/auth/logout", { token: t }); } catch { /* déjà fermée */ } }
  };
})();
