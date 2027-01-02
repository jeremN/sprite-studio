# Sprite Studio

Ouvre **Rotation.html** pour comparer les deux personnages dans 32 directions. Le menu en haut permet de passer des huit vues de référence à la génération depuis un seul PNG ou de placer les deux reconstructions du même personnage côte à côte. Choisis **Nox · comparaison** ou **Chevalier · comparaison** pour synchroniser leur angle et leur mouvement. Fais glisser la scène ou utilise les flèches. **Pose suivante** arrête les deux lectures et avance d’une pose.

## Animer un seul PNG hors ligne

1. Ouvre **studio.html** avec un navigateur récent. Clique sur **Importer un PNG** et choisis **exemples/Nox.png**, **exemples/Chevalier.png** ou ton personnage de face, debout sur fond transparent.
2. Clique sur **Générer 8 vues · IA locale**. La face reste inchangée après import. Le programme calcule les sept autres directions sur ton appareil. Si tu as déjà dessiné certaines vues, clique sur **Conserver les vues existantes**.
3. Ajuste la profondeur et la hauteur de tête. Pour les cheveux ou le casque, tu peux choisir une couleur pour l’arrière de la tête. Vérifie en particulier les profils et les accessoires. Clique sur une case générée pour dessiner ou gommer des pixels. Les vues retouchées sont protégées quand tu bouges les curseurs.
4. Choisis **Appliquer et animer en 3D** ou **Appliquer en 2D**. Enregistre le projet pour le reprendre plus tard.

## Vérifier les parties cachées

Dans **Squelette 3D**, choisis **Segmentation** dans le menu d’affichage. Sélectionne une partie et une direction. Les trois panneaux montrent le découpage de la pose neutre, les pixels visibles de la partie choisie et sa reconstruction. Le vert indique une couleur observée sur le même voxel dans une autre vue, le rose une estimation. Décoche **Colorer les ajouts** pour voir les couleurs finales. **Origine des ajouts · PNG** exporte ce masque dans le même ordre que les couches. Les pixels déjà visibles et le fond restent transparents. Les vues générées depuis une seule image restent des hypothèses, même pour les pixels verts. Lance la lecture pour revenir à la comparaison animée.

Le découpage combine les distances aux os, la profondeur observée dans chaque vue et les couleurs des pixels voisins. Pour compléter une zone masquée, le moteur choisit une couleur par voxel dans les vues qui le montrent au premier plan. Si plusieurs couleurs ont le même nombre de voix, les pixels voisins de la même partie départagent les candidats. Pour les voxels invisibles, les couleurs se propagent à l’intérieur de chaque partie en privilégiant les bandes horizontales. Une zone invisible partout reste incertaine. Aux jonctions, le moteur prolonge chaque partie d’un voxel à l’intérieur du volume lorsque les six voisins sont occupés et que les voxels proches soutiennent cette extension. Ainsi, les bras et le torse peuvent se chevaucher sans élargir le contour initial. Le champ `overlapVoxels` du JSON compte ces ajouts internes. Vérifie en particulier les attaches des accessoires et les mains superposées au torse.

**Parties visibles · PNG** exporte les pixels d’origine répartis entre les couches. **Parties reconstruites · PNG** ajoute les zones cachées, sans le surlignage. Ces couches peuvent se recouvrir. Les colonnes suivent l’ordre S, SE, E, NE, N, NO, O, SO. Les lignes correspondent au torse avec le bassin, à la tête, au bras droit, à la main droite, au bras gauche, à la main gauche, à la jambe droite, au pied droit, à la jambe gauche et au pied gauche. Une onzième ligne contient l’accessoire arrière lorsqu’il est détecté.

## Séparer les vêtements

1. Choisis le mouvement à exporter. Dans **Squelette 3D**, ouvre **Segmentation**, puis remplace **Anatomie** par **Vêtements**. Choisis une couche et une direction. Le rose indique les ajouts estimés en pose neutre.
2. Pour corriger une attribution, clique sur une pastille. Vérifie la zone anatomique et le code couleur indiqués sous la palette. Choisis la destination puis **Déplacer**. La correction concerne la même couleur dans cette zone sur les huit vues, y compris les deux côtés pour les bras et les jambes. **Annuler** restaure le choix précédent tant que cet éditeur reste ouvert. Enregistre le projet pour conserver les attributions.
3. **Tenue visible · PNG** et **Tenue reconstituée · PNG** donnent huit colonnes et sept lignes. De haut en bas, les lignes représentent le corps et le visage, le casque, le haut et le col, les manches et les gants, le bas, les bottes et l’accessoire arrière. Une ligne reste transparente si la catégorie est absente.
4. **Couche animée · PNG** extrait uniquement la couche sélectionnée, avec huit directions en lignes et huit poses en colonnes. Exporte les différentes couches avec les mêmes réglages pour pouvoir les superposer sans décalage. Dans le pack, les fichiers `Wear0` à `Wear6` suivent le même ordre et correspondent à la marche.

Le classement estime les vêtements à partir des os, de la hauteur, de la profondeur et des couleurs communes aux huit vues. Il reconnaît surtout les casques qui partagent les tons métalliques du plastron. Une capuche, des cheveux gris ou des tons identiques sur les mains et les gants peuvent nécessiter une correction. Le découpage produit des couches PNG. La vue Tenue 3D utilise les mêmes règles pour répartir les volumes. Une couche visible ne contient pas la peau cachée sous les vêtements.

## Échanger des pièces en 3D

Dans le pack, ouvre un projet `-swap.sprite.json` du dossier **Tenues-3D**, puis choisis **Squelette 3D** et **Tenue 3D**. Les hauts, manches et bottes ont déjà été échangés. Le sous-dossier **Pieces** contient les éléments réutilisables. Le dossier **Depuis-la-face** propose le même essai à partir des vues générées localement.

1. Dans **Squelette 3D**, sélectionne **Tenue 3D** dans le menu d’affichage. Choisis une pièce. **Isoler dans l’aperçu** permet de vérifier ses contours pendant la lecture. Le corps reste attaché à son personnage.
2. Clique sur **Enregistrer la pièce · JSON**. Le fichier `.piece.json` contient le volume et les couleurs au repos. Les numéros 1 à 6 désignent respectivement le casque, le haut, les manches, le bas, les bottes et l’accessoire arrière.
3. Ouvre le second personnage, reviens dans **Tenue 3D**, puis clique sur **Essayer une pièce…**. Le fichier sélectionne son emplacement automatiquement. Essaie par exemple le haut du chevalier sur Nox, puis ses manches et ses bottes. Choisis **Rétablir cette pièce** pour retirer uniquement le remplacement sélectionné.
4. Clique sur **Enregistrer** pour conserver les pièces dans le projet. Après réouverture, retourne dans **Tenue 3D** pour les voir. Le projet embarque les données des pièces et fonctionne sans les fichiers externes.

Les volumes sont ajustés séparément pour chaque membre à partir du découpage de la tenue d’origine. Les vêtements reprennent les poids du squelette du personnage qui les porte. Le moteur conserve la surface de contact du personnage, complète les écarts avec les couleurs du vêtement importé et accepte un relief supplémentaire d’un voxel. Les parties sans équivalent gardent leur apparence initiale. Un emplacement absent reste indisponible. Des proportions très différentes peuvent étirer les motifs ou provoquer des intersections. Contrôle le résultat de profil et de dos. Les corrections de **Segmentation** modifient la répartition des voxels, donc aussi la coupe des pièces.

Dans **Tenue 3D**, **Tenue articulée · GLB** produit un seul squelette animé avec des maillages distincts. Les planches **Pixel art · 8 × 8**, **Animation 8 × 8 · PNG** et **24 vues neutres · PNG** utilisent aussi la tenue complète, même en mode isolé. Les autres modes gardent le modèle d’origine. Les exports obtenus directement à partir des dessins, notamment la palette d’origine, les 32 directions et la démo jouable, conservent les couleurs des dessins.

### Reporter des détails sur les diagonales

Dans **Générer 8 vues · IA locale**, clique sur le dos (N) ou un profil (E ou O), dessine sur la vue et valide la retouche. La case **Projeter le dos et les profils retouchés sur les diagonales** reporte les couleurs visibles sur les deux diagonales voisines. Décoche-la pour comparer. Tu peux aussi partir de vues existantes avec **Conserver les vues existantes**. Une diagonale protégée reste telle quelle. Pour la recalculer, ouvre sa case et rétablis la proposition automatique.

Les couleurs des dessins sont projetées sur les surfaces de tête et de corps estimées, en tenant compte de la hauteur et de l’axe de chaque vue. Un détail plus petit qu’un pixel après projection peut disparaître. Pour les accessoires dont la forme dépasse le corps, dessine directement sur la diagonale. Les formes invisibles sans aucun dessin complémentaire restent estimées.

### Ajuster les profils

**Museau** contrôle le relief vers l’avant sur les deux profils. Une petite zone sombre au centre du bas du visage associée à deux oreilles séparées active une première estimation. Remets la valeur à zéro si une bouche ou une moustache a été prise pour un museau. Pour les très petits visages, la projection garde davantage de pixels de la bande centrale, par exemple la visière d’un casque.

**Recul de l’accessoire** règle la distance entre le corps et l’extrémité de l’accessoire détecté. Désactive **Décaler les accessoires vers le dos** si le personnage porte un objet devant lui. Les deux curseurs utilisent un pourcentage de la hauteur du personnage. Le résultat dépend de la place disponible et des arrondis au pixel. Les réglages s’appliquent aux vues non protégées. Le projet enregistre les dessins appliqués. Lors d’une nouvelle génération les curseurs reprennent leurs valeurs initiales.

Le premier réseau neuronal a été entraîné sur des silhouettes synthétiques. Il estime les proportions et la profondeur depuis 32 mesures de largeur. Le moteur projette ensuite les couleurs de la face sur des volumes simples. Le dos, les profils et les éléments masqués sont des estimations. Les détails invisibles comme un sac dans le dos sont à ajouter à la main. Le second réseau aide à placer les articulations avec les huit vues.

Les projets du dossier **Modeles** et la démo **Clairiere.html** utilisent les huit dessins de référence de chaque personnage. Le dossier **Depuis-la-face** contient les projets et modèles reconstruits depuis un seul PNG de face, pour comparer les deux parcours.

## Démo jouable

Ouvre **Clairiere.html** pour tester les deux personnages. Utilise les flèches ou ZQSD pour marcher, Maj pour courir, Espace pour sauter et E pour saluer. Sur un écran tactile, garde le doigt sur le terrain et utilise les boutons. Le but est de ramasser cinq cristaux.

Pour charger les projets 3D préparés avec les cinq animations, ouvre **studio.html**, clique sur **Ouvrir**, puis choisis **Modeles/Nox/Nox.sprite.json** ou **Modeles/Chevalier/Chevalier.sprite.json**. Ouvre ensuite **3D · Squelette**. Le dossier Modeles contient aussi les GLB, les rendus à la palette d’origine (suffixe -source), les rendus non éclairés (suffixe -pixels) et les planches éclairées.

Le bouton **Démo jouable · HTML** crée une version autonome avec le personnage actuel et ses gestes. Les images sont intégrées dans le fichier. Aucun compte n’est nécessaire pour jouer. Le décor sert à évaluer les mouvements, les objets décoratifs n’ont pas de collision.

## Reconstruire un squelette 3D

Ouvre studio.html dans un navigateur récent compatible WebGL 2. La reconstruction est locale, sans clé API. La clé sert uniquement à créer des images manquantes via le service d’images.

1. Clique sur **8 vues PNG → 3D** puis choisis **exemples/Nox-directions.png** ou **exemples/Chevalier-directions.png**. Tu peux aussi ouvrir un projet .sprite.json et cliquer sur **3D · Squelette** quand les huit vues sont présentes.
2. Pour ton propre personnage, fournis une rangée transparente de huit cases carrées. Commence de face, puis tourne vers la droite de l’écran par pas de 45°. L’ordre est S, SE, E, NE, N, NO, O, SO. Garde la même pose neutre debout, la même échelle et les pieds alignés. Évite les ombres au sol. Une rangée importée remplace le projet courant après confirmation.
3. Fais glisser la scène pour tourner la caméra. La molette règle le zoom. Les huit boutons alignent la caméra sur les références. Pose neutre suspend l’animation. Le menu d’affichage permet d’isoler le volume ou le squelette.
4. Clique sur une articulation ou utilise la liste des os. En mode **Position des articulations**, déplace le pivot selon les trois axes, en pourcentage de la hauteur. Relâche le curseur pour recalculer la liaison des voxels aux os. Cela modifie tous les mouvements. En mode **Pose de l’image**, sélectionne une image et corrige les angles de l’os pour cette image dans toutes les directions. Gauche et droite désignent les côtés du personnage. Réinitialiser ne concerne que l’os et le mode choisis.
5. Le bouton **Enregistrer** conserve les sources, les corrections du squelette et les poses dans le projet JSON. Les poses 2D et 3D ont leurs propres corrections. La cadence, l’amplitude, le découpage et les pivots 2D participent à la reconstruction. Pour animer depuis un projet enregistré, ouvre-le puis utilise **3D · Squelette**.

### Inspecter la rotation et les appuis

Dans **3D · Squelette**, le menu d’affichage en haut à gauche donne accès à trois modes supplémentaires.

- **Pixels + repères** affiche à gauche les pixels projetés sur le volume et à droite la position des articulations et des points de surface. Les petits carrés suivent les contours du crâne, du tronc et des membres. Les croix correspondent aux os sélectionnables. Les carrés servent à inspecter la rotation et ne déforment pas le maillage.
- **Original + animé** compare le dessin de référence le plus proche à la pose actuelle. Clique sur **Rotation** ou fais glisser horizontalement. Les modes en pixels utilisent un angle de vue horizontal. Pour regarder le modèle d’en haut ou d’en bas, repasse en **Volume**.
- **8 directions** affiche les huit vues à la même phase. Active **Fluide** pour interpoler la lecture entre les huit poses, puis désactive-le pour voir la cadence des planches. La fluidité dépend de la machine.

Le programme cherche un débordement latéral persistant à la hauteur du bassin dans les vues de face et de dos. Lorsqu’il retrouve ce volume vers l’arrière, il peut ajouter un os **Accessoire arrière** attaché au bassin. Sa rotation suit le mouvement avec un léger décalage. Une extension latérale suffisamment longue reçoit aussi un os **Extrémité arrière**. Son pivot est placé dans le volume. Sa flexion suit la base avec un retard pendant les mouvements intégrés. Sélectionne chaque os pour corriger ses angles ou son pivot. Ce critère géométrique peut confondre un objet tenu en main et une queue. Les vêtements amples et les silhouettes très asymétriques demandent une vérification.

**Rotation · 32 angles PNG** fige la pose courante et produit quatre rangées de huit vues. **Animation · 32 directions** exporte une rangée par angle et huit colonnes temporelles, même quand la lecture est en pause. L’angle initial est la face, puis la rotation avance de 11,25° vers la droite. Une marge d’un quart de case arrondie au supérieur est ajoutée de chaque côté. Les cases mesurent 72 px pour Nox et 48 px pour le chevalier.

Sur les planches animées à 32 directions, le moteur corrige les changements de couleur isolés aux angles intermédiaires quand les deux vues voisines et les deux poses voisines donnent la même couleur. Il conserve les huit directions de base et la transparence. Pour limiter les disparitions de petits détails, il suit aussi les couleurs rares présentes dans les deux dessins voisins. Si une couleur disparaît entre deux positions proches, il essaie de la replacer sur une zone déjà opaque. Vérifie les mouvements où un objet passe devant le visage, car une disparition peut être volontaire.

Quand un bras découvre le torse, le moteur cherche une couleur sur une vue où la même région du personnage est visible. Il privilégie les angles proches et tient compte de la profondeur. Il stabilise aussi les yeux et le museau sur la grille de pixels pendant les petits mouvements de tête. Il comble les fissures courtes entre pixels voisins du dessin, répare les séparations d’un pixel entre morceaux d’une silhouette initialement continue et conserve les détails isolés si les vues sources en contiennent.

Le dossier **Rotation32** contient les quatre mouvements à 32 directions issus des huit vues de référence. **Depuis-la-face/Rotation32** contient les mêmes mouvements à partir du PNG de face. Chaque parcours a sa propre démo **Clairiere.html**.

Pour stabiliser les diagonales, le moteur compare les deux angles voisins à pose identique. Quand ils s’accordent sur une couleur présente dans le voisinage immédiat, il peut remplacer un pixel isolé par cette couleur. Une seconde passe examine cinq angles à la fois pour réduire les alternances de couleur qui persistent. Elle exclut les pixels attribués à la tête et recherche les détails en déplacement avant de modifier une couleur. Les deux passes préservent la transparence, la palette et les huit angles d’origine. Elles agissent sur les rotations en pixel art à pose fixe. Elles ne modifient ni les clés d’animation ni le modèle GLB.

Les vues intermédiaires sont calculées par reprojection des pixels des deux vues voisines avec un tampon de profondeur. Le passage d’une source à l’autre peut se voir sur un contour, un œil ou un accessoire. Les petits sprites sont sensibles aux arrondis. Le fichier GLB contient le maillage et ses animations, tandis que la reprojection en pixels est disponible dans le studio et les exports PNG.

### Créer et réutiliser un mouvement

Clique sur **＋ Créer**, donne un nom à la boucle et choisis un os. Sur la première image, clique sur **Poser une clé** pour fixer la pose de départ. Sur la cinquième image, tourne cet os avec les curseurs. Les images intermédiaires sont calculées automatiquement, y compris le retour à la première pose. Une clé suffit à fixer une rotation constante sur un os. **Réinitialiser cet os** efface sa clé sur l’image courante. Les quatre mouvements d’origine gardent leurs corrections image par image.

**Enregistrer le mouvement** télécharge les rotations locales du mouvement personnalisé dans un fichier .motion.json. Utilise **Importer** à côté de la lecture dans la scène 3D pour appliquer le fichier à un autre personnage. Essaie exemples/Salut.motion.json. La longueur des membres et les proportions restent celles du personnage cible. Un même geste peut nécessiter des corrections, notamment si une main traverse un accessoire. Chaque projet accepte jusqu’à seize boucles personnelles de huit images.

Pour voir la boucle finalisée, sélectionne **Comparer** et passe en lecture. La vignette de gauche affiche la source de la direction la plus proche. À droite, l’éditeur montre le résultat de **Animation · palette d’origine**. Cet export projette les pixels sur la surface 3D, anime les points et utilise un tampon de profondeur pour les zones qui se découvrent. Les petits mouvements de tête sont stabilisés. L’éditeur ajuste le cadrage par direction pour éviter de couper les mains ou les pieds. Pour une échelle commune à tous les mouvements, choisis Pixel art.

### Fichiers 3D et images

- **GLB** contient un maillage en voxels, des couleurs par sommet, un squelette à 16 à 18 os et toutes les animations en boucle du projet. Le personnage est orienté vers +Z, avec +Y vers le haut et une hauteur de référence de 1,60 m. Pour prévisualiser les couleurs fixes du GLB, décoche la projection des couleurs dans l’éditeur.
- **Squelette JSON** contient les positions locales de repos en mètres et les indices parents. Le GLB contient aussi les poids et les mouvements. Le JSON du squelette seul ne rouvre pas un projet.
- **Pixel art** rend directement à la résolution de travail, sans lissage et sans éclairage. **Animation 8 × 8** utilise des cases de 128 px, avec éclairage. Chaque rangée correspond à l’une des huit directions, chaque colonne à une image. Les huit images durent ensemble une seconde à 8 i/s.
- **24 vues neutres** rend huit colonnes et trois lignes à 0°, +45° et −45°. La première ligne regarde le personnage à l’horizontale.
- La projection des couleurs interpole les deux vues voisines dans l’aperçu 3D et tient compte des surfaces masquées. La case de projection concerne le volume et ses rendus. L’export avec la palette d’origine utilise toujours les sprites. Le GLB conserve des couleurs indépendantes de la caméra.

### Ce que calcule l’éditeur

Le moteur aligne les silhouettes et estime les articulations par triangulation pondérée. L’option **Estimation anatomique par IA** combine ces mesures avec les prédictions d’un petit réseau neuronal local. Le réseau utilise les largeurs de la silhouette à 24 hauteurs dans trois groupes d’angles. Il estime cinq hauteurs articulaires et deux écarts latéraux. Les coordonnées en profondeur restent estimées par géométrie. Désactive l’option pour comparer avec la triangulation seule.

Le modèle est entraîné sur un ensemble de 16 000 profils humanoïdes synthétiques incluant des variations de proportions, d’accessoires et de résolution. Sur 2 000 cas synthétiques séparés, les erreurs absolues moyennes par mesure vont de 0,46 à 1,74 % de la hauteur. Ces scores ne mesurent pas la précision anatomique sur les personnages dessinés. Le modèle est destiné aux bipèdes debout. Une posture assise, une cape large ou un corps non humanoïde peuvent nécessiter un autre découpage.

Le volume initial retient les voxels cohérents avec six silhouettes sur huit, dont au moins une vue de face ou de dos et une de profil. Ensuite le moteur teste des retraits et des ajouts locaux pour réduire les désaccords de projection. La dernière passe calcule la largeur projetée des cubes, qui augmente en diagonale. Le retrait d’un ensemble de voxels doit éliminer plus de trois pixels excédentaires par pixel du dessin perdu. Les ajouts voisins doivent réduire le nombre total d’erreurs. Le recouvrement indique le rapport intersection sur union entre la silhouette du volume et le dessin aligné, à la résolution de chaque vue. Il sert à mesurer l’ajustement des vues utilisées pour reconstruire le modèle. Ce n’est ni une mesure de la profondeur réelle ni un test sur de nouvelles vues.

Le squelette humanoïde compte 16 os et jusqu’à deux os pour un accessoire arrière. Les articulations mélangent les influences de deux os voisins. Les zones cachées, les vêtements et les queues restent approximatifs. La résolution du volume est limitée à 56 voxels en hauteur. Les grandes flexions peuvent créer des trous ou des superpositions.

## Tester en local

Ouvre studio.html dans un navigateur récent. Aucune installation n’est nécessaire pour animer et exporter. Le renard Nox est un exemple dessiné en code avec huit vues et des masques ajustés à la main.

1. Clique sur une direction ou sur le bouton de rotation au centre des huit vues.
2. Choisis Marche, Course, Repos ou Saut. Clique sur une des huit images pour suspendre la lecture. Les flèches changent la direction et la barre d’espace commande la lecture.
3. Sélectionne un membre puis ajuste l’angle de cette image. Les réglages sont propres au mouvement et à la direction. Le bouton Copier sur 8 vues applique les deux corrections du membre à la même image des huit vues. Gauche et droite désignent les côtés de l’écran.
4. Enregistre ton projet au format .sprite.json avant de quitter. Ouvrir restaure les vues, le découpage, les corrections et la cadence. Il n’y a pas de sauvegarde automatique.

## Créer un personnage

Importe un PNG transparent du personnage entier vu de face, dans une pose neutre, bras légèrement séparés du corps. Tu peux aussi déposer le PNG sur la scène. Essaie exemples/Nox.png. Les cases carrées de 32 à 256 pixels avec une marge suffisante sont conservées. Les autres images sont recadrées et centrées. La case de travail mesure au maximum 256 × 256 pixels. Les très grandes images sont réduites. La vue de face sert de référence pour les autres vues.

### Génération directe avec l’API OpenAI

Python 3.9 ou plus récent suffit. Aucun paquet supplémentaire n’est requis. Décompresse le dossier et ouvre un terminal dans ce dossier.

- Sur Windows, lance `py serveur.py`.
- Sur macOS ou Linux, lance `python3 serveur.py`.

Saisis ta clé API OpenAI dans le terminal, puis ouvre http://127.0.0.1:8765/ dans ton navigateur. La saisie est invisible. Le serveur lit aussi la variable OPENAI_API_KEY. Ne place jamais ta clé dans le HTML, un projet ou une conversation. Arrête le serveur avec Ctrl+C.

Dans cette page locale, importe la vue de face, clique sur **OpenAI ou ChatGPT** puis confirme l’envoi. Le serveur transmet le PNG source et la consigne au service de modification d’images d’OpenAI. Il demande une planche PNG transparente de 1024 × 1024 avec gpt-image-1.5 en qualité élevée. La facturation de l’API est distincte de l’abonnement ChatGPT. Vérifie ton accès et les tarifs avant de confirmer. Une nouvelle tentative peut être facturée. Aucun envoi automatique ni nouvelle tentative automatique.

Le serveur écoute uniquement sur 127.0.0.1. La clé reste côté serveur. Les projets sont enregistrés par téléchargement. Le bouton Planche IA brute permet de sauvegarder séparément le résultat reçu, même si les cases doivent être recadrées. Ce fichier brut ne fait pas partie du projet JSON.

### Utiliser un outil de génération d’images séparé

Dans studio.html, clique sur **OpenAI ou ChatGPT** puis ouvre Utiliser ChatGPT avec ma propre image. Copie la consigne et joins ton PNG à une conversation permettant la génération d’images. Télécharge le résultat transparent et choisis Importer la planche IA. La planche carrée doit respecter cette disposition.

| NO | N | NE |
|---|---|---|
| O | vide | E |
| SO | S | SE |

Le modèle peut inverser une vue ou modifier un détail. La vue S reste celle que tu as importée. Les autres vues sont alignées sur les pieds, ramenées à la hauteur du sprite original et rapprochées de sa palette si elle contient entre 3 et 128 couleurs. Contrôle le résultat avant de l’accepter. Pour corriger une case, sélectionne-la et clique sur Remplacer cette vue. Une case vide permet également de charger un PNG.

Importer une planche accepte aussi une rangée horizontale de huit cases carrées dans l’ordre S, SE, E, NE, N, NO, O, SO. Cette option conserve les couleurs de la planche. Importe d’abord le PNG de face.

## Découpage et limites

Le squelette 2D comporte un torse et quatre membres à deux segments. Active Afficher le squelette et clique sur une image. Déplace un coude ou un genou pour tourner le membre entier, une main ou un pied pour modifier la flexion. Les repères ne figurent pas dans les PNG.

Le curseur Position du coude ou Position du genou place le pivot le long du membre pour toute la direction actuelle. La rotation et la flexion sont des corrections du mouvement sur une seule image. Réinitialiser efface ces deux corrections. Pour rétablir un pivot, remets-le à 50 %. Les anciens projets restent lisibles mais les mouvements sont recalculés.

Le personnage Nox dispose de couches séparées sous les membres tant que son masque d’origine est intact. Sur une image importée, le découpage repose sur les pixels visibles. Si un profil étroit ne présente aucun bras distinct, une bande du torse est dupliquée pour suggérer le bras visible. L’autre bras peut rester masqué.

 Le torse inclut la tête. Les jambes et les bras sont séparés selon les proportions indiquées. Il n’y a ni reconstruction 3D ni inférence de squelette. Les parties cachées ou qui se chevauchent peuvent laisser des trous. Les rotations amples peuvent dépasser de la case. Réduis l’amplitude si nécessaire.

Active les repères et règle la hauteur des épaules et des hanches, mesurée depuis le haut du personnage. Corriger le découpage permet de peindre les pixels d’une cape, d’une arme ou d’une queue dans la bonne partie. Le pinceau agit sur la direction actuelle. Choisis Découpage automatique pour supprimer les affectations locales. Termine le découpage pour relancer la lecture.

## Export

Les PNG conservent la transparence. Choisis la taille native pour éviter tout redimensionnement supplémentaire.

- Animation 8 × 8 contient 8 lignes dans l’ordre S, SE, E, NE, N, NO, O, SO. Chacune comporte 8 images de gauche à droite.
- Animation de la vue actuelle produit une seule rangée de 8 images.
- 8 directions produit les poses neutres sur une rangée de huit cases carrées.
- Image actuelle exporte une case. Clique d’abord sur l’image souhaitée pour arrêter la lecture.

Dans le moteur de jeu, désactive le filtrage linéaire et règle la cadence choisie dans l’éditeur. Un PNG ne stocke pas la vitesse de lecture.


## Chevalier

Le projet exemples/Chevalier.sprite.json utilise les quatre vues cardinales de Chasersgaming (CC0, https://opengameart.org/content/rpg-character-knight-sms) et quatre diagonales générées par IA. Les deux projets de démonstration sont fournis avec leurs planches de marche, course, saut et repos.

## Régler les appuis et la vitesse dans un jeu

**Marche** et **Course** calculent les deux jambes ensemble. Le bassin descend selon la portée des jambes, les pieds restent à plat pendant l’appui et le genou se plie pendant le retour. Le réglage **Amplitude** modifie la foulée. Les corrections manuelles sont appliquées ensuite et peuvent déplacer un appui.

Le GLB contient des cycles sur place. Pour avancer, multiplie la valeur de `travelPerFrame` du JSON du squelette par la cadence des poses en images par seconde. La première valeur correspond à la marche, la seconde à la course. Le résultat est une vitesse en mètres par seconde selon l’axe local +Z. Un cycle dure huit poses. L’export GLB échantillonne les jambes et le bassin quatre fois par pose pour mieux conserver les contacts entre deux poses. La démo **Clairière** ajuste la vitesse en pixels selon la direction et le cadrage de chaque planche. En vue de face, le déplacement vertical du personnage sur la carte reste une convention de jeu.

Les animations PNG à palette d’origine et les planches de 32 directions comparent chaque pose à la précédente et à la suivante, y compris au raccord de la boucle. Cette correction conserve le contour et exclut les pixels attribués à la tête. Une pose affichée seule dans l’aperçu 3D peut donc différer de la planche animée. Les petits détails qui se déplacent vite restent difficiles à distinguer d’un changement de couleur parasite.

## Vérifier le volume

Dans **Squelette 3D**, sélectionne **Diagnostic 3D** puis **Vue la moins fidèle**. Les trois panneaux alignent le dessin, la profondeur (les surfaces proches sont plus claires) et les écarts. Le vert indique les pixels communs, le rose les pixels manquants et l’orange les pixels en trop. Clique sur une direction pour examiner un autre angle.

Le score est la surface commune divisée par la surface totale couverte par au moins une des deux silhouettes. Le JSON du squelette détaille ces mesures dans `projections`, dans l’ordre S, SE, E, NE, N, NO, O, SO. Elles concernent le volume de départ en pose neutre, avant échange de vêtements. Depuis un seul PNG, sept vues sont estimées. Une bonne correspondance ne garantit donc pas que les détails cachés soient exacts.

Coche **Comparer à l’opposé** pour remplacer la profondeur par les différences entre le dessin affiché et le dessin opposé retourné et aligné. Le jaune indique les pixels présents uniquement ici, le violet ceux présents uniquement à l’opposé. Si les grilles ne coïncident pas, la comparaison est désactivée et `oppositeDifference` vaut `null`. Ce compteur mesure les différences entre dessins indépendamment du modèle.
