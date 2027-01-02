# Sprite Studio

Éditeur de personnages en pixel art avec reconstruction 3D, correction des poses et export PNG ou GLB. Les deux réseaux de prédiction sont intégrés dans le fichier HTML et fonctionnent hors ligne.

Dans **Squelette 3D**, le mode **Diagnostic 3D** permet de comparer le dessin, la profondeur du volume et les erreurs de silhouette dans chacune des huit directions.

## Démarrage

1. Télécharge puis décompresse le dépôt. Ouvre [sprite/studio.html](sprite/studio.html) dans un navigateur compatible WebGL 2.
2. Choisis **Importer un PNG**, puis **exemples/Nox.png** ou **exemples/Chevalier.png** dans le dossier `sprite`.
3. Clique sur **Générer 8 vues · IA locale**. Ajuste les profils, retouche le dos et vérifie les diagonales.
4. Clique sur **Appliquer et animer en 3D**. Choisis un mouvement et fais glisser la scène pour l’inspecter. Enregistre le projet pour conserver les retouches.
5. Choisis **Segmentation** dans le menu d’affichage 3D pour inspecter les parties du corps. Les ajouts en rose correspondent aux pixels masqués estimés. Exporte les couches visibles et reconstruites en deux planches PNG. Le [guide](sprite/LISEZ-MOI.md) détaille leur ordre.
6. Passe de **Anatomie** à **Vêtements** pour vérifier les sept couches, réaffecter une couleur et exporter une pièce de la tenue animée.

7. Dans **Tenue 3D**, enregistre un vêtement au format `.piece.json`, essaie-le sur un second personnage et exporte les pièces séparées sur le même squelette avec **Tenue articulée · GLB**.

Pour comparer les personnages, ouvre [Rotation.html](sprite/Rotation.html) après téléchargement. [Clairiere.html](sprite/Clairiere.html) permet de les jouer avec les flèches ou ZQSD. Les deux démonstrations sont autonomes.

## Exports

- Animation à 8 ou 32 directions, avec 8 poses par boucle
- Vue tournante à 32 angles
- Modèle GLB animé avec 16 os et jusqu’à deux os supplémentaires pour un accessoire arrière
- Projets et mouvements réutilisables au format JSON

Le dessin de face ne révèle pas toutes les surfaces. Le moteur estime les parties masquées et peut projeter les détails ajoutés manuellement sur les diagonales voisines. Les petits motifs et les accessoires asymétriques demandent parfois des retouches.

## Développement

Depuis la racine du dépôt, avec Node.js et npm installés, exécute les commandes suivantes.

```sh
npm ci
npm run build
```

Le build régénère `sprite/studio.html`. Les démos, les modèles et les planches de résultats supplémentaires du guide peuvent être régénérés avec les [tests](sprite/tests/README.md). Le [guide complet](sprite/LISEZ-MOI.md) présente les commandes de l’éditeur, les formats, les limites et les crédits. La génération en ligne facultative utilise un serveur local qui lit la clé API côté serveur. Ne publie jamais de clé.

## Crédits

Three.js est distribué sous [licence MIT](THREE-LICENSE.txt). Les vues cardinales du chevalier proviennent de [Chasersgaming](https://opengameart.org/content/rpg-character-knight-sms), sous CC0.
