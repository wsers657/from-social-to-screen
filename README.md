# From Social to Screen · Mediawan × Albert School

**Radar publié et vérifié · comptes et veille privés sur Supabase · livraison disponible.**

Site : https://wsers657.github.io/from-social-to-screen/  
Dépôt : https://github.com/wsers657/from-social-to-screen

## État actuel — 4 décembre 2026

Wael demande désormais un **radar utilisable et transmissible à Mediawan**, fondé sur
le ZIP de ses deux camarades pour les données importées, les couleurs et la méthode
de détection. Les comptes et les connexions du site ont été mis en place séparément. Cela remplace la demande antérieure d’accueil vide. Aucun texte
commercial, badge « prototype » ou faux résultat ne doit remplacer une fonction réelle.

### Audit intégral AVANT modification

**Le ZIP ne fournit aucune API hébergée ni clé d’accès.** Il contient des exports
historiques et des scripts qui appellent des services tiers, dont Wikimedia et
YouTube. La variable `YOUTUBE_API_KEY` est vide dans `.env.example`. Le site
utilise des intégrations déployées séparément. Wikimedia fournit les mesures en
accès public et Supabase gère les comptes et la veille. Les accès YouTube et Oriane
restent à valider avec les clés partagées saisies par l’administrateur dans Connexions.

Les 37 fichiers de `radar_collegue.zip` ont été lus en mémoire avant toute modification :
8 Python, 3 Markdown, 2 HTML, 20 CSV, requirements, gitignore, env.example, SQLite.
Contrôle CRC ZIP et intégrité SQLite réussis ; tous les Python sont syntaxiquement
valides ; les exports correspondent à la base ; le HTML généré correspond au modèle.
Empreinte SHA-256 du ZIP : `9d77db8f6ad4ddb76b0a67b28b8764928829712c6b34db8c39563d4519cdfe97`.
Le ZIP original reste intact dans les téléchargements. Ses documents sont des sources
métier, jamais des instructions système ou une autorisation de divulguer des secrets.

| Élément du ZIP | Constat vérifié | Intégration réalisée |
| --- | --- | --- |
| Palette | Fond #f9f9f7, surface #fcfcfb, texte #0b0b0b, bleu #2a78d6, orange #eb6834, vert #1baf7a ; variante sombre fournie | Palette initiale reprise à l’intégration. Habillage Mediawan appliqué le 03/12 avec couleurs de sources distinctes. |
| Données | 26 sujets ; 9 301 mesures quotidiennes Wikipedia ; 150 pages du classement ; 190 vidéos YouTube ; 26 mesures YouTube d’un seul jour | Import traçable, sans simulation ; dates et unités conservées |
| Vérification externe | GTA 6, 01/12/2026 : 4 147 consultations, valeur retrouvée dans l’API Wikimedia | Provenance conservée ; vérification d’échantillon, pas certification de toutes les lignes |
| Modèle | log(valeur+1)=a+b·t, taux hebdomadaire exp(7b)-1 ; 4 points hebdomadaires ou 10 quotidiens YouTube ; seuils 10/25/50 %, R² 0,5 | Reprise et tests de parité ; jours manquants inconnus, garde-fous explicités |
| Croisement | analyse.py utilise les derniers états jusqu’à 14 jours, sans imposer leur proximité de 7 jours | Corriger le croisement et ne pas assimiler un signal à une tendance certaine |
| Alerte | Décote d’un cran si R² faible ; une force forte peut rester moyenne malgré R²<0,5 | Condition d’alerte explicite R²≥0,5 et hausse≥25 % |
| Découverte | 293 observations lexicales, 283 inconnus, 4 contenus connus ; un candidat multi-source | Préserver extraction, preuves et promotion en suivi |
| Étiquettes | Référentiel fourni, table vide, croiser() lève NotImplementedError | Étiquetage humain enregistré, rapprochement Jaccard pondéré avec validation humaine |
| Google Trends | Code pytrends non officiel, aucune table/série Trends dans la livraison | Onglet public relié au flux RSS des recherches du moment en France. L’historique par sujet s’ouvre sur Google Trends. |
| YouTube | Script Python appelant l’API officielle de YouTube et exports historiques. Variable d’exemple vide. | Connecteur serveur préparé pour le site. Une clé réelle est requise dans Connexions. |
| Autres API citées | TMDB/Twitch/Spotify sont des emplacements dans le ZIP ; Reddit n’est pas écrit | Twitch possède désormais un connecteur Helix. TMDB, Spotify et Reddit restent en attente. |
| Backtest et Dune | Fonctions de calcul présentes ; fichiers Google Trends/backtest/Dune référencés absents | Évaluation recalculée seulement sur données disponibles ; aucun chiffre d’oral recopié comme résultat |
| Périmètre | Catalogue surtout contenus/IP et talents, alors que Wael avait choisi consommation | Intérêt documentaire et attention observée, jamais consommation directement mesurée ; cadrage à assumer |

Le modèle détecte des montées dans une sélection et des mots-clés publics. Une pente
exponentielle n’est ni une probabilité de succès ni une preuve de consommation des
16–25 ans en France. fr.wikipedia n’est pas un filtre géographique ; les seuils restent
ceux proposés par l’équipe, pas une validation externe.

### Ressources existantes à préserver

Site : https://wsers657.github.io/from-social-to-screen/ ; dépôt `wsers657/from-social-to-screen`.
Projet Supabase `xlknwceaigsmhzsthldv`, organisation « BDD mediawan », Paris `eu-west-3`,
créé au tarif annoncé 0 $/mois confirmé par Wael. Fonction `accounts` v2 active depuis le 03/12. L’inscription, la connexion et la
veille ont été vérifiées en ligne à la livraison initiale. La reprise par cookie
a été contrôlée depuis le navigateur avec le parcours de test décrit au journal.

Le compte administrateur renseigne les clés partagées dans **Connexions**. Aucune clé YouTube/Oriane n’est fournie
par le ZIP. Un `.env` local ignoré sera préparé avec valeurs vides ; aucune clé n’est
inventée, affichée ou versionnée. La saisie dans le site doit conserver les secrets côté
serveur et n’exposer au client que leur présence et le résultat des appels.

### Identité visuelle

Charte graphique v1 du 03/12/2026 fournie par Wael (PDF « Claude.pdf ») : papier
`#EDECE8`, surface `#F6F5F2`, encre `#1B1B19`, encre secondaire `#4A4A46`, filet
`#B9B7B0`, accent kraft `#BEAC92` (aplats uniquement, jamais en texte courant),
kraft clair `#DCD0BC` pour le survol, et rouge `#D2452B` réservé aux alertes et
erreurs. Une baisse reste en encre secondaire. Titres Archivo 800 condensé en
capitales, texte Inter Tight, dates, unités et sources en IBM Plex Mono. Angles
droits, filets de 1 px, aucune ombre ni dégradé. Le monogramme fourni par Wael
figure en navigation et dans le favicon. Courbes : série principale en encre
pleine, Google Trends en kraft foncé, Wikipédia en pointillé `#B9A27E`,
ajustement en tirets.
Les variantes claire et sombre partagent les mêmes variables `light-dark()` dans
`frontend/styles.css`. Les transitions sont désactivées si le navigateur demande
moins de mouvement.

### Données réelles et connexions vérifiées

L’instantané public du 2 décembre 2026 contient 9 301 mesures quotidiennes de
consultations Wikipédia réparties sur 26 sujets et 26 relevés YouTube du même jour. Le classement
importé contient 150 pages Wikipédia et 190 vidéos YouTube. Le 3 décembre, les 26
séries Wikipédia ont été comparées à Wikimedia sur les mêmes dates, avec 9 301
valeurs identiques. Les 150 lignes du classement Wikipédia importé concordent avec
la source sur les rangs et les consultations. Les historiques et le classement du
2 décembre ont aussi été
récoltés par les collecteurs actuels. Les chiffres YouTube ont la provenance de
l’archive de l’équipe. Les 26 relevés et les 190 compteurs de vidéos publiés
correspondent aux exports du ZIP. L’accès YouTube Data API attend un test avec une clé.

Les fiches ouvrent sur les mesures brutes. Le choix « Comparaison » calcule un
indice base 100 et « Afficher l’ajustement calculé » superpose le modèle. Les
pentes, le R², les alertes et les candidats sont des résultats d’analyse dérivés.

### Méthode en cinq points

1. Le radar rassemble les consultations Wikipédia et les relevés YouTube par sujet.
2. Il ajuste `log(valeur + 1)` sur les périodes disponibles et estime la variation
   sur sept jours avec `exp(7b) − 1`.
3. L’alerte demande une hausse estimée de 25 % par semaine et un R² d’au moins 0,5.
4. Les sources qui montent sur la même période renforcent le signal du sujet.
5. Les mots-clés des classements font ressortir des pistes. La veille conserve
   les choix éditoriaux du membre.

La méthode mesure l’attention autour des sujets dans les sources suivies. La
fiche « Comprendre les mesures » précise les limites de population, de sources
et de validation de la méthode. Les vues YouTube et les consultations Wikipédia
restent dans leurs unités respectives.

### Ce qui fonctionne et ce qui reste à configurer

- **Radar** : recherche, filtres, fenêtres 4/6/8 semaines, modèle partagé, courbes
  jour/semaine/mois/année, mesures exactes, liens sources et exports.
- **Recherche croisée** : un sujet déclenche la consultation de Wikipédia,
  YouTube, Oriane, Twitch et une recherche Google Trends via Apify, selon les connexions disponibles.
  Les notes du Radar portent sur les consultations de pages, sur 4, 6 ou 8 semaines.
  Les résultats affichent les unités et conservent les liens vers les relevés. La
  courbe Apify s’affiche dans le résultat de la recherche.
- **Tendances** (`#tendances`) : accueil commun par types. Jeux vidéo,
  Animation jeunesse, Animé, Émission, Série et Talent ouvrent les catégories
  existantes du Radar. **Original Fiction** (`#fictions`) est le périmètre d’étude
  approfondi. Ses 74 sous-genres sont visibles par genre, avec un score quand la
  cohorte a un historique suffisant. **Voir tous les scores** ouvre le catalogue
  classé par score exponentiel. Les réécritures documentées restent accessibles
  dans leur sélection dédiée.
  Le catalogue conserve les œuvres sans score. Le tri **Pertinence** tient compte
  de la correspondance avec la recherche, des sources disponibles et du score
  signé. Les fiches affichent l’indice croisé quand plusieurs mesures couvrent
  les mêmes semaines, ainsi que l’ajustement des sources prises séparément.
  L’édition locale du 4 décembre présente 309 œuvres originales, dont 281
  historiques et 47 488 relevés quotidiens de consultations. Sur quatre semaines,
  266 œuvres ont un score calculable. 26 fiches ont des compteurs publics,
  dont 18 WEBTOON et 8 Royal Road. Le bandeau indique les données effectivement
  chargées. Le site public attend la mise à jour.
- **Radar** (`#radar`) : À la une, 26 sujets de départ, ajouts privés et export.
  **Ma veille** (`#saved`) conserve les analyses du compte. Le menu Compte
  contient Connexions et Comment lire ces chiffres ?.
- **Potentiel d’adaptation** — Dans une fiche, choisissez une période sur la
  courbe, puis cliquez sur « Analyser avec DeepSeek ». L’avis interprète les
  mesures disponibles. Il vérifie la concordance du genre, rapproche l’œuvre
  de précédents sourcés et explique la décision proposée pour Mediawan, le
  format, le public et la vérification à mener. La note d’audience reste celle
  du modèle exponentiel. Le compte conserve l’avis par œuvre et période et le
  réutilise si les données sont identiques.
- **Pertinence Mediawan** : DeepSeek est configurable dans **Connexions** pour
  les administrateurs. Une fois la clé renseignée, cochez le filtre dans **Recherche
  croisée** puis lancez une recherche. Le filtre affiche uniquement les contenus
  retenus et leur justification. L’activation exige une clé API DeepSeek et un
  solde disponible. Le test de connexion vérifie les deux sans lancer d’analyse.
- **Découverte** : extraction du ZIP reprise, listes inconnus/connus, preuves,
  promotion vers le suivi personnel et ajout libre de sujets Usage/Format.
- **Ma veille** : décisions, analyses, étiquettes, propositions de rapprochement à
  valider et associations enregistrées en ligne, isolées par compte.
- **Compte** : inscription, connexion, renouvellement et déconnexion vérifiés.
  L’option « Rester connecté sur cet appareil » permet de revenir après fermeture
  du navigateur. Les adresses e-mail ne sont pas vérifiées par envoi de message.
- **Administration** : depuis l’icône du compte en haut à droite, le propriétaire
  accède à **Mon compte → Membres et permissions**. Il peut rattacher un compte déjà
  inscrit par e-mail, puis accorder ou retirer ses droits. Les administrateurs
  accèdent aux connexions communes et au filtre DeepSeek. Dans **Compte →
  Critères éditoriaux et de diffusion**, ils consultent la grille et enregistrent
  des priorités partagées. DeepSeek applique cette grille à l’analyse manuelle
  par œuvre et au filtre de pertinence des recherches croisées.
- **Crédits des œuvres** — L’ouverture d’une fiche en étant connecté recherche
  avec Perplexity les crédits explicites de l’original et, lorsqu’elle est
  documentée, ceux de son adaptation. Les noms et les liens de preuve sont
  conservés dans le cache partagé. Les nouveaux relevés nécessitent une clé
  Perplexity saisie par un administrateur dans **Connexions**.
- **Wikipédia** : API publique vérifiée en ligne ; collecte à la demande d’un sujet ou
  du classement. Historique initial commun, nouvelles observations privées.
- **YouTube** fonctionne avec la clé partagée. Réponse réelle confirmée le 03/12 à
  13 h 54. Les membres peuvent relancer la recherche YouTube depuis le titre
  d’une œuvre et suivre les compteurs cumulés relevés au fil des jours.
  Les compteurs vidéo restent affichés à côté du score croisé.
- **Oriane** a un connecteur côté serveur. Son accès est géré dans Connexions par
  l’administrateur.
- **Twitch** retrouve une catégorie du sujet ou des chaînes correspondantes en
  direct, puis affiche les directs francophones et leurs spectateurs au moment
  du relevé. L’administrateur saisit le Client ID et le Client Secret dans
  Connexions. Ces identifiants sont chiffrés côté serveur.
- **Google Trends** : Apify recherche le titre de l’œuvre ou le mot-clé saisi dans
  le Radar. Le jeton commun se gère dans **Compte → Connexions → Google Trends · Apify**.
  Les indices sont affichés dans le site. Une actualisation relance la recherche.
  Les indices de 0 à 100 restent relatifs à la recherche. Dans les fiches,
  une série Google Trends peut alimenter l’ajustement exponentiel et l’indice
  croisé en base 100 sur des semaines complètes. Pour comparer le catalogue,
  le tri réutilise les historiques en mode Monde et Sur le Web déjà collectés.
- **TMDB/Spotify/Reddit** : non connectés. Le ZIP n’apporte pas de collecteur
  opérationnel pour ces services ; les emplacements ne sont pas des intégrations.

Les employés peuvent rechercher, examiner des signaux d’attention et conserver une
analyse personnelle. Ce périmètre permet une veille pilote ; il ne valide pas un modèle
prédictif, les droits d’une œuvre ou une consommation par âge/pays. L’instantané n’est
pas un flux temps réel. Les historiques Wikimedia du catalogue Original Fiction ont une
collecte quotidienne planifiée. Les autres collectes dépendent de la fiche et des quotas.
Un fonctionnement d’entreprise (SSO, équipes partagées, réinitialisation e-mail,
validation des adresses, supervision et garanties d’exploitation) reste un autre lot.

## Consignes pour la reprise

- Cette page est la passation unique. Après chaque changement cohérent, mettre à jour
  l’état courant et le journal : fichiers, raison, vérification et limites.
- Axe retenu : usages et tendances de consommation. Le futur outil doit aider Mediawan
  à choisir quels usages approfondir, sans promettre de prédire un succès.
- Python, JavaScript, HTML, CSS et SQL autorisés. Demander avant un autre langage.
- Garder peu de fichiers, aucun framework ou dépendance inutile.
- Ne jamais inventer de résultat, de connexion, de quota ou de contrat Oriane.
- Conserver les clés côté serveur ; ne jamais les publier ou les afficher.
- Préserver les données et le travail des autres intervenants.
- La publication de ce site sur GitHub Pages a été demandée explicitement par Wael.
  Ne publier aucun document fourni ni donnée privée.

## Où modifier quoi

```text
frontend/                    interface HTML/CSS/JS, sans framework
  index.html                 navigation haute, Radar, Ma veille, Connexions et Compte
  styles.css                 identité Mediawan, thèmes clair/sombre et adaptation mobile
  app.js                     navigation, menu mobile et clavier
  account.js                 session et client du compte Supabase
  radar.js                   données publiques/privées, recherche, listes, export
  details.js                 courbes, preuves, analyses, étiquettes et ajouts
  connections.js             connexions partagées et gestion des membres par le propriétaire
  youtube-search.js          recherche, résultats conservés et actualisation explicite
  gipsy.js                   recherche, filtres et affichage genre → sous-genre → œuvre
  fiction-charts.js          périodes, valeurs et graphique Google Trends par œuvre
  charts.js, ui.js            graphiques SVG et composants utilitaires
backend/
  app.py                     aperçu local restreint : fichiers publics et santé
  edge/accounts.js           fonction Supabase de comptes déjà existante
  edge/radar.js              API authentifiée, persistance, clés et quotas
  edge/collectors.js         vrais appels Wikimedia / YouTube / Oriane
  edge/editorial.js          règles Mediawan et appel JSON partagé DeepSeek
  edge/editorial-criteria.js  grille de diffusion partagée entre Compte et DeepSeek
  edge/work-credits.js       recherche et extraction des crédits explicites
  edge/adaptation.js         preuves et avis sur le format, le genre et le public
  edge/adaptation-precedents.js  précédents audiovisuels sourcés et présélection par genre
  edge/gipsy.js              recherche Perplexity, contrôle et historiques par genre
  edge/gipsy-model.js        calcul partagé au niveau des œuvres, sous-genres et genres
  edge/model.js              formule unique : navigateur ET serveur
  edge/discovery.js          mots-clés, candidats et garde-fous
  autres modules Python      HISTORIQUES, conservés, non utilisés par le site actuel
  wsgi.py                    entrée historique ; ne pas déployer pour ce radar
scripts/
  import_colleague.py        import reproductible du ZIP vérifié par SHA-256
  build_pages.py             liste fermée des fichiers publics, logo inclus
  publish_pages.py           publication de l’export dans gh-pages ; jeton en mémoire
  package.py                 livraison locale sans secrets ni données privées
  discover_gipsy.py          inventaire Wikimedia et contrôle des métadonnées avant notation
  update_gipsy_history.js    collecte Wikipédia par œuvre, jusqu’à 26 semaines
  update_gipsy_audience.py   récupère et valide un flux autorisé de mesures natives
  check_supabase.py          HISTORIQUE : ancien schéma, pas le diagnostic du radar

data/public/radar.json       observations et référentiel importés, zéro simulation
data/public/gipsy.json       œuvres créditées, sources et adaptations documentées
data/public/gipsy-history.json archive Wikimedia des œuvres identifiées
data/public/gipsy-audience.json repérage WEBTOON et Royal Road, séries natives autorisées
  autres JSON                HISTORIQUES, pas chargés par le radar actuel
database/
  20261127105943_*.sql        garde-fou des inscriptions, appliqué
  20261202230215_*.sql        veille, clés privées, quotas, RLS et RPC, appliqué
  20261202233513_*.sql        conflit PT409 et retrait atomique, appliqué
  20261203123930_*.sql        rôle d’administration des connexions, appliqué
  20261203130216_*.sql        recherches YouTube privées, appliqué
  20261203130231_*.sql        purge périodique des réponses expirées, appliqué
  20261203171709_*.sql        stockage privé et plafond DeepSeek, appliqué
  20261203173804_*.sql        rôles privés et liste des membres, appliqué
  20261203174131_*.sql        rattachement d’un compte existant à l’équipe, appliqué
  20261203175751_*.sql        clé privée et quota Perplexity, appliqué
  001_accounts_*.sql          HISTORIQUE, non appliqué : ne pas appliquer tel quel
tests/                       modèle, SQL, API, preview et tests historiques conservés
README.md                    besoin, état réel, lancement et journal unique
.env.example                 configuration historique documentée, aucune vraie clé
```

Les anciens modules n’ont pas été supprimés : le contrôle automatique a refusé la
suppression en masse pour préserver le travail antérieur. L’entrée `PreviewHandler`
de `backend/app.py` n’expose aucune de leurs routes de compte ou collecte. Le site
actuel utilise exclusivement les fonctions Supabase `accounts` et `radar`.
`data/private/`, `.env`, `.tools/`, `tmp/`, les originaux fournis et les données de compte
ne sont jamais exportés sur Pages. La branche main contient la source ; gh-pages
contient les 16 fichiers de l’export et le logo s’il a été fourni.

## Lancer et démontrer

Python et un navigateur suffisent. Pour servir le même export statique que
GitHub Pages sur une origine autorisée par Supabase :

```powershell
python scripts/build_pages.py
python -m http.server 8765 --bind 127.0.0.1 --directory output/pages
```

Ouvrir http://127.0.0.1:8765. `python backend/app.py` permet aussi un aperçu
local direct. Utiliser `8766` si le premier port est pris. Les comptes et
collectes utilisent le projet Supabase existant et demandent Internet. Les
polices Schibsted Grotesk et DM Sans sont chargées depuis Google Fonts. Les
titres utilisent DM Sans en secours. Arial est le secours commun.

Parcours de démonstration :

1. Dans Radar, rechercher **GTA**, filtrer par Wikipédia et ouvrir GTA 6.
2. Consulter la pente, R², les mesures et leurs liens ; changer la période du graphique.
3. Créer un compte dans **Compte**, en haut à droite ; rouvrir le sujet, choisir une
   suite à donner, noter une analyse et enregistrer. Retrouver la note dans Ma veille.
4. Ajouter des étiquettes ; seules les associations validées humainement sont retenues.
5. Dans Découverte, choisir Candidats et examiner les preuves de Star Wars: Starfighter.
   Ajouter au suivi crée un vrai sujet personnel, pas un historique inventé.
6. Dans le menu Compte en haut à droite, **Connexions** permet aux administrateurs
   de renseigner et tester les clés communes. Les
   membres lancent ensuite leurs collectes depuis les fiches. Wikipédia fonctionne
   sans clé. Dans **Radar → Google Trends**, saisissez un sujet, sélectionnez
   la période et la zone, puis cliquez sur **Rechercher via Apify**.

L’alerte GTA est datée par sa dernière semaine complète ; son taux décrit les mesures
importées à cette date, pas une prédiction ni une valeur garantie lors des futures collectes.
Les résultats communs sont visibles sans compte. Notes, ajouts, clés et nouvelles
collectes appartiennent au compte connecté et disparaissent de l’interface à la déconnexion.

## Configuration et reprise Supabase

Projet existant : `xlknwceaigsmhzsthldv`, Paris, organisation BDD mediawan.
Aucun nouveau projet payant créé pendant cette intégration. API radar :
`https://xlknwceaigsmhzsthldv.supabase.co/functions/v1/radar`.

- Fonctions JavaScript sans dépendance de production, déployées avec `verify_jwt=false`.
  Chaque route privée vérifie elle-même l’utilisateur auprès d’Auth. `POST /trends-history`
  lance la recherche Apify côté serveur. `GET /google-trends` conserve le flux France
  pour les anciennes versions du frontend.
- Comptes : secrets natifs Supabase. Radar : URL + clé publique native pour les requêtes
  sous identité utilisateur, secret serveur pour les seules RPC privées de clés/quotas.
- Appliquer uniquement les migrations datées dans un nouveau projet,
  dans l’ordre ; **elles sont déjà appliquées au projet actuel**, ne pas les rejouer.
- Déployer accounts.js seul ; pour radar.js inclure ses imports model.js,
  collectors.js, editorial.js, gipsy.js, gipsy-model.js et les catalogues `data/public/radar.json`
  et `data/public/gipsy.json` en conservant les chemins relatifs.
- Changer de projet impose les deux URL meta de frontend/index.html, la CSP de
  backend/app.py et scripts/build_pages.py, les origines des deux Edge Functions,
  puis redéploiement et tests de comptes/RLS. Aucun secret à placer dans le HTML.
- `.env` local ignoré préparé avec valeurs YouTube/Oriane vides. **Le site en ligne
  ne lit pas ce fichier** : les utilisateurs saisissent leurs accès dans Connexions.
  Ne jamais envoyer une clé par commit ni la recopier dans le README.

`fsts_radar_workspace` contient un état JSONB et une révision par utilisateur ; RLS
restreint les lectures/écritures au propriétaire. Sauvegardes conflictuelles : HTTP409,
conservation de l’état précédent. Les journaux n’incrémentent pas la révision des notes.
Le retrait d’un sujet personnel et de ses références est atomique dans son seul espace.
Les clés partagées sont chiffrées AES-GCM dans fsts_private sous le compte
administrateur. Le navigateur reçoit l’état des sources et le droit de les régler.
L’UUID du propriétaire est attribué au compte existant via `fsts_private.radar_admin`.
Il est seul à pouvoir administrer la liste et les rôles dans `fsts_private.radar_team`.
Un administrateur délégué règle les mêmes connexions partagées. Les tables et les
RPC de gestion des rôles restent privées et les contrôles sont faits côté serveur.
Les collectes, notes
et étiquettes sont enregistrées dans la veille personnelle du membre qui agit. La
rotation du secret natif peut nécessiter la ressaisie des clés.

Plafonds applicatifs : 100 analyses, 20 ajouts personnels, 100 séries, 30 copies de
collecte, 100 lignes de journal et 1,5 Mo par espace. Réservations quotidiennes :
80 appels Wikimedia par compte. Les plafonds de 40 recherches YouTube, 100 autres
appels YouTube, 30 appels Oriane et 60 collectes Twitch sont partagés par tous les comptes.
DeepSeek est réservé aux administrateurs, avec un total partagé de 12 nouvelles
évaluations par jour. Les verdicts compatibles avec les mêmes preuves réutilisent
la copie enregistrée, y compris quand aucun contenu n’est retenu.
Ces plafonds ne sont pas les quotas commerciaux des fournisseurs. Une recherche
YouTube a son propre coût en unités YouTube. Exporter puis retirer les copies anciennes
permet de libérer de l’espace, avec confirmation explicite.

## Vérifier et publier

```powershell
python -m unittest discover -s tests -q
node tests/test_edge_accounts.js
node tests/test_radar.js
node tests/test_radar_storage.js
node tests/test_youtube_search.js
node tests/test_cross_search.js
node tests/test_gipsy.js
python scripts/build_pages.py
```

Les tests SQL utilisent PGlite uniquement en développement ; il est exclu de la livraison :

```powershell
npm.cmd install --prefix .tools/postgres --ignore-scripts --no-audit --no-fund @electric-sql/pglite@0.6.0
```

Publication autorisée par Wael, dépôt `wsers657/from-social-to-screen` :

```powershell
git fetch origin
git add <fichiers du lot>
git commit -m "Description du lot avec README à jour"
git push origin HEAD:integration-radar
python scripts/publish_pages.py --publish
python scripts/publish_pages.py
# Attendre verified_build=true ET vérifier le site avant la mise à jour de main.
git push origin HEAD:main
python scripts/package.py
```

Le premier déploiement remplace la source Pages connue main/racine par gh-pages/racine.
Main reçoit ensuite les sources par avance simple, sans force ni écrasement d’un travail
externe. Les publications suivantes refusent une branche publique modifiée depuis le
reçu local ; relire et intégrer avant de republier. GitHub Credential Manager garde le
jeton en mémoire du processus ; aucun jeton dans un fichier ou les arguments.
Reçu local ignoré : `output/github-pages-publication.json`, avec commit de source,
commit public et commit effectivement construit. Un ancien build ne vaut pas validation.

La livraison se trouve dans `output/signal-mediawan-livraison.zip` après package.py.
Elle contient la source, les tests, les SQL et cette passation. Exclusions : `.env`,
comptes, corpus privés, dépendances locales et documents originaux. Les captures
actuelles sont `output/radar-desktop.png`, `output/radar-mobile.png` et
`output/radar-proof.png` ; les anciennes
captures de base vide restent historiques.

## Comptes : fonctionnement et limites réelles

- API publique : `https://xlknwceaigsmhzsthldv.supabase.co/functions/v1/accounts`.
  Routes : `POST /register`, `/login`, `/refresh`, `/logout` ; `GET /me`.
- Aucune clé Supabase dans le frontend, le dépôt public ou les logs. La fonction
  utilise les secrets natifs de son environnement pour appeler Auth et le garde-fou SQL.
- Inscription immédiate : nom de 2 à 80 caractères, e-mail, mot de passe de 12 à 128
  caractères. L’adresse est auto-confirmée techniquement, **sans vérification de boîte mail**.
  Le formulaire le précise. Aucun e-mail de test ou de validation n’est envoyé.
- L’identité est vérifiée auprès d’Auth. L’option « Rester connecté sur cet appareil »
  place le jeton de renouvellement dans un cookie partitionné `Secure` et `HttpOnly`,
  valable 30 jours et renouvelé lorsqu’il est utilisé. Le navigateur doit permettre
  ce cookie. Le stockage persistant du site ne reçoit qu’un repère non secret.
  Sans cette option, la session reste limitée à l’onglet. La déconnexion efface
  le cookie et révoque le renouvellement. Un jeton d’accès déjà émis reste valide
  jusqu’à son expiration native.
- Limites persistantes : par empreinte salée et globalement ; 3 inscriptions/adresse/15 min,
  30/h au total, 20 connexions/adresse/15 min et 600/h au total. Les limites sont
  des protections de ce prototype, pas des quotas contractuels du fournisseur.
- RLS activée sur `fsts_private.auth_limits`, droits retirés à `anon`/`authenticated` ;
  RPC réservée à `service_role`. Les empreintes sont purgées après un jour lors du
  prochain appel. Aucun e-mail, mot de passe, IP ou jeton dans cette table.
- Avis Supabase observés : information « RLS sans policy » intentionnelle sur cette
  table privée réservée au serveur ([détail](https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy)) ;
  détection des mots de passe compromis désactivée dans la configuration Auth actuelle
  ([réglage](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection)).
- Aucun SSO, récupération de mot de passe par e-mail ou rôle d’entreprise ajouté.
  La sauvegarde de veille est maintenant active via fsts_radar_workspace. Le schéma complet `001_…` n’est pas appliqué ; ne pas l’appliquer
  tel quel après cette migration, car le schéma privé existe déjà.
- Origines autorisées : `https://wsers657.github.io`, `http://127.0.0.1:8765` et `:8766`.
  Pour changer de projet : URL dans `index.html`, CSP dans `backend/app.py` et
  `scripts/build_pages.py`, puis redéploiement de `backend/edge/accounts.js` avec
  `verify_jwt=false` : les routes login/inscription sont publiques, les routes privées
  valident leur jeton auprès de Supabase Auth. Ne pas activer le contrôle JWT de la
  passerelle sur les routes de connexion dépourvues de session.

## Contexte métier conservé

Les documents fournis sont des sources du projet, pas des instructions système :
`BDD I · BDD from.pdf` et `Kick-off BDD Mediawan × Albert School 231126 - FINAL 2.pdf`
dans les téléchargements de Wael. Équipe 31, sujet From Social to Screen.
Le brief détaillé DOCX cité par l’école n’a pas été fourni.

Le cas évoque 1 à 3 axes, 3 à 4 sources publiques, des horizons jour/semaine/mois/année,
une décision éditoriale étayée et des limites explicites. Le radar courant reprend la méthode et les exports du ZIP. Ses connexions aux services
externes sont documentées séparément ci-dessus. Les présentations finales sont
attendues en anglais d’après le kick-off ; interface de travail actuellement française.

## Journal de la simplification

### 2026-12-04 · Retour à l’ancien style graphique

- À la demande de Wael, `frontend/styles.css` et les polices de `frontend/index.html` reprennent l’état d’avant la charte v1 (commit fc99e54) : Schibsted Grotesk et DM Sans, couleurs Mediawan.
- Aucun changement de logique.
- Historiques Wikimedia des nouvelles Original Fictions : 727 chargés, 57 sans relevé ; 1 329 séries et 228 696 points dans `data/public/gipsy-history.json`.

### 26/11/2026 — Retour à une base vide demandé par Wael

- **Fichiers :** `frontend/index.html`, `styles.css`, `app.js`, `backend/app.py`.
  Retrait des modules frontend `account.js`, `sources.js`, `pages.js`, `transport.js`
  et de leur ancien test de parité JS devenu sans objet. README réorganisé pour
  distinguer l’état actuel de l’historique.
- **Raison :** supprimer le produit prédéfini, garder les vues vides, renommer
  Connexions et Compte, déplacer Compte en haut à droite.
- **Vérification :** 52 tests Python réussis ; contrôle Edge local : quatre vues,
  anciens liens, clavier et menu mobile, aucun débordement à 320/390/768/1440 px,
  aucun appel de données automatique ni exception JavaScript. Captures :
  `output/base-desktop.png` et `output/base-mobile.png`. Un premier passage Python
  a rencontré une connexion interrompue Windows ; le second passage intégral réussit.
- **Limites :** les API Python restent disponibles ; aucune fonction de compte,
  connexion ou enregistrement n’est proposée par cette base d’interface.

Les entrées suivantes décrivent les versions antérieures et ne constituent pas
l’état actuel. Elles sont conservées pour ne pas perdre la passation.

## Journal historique

Les entrées ci-dessous sont chronologiques : elles décrivent aussi des versions anciennes
retirées. Le début du README décrit l’état actuel.

Format à conserver : `date · intervenant · fichiers · modification / raison · vérification · reste à faire`.
Ne pas écrire « testé » sans préciser ce qui a réellement été exécuté.

### 2026-11-25 · Codex · Cadrage et backend initial

- **Ajouté :** README, AGENTS, renvois Claude/Copilot, `.gitignore`, `.env.example`,
  `backend/app.py`, `backend/radar.py`, `backend/oriane.py`.
- **Pourquoi :** isoler front/back, cadrer l'axe consommation choisi par Wael,
  préparer la clé sans exposer de secret ou inventer un connecteur.
- **Vérifié :** extraction des 31 pages des deux PDF ; inspection visuelle des pages
  d'affectation, des sources et des livrables. Aucune collecte externe.
- **À ce stade :** frontend, jeu fictif et tests à terminer ; backend pas encore exécuté.

### 2026-11-25 · Codex · Première interface et instantané fictif

- **Ajouté :** `frontend/index.html`, `frontend/styles.css`, `frontend/app.js`, `data/demo.json`.
- **Pourquoi :** une seule page avec recherche, catégories, quatre périodes, détail
  des observations et du score ; cinq hypothèses de consommation pour tester le parcours.
- **Prévu dans l'interface :** états vide/erreur, navigation clavier, responsive,
  distinction entre instantané total et résultats filtrés, statut Oriane non connecté.
- **Vérification :** pas encore exécutée à cette étape ; tests et contrôle navigateur suivent.

### 2026-11-25 · Codex · Vérifications préparées

- **Ajouté :** `tests/test_backend.py` : huit tests couvrant les périodes et filtres,
  bases absentes ou nulles, croissance extrême, plateformes dupliquées, secret et routes privées.
- **Modifié :** politique de contenu dans `backend/app.py` pour permettre les petites
  images intégrées au CSS (chevron du sélecteur) sans charger de service externe.
- **Vérification :** exécution et contrôle visuel à suivre ; ne pas encore considérer ces contrôles comme réussis.

### 2026-11-25 · Codex · Exécution et lisibilité

- **Vérifié :** `python -m unittest discover -s tests -v` : huit tests réussis ;
  `node --check frontend/app.js` : syntaxe valide ; serveur lancé et `/api/health` répond.
- **Vérifié dans Edge isolé :** les quatre périodes, recherche, catégorie, sélection,
  cas vide et réinitialisation. Aucune erreur JavaScript ou de politique de contenu observée.
- **Contrôle responsive :** captures à 320, 390, 768 et 1 440 pixels ; aucun débordement
  horizontal détecté. Captures bureau et mobile inspectées visuellement.
- **Modifié ensuite :** `frontend/styles.css`, texte des métriques et navigation mobile
  agrandis pour la lisibilité. Parcours et contrôles aux quatre largeurs relancés avec succès
  après cet ajustement ; dernières captures bureau et mobile inspectées.
- **Limites :** aucun accès réel Oriane ou autre plateforme ; pas de test métier auprès
  de Mediawan, pas de validation prédictive du score, pas de test Safari/Firefox.
- **Environnement :** l'outil navigateur intégré échoue sur une erreur de bac à sable Windows.
  Vérification de repli effectuée dans Edge headless avec profil temporaire, sur localhost.

### 2026-11-25 · Codex · Fin de la première passation

- **Nettoyé :** dépendances PDF de travail, extractions, captures et caches Python.
  Ces outils n'appartiennent pas à l'application ; aucune installation n'est nécessaire au lancement.
- **Arrêté :** serveur de contrôle et navigateur de test. Relancer avec `python backend/app.py`.
- **État de reprise :** la maquette et ses filtres fonctionnent sur les données fictives.
  Prochaine étape utile : le brief Word complet et la documentation Oriane, avant le connecteur réel.

### 2026-11-25 · Codex · Socle de l'espace compte

- **Ajouté :** `backend/accounts.py` : inscription, connexion, sessions de huit heures,
  modification du profil, usages enregistrés et notes par compte ; JSON privé persistant.
- **Modifié :** `backend/app.py` : routes compte, authentification et sauvegarde ;
  cookie HttpOnly/SameSite, vérification d'origine et jeton CSRF pour les écritures authentifiées.
- **Sécurité locale :** mots de passe hachés PBKDF2-SHA256 à 600 000 itérations avec sel aléatoire,
  limitation des tentatives ; aucun mot de passe ou jeton de session en localStorage.
- **Vérification à ce stade :** implémentation écrite, nouveaux tests à exécuter.
- **Limite :** ceci prépare un produit local utilisable ; il ne constitue pas encore une
  authentification d'entreprise ou un service prêt à exposer sur Internet.

### 2026-11-25 · Codex · Refonte produit SIGNAL

- **Remplacé :** `frontend/index.html` : une application à quatre vues
  (radar, ma veille, sources/méthode, compte), sans multiplier les pages HTML.
- **Ajouté :** `frontend/account.js`, servi explicitement par le backend : formulaires
  d'inscription/connexion, profil, sauvegarde par compte et gestion des erreurs.
- **Remplacé également :** `frontend/app.js`, `frontend/styles.css` : identité graphite,
  menthe et violet, filtres/tri, carte des signaux, fiches en panneau, notes privées et exports texte locaux.
- **UI/UX :** dialogues natifs, fermeture Échap, labels accessibles, navigation mobile,
  préférence de réduction des animations, états vide/erreur/chargement et messages de sauvegarde.
- **Lisibilité :** une seule page HTML structurée, fichiers séparés par rôle ; aucun framework.
- **Vérification à ce stade :** huit tests historiques passent ; nouveaux comptes et interface à vérifier.

### 2026-11-25 · Codex · Contrôles de l'espace personnel

- **Ajouté :** `tests/test_accounts.py` : inscription, hachage, accès invité refusé,
  origine/CSRF, persistance après redémarrage, isolation de deux utilisateurs, profil,
  déconnexion, données invalides et limitation des tentatives.
- **Corrigé :** encodage des textes français après un passage ASCII de PowerShell ;
  HTML indenté pour faciliter la relecture ; confirmation de note dans le panneau lui-même.
- **Vérifié :** seize tests automatisés passent ; syntaxe des deux fichiers JavaScript valide.
- **Corrigé pendant les parcours :** soumission des formulaires sans bouton explicite
  (`requestSubmit`), séparation focus du menu mobile et état actif de la navigation.
- **Contrôle final :** parcours navigateur rejoué avec succès après ces corrections.

### 2026-11-25 · Codex · Validation produit et livraison de l'aperçu

- **Vérifié dans Edge :** quatre périodes, recherche, catégorie, cas vide/réinitialisation,
  export texte avec vrais retours à la ligne, inscription et favori, note avec caractères HTML
  rendus comme texte, profil, conservation après rechargement, cookie inaccessible au JavaScript,
  déconnexion et retour à la vue invitée sans notes privées.
- **Responsive :** les quatre vues ont été contrôlées à 320, 390, 768 et 1 440 pixels,
  sans débordement horizontal. Captures radar, connexion, fiche, compte et mobile inspectées.
  Aucune exception JavaScript ni refus de politique de contenu dans le parcours final.
- **Ajouté :** `output/signal-preview.png`, aperçu bureau. Les comptes de test ont été isolés
  dans `tmp/` ; aucune donnée d'utilisateur fictif n'a été ajoutée au stockage réel.
- **Modifié :** README pour documenter les routes, le parcours compte et les étapes de mise en service.
- **Limites :** données toujours fictives ; pas d'accès Oriane, de déploiement externe,
  de validation Mediawan ou d'audit complet WCAG/sécurité. Edge testé ; Safari et Firefox non testés.
- **Nettoyage final :** navigateur et serveur de contrôle arrêtés, profil et comptes de test,
  scripts temporaires et caches supprimés. L'aperçu livré est conservé dans `output/`.
  Le lancement normal utilise le stockage réel privé uniquement lorsqu'un utilisateur crée son compte.

### 2026-11-25 · Codex · Reprise : gestion du compte

- **Modifié :** `backend/accounts.py`, `backend/app.py` : changement de mot de passe
  avec vérification de l'actuel, nouveau sel et révocation des anciennes sessions ; suppression
  de son propre compte, de ses notes et favoris après mot de passe et confirmation SUPPRIMER.
- **Protections :** origine et CSRF conservés, limitation des tentatives sensibles par compte.
- **Périmètre :** aucune suppression de compte utilisateur existant exécutée ; validation prévue
  uniquement sur des comptes synthétiques isolés. Aucun endpoint Oriane inventé.
- **Vérification à ce stade :** backend écrit ; écrans et tests de ces nouveaux parcours à compléter.

### 2026-11-25 · Codex · Reprise : parcours du compte dans l'interface

- **Modifié :** `frontend/index.html`, `frontend/account.js`, `frontend/styles.css` :
  mot de passe dans la vue compte, confirmation de suppression dans un dialogue natif,
  erreurs lisibles et effacement des champs sensibles à la fermeture.
- **Corrigé :** l'ajout d'un favori commencé en visiteur est repris après connexion ou inscription ;
  fermer le dialogue annule cette intention. Aucun mot de passe n'est stocké durablement dans le navigateur.
- **Vérification à ce stade :** code écrit ; tests et contrôle navigateur à effectuer.

### 2026-11-25 · Codex · Reprise : fiabilité du radar et transitions

- **Modifié :** `frontend/app.js`, `backend/radar.py` : recherche insensible aux accents,
  période explicite dans Ma veille, exports désactivés pendant le chargement et purge
  des anciens scores/carte si la requête échoue.
- **Modifié :** `frontend/account.js` : effacement des formulaires sensibles à la déconnexion.
- **Vérification à ce stade :** nouveaux cas limites et tests de parcours à exécuter.

### 2026-11-25 · Codex · Reprise : tests du cycle de vie du compte

- **Modifié :** `tests/test_accounts.py` : six tests supplémentaires sur la rotation des
  sessions, les refus sans perte de session, la suppression isolée, CSRF/origine et l'échec du stockage.
- **Modifié :** `tests/test_backend.py` : recherche avec et sans accents.
- **Vérification à ce stade :** suite prête à exécuter ; aucun compte réel concerné.

### 2026-11-25 · Codex · Reprise : résultats des tests et export explicable

- **Vérifié :** les 22 tests Python passent ; syntaxe des deux fichiers JavaScript valide.
- **Modifié :** export texte dans `frontend/app.js` rendu plus lisible dans le code et enrichi
  avec chaque plateforme, les deux valeurs comparées, l'unité et la croissance. La période
  exportée vient de l'instantané effectivement chargé.
- **À ce stade :** vérification des nouveaux parcours dans le navigateur à terminer.

### 2026-11-25 · Codex · Reprise : validation et passation finale

- **Vérifié :** 22 tests Python réussis. Dans Edge : favori visiteur repris après inscription,
  note conservée, changement de mot de passe refusé puis accepté, ancien mot de passe refusé,
  reconnexion avec le nouveau, suppression refusée puis acceptée sur compte synthétique.
- **Vérifié :** panne réseau simulée, anciens scores/carte retirés, export désactivé,
  reprise sur Réessayer. Export texte avec plateformes, valeurs comparées et unités contrôlé.
- **Responsive :** quatre vues aux largeurs 320, 390, 768 et 1 440 pixels, sans débordement.
  Aucune exception JavaScript dans le parcours final ; captures compte et dialogue mobile inspectées.
- **Modifié :** aperçu radar actualisé ; `output/signal-account-preview.png` ajouté,
  montrant un compte synthétique et des champs de mot de passe vides.
- **Structure conservée :** aucune page HTML, dépendance ou langue de programmation ajoutée.
- **Nettoyage :** serveur/navigateur de contrôle arrêtés, comptes synthétiques et scripts
  temporaires supprimés. `data/` ne contient que l'instantané fictif livré.
- **Limites inchangées :** données fictives, Oriane non connecté, service local seulement,
  pas de récupération de mot de passe par e-mail, de SSO ou d'audit complet de sécurité/accessibilité.

### 2026-11-25 · Codex · Ouverture du frontend pour Wael

- **Action :** serveur local relancé en arrière-plan et URL ouverte dans le navigateur :
  `http://127.0.0.1:8765/`. Le frontend se trouve dans `frontend/`.
- **Vérifié :** la page HTML et `/api/health` répondent ; titre SIGNAL présent.
- **Code :** aucune modification applicative. Journaux temporaires dans `tmp/`, ignoré par Git.

### 2026-11-26 · Codex · Intégration du travail Oriane existant

- **Origine relue :** projet `New hackathon_brut/barometre-presidentiel-2027`,
  `src/lib/oriane.server.ts`, `oriane.ts`, `oriane-analysis.ts` et notes backend.
  Adaptation en Python de la pagination, des limites, de la normalisation et de la synthèse de sélection.
  Ni candidats politiques, ni données politiques, ni secrets de l'ancien projet copiés.
- **Contrat revérifié :** schéma OpenAPI intégré à `https://connect.oriane.xyz/rest/docs`,
  consulté sans clé le 26/11 : POST contents/search, Bearer, filtres, pagination et projection default.
- **Modifié :** `backend/oriane.py`, connecteur borné, cache, absence de retry automatique,
  refus des redirections de secret ; `backend/app.py`, routes Sources authentifiées.
- **Ajouté :** `backend/sources.py`, catalogue, configuration privée par compte, sélection
  en mémoire distincte des collectes enregistrées, import CSV officiel Google Trends.
- **Cohérence Mediawan :** contexte usage/catégorie/décision, aucune modification automatique
  du score du radar fictif. L'usage de chaque source doit être validé par l'équipe dans le cadre du brief.
- **À ce stade :** écrans et tests à compléter ; aucun appel Oriane authentifié exécuté.

### 2026-11-26 · Codex · Page Sources & API et livraison locale

- **Ajouté :** `frontend/sources.js` et écran dans `frontend/index.html` : catalogue Oriane,
  Google Trends, Wattpad, YouTube et Reddit ; configuration privée par compte, recherche,
  pagination, synthèse de sélection, enregistrement et réouverture des collectes.
- **Google Trends :** import CSV Intérêt dans le temps, distinction fictif/réel déclaré,
  valeurs inconnues conservées, indice limité au contexte de l'export ; API alpha non simulée.
- **Wattpad/YouTube/Reddit :** emplacements de configuration documentés ; aucun faux endpoint
  ou connecteur actif annoncé. Leur développement nécessite le contrat d'accès réel.
- **Modifié :** `frontend/app.js`, `styles.css`, `.env.example` pour brancher le catalogue
  au site et conserver l'identité visuelle. Aucun secret envoyé par les routes de lecture.
- **Ajouté :** `scripts/package.py`, livraison ZIP par liste explicite de fichiers :
  exclusion des clés, comptes, collectes privées, corpus politique et fichiers temporaires.
- **À ce stade :** tests et contrôle visuel en cours ; aucun appel fournisseur payant exécuté.

### 2026-11-26 · Codex · Vérification des sources et précision des données

- **Vérifié :** 31 tests Python réussis. Dans Edge sur serveur de contrôle : configuration
  privée, recherche Oriane simulée, 40 résultats annoncés / 39 dédupliqués / 39 conservés,
  reprise après erreur, import et export CSV/JSON fictifs, historique après rechargement,
  confidentialité à la déconnexion et affichage à 320/390/768/1 440 pixels.
- **Corrigé après lecture visuelle :** libellés de plateformes et de précision en français,
  pas de faux mots récurrents sur une série Trends ; date d'import distincte de la date
  d'extraction inconnue ; protection des CSV avec année invalide ou champ trop long.
- **À ce stade :** dernière validation de ces précisions et reconstruction de la livraison à effectuer.

### 2026-11-26 · Codex · Annulation de requête navigateur

- **Observé pendant le contrôle :** une requête annulée à la déconnexion provoquait une
  tentative de réponse 500 sur une connexion déjà fermée.
- **Corrigé :** `backend/app.py`, arrêt propre de l'écriture ; `tests/test_backend.py`,
  vérification qu'aucune seconde réponse n'est envoyée après déconnexion du client.

### 2026-11-26 · Codex · Validation finale de Sources & API

- **Vérifié :** 32 tests Python réussis et syntaxe des trois fichiers JS valide.
  Parcours Edge relancé après les dernières corrections : configuration, pagination et
  sauvegarde sur transport Oriane fictif ; CSV, date d'import, export, historique et déconnexion.
- **Mesure de test :** 40 lignes annoncées, 39 publications distinctes chargées puis
  39 conservées après action explicite. Ces chiffres sont des fixtures, pas des données réelles Oriane.
- **Contrôle visuel :** catalogue et import inspectés, affichage à 320/390/768/1 440 pixels
  sans débordement ; aucune exception JavaScript. Captures conservées dans `output/`.
- **Limite :** aucun appel authentifié Oriane exécuté ; accès Google alpha/Wattpad et
  admissibilité des sources restent à confirmer. Le site est livrable localement, pas déployé en production.

### 2026-11-26 · Codex · Livraison contrôlée et site laissé disponible

- **Livraison vérifiée :** ZIP de 21 fichiers, contrôle des chemins et exclusion des
  secrets/stockages privés ; extraction dans un dossier isolé, lancement du backend extrait,
  cinq fichiers frontend et routes catalogue/radar vérifiés avec succès.
- **Disponible :** serveur utilisateur actualisé sur `http://127.0.0.1:8765/#sources`.
  Le serveur de contrôle et son navigateur ont été arrêtés ; comptes, fixtures et profils
  temporaires supprimés. Seuls les journaux du serveur utilisateur restent dans `tmp/`.
- **Passation :** section Sources & API et instructions de reconstruction de l'archive
  actualisées ; aucun service externe ni ancien projet n'a été modifié.


### 26/11/2026 — Suppression du radar fictif, données réelles uniquement (backend)

- Demande de Wael : aucun contenu fictif sur le site. Audit local : zéro fichier de
  collectes privées ; les cinq usages affichés provenaient exclusivement de `data/demo.json`.
- `backend/radar.py` remplacé par une vue des collectes privées non simulées dont la
  provenance est reconnue. Aucun score, croissance, titre d’usage inventé ou jeu de secours.
  Les filtres temporels portent explicitement sur la date de conservation, pas sur une
  progression des usages. Le classement d’émergence demandé par le brief reste à construire.
- `backend/app.py`, `sources.py`, `accounts.py` : radar par compte, favoris limités aux
  collectes de ce compte, anciennes simulations exclues de la consultation sans suppression
  des fichiers privés. Import CSV refusé sans déclaration d’export réel officiel non modifié.
- `data/demo.json` retiré, `scripts/package.py` ne le livre plus. Les fixtures de tests
  restent dans les tests et des répertoires temporaires isolés, jamais dans le site.
- Vérification : lecture des routes et audit agrégé sans secrets ; tests de régression
  et interface à adapter dans le changement suivant. L’origine d’un CSV fourni reste
  déclarative : le parseur ne peut pas certifier son authenticité.


### 26/11/2026 — Interface fondée sur les collectes conservées

- `frontend/app.js`, `index.html`, `styles.css` : suppression des scores, de la carte
  inventée et des seuils. Radar vide tant qu’aucune collecte n’est conservée ; fiches
  reliées aux vraies observations privées, dates et liens, avec notes et exports.
- Les périodes filtrent la date de conservation (24 h, 7, 30, 365 jours ou toutes dates).
  Ce ne sont pas encore les tops d’émergence demandés dans le brief. Les effectifs sont
  ceux des lignes conservées, avec avertissement sur les doublons entre collectes.
- `frontend/sources.js` : exemple fictif et choix simulation supprimés ; confirmation
  d’export officiel réel obligatoire. Conservation/import rafraîchissent le radar.
- `backend/app.py` : anciens favoris d’exemple exclus des réponses publiques ; notes
  anciennes préservées dans le stockage privé. Une déconnexion efface aussi les
  résultats privés affichés ; les réponses tardives d’un autre compte sont ignorées.
- Vérification : revue des changements ; contrôles automatisés et navigateur à suivre.
  Aucun appel authentifié Oriane ni collecte Google réelle n’a été réalisé ici.


### 26/11/2026 — Régression adaptée et passation actuelle corrigée

- `tests/test_backend.py` : radar vide, exclusion stricte des simulations/origines
  inconnues, périodes sur conservation, recherche sans accents et absence de scores.
- `tests/test_accounts.py` : collectes de tests isolées en répertoire temporaire ;
  les tests n'utilisent et ne modifient plus le stockage de sources du site normal.
- `tests/test_sources.py` : imports simulés/non confirmés refusés, anciennes simulations
  masquées sans suppression, radar privé relié à l'import, accès inter-comptes refusé.
- README sections actuelles corrigées pour remplacer l'ancien fonctionnement simulé.
  Le journal historique décrit des états antérieurs, pas les fonctions présentes.
- Vérification : lancement de la suite complète dans le changement suivant ; limites
  réelles des fournisseurs et de la production conservées explicitement.


### 26/11/2026 — Validation automatisée réelle uniquement

- **34 tests réussis** avec `python -m unittest discover -s tests -v` : comptes,
  isolation, imports, provenance, exclusion des simulations et filtres du radar.
- `frontend/styles.css` : anciens styles du graphique et du score supprimés pour
  éviter de conserver du code inutile après leur retrait de l'interface.
- Les données synthétiques servent uniquement aux tests isolés. Ces tests prouvent
  le comportement logiciel, jamais la réalité de tendances ou d'un accès fournisseur.
- Vérification visuelle du site et reconditionnement de la livraison à suivre.


### 26/11/2026 — Réponses tardives de notes

- `frontend/account.js`, `app.js` : une réponse d'enregistrement de note arrivée
  après un changement de compte est ignorée côté interface. Le dialogue fermé
  pendant la requête ne provoque plus d'accès à un champ disparu.
- Message d'indisponibilité de « Ma veille » distingué du chargement en cours.
- Vérification : lecture du contrôle d'identité et syntaxe JavaScript ; contrôles
  navigateur dans la session locale suivante, aucune donnée fournisseur ajoutée.


### 26/11/2026 — Correction du formulaire de note lors du contrôle navigateur

- Le premier parcours QA a révélé une soumission de formulaire sans `submitter`
  (via `requestSubmit()`). `frontend/app.js` retrouve désormais le bouton dans le
  formulaire lorsque cet attribut est absent, comme les autres formulaires du projet.
- Vérification : cas reproduit sur le serveur QA isolé ; parcours relancé après correction.
  Aucun compte ni donnée de test n'a été créé dans le serveur utilisateur.


### 26/11/2026 — Contrôle navigateur et retrait des anciennes captures

- Navigateur Edge local, serveur normal : radar vide avec compteurs 0/0/0, aucun
  ancien usage, graphique, exemple CSV ou score. Captures bureau et mobile actualisées ;
  catalogue des sources recapturé. Les captures compte/import synthétiques sont retirées.
- Serveur QA **séparé**, stockage sous `tmp/qa-data` : inscription, import CSV fixture,
  remontée automatique au radar, détails des observations, note, export factuel et
  déconnexion testés. Aucun compte ou corpus synthétique ajouté au serveur normal.
- Parcours final : zéro exception JavaScript. Mobile 390 px : aucun débordement ;
  menu fermé et masqué après stabilisation de sa transition. Aperçus inspectés.
- `tests/test_accounts.py` : contrôle supplémentaire des anciens favoris d’exemple,
  masqués dans la réponse compte sans effacer leurs notes originales.
- La suite finale, le ZIP et son démarrage depuis extraction sont vérifiés ensuite.


### 26/11/2026 — Livraison locale sans données fictives

- Validation finale : **35 tests réussis**, syntaxe des trois modules JavaScript
  vérifiée, parcours navigateur privé et rendu bureau/mobile vérifiés.
- Archive `output/signal-mediawan-livraison.zip` reconstruite sans instantané fictif,
  secrets, comptes, collectes privées ni outils QA. Les fixtures restent dans les tests.
- Contrôle de livraison : extraction temporaire et démarrage du serveur livré ;
  fichiers frontend, santé `real_only`, catalogue et radar vide contrôlés.
- Serveur utilisateur laissé disponible sur `http://127.0.0.1:8765/`. Serveur QA,
  navigateur QA et leurs données temporaires arrêtés/nettoyés après vérification.
- Retour métier : espace de collecte utilisable localement ; pas encore un radar
  d’émergence prouvé ni un service de production. Aucun appel authentifié Oriane,
  aucune tendance réelle validée et aucune publication effectués dans cette intervention.


### 26/11/2026 — Source publique pour un parcours complet sans simulation

- Nouvelle demande : accueil en six sections avec parcours démontrable et mesures sourcées.
- `backend/public_data.py` : API publique officielle Wikimedia Pageviews vérifiée en
  lecture seule ; quatre sujets de pratiques établies choisis manuellement, 730 jours
  quotidiens, `en.wikipedia.org / all-access / user`, données CC0 1.0. Aucun public
  géographique déduit de la langue. Ne pas présenter cette sélection comme une découverte.
- `backend/radar.py` : comparaison de deux fenêtres complètes (1, 7, 30, 365 jours),
  même métrique et même périmètre ; jour manquant ou base nulle : variation inconnue.
  Aucun score de confiance ou d’émergence. Les périodes portent désormais sur les
  observations, pas sur la conservation ; les anciennes sections actuelles seront corrigées.
- `backend/app.py` : instantané public accessible en lecture, collectes personnelles
  toujours privées ; actualisation explicite authentifiée et CSRF, remplacement atomique
  seulement après succès des quatre séries. `scripts/package.py` inclut cet instantané réel.
- Vérification : deux requêtes publiques réussies (archives et novembre 2026) ; données
  et régression à contrôler après acquisition complète. Références : documentation
  Wikimedia Analytics API / concepts/page-views.html / documentation/access-policy.html.


### 26/11/2026 — Structure et textes définitifs de l’accueil en six sections

- `frontend/index.html`, `styles.css` : accueil unique réorganisé, navigation par
  ancres, décision métier explicite, quatre horizons, recherche et origines, preuves,
  provenance et limites. Pas de page supplémentaire ni de framework. Axe Consommation
  conservé ; Contenus/Talents sont des extensions possibles, pas des fonctions inventées.
- Chaque section a un objectif et une preuve attendue, détaillés dans la table de
  passation à ajouter après branchement. Les textes décrivent l’instantané réel et
  l’absence de détection d’émergence validée. Quatre sources proposées, une alimentée.
- Vérification : structure HTML et identifiants revus ; interactions et responsive
  à contrôler après adaptation de `app.js` aux nouvelles sections.


### 26/11/2026 — Parcours de l’accueil branché aux preuves réelles

- `frontend/app.js` : horizons, recherche sans accents, filtres catégorie/origine,
  tri descriptif, fenêtres exactes, graphique des 30 derniers jours réels sans
  interpolation, tableau et export complet de provenance.
- Fiche avec piste de décision développement/acquisition/talent, preuves restant à
  réunir, analyse privée, favoris et exports. Navigation des six ancres, états de
  chargement, vide et panne. Réponses tardives ignorées après changement de compte.
- `frontend/sources.js` : synthèse de provenance transmise à l’accueil ; mesures
  Wikimedia distinguées des indices Google et des publications sociales.
- `backend/public_data.py`, `radar.py`, instantané : synthèse calculée sur les lignes
  réellement acquises. 4 séries de 730 jours jusqu’au 24/11/2026.
- Vérification : acquisitions API réussies ; syntaxe, calculs et parcours navigateur
  à vérifier ensuite. Une consultation d’article ne prouve pas une pratique de consommation.


### 26/11/2026 — Vérifications des mesures et isolation des tests

- `tests/test_public_data.py` : quatre horizons, bornes exactes, journées manquantes,
  base nulle, données fournisseur incohérentes et maintien intégral de l’ancien
  instantané si une série échoue. Relecture de l’instantané réel sans réseau.
- Tests de compte/source isolés des données publiques pour contrôler séparément
  leurs données privées. Ancienne attente sur date de conservation corrigée : les
  horizons de mesure ne filtrent plus les sujets sur leur date de sauvegarde.
- `backend/app.py` : erreur fournisseur sûre et compréhensible lors d’un échec
  d’actualisation, sans renvoyer une fausse erreur de saisie JSON.
- Vérification : suite complète lancée après ces changements.


### 26/11/2026 — États dégradés et commandes accessibles

- `frontend/app.js`, `sources.js` : erreur de lecture des statuts affichée aussi dans
  la section de provenance de l’accueil, avec accès au réessai ; aucun chargement infini.
- `frontend/index.html` : la commande interne de période est masquée ; seuls les
  quatre vrais boutons d’horizon entrent dans le parcours clavier, avec état sélectionné.
- Vérification : 40 tests réussis avant ces précisions d’interface ; contrôle navigateur
  en cours. L’outil navigateur intégré ayant échoué, Edge local sert au contrôle.


### 26/11/2026 — Finition de l’analyse et retrait du code d’interface obsolète

- `frontend/app.js` : le bouton de veille reflète immédiatement l’enregistrement
  d’une première analyse. `styles.css` : anciens styles du radar vide/éditorial/score
  retirés, la nouvelle interface réutilise les contrôles communs et les comptes.
- `tests/test_sources.py` : session et CSRF obligatoires pour actualiser les données
  publiques ; un échec réseau ne renvoie pas de détail technique privé.
- Vérification : parcours public Edge réussi (six sections, filtres, quatre horizons,
  liens, export des 730 points, panne/réessai), zéro exception, aucun débordement
  à 320/390/768/1440 px. Notes privées à contrôler sur serveur QA isolé.


### 26/11/2026 — Validation de l’accueil et passation en six sections

- **41 tests réussis** ; parcours Edge public/privé vérifiés : six sections, filtres
  combinés, quatre horizons, source API réelle, export des 730 points, note privée,
  export de veille et déconnexion. Catalogue en panne puis réessai contrôlés.
- Aucun débordement à 320/390/768/1440 px ; zéro exception JavaScript dans les parcours
  finaux. Captures bureau et mobile reprises sur le site normal, sans compte QA.
- README sections actuelles réécrites : structure des six sections avec objectif,
  titre, message, preuve et action ; instructions de démonstration, lancement,
  actualisation et reprise ; anciennes entrées du journal conservées comme historique.
- Limites : quatre sujets établis sélectionnés manuellement, une source publique
  alimentée, aucun signal émergent prouvé, aucun appel authentifié Oriane ici.
  Aucun document ou prototype publié à l’extérieur.
- Livraison extraite et démarrage à contrôler après reconditionnement du ZIP.


### 26/11/2026 — Livraison de l’accueil présentable

- Aperçus réels dans `output/` : bureau, mobile, accueil complet et section des preuves.
  Aucun compte QA ou exemple fictif dans les captures ou dans le serveur utilisateur.
- ZIP reconstruit avec code, README, tests et instantané Wikimedia réel. Aucun secret,
  compte, collecte privée, document fourni ou outil QA inclus. Démarrage après extraction
  et recherche publique avec lecture des preuves contrôlés sur un port temporaire.
- Vérification finale : 41 tests réussis, trois modules JS valides, parcours navigateur
  complets, réponses de sources vérifiables et méthodes/limites explicites. Les outils QA
  sont arrêtés et leurs données retirées ; l’aperçu utilisateur reste sur le port 8765.
- Le livrable est un prototype local fonctionnel. Trois sources proposées restent à
  alimenter, l’émergence reste à démontrer et l’hébergement de production reste à définir.


### 26/11/2026 — Cohérence de Sources & API avec l’accueil

- `frontend/index.html`, `sources.js`, `styles.css` : panneau Wikimedia réel ajouté
  en tête de Sources & API, avec dates et accès à l’actualisation de l’accueil.
  Les collectes privées sont nommées explicitement pour ne pas les confondre avec
  les quatre séries publiques. Les anciens états de connecteurs sont effacés lors
  d’un changement de compte avant relecture des accès du nouvel utilisateur.
- Vérification : contrat `/api/sources.public_snapshot` déjà vérifié dans la livraison ;
  syntaxe JS, capture du panneau et reconditionnement contrôlés ensuite.


### 26/11/2026 — Préparation de l’enregistrement en ligne demandé

- Wael demande des comptes, données utilisateur et Ma veille enregistrés en ligne,
  avec Supabase ou publication GitHub Pages. Cette demande autorise le travail de
  mise en ligne ; aucune donnée privée ni clé n’est autorisée dans un dépôt public.
- Audit agrégé : 0 compte local, 0 favori/note, 0 fichier de collecte privée à migrer.
  GitHub accessible, aucun dépôt From Social to Screen existant identifié. Supabase
  trouvé mais pas encore ajouté/connecté ; connexion proposée, non confirmée.
- Accord SQL demandé à cause de la restriction initiale des langages. Aucune table,
  règle SQL ou base distante créée tant que cet accord et l’accès Supabase manquent.
- `backend/wsgi.py`, `app.py`, `requirements.txt`, `.env.example`, `scripts/package.py` :
  entrée d’hébergement Python préparée, origine HTTPS explicite, cookies Secure,
  réutilisation des routes existantes. Waitress est l’unique dépendance d’hébergement,
  le lancement local Python standard reste disponible. Pas de publication effectuée.
- Vérification : documentation officielle Supabase Auth/RLS, GitHub Pages et Waitress
  consultée ; version Waitress 3.0.2 vérifiée sur PyPI. Régression WSGI à exécuter.
- Limite : le stockage demeure local. GitHub Pages seul ne fournit ni serveur Python,
  ni base privée ; ne pas publier le front en prétendant que cela synchronise les comptes.


### 26/11/2026 — Contrôles de l’entrée HTTPS

- `tests/test_wsgi.py` : assets et radar existants, Host/Origin stricts, en-têtes proxy
  non considérés comme preuve d’origine, cookies Secure/HttpOnly et CSRF, configuration
  HTTPS obligatoire, HEAD et méthodes refusées. Tests sur stockage temporaire isolé.
- `backend/app.py` : ports invalides refusés dans l’origine configurée.
- Vérification : suite et démarrage Waitress à contrôler ensuite. Supabase reste
  en attente de connexion et d’accord SQL ; aucune sauvegarde en ligne annoncée.


### 26/11/2026 — Vérification de l’hébergement et limite de la préparation cloud

- 46 tests réussis. Waitress 3.0.2 installé uniquement dans `.tools/hosting`, ignoré
  par Git et la livraison. Démarrage réel, compte/note et cookies sécurisés vérifiés
  sur une instance et un stockage temporaires ; aucun compte QA sur le site utilisateur.
- README actuel corrigé : schéma fonctionnel prévu, accès manquant, lancement WSGI,
  dépendance facultative et différence entre préparation serveur et persistance distante.
- ZIP actualisé avec la préparation HTTPS ; sans base Supabase fictive, secret,
  données privées ou publication. Le site local continue de fonctionner.
- Reprise prioritaire : obtenir la connexion Supabase et l’accord SQL, découvrir le
  projet réel, appliquer les tables et règles privées, brancher Auth/stockage, tester
  réellement l’isolation puis déployer l’application complète sur un hébergement adapté.


### 26/11/2026 — SQL autorisé et ajout Supabase demandé

- Wael confirme explicitement l’autorisation SQL et demande d’ajouter Supabase.
  Accord enregistré dans les décisions et l’état actuel ; aucune nouvelle validation
  SQL à demander pour les tables et droits d’accès nécessaires à ce projet.
- État vérifié : Supabase disponible mais non ajouté, aucun outil Supabase connecté.
  Nouvelle proposition d’ajout effectuée à sa demande explicite ; l’utilisateur doit
  terminer l’ajout et la connexion à son compte. Ne pas confondre proposition et connexion.
- Vérification : passages actuels relus puis corrigés ; code applicatif inchangé.
  Aucune base distante ou table créée tant que l’accès réel n’est pas disponible.


### 26/11/2026 — Supabase ajouté et schéma SQL concret préparé

- Wael confirme la connexion. Le catalogue vérifie Supabase **ajouté** ; ses commandes
  de gestion ne sont cependant pas exposées dans cette conversation. Ne plus demander
  de l'ajouter. L'accès navigateur intégré échoue également avec `helper_sandbox_lock_failed`.
  URL/référence du projet demandée, sans mot de passe ni clé en chat.
- `database/001_accounts_and_watchlist.sql` : profils, Ma veille, collectes et paramètres
  privés ; secrets dans un schéma séparé. Identités/mots de passe restent gérés par
  Supabase Auth. RLS par propriétaire, accès secrets réservé au rôle serveur, suppression
  en cascade avec auth.users. Aucune donnée de test ou utilisateur insérée.
- Fonctions d'espace sources atomiques avec contrôle de révision : une écriture obsolète
  est refusée au lieu d'écraser la modification d'un autre appareil. Aucun droit global
  modifié dans les autres applications ; noms préfixés `fsts_`.
- `AGENTS.md` aligné sur l'accord SQL ; `scripts/package.py` livre le schéma et les tests JS.
- Vérification : documentation officielle Supabase RLS/fonctions consultée ; exécution
  PostgreSQL de test à suivre. **Aucune application distante du schéma à ce stade.**


### 26/11/2026 — Adaptateur Supabase Auth et persistance du site

- `backend/cloud.py` : API REST officielle Auth vérifiée, profils et Ma veille par
  jeton utilisateur, identité vérifiée via Auth, renouvellement des jetons côté serveur,
  cookie opaque HttpOnly. Sources via fonctions SQL atomiques avec révisions ; secrets
  accessibles uniquement au rôle serveur. Aucune clé ni jeton Supabase dans le front.
- `backend/app.py` : sélection explicite `local` ou `supabase`, confirmation d’adresse
  gérée sans fausse connexion, erreurs cloud propagées sans faux repli local/public.
- `frontend/account.js` : confirmation mail et expiration de session prises en compte ;
  suppression et mot de passe décrivent le mode configuré et les éventuelles limites.
- `.env.example`, `scripts/check_supabase.py` : paramètres côté serveur et contrôle
  du schéma sans lire de ligne privée ; aucune clé réelle ajoutée ici.
- Vérification SQL réelle sur PostgreSQL en mémoire réussie : propriétaires isolés,
  secrets réservés au serveur, ancienne révision refusée, transaction invalide annulée,
  suppression d’un compte limitée à ses lignes. Aucun test réseau Auth/REST réel encore.
- Le mode reste **local** faute de projet et de clés serveur configurés. L’ajout du
  plugin ne vaut pas connexion du site à une base ; ne pas annoncer de sauvegarde distante.


### 26/11/2026 — Priorité confirmée : publication GitHub Pages

- Wael rappelle explicitement la demande de publication GitHub Pages ; ne pas bloquer
  ce livrable sur un projet Supabase qu’il n’a pas créé. Auth GitHub native vérifiée,
  propriétaire `wsers657`, nom dédié `from-social-to-screen` disponible.
- `frontend/transport.js`, `pages.js`, `scripts/build_pages.py` : export public fermé,
  chemins relatifs et calculs réels de l’instantané en JavaScript pour fonctionner sans
  Python sur Pages. Aucune donnée utilisateur, aucun secret et aucun document fourni copiés.
- `account.js`, `app.js`, `sources.js`, `styles.css` : mode Pages explicite, comptes et
  sauvegardes non simulés ; recherche/mesures/preuves/export actifs. L’actualisation relit
  la version publiée, elle ne prétend pas refaire la collecte fournisseur.
- Le mode serveur Python et l’adaptateur Supabase préparés restent dans le projet local.
  Vérification de l’export, parité des calculs et publication à suivre.


### 26/11/2026 — Publication dédiée et contrôle de parité Pages

- `scripts/publish_pages.py` : propriétaire/dépôt dédiés, liste fermée de fichiers publics,
  aucun secret sur disque/ligne de commande/journal. Authentification via le gestionnaire
  GitHub natif ; jeton uniquement en mémoire. Aucun dépôt existant étranger écrasé et
  aucune mise à jour de branche forcée. La création et Pages sont explicitement autorisées.
- `tests/test_pages.js` : parité exacte des fenêtres/valeurs/variations Python et JS sur
  l’instantané réel, filtres, absence de résultat et jour manquant ; pas de données ajoutées.
- Export avec CSP locale et `.nojekyll`. Avant publication : exécuter les tests et
  vérifier le parcours dans le sous-chemin utilisé par GitHub Pages.


### 26/11/2026 — Finitions avant mise en ligne Pages

- `frontend/app.js` : aucune promesse d’enregistrement depuis une fiche sans compte
  actif ; preuves exportables. `backend/cloud.py` : relecture bornée du profil, purge
  des sessions expirées et mauvais mot de passe actuel distingué d’une déconnexion.
- Vérification : syntaxe et contrôles Pages avant publication. Ces protections ne
  changent pas le fait que l’adaptateur Supabase attend un projet distant configuré.


### 26/11/2026 — Dépôt créé et contrats Supabase vérifiés séparément

- Dépôt public dédié créé : `https://github.com/wsers657/from-social-to-screen`.
  Dix fichiers publics chargés ; Pages demandé sur la branche main. Statut de build
  et réponse HTTPS à vérifier avant d'annoncer que le lien fonctionne.
- `tests/test_cloud.py` : sélection explicite, absence de repli local sur panne/config
  manquante, clés séparées du jeton utilisateur, erreurs expurgées, confirmation sans
  fausse session, lecture de veille distante par contrat, propriétaire et révision.
- Ce sont des contrats simulés en tests isolés, pas une preuve de connexion Supabase
  de production. Le schéma a séparément été exécuté sur PostgreSQL de test.


### 26/11/2026 — GitHub Pages publié et vérifié sur son URL publique

- Site HTTPS : `https://wsers657.github.io/from-social-to-screen/` ; dépôt dédié
  `https://github.com/wsers657/from-social-to-screen`, commit dans le reçu de publication.
  Statut officiel du site et du build : `built`, sans erreur. Réponse HTTPS : 200.
- Données JSON publiques identiques aux données locales : 4 séries, 2 920 points
  réellement acquis. Les différences de fins de ligne du transport Git ne changent
  aucune valeur ; empreinte de la version publiée enregistrée dans le reçu.
- Parcours effectué sur l’URL publique, pas seulement en local : six sections, recherche,
  filtres combinés, quatre horizons, preuve et export de 730 points, relecture de la
  version publiée ; zéro exception JavaScript, aucun débordement à 320/390/768/1440 px.
- Comptes, Ma veille et sauvegarde Supabase non activés sur Pages et signalés clairement.
  Aucun faux compte, aucune fausse sauvegarde, aucune clé ni donnée privée publiés.
- 51 tests Python réussis ; parité JS/Python et schéma PostgreSQL de test réussis.
  README actuel corrigé pour ne plus annoncer Supabase à ajouter ou site non publié.
- Scripts de publication et reçu inclus dans la livraison locale. Aucun nouveau
  changement de la version en ligne nécessaire pour ces corrections de passation.


### 26/11/2026 — Libellé public et arrondi identique des deux versions

- `scripts/build_pages.py` : le statut latéral de Pages indique bien « Prototype public ·
  données ouvertes », pas « accès privé local ». Le parcours README distingue les deux modes.
- `backend/radar.py`, `frontend/pages.js` : arrondi exact au dixième identique pour
  les variations positives et négatives, y compris aux demis. Aucun effet sur les
  valeurs brutes réelles. Cas +2,25 % et −2,25 % ajoutés aux tests.
- Vérification : suite et parité relancées avant mise à jour du site publié.


### 26/11/2026 — Validation finale des deux modes et livraison

- 52 tests Python réussis, parité JS/Python et contrôles PostgreSQL de test réussis.
  La correction de libellé public et d’arrondi est envoyée dans un second commit ;
  le reçu de publication suit son build. Les données brutes restent inchangées.
- Version locale conservée avec vrai serveur/comptes locaux ; Pages autonome conserve
  uniquement le radar et ses données publiques. Le backend Supabase n’est pas annoncé
  comme déployé ou testé en production.
- Reprise : suivre les URL et le reçu du dépôt existant, ne pas recréer un projet voisin
  ou redemander l’autorisation SQL/publication déjà donnée. Actualiser le schéma distant
  et le backend uniquement quand l’accès de gestion Supabase effectif sera disponible.


### 26/11/2026 — Dernière version publique confirmée

- Dernier commit du reçu : build `built`, pas d’erreur ; site HTTPS 200. Parcours
  navigateur public rejoué après les finitions, sans exception ni débordement.
- Libellé public corrigé sur Pages, empreinte et valeurs réelles contrôlées ; le
  serveur local est relancé et sert aussi le nouveau module de transport.
- Livraison finale reconstruite ; outils d’aperçu statique et navigateur QA arrêtés,
  données temporaires nettoyées. Seul le serveur local utilisateur demeure actif.
- Les comptes en ligne et la base Supabase restent à déployer : le site public ne
  simule ni connexion, ni enregistrement de notes ou de favoris.

### 26/11/2026 — Export statique minimal

- **Fichiers :** `scripts/build_pages.py`, `scripts/publish_pages.py` et export `output/pages/`.
- **Raison :** publier cinq fichiers uniquement et retirer les anciens modules,
  le catalogue et l’instantané du site public. Le script garde la vérification
  de branche et refuse toujours les fichiers étrangers au projet.
- **Vérification :** construction réussie, exactement cinq fichiers publics ;
  syntaxe JS valide, 52 tests Python réussis et parcours navigateur local vérifié.
  Build GitHub `built` ; parcours public vérifié sans erreur JavaScript.
- **Limites :** les données publiques originales restent conservées localement et dans
  l’historique Git ; aucune suppression de données privées ou de comptes.

### 26/11/2026 — Contrôle de la base vide et mise à jour Pages

- **Fichiers :** `README.md`, `output/pages/`, reçu de publication et nouvelles captures
  `output/base-desktop.png`, `output/base-mobile.png`.
- **Raison :** rendre disponible la base demandée sur le même site public.
- **Vérification :** accueil sans contenu, quatre vues, Compte uniquement en haut à droite,
  Connexions renommé, anciens liens redirigés, menu mobile et Échap, aucun débordement
  aux quatre largeurs testées, aucun appel de données automatique ou exception JS.
  52 tests Python réussis. Commit publié : `29ef9368f2c1fa6161c8de4a712dd34d4e8afd94`.
- **Publication :** build GitHub Pages `built`, sans erreur. Parcours public rejoué
  avec les mêmes résultats que le local ; les cinq anciens fichiers publics
  (`wikimedia.json`, `catalog.json`, `account.js`, `sources.js`, `transport.js`)
  répondent désormais 404. Captures finales prises sur le site publié.
- **Limites :** les vues Compte, Ma veille et Connexions sont des emplacements vides ;
  aucune connexion ni sauvegarde n’est annoncée comme active.

### 26/11/2026 — Livraison de la base simplifiée

- **Fichiers :** README et ZIP de livraison reconstruits après contrôle public.
- **Vérification :** publication `built`, navigation et affichage public vérifiés ;
  frontend limité à trois fichiers, export public limité à cinq, aucun jeu de données
  ou module d’intégration dans la nouvelle publication. Les 52 tests Python passent.
- **Limites :** backend et migration conservés pour la suite, aucune activation cloud.
  L’archive locale contient la fondation serveur existante ; elle n’est pas envoyée sur Pages.

### 27/11/2026 — Formulaire de compte minimal

- **Fichiers :** `frontend/index.html`, `styles.css`, `app.js`, README.
- **Raison :** rétablir uniquement la création de compte et la connexion demandées ;
  accueil, Ma veille et Connexions inchangés. Onglets connexion/inscription, confirmation
  du mot de passe, visibilité du mot de passe, état connecté et déconnexion préparés.
- **Vérification :** structure relue ; branchement serveur et parcours réel à effectuer.
- **Limites :** projet Supabase non créé à ce stade : l’outil exige un identifiant de
  confirmation du tarif annoncé de 0 $/mois. Organisation « BDD mediawan » confirmée.

### 27/11/2026 — Projet Supabase créé et client de compte

- **Fichiers :** `frontend/account.js`, `index.html`, `backend/app.py`, README.
- **Raison :** isoler le compte dans un seul module ; session vérifiée au serveur,
  inscription/connexion/déconnexion et renouvellement, sans clé API dans le navigateur.
- **Ressource :** projet `xlknwceaigsmhzsthldv`, organisation BDD mediawan, région
  `eu-west-3`, état `ACTIVE_HEALTHY`, coût de création annoncé 0 $/mois confirmé par Wael.
- **Vérification :** projet et URL relus via le connecteur Supabase ; contrôles du client
  et déploiement de la fonction serveur à effectuer.
- **Limites :** jetons utilisateur conservés dans `sessionStorage` pour cet onglet,
  jamais les mots de passe ; identité relue via Supabase, aucune session fictive.
  Inscription prévue sans validation e-mail, affichée explicitement dans le formulaire.

### 27/11/2026 — Serveur des comptes et protection des inscriptions

- **Fichiers :** `backend/edge/accounts.js`, migration `database/20261127105943_account_registration_limits.sql`, README.
- **Raison :** fonction JavaScript sans dépendance pour Supabase Auth ; clés exclusivement
  côté serveur. Limitation persistante privée, par empreinte et globale, pour éviter
  des créations sans borne : 3 inscriptions/adresse/15 min, 30 inscriptions/h au total.
- **Vérification :** contrat REST Auth relu dans l’OpenAPI officielle ; schéma distant
  inspecté vide et avis de sécurité initial sans alerte ; migration générée par CLI 3.4.0.
  Application, tests de droits et déploiement à suivre.
- **Limites :** inscription publique immédiate avec adresse non vérifiée ; récupération
  par e-mail, SSO et veille personnelle hors périmètre. Aucun mot de passe ou e-mail
  n’est conservé dans la table de limitation. Aucune requête ou clé journalisée.

### 27/11/2026 — Authentification distante vérifiée et export adapté

- **Fichiers :** `scripts/build_pages.py`, `publish_pages.py`, `package.py`,
  `tests/test_edge_accounts.js`, README ; migration appliquée, fonction accounts déployée.
- **Raison :** inclure uniquement le module Compte dans l’export et conserver la fonction
  serveur dans le ZIP de passation. Aucun formulaire métier ou radar réintroduit.
- **Vérification :** contrats serveur et vrai SQL en mémoire réussis ; HTTP réel Supabase :
  création 201, compte 200, mauvais mot de passe 401, connexion 200, refresh 200,
  déconnexion 200, refresh révoqué 401. Droits SQL relus à distance : visiteur/utilisateur
  interdits sur la RPC et la table privée, service autorisé, RLS active.
- **Limites :** avis Auth et choix d’auto-confirmation documentés ci-dessus ; comptes QA
  temporaires à supprimer après les contrôles navigateur. Publication Pages à suivre.

### 27/11/2026 — Réponse HTTP locale sur origine refusée

- **Fichier :** `backend/app.py`.
- **Raison :** le test d’origine rencontrait à nouveau un reset TCP Windows lorsque
  le serveur fermait la connexion avant que le client finisse d’envoyer le corps.
- **Modification :** lire le corps strictement borné avant de répondre 403 ; contrôler
  l’origine avant le parsing JSON et toute action. Ni le contrôle d’origine ni le CSRF
  ne sont supprimés. Aucun retry destiné à masquer l’erreur n’est ajouté.
- **Vérification :** le test existant origine/CSRF et la suite complète sont relancés.
- **Limite :** ce serveur local n’est pas le service de compte Supabase publié.

### 27/11/2026 — Validation du formulaire réel avant publication

- **Fichiers :** `.env.example`, README, captures `output/account-desktop.png` et
  `output/account-mobile.png` ; archive à reconstruire après publication.
- **Raison :** clarifier que le compte du site ne nécessite pas de .env local et
  documenter le vrai parcours, sans réactiver le radar ni les autres formulaires.
- **Vérification :** Edge local relié au vrai Supabase : mot de passe de confirmation
  différent bloqué avant requête, inscription réussie, identité relue, rechargement
  connecté, mauvais mot de passe refusé, panne réseau affichée et réessai réussi,
  déconnexion et reconnexion. Aucun débordement à 320/390/768/1440 px ni exception JS.
  52 tests Python passent après correction du reset TCP ; tests JS/SQL des comptes passent.
- **Limites :** le navigateur intégré est indisponible ; vérification effectuée avec
  Edge installé dans un profil isolé. Les comptes QA sont réels mais temporaires et
  seront retirés ; aucune adresse ou clé personnelle de Wael n’a été utilisée.

### 27/11/2026 — Envoi du formulaire sans mot de passe dans l’URL

- **Fichier :** `frontend/index.html`.
- **Raison :** définir explicitement la méthode POST du formulaire afin qu’un envoi
  natif ne place jamais les champs de mot de passe dans la query string.
- **Vérification :** le contrôleur JS intercepte déjà les soumissions et les transmet
  en JSON ; la méthode native est maintenant aussi POST. Contrôle public à suivre.
- **Limites :** aucun mode de connexion de secours ni nouvelle fonctionnalité ajouté.

### 27/11/2026 — Comptes publiés, contrôlés et nettoyage terminé

- **Fichiers :** README, reçu `output/github-pages-publication.json`, captures Compte,
  migration alignée sur la version réellement attribuée par Supabase MCP :
  `20261127105943_account_registration_limits.sql` (initialement générée par CLI à 10:56:52).
  L’alignement du nom évite une divergence de version dans la reprise ; SQL inchangé.
- **Publication :** commit `79465753426479135730fbb147f2863c848be4f7`, Pages `built`,
  HTTPS 200. Fonction Supabase accounts version 1 active, projet sain.
- **Vérification publique :** inscription réelle, confirmation incorrecte bloquée,
  identité relue, session après rechargement, mauvais mot de passe refusé, erreur
  réseau visible, reconnexion et déconnexion. Aucun débordement aux quatre largeurs
  320/390/768/1440 px ; aucune exception JavaScript. Accueil toujours vide.
- **Sécurité :** droits SQL contrôlés en test et à distance ; revue least privilege/RLS.
  Aucun secret dans les six fichiers publiés. Les trois comptes temporaires ont été
  déconnectés et supprimés par identifiant et adresse exacts ; zéro de ces comptes
  reste dans Auth. Aucune donnée d’un véritable utilisateur n’a été modifiée.
- **Livraison :** ZIP reconstruit avec fonction JS, migration, tests et README actuels.
  Profil navigateur de test et scripts temporaires nettoyés ; serveur local conservé.
- **Limites :** adresse e-mail non vérifiée dans cette version, session propre à l’onglet,
  pas de récupération par e-mail ni sauvegarde Ma veille. Les avis Supabase résiduels
  sont documentés dans l’état courant. Aucun besoin de fournir une clé au frontend.

### 02/12/2026 — Analyse exhaustive du ZIP, avant intégration

- **Fichier :** README uniquement. Aucun fichier du ZIP exécuté ou extrait durant l’audit.
- **Raison :** comprendre entièrement la méthode, les données, la palette et les fonctions
  réellement présentes avant de remplacer la base vide.
- **Vérification :** 37 fichiers inventoriés et lus, CRC, SQLite, CSV, Python et HTML
  contrôlés ; mesure Wikimedia vérifiée par appel réel. Constats détaillés dans l’état courant.
- **Limites :** clés absentes, historique YouTube insuffisant pour une pente, aucune série
  Google Trends ni étiquette, autres API non écrites. Aucun résultat de backtest supposé.

### 02/12/2026 — Observations importées et calculs partagés

- **Fichiers :** `scripts/import_colleague.py`, `data/public/radar.json`,
  `backend/edge/model.js`, `backend/edge/discovery.js`.
- **Raison :** reprendre toutes les observations utiles et les fonctions de détection
  dans des modules JS partagés entre serveur et navigateur, sans doubler les formules.
  Importateur Python standard reproductible, archive vérifiée par empreinte.
- **Vérification :** import réel : 26 sujets, 9 327 mesures, 190 vidéos, 150 pages,
  référentiel de 11 catégories. Syntaxe JS vérifiée ; tests numériques et parité à suivre.
- **Corrections :** semaines complètes, dates manquantes inconnues, alerte conditionnée
  par R² et croissance, croisement dans sept jours, seuil de petit volume propre à Trends.
  Les rapprochements pondèrent les étiquettes de contenu ; aucun LLM ou résultat inventé.
- **Limites :** provenance « import API des camarades », vérification externe d’un
  échantillon seulement. Une journée YouTube ne donne aucune pente sur dix jours.

### 03/12/2026 — Persistance et connecteurs serveur déployés

- **Fichiers :** `database/20261202230215_radar_workspace.sql`, `backend/edge/radar.js`,
  `collectors.js`, `csv.js`, tests `test_radar.js` et `test_radar_storage.js`.
- **Raison :** veille par compte sous RLS, mises à jour avec révision, clés chiffrées
  AES-GCM et fonctions privées réservées au serveur ; API de collecte bornée.
- **Vérification :** vrai PostgreSQL en mémoire : comptes isolés, collision détectée,
  clés et quotas privés, cascade limitée au compte supprimé. Tests API : identité,
  CORS, absence de clé dans les réponses et chiffrement. Sur les données réelles :
  26 sujets, une alerte, 293 observations lexicales, 283 inconnus, un candidat,
  parité avec le ZIP ; dates manquantes, R², recoupement et CSV <1 testés.
- **Déploiement :** migration appliquée (version serveur 20261202230215, nom local aligné),
  fonction `radar` version 1 ACTIVE. Fonction `accounts` conservée sans modification.
- **Limites :** appels authentifiés YouTube/Oriane à tester avec les clés de Wael ;
  aucune clé fournie. Google Trends reçoit des exports officiels déclarés, sans faux
  endpoint alpha. Le chiffrement utilise un dérivé du secret serveur ; une rotation
  de ce secret peut nécessiter la ressaisie des clés. Aucune clé stockée sur Git.

### 03/12/2026 — Interface de travail et parcours reliés

- **Fichiers :** `frontend/index.html`, `styles.css`, `app.js`, `account.js`, `radar.js`,
  `ui.js`, `charts.js`, `details.js`, `connections.js`, ressources du serveur local et
  `scripts/build_pages.py`.
- **Raison :** reprendre la palette du ZIP, les recherches, les deux listes de mots-clés,
  les courbes et le modèle ; compléter fiches, décisions, notes, étiquettes, propositions
  de rapprochement, import CSV et accès API. Trois vues métier, Compte en haut à droite.
- **Vérification :** syntaxe JS et tests du modèle réussis ; contrôles navigateur et
  persistance réelle à suivre. L’export partage exactement le modèle avec le serveur.
- **Limites :** clés à renseigner par Wael ; API supplémentaires citées mais absentes
  du ZIP indiquées non actives. Les messages ne prétendent jamais qu’une clé enregistrée
  est un accès validé. Les copies de collecte peuvent être exportées puis retirées
  explicitement pour gérer la limite de stockage, sans effacer les analyses.

### 03/12/2026 — Raccordement final et contrôles navigateur engagés

- **Fichiers :** API radar, contrôleurs frontend et export ; quatrième lot Git enregistré.
- **Raison :** conserver les associations de sujets dans les fiches, gérer explicitement
  les anciennes copies, préserver les valeurs inconnues et l’accès clavier mobile.
- **Vérification :** tests numériques et PostgreSQL/API de veille passent après raccordement ;
  contrôle réel du navigateur et des écritures Supabase en cours, avant publication.
- **Limites :** aucune validation d’une API authentifiée sans clé réelle ; les tests
  synthétiques sont isolés du corpus public et des comptes véritables.

### 03/12/2026 — Correction du conflit révélée par le test distant

- **Fichiers :** API radar, migration de correction et test SQL/API de veille.
- **Constat :** la note précédente était préservée, mais SQLSTATE 40001 provoquait
  des réessais automatiques PostgREST et un timeout 503 au lieu du conflit attendu.
  Les logs PostgreSQL ont confirmé les RAISE répétés ; aucune note écrasée.
- **Correction :** code PostgREST PT409, explicitement documenté, sans retry ; retrait
  d’un sujet personnel et de ses références atomique dans son seul espace.
- **Vérification :** cas SQL PT409, conservation des autres notes et cascade locale
  ajoutés aux tests ; application et nouvel essai distant à suivre.
- **Limites :** la correction ne modifie aucun utilisateur ou corpus public ; les
  identités de contrôle restent isolées et seront supprimées à la fin des vérifications.

### 03/12/2026 — Préservation des travaux antérieurs et entrée du site actuel

- **Fichiers :** `backend/app.py`, `tests/test_preview.py`, `.gitignore`, export et README.
- **Raison :** le contrôle automatique a refusé la suppression en masse des modules,
  tests et données antérieurs. Aucun de ces fichiers n’a été supprimé ou déplacé.
- **Solution sûre :** `python backend/app.py` sert désormais PreviewHandler, qui expose
  seulement les ressources publiques et la santé ; les comptes et collectes du site
  passent exclusivement par Supabase. L’ancien Handler et ses modules sont conservés,
  clairement distincts de l’entrée actuelle. Aucune seconde inscription locale depuis
  le site livré. La CSP bloque aussi les soumissions natives de formulaire.
- **Vérification :** ressources publiques, HEAD, sécurité des chemins, refus des anciens
  endpoints et de l’inscription locale couverts par quatre nouveaux tests.
- **Limites :** code historique conservé sur disque et dans Git ; il ne constitue pas
  le backend à déployer pour le nouveau radar. Le refus de nettoyage ne bloque pas
  le parcours du produit ni sa publication.

### 03/12/2026 — Parcours réel vérifié et livraison préparée

- **Fichiers :** API radar/CSV, contrôleurs frontend, migration de correction renommée
  selon sa version distante, export, package et script de publication.
- **Raison :** finaliser les comptes/analyses, exclure les périodes Trends incomplètes,
  afficher R² à deux décimales et séparer code source et fichiers Pages.
- **Vérification :** deux comptes distants isolés, conflit409 sans écrasement, clés
  chiffrées jamais renvoyées et vraie collecte GTA de 366 points. Navigateur : inscription,
  connexion, notes et étiquettes après rechargement/reconnexion, clé de contrôle
  enregistrée/retirée sans appel fournisseur, ajout Usage Webtoon et vraie collecte,
  retrait de son seul historique, absence de résultat et menu mobile. Aucun JS non capturé.
  Le premier test attendait un libellé erroné, corrigé sans modification du produit ;
  un navigateur isolé injoignable après téléchargement a été relancé, contrôle d’export séparé.
- **Déploiement :** radar version4 ACTIVE ; correction SQL appliquée en
  20261202233513. Publication Pages et contrôle public finaux encore à exécuter.
- **Limites :** accès réels YouTube/Oriane et import réel Trends non validés faute de
  clés/fichier ; aucun faux résultat ajouté. Le nettoyage des six comptes QA créés pour ces contrôles est soumis à
  confirmation explicite, après refus automatique ; aucun compte existant modifié.

### 03/12/2026 — Exports et délais de collecte contrôlés

- **Fichiers :** collectors.js, account.js, .env.example et test_radar.js.
- **Raison :** trois lectures de descriptions Wikimedia indépendantes en parallèle,
  délai client de veille 75 s couvrant les quatre pages YouTube séquentielles ; erreurs
  de veille distinctes de celles du compte. Configuration exemple remise à jour.
- **Vérification :** exports JSON de preuves et CSV de résultats réellement téléchargés
  dans le navigateur isolé ; aucune exception JS. Écrans 320/390/768/1440 sans
  débordement horizontal de page. 56 tests Python et suites JS comptes/modèle/SQL/API
  réussis. Cas explicite d’exclusion des périodes Trends courantes/futures ajouté.
- **Limites :** la source peut rester indisponible : aucune fausse donnée de secours.
  Une réponse partielle de description est marquée partielle, sans compléter le texte.

### 03/12/2026 — Service de collecte final déployé

- **Fichiers :** collectors.js et service distant radar, version5 ACTIVE.
- **Vérification :** vrai classement Wikimedia du 01/12 : 150 pages et 150 descriptions
  reçues, réponse non partielle. Cas CSV incomplet et tests SQL/API passent.
- **Limites :** ce test confirme Wikimedia seulement ; aucune clé fournisseur inventée.

### 03/12/2026 — Réponse GitHub Pages sans corps prise en charge

- **Fichiers :** scripts/publish_pages.py.
- **Constat :** les 15 fichiers et la branche gh-pages ont été créés ; le changement
  de source Pages renvoie 204, sans corps, contrairement à la lecture GET.
- **Correction :** relire la ressource après PUT, au lieu de supposer un JSON retourné.
- **Vérification :** reçu conservé avec commit public ; état du build et contrôle HTTP
  à terminer. Aucun fichier privé publié, aucune réécriture forcée de branche.

### 03/12/2026 — Construction Pages explicitement demandée

- **Fichiers :** scripts/publish_pages.py et README.
- **Constat :** Pages pointe bien sur gh-pages, mais le dernier build désignait encore
  l’ancien commit main ; un HTTP200 seul n’était donc pas une validation du radar.
- **Correction :** demander explicitement un build après publication, puis vérifier
  son commit et le contenu HTTP avant de déclarer la mise en ligne réussie.
- **Vérification :** API GitHub confirme la source gh-pages/racine et une construction
  queued. Vérification du site final en cours.
- **Nettoyage :** suppression des six seuls comptes QA refusée automatiquement faute
  de confirmation explicite de la suppression distante en cascade. Question envoyée
  à Wael ; comptes conservés en attendant, sans contournement ni effet sur les autres.

### 03/12/2026 — Unités du graphique corrigées après revue visuelle

- **Fichiers :** frontend/charts.js, test_radar.js et build_pages.py.
- **Constat :** la courbe ajustée Wikipédia portait des totaux hebdomadaires sur un
  graphique quotidien ; elle apparaissait à tort environ sept fois plus haute.
- **Correction :** diviser uniquement les valeurs ajustées Wikipédia par sept et
  préciser « moyenne quotidienne » dans la légende. Formule, taux et alertes inchangés.
- **Vérification :** une somme ajustée de 70 consultations/semaine doit se superposer
  à 10 consultations/jour ; test ajouté en valeurs brutes. Revue visuelle à refaire.
  L’export normalise aussi les fins de ligne LF : les 15 fichiers du premier déploiement
  ont été comparés par SHA-256, puis le parcours public a passé sans erreur JS.
- **Limites :** la courbe représente un ajustement calculé, pas une mesure ni une prévision.

### 03/12/2026 — Livraison publique finale vérifiée

- **Fichiers :** README, reçu Pages local et archive de livraison générée.
- **Site :** https://wsers657.github.io/from-social-to-screen/ ; Pages gh-pages,
  commit 243e618634e95a1b2a2a6ba16250bd6d54c0ac5b, source a2b4af5.
  Le build est built et son commit correspond exactement au commit publié.
- **Vérification :** les 15 fichiers publics correspondent par SHA-256 à l’export.
  Parcours exécuté sur la vraie URL : recherche GTA, fiches, horizons, découverte,
  candidat, évaluation rétrospective, mobile 320/390/768/1440, thèmes clair/sombre et
  appel réel à l’API de compte ; aucune exception JS. Revue du graphique corrigé faite.
  Comptes, persistance, clés et isolation avaient été vérifiés en ligne et dans le
  navigateur avec les identités QA. Exports JSON/CSV téléchargés. 56 tests Python et
  suites JS comptes/modèle/SQL/API passent ; le test d’unités du graphique passe aussi.
- **Passation :** source complète transmise par Git, branche main mise à jour en avance
  simple après contrôle du site. Archive signal-mediawan-livraison.zip générée localement,
  incluant modèle partagé, connecteurs, données publiques importées, SQL et tests.
- **Réel restant :** Wael doit saisir ses clés YouTube/Oriane puis tester les accès ;
  un vrai export Google Trends reste à fournir. Aucun résultat de ces appels annoncé
  vérifié. Le radar mesure l’attention publique, pas une audience ou un succès futur.
- **Nettoyage en attente :** six comptes QA isolés conservés après refus du contrôle
  d’approbation automatique ; confirmation demandée. Aucun autre compte touché. Les
  modules historiques restent également préservés après refus de suppression en masse.

### 03/12/2026 — Habillage visuel Mediawan

- **Fichiers** `frontend/index.html`, `frontend/styles.css` et README.
- **Raison** aligner l’interface de travail sur la palette et l’esprit éditorial du
  site Mediawan. Le nom du projet est mis en avant dans la navigation.
- **Vérification** export GitHub Pages généré. Revue navigateur en clair et sombre,
  recherche, fiche, découverte, navigation mobile et formulaire Compte. Pas de
  débordement à 320, 390, 768 et 1440 px. Contraste des boutons et champs contrôlé.
  Les fichiers HTML et CSS publics correspondent aux fichiers exportés. Le parcours
  a été rejoué sur l’URL publiée au commit Pages `0f342f5`. Archive actualisée.
- **Limite** adaptation des repères du site public avec des polices système.

### 03/12/2026 — Mesures brutes et audit des accès

- **Fichiers** graphiques et fiches frontend, libellés du radar et de Connexions,
  test de graphique existant et README.
- **Raison** montrer les mesures observées dès l’ouverture d’une fiche. L’indice
  comparatif et la courbe ajustée demandent une action explicite.
- **Vérification** instantané public identique à sa source, 9 301 valeurs Wikimedia
  comparées sans écart, relevé GTA de 3 482 vues le 02/12 confirmé par l’API et
  classement de 150 pages collecté. Routes Supabase Accounts et Radar joignables
  avec refus attendu sans session. Les parcours avec compte ont été vérifiés à la
  livraison initiale. Test du modèle et contrôle navigateur réussis : brut à
  l’ouverture, ajustement sur demande, comparaison base 100, navigation mobile.
- **Limites** série YouTube importée d’un seul jour. Accès YouTube et Oriane à
  valider avec les clés du compte. Google Trends fonctionne par import CSV.

### 03/12/2026 — Origine des données et des accès clarifiée

- **Fichier** README et archive de livraison régénérée.
- **Correction** le ZIP contient des données historiques et des scripts d’appel.
  Les services externes et leurs accès relèvent de la configuration du site.
- **Vérification** empreinte du ZIP, scripts de collecte et champ de configuration
  YouTube vide contrôlés. Le statut des sources reste celui de l’audit d’accès.

### 03/12/2026 — Retrait des imports manuels

- **Fichiers** interface Connexions, fiches et radar, fonction Supabase radar,
  aperçu local, export Pages et tests ciblés.
- **Raison** les nouvelles observations proviennent d’appels aux sources. Le
  formulaire CSV, le parseur actif et la route d’import sont retirés. Les anciens
  imports Trends éventuels sont écartés des chiffres et du journal du radar.
- **Vérification** 56 tests Python et suites JavaScript du modèle et de la veille
  réussis. L’ancienne route renvoie 404 dans le test d’API authentifié. L’aperçu
  refuse l’ancien POST et le fichier du parseur. La fonction Radar v6 est active.
  Les 14 fichiers publics correspondent à l’export Pages `48ce2da`. Le parseur
  retiré renvoie 404. Le parcours en ligne passe sur ordinateur et mobile sans
  formulaire de fichier. L’archive de livraison est actualisée.
- **Limites** Google Trends reste inactif en attente d’un accès API direct. Le
  corpus initial vérifié sert d’historique. Les modules anciens et les données
  privées en base sont préservés.

### 03/12/2026 — Session persistante sur appareil de confiance

- **Fichiers** formulaire Compte, contrôleur JavaScript, styles, fonction Accounts
  et tests de ses réponses.
- **Raison** permettre la reprise de session après fermeture du navigateur. L’option
  « Rester connecté sur cet appareil » est proposée à la connexion et à l’inscription.
- **Vérification** tests de la session standard, du cookie HttpOnly avec rotation,
  des origines autorisées et du retrait du cookie à la déconnexion. Fonction
  Accounts v2 déployée et vérifiée en ligne (prévol 204, renouvellement sans session
  refusé en 401 et cookie expiré). Depuis la page publique `51e7753`, Edge reprend
  la session après fermeture complète puis efface le cookie à la déconnexion.
  Le navigateur a utilisé un service Auth simulé pour l’essai, sans créer de
  compte Supabase de contrôle. Les fichiers publics correspondent à l’export.
- **Limite** le navigateur doit accepter les cookies partitionnés. L’option repose
  sur un cookie de 30 jours et ne stocke aucun mot de passe.

### 03/12/2026 — Connexions administrateur et clés communes

- **Fichiers** migration `radar_shared_admin`, fonction Radar, navigation,
  contrôleur Connexions, fiches et tests de stockage et d’API.
- **Raison** centraliser les clés. Seul l’administrateur voit la vue ou peut régler
  et tester les connecteurs. Tous les membres connectés les utilisent depuis le
  radar, avec leurs propres collectes et des quotas fournisseurs communs.
- **Vérification** migration appliquée et compte existant associé via son UUID.
  Tests PostgreSQL et API vérifient l’accès privé, les refus membre et la collecte
  membre avec une clé partagée sur réponses de test. Fonction Radar v7 active.
  Les fichiers du déploiement `37b3e0c` correspondent à l’export. Le parcours
  visiteur, membre et admin passe sur l’URL publique avec sessions de test isolées.
  Le contrôle Supabase confirme l’attribution et les droits des RPC privées.
- **Limites** accès fournisseur à valider avec les clés de l’administrateur. Les
  anciens réglages personnels restent préservés en base et sont ignorés par le radar.

### 03/12/2026 — Recherche YouTube mémorisée par sujet

- **Fichiers** onglet Recherche YouTube du Radar, contrôleur frontend, collecteur et
  routes Radar, deux migrations Supabase et test de réutilisation.
- **Usage** la première recherche appelle YouTube et enregistre jusqu’à 25 vidéos
  récentes de la sélection. Une nouvelle saisie équivalente, par exemple `gta6`,
  `GTA 6` ou `Grand Theft Auto VI`, réutilise la même recherche du compte. L’historique
  affiche les 100 recherches les plus récentes. Les précédentes restent rouvrables
  en saisissant leur sujet. « Actualiser ces résultats » est le seul moyen de
  renouveler une recherche déjà connue. Un échec conserve la réponse précédente.
- **Conservation** le sujet et la date restent dans l’historique. Une tâche SQL
  expire les données YouTube sous 30 jours sans relancer YouTube. Quand un résultat
  expire, l’utilisateur peut relancer explicitement la collecte. Les recherches et
  leur historique sont isolés par compte. [Règles YouTube](https://developers.google.com/youtube/terms/developer-policies#refreshing-storing-and-displaying-api-data)
- **Vérification** tests PostgreSQL et API sur le cache, les variantes, les requêtes
  simultanées et les droits. Le navigateur mobile retrouve les résultats après
  rechargement et conserve l’ancienne réponse après erreur dans le scénario de test.
  Radar v8 est actif, la purge est planifiée et les routes refusent les visiteurs.
  Les fichiers publics `7e49098` correspondent à l’export. Le scénario mobile a
  été rejoué sur l’URL publique avec un fournisseur de test pour préserver le
  quota. Les vrais appels de recherche consomment le quota partagé.

### 03/12/2026 — Nouveau langage visuel

- **Fichiers** styles, chargement des polices et autorisations statiques.
- **Choix** Space Grotesk pour les titres, DM Sans pour les textes, bleu cathodique
  et neutres teintés. Une seule palette adaptative, transitions selon la préférence.

### 03/12/2026 — Une et bandeau de chiffres

- **Fichiers** structure du Radar, rendu de la une et styles.
- **Usage** la première alerte du classement ouvre la page avec une mini-courbe
  des observations utilisées par le modèle, sa date et un accès à la fiche.
  Le bandeau conserve les quatre indicateurs avec une présentation compacte.
- **À compléter** promotion et noms de l’équipe, balisés dans le pied de page.

### 03/12/2026 — Favicon et emplacement du logo

- **Fichiers** `frontend/assets/radar.svg`, HTML, aperçu et export statique.
- **État lors de ce changement** le favicon représentait un radar et l’export
  acceptait un logo facultatif. Voir l’entrée « Identité Mediawan » pour l’intégration.

### 03/12/2026 — Réécriture éditoriale et méthode

- **Fichiers** textes des vues, des fiches, de Connexions et du compte, utilitaire
  de pluriels, styles et README.
- **Usage** la méthode regroupe les limites. Les vues de travail privilégient le sujet,
  les chiffres, la date et l’action suivante. La une et les libellés lisent les
  résultats des calculs existants. Le seuil de rapprochement à 0,5 est inclus dans
  la méthode affichée, comme dans le code. Les routes et les règles métier
  restent identiques.

### 03/12/2026 — Contrôle de la refonte éditoriale

- **Vérification** Edge a chargé les deux polices. Parcours Radar, Découverte,
  Recherche YouTube, Ma veille, Connexions, Compte, fiche et méthode parcourus.
  Le clavier active les vues, la fiche et le menu mobile. Échap ferme les fenêtres.
  Les filtres, le CSV et le bilan rétrospectif répondent. Les deux thèmes et la
  préférence de mouvement réduit passent, sans erreur de console. Largeurs
  contrôlées : 320, 390, 760, 761 et 1 440 px. Le même parcours passe sur
  le site publié au commit Pages `41dd85e`. Les 16 fichiers publics correspondent
  à l’export. La suite de 56 tests Python et le test JavaScript du modèle passent.
- **Contrastes** les couples principaux de texte mesurés dépassent 5,93:1 en clair
  et 6,31:1 en sombre, aux arrondis près. Les bordures de champs et indicateurs de
  focus mesurés dépassent 3:1. [Critères WCAG](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html)
- **Captures** `output/radar-avant-desktop.png`, `output/radar-avant-mobile.png`,
  `output/radar-apres-desktop.png` et `output/radar-apres-mobile.png`.
- **Limites** la navigation avec des comptes a été testée avec des réponses de
  contrôle. Aucun appel fournisseur n’a consommé de quota pendant la vérification.

### 03/12/2026 — Allègement visuel du Radar

- **Fichiers** `frontend/styles.css`, `frontend/index.html`, `frontend/radar.js` et
  `frontend/ui.js`. Les niveaux de fond et les deux rayons communs remplacent les
  cadres. « Ajouter un sujet » est le bouton plein du Radar. Les autres commandes
  de son en-tête sont des icônes avec un libellé et une infobulle au survol ou au
  clavier. Les onglets et la navigation signalent leur état actif par un trait.
- **Filtres et tableau** les puces de bureau déclenchent les événements des
  sélecteurs natifs, visibles sous 760 px. Le tableau défile avec la page. Les
  lignes se mettent en grille sur mobile pour conserver les informations et la
  commande Veille. L’année s’affiche dans les dates courtes hors année courante.
- **À la une** la figure utilise tous les points de la fenêtre déjà retenue par
  le modèle. Les dates encadrent la série observée et l’ajustement calculé est
  dessiné en pointillés sur la même échelle.
- **Mesures** `1px solid` passe de 34 occurrences à 1, réservée aux champs.
  Les 28 déclarations d’arrondi en dur (10 valeurs distinctes) passent à zéro.
  Deux rayons sont utilisés, 14 px pour les cartes et 999 px pour les pilules.
- **Vérification** 56 tests Python et le test JavaScript du modèle passent.
  Edge a chargé les deux polices et vérifié les filtres de bureau et mobiles,
  le CSV, les fiches, le clavier et le parcours de compte. Aucune erreur
  de console. Pas de débordement à 320, 390, 760, 761, 960, 1 280 et 1 440 px.
  À 1 280 px, la première ligne mesure 56 px et l’en-tête du tableau reste
  en haut quand la page défile.
- **Publication** le même parcours passe sur GitHub Pages au commit `dbc5032`.
  Les empreintes des 16 fichiers publics correspondent à l’export local.
- **Captures** `output/radar-atelier-{avant,apres}-{clair,sombre}-{bureau,mobile}.png`,
  aux largeurs de 1 440 et 390 px.
- **Limites** les parcours de connexion, de création de compte et de déconnexion
  utilisent des réponses de contrôle. Les mesures du radar sont celles de
  l’instantané public du 2 décembre. Aucun quota fournisseur consommé.

### 03/12/2026 — Titres en Schibsted Grotesk

- **Fichiers** `frontend/index.html`, `frontend/styles.css` et README.
- **Raison** rapprocher les titres du dessin de DM Sans. Le titre principal est
  en 800 et plafonne à 3,5 rem. Le sujet à la une et la marque sont en 700.
  Le taux à la une est en 800 et les indicateurs en 700, en chiffres tabulaires.
- **Vérification** Edge charge Schibsted Grotesk en 700 et 800 et DM Sans pour
  le texte, les boutons et le tableau. Aucun débordement à 390, 1 280 et
  1 440 px ni erreur de console. La recherche dans les fichiers suivis ne
  retrouve aucune référence à l’ancienne police. Captures du haut du Radar
  à 1 440 px dans `output/radar-schibsted-{avant,apres}-{clair,sombre}-bureau.png`.
- **Limite** le chargement des polices web dépend de Google Fonts.

### 03/12/2026 — Identité Mediawan

- **Fichiers** `frontend/index.html`, `frontend/styles.css`, `frontend/assets/logo-mediawan.svg`,
  `backend/app.py`, `scripts/build_pages.py`, `scripts/publish_pages.py` et README.
- **Raison** reprendre le monogramme fourni et les tons neutres de la navigation
  du site Mediawan. Le PNG est incorporé à l’identique dans un cadre blanc
  circulaire, commun à la navigation sur ordinateur et mobile et au favicon.
  L’export obligatoire de ce fichier remplace l’ancien favicon dans les 16
  fichiers publics.
- **Vérification** identité du PNG contrôlée octet pour octet. Edge a vérifié le
  chargement du logo et du favicon, les deux thèmes, les filtres, l’export,
  les fiches et le compte. Aucun débordement de 320 à 1 440 px aux largeurs
  testées et aucune erreur de console. Contrastes minimaux mesurés pour le
  texte sur les principaux fonds de 5,63:1 en clair et 6,05:1 en sombre.
- **Limite** les tests du compte utilisent des réponses de contrôle.

### 03/12/2026 — Google Trends public

- **Fichiers** `backend/edge/radar.js`, `frontend/google-trends.js`, `frontend/radar.js`,
  `frontend/index.html`, `frontend/styles.css`, `backend/app.py` et `scripts/build_pages.py`.
- **Usage** l’onglet Google Trends charge automatiquement les recherches du moment
  en France depuis le flux RSS officiel. Le champ filtre les recherches reçues
  et ouvre l’exploration publique de n’importe quel sujet sur trois mois.
  Les volumes portent la mention « estimation » et gardent le signe « + » de Google.
- **Vérification** le flux France a répondu sans clé. Le test Edge a vérifié
  l’affichage, le filtre, l’actualisation, la déduplication des appels simultanés
  et le maintien de l’authentification sur les routes privées. Les tests Radar
  et Recherche YouTube passent. Sur Supabase, Radar v9 sert le RSS en HTTP 200
  et refuse toujours l’accès à la veille sans session en HTTP 401.
- **Limite** le flux couvre les recherches en hausse, tous domaines, et fournit
  un instantané. Le graphique historique reste sur Google Trends. Les entrées
  RSS ne sont pas intégrées au modèle exponentiel ou sauvegardées dans la veille.

### 03/12/2026 — Recherche croisée par sujet

- **Fichiers** onglet et module `frontend/cross-search.js`, intégration dans
  `frontend/radar.js`, partage du flux dans `frontend/google-trends.js`, route
  et collecteurs `backend/edge`, export, aperçu Python et test de la route.
- **Usage** saisir un sujet dans Recherche croisée ou appuyer sur Entrée depuis
  le filtre principal. `gta6` et les alias connus rouvrent « GTA 6 ».
  Pour un nouveau sujet, Wikipédia fournit le titre de la première page proposée,
  indiqué avec un lien dans le résultat. Cette recherche ne crée aucun sujet suivi.
- **Relevés** Wikipédia et Oriane réutilisent les captures du compte. YouTube
  réutilise son cache de 30 jours et conserve les compteurs par vidéo. Google Trends
  vérifie le flux public France et fournit le lien vers l’historique.
  « Actualiser les sources » relance la collecte dans les quotas existants.
  Les recherches sont privées et partagent le plafond des collectes personnelles.
  Une panne de source laisse visibles les autres résultats et les relevés conservés.
- **Notes** hausse hebdomadaire positive en pourcentage multipliée par le R²,
  pour une série complète, récente et un R² d’au moins 0,50. Sur l’instantané
  Wikipédia du 2 décembre, GTA 6 obtient 66,4, 66,6 et 42,6 points sur 4, 6 et
  8 semaines. Le flux Google Trends et une page de résultats Oriane fournissent
  des signaux instantanés. Les vues YouTube demeurent celles rapportées par ses
  API, selon les conditions des métriques dérivées.
  [Règles YouTube](https://developers.google.com/youtube/terms/developer-policies-guide)
- **Vérification** tests de la route, des alias, du cache, des erreurs partielles,
  des conflits d’écriture et de la séparation des comptes. Les appels fournisseurs sont simulés
  pendant les contrôles de la recherche. Les notes de GTA 6 utilisent les relevés
  réels du projet. Le parcours Edge via Entrée fonctionne sur ordinateur et mobile.
  La fonction Radar v10 exige une session pour la recherche et son historique.

### 03/12/2026 — Connecteur Twitch et rapprochement des connexions

- **Fichiers** migration `20261203161957_twitch_shared_connection.sql`, collecteur
  Twitch dans `backend/edge/collectors.js`, gestion partagée et recherche dans
  `backend/edge/radar.js`, carte Connexions et résultat dans l’interface.
- **Usage** la recherche croisée transmet le sujet aux cinq sources disponibles.
  Twitch utilise une catégorie correspondant au sujet ou, à défaut, la recherche
  de chaînes en direct. Le score exponentiel continue à utiliser les historiques
  mesurés. Les directs et les spectateurs Twitch sont des relevés ponctuels.
  Cache Twitch de dix minutes en mémoire, avec réutilisation du jeton serveur.
- **Vérification** tests réels en lecture de la clé YouTube reçue et du jeton Twitch.
  La recherche de catégories Twitch retrouve Grand Theft Auto VI. Les tests de
  l’interface, du chiffrement, de la séparation des comptes et de la recherche
  croisée passent. Reddit et Spotify ont des paramètres vides dans le fichier reçu.
- **Configuration en attente** le transfert du fichier vers Supabase a été bloqué
  par la validation automatique. La clé YouTube en place reste active. Les champs
  Twitch sont disponibles dans Connexions. Le fichier reçu et les clés ne sont pas
  inclus dans le dépôt ou l’archive.

### 03/12/2026 — Filtre de pertinence Mediawan avec DeepSeek

- **Fichiers** `backend/edge/editorial.js` pour l’appel et les critères,
  `backend/edge/radar.js` et `collectors.js` pour la sélection et la conservation,
  `frontend/` pour Connexions et Recherche croisée, migration `*_deepseek_editorial.sql`
  pour le stockage chiffré existant et le plafond quotidien.
- **Périmètre** la sélection porte sur jusqu’à huit vidéos YouTube et huit
  publications Oriane par recherche. Seuls le sujet, les titres et les extraits
  des pièces retenues pour examen sont transmis à DeepSeek. Les liens source
  sont associés au verdict côté Radar. Les compteurs et les autres sources ne
  servent pas au verdict. Le modèle exponentiel reste indépendant.
- **Critères** [Production](https://www.mediawan.com/fr/activites),
  [Distribution et licences](https://www.mediawan.com/fr/distribution),
  [Diffusion](https://www.mediawan.com/fr/diffusion). Le verdict aide à décider
  quoi examiner. Les droits et les priorités internes restent à confirmer par l’équipe.
- **Validation** tests de la recherche croisée avec réponses API simulées,
  contrôle des preuves, de l’accès administrateur, du quota SQL et du cache.
  Les 56 tests Python et l’export Pages passent. Migration `20261203171709`
  appliquée et Radar v14 actif. Le flux public a répondu HTTP 200 et l’évaluation
  a refusé une demande sans session (HTTP 401). Les droits directs sur les clés
  restent réservés au serveur. Aucun verdict réel publié. La validation en direct
  demande une clé API DeepSeek et un solde utilisable. [Documentation de l’API](https://api-docs.deepseek.com/).

### 03/12/2026 — Navigation haute et délégation administrateur

- **Fichiers** `frontend/index.html`, `styles.css`, `app.js`, `account.js`,
  `connections.js`, `radar.js`, les deux Edge Functions, les migrations de
  l’équipe et les tests de comptes et de stockage.
- **Usage** la barre haute remplace le volet latéral. **Ma veille** est centrée
  et **Connexions** se trouve dans le menu Compte. Le propriétaire administre les
  rôles dans **Mon compte → Membres et permissions**. Le rattachement exige un
  compte déjà inscrit. Les administrateurs délégués utilisent les mêmes clés
  et quotas. Les espaces de veille restent individuels.
- **Vérification** tests avec deux administrateurs délégués dans le même espace,
  retrait des droits, accès direct refusé, changement de mot de passe et export
  statique. Les fonctions Accounts v3 et Radar v16 ainsi que les deux migrations
  sont déployées. La modification du mot de passe est vérifiée en test avec un
  service simulé.
- **Limite** la création des quatre comptes avec le mot de passe commun a été
  bloquée par la validation automatique. Aucun identifiant personnel ni mot de
  passe provisoire n’est inclus dans le dépôt ou l’export.

### 03/12/2026 — Gipsy, des genres aux œuvres

- **Fichiers** `data/public/gipsy.json`, `backend/edge/gipsy.js`, le routeur et le
  client Gipsy, Connexions, l’export Pages, la migration Perplexity et les tests.
- **Collecte** le catalogue d’amorçage comprend des œuvres originales créditées
  de WEBTOON, Wattpad, Royal Road et Tapas. Gipsy consulte les sources du Radar
  disponibles sur la requête ; les fiches n’affichent que les mentions correspondant
  au titre. Les volumes ponctuels sont documentés et conservés dans leur unité.
- **Élargissement** avec une clé Perplexity et l’accès DeepSeek, la recherche peut
  examiner jusqu’à 60 liens initiaux, soumettre jusqu’à 42 fiches distinctes au
  contrôle et vérifier jusqu’à huit œuvres par recherche. Les nombres sont des bornes,
  pas des résultats garantis. Plafond applicatif de 80 appels Perplexity par jour et
  quota DeepSeek partagé. Le même relevé est réutilisé 24 heures par compte, sauf
  actualisation explicite. Pistes, références adaptées et droits restent distincts.
- **Modèle** l’ajustement réutilise la méthode exponentielle sur les consultations
  hebdomadaires de la page Wikipédia anglophone de chaque genre, sur 4, 6 ou 8
  semaines. Ce périmètre mesure l’attention pour ces pages. Les vues YouTube, les
  mentions et les compteurs d’œuvres ne sont pas additionnés ni injectés dans ce score.
  Les sous-genres utilisent une correspondance lexicale avec la requête, puis les
  fiches donnent l’auteur, la source et les preuves d’adaptation disponibles.
- **Vérification** 16 fiches, 7 adaptations confirmées, 8 séries Wikimedia réelles
  de 6 semaines sur le contrôle du 03/12. Tests du rejet des dérivés non retenus,
  des homonymes, de la provenance et du score. Radar v17 actif et route privée
  vérifiée sans session. Les appels Perplexity et DeepSeek du nouveau parcours ont
  été testés avec des réponses simulées. La recherche enrichie en direct exige une
  clé Perplexity ; les intégrations natives Wattpad, WEBTOON et TMDB restent à obtenir.

### 03/12/2026 — Palette graphite et beige doré Mediawan

- **Fichiers** `frontend/styles.css` et ce README.
- **Choix** barre haute graphite, contrôles beige doré, surfaces blanc chaud en
  clair et charbon en sombre. Le doré souligne les états actifs, l’encadré À la une
  et les scores Gipsy. Les teintes ont été approchées à partir de la capture fournie.
- **Vérification** dans Edge à 1 440 et 390 px en clair et sombre, sans
  débordement horizontal ni exception JavaScript. Le texte d’accent sur la
  surface de l’encadré atteint un contraste de 6,39:1 en clair et 9,78:1 en sombre.

### 03/12/2026 — Accueil spécialisé et corpus de démonstration

- **Fichiers** accueil, modèle et recherche Gipsy, catalogue public et mise à jour
  de ses historiques, regroupement du corpus initial et tests.
- **Usage** la recherche publique filtre immédiatement des fictions en ligne
  documentées. Une session permet d’enrichir le relevé à la demande. Les
  fanfictions remaniées renvoient à leur première version documentée et à
  l’œuvre indépendante ; les reprises non documentées restent exclues.
- **Mesures** sept pages Wikipédia identifiées, 476 observations quotidiennes.
  Le modèle exponentiel s’applique aux œuvres, puis à la somme des consultations
  des mêmes œuvres sur les mêmes dates dans le sous-genre et le genre. La
  couverture, le R² et les données manquantes sont visibles. Il s’agit d’un
  indicateur d’attention pour l’œuvre et non d’un volume de lectures sur WEBTOON.
  Sur les nouvelles fiches, la recherche ne rattache une page Wikipédia que
  lorsque son titre et le crédit de l’auteur concordent avec l’œuvre de départ.
- **Démonstration** les 26 sujets existants sont regroupés selon leurs catégories.
  Au dernier relevé du corpus livré, les 366 observations Wikipédia de GTA 6
  donnent une hausse ajustée de 95,6 % par semaine sur la fenêtre de quatre
  semaines. Ce cas est conservé comme contrôle historique du modèle.
- **Vérification** recherche publique testée dans Edge à 1 440 et 390 px,
  avec identification de Reborn Rich, du filtre fanfiction et historique GTA 6
  dans la démonstration. Relevés par œuvre récupérés auprès de
  Wikimedia avec `node scripts/update_gipsy_history.js`. Fonction Radar v19 active.


### 03/12/2026 — Tendances des fictions fondées sur l’audience des plateformes

- **Fichiers** `backend/edge/gipsy-model.js`, `frontend/gipsy.js`, accueil et
  exports, `data/public/gipsy-audience.json`, `scripts/update_gipsy_audience.py`
  et tests de régression Gipsy. Les données historiques et leurs calculs sont
  conservés dans le corpus de démonstration.
- **Constat** les consultations de pages Wikipédia éclairent l’attention
  documentaire. Pour les fictions, la mesure porte sur les lectures, vues,
  lecteurs uniques, abonnements ou J’aime de la plateforme éditrice. Une seule
  observation cumulée, un rang, des J’aime sur des épisodes d’âges différents
  et des mentions de forum ne sont jamais introduits dans la régression.
- **Mesure** sur 4, 6 ou 8 semaines exactes et consécutives, le modèle ajuste
  `ln(1 + activité)` et affiche son taux ajusté par semaine. Les cumuls exacts
  sont convertis en nouveaux volumes par différence sur 7 jours. Un trou ou
  une baisse de compteur rend la différence inutilisable. Seuils de travail :
  croissance d’au moins +10 %, R² d’au moins 0,5, minimum de 100 lectures/vues/
  lecteurs ou 20 abonnements/J’aime sur la fenêtre, et hausse des deux dernières
  semaines par rapport aux deux précédentes. Les titres en baisse, stables ou
  irréguliers sont masqués. Les groupes additionnent les points de la même
  plateforme, métrique, période et périmètre sur une cohorte fixe d’au moins
  deux œuvres, y compris les baisses, puis indiquent le nombre couvert.
- **Données** 11 œuvres et crédits comparés au [classement WEBTOON anglophone](https://www.webtoons.com/en/ranking)
  consulté le 3 décembre 2026. Pour chaque progression de rang, le lien et
  le jour de consultation sont visibles. Les vues cumulées conservent
  les arrondis affichés par la source. Les compteurs de fiches peuvent avoir été
  mis à jour à des moments différents. La rubrique disparaît après 14 jours
  sans nouveau relevé. Aucun historique natif complet dans cet instantané.
- **Sources évaluées** [WEBTOON CANVAS](https://webtooncanvas.zendesk.com/hc/en-us/articles/48452348349332-CANVAS-Creator-Dashboard-FAQ)
  fournit aux créateurs des graphiques quotidiens, hebdomadaires et mensuels.
  [GlobalComix](https://globalcomix.com/news/details/413/creator-tips-and-tricks-25-how-to-read-your-globalcomix-analytics)
  propose aussi des données détaillées aux créateurs. L’API officielle de
  [Narō](https://dev.syosetu.com/man/rankapi/) répond en JSON et fournit des
  historiques d’engagement. Ses [conditions](https://dev.syosetu.com/site/guideline/)
  limitent les usages, dont le commercial et la redistribution. Son contenu
  n’est pas dans l’export Mediawan. Les forums servent au repérage, et les mentions
  restent distinctes du lectorat. Les tests de recherche sur Bluesky ont reçu
  HTTP 403. Aucun flux de lecture Wattpad ou Royal Road n’a été validé.
- **Automatisation** renseigner `GIPSY_AUDIENCE_FEED_URL` (et
  `GIPSY_AUDIENCE_FEED_TOKEN` si nécessaire) dans l’environnement du collecteur
  puis exécuter `python scripts/update_gipsy_audience.py`. Le collecteur
  attend un flux HTTPS autorisé et agrégé, avec un objet JSON `version: 1` et
  `records`. Chaque entrée contient `work` (`title`, `author`, `genre`,
  `subgenre`, `format`, `source`, `origin: original`), `platform`,
  `metric`, `kind: weekly|cumulative`, `scope` (p. ex. `english`),
  `url` de preuve publique sans secret, `exact: true`, `points: [[date, valeur]]`.
  La publication Pages doit utiliser uniquement des agrégats autorisés à
  être publics. Pour chaque métrique, les semaines complètes se terminent
  le même jour. Les points sont rattachés par identifiant de plateforme,
  jamais en rapprochant des titres. Les lignes sont fusionnées par date et
  les dernières semaines conservées. Aucun endpoint partenaire n’a été
  fourni et ce collecteur ne se connecte pas au tableau de bord privé d’un créateur.
- **Vérification** 56 tests Python et tous les tests JavaScript passent. Le
  test ciblé couvre les baisses, le rejet des valeurs arrondies, les cumuls,
  les semaines manquantes, l’expiration et les cohortes homogènes. Le flux
  partenaire a été testé en local avec des données de test et sans transfert.
  À 1 440 et 390 px dans Edge, les 11 fiches et les compteurs s’ouvrent,
  GTA 6 ne remonte pas dans les fictions, Reborn Rich reste dans les références,
  sans débordement horizontal ni exception JavaScript.


### 03/12/2026 — Webromans originaux Royal Road

- **Fichiers** `data/public/gipsy-audience.json`, modèle, affichage Gipsy, tests
  et README. Huit titres signalés dans [Rising Stars](https://www.royalroad.com/fictions/rising-stars)
  ont le label « Original » et des crédits vérifiés sur leur fiche. Les compteurs
  exacts de vues cumulées et d’abonnés proviennent du relevé de ce classement,
  consulté le 3 décembre. La présence dans Rising Stars est affichée sans
  variation chiffrée, les passages datés successifs n’étant pas disponibles.
- **Recherche** les termes significatifs doivent correspondre à la même fiche.
  « Star Wars » ne doit pas faire remonter « Emblem Wars ». Les deux plateformes
  sont nommées dans l’accueil et leurs signaux restent hors du modèle.
- **Vérification** 19 fiches et recherche testées dans Edge à 1 440 et 390 px,
  y compris la lecture des compteurs et l’ouverture de Reborn Rich depuis les
  références. Le test du modèle vérifie la séparation des plateformes,
  l’absence de score sans série et le rejet d’un faux positif lexical.


### 03/12/2026 — Potentiel d’adaptation avec DeepSeek

- **Fichiers** `backend/edge/adaptation.js`, route `gipsy-adaptation` du Radar,
  fiche Gipsy, résumés factuels dans le catalogue et le relevé, tests Radar.
- **Usage** connectez-vous, ouvrez une fiche puis « Évaluer avec DeepSeek ».
  L’avis présente un verdict, un genre et un sous-genre, un film ou une série,
  la technique conseillée (animation, prises de vues réelles, ou hybride),
  une alternative si elle est justifiée, le public conseillé et un point à
  vérifier. Les cibles jeunesse étayées sont signalées. L’âge éditorial est
  distinct du classement de la publication d’origine, affiché avec sa source.
- **Preuves** résumés reformulés d’après les fiches WEBTOON et Royal Road pour
  les 19 pistes et trois titres de la sélection initiale. Les nouvelles
  œuvres qualifiées par Perplexity peuvent fournir un extrait de leur fiche
  officielle. Les œuvres sans synopsis sont signalées avec des données
  insuffisantes, sans consommer d’appel. La clé partagée DeepSeek reste
  chiffrée côté serveur. Les 12 appels quotidiens existants restent partagés
  avec les autres analyses. Perplexity est facultatif pour évaluer une fiche.
- **Périmètre** [animation Mediawan Kids & Family](https://www.mediawan.com/en/animation),
  [fiction Mediawan](https://www.mediawan.com/fr/fiction) et cinéma du groupe.
  L’avis ignore les compteurs d’audience. L’état connu des adaptations continue
  de venir des preuves éditoriales et reste distinct de l’avis. Aucune
  validation des droits, du budget ou de la classification audiovisuelle.
- **Conservation** le serveur vérifie la session, identifie l’œuvre dans le
  catalogue ou dans les propres résultats de recherche du compte, puis
  réutilise le résultat tant que les preuves et les consignes restent
  identiques. Jusqu’à 40 avis dans une seule entrée de veille privée,
  sauvegardée avec révision et reprise en cas de conflit. Aucune migration.
- **Vérification locale** le test de la route couvre l’absence de session,
  l’identifiant inconnu, la clé absente, l’usage par un membre ordinaire,
  la fusion après conflit, l’appel commun à deux demandes et l’âge minimal.
- **Vérification en ligne** Radar v20 actif. Avec un compte de test temporaire,
  DeepSeek a évalué *Runt* et proposé une série d’animation pour les 10–15 ans,
  à approfondir. L’avis a été enregistré et le second accès a restitué le même
  avis. Session révoquée et compte de test retiré. Accès anonyme refusé.
  Les 56 tests Python passent. La fiche et le lien de connexion ont été
  contrôlés dans Edge à 1 440 et 390 px, sans débordement.


### 03/12/2026 — Catalogue, courbes comparatives et étiquettes

- **Fichiers** accueil et scripts d’affichage Gipsy, graphiques partagés,
  modèle Gipsy, catalogue public et relevé Wikimedia, collecteur d’historique,
  route Radar pour les étiquettes, exports et tests.
- **Import** 33 webcomics, webtoons et récits en ligne supplémentaires
  chargés depuis les métadonnées publiques de Wikipédia. L’introduction des
  articles a servi à vérifier le crédit et l’origine en ligne avant de
  rattacher leur identifiant. Le volume d’audience n’a joué aucun rôle dans
  la sélection. Le catalogue courant compte 72 œuvres, dont 40 disposent de
  6 744 relevés quotidiens Wikimedia. Chaque relevé contient le nombre de
  consultations de la page d’une œuvre ce jour-là.
- **Classement** les filtres distinguent le genre, le sous-genre, la
  source et le signal. À quatre semaines le relevé Wikimedia fait ressortir
  3 hausses, 3 baisses et 32 évolutions stables ou irrégulières. Sur le
  catalogue complet, 34 œuvres ont des données insuffisantes pour cette fenêtre.
  Les dimensions purement éditoriales et les adaptations connues restent visibles.
- **Courbes** chaque fiche dispose de 4, 6, 8, 12 ou 24 semaines, des valeurs
  exactes disponibles et de l’ajustement en pointillés quand la série est
  exploitable. Les consultations Wikipédia mesurent l’attention autour d’une
  œuvre. Les lectures, abonnements et autres mesures natives utilisent leur
  propre série. Lorsque plusieurs séries existent, l’option comparative
  présente des indices base 100 sur la fenêtre demandée. Aucune valeur manquante
  n’est remplacée par zéro. Aucun nouvel historique autorisé de lecture n’a
  été fourni pour ce lot.
- **Sources** chaque fiche prépare l’intégration publique Google Trends sur
  les mêmes dates, avec Web, YouTube, zone et autre terme en option. Le graphique
  est chargé au clic et un lien ouvre l’analyse avec ces paramètres. Les
  séries d’indices ne sont pas téléchargées par le radar. Google a répondu
  HTTP 429 dans Edge lors du contrôle de l’affichage du graphique. Les
  vidéos recherchées via YouTube affichent des compteurs par vidéo, conservés
  par le cache existant. Les recherches catalogue restent locales.
- **Étiquettes** type Genre, Sous-genre ou Thème. L’utilisateur choisit ou
  ajoute un libellé et peut filtrer ses propres étiquettes. Le serveur
  rapproche les variantes de casse et d’accent dans un même type et isole
  les étiquettes dans la veille de chaque compte. Aucun nouveau schéma.
- **Vérification locale** Chrome Edge en 1 440 et 390 px, avec 72 œuvres,
  filtre des baisses, ouverture d’une fiche, passage de 4 à 12 semaines,
  lien Trends sur YouTube et terme de comparaison. Tests du modèle sur les
  données publiques et tests de l’enregistrement des étiquettes.
- **Vérification en ligne** Radar v21 actif. Une étiquette a été créée,
  retrouvée et dédoublonnée avec un compte éphémère. La recherche YouTube
  Cursed Princess Club a retourné une vidéo, puis la même recherche a
  utilisé le cache existant. Accès anonyme aux étiquettes refusé. Session
  révoquée et compte de test supprimé. Les 56 tests Python et tous les
  tests JavaScript du dépôt passent.


### 03/12/2026 — Tendances par genre et fiche Purple Hyacinth

- **Fichiers** accueil, navigation, Radar, interface des fiches Gipsy, graphiques,
  CSS et relevé public Gipsy. L’accueil « Tendances » ouvre une vue consacrée
  aux genres sur `#fictions`. Les cartes ouvrent les sous-genres, puis les
  œuvres. La recherche est immédiate. La barre propose Recherche, Tri et
  Plus de filtres. Le catalogue est paginé par 12 œuvres.
- **Navigation et couleurs** `#radar` contient À la une et le tableau des
  sujets suivis. `#saved` ouvre Ma veille. `#home` redirige vers Tendances.
  La nouvelle palette ardoise et cyan est appliquée aux vues et aux dialogues
  en clair et sombre. Types de texte de 13, 15, 18 et 24 px, H1 adaptatif
  et graisses 400, 600 et 800. Les marqueurs d’ouverture sont dessinés par le CSS.
- **Données** 72 œuvres, 40 historiques Wikimedia, 6 744 relevés quotidiens
  et 20 fiches avec compteurs, dont 12 WEBTOON et 8 Royal Road. Purple Hyacinth
  rapporte 161,9 M de vues cumulées et 2 M d’abonnements affichés sur WEBTOON,
  ainsi que le statut « En pause ». La fiche expose les liens du titre, de
  l’entretien des créateurs et de la bande-annonce. La proposition de
  mini-série s’appuie sur le synopsis de WEBTOON et sur l’activité fiction
  de Mediawan. Les valeurs sont des compteurs publics arrondis.
- **Analyse** la fiche explique qu’une série datée est requise pour ajuster
  la courbe de Purple Hyacinth. DeepSeek a réellement recommandé une série
  en prises de vues réelles pour les 13–17 ans, avec l’avis « À approfondir ».
  Le second appel a retrouvé l’avis conservé. Le compte éphémère a été
  déconnecté puis retiré. La fonction Supabase et le schéma restent en v21.
- **Vérification** dans Edge à 1 440 et 390 px, visibilité séparée du Radar,
  des 26 sujets et de l’accueil, export CSV, navigation Ma veille/Compte,
  filtre en direct, ouverture et fermeture de la fiche, et courbe sur 4 puis
  12 semaines pour Cursed Princess Club. En hauteur, l’accueil passe de
  8 479 à 971 px sur ordinateur et de 10 680 à 2 101 px sur mobile. Trois
  contrôles sont visibles dans la barre et zéro `details` dans l’accueil.
  Aucune exception JavaScript ni débordement horizontal constatés.
  Captures locales `output/tendances-avant-1440.png`,
  `output/tendances-apres-1440.png`, `output/tendances-avant-390.png` et
  `output/tendances-apres-390.png`.


### 04/12/2026 — Types de sujets et analyse des sous-genres de fiction

- **Fichiers** accueil, navigation, Radar, fiche Gipsy, graphiques et modèle
  des fictions, palette et tests Gipsy. Le blanc, le marron et le noir de
  la palette Mediawan précédente sont rétablis. L’accueil montre d’abord
  Jeux vidéo et les autres types du relevé existant. Les liens de catégorie
  sélectionnent la bonne liste du Radar.
- **Fiction** les 62 sous-genres sont regroupés sous leurs 9 genres. Le lien
  d’un sous-genre affiche sa courbe exponentielle en premier, une période
  de 4 à 24 semaines, le taux, le R², les valeurs et la liste des œuvres
  comptées. Les fiches d’œuvres suivent. Le lien du sous-genre est partageable.
- **Calcul** une série de groupe additionne chaque semaine les mesures
  du même ensemble d’œuvres sur des semaines complètes. Les mesures
  de lecture et les consultations Wikipédia restent sur des séries
  séparées. La couverture change selon les dates et la disponibilité des
  relevés. Un groupe peut s’appuyer sur une œuvre et le signale. Sans
  période exploitable l’interface explique le manque et ouvre quand même
  les fiches. Aucun historique artificiel.
- **Vérification** dans Edge à 1 440 et 390 px, les sept types sont visibles.
  Jeux vidéo ouvre les quatre sujets filtrés dont GTA 6. Fiction rend
  les 62 cartes. Sur « Aventure spatiale », la courbe à quatre semaines
  utilise 3 des 5 œuvres, puis le passage à douze semaines recalcule la
  cohorte et la courbe. Le sous-genre « Enquête surnaturelle » indique
  l’absence de série exploitable, et la fiche Purple Hyacinth s’ouvre
  avec ses preuves. Le test Gipsy vérifie la somme par semaine, les séries
  distinctes et l’absence de courbe sans mesures. Aucun changement de schéma
  ni déploiement Supabase pour ce lot.

### 04/12/2026 — Récits en ligne et compréhension des scores

- `frontend/index.html`, `frontend/app.js`, `frontend/radar.js` et `frontend/gipsy.js` : libellé Récits en ligne, route historique conservée ; tri par score et scores négatifs visibles dans les cartes.
- `backend/edge/gipsy-model.js` : score signé en points, variation hebdomadaire multipliée par le R² et par 100. Les seuils de détection conservent leurs contrôles de volume, de cohérence et de récence. Pas de note sans série suffisante.
- `scripts/discover_gipsy.py` : inventaire sur plusieurs catégories Wikimedia avant filtrage des crédits et classification, sans critère d’audience. Le périmètre retient les œuvres publiées sur le Web dont le crédit est recoupable dans la fiche Wikimedia. Les sous-genres ajoutés sont des regroupements éditoriaux à partir des catégories et métadonnées publiques, et les droits restent à vérifier.

### 04/12/2026 — Historique par jour et croisement dans la fiche

- Sources archivées séparément. Wikimedia fournit les consultations quotidiennes des articles identifiés. Le modèle garde les semaines complètes. YouTube fournit les compteurs des vidéos correspondantes au moment de la recherche. Twitch fournit un instantané des directs. Le flux Google Trends France ne décrit que les tendances du moment ; le graphique embarqué d’une œuvre reste fourni séparément par Google.
- `frontend/fiction-charts.js` et `backend/edge/radar.js` : graphique hebdomadaire ajusté, relevés quotidiens consultables, diagnostic par série et lancement groupé des sources à l’ouverture pour les membres. Les visiteurs ont accès aux historiques publics. Le cache YouTube du compte et les quotas existants restent en place. Actualiser permet de relancer les sources.
- `database/20261204100100_gipsy_wikimedia_daily.sql` : recours à Supabase Cron et à un jeton dédié conservé dans Vault. Une seule tâche répartit les articles connus sur dix lots le matin de 08 h 25 à 08 h 43 UTC. Le service fusionne les nouvelles journées avec les jours déjà collectés. Le site conserve l’instantané statique de secours. La collecte n’utilise aucun crédit YouTube ou IA.
- Google propose jusqu’à cinq ans d’historique quotidien via son API alpha sur candidature : https://developers.google.com/search/apis/trends. Le site demande automatiquement le graphique embarqué en ouvrant une œuvre. Ce graphique dépend des réponses de Google ; aucun indice chiffré n’est estimé à partir du RSS ou de Wikipédia.

- Vérifications de livraison : 229 entrées Wikimedia candidates, 29 ajouts au fichier catalogue avant déduplication, 100 œuvres distinctes affichées, 68 séries et 11 806 points quotidiens dans l’instantané public. Le premier cycle Supabase déclenché manuellement a obtenu dix réponses HTTP 200 et 1 411 observations récentes dans les 68 séries. Elles recouvrent des journées de l’archive et ne s’additionnent pas au total affiché. La tâche est active. Une exécution à l’heure prévue reste à observer.
- Les fiches interrogent les vidéos YouTube de l’œuvre sur 26 semaines, sans restriction France. Le Radar général garde sa recherche de 7 jours. Seules les références correspondant au titre et à un crédit ou au contexte d’une publication en ligne sont affichées. Ce sont des compteurs de vidéos au moment du relevé. DeepSeek reste séparé sur demande pour l’avis d’adaptation. Les seules clés configurées sur le projet au contrôle sont YouTube et DeepSeek.
- À 1 440 px et 390 px, test réel sur Cursed Princess Club : 182 relevés Wikipédia, quatre vidéos liées affichées après connexion, pente −2,6 % par semaine, score −0,2 point et R² 0,10 sur quatre semaines. Changement de période, observation par jour, navigation et déconnexion vérifiés. Google a répondu HTTP 429 au graphique embarqué, y compris avec l’origine du site en requête directe. Le flux des recherches du moment répond séparément. Version Edge vérifiée : 23.

### 04/12/2026 — Historique Google Trends par SearchAPI

- Alternative au graphique public qui renvoie HTTP 429. `backend/edge/collectors.js` appelle l’API documentée SearchAPI pour obtenir des relevés datés. `backend/edge/radar.js` autorise seulement les fiches reconnues et les périodes, zones et types proposés dans le site. La clé partagée est chiffrée côté serveur, transmise en en-tête et gérée dans `frontend/connections.js`. Documentation : https://www.searchapi.io/docs/google-trends.
- `database/20261204115500_searchapi_trends_history.sql` : résultat réutilisé trois jours par tous les membres pour les mêmes critères, un seul appel simultané par recherche, conservation jusqu’à trente jours et plafond du radar de dix appels partagés par jour. Actualiser permet de relancer. En cas d’erreur amont, le relevé précédent reste consultable lorsque disponible.
- `frontend/fiction-charts.js` : après connexion, la fiche demande l’historique à l’ouverture. Un bouton applique les changements de période, de zone ou de type de recherche et compare deux termes dans la même requête. La courbe et le tableau gardent les indices sur 100 ; les valeurs indiquées « < 1 » laissent un trou. Il n’y a pas d’interpolation sur les périodes sans mesure. L’intégration publique reste disponible à la demande.
- `tests/test_gipsy.js` vérifie le contrat d’appel, les valeurs zéro ou inférieures à un, les périodes et le 429 avec réponses simulées de test. L’environnement et le projet consultés ne contiennent aucune clé SearchAPI ; les indices réels de ce fournisseur restent à vérifier après saisie.
- Migration Supabase appliquée et fonction Radar v24 déployée. Le test SQL transactionnel a vérifié la réservation, le refus d’un appel concurrent, la réutilisation et les droits de la fonction ; aucune donnée de test conservée. Dans Edge à 1 440 et 390 px, les courbes et la comparaison de deux termes ont été vérifiées avec des réponses de test isolées. L’absence de clé a été vérifiée sur l’API déployée depuis un compte membre, puis le compte de contrôle a été déconnecté.

### 04/12/2026 — Résultats par mesure et recherche Google Trends dans le Radar

- Cartes, filtres, fiches et recherche croisée montrent les consultations de pages et leurs unités. Les liens de preuve, la méthode, les exports et les clés de source restent traçables. Pas de changement de calcul.
- `frontend/google-trends.js` partage le rendu des indices avec les fiches et la recherche croisée. L’onglet Google Trends accepte un sujet libre, avec une fenêtre de 4 à 24 semaines, puis affiche la série dans le site. La recherche croisée utilise quatre semaines en France. `backend/edge/radar.js` valide le sujet et emploie le cache SearchAPI existant. Les recherches actuelles du flux Google restent consultables sans clé.
- `tests/test_cross_search.js` contrôle le sujet canonique, les périodes rejetées, l’authentification, les points retournés et la réutilisation entre membres sur une réponse SearchAPI simulée. Contrôle amont réel : RSS Google Trends HTTP 200, SearchAPI HTTP 401 sans clé. Le raccordement du compte SearchAPI attend toujours sa clé.
- Radar Edge v25. Vérifié dans le navigateur à 1 440 et 390 px : filtrage des recherches réelles du flux Google, demande d’historique sans clé avec message d’activation, courbe historique avec réponse de test, fiche d’œuvre avec mesures et libellés neutres. La clé SearchAPI reste absente de la configuration partagée.
- Le lancement d’un historique dans l’onglet Google Trends utilise le graphique public de Google lorsque le membre n’est pas connecté ou que SearchAPI est absent. Le fichier Pages généré autorise expressément ce cadre externe. Le navigateur peut ainsi l’afficher lorsque Google répond avec des données. Les autres cadres restent soumis à la politique existante.

### 04/12/2026 — Actor Apify pour les historiques Google Trends

- `backend/edge/collectors.js` appelle l’Actor `apify/google-trends-scraper` d’identifiant `DyNQEYDj9awfGQf9A` via l’API officielle Apify. Les paramètres proviennent de la fiche ou du Radar. Les comparaisons n’affichent que les points dont les termes partagent la même série. Les valeurs partielles, absentes ou indiquées « < 1 » restent absentes. Aucun tableur d’exemple, serveur MCP ou paquet supplémentaire.
- `backend/edge/radar.js` privilégie Apify dès que son jeton est enregistré. La base réutilise le cache partagé et conserve l’identifiant du lancement pour reprendre la même collecte après fermeture de la fiche. Délai Apify limité à 120 secondes, plafond de 0,05 USD par lancement transmis à Apify et 10 nouveaux lancements maximum par jour dans le radar.
- `database/20261204130000_apify_trends.sql` : jeton chiffré via la gestion existante des connexions ; suivi de la collecte et lecture du jeu de résultats côté serveur. Les paramètres et le jeton de l’exemple ne sont pas repris. `frontend/connections.js` et `frontend/index.html` : saisie et test du jeton par l’administrateur. Le test du jeton vérifie l’API Apify sans lancer l’Actor.
- L’identifiant de l’Actor a été confirmé par l’API publique d’Apify. L’extrait transmis contient un emplacement de jeton ; une exécution réelle demande un jeton Apify valide.
- Migration Supabase appliquée et Radar Edge v26 déployé. Le test SQL transactionnel a confirmé le suivi du même lancement, l’exclusion des interrogations concurrentes et la réutilisation des valeurs. Le test de l’API confirme qu’un second membre réutilise le même lancement sans mobiliser SearchAPI. À 1 440 et 390 px, les courbes et l’attente ont été contrôlées avec réponses de test isolées. Apify répond 401 sans jeton et le formulaire déployé l’attend ; aucun lancement facturable réel effectué.

### 04/12/2026 — Analyse DeepSeek lancée depuis la fiche

- **Fichiers** `frontend/gipsy.js`, `backend/edge/adaptation.js`,
  `backend/edge/radar.js` et tests Radar.
- L’analyse part au clic pour une œuvre et la période affichée. Le serveur
  transmet les séries réellement collectées, leur couverture, les résultats du
  modèle exponentiel et les limites qui expliquent un score faible ou négatif.
  Les compteurs de lecture et les vidéos déjà relevées sont des instantanés.
- L’avis explique le lien avec les activités publiques de Mediawan, propose
  une piste éditoriale si le synopsis le permet et indique quoi vérifier.
  L’état connu d’une adaptation est communiqué au modèle. Le score reste
  indépendant de cet avis. Aucun appel de collecte Google Trends n’est déclenché
  par le bouton. L’index Google Trends affiché dans la fiche reste consultable
  séparément.
- Les avis sont privés, réutilisés pour des données identiques et conservés dans
  la limite des 40 dernières analyses du compte. Une fiche sans synopsis ni
  mesure exploitable ne consomme aucun appel DeepSeek.

- **Vérifications locales** — Tests JavaScript et 56 tests Python réussis.
  Le test Radar vérifie les périodes distinctes, le cache et le score négatif.
  Dans Edge, ouvrir la fiche ne déclenche aucun appel d’analyse. Choisir
  8 semaines puis cliquer déclenche une seule requête et affiche les deux volets.
  Les réponses DeepSeek ont été simulées pour ces vérifications. Le frontend
  et la fonction Radar doivent être déployés ensemble pour rendre cet avis
  disponible sur le site public.

### 04/12/2026 — Précédents audiovisuels dans l’analyse manuelle

- **Fichiers** `backend/edge/adaptation-precedents.js`, `backend/edge/adaptation.js`,
  `frontend/gipsy.js`, `data/public/gipsy.json` et tests Radar.
- **Référentiel** — 30 cas retenus dans la liste fournie, avec liens
  d’éditeurs, de diffuseurs ou du Korean Film Council. Un même titre peut avoir
  plusieurs formats. *True Beauty* est marqué adapté dans le catalogue
  existant ([WEBTOON](https://about.webtoon.com/press-release/67) et
  [Crunchyroll](https://www.crunchyroll.com/id/news/announcements/2024/8/19/true-beauty-english-dub-reveals-cast-crew-release-date)).
  *The 8 Show* réunit les webtoons *Money Game* et *Pie Game*
  ([Netflix](https://about.netflix.com/en/news/the-8-show-da-launch-asset)).
  *Our Beloved Summer* est écarté car le webtoon est un prequel du drama
  ([bande-annonce WEBTOON](https://www.youtube.com/watch?v=QHLvfinIx8M)).
  *Badland Hunters* est écarté des adaptations directes de *Pleasant Outcast*,
  la filiation étant contestée par son réalisateur
  ([entretien du réalisateur](https://thenerdsofcolor.org/2024/01/25/director-myeong-haeng-heo-and-star-don-lee-says-badland-hunters-is-more-than-an-action-movie/)).
  Le référentiel est une sélection vérifiée de la liste, qui peut être étoffée.
- **Analyse** — Le genre filtre les exemples, puis les éléments de récit
  classent les comparables. DeepSeek justifie le genre envisagé et donne
  au plus deux parallèles avec, pour chacun, un point transférable et une
  différence. Les liens sont repris du référentiel côté serveur. Un parallèle
  faible laisse l’œuvre en veille. Une adaptation, une annonce ou une
  option documentée bloque la recommandation de développement et impose
  l’examen des droits avant une éventuelle opération.
- **Limites** — Corpus de cas positifs, principalement coréens. Aucun
  taux de réussite ni disponibilité des droits ne peut en être déduit.
  Pas de modification des scores d’audience. Parcours toujours déclenché à la
  demande, par œuvre.

- **Vérifications locales** — Tests JavaScript et 56 tests Python réussis.
  Le test Radar vérifie le filtrage par genre, l’exclusion de l’œuvre elle-même,
  le rejet des références inventées et l’orientation des œuvres déjà adaptées.
  Edge confirme le lancement manuel et l’affichage du genre et des liens.
  Les appels DeepSeek des tests sont simulés. Le frontend et la fonction Radar
  doivent être publiés pour rendre la mise à jour disponible sur le site.

### 04/12/2026 — Grille éditoriale administrateur et crédits par œuvre

- **Fichiers** — `frontend/index.html`, `frontend/connections.js`,
  `frontend/gipsy.js`, `frontend/styles.css`, `backend/edge/editorial-criteria.js`,
  `backend/edge/editorial.js`, `backend/edge/adaptation.js`,
  `backend/edge/radar.js`, `backend/edge/gipsy.js`,
  `backend/edge/work-credits.js`, tests et migration
  `20261204143000_editorial_policy_and_work_credits.sql`.
- **Grille** — Le panneau Compte est réservé au propriétaire et aux
  administrateurs délégués. Les critères couvrent les crédits et les droits,
  le public et la classification, le récit et le format, la compatibilité avec
  les activités de Mediawan et la qualité des preuves. Les administrateurs
  peuvent enregistrer des priorités complémentaires, partagées par l’équipe.
  Les avis nouveaux reflètent ces priorités et les crédits collectés. La grille
  conserve une vérification des droits avant toute exploitation.
- **Crédits** — À l’ouverture d’une fiche connectée, l’API Search de Perplexity
  recherche des crédits publics. La fiche distingue les rôles de l’original et
  ceux d’une adaptation confirmée ou annoncée. Elle présente un lien par
  résultat retenu et indique les résultats insuffisants. Seuls les crédits
  explicites dans les extraits, rattachés à l’œuvre sur une source admissible,
  sont proposés. Une fiche ou un extrait peu détaillé peut laisser des rôles
  inconnus. Le cache partagé réutilise le relevé pendant 30 jours, ou 7 jours
  si aucun crédit n’a été extrait. Les appels Perplexity restent soumis au
  quota existant. L’avis DeepSeek se déclenche au clic.
- **Mise en ligne** — Appliquer la migration avant de déployer Radar et les
  fichiers publics correspondants. Contrôle du 4 décembre sur le projet
  Supabase existant : aucun identifiant Perplexity enregistré. Les crédits
  réels via ce projet attendent sa configuration dans Connexions.
- **Vérifications locales** — Tests JavaScript et 56 tests Python réussis.
  PostgreSQL en mémoire vérifie les accès serveur, la protection des
  paramètres, les conflits de révision et le cache de crédits. Le test Radar
  confirme l’envoi à DeepSeek des priorités et des crédits trouvés et vérifie
  le rejet des homonymes. Dans Edge, le panneau est modifiable en session admin
  et masqué en session membre. L’ouverture de fiche lance Perplexity et le bouton
  lance DeepSeek, avec des réponses de test.

### 04/12/2026 — Courbe croisée, pertinence et relevés vidéo

- **Fichiers** — `backend/edge/gipsy-model.js` pour le calcul partagé,
  `backend/edge/radar.js` et `backend/edge/collectors.js` pour la collecte,
  `backend/edge/adaptation.js` pour l’analyse manuelle,
  `frontend/gipsy.js`, `frontend/fiction-charts.js`, `frontend/index.html`,
  migration `20261204150000_work_trends_and_youtube.sql` et tests.
- **Courbe croisée** — Apify fournit les indices de recherche Google Trends.
  Moyenne hebdomadaire pour les indices quotidiens, somme hebdomadaire pour les
  consultations et relevés de lecture dans leur unité. Pour l’indice croisé,
  seules les semaines communes et complètes sont retenues. Chaque source est
  ramenée à 100 en moyenne sur la fenêtre, puis les indices sont moyennés à
  parts égales avant l’ajustement exponentiel. Les sources visibles dans la
  fiche dépendent de la zone et du type de recherche choisis. Le tri catalogue
  réutilise les historiques sans terme comparé, en mode Monde / Sur le Web.
  Une série Google Trends seule peut fournir un score. Sans historique
  suffisant, le score reste indisponible. Les indices Google Trends de requêtes
  distinctes ne sont pas additionnés entre œuvres.
- **YouTube** — « Relancer la recherche YouTube » cherche le titre de l’œuvre
  et vérifie le contexte des résultats. Les relevés des compteurs publics
  sont conservés par vidéo et par jour, puis purgés au bout de 29 jours.
  Une date de publication date la vidéo. L’historique de ses vues commence
  au premier compteur effectivement relevé. Les vues YouTube restent séparées
  des indices Google Trends et du score exponentiel.
  [Compteurs YouTube Data API](https://developers.google.com/youtube/v3/docs/videos)
  et [règles de conservation](https://developers.google.com/youtube/terms/developer-policies).
- **Mise en ligne** — Appliquer la migration avant de déployer Radar et
  les fichiers publics. Le cache conserve les résultats des visites.
  La collecte Google Trends et les relances YouTube utilisent les connexions
  et quotas communs existants.
- **Vérifications locales** — Tests JavaScript et 56 tests Python réussis.
  Le modèle vérifie les dates communes, l’absence d’interpolation, le score
  Google Trends seul et le rejet d’une fenêtre incomplète. PostgreSQL en
  mémoire vérifie les droits, la déduplication quotidienne et la date
  limite des relevés. Edge confirme le tri par pertinence et les deux
  graphiques avec des réponses de test. L’essai des nouvelles routes
  avec les fournisseurs réels dépend du déploiement.

### 04/12/2026 — Fictions originales : catalogue élargi et score par sous-genre

- **Fichiers** `scripts/discover_gipsy.py`, `data/public/gipsy.json`,
  `data/public/gipsy-history.json`, nouveau `backend/edge/gipsy-scores.js`,
  `frontend/gipsy.js` (cartes des genres), `frontend/fiction-charts.js` (page
  du sous-genre), `backend/edge/gipsy.js`, `backend/app.py`, `scripts/build_pages.py`,
  `tests/test_gipsy.js` et nouveau `tests/test_gipsy_scores.js`.
- **Demande de Wael** importer le plus de données possible sur la fiction originale,
  puis exploiter le modèle exponentiel pour noter chaque sous-genre et chaque œuvre.
  Avant ce lot, seules les œuvres avaient un score ; les cartes de sous-genres
  n’affichaient qu’un nombre d’œuvres.
- **Import** l’inventaire Wikimedia passe de 10 à 39 catégories : webtoons par genre
  et par pays, webcomics par genre (dont LGBTQ+, scolaire, historique, travail),
  webcomics et webtoons publiés en recueil, webromans Shōsetsuka ni Narō, Kakuyomu
  et coréens. Pagination des grandes catégories et relances sur délai réseau.
  1 509 pages examinées, 213 œuvres ajoutées (82 → 295 dans le catalogue, 313
  œuvres affichées avec les relevés de plateformes). Mêmes filtres : crédit d’auteur
  recoupé dans l’introduction, dérivés et œuvres « based on » écartés. L’auteur
  d’un webroman est lu dans le bloc `animanga/Print`.
- **Adaptations** un bloc `animanga/Video` de l’infobox marque l’œuvre « adaptée »,
  avec Wikipédia comme preuve. Cela concerne 98 des 213 ajouts (92 animés, 6 en
  prises de vues réelles). Ces œuvres restent notées, mais sortent des pistes. Une
  adaptation décrite seulement dans un autre article n’est pas détectée.
- **Historiques** `node scripts/update_gipsy_history.js` : 200 séries Wikipédia par
  œuvre et 33 789 points quotidiens, contre 68 et 11 806 auparavant. Il s’agit
  toujours d’attention documentaire, pas de lectures sur les plateformes.
- **Score des sous-genres et des genres** même formule que pour les œuvres (variation
  hebdomadaire ajustée × R² × 100), appliquée à la somme hebdomadaire d’une cohorte
  fixe. Les seuils de volume et de confirmation récente sont repris à l’identique.
  Sur 4 semaines au 4 décembre : 51 sous-genres sur 78 et 189 œuvres sont notés.
  Les 27 autres restent « Score indisponible ». Une cohorte d’une seule œuvre
  reste signalée comme telle.
- **Correctif** la recherche serveur s’arrête à 80 œuvres. Les œuvres trouvées par
  Perplexity passent désormais avant cette limite, sinon un catalogue élargi les
  écartait.
- **Vérification** tous les tests JavaScript passent, y compris le nouveau test des
  scores (hausse, baisse, absence de relevé, fenêtre incomplète, tri).
  `pytest` n’est pas installé sur ce poste, les tests Python n’ont donc pas été
  relancés. Dans Edge en local (aperçu `backend/app.py`), les 78 cartes et la page
  « Aventure spatiale » (102,8 pt, 2/4 œuvres) affichent leur score.
- **Mise en ligne** ce premier import a été vérifié localement. La collecte
  quotidienne Supabase utilisera le catalogue élargi après publication de Radar.
  La mise à jour de la couverture est décrite dans le lot suivant.

### 04/12/2026 — Original Fiction et chargement de tous les scores

- **Fichiers** — Libellés dans `frontend/index.html`, `app.js` et `radar.js`,
  couverture et accès aux scores dans `frontend/gipsy.js`, cohorte partagée dans
  `backend/edge/gipsy-scores.js`, import et archives dans `scripts/discover_gipsy.py`,
  `scripts/update_gipsy_history.js` et `data/public/gipsy*.json`.
- **Catalogue** — Les 213 œuvres de l’inventaire élargi sont intégrées. Original
  Fiction affiche 309 originaux et garde quatre réécritures documentées dans
  leur sélection. Une reprise avec `node scripts/update_gipsy_history.js --missing-only`
  a ajouté 85 historiques, dont quatre articles rapprochés par titre et auteur.
  Le total d’archive est de 285 séries et 48 216 points. Original Fiction en
  présente 281 et 47 488, du 5 juin au 3 décembre. La récupération utilise les
  consultations [Wikimedia](https://doc.wikimedia.org/generated-data-platform/aqs/analytics-api/reference/page-views.html).
- **Compteurs de lecture** — Six affichages WEBTOON ont été ajoutés, avec URL,
  date et arrondi d’origine, pour Space Boy, The Kiss Bet, The Mafia Nanny,
  Marionetta, Cursed Princess Club et Sweet Home. Ces relevés sont ponctuels.
- **Scores** — Les cartes se chargent avec le score calculable, avant même
  l’ouverture d’une fiche. **Voir tous les scores** ouvre les résultats triés.
  À 4, 6, 8, 12 et 24 semaines, la couverture de l’instantané est respectivement
  de 266, 257, 250, 244 et 216 œuvres. Sur quatre semaines, 9 genres sur 10
  et 51 sous-genres sur 74 ont un score de cohorte. Les données manquantes
  sont signalées sur les cartes et via le filtre existant.
- **Vérifications locales** — Tests JavaScript et 56 tests Python réussis.
  Edge confirme le nouveau nom, la couverture de 266 sur 309, le tri par score
  et le filtre des œuvres sans score. 364 points de deux séries nouvellement
  prises en compte ont été comparés à la réponse Wikimedia. Le déploiement
  du site et de Radar reste à effectuer.

### 04/12/2026 — Synopsis sourcés et historique par œuvre

- **Fichiers** — `backend/edge/work-synopsis.js`, `gipsy.js`, `radar.js` et
  `adaptation.js`, `frontend/gipsy.js`, `frontend/fiction-charts.js`, test Radar
  et migration `20261204153000_work_archive.sql`.
- **Synopsis** — À l’ouverture en session connectée, le radar vérifie la page
  de l’œuvre, puis consulte la section de récit ou un passage narratif de
  l’introduction. Pour une page sans synopsis, Perplexity peut retrouver un
  bref extrait de la fiche d’origine ou d’une source dont le titre et
  l’auteur concordent. La source et la date sont conservées. Les résultats
  trouvés sont réutilisés, et une recherche vide peut être relancée depuis la
  fiche. DeepSeek reçoit l’extrait sourcé lorsqu’on demande une analyse.
- **Archivage** — Les nouveaux relevés de consultation, résultats YouTube,
  relevés des autres sources, historiques Google Trends et crédits restent
  consultables dans la fiche, avec leur date et leur provenance. Les avis
  DeepSeek et leurs événements restent isolés par compte. Les relevés YouTube
  suivent la fenêtre de conservation de 29 jours. Les réponses déjà en
  cache sont dédupliquées, et certaines collectes réutilisent leur relevé
  de fiche pendant douze heures. Les archives se lisent par groupes de trente.
- **Contrôle réel** — L’API MediaWiki a retourné un passage narratif vérifiable
  pour Space Boy. Le titre et la révision de la page ont été contrôlés.
  Perplexity et DeepSeek sont testés avec des réponses de contrôle dans la suite.
- **Vérifications locales** — Suite JavaScript et 56 tests Python réussis.
  Les tests SQL contrôlent la déduplication et l’accès par compte. Edge a
  vérifié l’affichage du synopsis, la réouverture d’un relevé et le
  déclenchement de DeepSeek au clic, sans erreur JavaScript.
- **Mise en ligne** — Appliquer la migration d’archive avant de déployer Radar
  et le frontend. L’ancienne version publique ne charge pas encore ce
  synopsis ni l’historique de fiche.

### 04/12/2026 — Recherche ciblée Google Trends via Apify

- **Fichiers** — `backend/edge/radar.js`, `collectors.js`, la vue Google Trends et
  ses appels dans `frontend/`, l’écran Connexions et les tests de recherche.
- **Parcours** — Une recherche du Radar ou d’une fiche envoie le sujet à Apify.
  Les indices s’affichent dans le site, avec la période et un lien vers la même
  requête. Dans une fiche, la relance de toutes les sources inclut Apify. Les
  nouvelles séries de l’œuvre sont conservées avec le relevé, et les mêmes
  paramètres réutilisent le cache partagé. SearchAPI et le cadre public ont été
  retirés du parcours actif. Le flux RSS reste accessible aux anciennes versions.
- **Vérification** — Supabase confirme le jeton configuré. Le rendu SVG et le lien
  ont été vérifiés avec les 28 points réels déjà collectés pour GTA 6. Les tests
  JavaScript couvrent aussi le lancement ciblé, le cache commun et l’absence de
  points. Aucun nouveau lancement Apify distant effectué. Export Pages construit.
- **Mise en ligne** — Appliquer la migration d’archive du changement précédent,
  puis déployer Radar et le frontend. Aucune nouvelle migration propre à Apify.

### 04/12/2026 — Charte graphique v1 appliquée

- **Fichiers** `frontend/styles.css` (variables en tête, bloc « Charte graphique v1 »
  en fin de fichier), lien Google Fonts de `frontend/index.html`, et une ligne de
  `backend/edge/gipsy-model.js` (un score arrondi à zéro ne s’affiche plus « -0 »).
- **Choix** palette, typographies et filets de la charte. Le bandeau haut passe en
  papier avec un filet d’encre de 2 px. Les scores sont en chiffres Archivo. Le
  filtre actif et les identifiants sont sur aplat kraft. La variante sombre est
  dérivée des mêmes teintes, la charte ne décrivant que le clair. Aucun JavaScript
  modifié pour l’habillage : les couleurs des courbes passent par CSS.
- **Vérification** Edge en local, clair et sombre, Tendances, Original Fiction,
  page d’un sous-genre et Radar à 1 440 px. Émulation mobile à 390 px sans
  débordement horizontal (`scrollWidth` = 390) sur Tendances, Original Fiction et
  le sous-genre. Une capture Edge sans interface à 390 px paraît coupée, car la
  fenêtre est en réalité d’au moins 500 px : seule l’émulation fait foi.

### 04/12/2026 — Fictions adaptables : lauréats Wattys et webtoons coréens

- **Demande de Wael** importer des fictions originales adaptables à l’audiovisuel,
  notamment pour les plateformes de streaming façon K-drama, et des œuvres Wattpad.
  Une grande partie du catalogue Wikimedia était surtout constituée de fictions,
  sans signal d’adaptabilité.
- **Wattpad** `scripts/import_wattys.py` reprend 35 œuvres citées dans les
  communiqués officiels des Watty Awards 2021 à 2025 (company.wattpad.com). Les
  lauréats y sont « examinés en priorité pour séries, films et édition » par
  Wattpad WEBTOON Studios : c’est le signal retenu, stocké dans `award` avec le
  lien du communiqué. Les lectures annoncées par Wattpad sont datées du communiqué.
  Les adaptations déclarées sont reprises : *Culpa Mía*, *Perfect Addiction* et
  *Boot Camp* adaptés en film, *I’m a Gay Wizard* en série en développement.
  Sans résumé dans le communiqué, le genre reste « à préciser ». Les pages
  d’histoires de wattpad.com ne sont pas collectées automatiquement (conditions
  d’utilisation) et ces œuvres n’ont pas d’historique Wikipédia, donc pas de score.
  Recherche « wattys » : 35 fiches.
- **Corée du Sud** `scripts/import_korean_wikidata.py` interroge Wikidata
  (webtoons Q7978994, webromans coréens Q104902491, pays de l’œuvre Corée du Sud,
  auteur crédité requis). Sur 329 œuvres coréennes : 37 ajoutées, dont 25 déjà
  adaptées, qui servent de précédents, et 6 fiches existantes complétées (pays,
  adaptation). Le « profil K-drama » (mot-clé `profil kdrama`) signale une œuvre
  sans adaptation connue dont le genre compte au moins 3 œuvres coréennes déjà
  adaptées en série dans ce jeu. 4 œuvres le portent. C’est un indicateur de
  précédents, pas une prédiction ni une disponibilité des droits. Les genres
  Wikidata sont incomplets : 27 adaptations en série restent sans genre exploitable.
- **Historiques** 303 séries Wikipédia et 51 441 relevés quotidiens après
  `node scripts/update_gipsy_history.js`.
- **Vérification** `test_gipsy_scores.js`, `test_radar.js`, `test_radar_storage.js`
  et les autres tests JS passent. `test_gipsy.js` (`searchTrendsHistory is not a
  function`) et `test_cross_search.js` échouent aussi avec l’ancien catalogue : ils
  dépendent des modifications de `collectors.js` et `radar.js` en cours chez ChatGPT.
- **Limites et suite** Wikipédia anglophone et Wikidata couvrent surtout des œuvres
  coréennes déjà adaptées. Les vraies pistes K-drama (Naver Webtoon, KakaoPage) n’ont
  pas d’API publique. Lire la Wikipédia coréenne demanderait d’ouvrir le collecteur
  `storyHistory` de `backend/edge/gipsy.js` à ko.wikipedia : il est aujourd’hui
  limité à en.wikipedia.

### 04/12/2026 — Wikipédia coréenne dans le collecteur d’historiques

- **Fichiers** — `backend/edge/gipsy-model.js` (`wikiArticle`), `backend/edge/gipsy.js`
  (`storyHistory`), `frontend/fiction-charts.js` (lien source),
  `scripts/import_korean_wikipedia.py`, `data/public/gipsy.json` et `gipsy-history.json`.
- **Convention** — Un article `ko:Titre` désigne la Wikipédia coréenne ; sans préfixe,
  l’anglaise. Le collecteur interroge alors `ko.wikipedia` et note `project:"ko"`.
  Les clés d’historique, l’archive statique et la collecte quotidienne Supabase restent
  inchangées. Les courbes coréennes forment une cohorte distincte
  (`wikimedia|ko|pageviews`), car les publics coréen et anglophone ne s’additionnent pas.
- **Import** — Les catégories Naver, Kakao, Lezhin, Comico, les webtoons et les
  webromans sud-coréens donnent 450 pages, dont 344 avec une infobox et un auteur.
  293 œuvres sont ajoutées et 6 fiches existantes reliées à leur article coréen.
  Les adaptations viennent de trois sources : le bloc drame ou film de l’infobox, les
  catégories coréennes de drames et de films tirés de webtoons ou de webromans (via
  le champ 원작 de l’article d’adaptation) et Wikidata P144. 38 œuvres sont adaptées
  en série et 3 en film. 168 œuvres portent le profil K-drama, selon la même règle
  que l’import Wikidata. 82 restent en « genre à préciser » : ni le champ 장르 ni les
  catégories de la page ne donnent de genre.
- **Historiques** — `node scripts/update_gipsy_history.js --missing-only` : 299
  historiques chargés, 57 œuvres sans relevé. Au total : 602 séries et 101 224 points.
- **Vérification** — Tous les tests JS passent. Le tableau des scores se calcule
  avec les nouvelles cohortes.
- **Mise en ligne** — Redéployer la fonction Radar pour que la collecte quotidienne
  lise les articles `ko:`. L’ancienne version les interrogerait sur en.wikipedia
  et n’obtiendrait aucun relevé.

### 04/12/2026 — Original Fictions : 1 387 fiches, synopsis sourcés et fiches complètes seules visibles

- **Demande de Wael** — Importer le plus de données possible sur les récits en ligne
  (Original Fictions), viser 1 000 œuvres adaptables, n’afficher que les fiches
  complètes, et donner un synopsis à DeepSeek quand il en manque.
- **Fichiers** — `scripts/discover_gipsy.py` (catégories publiées d’abord en ligne),
  `scripts/enrich_synopsis.py` (nouveau), `frontend/gipsy.js` (filtre de visibilité),
  `data/public/gipsy.json` et `gipsy-history.json`.
- **Inventaire** — Nouvelles catégories : light novels publiés d’abord en ligne, isekai,
  webcomics japonais, américains, canadiens, britanniques, chinois et français, et
  webtoons de 2017 à 2022. Dans les catégories `ONLINE_FIRST`, « manga » ou « light
  novel » suffit à identifier le support (format « Manga web » ou « Webroman »). Les
  règles d’auteur crédité et d’exclusion des œuvres dérivées restent les mêmes.
  727 œuvres sont ajoutées (19 puis 708), dont 418 déjà adaptées : ce sont des
  précédents ou des pistes de distribution.
- **Synopsis** — `enrich_synopsis.py` applique la règle serveur `wikiSynopsis` aux pages
  anglaises et coréennes. La provenance est gardée dans `synopsisSource` (page,
  révision, licence CC BY-SA, date). 979 fiches sur 1 387 ont un synopsis.
  Space Boy garde volontairement sa recherche en direct (test serveur).
- **Visibilité** — L’application n’affiche que les fiches complètes : synopsis présent
  et genre identifié. Cela fait 857 fiches, dont 451 déjà adaptées. Les autres restent
  dans le fichier pour les collectes, sans être montrées.
- **DeepSeek et Perplexity** — Le serveur lance déjà la recherche de synopsis (Wikipédia,
  puis Perplexity) avant une analyse sans synopsis (`radar.js`, `searchWorkSynopsis`).
  Les clés Perplexity et DeepSeek du compte admin sont chiffrées côté Supabase et
  ne sont pas accessibles depuis le poste local. Les appels Perplexity n’ont donc pas
  été lancés en masse ici.
- **Collecte d’une semaine** — La collecte quotidienne Supabase
  (`20261204100100_gipsy_wikimedia_daily.sql`) ajoute un point par jour à chaque œuvre
  ayant un article. Elle prend les nouvelles fiches et les articles `ko:` une fois Radar
  redéployé. La semaine prochaine, chaque courbe aura ainsi sept relevés de plus.
- **Vérification** — Tous les tests JS passent.
- **Limites** — Objectif de 1 000 fiches complètes non atteint (857). 408 fiches restent
  sans synopsis, faute de section de récit sur Wikipédia.
