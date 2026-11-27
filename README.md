# Jeu de cartes à quatre — version en ligne

Jeu de cartes pour 4 joueurs, à jouer entre amis sur ordinateur ou sur téléphone. Le serveur sert d'arbitre : il distribue, vérifie chaque coup et ne montre à chaque joueur que sa propre main. Les places libres sont jouées par des bots (Facile, Moyen ou Difficile).

## Contenu du dossier

| Fichier | Rôle |
| --- | --- |
| `server.js` | Le serveur arbitre : salons, places, tours, minuteur, bots, reconnexion |
| `engine.js` | Les règles du jeu et les bots, utilisés à la fois par le serveur et par la page |
| `public/index.html` | La page que les joueurs ouvrent : accueil, salle d'attente, table de jeu |
| `public/manifest.webmanifest`, `public/sw.js`, icônes | Ce qui rend le jeu installable sur téléphone, avec son icône |
| `package.json` | La liste des dépendances (Express et Socket.io) |

## Essayer sur ton ordinateur

1. Installe [Node.js](https://nodejs.org) (version 18 ou plus récente).
2. Ouvre un terminal dans ce dossier, puis tape :
   ```
   npm install
   npm start
   ```
3. Ouvre `http://localhost:3000` dans ton navigateur.

Pour tester à plusieurs sur le même Wi-Fi, les autres ouvrent `http://<adresse IP de ton ordinateur>:3000`.

## Mettre le jeu en ligne (exemple avec Render)

N'importe quel hébergeur qui fait tourner Node.js convient : Render, Railway, Fly.io, un petit serveur VPS…

1. Crée un compte sur [GitHub](https://github.com) et envoie-y ce dossier, dans un nouveau dépôt. Le dossier `node_modules` n'est pas à envoyer.
2. Sur [Render](https://render.com), crée un **Web Service** relié à ce dépôt.
3. Renseigne ces réglages :
   - Build command : `npm install`
   - Start command : `npm start`
4. Render te donne une adresse en `https://…onrender.com`. C'est le lien à partager avec tes amis.

Vérifie les tarifs du moment chez l'hébergeur. Les offres gratuites mettent souvent le serveur en veille après un moment sans visite : le premier chargement prend alors plus de temps.

## Comment on joue en ligne

1. Un joueur choisit un pseudo et clique **Créer et inviter des amis**.
2. Il envoie le lien (ou le code à 5 caractères) à ses amis, qui le rejoignent.
3. L'hôte choisit le niveau des bots et la pioche libre ou stricte, puis clique **Lancer la partie**. Les places vides deviennent des bots.

Pendant la partie :
- Chaque joueur a 60 secondes pour jouer. Passé ce délai, le coup est joué automatiquement.
- Un joueur qui perd la connexion retrouve sa place en rouvrant le lien sur le même appareil. En attendant, un bot joue à sa place au bout de 8 secondes.
- La partie se termine au premier joueur à 21 points. L'hôte lance ensuite la manche ou la partie suivante.

## Installer le jeu sur un téléphone

Une fois le jeu en ligne, chaque joueur ouvre le lien une première fois sur son téléphone :
- **iPhone (Safari)** : bouton Partager, puis « Sur l'écran d'accueil ».
- **Android (Chrome)** : bouton « Installer sur ce téléphone » sur la page d'accueil du jeu, ou menu ⋮, puis « Installer l'application ».

Le jeu a alors sa propre icône et s'ouvre en plein écran. Les mises à jour arrivent toutes seules : rien à réinstaller.

## Mettre à jour le jeu en ligne

Remplace les fichiers modifiés dans ton dépôt GitHub (Add file, puis Upload files). Render détecte le changement et redéploie tout seul en une ou deux minutes.

## Bon à savoir

- Les parties sont gardées en mémoire par le serveur. Si le serveur redémarre, les parties en cours sont perdues.
- Une partie sans aucun joueur connecté est supprimée au bout de 30 minutes.
- Les réglages de temps se changent en haut de `server.js` : `TURN_MS` (temps par tour), `AWAY_MS` (délai avant remplacement par un bot), `HARD_BUDGET` (temps de réflexion du bot Difficile).
- Pour changer une règle, tout se trouve dans `engine.js`. Par exemple, la fonction `beats` décide quelle combinaison en bat une autre.
- Pour en faire une application sur les stores plus tard, on peut emballer cette page avec Capacitor. En attendant, les joueurs peuvent l'ajouter à l'écran d'accueil de leur téléphone.
