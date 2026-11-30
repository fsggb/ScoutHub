# Brancher un outil sur la connexion unifiée FSGGB — consignes pour une IA

À donner telle quelle à l'IA (ou au développeur) qui travaille sur un outil de la fédération. Contexte complet : `connexion-unifiee.md`.

## Objectif
Qu'une personne déjà connectée à l'intranet de la fédération soit reconnue automatiquement par l'outil, sans nouvelle connexion, sans mot de passe, sans secret dans l'outil.

## Si l'outil est un site statique (GitHub Pages, Netlify, etc.)
1. Ajouter dans la page principale, avant le reste du code :
   ```html
   <script src="https://intranet.fsggb.workers.dev/sso.js" data-app="IDENTIFIANT"></script>
   ```
   `IDENTIFIANT` : court, minuscules, tirets (ex. `agenda-camps`). Il est fourni par la fédération.
2. Attendre l'identité avant d'afficher quoi que ce soit de réservé :
   ```js
   const user = await ScoutHubSSO.ready;   // { email, role, name, fsggb } ou null
   ```
   - `user === null` : personne de connecté (seulement avec `data-auto="non"`) ; appeler `ScoutHubSSO.login()` depuis un bouton.
   - `user.fsggb === false` : compte hors fédération. Ce n'est PAS un membre : lui réserver le contenu public.
   - Rôles (du plus faible au plus fort) : `adherent`, `parent`, `chef_unite`, `chef_groupe`, `equipe_nationale`, `admin`.
3. Ne rien faire d'autre : pas de formulaire de connexion, pas de gestion de mot de passe, pas de lecture de cookies.

## Si l'outil a besoin de Google (Drive, Agenda, Sheets, Gmail…)
Ne demander que le droit le plus étroit, au moment où la personne déclenche l'action (clic) :
```js
const jeton = await ScoutHubSSO.google(["drive.file"]);          // ou ["sheets"], ["calendar"], ["gmail.send"]… (liste : ScoutHubSSO.SCOPES)
const r = await ScoutHubSSO.fetchGoogle("https://www.googleapis.com/drive/v3/files?pageSize=10", { scopes: ["drive.readonly"] });
```
Seules les adresses `@fsggb.fr` peuvent autoriser ces droits. L'origine du site de l'outil doit être ajoutée dans la console Google (« Origines JavaScript autorisées » du client OAuth de la fédération) : le demander à l'administrateur.

## Si l'outil est un Google Apps Script
1. Copier `backend/SSO.gs` (dépôt ScoutHub) dans le projet.
2. Au début de `doGet(e)` : `var u = ssoUtilisateur_(e, 'IDENTIFIANT');` ; si `u` est nul, renvoyer vers `https://intranet.fsggb.workers.dev/sortie/IDENTIFIANT` (voir l'exemple dans `connexion-unifiee.md`) ; sinon utiliser `u.email`, `u.role`, `u.fsggb`.
3. Le serveur Apps Script est le seul endroit où l'on peut faire confiance à `u` : toute écriture ou lecture sensible se décide ici, jamais dans le navigateur.

## Ce que la fédération doit déclarer (à demander, ne pas improviser)
Dans le dépôt ScoutHub : `APPS_AUTORISEES` et `APPS_ORIGINES` (`cloudflare/auth/wrangler.jsonc`), `APPS_EXTERNES` (`cloudflare/intranet/wrangler.jsonc`). Sans cela, la connexion est refusée (« Application non autorisée »).

## À ne pas faire
- Ne pas copier le jeton de session ailleurs (journaux, URL, autre site, analytics).
- Ne pas se fier au navigateur pour une décision de sécurité (un utilisateur peut modifier `user` dans la console) : vérifier côté serveur avec `https://auth.fsggb.workers.dev/auth/session/valider` (POST JSON `{token}` → `{ok, user}`).
- Ne pas contourner le contrôle `fsggb`.

## Vérifier
Ouvrir l'outil dans une fenêtre privée : redirection vers l'intranet, connexion, retour sur l'outil identifié. Rouvrir ensuite l'outil : identification immédiate, sans écran de connexion.
