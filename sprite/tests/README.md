Depuis le dossier sprite, reconstruis le HTML avec `node build.cjs` après installation des dépendances du dossier parent via `npm ci`. Les sources de l’interface sont dans template.html et panel.html, le moteur dans reconstruct.js, pose-ai.js, pixel-surface.js et stage3.js.

Avec Pillow, Playwright et Chromium, lance `python tests/test_studio.py`. Le test importe les deux planches sans projet, vérifie les corrections et les exports, puis inspecte les cases des PNG. Le chemin temporaire des sorties est indiqué au démarrage.

Pour tester les modèles dans Blender 4.3, remplace DOSSIER dans `blender -b --factory-startup --python-exit-code 1 --python tests/blender_validate.py -- DOSSIER` par le chemin contenant Nox.glb et Chevalier.glb. Le test vérifie les os, les animations, le déplacement de sommets et le raccord des boucles.

Pour recalculer les poids du réseau local, exécute `python train_pose.py` avec NumPy et scikit-learn puis `node build.cjs`. La graine du générateur synthétique est 116. Le jeu de contrôle de 2 000 silhouettes n'intervient ni dans l’ajustement ni dans l’arrêt anticipé. Les sorties suivent cet ordre : hauteur des épaules, des coudes, des poignets, des hanches et des genoux depuis le haut, puis demi-écart des bras et des jambes. Les métriques sont enregistrées dans pose-model.json.

Les tests Chromium importent Salut sur Nox, enregistrent le mouvement et le transfèrent au chevalier. Le contrôle Blender attend donc cinq animations dans ces fichiers.

## Génération depuis la face

- Lance `python tests/test_front.py` pour charger le contenu de studio.html en mémoire dans Chromium et contrôler les retouches, les protections et l’absence de requête HTTP.
- Lance `python tests/test_studio.py --front` pour tester le parcours complet depuis chaque PNG de face jusqu’au GLB et à la démo. Le contrôle Blender s’applique aussi à ces exports.
- Lance `python tests/check_views.py DOSSIER` sur les sorties de l’un de ces tests. Le script vérifie la face pixel par pixel, la palette et les huit cases distinctes. Il mesure le rapport intersection sur union des silhouettes des sept nouvelles vues avec les références après alignement des boîtes et translation résiduelle de deux pixels au maximum par axe. Cette mesure ignore la couleur et les détails internes.
- Lance `python train_front.py` puis `node build.cjs` pour reconstruire le modèle depuis les données synthétiques. Le réseau utilise 20 480 profils pour l’apprentissage et la validation interne. Les erreurs sur 2 500 autres profils sont enregistrées dans front-model.json. Les exemples du studio ne servent pas à entraîner le réseau.

## Rotation et mouvement

Lance `python tests/test_angles.py` pour ouvrir le studio en mémoire sans serveur et vérifier les quatre exports animés à 32 directions des deux planches de référence. Le test vérifie la palette, les dimensions, le mouvement dans chaque direction et les bords des 2 048 cases. Les deux variantes de test_studio.py exercent aussi la lecture interpolée, les trois modes en pixels et la rotation neutre sur 32 angles. Le test Blender attend un accessoire relié au bassin pour Nox avec des poids non nuls, et un squelette humain à 16 os pour le chevalier.

Pour recréer l’aperçu autonome depuis les PNG du test à 32 directions, lance `node rotation.cjs DOSSIER` puis `python tests/test_rotation.py DOSSIER/Rotation.html`. Le dossier de sortie du test test_angles.py est affiché dès le lancement.

## Visibilité et comparaison

Lance `python tests/test_angles.py` puis `python tests/test_angles.py --front`. Le premier test utilise les huit dessins et le second génère les directions depuis la face. Note les deux dossiers de sortie. Chacun comprend aussi les exports natifs pour les cinq gestes et une démo par personnage.

- `node rotation.cjs DOSSIER_VUES DOSSIER_FACE` construit un comparateur synchronisé dans le premier dossier. Vérifie-le avec `python tests/test_rotation.py DOSSIER_VUES/Rotation.html`.
- `python tests/continuity.py DOSSIER_VUES DOSSIER_FACE` utilise NumPy, Pillow et SciPy. Pour chaque pose, le script calcule la proportion de pixels RGBA modifiés entre deux angles successifs dans l’union des silhouettes. Le passage de la dernière direction à la première est inclus. Cette mesure peut aussi augmenter lors d’un changement légitime de profil. Le script compte les cases ayant plusieurs composantes connexes avec les diagonales. Il faut interpréter ce dernier indicateur selon le dessin, car un objet séparé peut être intentionnel.

Les tests de profils contrôlent les valeurs initiales du museau et la réversibilité des deux curseurs. Le calcul de similarité donne aussi la moyenne des deux profils E et O. Ces deux personnages ont servi aux ajustements du moteur. Ces résultats ne mesurent donc pas la précision générale sur des personnages inconnus. Le test `python tests/test_angles.py --front` enregistre aussi les projets, les squelettes et les GLB à valider avec Blender.

Le compteur `isolated color changes` dénombre, aux angles intermédiaires, les pixels opaques dont la couleur diffère de celles des deux angles voisins alors que ceux-ci affichent exactement la même couleur au même emplacement. Il s’agit d’un indicateur de clignotement potentiel. Un détail légitime qui traverse un pixel peut aussi être compté. Le test `test_front.py` vérifie la projection des couleurs du dos et des deux profils sur leurs diagonales respectives, ainsi que la désactivation de cette projection.

## Segmentation et zones masquées

Lance `python tests/test_angles.py` puis `python tests/test_angles.py --front`. Chaque parcours exporte les captures de segmentation et deux planches par personnage, avec les suffixes Visible et Full. Pour chacun des dossiers indiqués, lance `python tests/test_parts.py DOSSIER`. Le test vérifie les dimensions, la répartition des pixels entre les couches, la recomposition des huit silhouettes en couleurs après recadrage, la conservation de la palette et la présence de zones complétées. Ces tests ne mesurent pas la justesse anatomique des détails invisibles. Contrôle les planches Full et les captures Parts en complément.

## Stabilité des rotations

Pour comparer deux versions du rendu, exécute `python tests/compare_stability.py AVANT APRES` sur les sorties de deux exécutions de `test_angles.py` utilisant les mêmes entrées. Le test vérifie l’identité des huit directions principales pour chaque pose et du canal alpha pour les 32 directions. Il compte les pixels opaques qui changent de couleur pendant un seul angle intermédiaire avant de reprendre leur couleur, y compris au retour à la première vue. Un détail qui se déplace peut aussi provoquer cette alternance. Complète la mesure par une inspection des yeux, des mains et des accessoires en rotation.

## Appuis et stabilité au fil des poses

Après les deux parcours de `test_angles.py`, effectue ces vérifications pour chaque dossier de sortie.

- `blender -b --factory-startup --python-exit-code 1 --python tests/blender_contacts.py -- DOSSIER` mesure la dérive de chaque cheville après compensation de la distance parcourue. Le test vérifie les trois axes tous les quarts de pose autour du milieu de l’appui, de −2 à +2 en marche et de −1 à +1 en course. Le seuil est de 1 mm sur les modèles 3D fournis, à l’amplitude par défaut et sans corrections de pose.
- `python tests/pose_stability.py DOSSIER` compte les pixels opaques dont la couleur change pendant une seule pose, à direction fixe. L’indicateur inclut les détails mobiles et ne suffit pas pour juger la qualité visuelle.
- `node demo.cjs DOSSIER` puis `python tests/test_stride.py DOSSIER/Clairiere.html` vérifient la distance parcourue en une seconde par les deux personnages dans la démo, en marche et en course.

## Vérifier les vêtements

Pour les deux sorties de `test_angles.py`, lance `python tests/test_wardrobe.py DOSSIER_8_VUES DOSSIER_FACE`. Le test superpose les sept couches en pose neutre puis sur les 64 cases de la marche. Il vérifie l’égalité avec les pixels visibles, l’absence de doublons, le déplacement d’une couleur et son annulation, le maintien de la palette et la présence de volumes intérieurs supplémentaires. Les fichiers `Outfit`, `Dressed` et `Wardrobe` permettent de contrôler visuellement le découpage. Une recomposition exacte ne garantit pas que chaque pixel appartient à la bonne pièce de la tenue.

Avec `python tests/test_outfit_project.py DOSSIER`, ouvre les deux projets générés par `test_angles.py`, déplace une couleur et compare les couches avant et après sauvegarde puis réouverture.

## Échange de pièces 3D

Pour chacun des deux dossiers créés par `test_angles.py`, lance `python tests/test_equipment.py DOSSIER SORTIE` avec une sortie distincte. Le test ouvre les projets, vérifie le refus des pièces sans emplacement, échange les hauts, les manches et les bottes dans les deux sens et compare les planches rendues après réouverture et réinitialisation. Les fichiers d’origine et les variantes `-swap` sont conservés dans SORTIE.

Avec Blender 4.3, exécute `blender -b --factory-startup --python-exit-code 1 --python tests/blender_equipment.py -- SORTIE_VUES SORTIE_FACE`. Le test importe les huit GLB, vérifie le squelette commun, les poids et la couleur des sommets, puis mesure la déformation et le raccord des cinq animations de chaque modèle.

## Mesure géométrique indépendante

Exécute `python tests/geometry.py DOSSIER_VUES DOSSIER_FACE` sur les deux sorties de `test_angles.py`. Chaque fichier `geometry.json` compare les faces du maillage GLB classique en pose de repos aux huit vues du projet, en ordre S, SE, E, NE, N, NO, O, SO. Le test utilise les faces quadrangulaires triangulées du studio, une caméra orthographique horizontale, le centrage de la tête et la ligne de sol du dessin. Les pixels projetés hors du cadre comptent comme excédent. La moyenne donne le même poids aux huit vues. Les mesures initiales sont conservées dans `geometry-baseline.json`.

Pour le parcours depuis une seule face, les sept autres dessins sont des estimations. Cette mesure évalue la cohérence du volume avec ces dessins. Elle ne permet pas de déduire la forme réelle d’un dos jamais observé.

Pour appliquer les critères de régression, lance `python tests/check_geometry.py DOSSIER_VUES DOSSIER_FACE`. Chaque personnage doit atteindre au moins 95 % de recouvrement moyen sur ses huit vues, améliorer le total des erreurs et préserver son angle le moins bon à 0,1 point près. Les scores du JSON doivent correspondre à ceux du GLB à l’arrondi près.

Exécute `python tests/topology.py DOSSIER_VUES DOSSIER_FACE` sur les GLB classiques pour contrôler le volume occupé. Le test reconstruit les voxels par balayage des faces orientées selon chacun des trois axes. Il exige trois résultats identiques et une seule composante reliée par les faces pour ces deux personnages. Ce dernier critère ne convient pas à un dessin avec un élément volontairement flottant.

Après le contrôle géométrique, lance `python tests/test_diagnostic.py DOSSIER_VUES DOSSIER_FACE`. Le test compare les compteurs des 32 vues et les exports JSON avec les mesures du GLB. Il enregistre une capture de la direction la moins fidèle de chaque modèle et actualise les JSON du squelette dans les dossiers de test.

Après les deux parcours de `test_angles.py`, exécute `python tests/test_origin.py DOSSIER_VUES DOSSIER_FACE`. Les masques anatomiques et vestimentaires doivent recouvrir exactement les pixels ajoutés. Le test vérifie que chaque couleur signalée en vert dans une couche anatomique existe dans cette même couche sous un autre angle.

Avec `python tests/test_tip.py DOSSIER_VUES DOSSIER_FACE`, vérifie aussi la conservation des corrections de l’extrémité arrière de Nox dans les projets et les mouvements réimportés.

Pour isoler l’effet du dernier passage de stabilisation des planches animées, utilise `python tests/test_cycle.py AVANT_VUES AVANT_FACE APRES_VUES APRES_FACE` avec la version f0e6d73 comme point de départ. Le test compare les pixels opaques isolés entre deux angles, entre deux poses, puis à la fois entre deux angles et deux poses. Il exige que les huit directions de base, les contours et la transparence soient conservés. Une alternance de couleurs peut aussi correspondre à un vrai détail en mouvement.

Avec `python tests/test_hidden.py DOSSIER_VUES DOSSIER_FACE`, contrôle la couleur des surfaces cachées avant projection. Le test regroupe les points par position 3D et partie anatomique et exige une seule couleur par groupe sur les huit angles.

Pour mesurer la continuité des détails sur les rotations, lance `python tests/test_details.py AVANT_VUES AVANT_FACE APRES_VUES APRES_FACE` avec la version a9a443d comme base. À chaque pose, le test relève les couleurs communes à deux dessins consécutifs qui manquent dans les trois angles intermédiaires, y compris au retour à la face. Il vérifie aussi que le contour et les huit angles de base sont identiques. Une disparition peut être une occultation légitime. Une couleur présente ne garantit pas que son emplacement soit exact.
