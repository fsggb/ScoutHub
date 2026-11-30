# Connexion unifiée de la fédération

Une personne se connecte **une fois** (Google ou code e-mail) ; l'intranet et les applications extérieures la reconnaissent.

## Les pièces

| Pièce | Rôle |
|---|---|
| `auth.fsggb.workers.dev` (`cloudflare/auth/`) | Identité unique : comptes, sessions, codes d'échange. Base D1 commune. |
| `intranet.fsggb.workers.dev` (`cloudflare/intranet/`) | Portail servi **uniquement aux personnes connectées** : le contrôle se fait dans le Worker, avant d'envoyer la page. Cookie `HttpOnly`. |
| `fsggb.github.io/ScoutHub` | Portail public de test des applications ; la connexion passe par `auth.fsggb.workers.dev` (`config.js`). Le contrôle avant envoi y est impossible (zone GitHub). |

## En bref

Une personne se connecte **une fois**, sur l'intranet. Tout outil de la fédération qui contient **une ligne** (`sso.js`) la reconnaît ensuite sans rien lui demander :

```
Outil  ──(pas de session)──►  intranet /sortie/<outil>?vers=<page de l'outil>
                                  │  connectée ? oui → code à usage unique (60 s, lié à l'outil)
                                  │               non → écran de connexion (Google ou e-mail), puis retour ici
Outil  ◄──── page?code=…&aud=<outil> ────┘
Outil  ──(code)──►  auth /auth/echange/valider ──►  identité + session propre à l'outil
```

C'est le principe d'OAuth, en plus simple : aucun mot de passe ni secret dans l'outil, et la session de l'intranet (cookie `HttpOnly`) n'est jamais transmise.

## Brancher un outil web (site statique : GitHub Pages ou autre) — 3 étapes

**1. Dans l'outil** (une balise, avant le reste du code) :

```html
<script src="https://intranet.fsggb.workers.dev/sso.js" data-app="mon-outil"></script>
<script>
  ScoutHubSSO.ready.then(user => {      // user = { email, role, name, fsggb, … } ou null
    /* afficher l'outil ; user.fsggb === false : compte hors fédération */
  });
</script>
```

Un exemple complet et minimal tourne ici : `exemple-sso.html` (identifiant `exemple`). `ScoutHubSSO` offre aussi `user`, `token`, `login()` (bouton « Se connecter » avec `data-auto="non"`) et `logout()`.

**2. Chez la fédération** (une personne ayant accès au dépôt ScoutHub, 3 valeurs, puis fusion sur `main` : le déploiement est automatique) :

| Où | Quoi |
|---|---|
| `cloudflare/auth/wrangler.jsonc` → `APPS_AUTORISEES` | ajouter l'identifiant : `…,mon-outil` |
| `cloudflare/auth/wrangler.jsonc` → `APPS_ORIGINES` | ajouter l'origine du site de l'outil, ex. `https://monsite.github.io` (inutile pour `fsggb.github.io` et l'intranet) |
| `cloudflare/intranet/wrangler.jsonc` → `APPS_EXTERNES` | ajouter `"mon-outil":"https://monsite.github.io/mon-outil/"` (l'adresse de départ de l'outil : le retour n'est accepté que vers cette adresse) |

**3. Pour la liste des outils** : ajouter la ligne de l'outil dans la feuille Outils du classeur (rien d'autre).

Les outils publiés sur `fsggb.github.io` partagent en plus le même stockage local que ScoutHub : si la personne est déjà connectée au portail, `sso.js` la reconnaît sans même passer par l'intranet.

## Selon l'outil : juste l'identité, ou aussi les services Google

Un outil choisit **au moment de l'appel** ce dont il a besoin ; l'autorisation n'est demandée à la personne que dans ce cas.

| Besoin | Code | Ce que la personne voit |
|---|---|---|
| Savoir qui est là (nom, adresse, rôle fédéral, photo, compte hors fédération ?) | `const user = await ScoutHubSSO.ready;` | rien (connexion déjà faite) |
| Accéder à son Drive, Agenda, Sheets, Gmail… | `const jeton = await ScoutHubSSO.google(["drive.file", "calendar"]);` | une fenêtre Google « autoriser l'accès », une fois par droit |
| Appeler directement l'API Google | `await ScoutHubSSO.fetchGoogle(url, { scopes: ["sheets"], method, body })` | idem |

`user` contient : `email`, `name`, `picture`, `role` (`adherent`, `parent`, `chef_unite`, `chef_groupe`, `equipe_nationale`, `admin`), `fsggb` (`false` = compte hors fédération), `groupe_id`, `unite_id`.

Noms courts reconnus par `google()` (`ScoutHubSSO.SCOPES` donne la liste) : `profil`, `drive`, `drive.file`, `drive.readonly`, `drive.appdata`, `sheets`, `sheets.readonly`, `docs`, `docs.readonly`, `slides`, `calendar`, `calendar.readonly`, `calendar.events`, `gmail.readonly`, `gmail.send`, `gmail.compose`, `gmail`, `contacts`, `contacts.readonly`, `tasks`, `forms`, `forms.reponses`, `youtube`, `photos`, `meet`, `chat` ; toute adresse complète `https://www.googleapis.com/auth/…` est aussi acceptée, ce qui couvre tous les services Google.

**Règle de prudence** : demander le droit le plus étroit (`drive.file` = seulement les fichiers créés ou ouverts par l'outil, plutôt que `drive` = tout le Drive). Le jeton Google dure une heure, reste en mémoire dans la page et n'est jamais envoyé aux serveurs de la fédération.

**Une seule fois, côté Google (administrateur)** : dans la console Google Cloud, projet « intranet-general », client OAuth « Intranet general - Web » : (1) ajouter l'origine du site de l'outil dans « Origines JavaScript autorisées » ; (2) dans « Écran de consentement », déclarer les droits utilisés. Type d'application **« Interne »** (Google Workspace de la fédération) : aucune vérification Google n'est nécessaire, mais seules les adresses `@fsggb.fr` peuvent autoriser ces droits ; un compte hors fédération ne peut pas utiliser les services Google d'un outil.

## Brancher un outil Google Apps Script

Un script Apps Script s'exécute côté serveur : c'est lui qui vérifie le code (il n'y a pas de `localStorage` à partager).

1. Choisir l'identifiant (ex. `agenda`) et le déclarer comme ci-dessus (`APPS_AUTORISEES` et `APPS_EXTERNES` avec l'adresse `/exec` du script ; pas besoin d'`APPS_ORIGINES`).
2. Coller `backend/SSO.gs` dans le projet, puis au début de `doGet(e)` :

```javascript
function doGet(e) {
  var u = ssoUtilisateur_(e, 'agenda');          // { email, role, name, fsggb } ou null
  if (!u) {                                       // pas encore reconnu : on passe par l'intranet (silencieux si déjà connecté)
    return HtmlService.createHtmlOutput('<script>window.top.location.href="https://intranet.fsggb.workers.dev/sortie/agenda";</script>');
  }
  // … la suite de l'application, avec u.email / u.role
}
```

Pour utiliser les services Google dans un script Apps Script, déclarer les droits dans `appsscript.json` (`oauthScopes`) : le script s'exécute alors au nom de la personne, sans passer par `ScoutHubSSO.google()`.

Le code reçu (`?code=…&aud=agenda`) ne sert qu'une fois : l'application ne doit pas le garder, ni se fier à une adresse e-mail passée dans l'URL.

## Pourquoi pas « un script qui lit le stockage d'un site central » ?

C'était l'idée de départ (un cadre invisible vers un site qui garde la session). Elle ne tient plus : Chrome, Safari, Firefox et Brave **séparent le stockage des cadres tiers** (chaque site a son propre espace, même pour le même cadre) ou le bloquent. Ça marche parfois, puis ça casse à la mise à jour d'un navigateur. La redirection ci-dessus est la seule méthode qui fonctionne partout, et elle est invisible quand la personne est déjà connectée (deux redirections, moins d'une demi-seconde).

## Sécurité

- `sso.js` est le seul fichier à inclure depuis la fédération ; il ne contient aucun secret. Un outil qui reçoit une session (`session: true`) obtient une session complète du compte : **n'enregistrer que des outils de confiance** (le code de l'outil peut lire le jeton). Un outil ne doit jamais envoyer ce jeton à un autre site.
- Les routes appelables depuis un site extérieur sont limitées à trois (`/auth/echange/valider`, `/auth/me`, `/auth/logout`) et à l'origine déclarée dans `APPS_ORIGINES`.
- Le retour après connexion n'est accepté que vers l'adresse déclarée dans `APPS_EXTERNES` (pas de redirection libre).

- Le code est à usage unique, valable 60 s, lié à l'application (`aud`) ; un essai avec un autre `aud` le détruit.
- Seule l'empreinte du code est stockée (table D1 `echanges`).
- Un compte Google personnel (`fsggb: false`) obtient une session « membre » mais **n'est pas** un membre de la fédération : les applications doivent tester `user.fsggb`.
- Le cookie de l'intranet n'est jamais transmis à la production ni aux applications.
- Google : l'origine `https://intranet.fsggb.workers.dev` doit figurer dans les « origines JavaScript autorisées » du client OAuth, sinon seul le code e-mail fonctionne sur l'intranet.
