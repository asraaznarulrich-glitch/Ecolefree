# École Free International

**Le logiciel de gestion financière et administrative des établissements scolaires, conçu pour fonctionner dans plusieurs pays.**

École Free aide les écoles, collèges, lycées, universités et centres de formation à gérer les élèves, les frais de scolarité, les échéances, les encaissements et le suivi des paiements depuis une interface adaptée au contexte de chaque établissement.

## Fonctionnalités présentes dans le dépôt

- Gestion multi-établissements avec séparation des données par école.
- Gestion des élèves, classes, frais, échéanciers et paiements.
- Tableau de bord financier, rapports et reçus PDF.
- Relances aux familles avec modèles multilingues.
- Interface traduite en français, anglais, espagnol, arabe (RTL) et portugais.
- Paramètres locaux par établissement : pays, devise ISO 4217, indicatif téléphonique, fuseau horaire et formats de date/nombre.
- Montants stockés en unités mineures entières pour éviter les erreurs d'arrondi.
- File d'attente de paiements hors ligne côté navigateur.
- Rôles utilisateurs, journal d'audit, sauvegardes SQLite et fonctions d'export de conformité.
- Registre de connecteurs de paiement régionaux.

> **Important — paiements en ligne :** la saisie manuelle des paiements est disponible dans le produit. La présence d'un adaptateur (Stripe, PayPal, Flutterwave, Paystack ou M-Pesa) ne signifie pas que le prestataire est opérationnel. Chaque passerelle doit être configurée avec ses secrets côté serveur, ses webhooks signés et un test réel avant d'être proposée aux écoles.

## Pays, langues et devises

Le pays et les paramètres régionaux sont configurés au niveau de chaque établissement. Le Tchad et le XAF restent les valeurs initiales par défaut, mais ne sont pas des hypothèses imposées à tous les établissements.

Les langues disponibles sont définies dans `shared/i18n`. Les pays et leurs valeurs par défaut sont définis dans `shared/i18n/countries.ts`; les règles de devises ISO 4217 sont définies dans `shared/i18n/currencies.ts`.

Pour ajouter un pays, vérifier avant activation :
1. le code pays ISO 3166-1 alpha-2 ;
2. la devise ISO 4217 et son nombre d'unités décimales ;
3. le fuseau horaire IANA ;
4. l'indicatif téléphonique ;
5. les moyens de paiement réellement disponibles et autorisés localement ;
6. les exigences locales de confidentialité, conservation et export des données.

## Architecture technique

- **Frontend :** React 19, TypeScript, Vite et Tailwind CSS.
- **Backend :** Node.js, Express et TypeScript.
- **Base de données actuelle :** SQLite via `node:sqlite`, migrations versionnées et sauvegardes.
- **Validation :** Zod.
- **Documents :** jsPDF et export Excel.
- **IA :** intégration Gemini facultative ; elle n'est pas requise pour le cœur du produit.

Le serveur Express sert l'API sous `/api` et l'application frontend. Le dépôt est organisé pour un déploiement initial simple en un seul service.

## Prérequis

- Node.js **22.13.0 ou supérieur**.
- Bun (version récente).

Vérifier la version :

```bash
node --version
bun --version
```

## Installation locale

```bash
bun install --frozen-lockfile
cp .env.example .env
```

Renseigner au minimum un secret de session robuste dans `.env` :

```env
SESSION_SECRET=remplacer_par_une_cle_aleatoire_longue
PORT=3000
```

Ne jamais committer le fichier `.env`, les bases de données, les sauvegardes ou les secrets de passerelles de paiement.

## Développement

```bash
bun run dev
``

L'application est disponible sur [http://localhost:3000](http://localhost:3000).

## Tests et compilation

```bash
bun run test
bun run lint
bun run build
``

Lancer ensuite le serveur compilé :

```bash
NODE_ENV=production bun run start
``

Le serveur écoute sur le port défini par `PORT` (3000 par défaut). Le stockage SQLite doit être situé sur un volume persistant en production.

## Déploiement

Consulter [DEPLOYMENT.md](./DEPLOYMENT.md) pour les instructions de lancement, sauvegarde et validation avec une école pilote, ainsi que [MIGRATION_INTERNATIONAL.md](./MIGRATION_INTERNATIONAL.md) pour les règles multi-pays, devises et langues.

### Variables importantes

| Variable | Utilité |
|---|---|
| `PORT` | Port HTTP du serveur |
| `SESSION_SECRET` | Signature des sessions ; obligatoire en production |
| `DATABASE_PATH` | Chemin du fichier SQLite |
| `BACKUP_DIR` | Répertoire des sauvegardes |
| `SUPERADMIN_EMAIL` | Identifiant facultatif du super-administrateur |
| `SUPERADMIN_PASSWORD` | Mot de passe initial facultatif du super-administrateur |
| `GEMINI_API_KEY` | Fonction IA facultative |
| `STRIPE_*`, `PAYPAL_*`, `FLUTTERWAVE_*`, `PAYSTACK_*`, `MPESA_*` | Secrets serveur des passerelles correspondantes |

## Points à valider avant une mise en production commerciale

- Exécuter les tests et le build sur la version exacte de Node utilisée en hébergement.
- Utiliser un volume persistant et tester une restauration réelle de sauvegarde.
- Configurer HTTPS, les domaines, les limites réseau et la supervision.
- Vérifier l'isolation entre deux écoles avec des comptes distincts.
- Tester les rôles et permissions, les procédures de réinitialisation et la sécurité des sessions.
- Vérifier la conformité locale sur les données des mineurs, les durées de conservation et les demandes d'effacement/export.
- Activer chaque paiement en ligne uniquement après validation du prestataire, des webhooks et des remboursements.
- Faire un pilote avec de vraies écoles avant d'ouvrir les inscriptions à grande échelle.

## État du projet

École Free est un MVP en évolution. Les fonctionnalités décrites ci-dessus correspondent à l'architecture et au code présents dans le dépôt ; elles ne constituent pas une certification de sécurité, une homologation réglementaire ni une preuve que tous les connecteurs externes sont activés en production.
