/**
 * École Free — Point d'entrée autonome du serveur backend (déploiement séparé).
 * Usage : PORT=4000 tsx backend/index.ts
 */
import 'dotenv/config';
import express from 'express';
import { createApiRouter } from './app.ts';

const app = express();
const PORT = Number.parseInt(process.env.PORT || '4000', 10);

app.set('trust proxy', 1);
app.use(express.json({ limit: '5mb' }));
app.use('/api', createApiRouter());

app.listen(PORT, '0.0.0.0', () => {
  console.log(`API École Free démarrée sur http://0.0.0.0:${PORT}`);
});
