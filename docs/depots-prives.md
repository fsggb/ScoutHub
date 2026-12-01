# Passer les dépôts GitHub en privé

Principe : GitHub = le code seulement. Cloudflare publie (Workers Builds, à chaque fusion sur `main`). Plus rien ne dépend de `fsggb.github.io`.

## Ce qui est prêt dans le code
| Site | Worker Cloudflare | Dépôt | Dossier racine | Commande de build | Liaison dans l'intranet |
|---|---|---|---|---|---|
| Suite *craft (Word, Excel, PowerPoint, PDF…) | `applications` | ScoutHub | `cloudflare/applications` | `node construire.mjs` | `APPLICATIONS` |
| ScoutMap | `scoutmap` | ScoutMap | `/` | `sh scripts/construire-worker.sh` | `SCOUTMAP` |
| ChatGDB | `chatgdb` (existe déjà) | ChatGDB | `/` | `sh scripts/construire-worker.sh` | `CHATGDB` (existe) |
| CathIA, ScoutDraft, ScoutCAD, DivinumOfficium | à préparer sur le même modèle que ScoutMap | leurs dépôts | `/` | (selon le dépôt) | `CATHIA`, `SCOUTDRAFT`, `SCOUTCAD`, `DIVINUM` |

L'intranet tolère l'absence d'un Worker : tant que la liaison n'existe pas, il relaie encore depuis GitHub Pages (ancien chemin). On bascule donc outil par outil, sans coupure.

## Ordre, pour chaque outil
1. Cloudflare › Workers & Pages › Create › Import a repository › choisir le dépôt ; nom du Worker, dossier racine et commande de build comme dans le tableau ; commande de déploiement `npx wrangler deploy`.
2. Attendre le premier déploiement réussi (le Worker existe alors).
3. Ajouter la liaison dans `cloudflare/intranet/wrangler.jsonc` (`"services"` : `{ "binding": "SCOUTMAP", "service": "scoutmap" }`) et fusionner : l'intranet sert désormais l'outil depuis son Worker.
4. Vérifier l'outil sur l'intranet (connecté, puis invité s'il est « Public »).
5. Seulement ensuite, passer le dépôt en privé (Settings › General › Danger zone › Change visibility). GitHub Pages s'arrête : sans effet, plus personne ne l'utilise.

Réglage à faire une fois sur le Worker `intranet` (Builds › Build watch paths) : ajouter `cloudflare/applications/*` aux exclusions, comme pour `auth` et `donnees`. Le Worker `applications` ne se reconstruit que si ses fichiers ou `apps.txt` changent ; pour reprendre une nouvelle version d'une application *craft, relancer son build (Builds › Retry) ou fusionner un petit changement dans `apps.txt`.

## Autres dépendances à `fsggb.github.io` retirées ou à retirer
- Lien de connexion par e-mail (`SITE_RETOUR`) : pointe maintenant l'intranet.
- `ORIGINES` des Workers `auth`, `donnees`, `scouthub` : l'entrée `https://fsggb.github.io` pourra être retirée une fois tous les dépôts passés en privé.
- Workflows GitHub Pages (`pages.yml` de chaque dépôt) : à désactiver ou supprimer après la bascule (ils échoueraient sans Pages).
- Dépôts tiers `storytold/*` (suite *craft) : publics, lus seulement pour leurs archives publiées ; non concernés par le passage en privé de la fédération.
