# Migration Internationale — École Free

Ce document décrit l'audit initial, l'architecture cible et le guide de maintenance de la migration **École Free MVP (N'Djaména / XAF)** vers **École Free International** (multi-pays, multi-devises ISO 4217, multilingue avec support RTL).

---

## 1. Audit de l'existant & points bloquants résolus

| Domaine | État MVP initial | Évolution internationale réalisée |
|---|---|---|
| **Langue & direction** | Interface, reçus, rappels et PDF figés en français (LTR) | Registre extensible (`fr`, `en`, `es`, `ar` RTL, `pt`) + préférence par établissement **et** par utilisateur + synchronisation `<html lang dir>`. |
| **Pays & devises** | Tchad (`+235`) et franc CFA (`XAF`) codés en dur | 19 pays préconfigurés (`shared/i18n/countries.ts`), 15 devises ISO 4217 (`shared/i18n/currencies.ts`), fuseau horaire, format date et format nombre par établissement. |
| **Calculs monétaires** | Entiers `*_xaf` sans exposant décimal | Stockage en **unités mineures entières** (`*_minor`, ex. `125050` pour `$1,250.50` USD, `125000` pour `125 000` XAF) avec arithmétique `BigInt` (`parseMajorToMinor`, `sumMinor`, `computeRatePercentMinor`). **Aucun nombre flottant.** |
| **Types d'établissements** | Écoles secondaires privées implicites | Maternelle, primaire, collège, lycée, université, institut, centre de formation — secteur privé ou public. |
| **Moyens de paiement** | Contrainte SQLite `CHECK` limitée à `cash`, `airtel_money`, `moov_money`, `virement` | Migration sans perte vers une table `payments` ouverte + `payment_methods_config` par établissement + registre d'adaptateurs (`backend/paymentAdapters.ts`). |
| **Téléphones & relances** | Normalisation stricte 8 chiffres Tchad (`+235`) | Normalisation internationale **E.164** (`normalizeE164Phone`), e-mail parent, langue préférée parent, canaux WhatsApp / E-mail / SMS journalisés dans `communication_logs`. |
| **Abonnements SaaS** | Tarif unique `XAF` + instructions manuelles locales | Plans régionaux multi-devises mensuels/annuels (`subscription_plans`) et factures (`subscription_invoices`). |
| **Conformité & confidentialité** | Pas d'export portable ni d'anonymisation | Export JSON complet (`GET /api/compliance/export`) réservé au directeur et anonymisation élève (`POST /api/students/:id/anonymize`) préservant l'intégrité comptable. |

---

## 2. Garantie zéro perte de données (Migration `2026_02_international_core`)

La fonction `runMigrations(db)` dans `backend/migrations.ts` s'exécute automatiquement au démarrage de `getDb()` :

1. **Sauvegarde préalable** : avant toute modification de schéma sur une base existante, une sauvegarde SQLite atomique (`VACUUM INTO`) est créée dans `backend/data/backups/`.
2. **Table de suivi `schema_migrations`** : chaque migration possède un identifiant unique et n'est jouée qu'une seule fois (idempotence garantie).
3. **Ajouts de colonnes compatibles** (`addColumnIfMissing`) : les colonnes héritées (`annual_fee_xaf`, `amount_xaf`, `discount_xaf`, `monthly_fee_xaf`) sont **conservées** en parallèle des nouvelles colonnes `*_minor` et `currency_code`.
4. **Reconstruction sûre de la table `payments`** : afin de lever l'ancienne contrainte `CHECK` limitée au Tchad, les lignes existantes sont copiées intégralement dans une nouvelle table `payments` avant permutation atomique.
5. **Backfill automatique** : `annual_fee_minor`, `amount_minor`, `discount_minor` et `monthly_fee_minor` sont renseignés à partir des valeurs héritées lorsqu'ils sont `NULL`.
6. **Plans par défaut** : 8 plans régionaux (`XAF`, `XOF`, `USD`, `EUR`, `GBP`, `NGN`, `KES`, `MAD`) sont insérés avec `INSERT OR IGNORE`.

---

## 3. Règles strictes d'arithmétique financière

- **Stockage** : toujours un entier en unités mineures (`exponent` ISO 4217). Ex. :
  - `XAF` / `XOF` (`exponent = 0`) → `50000` = `50 000 FCFA`
  - `USD` / `EUR` / `GBP` / `MAD` (`exponent = 2`) → `125050` = `$1,250.50`
- **Saisie utilisateur** : toujours parser via `parseMajorToMinor(input, currencyCode)` (basé sur découpage textuel + `BigInt`).
- **Affichage** : toujours formater via `formatMoney(amountMinor, currencyCode, numberFormat)`.
- **Exports Excel** : conversion explicite en décimal via `toMajor(minor, currencyCode)` dans `front-end/lib/excelExport.ts`.

---

## 4. Ajouter une 6e langue

L'architecture i18n est centralisée dans `shared/i18n/index.ts` :

1. Ajouter le code langue dans `LocaleCode` (`shared/i18n/countries.ts`).
2. Ajouter les métadonnées (`code`, `label`, `nativeName`, `dir: 'ltr' | 'rtl'`) dans `SUPPORTED_LOCALES`.
3. Créer l'objet dictionnaire respectant l'interface `Translations` et l'enregistrer dans `LOCALE_REGISTRY`.
4. Mettre à jour les enums `z.enum(['fr', 'en', 'es', 'ar', 'pt', ...])` dans `backend/app.ts` pour `/api/auth/locale`, `/api/settings/school`, `/api/settings/users`, `/api/students`.
5. Si la langue est RTL, les classes CSS logiques déjà utilisées (`start-`, `end-`, `ps-`, `pe-`, `ms-`, `me-`, `text-start`, `text-end`, `border-e`) s'adaptent automatiquement.

---

## 5. Connecter un prestataire de paiement en ligne

Par défaut, **seul le mode `manual` (enregistrement direct des paiements reçus par l'école) est marqué `connected: true`**. Les adaptateurs `stripe`, `paypal`, `flutterwave`, `paystack` et `mpesa_daraja` déclarés dans `backend/paymentAdapters.ts` renvoient honnêtement `connected: false` tant que leurs variables d'environnement ne sont pas définies :

- **Stripe** : `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`
- **PayPal** : `PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET`
- **Flutterwave** : `FLUTTERWAVE_SECRET_KEY`
- **Paystack** : `PAYSTACK_SECRET_KEY`
- **M-Pesa Daraja** : `MPESA_CONSUMER_KEY`, `MPESA_CONSUMER_SECRET`

Ne jamais exposer ces clés dans le frontend (`VITE_*`). Tous les webhooks et appels passerelles doivent passer par des routes backend `/api/*` avec vérification de signature.

---

## 6. Variables d'environnement de production

```env
SESSION_SECRET=votre_secret_aleatoire_long
SUPERADMIN_PASSWORD=mot_de_passe_robuste
PORT=3000
```

Assurez-vous que `backend/data/` et `backend/data/backups/` sont montés sur un volume persistant avec sauvegardes externes chiffrées.
