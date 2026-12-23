/**
 * École Free International — Registre multilingue extensible (FR, EN, ES, AR/RTL, PT).
 * Pour ajouter une langue : créer le dictionnaire et l'enregistrer dans LOCALE_REGISTRY.
 */
import type { LocaleCode } from './countries.ts';

export interface LocaleMeta {
  code: LocaleCode;
  label: string;
  nativeName: string;
  dir: 'ltr' | 'rtl';
}

export const SUPPORTED_LOCALES: LocaleMeta[] = [
  { code: 'fr', label: 'Français', nativeName: 'Français', dir: 'ltr' },
  { code: 'en', label: 'English', nativeName: 'English', dir: 'ltr' },
  { code: 'es', label: 'Español', nativeName: 'Español', dir: 'ltr' },
  { code: 'ar', label: 'Arabic', nativeName: 'العربية', dir: 'rtl' },
  { code: 'pt', label: 'Português', nativeName: 'Português', dir: 'ltr' },
];

export function getLocaleDir(locale: string | null | undefined): 'ltr' | 'rtl' {
  const found = SUPPORTED_LOCALES.find((l) => l.code === locale);
  return found?.dir || 'ltr';
}

export function normalizeLocale(raw: string | null | undefined): LocaleCode {
  const clean = (raw || 'fr').slice(0, 2).toLowerCase();
  if (clean === 'en' || clean === 'es' || clean === 'ar' || clean === 'pt' || clean === 'fr') {
    return clean;
  }
  return 'fr';
}

export interface Translations {
  appName: string;
  common: {
    save: string;
    saving: string;
    cancel: string;
    delete: string;
    edit: string;
    close: string;
    back: string;
    add: string;
    search: string;
    all: string;
    loading: string;
    logout: string;
    reset: string;
    confirm: string;
    offline: string;
    sync: string;
    syncing: string;
    language: string;
    actions: string;
    active: string;
    inactive: string;
    optional: string;
    seeAll: string;
    more: string;
    yes: string;
    no: string;
    exportJson: string;
    exportExcel: string;
    exportPdf: string;
    anonymize: string;
  };
  nav: {
    dashboard: string;
    quickPayment: string;
    students: string;
    reminders: string;
    classes: string;
    reports: string;
    subscription: string;
    settings: string;
    adminSchools: string;
    homeShort: string;
  };
  roles: {
    director: string;
    secretary: string;
    superadmin: string;
  };
  auth: {
    heroTitle: string;
    heroBody: string;
    heroTag1: string;
    heroTag2: string;
    heroTag3: string;
    heroFootnote: string;
    loginTitle: string;
    registerTitle: string;
    adminSetupTitle: string;
    loginSubtitle: string;
    registerSubtitle: string;
    adminSetupSubtitle: string;
    tabLogin: string;
    tabRegister: string;
    identifierLabel: string;
    identifierPlaceholder: string;
    passwordLabel: string;
    submitLogin: string;
    submitRegister: string;
    schoolName: string;
    country: string;
    region: string;
    city: string;
    address: string;
    currency: string;
    institutionType: string;
    sector: string;
    schoolPhone: string;
    logoOptional: string;
    directorName: string;
    presetClassesHint: string;
    firstRunAdminLink: string;
  };
  institutionTypes: {
    preschool: string;
    primary: string;
    middle_school: string;
    high_school: string;
    university: string;
    institute: string;
    training_center: string;
  };
  sectors: {
    private: string;
    public: string;
  };
  periodTypes: {
    annual: string;
    semester: string;
    trimester: string;
    monthly: string;
    custom: string;
  };
  feeCategories: {
    tuition: string;
    registration: string;
    ancillary: string;
  };
  paymentMethods: {
    cash: string;
    bank_transfer: string;
    card: string;
    wallet: string;
    airtel_money: string;
    moov_money: string;
    orange_money: string;
    mtn_momo: string;
    wave: string;
    mpesa: string;
    other_local: string;
  };
  paymentStates: {
    paid: string;
    partial: string;
    overdue: string;
    unpaid: string;
  };
  subscriptionStatuses: {
    trial: string;
    active: string;
    readonly: string;
    suspended: string;
  };
  dashboard: {
    title: string;
    collectCta: string;
    totalCollected: string;
    totalExpected: string;
    remaining: string;
    collectionRate: string;
    overdueStudents: string;
    overdueAmount: string;
    studentsPaid: string;
    activeStudents: string;
    classesCount: string;
    recentPayments: string;
    byMethod: string;
    emptyPaymentsTitle: string;
    emptyPaymentsDesc: string;
    offlinePending: string;
    remindLate: string;
    viewStudents: string;
    reportsShort: string;
    readonlyBanner: string;
  };
  students: {
    title: string;
    subtitle: string;
    importBtn: string;
    addBtn: string;
    searchPlaceholder: string;
    allClasses: string;
    allStatuses: string;
    collect: string;
    detail: string;
    siblings: string;
    familyRemaining: string;
    preferredLocale: string;
    studentName: string;
    classLabel: string;
    parentLabel: string;
    statusLabel: string;
    paidLabel: string;
    remainingLabel: string;
    emptyTitle: string;
    emptyDesc: string;
    installmentsTitle: string;
    historyTitle: string;
    discountLabel: string;
    discountReason: string;
    cancelPayment: string;
    cancelReasonPrompt: string;
    receiptPdf: string;
    sendWhatsApp: string;
    anonymizeConfirm: string;
  };
  classes: {
    title: string;
    subtitle: string;
    newClass: string;
    perYear: string;
    installments: string;
    addInstallment: string;
    extraFeesTitle: string;
    addFeeItem: string;
  };
  quickPay: {
    title: string;
    subtitle: string;
    searchPlaceholder: string;
    amountLabel: string;
    methodLabel: string;
    dateLabel: string;
    referenceLabel: string;
    noteLabel: string;
    categoryLabel: string;
    payAll: string;
    submit: string;
    overpayWarning: string;
    confirmOverpay: string;
    correct: string;
    successTitle: string;
    queuedTitle: string;
    queuedDesc: string;
    newPayment: string;
    changeStudent: string;
  };
  reminders: {
    title: string;
    subtitle: string;
    allTab: string;
    pendingTab: string;
    openWhatsApp: string;
    markReminded: string;
    remindedOn: string;
    emptyTitle: string;
    emptyDesc: string;
    emailBtn: string;
    smsBtn: string;
    defaultTemplate: string;
  };
  reports: {
    title: string;
    subtitle: string;
    from: string;
    to: string;
    totalPeriod: string;
    byMethod: string;
    byDay: string;
    byClass: string;
    paymentsCount: string;
  };
  settings: {
    title: string;
    subtitle: string;
    schoolInfo: string;
    localization: string;
    paymentMethodsTitle: string;
    paymentProvidersNotice: string;
    reminderTemplate: string;
    staffTitle: string;
    periodsTitle: string;
    auditTitle: string;
    complianceTitle: string;
    complianceDesc: string;
    downloadExport: string;
    timezone: string;
    dateFormat: string;
    numberFormat: string;
    dialCode: string;
    periodType: string;
    connected: string;
    notConnected: string;
    manualMode: string;
  };
  subscription: {
    title: string;
    subtitle: string;
    currentStatus: string;
    monthlyRate: string;
    dueDate: string;
    daysLeft: string;
    graceDaysLeft: string;
    plansTitle: string;
    monthly: string;
    annual: string;
    invoicesTitle: string;
    noInvoices: string;
    renewInstructionsTitle: string;
    renewInstructionsBody: string;
  };
  receipt: {
    title: string;
    number: string;
    date: string;
    student: string;
    matricule: string;
    classLabel: string;
    parent: string;
    phone: string;
    amountPaid: string;
    method: string;
    reference: string;
    remainingAfter: string;
    cashier: string;
    stampLine: string;
    footer: string;
    thankYou: string;
  };
  admin: {
    title: string;
    subtitle: string;
    backupBtn: string;
    renewMonth: string;
    suspend: string;
    reactivate: string;
    backupsTitle: string;
    plansSectionTitle: string;
    addPlan: string;
  };
}

export const fr: Translations = {
  appName: 'École Free',
  common: {
    save: 'Enregistrer',
    saving: 'Enregistrement...',
    cancel: 'Annuler',
    delete: 'Supprimer',
    edit: 'Modifier',
    close: 'Fermer',
    back: 'Retour',
    add: 'Ajouter',
    search: 'Rechercher',
    all: 'Tous',
    loading: 'Chargement...',
    logout: 'Déconnexion',
    reset: 'Réinitialiser',
    confirm: 'Confirmer',
    offline: 'Hors ligne',
    sync: 'Synchroniser',
    syncing: 'Synchronisation...',
    language: 'Langue',
    actions: 'Actions',
    active: 'Actif',
    inactive: 'Inactif',
    optional: 'optionnel',
    seeAll: 'Tout voir',
    more: 'Plus',
    yes: 'Oui',
    no: 'Non',
    exportJson: 'Export JSON',
    exportExcel: 'Export Excel',
    exportPdf: 'Export PDF',
    anonymize: 'Anonymiser',
  },
  nav: {
    dashboard: 'Tableau de bord',
    quickPayment: 'Encaisser',
    students: 'Élèves',
    reminders: 'Relances',
    classes: 'Classes & frais',
    reports: 'Rapports',
    subscription: 'Abonnement',
    settings: 'Paramètres',
    adminSchools: 'Établissements',
    homeShort: 'Accueil',
  },
  roles: {
    director: 'Directeur',
    secretary: 'Secrétaire / Comptable',
    superadmin: 'Admin École Free',
  },
  auth: {
    heroTitle: 'Pilotez la scolarité de votre établissement, partout dans le monde.',
    heroBody: 'Multi-langues, multi-devises et pensé pour les connexions lentes : encaissez directement, délivrez un reçu PDF et relancez dans la langue de chaque parent.',
    heroTag1: '1 mois d’essai gratuit',
    heroTag2: 'Isolation multi-établissements',
    heroTag3: 'FR · EN · ES · AR · PT',
    heroFootnote: 'Chaque établissement encaisse directement les paiements. La plateforme enregistre les transactions et ne retient aucun fonds.',
    loginTitle: 'Connexion à votre espace',
    registerTitle: 'Inscrire votre établissement',
    adminSetupTitle: 'Configuration administrateur',
    loginSubtitle: 'Accédez à votre espace avec votre téléphone ou e-mail.',
    registerSubtitle: 'Espace isolé, devise locale ISO 4217 et essai gratuit d’un mois.',
    adminSetupSubtitle: 'Définissez une seule fois le mot de passe administrateur de la plateforme.',
    tabLogin: 'Se connecter',
    tabRegister: 'Créer un espace',
    identifierLabel: 'Téléphone ou e-mail',
    identifierPlaceholder: 'Ex. +23566203040 ou direction@ecole.org',
    passwordLabel: 'Mot de passe',
    submitLogin: 'Entrer dans mon espace',
    submitRegister: 'Ouvrir mon espace (1 mois gratuit)',
    schoolName: 'Nom de l’établissement',
    country: 'Pays',
    region: 'Région / Province',
    city: 'Ville',
    address: 'Adresse',
    currency: 'Devise (ISO 4217)',
    institutionType: 'Type d’établissement',
    sector: 'Secteur',
    schoolPhone: 'Téléphone de l’établissement',
    logoOptional: 'Logo (optionnel)',
    directorName: 'Nom du responsable',
    presetClassesHint: 'Pré-remplir 4 classes types avec un échéancier modifiable pour démarrer plus vite.',
    firstRunAdminLink: 'Premier lancement : configurer le compte administrateur École Free',
  },
  institutionTypes: {
    preschool: 'École maternelle',
    primary: 'École primaire',
    middle_school: 'Collège',
    high_school: 'Lycée',
    university: 'Université',
    institute: 'Institut',
    training_center: 'Centre de formation',
  },
  sectors: {
    private: 'Privé',
    public: 'Public',
  },
  periodTypes: {
    annual: 'Annuel',
    semester: 'Semestriel',
    trimester: 'Trimestriel',
    monthly: 'Mensuel',
    custom: 'Personnalisé',
  },
  feeCategories: {
    tuition: 'Scolarité',
    registration: 'Inscription',
    ancillary: 'Frais annexes',
  },
  paymentMethods: {
    cash: 'Espèces',
    bank_transfer: 'Virement bancaire',
    card: 'Carte bancaire',
    wallet: 'Portefeuille électronique',
    airtel_money: 'Airtel Money',
    moov_money: 'Moov Money',
    orange_money: 'Orange Money',
    mtn_momo: 'MTN MoMo',
    wave: 'Wave',
    mpesa: 'M-Pesa',
    other_local: 'Autre moyen local',
  },
  paymentStates: {
    paid: 'Soldé',
    partial: 'Partiel',
    overdue: 'En retard',
    unpaid: 'Non payé',
  },
  subscriptionStatuses: {
    trial: 'Essai gratuit',
    active: 'Actif',
    readonly: 'Lecture seule',
    suspended: 'Suspendu',
  },
  dashboard: {
    title: 'Tableau de bord',
    collectCta: 'Encaisser un paiement',
    totalCollected: 'Total encaissé',
    totalExpected: 'Total attendu',
    remaining: 'Reste',
    collectionRate: 'Recouvrement',
    overdueStudents: 'Élèves en retard',
    overdueAmount: 'Échu',
    studentsPaid: 'soldé(s)',
    activeStudents: 'élève(s) actif(s)',
    classesCount: 'classe(s)',
    recentPayments: 'Derniers paiements',
    byMethod: 'Par mode de paiement',
    emptyPaymentsTitle: 'Aucun paiement enregistré',
    emptyPaymentsDesc: 'Ajoutez vos élèves puis enregistrez votre premier encaissement pour suivre vos totaux ici.',
    offlinePending: 'paiement(s) en attente hors ligne.',
    remindLate: 'Relancer retards',
    viewStudents: 'Voir les élèves',
    reportsShort: 'Rapports & exports',
    readonlyBanner: 'Abonnement expiré : accès en lecture seule. Renouvelez votre plan pour reprendre les saisies.',
  },
  students: {
    title: 'Élèves / Étudiants',
    subtitle: 'Regroupement fratrie automatique par téléphone parent au format E.164.',
    importBtn: 'Importer Excel / CSV',
    addBtn: 'Ajouter un élève',
    searchPlaceholder: 'Rechercher nom, matricule, parent ou téléphone...',
    allClasses: 'Toutes les classes',
    allStatuses: 'Tous les statuts',
    collect: 'Encaisser',
    detail: 'Fiche',
    siblings: 'Autres enfants du même parent',
    familyRemaining: 'Total famille restant',
    preferredLocale: 'Langue du parent',
    studentName: 'Élève',
    classLabel: 'Classe',
    parentLabel: 'Parent / Téléphone',
    statusLabel: 'Statut',
    paidLabel: 'Payé',
    remainingLabel: 'Reste à payer',
    emptyTitle: 'Aucun élève trouvé',
    emptyDesc: 'Ajoutez des élèves manuellement ou importez un fichier Excel/CSV.',
    installmentsTitle: 'Échéancier',
    historyTitle: 'Historique des paiements',
    discountLabel: 'Remise ou bourse',
    discountReason: 'Motif de la remise / bourse',
    cancelPayment: 'Annuler',
    cancelReasonPrompt: 'Motif obligatoire d’annulation',
    receiptPdf: 'Reçu PDF',
    sendWhatsApp: 'WhatsApp',
    anonymizeConfirm: 'Anonymiser les données personnelles de cet élève tout en conservant les totaux comptables ?',
  },
  classes: {
    title: 'Classes, tranches et frais',
    subtitle: 'Personnalisez les frais de scolarité, d’inscription, annexes et échéanciers.',
    newClass: 'Nouvelle classe',
    perYear: 'par période',
    installments: 'Échéancier des tranches',
    addInstallment: 'Ajouter une tranche',
    extraFeesTitle: 'Frais d’inscription et frais annexes',
    addFeeItem: 'Ajouter un frais',
  },
  quickPay: {
    title: 'Saisie rapide',
    subtitle: 'Enregistrez un encaissement et partagez le reçu PDF dans la langue du parent.',
    searchPlaceholder: 'Tapez le nom, matricule ou téléphone parent...',
    amountLabel: 'Montant encaissé',
    methodLabel: 'Mode de paiement',
    dateLabel: 'Date du paiement',
    referenceLabel: 'Référence',
    noteLabel: 'Note interne',
    categoryLabel: 'Catégorie',
    payAll: 'Tout solder',
    submit: 'Valider le paiement',
    overpayWarning: 'Ce montant dépasse le reste à payer. Confirmez-vous cet excédent ?',
    confirmOverpay: 'Confirmer malgré tout',
    correct: 'Corriger',
    successTitle: 'Paiement enregistré',
    queuedTitle: 'Mis en attente hors ligne',
    queuedDesc: 'Aucune connexion réseau : le paiement sera synchronisé automatiquement dès le retour du réseau.',
    newPayment: 'Nouveau paiement',
    changeStudent: 'Changer',
  },
  reminders: {
    title: 'Relances',
    subtitle: 'Élèves avec une tranche échue non soldée. Messages rédigés dans la langue du parent.',
    allTab: 'Tous',
    pendingTab: 'À relancer',
    openWhatsApp: 'WhatsApp',
    markReminded: 'Marquer relancé',
    remindedOn: 'Relancé le',
    emptyTitle: 'Aucun élève en retard',
    emptyDesc: 'Toutes les tranches échues sont soldées.',
    emailBtn: 'E-mail',
    smsBtn: 'SMS',
    defaultTemplate: 'Bonjour {{parent}}, nous vous rappelons aimablement que la scolarité de {{eleve}} ({{classe}}) à {{ecole}} présente un reste à payer de {{reste}} ({{tranches}}). Merci de régulariser dès que possible.',
  },
  reports: {
    title: 'Rapports',
    subtitle: 'Encaissements par jour, par classe et par mode de paiement.',
    from: 'Du',
    to: 'Au',
    totalPeriod: 'Total encaissé sur la période',
    byMethod: 'Par mode de paiement',
    byDay: 'Encaissements par jour',
    byClass: 'Recouvrement par classe',
    paymentsCount: 'paiement(s)',
  },
  settings: {
    title: 'Paramètres',
    subtitle: 'Configuration internationale, paiements, personnel, périodes scolaires et conformité.',
    schoolInfo: 'Informations de l’établissement',
    localization: 'Pays, devise et formats',
    paymentMethodsTitle: 'Moyens de paiement & prestataires',
    paymentProvidersNotice: 'L’établissement encaisse directement les paiements. Les passerelles en ligne ci-dessous sont des connecteurs extensibles non connectés en production tant que vos clés ne sont pas configurées.',
    reminderTemplate: 'Modèle de message de relance',
    staffTitle: 'Comptes du personnel',
    periodsTitle: 'Périodes / années scolaires',
    auditTitle: 'Journal d’activité',
    complianceTitle: 'Confidentialité & portabilité des données',
    complianceDesc: 'Exportez l’intégralité des données de votre établissement au format JSON (portabilité / RGPD selon juridiction).',
    downloadExport: 'Exporter les données (.json)',
    timezone: 'Fuseau horaire',
    dateFormat: 'Format des dates',
    numberFormat: 'Format des nombres',
    dialCode: 'Indicatif téléphonique',
    periodType: 'Découpage scolaire',
    connected: 'Connecté',
    notConnected: 'Non connecté',
    manualMode: 'Saisie directe',
  },
  subscription: {
    title: 'Abonnement',
    subtitle: 'Essai gratuit, plans multi-marchés et historique des factures.',
    currentStatus: 'Statut actuel',
    monthlyRate: 'Tarif',
    dueDate: 'Échéance',
    daysLeft: 'Jours restants',
    graceDaysLeft: 'Délai lecture seule restant',
    plansTitle: 'Plans tarifaires disponibles',
    monthly: 'Mensuel',
    annual: 'Annuel',
    invoicesTitle: 'Historique des factures',
    noInvoices: 'Aucune facture enregistrée pour le moment.',
    renewInstructionsTitle: 'Renouvellement',
    renewInstructionsBody: 'Le renouvellement est validé après réception du règlement par votre représentant local ou virement.',
  },
  receipt: {
    title: 'REÇU DE PAIEMENT DE SCOLARITÉ',
    number: 'N°',
    date: 'Date',
    student: 'Élève',
    matricule: 'Matricule',
    classLabel: 'Classe',
    parent: 'Parent / Tuteur',
    phone: 'Téléphone',
    amountPaid: 'MONTANT ENCAISSÉ',
    method: 'Mode de paiement',
    reference: 'Référence',
    remainingAfter: 'Reste à payer',
    cashier: 'Enregistré par',
    stampLine: 'Cachet et signature de l’établissement :',
    footer: 'Généré par École Free — Document officiel de caisse',
    thankYou: 'Merci pour votre confiance.',
  },
  admin: {
    title: 'Administration École Free',
    subtitle: 'Gestion internationale des établissements, plans tarifaires et sauvegardes (sans accès aux données élèves).',
    backupBtn: 'Sauvegarder la base',
    renewMonth: '+30 jours',
    suspend: 'Suspendre',
    reactivate: 'Réactiver',
    backupsTitle: 'Sauvegardes automatiques',
    plansSectionTitle: 'Plans tarifaires par marché',
    addPlan: 'Nouveau plan',
  },
};

export const en: Translations = {
  ...fr,
  common: {
    save: 'Save',
    saving: 'Saving...',
    cancel: 'Cancel',
    delete: 'Delete',
    edit: 'Edit',
    close: 'Close',
    back: 'Back',
    add: 'Add',
    search: 'Search',
    all: 'All',
    loading: 'Loading...',
    logout: 'Sign out',
    reset: 'Reset',
    confirm: 'Confirm',
    offline: 'Offline',
    sync: 'Sync',
    syncing: 'Syncing...',
    language: 'Language',
    actions: 'Actions',
    active: 'Active',
    inactive: 'Inactive',
    optional: 'optional',
    seeAll: 'View all',
    more: 'More',
    yes: 'Yes',
    no: 'No',
    exportJson: 'Export JSON',
    exportExcel: 'Export Excel',
    exportPdf: 'Export PDF',
    anonymize: 'Anonymize',
  },
  nav: {
    dashboard: 'Dashboard',
    quickPayment: 'Collect',
    students: 'Students',
    reminders: 'Reminders',
    classes: 'Classes & fees',
    reports: 'Reports',
    subscription: 'Subscription',
    settings: 'Settings',
    adminSchools: 'Institutions',
    homeShort: 'Home',
  },
  roles: {
    director: 'Director',
    secretary: 'Secretary / Bursar',
    superadmin: 'École Free Admin',
  },
  auth: {
    heroTitle: 'Manage tuition and school finances anywhere in the world.',
    heroBody: 'Multilingual, multi-currency, and built for low-bandwidth networks: record direct payments, issue PDF receipts, and remind parents in their preferred language.',
    heroTag1: '1-month free trial',
    heroTag2: 'Strict tenant isolation',
    heroTag3: 'FR · EN · ES · AR · PT',
    heroFootnote: 'Institutions collect fees directly. École Free only records transactions and never holds parent funds.',
    loginTitle: 'Sign in to your workspace',
    registerTitle: 'Register your institution',
    adminSetupTitle: 'Administrator setup',
    loginSubtitle: 'Access your workspace with your phone number or email.',
    registerSubtitle: 'Isolated workspace, local ISO 4217 currency, and 1-month free trial.',
    adminSetupSubtitle: 'Set the platform administrator password once.',
    tabLogin: 'Sign in',
    tabRegister: 'Create workspace',
    identifierLabel: 'Phone or email',
    identifierPlaceholder: 'e.g. +15551234567 or admin@school.edu',
    passwordLabel: 'Password',
    submitLogin: 'Enter workspace',
    submitRegister: 'Start free trial (1 month)',
    schoolName: 'Institution name',
    country: 'Country',
    region: 'Region / State',
    city: 'City',
    address: 'Address',
    currency: 'Currency (ISO 4217)',
    institutionType: 'Institution type',
    sector: 'Sector',
    schoolPhone: 'Institution phone',
    logoOptional: 'Logo (optional)',
    directorName: 'Director full name',
    presetClassesHint: 'Pre-fill 4 sample classes with editable installments to start faster.',
    firstRunAdminLink: 'First run: configure the École Free administrator account',
  },
  institutionTypes: {
    preschool: 'Preschool',
    primary: 'Primary school',
    middle_school: 'Middle school',
    high_school: 'High school',
    university: 'University',
    institute: 'Institute',
    training_center: 'Training center',
  },
  sectors: { private: 'Private', public: 'Public' },
  periodTypes: { annual: 'Annual', semester: 'Semester', trimester: 'Trimester', monthly: 'Monthly', custom: 'Custom' },
  feeCategories: { tuition: 'Tuition', registration: 'Registration', ancillary: 'Ancillary fees' },
  paymentMethods: {
    cash: 'Cash',
    bank_transfer: 'Bank transfer',
    card: 'Bank card',
    wallet: 'Digital wallet',
    airtel_money: 'Airtel Money',
    moov_money: 'Moov Money',
    orange_money: 'Orange Money',
    mtn_momo: 'MTN MoMo',
    wave: 'Wave',
    mpesa: 'M-Pesa',
    other_local: 'Other local method',
  },
  paymentStates: { paid: 'Paid', partial: 'Partial', overdue: 'Overdue', unpaid: 'Unpaid' },
  subscriptionStatuses: { trial: 'Free trial', active: 'Active', readonly: 'Read-only', suspended: 'Suspended' },
  dashboard: {
    title: 'Dashboard',
    collectCta: 'Record payment',
    totalCollected: 'Total collected',
    totalExpected: 'Total expected',
    remaining: 'Balance',
    collectionRate: 'Collection rate',
    overdueStudents: 'Overdue students',
    overdueAmount: 'Due',
    studentsPaid: 'paid',
    activeStudents: 'active student(s)',
    classesCount: 'class(es)',
    recentPayments: 'Recent payments',
    byMethod: 'By payment method',
    emptyPaymentsTitle: 'No payments recorded yet',
    emptyPaymentsDesc: 'Add students and record your first payment to track totals here.',
    offlinePending: 'payment(s) queued offline.',
    remindLate: 'Send reminders',
    viewStudents: 'View students',
    reportsShort: 'Reports & exports',
    readonlyBanner: 'Subscription expired: read-only access. Renew your plan to resume recording.',
  },
  students: {
    title: 'Students',
    subtitle: 'Automatic sibling grouping by E.164 parent phone number.',
    importBtn: 'Import Excel / CSV',
    addBtn: 'Add student',
    searchPlaceholder: 'Search name, ID, parent or phone...',
    allClasses: 'All classes',
    allStatuses: 'All statuses',
    collect: 'Collect',
    detail: 'Profile',
    siblings: 'Siblings under the same parent',
    familyRemaining: 'Family balance due',
    preferredLocale: 'Parent language',
    studentName: 'Student',
    classLabel: 'Class',
    parentLabel: 'Parent / Phone',
    statusLabel: 'Status',
    paidLabel: 'Paid',
    remainingLabel: 'Remaining',
    emptyTitle: 'No students found',
    emptyDesc: 'Add students individually or import an Excel/CSV sheet.',
    installmentsTitle: 'Installments',
    historyTitle: 'Payment history',
    discountLabel: 'Discount or scholarship',
    discountReason: 'Reason for discount / scholarship',
    cancelPayment: 'Void',
    cancelReasonPrompt: 'Required void reason',
    receiptPdf: 'PDF Receipt',
    sendWhatsApp: 'WhatsApp',
    anonymizeConfirm: 'Anonymize this student personal data while preserving financial totals?',
  },
  classes: {
    title: 'Classes, schedules & fees',
    subtitle: 'Customize tuition, registration fees, ancillary fees, and due dates.',
    newClass: 'New class',
    perYear: 'per period',
    installments: 'Installment schedule',
    addInstallment: 'Add installment',
    extraFeesTitle: 'Registration & ancillary fees',
    addFeeItem: 'Add fee item',
  },
  quickPay: {
    title: 'Quick payment',
    subtitle: 'Record a payment and share a PDF receipt in the parent language.',
    searchPlaceholder: 'Type name, ID, or parent phone...',
    amountLabel: 'Amount received',
    methodLabel: 'Payment method',
    dateLabel: 'Payment date',
    referenceLabel: 'Reference',
    noteLabel: 'Internal note',
    categoryLabel: 'Category',
    payAll: 'Pay full balance',
    submit: 'Confirm payment',
    overpayWarning: 'This amount exceeds the remaining balance. Confirm overpayment?',
    confirmOverpay: 'Confirm anyway',
    correct: 'Edit',
    successTitle: 'Payment recorded',
    queuedTitle: 'Saved offline',
    queuedDesc: 'No connection detected: this payment will sync automatically once back online.',
    newPayment: 'New payment',
    changeStudent: 'Change',
  },
  reminders: {
    title: 'Reminders',
    subtitle: 'Students with past-due installments. Messages are written in the parent language.',
    allTab: 'All',
    pendingTab: 'Pending',
    openWhatsApp: 'WhatsApp',
    markReminded: 'Mark reminded',
    remindedOn: 'Reminded on',
    emptyTitle: 'No overdue students',
    emptyDesc: 'All due installments are settled.',
    emailBtn: 'Email',
    smsBtn: 'SMS',
    defaultTemplate: 'Hello {{parent}}, this is a friendly reminder that tuition for {{eleve}} ({{classe}}) at {{ecole}} has an overdue balance of {{reste}} ({{tranches}}). Thank you for settling when convenient.',
  },
  reports: {
    title: 'Reports',
    subtitle: 'Collections by day, class, and payment method.',
    from: 'From',
    to: 'To',
    totalPeriod: 'Total collected in period',
    byMethod: 'By payment method',
    byDay: 'Daily collections',
    byClass: 'Collection by class',
    paymentsCount: 'payment(s)',
  },
  settings: {
    title: 'Settings',
    subtitle: 'Localization, payment adapters, staff, academic periods, and data portability.',
    schoolInfo: 'Institution profile',
    localization: 'Country, currency & formats',
    paymentMethodsTitle: 'Payment methods & providers',
    paymentProvidersNotice: 'Institutions collect payments directly. Online gateway adapters listed below are extensible connectors and are NOT connected until live credentials are configured.',
    reminderTemplate: 'Reminder message template',
    staffTitle: 'Staff accounts',
    periodsTitle: 'Academic years / periods',
    auditTitle: 'Audit log',
    complianceTitle: 'Privacy & data portability',
    complianceDesc: 'Export your complete institution dataset in JSON format for compliance or portability.',
    downloadExport: 'Export data (.json)',
    timezone: 'Timezone',
    dateFormat: 'Date format',
    numberFormat: 'Number format',
    dialCode: 'Dial code',
    periodType: 'Billing period model',
    connected: 'Connected',
    notConnected: 'Not connected',
    manualMode: 'Manual record',
  },
  subscription: {
    title: 'Subscription',
    subtitle: 'Free trial, market-specific plans, and invoice history.',
    currentStatus: 'Current status',
    monthlyRate: 'Price',
    dueDate: 'Due date',
    daysLeft: 'Days remaining',
    graceDaysLeft: 'Read-only grace days left',
    plansTitle: 'Available pricing plans',
    monthly: 'Monthly',
    annual: 'Annual',
    invoicesTitle: 'Invoice history',
    noInvoices: 'No invoices yet.',
    renewInstructionsTitle: 'Renewal',
    renewInstructionsBody: 'Renewals are activated once payment is confirmed by your regional representative or bank transfer.',
  },
  receipt: {
    title: 'TUITION PAYMENT RECEIPT',
    number: 'No.',
    date: 'Date',
    student: 'Student',
    matricule: 'Student ID',
    classLabel: 'Class',
    parent: 'Parent / Guardian',
    phone: 'Phone',
    amountPaid: 'AMOUNT RECEIVED',
    method: 'Payment method',
    reference: 'Reference',
    remainingAfter: 'Balance remaining',
    cashier: 'Recorded by',
    stampLine: 'Official stamp & signature:',
    footer: 'Generated by École Free — Official cash ledger receipt',
    thankYou: 'Thank you for your trust.',
  },
  admin: {
    title: 'École Free Administration',
    subtitle: 'Global institution management, pricing plans, and backups (no student PII exposed).',
    backupBtn: 'Back up database',
    renewMonth: '+30 days',
    suspend: 'Suspend',
    reactivate: 'Reactivate',
    backupsTitle: 'Automated backups',
    plansSectionTitle: 'Regional pricing plans',
    addPlan: 'New plan',
  },
};

export const es: Translations = {
  ...en,
  common: {
    ...en.common,
    save: 'Guardar',
    saving: 'Guardando...',
    cancel: 'Cancelar',
    delete: 'Eliminar',
    edit: 'Editar',
    close: 'Cerrar',
    back: 'Volver',
    add: 'Añadir',
    search: 'Buscar',
    all: 'Todos',
    loading: 'Cargando...',
    logout: 'Cerrar sesión',
    reset: 'Restablecer',
    confirm: 'Confirmar',
    offline: 'Sin conexión',
    sync: 'Sincronizar',
    syncing: 'Sincronizando...',
    language: 'Idioma',
    actions: 'Acciones',
    active: 'Activo',
    inactive: 'Inactivo',
    optional: 'opcional',
    seeAll: 'Ver todo',
    more: 'Más',
    anonymize: 'Anonimizar',
  },
  nav: {
    dashboard: 'Panel',
    quickPayment: 'Cobrar',
    students: 'Estudiantes',
    reminders: 'Recordatorios',
    classes: 'Clases y cuotas',
    reports: 'Informes',
    subscription: 'Suscripción',
    settings: 'Ajustes',
    adminSchools: 'Instituciones',
    homeShort: 'Inicio',
  },
  roles: { director: 'Director', secretary: 'Secretaría / Tesorería', superadmin: 'Admin École Free' },
  auth: {
    ...en.auth,
    heroTitle: 'Gestione matrículas y colegiaturas desde cualquier país.',
    heroBody: 'Multilingüe, multidivisa y ligero para redes lentas: registre pagos directos, genere recibos PDF y envíe recordatorios en el idioma de cada familia.',
    loginTitle: 'Iniciar sesión',
    registerTitle: 'Registrar institución',
    tabLogin: 'Entrar',
    tabRegister: 'Crear espacio',
    submitLogin: 'Entrar al espacio',
    submitRegister: 'Abrir espacio (1 mes gratis)',
    schoolName: 'Nombre de la institución',
    country: 'País',
    region: 'Región / Provincia',
    city: 'Ciudad',
    address: 'Dirección',
    currency: 'Moneda (ISO 4217)',
    institutionType: 'Tipo de institución',
    sector: 'Sector',
  },
  institutionTypes: {
    preschool: 'Preescolar',
    primary: 'Primaria',
    middle_school: 'Secundaria',
    high_school: 'Bachillerato',
    university: 'Universidad',
    institute: 'Instituto',
    training_center: 'Centro de formación',
  },
  sectors: { private: 'Privado', public: 'Público' },
  periodTypes: { annual: 'Anual', semester: 'Semestral', trimester: 'Trimestral', monthly: 'Mensual', custom: 'Personalizado' },
  feeCategories: { tuition: 'Colegiatura', registration: 'Inscripción', ancillary: 'Cargos adicionales' },
  paymentMethods: {
    ...en.paymentMethods,
    cash: 'Efectivo',
    bank_transfer: 'Transferencia bancaria',
    card: 'Tarjeta bancaria',
    wallet: 'Billetera electrónica',
    other_local: 'Otro medio local',
  },
  paymentStates: { paid: 'Pagado', partial: 'Parcial', overdue: 'Atrasado', unpaid: 'Pendiente' },
  subscriptionStatuses: { trial: 'Prueba gratuita', active: 'Activa', readonly: 'Solo lectura', suspended: 'Suspendida' },
  reminders: {
    ...en.reminders,
    title: 'Recordatorios',
    markReminded: 'Marcar enviado',
    remindedOn: 'Recordado el',
    defaultTemplate: 'Hola {{parent}}, le recordamos amablemente que la cuota de {{eleve}} ({{classe}}) en {{ecole}} tiene un saldo vencido de {{reste}} ({{tranches}}). Gracias por regularizar.',
  },
  receipt: {
    ...en.receipt,
    title: 'RECIBO DE PAGO ESCOLAR',
    amountPaid: 'IMPORTE RECIBIDO',
    remainingAfter: 'Saldo pendiente',
    thankYou: 'Gracias por su confianza.',
  },
};

export const pt: Translations = {
  ...en,
  common: {
    ...en.common,
    save: 'Salvar',
    saving: 'Salvando...',
    cancel: 'Cancelar',
    delete: 'Excluir',
    edit: 'Editar',
    close: 'Fechar',
    back: 'Voltar',
    add: 'Adicionar',
    search: 'Pesquisar',
    all: 'Todos',
    loading: 'Carregando...',
    logout: 'Sair',
    reset: 'Redefinir',
    confirm: 'Confirmar',
    offline: 'Sem conexão',
    sync: 'Sincronizar',
    syncing: 'Sincronizando...',
    language: 'Idioma',
    actions: 'Ações',
    active: 'Ativo',
    inactive: 'Inativo',
    optional: 'opcional',
    seeAll: 'Ver tudo',
    more: 'Mais',
    anonymize: 'Anonimizar',
  },
  nav: {
    dashboard: 'Painel',
    quickPayment: 'Receber',
    students: 'Alunos',
    reminders: 'Cobranças',
    classes: 'Turmas e taxas',
    reports: 'Relatórios',
    subscription: 'Assinatura',
    settings: 'Configurações',
    adminSchools: 'Instituições',
    homeShort: 'Início',
  },
  roles: { director: 'Diretor', secretary: 'Secretaria / Financeiro', superadmin: 'Admin École Free' },
  auth: {
    ...en.auth,
    heroTitle: 'Gerencie mensalidades escolares em qualquer país.',
    heroBody: 'Multilíngue, multimoeda e leve para conexões lentas: registre pagamentos diretos, gere recibos PDF e lembre os pais no idioma preferido.',
    loginTitle: 'Entrar na conta',
    registerTitle: 'Cadastrar instituição',
    tabLogin: 'Entrar',
    tabRegister: 'Criar espaço',
    submitLogin: 'Acessar painel',
    submitRegister: 'Abrir espaço (1 mês grátis)',
    schoolName: 'Nome da instituição',
    country: 'País',
    region: 'Estado / Região',
    city: 'Cidade',
    address: 'Endereço',
    currency: 'Moeda (ISO 4217)',
    institutionType: 'Tipo de instituição',
    sector: 'Setor',
  },
  institutionTypes: {
    preschool: 'Educação infantil',
    primary: 'Ensino fundamental I',
    middle_school: 'Ensino fundamental II',
    high_school: 'Ensino médio',
    university: 'Universidade',
    institute: 'Instituto',
    training_center: 'Centro de formação',
  },
  sectors: { private: 'Privado', public: 'Público' },
  periodTypes: { annual: 'Anual', semester: 'Semestral', trimester: 'Trimestral', monthly: 'Mensal', custom: 'Personalizado' },
  feeCategories: { tuition: 'Mensalidade', registration: 'Matrícula', ancillary: 'Taxas extras' },
  paymentMethods: {
    ...en.paymentMethods,
    cash: 'Dinheiro',
    bank_transfer: 'Transferência bancária',
    card: 'Cartão',
    wallet: 'Carteira digital',
    other_local: 'Outro meio local',
  },
  paymentStates: { paid: 'Pago', partial: 'Parcial', overdue: 'Em atraso', unpaid: 'Em aberto' },
  subscriptionStatuses: { trial: 'Teste grátis', active: 'Ativa', readonly: 'Somente leitura', suspended: 'Suspensa' },
  reminders: {
    ...en.reminders,
    title: 'Lembretes',
    markReminded: 'Marcar enviado',
    remindedOn: 'Lembrado em',
    defaultTemplate: 'Olá {{parent}}, lembramos gentilmente que a mensalidade de {{eleve}} ({{classe}}) em {{ecole}} possui saldo em atraso de {{reste}} ({{tranches}}). Obrigado pela atenção.',
  },
  receipt: {
    ...en.receipt,
    title: 'RECIBO DE PAGAMENTO ESCOLAR',
    amountPaid: 'VALOR RECEBIDO',
    remainingAfter: 'Saldo restante',
    thankYou: 'Obrigado pela confiança.',
  },
};

export const ar: Translations = {
  ...en,
  common: {
    ...en.common,
    save: 'حفظ',
    saving: 'جارٍ الحفظ...',
    cancel: 'إلغاء',
    delete: 'حذف',
    edit: 'تعديل',
    close: 'إغلاق',
    back: 'رجوع',
    add: 'إضافة',
    search: 'بحث',
    all: 'الكل',
    loading: 'جارٍ التحميل...',
    logout: 'تسجيل الخروج',
    reset: 'إعادة ضبط',
    confirm: 'تأكيد',
    offline: 'غير متصل',
    sync: 'مزامنة',
    syncing: 'جارٍ المزامنة...',
    language: 'اللغة',
    actions: 'إجراءات',
    active: 'نشط',
    inactive: 'غير نشط',
    optional: 'اختياري',
    seeAll: 'عرض الكل',
    more: 'المزيد',
    anonymize: 'إخفاء الهوية',
  },
  nav: {
    dashboard: 'لوحة التحكم',
    quickPayment: 'تحصيل',
    students: 'الطلاب',
    reminders: 'التذكيرات',
    classes: 'الصفوف والرسوم',
    reports: 'التقارير',
    subscription: 'الاشتراك',
    settings: 'الإعدادات',
    adminSchools: 'المؤسسات',
    homeShort: 'الرئيسية',
  },
  roles: { director: 'مدير', secretary: 'سكرتير / محاسب', superadmin: 'مسؤول École Free' },
  auth: {
    ...en.auth,
    heroTitle: 'إدارة الرسوم الدراسية والمالية للمؤسسات في جميع أنحاء العالم.',
    heroBody: 'متعدد اللغات والعملات وخفيف للاتصالات البطيئة: سجّل المدفوعات المباشرة، وأصدر إيصالات PDF، وذكّر أولياء الأمور بلغتهم المفضلة.',
    loginTitle: 'تسجيل الدخول',
    registerTitle: 'تسجيل مؤسسة تعليمية',
    tabLogin: 'دخول',
    tabRegister: 'إنشاء مساحة',
    identifierLabel: 'الهاتف أو البريد الإلكتروني',
    passwordLabel: 'كلمة المرور',
    submitLogin: 'دخول إلى المساحة',
    submitRegister: 'بدء الفترة التجريبية (شهر مجاني)',
    schoolName: 'اسم المؤسسة',
    country: 'الدولة',
    region: 'المنطقة / الولاية',
    city: 'المدينة',
    address: 'العنوان',
    currency: 'العملة (ISO 4217)',
    institutionType: 'نوع المؤسسة',
    sector: 'القطاع',
  },
  institutionTypes: {
    preschool: 'روضة أطفال',
    primary: 'مدرسة ابتدائية',
    middle_school: 'إعدادية',
    high_school: 'ثانوية',
    university: 'جامعة',
    institute: 'معهد',
    training_center: 'مركز تدريب',
  },
  sectors: { private: 'خاص', public: 'حكومي' },
  periodTypes: { annual: 'سنوي', semester: 'فصلي (نصف سنوي)', trimester: 'ربع سنوي', monthly: 'شهري', custom: 'مخصص' },
  feeCategories: { tuition: 'الرسوم الدراسية', registration: 'التسجيل', ancillary: 'رسوم إضافية' },
  paymentMethods: {
    ...en.paymentMethods,
    cash: 'نقداً',
    bank_transfer: 'تحويل بنكي',
    card: 'بطاقة بنكية',
    wallet: 'محفظة إلكترونية',
    other_local: 'وسيلة محلية أخرى',
  },
  paymentStates: { paid: 'مسدد', partial: 'جزئي', overdue: 'متأخر', unpaid: 'غير مدفوع' },
  subscriptionStatuses: { trial: 'تجربة مجانية', active: 'نشط', readonly: 'قراءة فقط', suspended: 'معلق' },
  dashboard: {
    ...en.dashboard,
    title: 'لوحة التحكم',
    collectCta: 'تسجيل دفعة',
    totalCollected: 'إجمالي المحصّل',
    totalExpected: 'الإجمالي المتوقع',
    remaining: 'المتبقي',
    collectionRate: 'نسبة التحصيل',
    overdueStudents: 'الطلاب المتأخرون',
    overdueAmount: 'المستحق',
    recentPayments: 'أحدث المدفوعات',
    byMethod: 'حسب وسيلة الدفع',
  },
  students: {
    ...en.students,
    title: 'الطلاب',
    importBtn: 'استيراد Excel / CSV',
    addBtn: 'إضافة طالب',
    collect: 'تحصيل',
    detail: 'الملف',
    preferredLocale: 'لغة ولي الأمر',
    remainingLabel: 'المتبقي',
    paidLabel: 'المدفوع',
  },
  reminders: {
    ...en.reminders,
    title: 'التذكيرات',
    markReminded: 'تم التذكير',
    remindedOn: 'تم التذكير في',
    defaultTemplate: 'مرحباً {{parent}}، نود تذكيركم بأن رسوم {{eleve}} ({{classe}}) في {{ecole}} بها رصيد مستحق قدره {{reste}} ({{tranches}}). شكراً لتعاونكم.',
  },
  receipt: {
    ...en.receipt,
    title: 'إيصال دفع الرسوم الدراسية',
    amountPaid: 'المبلغ المستلم',
    remainingAfter: 'الرصيد المتبقي',
    thankYou: 'شكراً لثقتكم.',
  },
};

export const LOCALE_REGISTRY: Record<LocaleCode, Translations> = {
  fr,
  en,
  es,
  ar,
  pt,
};

export function getTranslations(locale: string | null | undefined): Translations {
  return LOCALE_REGISTRY[normalizeLocale(locale)];
}
