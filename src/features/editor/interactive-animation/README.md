# Bloc « Animation interactive »

## Contrat de données

Une animation enregistrée est un objet JSON déclaratif avec `schema_version: 1` et un `template` explicite. Le validateur Zod est la source du contrat côté React. Le serveur Django applique les mêmes limites avant d’accepter et de rendre un document. Chaque modèle n’autorise que ses champs typés ; aucun script, expression JavaScript/Dart ou fragment HTML fourni par l’auteur n’est stocké ou exécuté.

Le rendu consomme uniquement les valeurs de ce JSON et des dessins SVG écrits dans l’application. Les expressions mathématiques sont représentées par des opérateurs et nombres bornés (par exemple une droite `ordonnee_origine + pente × x`), puis calculées par le rendu. La migration vers une version ultérieure doit convertir explicitement les anciens objets versionnés avant validation.

Chaque bloc porte aussi un `texte_alternatif`, un `repli_statique.description` et une `observation.texte` lisibles sans interaction. Une formule facultative utilise `formule_tex` avec une lecture accessible `lecture_formule`. L’aperçu conserve la dernière version valide pendant la saisie ; les erreurs sont affichées à gauche et interdisent l’insertion, tandis que la droite garde son dernier rendu valide.

## Taxonomie

| Domaine | Modèle | Usage et données déclaratives |
| --- | --- | --- |
| Mathématiques et sciences quantitatives | `fonction_curseur` | Courbe d’une relation typée, bornes d’axes et curseur. Les courbes de physique ou chimie ajoutent des grandeurs et unités ; une future `parametre_courbe` pourra exposer un paramètre borné. |
| Mathématiques | `cercle_trigo` | Angle borné en degrés ou radians, point mobile et projections cosinus/sinus. |
| Mathématiques | `plan_complexe` | Axes réel/imaginaire et liste typée de points complexes sélectionnables. |
| Mathématiques | `suite_points` | Rang, premiers termes et règle arithmétique/géométrique déclarative pour révéler une suite. |
| Mathématiques | `vecteurs_geometrie` | Points, vecteurs et transformations géométriques bornées. |
| Toutes disciplines | `etapes_revelables` | Étapes textuelles/visuelles sélectionnables avec ordre stable et description de chaque état. |
| Toutes disciplines | `glisser_deposer` | Étiquettes typées associées à des zones cibles ; la validation porte sur les identifiants et les associations permises. |
| Biologie | `schema_legende` | Schéma local avec zones interactives, noms et fiches explicatives ; prévu pour des coupes cellulaires ou anatomiques et des tissus. |
| Biologie et géologie | `cycle_processus` | Phases nommées et liens typés pour cycle cellulaire/mitose, cycle des roches, cycle de l’eau ou chaîne trophique. |
| Géologie | `coupe_strates` | Couches ordonnées, épaisseurs, couleurs nommées et curseur de profondeur ; extension typée possible pour température, pression, intensité ou temps. |
| Géologie et géographie | `carte_interactive` | Fond vectoriel local, régions identifiées et fiches sélectionnables. |
| Sciences et histoire des sciences | `frise_chronologique` | Événements datés et sélectionnables sur une échelle bornée. |

Le prototype React implémente `fonction_curseur`, `cercle_trigo`, `plan_complexe`, `schema_legende` et `coupe_strates`. Les autres entrées sont les prochains modèles à ajouter au même contrat versionné ; elles ne sont pas des zones de code libre.

## Rendu et portabilité

Les primitives géométriques, graphiques, coupes, cellules et cycles simples utilisent SVG en React : les lignes et régions restent nettes à toutes les tailles, les zones peuvent avoir un nom accessible et les contrôles natifs pilotent directement les données. Une scène très dense pourra employer Canvas avec la même structure JSON et une liste d’objets sélectionnables superposée en contrôles accessibles.

Flutter lira les mêmes objets et interprétera chaque valeur de `template` par un rendu dédié (`CustomPainter` pour les tracés et couches, widgets natifs pour curseurs, légendes, étapes et zones). Les nombres, coordonnées normalisées, unités, identifiants et libellés restent indépendants de React, SVG et Flutter. Aucun type de champ ne contient une fonction ou une ressource distante.

Les commandes utilisent des contrôles HTML natifs, une cible d’au moins 44 px et un bouton « Réinitialiser ». La valeur change directement sans boucle d’animation ; les préférences de réduction des mouvements désactivent également les transitions décoratives. Les dessins du prototype sont locaux, KaTeX et ses fontes sont empaquetés avec l’application, et le HTML produit côté serveur conserve titre et repli statique.

## Exemples JSON valides

### Physique — vitesse en fonction du temps

```json
{
  "schema_version": 1,
  "template": "fonction_curseur",
  "titre": "Vitesse d’un mobile",
  "discipline": "physique",
  "texte_alternatif": "La vitesse croît de 4 à 24 mètres par seconde entre zéro et dix secondes.",
  "repli_statique": { "description": "La vitesse initiale est 4 m/s et elle augmente de 2 m/s chaque seconde." },
  "observation": { "texte": "Déplace le curseur pour lire la vitesse.", "formule_tex": "v(t)=4+2t", "lecture_formule": "vitesse égale quatre plus deux fois le temps" },
  "axe_x": { "min": 0, "max": 10, "pas": 0.5, "unite": "s" },
  "axe_y": { "min": 0, "max": 25, "unite": "m/s" },
  "expression": { "forme": "lineaire", "ordonnee_origine": 4, "pente": 2 },
  "curseur_initial": 2
}
```

### Biologie — repères d’une cellule

```json
{
  "schema_version": 1,
  "template": "schema_legende",
  "titre": "Quelques éléments d’une cellule",
  "discipline": "biologie",
  "texte_alternatif": "Schéma local avec des repères pour la membrane, le cytoplasme et le noyau.",
  "repli_statique": { "description": "La membrane délimite la cellule ; le cytoplasme occupe l’intérieur et le noyau contient l’information génétique." },
  "observation": { "texte": "Sélectionne un repère pour lire son rôle." },
  "diagramme_local": "cellule_simplifiee",
  "zone_initiale_id": "membrane",
  "zones": [
    { "id": "membrane", "libelle": "Membrane", "explication": "Elle délimite la cellule et contrôle les échanges.", "sommets": [{ "x": 3, "y": 18 }, { "x": 97, "y": 18 }, { "x": 97, "y": 82 }, { "x": 3, "y": 82 }] },
    { "id": "cytoplasme", "libelle": "Cytoplasme", "explication": "Ce milieu occupe l’intérieur autour des organites.", "sommets": [{ "x": 15, "y": 28 }, { "x": 85, "y": 28 }, { "x": 85, "y": 72 }, { "x": 15, "y": 72 }] },
    { "id": "noyau", "libelle": "Noyau", "explication": "Il contient l’essentiel de l’information génétique.", "sommets": [{ "x": 40, "y": 36 }, { "x": 60, "y": 36 }, { "x": 60, "y": 62 }, { "x": 40, "y": 62 }] }
  ]
}
```

### Géologie — coupe de strates

```json
{
  "schema_version": 1,
  "template": "coupe_strates",
  "titre": "Lire une coupe de strates",
  "discipline": "geologie",
  "texte_alternatif": "Coupe composée de calcaire en surface, d’argile au milieu et de grès en profondeur.",
  "repli_statique": { "description": "Le calcaire est en haut, l’argile au milieu et le grès en profondeur." },
  "observation": { "texte": "Fais varier la profondeur pour identifier la couche traversée." },
  "profondeur_initiale_m": 80,
  "couches": [
    { "id": "calcaire", "libelle": "Calcaire", "epaisseur_m": 120, "description": "Roche sédimentaire souvent riche en carbonate de calcium.", "couleur": "calcaire" },
    { "id": "argile", "libelle": "Argile", "epaisseur_m": 180, "description": "Couche fine composée de particules très petites.", "couleur": "argile" },
    { "id": "gres", "libelle": "Grès", "epaisseur_m": 300, "description": "Roche formée de grains de sable cimentés.", "couleur": "gres" }
  ]
}
```
