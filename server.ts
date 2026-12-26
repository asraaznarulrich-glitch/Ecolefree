/**
 * École Free — Serveur principal (Express + API /backend + Frontend Vite).
 * Port 3000 requis par l'environnement AI Studio.
 */
import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { createApiRouter } from './backend/app.ts';

const PORT = Number.parseInt(process.env.PORT || '3000', 10);
const isProduction = process.env.NODE_ENV === 'production';

// En production, un secret éphémère invaliderait toutes les sessions au redémarrage.
// Refuser le démarrage plutôt que de signer les sessions avec une clé aléatoire non persistante.
if (isProduction && (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 64)) {
  throw new Error('SESSION_SECRET doit être défini avec au moins 64 caractères en production.');
}

async function bootstrap() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '5mb' }));

  // Routes API REST isolées dans /backend/app.ts
  app.use('/api', createApiRouter());

  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api')) {
        res.status(404).json({ error: 'Route API introuvable.' });
        return;
      }
      const indexHtml = path.resolve(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(503).send('Application non compilée. Exécutez npm run build.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`École Free prêt sur http://0.0.0.0:${PORT}`);
  });
}

bootstrap().catch((err) => {
  console.error('Erreur au démarrage du serveur École Free:', err);
  process.exit(1);
});
