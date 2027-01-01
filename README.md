# GestScolaire Superadmin

Interface React + TypeScript du superadmin. Le premier module migre le catalogue
Apprentissage : sélection d’un curriculum, navigation dans les contenus,
recherche, création de nœuds et changement de statut. L’édition détaillée d’une
leçon réutilise l’éditeur Word Django dans une vue intégrée. Les exercices,
leurs réponses et leurs corrections disposent d’un éditeur React raccordé à une
API Django.

## Développement

Le backend Django doit être lancé sur http://localhost:8000 par défaut.
Utilise localhost pour le backend et Vite afin de conserver les cookies de
session, puis lance :

~~~bash
npm install
npm run dev
~~~

Si Django écoute sur une autre adresse, définis VITE_DJANGO_ORIGIN avant
npm run dev. Vite relaie /api/ et /superadmin/ vers Django afin de garder
la session et la protection CSRF. Le formulaire React se connecte directement
à l’API Django et prend en charge la vérification TOTP.

Les routes JSON du tableau de bord et d’Apprentissage sont déclarées dans
core_admin/urls.py. Elles appellent les vues de
apprentissage/content_admin.py ; le contrôle de session Django est vérifié avant
d’afficher les pages React, et les mutations restent protégées par CSRF.

L’éditeur Word conserve les formules MathJax, les outils scientifiques, les
tableaux, l’OCR et les blocs pédagogiques historiques. L’éditeur React des
exercices enregistre questions, réponses et corrections via le service Django
existant, qui valide les structures et les règles de publication.

Le serveur Vite sert l’interface pendant le développement. En production, le
Dockerfile racine compile ce projet puis intègre `dist` dans
`static/superadmin/`. Django sert l’écran à `/superadmin/` et les assets versionnés
à `/static/superadmin/`, sur la même origine que les API.
Les anciennes pages Django de l’espace superadmin redirigent vers l’application
React ; ses endpoints JSON restent disponibles.

Depuis la racine du dépôt, construis et démarre les services avec :

~~~bash
docker compose -f docker_file/docker-compose.yml build django
docker compose -f docker_file/docker-compose.yml up -d
~~~
# sudo-front
# sudo-front
