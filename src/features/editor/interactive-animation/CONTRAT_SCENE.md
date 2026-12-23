# Contrat des animations et des scènes

Ce document définit les données persistées et les règles d’évaluation communes au rendu React et au futur rendu Flutter. Il n’autorise ni JavaScript, ni Dart, ni HTML arbitraire dans le document. Le schéma externe de leçon Tiptap reste `schema_version: 3` ; le modèle d’animation a sa propre version.

## Union et migration

La version 2 distingue les modèles prêts à l’emploi et les scènes libres avec `kind` :

```json
{
  "kind": "scene",
  "schema_version": 2,
  "id": "1b53ec2e-8f45-4fac-8e1e-90da20cb95ab",
  "titre": "Coupe de terrain",
  "consigne": "Déplace le curseur pour lire les couches.",
  "observation": [
    { "type": "text", "text": "La relation observée est " },
    { "type": "math", "tex": "d = 2h", "lecture": "d égale deux fois h" }
  ],
  "texte_alternatif": "Trois strates et un repère de profondeur.",
  "repli_statique": { "description": "Le calcaire couvre l’argile et le grès." },
  "repere": { "ratio": 1.6 },
  "controles": [
    { "type": "curseur", "id": "profondeur", "label": "Profondeur", "min": 0, "max": 100, "pas": 5, "valeur_init": 20, "unite": "m" },
    { "type": "boutons", "id": "mode", "label": "Mode", "options": [{ "valeur": 0, "label": "Coupe" }, { "valeur": 1, "label": "Détail" }], "valeur_init": 0 },
    { "type": "bascule", "id": "mesures", "label": "Afficher les mesures", "valeur_init": true }
  ],
  "variables": { "profondeur_double": "profondeur * 2", "afficher": "mesures == 1" },
  "calques": [
    {
      "id": "couches",
      "label": "Couches géologiques",
      "visible": "afficher",
      "transform": { "tx": 0, "ty": 0, "rotation": 0, "echelle": 1 },
      "elements": [
        { "type": "rect", "id": "argile", "x": 0, "y": 0, "largeur": 100, "hauteur": "borner(profondeur_double, 1, 100)", "style": { "fill": "#AA8866", "stroke": "#334455", "strokeWidth": 1, "opacite": 1 }, "zone": { "fiche_id": "fiche_argile" } },
        { "type": "texte", "id": "lecture", "x": 5, "y": 12, "contenu": "Profondeur {{valeur}} m", "valeurs": { "valeur": "profondeur" }, "decimales": 0, "style": { "fill": "#112233" } }
      ]
    }
  ],
  "fiches": [
    { "id": "fiche_argile", "titre": "Argile", "contenu": [{ "type": "text", "text": "Roche composée de particules fines.", "marks": ["bold"] }] }
  ]
}
```

Les modèles historiques version 1 sont plats et contiennent `template` sans `kind`, `id` ni `consigne`. `migrateAnimationModel` les convertit en `kind: "template"`, `schema_version: 2` ; leur charge typée passe sous `modele`. La consigne reprend le texte d’observation historique ; l’observation est convertie en segments texte et KaTeX. L’UUID est créé lors de la migration puis conservé avec le modèle normalisé. Les anciennes données doivent rester lisibles tant qu’elles n’ont pas été migrées et enregistrées.

Les scènes libres de versions 2 et 3 restent acceptées. La version 3 ajoute `repere.viewport` pour garder le rapport du document source et `illustration`, un arbre JSON typé de groupes, formes, textes, transformations et dégradés linéaires. La version 4 ajoute `illustration.layout` pour régler la taille et la disposition de l’image dans la zone de dessin. L’importeur lit le XML en mémoire, n’enregistre pas le SVG brut et ne copie ni script, ni attribut d’événement, ni ressource externe. Les commandes de tracé sont des données de chemin validées ; le rendu n’utilise ni `innerHTML` ni exécution de code fourni.

Un modèle prêt à l’emploi a donc les champs communs ci-dessus et une charge `modele` discriminée par son champ `template` (`fonction_curseur`, `cercle_trigo`, `plan_complexe`, `schema_legende` ou `coupe_strates`). La scène libre porte `repere`, `controles`, `variables`, `calques` et `fiches` à la racine.

## Contrôles, variables et limites

- Les identifiants de contrôles, variables, calques, éléments et fiches sont des noms ASCII de 1 à 40 caractères (`A-Z`, `a-z`, chiffres et `_`, sans chiffre initial). Ils sont uniques dans leur catégorie d’identifiants ; les identifiants d’éléments sont uniques dans toute la scène.
- Une scène contient au plus 6 contrôles, 40 variables, 12 calques, 80 éléments par calque, 40 fiches et 200 Ko sérialisés. Les options de boutons sont numériques et limitées à 12. Les polygones ont de 3 à 40 sommets.
- `repere.ratio` est compris entre 0,1 et 10. Les coordonnées statiques sont normalisées sur `[0,100]`. Les valeurs calculées sont limitées au repère au rendu.
- Les curseurs ont `min < max`, un pas positif inférieur ou égal à la plage, et une valeur initiale dans l’intervalle. La valeur initiale d’un groupe de boutons doit exister dans `options`.
- Une bascule fournit `1` ou `0` aux expressions. Les contrôles exposent leur valeur sous leur identifiant ; `unite` est un libellé d’affichage et ne convertit pas les nombres.
- Les variables forment un graphe sans cycle et ne peuvent pas reprendre l’identifiant d’un contrôle ou le nom d’une fonction.
- Les expressions ont au plus 120 caractères, 100 nœuds et 24 niveaux d’imbrication. Les références inconnues, les divisions par zéro et les résultats non finis sont des erreurs.
- Les calques sont dessinés dans l’ordre du tableau, du fond vers l’avant. Une transformation applique translation (`tx`, `ty` en coordonnées de scène), rotation en degrés, puis échelle.

## Grammaire d’expression

Les expressions sont analysées en AST puis évaluées par l’interpréteur commun. Aucun appel dynamique ni accès à une propriété d’objet n’est accepté.

```text
expression  := comparaison
comparaison := somme [ ( < | <= | > | >= | == | != ) somme ]
somme       := produit { ( + | - ) produit }
produit     := unaire { ( * | / ) unaire }
unaire      := ( + | - ) unaire | puissance
puissance   := primaire [ ^ unaire ]
primaire    := nombre | variable | ( expression ) | fonction ( arguments )
```

L’exponentiation est associative à droite. Les comparaisons ne s’enchaînent pas. Les noms de variables et de contrôles respectent la règle d’identifiant ci-dessus.

Fonctions et arités : `sin(x)`, `cos(x)`, `tan(x)`, `sqrt(x)`, `abs(x)`, `min(x,y,…)`, `max(x,y,…)`, `arrondi(x[, décimales])`, `borner(x,min,max)`, `si(condition,a,b)`. `min` et `max` prennent de 2 à 8 arguments ; `arrondi` de 1 à 2 ; les autres fonctions ont l’arité indiquée. `si` n’évalue que la branche choisie. Une condition numérique est fausse si elle vaut zéro et vraie sinon ; une comparaison fournit directement un booléen. `sqrt` refuse les nombres négatifs et `borner` refuse des bornes inversées.

Les fonctions trigonométriques attendent des radians. Les angles de transformation `rotation` sont en degrés. `arrondi(x,n)` arrondit à `n` décimales, avec les demi-unités éloignées de zéro ; `n` est entier de 0 à 6. L’interpolation de texte utilise un point décimal converti en virgule française et affiche les booléens sous la forme `vrai`/`faux`.

Les résultats numériques non finis sont rejetés. Les expressions de coordonnées, de transformation, de visibilité ou de style sont validées au chargement puis réévaluées directement lorsque les contrôles changent.

## Primitives et rendu commun

Toutes les formes utilisent les coordonnées du repère normalisé :

- `rect`: `x`, `y`, `largeur`, `hauteur` ; largeur et hauteur positives.
- `cercle`: `cx`, `cy`, `r` ; rayon positif.
- `ellipse`: `cx`, `cy`, `rx`, `ry` ; rayons positifs.
- `ligne`: `x1`, `y1`, `x2`, `y2`.
- `polygone`: `points` normalisés.
- `trace`: chemin SVG statique limité aux commandes `M L H V C S Q T A Z` en majuscules ou minuscules, au plus 80 segments. Les groupes répétés suivent l’arité SVG : `Q` prend 4, 8, 12… valeurs et `C` 6, 12, 18… valeurs. Aucune animation, URL ou balise ne passe dans `d`.
- `texte`: `contenu` texte simple, emplacements `{{nom}}`, table `valeurs` contenant une expression par emplacement, et `decimales` de 0 à 6.
- `image`: identifiant de ressource GEST uniquement, largeur et hauteur positives. Aucun chemin ou URL ne figure dans les données de scène.

Chaque élément peut contenir `zone: { fiche_id }`. La référence doit désigner une fiche de la même scène. `fill` et `stroke` sont des couleurs hexadécimales `#RRGGBB`. `strokeWidth` est une largeur dans les unités du repère, bornée à 20 ; `opacite` est comprise entre 0 et 1. Ces deux valeurs peuvent être des expressions.

Une `illustration` v3 conserve le `viewBox` source, les arrêts de dégradés locaux, les styles typés et une liste récursive de nœuds autorisés (`group`, `rect`, `circle`, `ellipse`, `line`, `polygon`, `polyline`, `path`, `text`). Les transformations sont des objets numériques discriminés (`translate`, `scale`, `rotate`, `matrix`). Les références de peinture ne peuvent désigner que les dégradés déclarés dans la même illustration. L’éditeur ignore les éléments SVG hors de cette liste ; il n’exécute ni feuilles CSS, ni liens, ni scripts.

Une illustration v4 peut contenir `layout` : `width` et `height` en pourcentage de la zone (10 à 100), `lockAspectRatio` (verrou utilisé par les champs de l’éditeur), `horizontal` (`left`, `center`, `right`), `vertical` (`top`, `center`, `bottom`) et `fit` (`contain`, `cover`, `stretch`). Les valeurs par défaut sont 100 %, proportions verrouillées, centrage et `contain`. `cover` remplit la zone et rogne ce qui dépasse ; `stretch` étire l’image. Les alignements déterminent sa position dans le repère de dessin. Cette disposition ne définit pas d’habillage du texte autour de l’image dans le cours. Les scènes v3 sans `layout` restent valides et sont migrées en v4 lors de leur ouverture dans l’éditeur.

L’éditeur fournit au validateur l’ensemble des identifiants existants de GEST RESSOURCES afin de vérifier que chaque image est locale. Le JSON ne donne jamais une URL. Le rendu React utilise SVG sans bibliothèque supplémentaire ; le portage Flutter doit appliquer les mêmes couches, ordre de primitives, transformations, limites, expressions et règles d’arrondi avec `CustomPainter` ou des widgets natifs.

## Erreurs et contenu de secours

Zod conserve le chemin précis de chaque erreur, par exemple `calques.2.elements.0.cx`. Une scène invalide n’est pas insérée. L’aperçu peut afficher son repli statique et son observation au lieu de masquer le contenu du cours. `texte_alternatif`, `repli_statique` et `observation` restent lisibles sans interaction ni animation.
