# Guide de lancement et de déploiement — École Free (N’Djaména, Tchad)

Ce guide explique comment installer, sécuriser, sauvegarder et tester **École Free** avec une école pilote.

## 1. Architecture du projet (deux dossiers)

- `front-end/` : Interface React + TypeScript + Tailwind pensée mobile d’abord et légère pour la 3G (`jsPDF` et `xlsx` chargés à la demande).
- `backend/` : API REST Express sécurisée, base relationnelle SQLite (`node:sqlite`), schéma SQL commenté (`backend/schema.sql`), règles métier (`backend/calculations.ts`), tests automatisés (`backend/calculations.test.ts`), sauvegardes automatiques (`backend/backups/`).
- `server.ts` : Point d’entrée unifié servant l’API sur `/api/*` et l’application React sur le port `3000`.
- `backend/index.ts` : Point d’entrée autonome si vous déployez le backend sur un serveur séparé.

## 2. Variables d’environnement

Copiez `.env.example` vers `.env` et renseignez les valeurs de production :

```env
PORT=3000
DATABASE_PATH=./backend/data/ecole_free.sqlite
BACKUP_DIR=./backend/backups
SESSION_SECRET=<chaine-aleatoire-64-caracteres>
SUPERADMIN_PASSWORD=<mot-de-passe-robuste-admin-plateforme>
SUBSCRIPTION_MONTHLY_PRICE_XAF=10000
```

> **Important** : ne partagez jamais `.env` ni vos sauvegardes SQLite sur Git.

## 3. Lancement local & tests automatisés

1. Installer les dépendances :
   ```bash
   npm install
   ```
2. Lancer les tests automatisés sur les règles de calcul :
   ```bash
   npm test
   ```
3. Démarrer en mode développement :
   ```bash
   npm run dev
   ```
4. Compiler et lancer en production :
   ```bash
   npm run build
   NODE_ENV=production npm start
   ```

## 4. Initialiser une école pilote (test réel)

### Option A — Via l’écran d’inscription (recommandé)
1. Ouvrez l’application et cliquez sur **Créer mon école**.
2. Saisissez le nom de l’école, la ville (**N’Djaména**), le quartier, le téléphone, le nom du directeur et son identifiant.
3. Laissez cochée l’option **Pré-remplir 4 classes types (CP1, CM2, 6e A, 3e A)** pour démarrer en moins de deux minutes.
4. L’école bénéficie automatiquement d’un **essai gratuit d’un mois** et de l’année scolaire active.

### Option B — Script de données pilotes
```bash
PILOT_DIRECTOR_PASSWORD=votre_mot_de_passe_test npx tsx backend/seed.ts
```

## 5. Scénario de validation avec l’école pilote

1. **Créer les classes et tranches** (menu *Classes*) : vérifiez le montant annuel et les dates d’échéance.
2. **Importer 200 élèves** (menu *Élèves → Importer Excel / CSV*) : téléchargez le modèle `.xlsx`, remplissez la liste et vérifiez le rapport des lignes en erreur.
3. **Encaisser en moins de 10 secondes** (bouton *Encaisser*) : choisissez un élève, saisissez le montant, choisissez le mode (*Espèces*, *Airtel Money*, *Moov Money*, *Virement*), validez, puis téléchargez le **reçu PDF** et cliquez sur **Envoyer par WhatsApp**.
4. **Tester la sécurité hors ligne** : coupez le réseau mobile, saisissez un paiement (il est mis en file d’attente), rétablissez la connexion et vérifiez la synchronisation automatique.
5. **Relancer les retards** (menu *Relances*) : ouvrez WhatsApp avec le message pré-rempli et vérifiez le marqueur *« Relancé le »*.
6. **Vérifier l’isolation multi-écoles** : créez une seconde école et vérifiez qu’aucun élève, paiement ou classe de la première école n’apparaît.
7. **Tester le rôle Secrétaire** : créez un compte secrétaire dans *Paramètres* et vérifiez qu’il peut encaisser mais ne peut pas supprimer une classe ni modifier l’abonnement.
8. **Console Administrateur École Free** : connectez-vous avec `admin@ecolefree.td` (ou créez le compte lors du premier lancement), vérifiez le renouvellement `+30 jours`, la suspension/réactivation, et l’absence de toute donnée nominative d’élève.

## 6. Sauvegardes automatiques

- Le serveur effectue une sauvegarde SQLite atomique (`VACUUM INTO`) **toutes les 24 heures** dans `BACKUP_DIR`, en conservant les 30 dernières versions.
- L’administrateur peut aussi déclencher une sauvegarde manuelle depuis la console **Administration École Free**.
- Pour une tolérance maximale en production, synchronisez `BACKUP_DIR` vers un stockage externe chiffré chaque nuit (ex. `cron` + `rclone`).

## 7. Sécurité et confidentialité

- Séparation stricte des données : toutes les requêtes SQL filtrent explicitement sur `school_id` issu du jeton authentifié côté serveur.
- Requêtes SQL entièrement paramétrées (`node:sqlite` prepared statements).
- Mots de passe hachés avec sel aléatoire et `crypto.scryptSync`, vérification en temps constant.
- Jetons Bearer signés HMAC-SHA256 conservés uniquement en mémoire côté client (jamais dans `localStorage`).
- Limitation des tentatives de connexion anti brute-force.
- Aucun paiement n’est supprimé physiquement : toute annulation exige un motif et est tracée dans le journal d’audit.
