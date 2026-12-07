# Arène des Douze — notes pour Claude

Jeu de collection au tour par tour **fidèle à Summoners War: Sky Arena**, dans l'univers de Dofus 3 (fan game gratuit, sans achat).
Le GDD est dans `docs/GDD.md` ; la feuille de route de l'alpha dans `docs/ALPHA.md`.

- Répondre en français.
- `npm test` (vitest) et `npm run build` (tsc + vite) doivent passer avant chaque push.
- `src/sim/` ne doit jamais importer Phaser, `window` ni `Math.random()` : tout le hasard passe par `Rng` (`src/sim/rng.ts`).
  Le combat doit rester déterministe : même graine + mêmes choix = même résultat (le serveur rejouera les combats PvP).
- L'affichage (`src/render/`) lit l'état de la sim, il ne modifie pas la partie.
- Le contenu (monstres, sorts, stages) est dans `src/data/*.json` ; l'apparence (planche, échelle, attaques) dans `src/render/looks.ts`.
- Fidélité à Summoners War **dans sa version actuelle** : en cas de doute sur une mécanique (jauge d'attaque, formules, runes, invocation),
  vérifier sur une source SW avant de l'inventer, et vérifier qu'elle n'a pas changé depuis (RELOADED 2023 : évolution, runes sans échec ;
  v8.1.4 : compétences d'invocateur à la place des bâtiments de gloire). Le GDD marque ✓ ce qui est vérifié et ⚠ ce qui ne l'est pas.
  Éléments : Feu > Air > Eau > Feu, Bonta ⇄ Brâkmar (Lumière/Ténèbres). Types : Attaque, Défense, PV, Soutien.
- Planches de monstres : celles de Diablofus (dépôt `Mathiss29/dofus-diablo`, `tools/extraction/monster_planche.py`).
  Règle de Mathis : rien de flou dans le jeu. Les 45 planches sont refaites en grand (`SCALE=5`, moins pour les gros monstres ; Scarafeuilles et Pichon Vert avec `BOX=` repris de l'ancienne planche, car `BOX=auto` explose) et sont DANS le dépôt,
  atlas JSON et AVIF dans `public/assets/sprites/` ; `src/data/planches_hd.json` donne leur facteur d'agrandissement, dont `looks.ts` divise l'échelle
  (même taille à l'écran). Une planche absente de ce fichier serait lue sur le R2 de Diablofus
  (`dossierPlanche()` choisit ; en dév, relayé par Vite sous `/r2` ; en ligne, `VITE_ASSETS_URL=https://assets.diablofus.com`).
  Seule la direction 1 sert : alliés tels quels, ennemis en miroir (`flipX`).
  Monstre affiché en grand (écran Monstres, Stèle) : `poseNette()` (`ui.ts`) pose par-dessus le sprite la pose de repos rendue en grand,
  `public/assets/poses/<atlas>.webp` (faite hors dépôt : `ANIMS=AnimStatique_1:1 SCALE=8 FORMAT_PLANCHE=PNG monster_planche.py <squelette>`, squelette = champ `look` de `monstersdataroot`) ; sinon la planche agrandie est floue.
- Écrans : île d'Incarnam par défaut (`src/render/IleScene.ts` : trois caméras ciel / île / interface ; médaillons de pierre façon SW à gauche et en bas, `src/render/iconesIle.ts`, icônes de Mathis `icones/ile_<nom>.webp` (dessins du jeu en secours) ; images et positions dans
  `public/assets/ile/`, faites hors dépôt par `ile_vivante.py`), carte des combats façon carte du monde de SW (`ZaapScene.ts` : îles des zones avec trois étoiles (dessins de Mathis `public/assets/zaap/ile_<zone>.webp`, ciel `ciel.webp`, icônes `mode_<mode>.webp`, déclarés dans `DESSINS` ; sinon ancienne image en ovale ; bandeau de zone = carte 2x, champ `bandeau` de `zones.json`), fenêtre de la zone à droite avec Normal / Difficile / Enfer, stages avec portraits des ennemis, CLEAR et « GO », « Infos »),
  préparation d'équipe façon SW (`PreparationScene.ts` : « Aptitude leader » en jaune, mon équipe « VS » les ennemis avec le boss en grand, collection en deux rangées qu'on fait glisser, « Combattre » et « Annuler » à droite)
  puis combat (`CombatScene.ts` : bandeau sombre à chaque vague, nom du sort en grand avec son icône, vitesse et auto en bas à gauche, « VICTOIRE » puis fenêtre de l'objet gagné), Stèle d'amélioration façon SW (`CercleScene.ts`, clé `cercle` : onglets Amélioration / Évoluer / Éveil en colonne, nourriture en rangée, « Sélectionner le monstre », « Sélection auto », collection en grille à droite), Cercle d'invocation façon Summonhenge (`InvocationScene.ts` : dalle gravée à gauche (`cercleInvocation.ts`, image de Mathis si `IMAGE_CERCLE`), liste des pierres dans une fenêtre à droite ; effet d'invocation (4A) et moment « LÉGENDAIRE » dans `effetsInvocation.ts` ; règles dans `src/sim/invocation.ts`), vitrine avec `#vitrine`.
  Autres écrans : Missions façon SW (`MissionsScene` : onglets Missions Retour / Mission quotidienne / Trophées grisé ; `src/sim/missions.ts`, Missions Retour après 7 jours d'absence dans `src/sim/retour.ts`), Réception (`ReceptionScene`, `reception.ts`, cadeaux et codes dans `src/data/cadeaux.json`),
  « Gérer » les runes d'un monstre, disposé comme SW (`MonstreScene` : Avant / Après et « Appliquer » à gauche, filtres set / places en fleur / stat principale / deux sous-stats en haut, inventaire en grille avec tri en bas, fiche de rune en fenêtre ; `runes.ts`, `inventaire.ts`) ; la roue est dans l'onglet Runes de l'écran Monstres, donjons façon Cairos (`DonjonsScene` : liste à gauche, 10 niveaux du plus haut au plus bas avec boss, CLEARED et « GO » + énergie, fenêtre « Infos » du butin ; `donjons.ts`, `src/data/donjons.json`),
  Chemin de l'invocateur façon Summoner's Way (`CheminScene` : paliers à gauche, récompense d'accomplissement en tête, cartes à faire glisser avec tampon CLEAR, Ganymède en guide en bas ; chaque défi s'affiche comme un palier ; `chemin.ts`, quêtes dans `src/data/quetes.json`), collection de monstres façon SW (`BestiaireScene` : un élément à la fois par cinq gemmes, huit colonnes, monstres jamais eus éteints, « Chercher »), options (`OptionsScene`).
  Combats à répétition et combat d'exploration façon SW : `src/sim/repetition.ts` (combats simulés d'un coup, qui « durent » un temps et tombent en arrière-plan ; `charger()` rattrape le temps passé), fenêtre `RepetitionScene` lancée par-dessus l'île (boutons « Combats à rép. » et « Exploration » en bas) ; dans la préparation, case « Combats à rép. ×30 ». Énergie maximale : 500.
  Test de fumée : `npm run fumee` (Chrome sans tête, lancé aussi avant chaque mise en ligne) : parcours d'un nouveau joueur joué au clic
  (Combattre, ×3, Auto jusqu'à la victoire, invocation, rune, rechargement de la page, export/import), puis chaque écran, le tout sur PC (1280 × 720)
  puis sur téléphone en paysage (844 × 390, tactile) ; `CAPTURES=dossier` enregistre une capture de chaque écran ; `CHROME=chemin` choisit le navigateur.
  Parcours sans écran (stages d'Astrub gagnés en auto avec l'équipe de départ) : `tests/parcours.test.ts`.
  Tout combat passe par `stageAccessible()` (`stages.ts`) au lancement : zones sans stages et donjons sans boss restent fermés (`tests/verrous.test.ts`).
  Mine de kamas : `src/sim/mine.ts` (le temps est passé en argument). Particules officielles : `src/render/particules.ts` (repris de Diablofus).
  Écran « Monstres » façon SW (`MonstresScene`, clé `monstres` : grille ou vue détail animée, onglets Info / Sorts / Runes / Éveil), ouvert par la plaque « Monstres » de l'île.
  DA « Pierre et émeraude » (à étendre à tout le jeu, l'écran Monstres est le modèle) : `src/render/identite.ts` (`decorVivant()` : fond de pierre, rayons, brume, lucioles de la couleur de l'élément ;
  `bandeauPierre()`, `carteMonstre()` en médaillon de pierre (reflet sur les 5★ et 6★, pastilles équipe / cadenas / « Nouveau »), `etoiles()` dessinées,
  `runeMedaillon()` : images de Mathis (`public/assets/ui/runes/forme_<emplacement>.webp`, pierre neutre colorée par le grade ; `set_<set>.webp`, symbole du set) ;
  les symboles des classes de Dofus 3 (`public/assets/ui/symboles.webp`, `Picto/UI/class_assets_.bundle`) ne servent plus qu'en secours,
  `emblemeGrave()`, `eclatEntree()`, `hexagoneStats()`), textures de Dofus 3 (`public/assets/ui/`), police Fredoka, `panneau()`, `bouton()` (vert = choisi ou action principale), `boutonOr()` pour les moments forts.
  Lumière (Bonta) : blanc doré, jamais jaune sable.
  Outils d'interface partagés (boutons, portraits, panneaux) : `src/render/ui.ts`. Paysage uniquement : monde de 1280 × 720,
  dessiné à la taille réelle de l'écran (`src/render/nettete.ts` : canevas ×K, caméras zoomées ×K, textes en résolution K).
  Débogage dans la console : `window.game.scene.getScene('combat')`.
- État du joueur : `src/sim/joueur.ts` (pur) ; sauvegarde locale sous la clé `arene-des-douze:joueur` (`src/render/sauvegarde.ts` ; une sauvegarde illisible est mise de côté sous `…:illisible:<date>`, jamais écrasée ;
  `lireSauvegarde()` retire les morceaux abîmés, runes comprises ; tests avec une vraie partie de la version 1 dans `tests/sauvegarde.test.ts`).
  Zones, stages, difficultés et butin : `src/data/zones.json`, `src/data/stages.json`, `src/sim/stages.ts` (clé « astrub-3@1 » = stage 3 en Difficile) ;
  énergie : `src/sim/energie.ts`. Pour repartir de zéro : `localStorage.removeItem('arene-des-douze:joueur')`.
- Niveaux de compétence : `src/sim/competences.ts` (gains par niveau déduits de la forme du sort, `sortsDe()` pour le combat ; la nourriture de la même famille monte un sort au hasard).
- Fiches de combat (stats 6★ niveau 40, sorts, leader) dans `src/data/fiches.json` (celles des familles 2 à 5★ sont provisoires, faites par `familles.py` hors dépôt) ;
  couleurs refaites (élément qui manque dans Dofus) : `teinte` dans `looks.ts`, appliquée par `teinter()` (ColorMatrix WebGL) ; l'animation jouée par chaque sort dans `looks.ts` (`animSorts`).
- Maquettes jouables dans le jeu : adresse `#maquette-<nom>` (ex. `#maquette-eveils`), scène dans `src/render/maquettes/`,
  panneau de questions numérotées à options A/B/C (`panneau.ts`) ; la réponse s'écrit « Nom : 1A 2B… » comme dans Diablofus.
- Images d'interface : toujours partir des paquets « 2x » de Dofus 3 (`StreamingAssets/Content/Picto/Spells/spell_assets_2x.bundle` : icônes de sorts 96 px,
  `Picto/Items/item_assets_2x.bundle` : objets 128 px, `aa/StandaloneWindows64/*_2x.bundle`), extraits avec UnityPy ; les « 1x » sont flous une fois agrandis.
- Pierres d'invocation : `public/assets/ui/pierres/<pierre>.webp` (images générées avec ChatGPT par Mathis), chargées par `chargerUi()` sous la clé `pierre_<pierre>`.
- Icônes de ressources (images de Mathis, ChatGPT) : `public/assets/ui/icones/` (énergie, kama, kamas = tas, fragment, symbole_<donjon>, clé), clés `icone_<nom>` (le tas reste `kamas_tas`) ;
  `plaqueRessource()` pour le bandeau, `coutEnergie()` et `coutBouton()` pour les coûts (plus de « ⚡ » en texte).
- Décors de combat : les vraies cartes de Dofus 3, une par stage (maquette « Décors : » 1A 2A), rendues en 2x dans `public/assets/arenes/`
  (`arene` de `stages.json` / `donjons.json` ; `imageArene()` / `poserArene()` dans `assetUrl.ts`). Outils dans `tools/decors/` :
  `map_dump.py` de Diablofus pour la carte (`mapdata_assets_world_<id >> 18>`), `extrait2x.py` / `extrait_gros.py` (paquets de 700 Mo,
  sans tout charger en mémoire) pour les textures des paquets `Map/Textures/2x`, puis `GFX=dossier python3 rendu_carte.py map_<id>.json sortie.webp 1`
  (le « 1 » retire le décor qui gênerait les monstres, d'après leurs places dans `CombatScene`).
- Effets maison (`src/render/effets.ts`, choix de Mathis : plus beaux que les effets officiels) : particules et halos générés par le jeu,
  une matière par élément (braises, bulles, feuilles, rayons dorés, fumée), cercle runique, halo, moment de l'éveil.
- Effets officiels de Dofus 3 (`src/render/fx.ts`, gardés pour plus tard) : atlas dans `public/assets/fx`, images sur le R2 (`fx/fx_<id>.webp`), définitions dans `src/data/fx.json`.
- Build : Phaser dans son propre fichier (`vite.config.ts`, gardé en cache d'une mise en ligne à l'autre), maquettes chargées seulement à la demande.
  Phaser allégé : `import Phaser from 'phaser'` pointe sur `src/phaserLeger.js` (sources de Phaser sans physique, tuiles, Camera3D ;
  objets de jeu dans `src/phaserObjets.js`, sans Mesh, Video, BitmapText, RenderTexture, TileSprite…) : un nouvel objet `this.add.xxx`
  doit y être ajouté. Écrans chargés à la demande (`src/render/scenesDifferees.ts`) : seuls l'île et la fenêtre des combats à
  répétition partent au démarrage, les autres écrans se téléchargent en arrière-plan ensuite ; un écran à brancher dans `main.ts` avec `sceneDifferee()`.
- Chaque PR lance tests, fumée (captures en pièce jointe du run) et build (`.github/workflows/tests.yml`).
- Le site est publié sur GitHub Pages (`.github/workflows/deploiement.yml`), seule origine autorisée en CORS par le R2 avec diablofus.com.
