# Interface

Comment l'application se présente et se manipule.

[← Retour au README](../README.md)

---


## Interface

### Verre clair

Depuis novembre 2026, l'interface suit le langage d'Apple : des surfaces de
verre translucides posées sur un fond pastel en mouvement. Les couleurs sont
dans `tokens.css` ; le verre (flou, reflet, ombre) dans `glass.css`, chargée
après `app.css`. Retirer cette ligne de `index.html` rend les surfaces
opaques sans rien changer d'autre.

- **Couleurs.** Un seul accent, le bleu d'Apple. Le bouton plein prend celui
  d'apple.com (`#0071E3`, 4,6:1 sous un libellé blanc), un cran plus profond
  que `#007AFF`, qui n'y tient que 4,0:1. Gains, pertes et alertes reprennent
  les couleurs système dans leur version lisible en texte.
- **Le verre.** Fond translucide, flou saturé de ce qui passe dessous, filet
  clair en haut du bord et ombre longue. Il habille cartes, indicateurs,
  observations, modales, menus, calendrier et toasts, jamais les conteneurs
  de `RANGEES`, qui ne doivent rien peindre.
- **La barre du haut** flotte en capsule. Une pilule de verre glisse sous
  l'onglet actif : le même élément unique qu'avant, habillé autrement.
- **Le mouvement.** Les durées restent celles d'`app.css`. Une seule courbe
  s'ajoute, `--spring`, réservée aux gestes : la pilule d'onglet, un bouton
  qu'on enfonce, une modale qui jaillit. Le survol soulève les indicateurs de
  quelques pixels. Ces gestes passent par les propriétés `translate` et
  `scale` : les animations d'entrée écrivent `transform` jusqu'à leur fin et
  écraseraient tout déplacement qui passerait par lui. Le patrimoine net
  défile jusqu'à sa valeur, en partant de la précédente (`App.compter`).
- **Typographie.** La police du système (SF Pro, Segoe UI Variable). Les
  montants gardent leurs chiffres tabulaires mais quittent la chasse fixe ;
  les ISIN et les motifs la gardent (`--font-code`).
- **Thème.** Sombre par défaut, en verre fumé. Le clair est au choix, le suivi du
  système reste un choix dans les réglages. L'écran de lancement est toujours
  sombre, pour ne pas précéder l'application d'un éclair blanc.

Ce qui suit décrit l'identité précédente, « kaki & bronze ». Elle colore
encore le logo et l'écran de lancement ; le reste de l'interface l'a quittée.

**`app/static/css/tokens.css` fait autorité sur l'identité visuelle.** `app.css`
n'écrit **aucune couleur en dur** — il ne consomme que des *rôles*
(`--bg-page`, `--action`, `--gain`…). Remplacer ce seul fichier suffit à changer
toute l'apparence.

Palette actuelle, « kaki & bronze », bâtie sur six couleurs : `black #08090A`,
`lilac-ash #A7A2A9`, `bright-snow #F4F7F5`, `charcoal #575A5E`,
`black-forest #113406`, `bronze #CE7E0F`.

**Le vert a été ramené vers le bronze.** `black-forest` est à 106° sur la roue,
le bronze à 35° : 71° d'écart, deux couleurs qui se tiraient l'une contre
l'autre. La rampe kaki est reconstruite à **70°**, soit 35° du bronze — deux
teintes analogues, qui s'accordent. La couleur source reste dans le fichier.

**La barre du haut est anthracite**, sans teinte de marque : elle appartient à
la page plutôt qu'elle ne la surplombe. Seul l'onglet actif porte une couleur,
un filet bronze. En thème sombre elle est posée un cran au-dessus du fond de
page pour se détacher sans se colorer.

### Quatre ajouts assumés à la palette

Une palette de six couleurs ne suffit pas à une application financière. Les
ajouts sont documentés en tête de `tokens.css` :

1. **Un rouge** (`--brick`). La palette n'en contient aucun, or une perte doit se
   distinguer d'un gain. Sans lui, il aurait fallu surcharger le bronze — déjà
   pris par l'alerte — et une moins-value serait devenue indistinguable d'un
   avertissement. Le rouge choisi est chaud et désaturé, dans la famille du
   bronze.
2. **Une rampe kaki complète.** La couleur source est à 11 % de luminosité :
   parfaite en texte sur fond clair, invisible sur le noir du thème sombre. Neuf
   nuances, teinte fixe à 70°, seule la luminosité change.
3. **Dix couleurs catégorielles, volontairement hors palette.** Sur un
   camembert, la question n'est pas l'harmonie avec la marque mais de distinguer
   une part de sa voisine : dix nuances de kaki auraient été indéchiffrables.
   Teintes réparties sur toute la roue, avec une variante plus claire pour le
   thème sombre.
4. **Un gris de texte plus foncé que `lilac-ash`.** Mesuré, `lilac-ash` sur
   `bright-snow` ne donne que **2,5:1**, très en dessous du seuil de 4,5:1 — et
   l'application affiche beaucoup de libellés en 12 px. `lilac-ash` garde donc
   les bordures et les états désactivés, où le contraste importe peu.

Contrastes vérifiés par le calcul, dans les deux thèmes. Texte : principal
19,9:1, secondaire 6,9:1, discret 4,9:1, gain 7,0:1, perte 6,3:1, alerte 4,9:1 —
tous au-dessus de 4,5:1. Couleurs de graphique : toutes au-dessus de 3:1, le
seuil des objets graphiques.

### Couleur de texte et surface de bouton sont deux rôles distincts

`--action` habille le **texte**, les bordures et les icônes : en thème sombre il
est clair, pour ressortir du fond. `--action-surface` remplit les **boutons
pleins** : il reste foncé dans les deux thèmes, puisqu'il porte du texte clair.

Les confondre est un piège classique, et il avait été tendu ici : le bouton
primaire prenait en thème sombre un kaki clair sous un libellé clair, soit
**1,56:1** — illisible. Séparés, on obtient 9,3:1 en thème clair et 4,8:1 en
thème sombre, le bouton restant nettement détaché de sa carte (10:1 et 3,5:1).
Le survol assombrit encore, dans les deux thèmes.

### Fond animé

> Depuis le verre clair, le fond est **figé** : quinze surfaces floutées
> au-dessus d'un fond qui bouge, c'étaient quinze flous recalculés à chaque
> image. Ses couleurs restent, vues à travers le verre. Ce qui suit décrit le
> mouvement d'origine, toujours dans `app.css`.

Un fond « lampe à lave » dérive derrière la page : quatre masses kaki et bronze,
floutées, en **mouvement continu**.

Chaque trajet est une **boucle fermée** — l'image à 100 % est identique à celle à
0 % — jouée en `linear`, sans `alternate`. C'est ce qui distingue un vrai
mouvement d'un va-et-vient : avec `alternate` et une courbe `ease-in-out`, la
masse ralentit jusqu'à l'arrêt à chaque extrémité puis repart en marche arrière,
et cet à-coup se voit. Ici la dérive ne s'arrête jamais et ne rebrousse jamais
chemin. Les quatre durées (17, 23, 29 et 13 s) sont premières entre elles : la
composition d'ensemble ne se répète qu'au bout de plusieurs minutes.

**Une animation qui tourne n'est pas une animation qu'on voit.** La première
version parcourait 13 vw en 9 secondes, soit environ 7 px par seconde sur une
forme floutée à 80 px : les quatre animations étaient bien à l'état `running` et
leur timeline avançait, mais le résultat était sous le seuil de perception, donc
immobile à l'œil. Les trajets ont été portés à 34–46 vw sur des cycles deux fois
plus courts, le flou ramené à 56–64 px et l'opacité relevée. Vitesse mesurée :
environ 0,2 largeur de masse par seconde — indépendante de la taille de l'écran,
puisque tout est exprimé en `vw`.

Trois contraintes tenues :

- **Lisibilité.** Cartes, barre de navigation et modales sont opaques : le
  mouvement ne se voit que dans les marges, jamais sous un chiffre.
- **Performance.** Le flou est appliqué **une seule fois sur le conteneur**, pas
  sur chaque masse — une passe GPU au lieu de quatre. L'animation ne touche que
  `transform`, jamais `top`/`left` qui forceraient un recalcul de mise en page à
  chaque image. `contain: strict` isole le rendu du reste de la page.
- **Respect du réglage système.** `prefers-reduced-motion: reduce` fige le
  mouvement en gardant les couleurs.

L'intensité se règle par deux variables dans `tokens.css` : `--lava-opacity`
(0,20 en clair, 0,32 en sombre) et `--lava-blur`. Mettre l'opacité à `0` suffit
à le désactiver.

Le symbole de la marque (quatre barres ascendantes surmontées d'un point) sert
au logo du bandeau, au favicon et à l'icône de l'exe (`app/static/img/`). Il a
été recoloré sur la palette : dégradé de kaki culminant sur le bronze. L'icône
applicative reste posée sur fond clair — sur le kaki profond de la barre de
navigation, sa barre la plus foncée tomberait trop bas en contraste.

Thème clair et sombre via `[data-theme]`, posé sur `<html>` avant le premier
rendu pour éviter tout flash. Par défaut il suit le réglage du système ;
*Paramètres → Affichage* propose trois crans (Système, Clair,
Sombre), mémorisés localement. Le bouton de la barre du haut cachait son état
sous une icône, il a été retiré. Les montants sont en police monospace
tabulaire, conformément aux tokens.

### Trois règles de mise en page

1. **Un chiffre domine chaque écran.** La vue d'ensemble ouvre sur le patrimoine
   net en 40 px, avec sa variation sur un mois ; actifs, dettes et épargne
   descendent d'un cran, les indicateurs secondaires encore d'un cran. Aucun
   chiffre n'est répété d'un niveau à l'autre.
2. **Une seule barre collante.** Identité, navigation et contrôles tiennent dans
   un bandeau de 58 px. Deux bandeaux empilés donnaient une impression
   d'encombrement, et les statistiques glissées dans l'en-tête étaient illisibles
   à cette taille — elles ont été retirées au profit du héros.
3. **Les explications se replient.** Le pédagogique passe en `<details
   class="note">` : disponible pour qui le cherche, silencieux sinon. Les
   **avertissements** (confidentialité, total partiel, estimation indicielle)
   restent toujours visibles — ce n'est pas la même chose.

Moins de cadres, aussi : les groupes d'actifs sont séparés par des filets plutôt
qu'encadrés, les barres de répartition sont passées de 20 à 8 px, et les ombres
au survol ont disparu — la profondeur vient de la hiérarchie, pas du relief.

Les animations sont calées sur la même courbe et les mêmes durées (`--ease`,
`--t-fast` 130 ms, `--t` 220 ms, `--t-slow` 380 ms, définies en haut de
`app/static/css/app.css`) pour que l'ensemble bouge d'un seul bloc : dépli des
groupes d'actifs, barres de répartition qui se remplissent, modales en
fondu-échelle, notifications qui glissent.

### Entrée du contenu : un déroulement, pas une apparition

L'**arrivée du contenu** — au démarrage comme au changement d'onglet — se fait
en cascade du haut vers le bas : chaque bloc monte de 28 px en se dépliant
légèrement depuis son bord supérieur (`transform-origin: top`), comme une bande
qu'on abaisse. `--t-reveal` 620 ms par bloc, `--reveal-step` 45 ms de décalage,
soit environ 1 s pour que la page entière se soit posée.

**Ni flou, ni rejeu.** Les entrées et le carrousel animaient aussi un
`filter: blur()` : sur une carte en verre, un filtre coupe le
`backdrop-filter`, et la carte arrivait mate avant que le verre ne s'allume
d'un coup. Ils n'animent plus que `transform` et `opacity` (`glass.css`). Et un
enregistrement ne rejoue plus l'entrée : `App.refresh` redessine l'onglet sur
place au lieu de le masquer le temps de la requête.

Les **rangées s'ouvrent cellule par cellule** : la ligne d'indicateurs ne
débarque pas d'un bloc au milieu de la cascade, ses quatre cases se succèdent.
L'ordre est calculé en JavaScript plutôt qu'avec `nth-child`, précisément pour
pouvoir déplier les rangées dans le décompte général.

### Carrousel : changement de mois et d'onglet

Les deux pages sont **côte à côte et défilent ensemble**, sur une largeur de
panneau entière. Celle qu'on quitte part d'un seul tenant, comme une page qu'on
pousse ; celle qui arrive garde son décalage bloc par bloc et son léger
étirement.

Le même mouvement sert **au changement de mois et au changement d'onglet** : les
onglets sont eux aussi ordonnés de gauche à droite, aller de *Dépenses* vers
*Patrimoine* c'est avancer. Le sens se déduit de la position de l'onglet dans la
barre, sans avoir à le préciser à l'appel — et rester sur le même onglet (un
simple rafraîchissement après une saisie) ne déclenche rien : on retombe alors
sur le déroulement vertical.

**Aucun fondu.** C'est le point qui décide de tout : la matière reste opaque et
se contente de se déplacer. Une version précédente faisait disparaître l'ancien
en fondu pendant que le nouveau apparaissait — cela se lisait comme une
substitution, pas comme un geste. L'opacité reste à 1 d'un bout à l'autre de la
course (vérifié par échantillonnage).

La **distance de défilement vaut la largeur de `main`**, mesurée en JavaScript à
chaque transition. `main` reçoit `overflow-x: clip` — sans découpe, on verrait
les blocs défiler dans les marges d'une page large. `clip` plutôt que `hidden` :
il découpe sans créer de conteneur de défilement.

**Une rangée dépliée ne doit rien dessiner.** Les conteneurs listés dans
`RANGEES` (`app.js`) sont ouverts cellule par cellule : la rangée elle-même
n'est jamais animée, seules ses cellules le sont. Un conteneur qui porte une
bordure ou un fond verrait donc ce décor rester immobile pendant que son
contenu s'en va. C'est ce qui arrivait au filet sous le héros : `.hero` y
figurait alors qu'il porte un `border-bottom`, et la ligne grise restait figée à
l'écran le temps de la transition. Le héros s'anime désormais d'un seul tenant.

### Deux niveaux d'animation, au choix de l'utilisateur

`data-anim` sur `<html>`, posé **avant le premier rendu** (la première
apparition se joue dès le chargement, un réglage plus tardif arriverait après
elle) :

| | complet | économe |
|---|---|---|
| Flou d'amorce | oui | non |
| Déroulement | 1050 ms, pas de 95 ms | 620 ms, pas de 55 ms |
| Carrousel | 560 ms | 400 ms |
| Fond « lampe à lave » | animé | figé |

Le partage n'est pas arbitraire : un déplacement ou une opacité sont traités par
le compositeur — la couche est dessinée une fois puis déplacée. Un
`filter: blur()` qui varie oblige à **redessiner** l'élément à chaque image, et
jusqu'à dix blocs s'animent ensemble. En dessous de 60 images par seconde, un
flou animé ne se lit plus comme un flou mais comme des saccades. Le mode économe
garde donc les mêmes trajectoires et les mêmes courbes, sans le flou.

**Il n'y a plus aucune détection automatique**, et c'est délibéré. Deux
mécanismes décidaient à la place de l'utilisateur :

- une estimation d'après `hardwareConcurrency` et `deviceMemory`. Cette seconde
  API n'existe pas dans WebKit : elle valait `undefined`, le repli donnait 4, et
  le test était `<= 4`. **Tout Mac** basculait donc en mode économe, un M5 comme
  le reste, sans aucun moyen d'en sortir ;
- une mesure de fluidité sur les premières images, qui rétrogradait puis
  **mémorisait** sa décision. Une machine momentanément occupée se retrouvait
  durablement en mode dégradé, sans que rien ne le signale.

Le mode complet est le défaut partout, et le mode économe un choix assumé,
depuis *Paramètres → Affichage*. Une machine qui peine, c'est à son propriétaire
de le constater.

`prefers-reduced-motion` reste prioritaire : c'est une préférence système
explicite, posée par quelqu'un que le mouvement gêne. Elle force le mode économe
et coupe en plus le fond animé.

Le détail qui compte : la découpe se fait au bord de `main`, alors que le
panneau est en retrait de la marge interne. Une première version faisait
parcourir la **largeur du panneau** — parfaitement adjacente en théorie, mais
elle laissait dépasser une bande de la page précédente, large exactement comme
cette marge (24 px), sur le côté de la nouvelle. Prendre la largeur de `main`
ajoute un vide de deux marges entre les deux mois, qui défile en une vingtaine
de millisecondes : invisible, contrairement à la bande résiduelle.

Le défilement dure **560 ms** avec 42 ms de décalage entre blocs, soit environ
940 ms au total — deux fois plus rapide que le déroulement vertical, parce qu'on
suit un geste et non une mise en place. La courbe est symétrique : un carrousel
démarre et s'arrête, il ne freine pas à l'arrivée comme un élément qui se pose.

Le panneau quitté est **cloné avant le rendu** et posé hors flux, à une position
mesurée au pixel puisque les marges changent selon la largeur d'écran. Deux
pièges traités :

- **Un canevas cloné arrive vide** — le clonage copie la balise, pas son dessin.
  Sans report explicite du bitmap, les graphiques auraient disparu au moment
  précis de la transition. Ils sont recopiés sur la copie.
- **Les identifiants sont retirés du clone.** Deux `id` identiques dans la page
  et `App.el('#…')` renverrait un élément de la copie au lieu du vrai.

**Les deux mouvements démarrent au même instant, pas au clic.** La copie est
posée figée dès le clic, mais sa sortie n'est armée qu'une fois le nouveau
contenu prêt. Sans cette attente, l'onglet Historique — le plus long à
calculer — voyait sa page sortir, disparaître, puis la nouvelle arriver
longtemps après : deux mouvements successifs au lieu d'un défilement. L'écart
mesuré entre le départ de la sortie et celui de l'entrée est passé de **704 ms
à 3 ms**. La copie restant à l'écran pendant le calcul, il n'y a pas non plus de
page vide.

La copie s'efface par minuterie **calée sur sa propre durée** : elle part d'un
seul tenant, il n'y a pas de décalage à ajouter. Compter celui des blocs
entrants la laissait traîner une demi-seconde de trop, figée sur sa dernière
image par `animation-fill-mode: both` — ce qui prolongeait d'autant la bande
résiduelle.

Un clic rapide sur le mois suivant remplace la copie en cours au lieu d'en
empiler une seconde. Un changement d'onglet pendant la transition la supprime
aussi. Choisir un mois directement dans le sélecteur ne déclenche pas de
défilement : il n'y a pas de sens à représenter.

Un **flou d'amorce** accompagne les deux mouvements — 7 px pour le déroulement
vertical, 5 px pour le carrousel, plus rapide donc moins gourmand en flou. Une
forme nette qui se déplace vite paraît saccadée ; le flou donne la fluidité d'un
mouvement filé. C'est la seule propriété animée non composée par le GPU du
projet — acceptable sur une poignée d'éléments et une seule fois par navigation.
`--reveal-blur: 0` et `--carousel-blur: 0` le suppriment sans toucher au reste.

**Le marqueur d'entrée est posé au rendu et jamais retiré ensuite.** C'est la
règle qui tient tout : modifier `animation-name` sur un élément déjà affiché
relance son animation. Une première version neutralisait l'apparition pendant le
glissement puis rétablissait la règle par minuterie — le rétablissement
relançait la cascade juste après le glissement, donnant l'impression d'un
rechargement de page. Désormais `.revealing` et l'ordre `--i` sont écrits une
fois, au moment où le contenu est mis en place, et n'évoluent plus jusqu'à la
navigation suivante.

`prefers-reduced-motion: reduce` désactive tout, fond animé compris.


## Le premier lancement

Sur une base vide, la synthèse n'a **aucun chiffre à montrer**. Elle en affichait
quand même : un héros à 0 €, quatre indicateurs à « — », deux camemberts
« aucun actif » et une répartition « aucune poche définie ». Et comme le masquage
des montants est actif par défaut, ce zéro arrivait **flouté**. Les deux points
d'entrée existaient bien, mais sur les onglets *Patrimoine* et *Dépenses* :
invisibles depuis l'écran où l'application s'ouvre.

Le panneau ne montre donc plus que deux boutons — *Déclarer mon patrimoine* et
*Importer un relevé bancaire* — tant qu'il n'existe ni actif, ni passif, ni
transaction. Le serveur tranche (`aucune_donnee` dans `/api/overview`, trois
lectures à une ligne) plutôt que l'interface, qui ne voit que le mois affiché et
croirait la base vide dès qu'on recule d'un mois.


## Les 4 onglets

**Vue d'ensemble** — patrimoine net et sa courbe sur 12 mois, répartition du
patrimoine, dépenses et revenus sur 6 mois, camembert des catégories,
répartition cible vs réelle. **Cinq cartes, quatre graphiques** : « Dépenses —
12 mois » et « Dépenses / revenus — 6 mois » traçaient la même grandeur deux
fois, dans deux rangées différentes, sur deux échelles. Les barres donnent
maintenant les trois flux du mois et le trait la moyenne des douze derniers : la
tendance longue est un repère posé sur le détail court, plutôt qu'une carte à
elle seule.

### Le reste à vivre, enfin branché

`services.metrics()` produit **vingt-deux grandeurs** ; l'interface en affichait
**sept**. Parmi les absentes : `reste_a_vivre_mois`, `charges_fixes_mois`,
`part_charges_fixes`, `taux_endettement`, `mensualites_mois`.

La première avait sa propre section dans ce fichier et n'apparaissait sur aucun
écran. Pire : la colonne « Charge fixe » du tableau des rôles n'a **pas d'autre
raison d'être** que de l'alimenter. On cochait donc des catégories pour nourrir
un chiffre que personne ne montrait.

Le reste à vivre a été la cinquième case de la rangée d'indicateurs, puis en
est **retiré** (novembre 2026) : la Vue d'ensemble garde quatre cases. Les
grandeurs restent calculées dans `/api/overview`, et le taux d'endettement
continue d'alimenter les observations.

Les deux pourcentages du détail se rapportent au **revenu moyen des trois mois
révolus** (`revenu_moyen_3m`), pas aux revenus du mois : le libellé le dit. Ils
s'affichaient « des revenus » juste sous un montant de revenus qui n'était pas
leur base.

### Mes versements du mois

L'onglet *Patrimoine* porte, dans l'en-tête de la carte Actifs, un bouton
**+ Versements du mois**. Le salaire
d'octobre tombe fin octobre et s'investit début novembre : la fenêtre propose
donc par défaut le **mois écoulé**, une ligne par livret ou placement ouvert,
et date les versements du **dernier jour de ce mois** pour qu'ils comptent dans
son épargne. Ce qui y est déjà versé s'affiche sous le nom du support.

Chaque ligne d'un compte a sa propre case : on alimente souvent bitcoin ET
ether le même mois.

**Un mois saisi par ce bouton fait foi.** Son épargne et sa carte *Versements
du mois vs cible* (Vue d'ensemble, ex-« Répartition cible vs réelle ») ne
comptent que ces saisies : ni les achats notés au fil du mois, ni l'écart lu
sur la valorisation d'un livret ne s'y ajoutent. Un mois sans saisie garde le
calcul d'avant (versements nets des retraits). La cible se compare aux
versements du mois — c'est une stratégie de DCA —, plus au patrimoine
détenu. Une poche sans type coché se reconnaît au nom d'un type ou d'un
produit (« Livret A »).

Sur un compte à lignes (PEA, assurance vie, crypto), le versement nomme sa
ligne, et une ligne cotée demande la quantité achetée : sans elles, il créait
une ligne « (sans ticker) » et le compte perdait sa valorisation. Tout est
enregistré d'un coup, ou rien (`POST /api/versements-du-mois`).

Si le virement correspondant apparaît sur le relevé du mois suivant plus de
quatre jours après, rattachez-le au produit : sinon il serait compté une
seconde fois comme épargne.

### D'où vient la variation du mois

Le héros donnait la variation du patrimoine net, ▲ ou ▼. Un mois à +2 000 €
peut pourtant n'être que de l'épargne versée, sans que les placements aient
rien rapporté. `services.decomposer_variation` la découpe en quatre parts.
Elles ne s'affichent plus sous le héros (retirées en novembre 2026, avec la
date d'arrêt) ; l'archive de l'Historique les garde :

| Part | Ce qu'elle compte |
|---|---|
| Apports | Versements et retraits. Un produit ouvert compte en entier, un produit clos aussi, en négatif. |
| Performance | L'écart de plus-value des produits détenus aux deux dates, intérêts de livret compris. |
| Immobilier | La même chose pour les biens, à part : une réévaluation par indice n'est pas un gain réalisable. |
| Dettes | Le capital remboursé, ou emprunté. |

La performance se calcule par différence : la somme des quatre parts tombe au
centime sur la variation, sans résidu d'arrondi. L'archive de l'Historique
porte la même décomposition, mois par mois.

Deux états vides distincts, parce que **le même zéro recouvre deux situations**
qui n'appellent pas la même phrase : aucune catégorie marquée charge fixe (le
réglage n'a jamais été fait, on y emmène), ou aucun revenu sur le mois (le reste
à vivre se compte SUR des revenus). Inviter à configurer ce qui l'est déjà
ferait chercher un écran qu'on a sous les yeux — d'où `categories_charges_fixes`
dans `/api/meta`, qui sépare les deux cas.

### Le détecteur d'abonnements

Une carte de l'onglet **Dépenses**, masquée tant qu'aucun prélèvement récurrent
n'est reconnu. Rien à déclarer : tout se déduit des transactions déjà
importées (`app/abonnements.py`, `GET /api/subscriptions`, deux ans d'historique).

**Trois signes, et il les faut tous les trois.** Le même marchand revient
(même racine que le regroupement d'import), l'écart entre deux prélèvements
est régulier, et le montant ne bouge pas. Le troisième est le plus sûr : un
restaurant n'additionne jamais deux fois la même note au centime près.

Le risque n'est pas de manquer un abonnement, c'est d'en inventer. Quarante-six
courses Grab dans un mois reviennent et coûtent, sans être un abonnement ; une
facture d'électricité au réel est mensuelle sans être à prix fixe. Les deux
sont écartées, et les tests le vérifient. Les virements entre vos propres
comptes le sont aussi : un versement mensuel sur un livret est parfaitement
régulier et parfaitement stable, donc indiscernable d'un abonnement par les
seuls chiffres — mais cet argent reste chez vous.

Périodicités reconnues : hebdomadaire, mensuelle, bimestrielle, trimestrielle,
semestrielle, annuelle. La tolérance mensuelle est large à dessein : un
prélèvement « le 15 » produit des écarts de 28 à 31 jours, qu'un jour ouvré
décale encore.

**Ce que la carte apporte** n'est pas la liste, que vous connaissez déjà, mais
les trois choses qu'on ne voit pas :

| | |
|---|---|
| Le coût à l'année | Chaque rythme est annualisé, et le total ne compte que les abonnements actifs. |
| Les hausses de prix | Le dernier montant est comparé au précédent qui en diffère ; l'écart s'affiche en pourcentage. |
| Ce qui se prélève encore | Rien depuis plus d'une période et demie : la rangée s'éteint et porte « plus prélevé ». Résilié, ou oublié ? |

Les plus chers à l'année passent devant : c'est là qu'une décision rapporte le
plus. Rien n'est modifié dans vos données : la carte observe, elle n'écrit pas.

### Des budgets de dépenses

Le patrimoine avait ses cibles, avec l'écart affiché (`repartition_cible`). Les
dépenses n'avaient **ni objectif global ni plafond par catégorie**.

Le budget se saisit dans le **tableau des rôles**, une colonne à droite des
trois cases : c'est la même question posée à la même ligne — ce que fait cette
catégorie, et combien j'y mets. Une carte *Budgets* sur l'onglet Dépenses montre
le consommé sur le prévu, **repliée tant qu'aucun budget n'est fixé**.

Aucun calcul serveur : `month_flows` renvoyait déjà `par_categorie`. Le motif de
barre est celui de la répartition cible — même question, même forme. Un
dépassement change la **couleur de la barre** et pas seulement la pastille : il
doit se voir sans lire le chiffre.

### Clôturer un produit

La colonne `assets.archived`, la route `PUT` et la pastille « archivé »
existaient depuis toujours. **Aucun écran ne permettait de s'en servir** : la
case « Voir archivés » montrait un ensemble impossible à remplir, elle a été
retirée, et la capacité est restée morte.

La fiche d'un actif porte maintenant **Clôturer**, le mot d'un livret fermé,
pas celui d'un classeur. Un produit clôturé sort du patrimoine sans perdre son
passé : supprimer l'actif effacerait ses mouvements, le clôturer ne fait que le
retirer de la photo du jour.

**Clore, c'est dater.** La colonne `assets.date_cloture` reçoit le jour de la
clôture, et `services.present_le` fait compter le produit jusqu'à la veille.
Sans elle, un produit clos disparaissait de **toutes** les dates : la courbe,
l'archive et le patrimoine des mois passés changeaient le jour où on le
fermait. Les produits clos avant l'apparition de la colonne sont datés à la
migration par leur dernier mouvement.

On les retrouve sous la liste, dans un bloc à part qui **dit qu'ils ne comptent
pas dans les totaux** — sans quoi on chercherait une erreur d'addition. Ils ne
sont chargés qu'à la demande ; `nb_archives`, déduit du cache de
`services.portfolio()` sans lecture supplémentaire, suffit à savoir s'il faut
proposer le lien.

### Raccourcis clavier

Il n'y en avait aucun : seuls Échap et le piège à tabulation existaient.

| Touche | Effet |
|---|---|
| `←` `→` | Mois précédent / suivant |
| `1` à `4` | Onglet |
| `/` | Recherche des transactions |

Trois refus, dans cet ordre : une modale ouverte (le clavier lui appartient), un
champ de saisie qui a le focus (taper « 2 » dans un montant ne doit pas changer
d'onglet), une touche de modification enfoncée (Ctrl+1 appartient au
navigateur). Les flèches ne font rien sur *Historique* : on rendrait au clavier
ce qu'on vient de retirer à la souris.

La **recherche** ne portait que sur le libellé. Elle balaie aussi le montant —
brut et formaté, pour que « 45,30 » comme « 45.3 » trouvent — la catégorie, et
le libellé du produit ou du prêt rattaché.

### Deux retouches visuelles

**Le fond s'efface quand la page est courte.** Sur un panneau long, les masses ne
se voient que dans les marges et le mouvement reste un décor ; sur l'accueil vide
ou un patrimoine de trois lignes, elles occupaient presque toute la surface et le
contenu flottait dessus. `App.doserFond` compare la hauteur du panneau à celle de
la fenêtre et pose `data-fond` sur `<html>` ; `--lava-opacity` fait le reste.

**Un filet de proportion par produit.** La part de chaque ligne ne se lisait
qu'en chiffres, à comparer de tête. Le filet se rapporte au total de **sa
famille** — l'en-tête de groupe donne déjà la part de la famille dans
l'ensemble, et enchaîner deux échelles se lirait mal. Il disparaît quand la
famille n'a qu'un produit : un filet plein à 100 % ne dit rien.

### Le gain de l'année, et non le cumul d'une vie

La dernière case de l'onglet *Patrimoine* donnait la **plus-value cumulée**
depuis l'acquisition de chaque produit. Un chiffre qu'aucune période ne cadrait,
et qui ne bouge presque plus une fois le patrimoine constitué : sur les données
de test, il annonçait **+1 500 €** pendant que l'année en cours perdait
**400 €**. Le total masquait l'année.

Elle donne désormais le gain depuis le 1er janvier, **versements exclus**.

Le calcul passe par la plus-value et non par la valeur, et c'est ce qui écarte
les versements sans avoir à les recenser : un euro versé augmente la valeur ET
le capital investi, donc laisse la plus-value inchangée ; un euro gagné
n'augmente que la valeur. Le gain est donc l'écart entre la plus-value
d'aujourd'hui et celle du 31 décembre précédent (`services.gain_annuel`).

Un produit ouvert dans l'année n'existe pas dans la photo de référence : toute
sa plus-value compte pour l'année, ce qui est exact.

**Ce que ce chiffre ne dit pas :** une vente n'y apparaît pas. Elle diminue la
valeur et le capital investi du même montant, donc laisse la plus-value
inchangée. L'application ne suit que le latent.

Au passage, `invested_amount` accepte enfin une date. `asset_value_at` bornait
déjà ses mouvements, pas lui : la valeur d'octobre était donc comparée à un
capital investi qui incluait déjà les versements de décembre, et **toute
plus-value à une date passée sortait fausse**.

### Le sélecteur de mois ne ment plus

Il était **inerte** sur *Patrimoine* et sur *Historique* : en changer y jouait
l'animation de carrousel sur un contenu identique, parce que les deux `load()`
ignoraient `App.state.month`.

*Patrimoine* prend désormais sa photo à la **date d'arrêt du mois affiché** —
son dernier jour, ou aujourd'hui si le mois est en cours. C'est la règle que
`/api/overview` appliquait déjà côté serveur, et `/api/assets` acceptait déjà le
paramètre `date`. Reculer d'un mois montre le patrimoine tel qu'il était.

*Historique* est multi-mois par nature : le sélecteur y est masqué. Un contrôle
qui ne commande rien ne doit pas rester à l'écran.

**Dépenses** : le bouton **« + Ajouter un relevé »** est dans l'en-tête des
transactions, à côté de « + Transaction ». Il ouvre une zone de dépôt : le
fichier y est lâché ou choisi, puis analysé sans second clic (voir
[donnees.md](donnees.md)). Sous le titre, une ligne rappelle le dernier relevé ;
un clic ouvre le journal des imports. Les deux occupaient une carte en tête
d'onglet et un repli en bas du tableau. Un mois vide propose directement
l'import plutôt qu'un tableau nu.

La carte **Inhabituel ce mois-ci** a été retirée de l'onglet (novembre 2026) ;
`/api/ecarts` reste disponible. Un clic sur un budget, sur le camembert de la synthèse ou sur une
cellule de l'Historique ouvre les transactions filtrées.

Classer une ligne à la main propose d'en faire une règle pour tout le
marchand, comme le bandeau d'import. La question ne revient pas au relevé
suivant.

**Patrimoine** : **un seul bouton « + Ajouter »**, dans l'en-tête des actifs, et
trois portes derrière : un produit d'épargne ou de placement (directement la
grille de déclaration, un produit ou dix), un prêt, ou autre chose. En dessous :
actifs groupés par famille, passifs avec capital restant dû.

### Le tableau des transactions

La catégorie était un `<select>` **par ligne**, portant toutes les catégories, et
`renderTable` se rejouait à chaque frappe dans la recherche : deux cents listes
déroulantes vivantes pour un seul choix à faire, et un tableau qui ne
ressemblait plus à un tableau. La catégorie redevient du texte ; la liste
n'existe qu'au moment où on la déroule. La recherche est débouncée à 150 ms.

Une colonne de cases à cocher et une **barre d'actions groupées**, qui
n'apparaît qu'à partir de la première ligne cochée : classer ou supprimer d'un
coup, en une requête (`POST /api/transactions/categorie` et
`/api/transactions/suppression`). Reclasser trente lignes après un import se
faisait sinon une par une, chacune déclenchant sa requête et son rechargement.
« Tout sélectionner » ne coche que ce que le filtre laisse voir : cocher des
lignes invisibles serait une action à l'aveugle.

Le filtre de catégorie gagne **« À classer »** en tête. C'est le geste principal
après un import, et il n'y avait aucun moyen d'isoler ces lignes.

### Formulaires et modale

**La validation se fait sur le champ.** C'était un toast : affiché en bas à
droite, à l'opposé du regard, effacé au bout de 3,6 s, et sans dire lequel des
huit champs était en cause. `App.invalide(form, nom, message)` marque le champ,
y ramène le curseur et laisse le navigateur afficher le message à côté de lui.
Le toast reste pour les erreurs venant du serveur.

**Une saisie longue ne part plus sur un clic à côté.** Un clic hors cadre
emportait un relevé de trois cents lignes collé dans la modale d'import, sans un
mot. Il n'y a qu'une modale dans la page — en ouvrir une de confirmation
détruirait justement le formulaire qu'on cherche à sauver : le geste est donc
**redemandé**, un second Échap ou un second clic dans les quatre secondes. Le
bouton *Annuler* et la croix ferment du premier coup, eux sont explicites.

**La modale s'annonce.** `role="dialog"`, `aria-modal="true"` et
`aria-labelledby` : sans eux un lecteur d'écran lisait un groupe anonyme et
continuait sur la page derrière, pourtant inatteignable à la souris. La
tabulation y est enfermée, et le focus revient d'où il venait à la fermeture.

**Historique** — l'archive mensuelle, et rien d'autre. Le journal des imports
est passé dans *Dépenses*, là où les imports se font ; son code y est passé
aussi, alors qu'il vivait dans le module de l'Historique sans y être rendu. Un
import peut être annulé : ses transactions sont supprimées avec lui.

L'archive se lit de deux façons. **Mois** : une ligne par mois, regroupées par
année avec leur total (le taux d'épargne de l'année se recalcule sur les
totaux, pas en moyenne des taux mensuels). L'année en cours est dépliée. Une
colonne *Variation* donne l'écart de patrimoine net, sa décomposition en
infobulle. **Catégories** : les douze derniers mois en colonnes, une ligne par
catégorie de dépense, le mois le plus lourd de chaque ligne en avant. On y voit
d'un coup d'œil quelle dépense a dérivé.

### Des chiffres qui se recoupent

Chaque écran recalcule ses chiffres à la volée, ce qui les garde à jour et les
laisse aussi diverger. `tests/test_coherence.py` pose les égalités qui doivent
tenir : catégories qui somment aux dépenses, archive égale à la synthèse du
même mois, dernier point de la courbe égal au héros, une seule valeur et un
seul capital investi par actif (liste, fiche, trajectoire, fiche immobilière),
passé inchangé par une clôture.

Deux écarts corrigés en chemin méritent d'être nommés. Un virement d'épargne
du relevé et le versement saisi sur le livret comptaient **deux fois** le même
euro ; ils sont rapprochés par montant à quelques jours près. Et la part de
crypto se mesure sur le **total des actifs** : avec un prêt, le patrimoine net
peut être minuscule et la part dépassait 100 %.

Les observations remontent aussi une hausse de prix ou un arrêt d'abonnement
de moins de quatre mois. Plus anciens, ils sont connus.

**Paramètres** (icône engrenage) : une colonne de sept rubriques, une idée
chacune — *Affichage*, *Catégories*, *Règles*, *Objectifs*, *Patrimoine*,
*Cours de marché*, *Sauvegardes*. Il y avait trois onglets de 1 100 à 1 600 px
de haut, dont un empilait le thème, les cours, les sauvegardes et les types
d'actifs. La colonne reste en place, seul le panneau défile ; la dernière
rubrique ouverte est retenue.

Trois règles tiennent l'ensemble :

- **Tout s'enregistre à la modification.** Les cours gardaient seuls un bouton
  « Enregistrer », au milieu de réglages qui s'écrivaient d'eux-mêmes. C'est
  désormais l'*activation* des cours, et elle seule, qui se confirme sur place :
  elle fait sortir des données de la machine.
- **Une phrase par rubrique.** Les six notes repliables expliquaient ce que les
  libellés doivent dire seuls.
- **Un geste destructeur se confirme sur place**, par un second clic sur le
  bouton qui a changé de libellé. `App.confirm` remplace la modale courante :
  supprimer une sauvegarde vous faisait sortir des paramètres.

**Un rôle par catégorie, et un seul** : Dépense, Charge fixe, Épargne ou
Virement interne. C'étaient trois cases indépendantes. Or le reste à vivre vaut
`revenus − charges fixes − épargne` : une catégorie cochée à la fois charge
fixe et épargne était soustraite deux fois. Une donnée ancienne qui cumule
plusieurs rôles est signalée, et lue sous le plus neutre jusqu'à ce qu'on
choisisse. Le budget se grise sur l'épargne et les virements, qui ne sont
jamais comptés comme consommés.

**Règles** : « si le libellé contient… alors… ». La colonne *Cible* n'était lue
par rien au moment de classer ; elle se déduit de la catégorie. La colonne
*Priorité* affichait 100 ou 200 sans qu'aucun écran permette de la changer.

**Cours de marché** : la clé API n'apparaît que sous Twelve Data — Yahoo n'en
demande pas. Le test de symbole et la table des correspondances restent repliés
et ne se chargent qu'à l'ouverture. Durée du cache et rafraîchissement au
lancement gardent leurs valeurs par défaut, sans champ.

Une poche de répartition sans type coché le dit : elle ne compte que le type
qui porte son nom, ou reste à 0 % si aucun ne le porte. « Livret A » ne désigne
aucun type, « Livret » oui.

### Un seul modèle d'enregistrement

Deux coexistaient sans le dire. Catégories, cases à cocher, règles,
correspondances de symboles et types personnalisés s'écrivaient **au clic** ;
répartition cible, date de crédit, frais et cours attendaient un bouton
**Enregistrer**. Rien ne distinguait les deux à l'écran, et une répartition
retouchée puis abandonnée était perdue en silence.

Tout s'enregistre maintenant à la modification, et la modale le dit en une
ligne. Un témoin « ✓ Enregistré » s'allume à côté de cette ligne, au lieu d'un
toast par case cochée. **Une seule exception** : la section *Cours de marché*
garde son bouton, parce que l'activer fait sortir des données de la machine. Un
réglage à conséquence se confirme.

Les champs à saisie libre (frais, poches) s'écrivent à la **sortie du champ** et
non à la frappe : sinon « 1 » serait enregistré avant « 120 ».

### Un seul mécanisme de détection

« Règles de classification » et « Mots-clés de détection à l'import » cherchaient
tous les deux un texte dans le libellé d'une opération. Le premier attribuait
une catégorie, le second marquait un virement interne — or une règle sait
attribuer une catégorie de virement. **Le second n'était qu'un cas particulier
du premier**, avec son écran, son vocabulaire et ses mots invisibles dans le
tableau des règles.

Les motifs de virement sont devenus des règles ordinaires. On peut enfin les
voir, en corriger un, en supprimer un. Ils portent la priorité 200 pour rester
après les règles écrites à la main, comme avant. Voir
[donnees.md](donnees.md) pour la conversion.

L'origine annoncée dans la prévisualisation d'import suit : il n'y a plus de
pastille « virement interne », ces lignes répondent « règle » comme les autres.

### Ce qui attend une décision se voit

Un marchand récurrent se traite en une fois (section suivante), mais il reste
toujours des lignes seules — un commerçant local, vu une fois, qu'aucune liste
de mots-clés ne devinera jamais. Sur le relevé témoin il en reste **24 sur
192**, et vingt-quatre lignes noyées dans deux cents ne se voient pas.

Trois choses les remontent :

- un **compteur** en tête, dans la couleur d'alerte : « 24 ligne(s) à classer » ;
- un **lisere** sur le bord gauche de chaque rangée concernée, avec un fond
  légèrement teinté ;
- un bouton **« Ne voir que celles-ci »**, qui masque tout le reste.

Le lisere tombe dès qu'une catégorie est posée, et le compteur décroît : sous
filtre, le tableau se vide à mesure du travail fait, ce qui dit où l'on en est
sans avoir à compter.

Une ligne « à classer » est une ligne d'origine `defaut` — ni règle, ni prêt,
ni modèle au-dessus du seuil, ni mot-clé. Le modèle se tait plutôt que
d'inventer : une ligne à classer se voit et se corrige, une ligne mal classée
passe inaperçue et fausse les totaux.

### Déposer un relevé

Un seul geste au premier plan : **déposer le fichier**, qui s'analyse tout seul.
Le collage reste possible derrière un bouton « Coller le texte » — c'est le
recours, pas le chemin ordinaire. La notice « Ce qui est reconnu » a disparu :
elle décrivait ce que la zone de dépôt dit déjà en une ligne.

### Une décision par marchand, pas une par ligne

La prévisualisation d'un relevé demandait de vérifier deux cents lignes une à
une. Sur un relevé réel, **quatorze marchands couvrent 153 de ces 192 lignes** :
répondre une fois par marchand, c'est la différence entre un import qu'on finit
et un import qu'on abandonne.

Un bandeau les remonte donc en tête, **avant** le tableau des transactions. Il
n'affiche que ceux qui attendent une décision ; les autres — déjà classés par
une règle, un mot-clé ou le modèle — se replient derrière une ligne « 11
marchand(s) déjà classé(s) », consultable mais hors du chemin. Sans ce repli, le
bandeau repousserait les transactions hors de l'écran, ce qui remplacerait un
travail fastidieux par un autre.

Répondre pour un marchand **crée une règle**. C'est ce qui fait que la question
ne sera pas reposée au prochain relevé — et une règle passe devant le modèle,
comme toute consigne explicite. Le menu propose les catégories existantes plus
« ＋ Nouvelle catégorie… » : une catégorie inédite est ajoutée à la liste des
réglages au passage, sans quoi le menu de chaque ligne ne la contiendrait pas et
le choix serait perdu au premier changement.

### Une pastille qui dit ce qu'elle vaut

Une catégorie posée par une règle est une **consigne** ; une catégorie proposée
par le modèle est une **hypothèse**. Les afficher pareil reviendrait à demander
la même confiance aux deux.

| Pastille | Ce qu'elle dit |
|---|---|
| `règle` | Votre consigne. Elle passe avant tout le reste. |
| `prêt détecté` | Rapproché d'une échéance de prêt, sans règle. |
| `modèle` *(pointillés)* | Une proposition. La confiance exacte est en infobulle. |
| `mot-clé` | Reconnu par la taxonomie intégrée. |
| `—` | Rien de sûr : à vous de trancher. |

Les pointillés du modèle reprennent la couleur d'accent, sans en introduire une
nouvelle : c'est le trait, pas la teinte, qui dit « provisoire ». Corriger une
ligne à la main la fait passer en « vous » — et cette correction instruit le
modèle pour le prochain import.

### Le rôle d'une catégorie, en un tableau

C'étaient **trois listes de cases à cocher empilées** — épargne, charges fixes,
virements internes — portant chacune la même liste de catégories sous trois
titres différents. Il fallait parcourir l'écran trois fois pour savoir ce qu'une
catégorie faisait, et rien ne montrait qu'une même catégorie pouvait être cochée
dans deux colonnes qui se contredisent.

Une ligne par catégorie, trois colonnes. La contradiction se voit.


## Observations patrimoniales

Une ligne sous le patrimoine net remonte ce que les chiffres impliquent :
plafond de livret atteint, taux d'endettement au-dessus du seuil courant,
épargne de précaution sous votre cible, écart de répartition, maturité fiscale
d'un PEA, concentration d'une ligne. Dépliée, chaque observation mène à la fiche
ou au réglage concerné.

**Repliée par défaut, sur 40 px.** La synthèse est là pour les chiffres : une
liste dépliée sous le patrimoine net repoussait les indicateurs hors de vue. Le
compte — « 1 point à voir · 4 observations » — suffit à savoir s'il y a lieu de
regarder. Un point à voir se signale par la **couleur**, pas par la taille : le
bloc garde la même hauteur.

**Il n'y a rien à l'écran quand il n'y a rien à signaler.** Un bandeau
perpétuellement présent apprend à ne plus être lu.


## Agrandir un graphique

Chaque carte de la synthèse porte en pied une action discrète qui ouvre une vue
large, avec des angles supplémentaires :

| Graphique | Vues disponibles |
|---|---|
| Patrimoine net | *Total* (net, actifs, dettes) et **Par actif** — une courbe par produit |
| Répartition du patrimoine | *Camembert* et *Tableau* : montant et part par famille |
| Dépenses et revenus | *Barres* et *Tableau* : revenus, dépenses, solde, épargne et taux, sur **douze** mois |
| Dépenses par catégorie | *Camembert* et *Tableau* : montant, part, nombre d'opérations |

Le tableau des flux porte douze mois quand les barres n'en montrent que six :
c'est la période du trait de moyenne, et agrandir sert justement à voir ce que
le graphique résume.

La vue **Par actif** répond à une question que la courbe du net ne pose même
pas : elle dit *combien*, celle-ci dit *d'où ça vient*. Chaque courbe démarre à
la date d'acquisition du produit — valeur `None` avant, plutôt que zéro, pour ne
pas faire ramper une ligne sur l'axe là où le produit n'existait pas encore.

Les cartes de la synthèse gardent leur taille : le détail se demande, il ne
s'impose pas. Les séries déjà chargées sont réutilisées, seule la vue par actif
appelle le serveur (`/api/assets/series`).

### Ce que le logiciel dit, et ce qu'il ne dit pas

Il énonce des **faits vérifiables** — plafonds légaux, ratios, écarts avec les
cibles que *vous* avez fixées. Jamais de recommandation d'allocation ou
d'arbitrage : « votre Livret A a dépassé son plafond de versements » est un
constat, « placez l'excédent sur votre PEA » serait un conseil, et ce logiciel
n'est pas un conseiller agréé.

Trois précisions qui évitent des contresens :

- **Le plafond porte sur les versements, pas sur le solde.** Un livret peut
  légitimement dépasser 22 950 € par capitalisation des intérêts. Le message le
  dit explicitement, au lieu de laisser croire à une irrégularité.
- **La maturité fiscale ne s'affiche que tant qu'elle n'est pas atteinte.** Une
  fois les 5 ans du PEA franchis, il n'y a plus rien à surveiller.
- **La concentration ne concerne que les actifs exposés au marché.** Un livret
  réglementé est garanti en capital : signaler qu'on y concentre son épargne
  serait un faux positif. Et avec un seul produit financier, dire qu'il pèse
  100 % est exact et sans intérêt — il faut au moins deux lignes.

Les plafonds (`plafonds_produits`), seuils et cibles sont des **réglages**, pas
des constantes : ces montants changent par décret, il faut pouvoir les corriger
sans toucher au code.

### Taux d'endettement et reste à vivre

`taux_endettement` rapporte les mensualités des prêts **encore en cours** aux
revenus du mois — compter une mensualité soldée gonflerait le ratio sans raison.
Le seuil de 35 % est la référence bancaire courante.

`reste_a_vivre_mois` retranche des revenus les charges fixes et l'épargne. Les
catégories considérées comme fixes se choisissent dans *Paramètres →
Catégories*, un rôle par catégorie.


## Relire le patrimoine en dollars

Un sélecteur à deux crans, **EUR / USD**, en tête de l'onglet Patrimoine.

**Les données restent en euros de bout en bout** : la base, l'API, les calculs,
et les trois autres onglets. Seule la LECTURE de celui-ci change, et la
conversion se fait au tout dernier moment, à l'affichage. Un taux qui bouge ne
réécrit donc jamais l'histoire — c'est la propriété que garde
`test_devise.py`, et elle compte plus que la fonctionnalité elle-même.

**Tout bascule ensemble**, livrets et immobilier compris. Ne convertir que les
actions et les cryptos aurait donné un « patrimoine net » mélangeant des euros
et des dollars, c'est-à-dire un total qui ne veut rien dire.

**Le taux est celui du moment.** Quitter l'euro déclenche
`POST /api/fx/refresh`, qui demande le cours au fournisseur configuré (Twelve
Data en direct, avec repli sur la référence quotidienne de la BCE).

L'affichage ne l'attend jamais : il bascule avec le dernier taux connu, puis se
corrige tout seul si un plus frais arrive — et seulement si le chiffre a
réellement bougé, redessiner l'onglet pour une valeur identique n'étant que de
l'agitation. Une garde d'une minute évite qu'un aller-retour entre les deux
crans ne déclenche une requête à chaque clic.

Cette route sort sur le réseau, mais c'est de loin la
moins bavarde : elle envoie une paire de devises, « EUR/USD », et rien
d'autre. Là où les symboles interrogés par un rafraîchissement de cours
renseignent sur la composition du portefeuille, une paire de devises ne dit
rien de personne. Elle reste néanmoins soumise au réglage **cours de
marché** : rien ne sort de la machine tant que vous ne l'avez pas autorisé.

**Un achat de crypto peut se saisir en dollars.** « Payé en EUR / USD », en tête
du formulaire d'achat : prix, frais et montant se lisent alors en dollars, et
partent en euros au taux du **jour de l'achat** (`POST /api/fx/jour`, référence
de la BCE, soit le dernier taux publié pour un week-end). Seules la paire de
devises et la date sortent. Le taux se corrige à la main, et se saisit quand il
n'y a pas de réseau. La base ne garde que des euros ; la note du mouvement
rappelle la somme payée en dollars et le taux retenu.

Sans réseau, la lecture en dollars continue de fonctionner sur le dernier taux
en cache, dont la date s'affiche en infobulle du sélecteur. À défaut d'un taux
`EUR -> USD`, l'**inverse** de `USD -> EUR` est utilisé : ce dernier est relevé
depuis toujours pour convertir les titres cotés en dollars, et attendre un
rafraîchissement pour le même renseignement rendait la fonctionnalité
indisponible sans raison. Tant qu'aucun des deux n'existe, le sélecteur reste
**masqué** — convertir avec un taux inventé serait pire que ne pas convertir.

Le choix est mémorisé dans le navigateur (`localStorage`), comme le thème, le
mois affiché et le masquage des valeurs. Basculer ne redemande rien au serveur :
l'onglet se redessine à partir de ce qu'il a déjà en mémoire.

Le masquage des valeurs suit : `App.metricList` reconnaît un montant à son
symbole monétaire, et les deux comptent désormais. Un pourcentage ou une date
n'en portent pas, et restent lisibles.

## Une seule façon d'ajouter quelque chose

Il y a eu jusqu'à trois boutons côte à côte — « + Prêt », « + Actif détaillé »,
« + Ajouter mes produits » — dont deux faisaient la même chose à des moments
différents : l'un pour déclarer l'existant, l'autre pour ajouter au fil de
l'eau. La distinction n'existait que dans le code.

Il n'en reste **un seul**, et **trois portes derrière** : un produit d'épargne ou
de placement, un prêt, ou autre chose.

Le bouton unique a d'abord ouvert vingt cartes de produits. Le catalogue était
alors rendu **deux fois**, en deux mises en page différentes : une carte par
produit dans ce choix, une ligne par produit dans la déclaration groupée. Et
**trois formulaires créaient un actif** — le court, la grille, le complet.

Il n'en reste qu'un pour les produits courants : la grille de déclaration, où
chaque produit porte directement son montant et son taux. Choisir un produit
puis saisir son montant dans un second écran n'ajoutait qu'une étape à ce que la
grille demande déjà sur une ligne — et elle accepte plusieurs produits d'un coup.

Après avoir créé un PEA ou un portefeuille crypto, l'application ouvre
directement sa fiche : un compte-titres vide n'a d'intérêt qu'une fois ses
lignes renseignées. Seulement s'il n'y en a qu'un, sinon le choix serait
arbitraire.

### Une valeur se pose à une date, ou pas du tout

Trois chemins fixaient la valeur d'un actif : le champ « Valeur aujourd'hui » de
la fiche, le bouton **Valoriser**, et un mouvement de type « valorisation ».
Seuls les deux derniers **datent** le point et alimentent la courbe de
patrimoine ; le premier l'écrasait en silence.

Le champ ne subsiste donc qu'à la **création**, où il est daté par « Depuis le ».
En modification, la fiche décrit l'actif et ne le valorise plus — elle renvoie
au bouton. Et « Valorisation » a quitté le menu du formulaire de mouvement :
proposer les deux revenait à faire choisir entre deux mots pour un seul geste.
Les valorisations déjà enregistrées restent listées dans l'historique.

### Un bouton plein, le reste replié

La fiche d'un compte-titres alignait **quatre boutons côte à côte** pour un même
but — ajouter une ligne : « + Ajouter un support », « + Support non coté »,
« Importer un relevé », « Saisir un symbole à la main ». Plus un cinquième par
l'onglet *Historique* de la même fiche. Rien ne disait lequel prendre.

Il en reste un plein. Les trois autres sont des cas particuliers et se replient
sous « Autres façons d'ajouter une ligne ». Quand la liste est vide, même le
bouton plein disparaît : l'appel à l'action est déjà dans le tableau, à la place
des lignes absentes.

Le rafraîchissement des cours se déclenchait lui aussi de trois endroits. Seul
celui de la barre *Patrimoine* reste, là où les cours s'affichent avec la
pastille qui dit s'ils sont à jour ; l'automatique au lancement ne bouge pas.

### La fiche d'un actif : deux onglets, plus cinq

« Résumé » et « PRU & TRI » affichaient les mêmes lignes sous deux angles. Leurs
chiffres (capital investi, valeur de marché, plus-value, TRI) sont maintenant en
tête des positions. Reste **Mes supports** (ou *Mes cryptos*) et
**Historique** ; l'immobilier garde son onglet *Prêt & rendement*. La comparaison
à un indice se replie sous les positions.

Le **PRU moyen du compte** a disparu : il mélangeait le prix de parts sans
rapport entre elles. Chaque ligne garde le sien. Le **TRI** ne s'affiche qu'à
partir d'un an de détention : annualiser deux mois transformait 19 % en 327 %.
Les actions d'une ligne (achat, vente ou frais, échange) sont dans un menu
« ⋯ » plutôt qu'en trois boutons répétés à chaque ligne.

### Ajouter une ligne : trois champs, plus neuf

Quand l'instrument vient de la recherche, tout est déjà connu : on ne demande
plus que **quantité, prix unitaire et date**. Place, devise, ISIN et indice de
référence se replient sous « Détails de l'instrument » — ils ne servent qu'à la
saisie manuelle.


## Masquer les montants

Le bouton œil de la barre du haut floute les chiffres saillants : le patrimoine
net en gros, les indicateurs, les valeurs de synthèse. **Actif par défaut** — on
choisit d'afficher ses chiffres, on ne les découvre pas par surprise devant
témoin. Le choix est mémorisé localement.

Les tableaux de détail restent lisibles : tout flouter rendrait l'application
inutilisable au quotidien, alors que le risque réel est le grand nombre qu'un
regard de passage attrape en premier. C'est un cache-écran, **pas un
chiffrement** : les valeurs restent dans la page.

**Il ne floute que des montants.** La règle portait sur toute valeur de liste
(`.m-value`) et atteignait ce qui n'en est pas un : « État : activé » et
« Cours en cache : 128 » dans les réglages, « Ouvert le 12/03/2020 » sur une
fiche, « Échéances payées : 24 / 240 » sur un prêt. La marque est maintenant
posée par `App.metricList`, sur les seules valeurs qui portent un symbole
monétaire — ce que `App.fmt.eur` produit, et rien d'autre. Un pourcentage ou une
date restent lisibles.

Au passage, ce même helper remplace un bloc « libellé / valeur » qui était
réécrit à la main à sept endroits.
