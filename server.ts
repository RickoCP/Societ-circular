import 'dotenv/config';
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Ensure HMR is disabled in AI Studio dev environment to prevent WebSocket closed errors
process.env.DISABLE_HMR = 'true';

import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { apiRouter } from './src/server/routes.ts';
import { isDemoMode, validateAuthConfig } from './src/server/authMiddleware.ts';
import { initPersistence, checkPersistence } from './src/server/persistence.ts';
import { getCarbonConfigPublic } from './src/carbon/config.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  validateAuthConfig();
  await initPersistence();
  const app = express();
  app.disable('x-powered-by');
  app.use((_req,res,next)=>{res.set('X-Content-Type-Options','nosniff');res.set('Referrer-Policy','no-referrer');if(!isDemoMode()&&process.env.NODE_ENV==='production')res.set('X-Frame-Options','DENY');res.set('Permissions-Policy','camera=(), microphone=(), geolocation=(self)');next();});
  const PORT = Number(process.env.PORT) || 3000;

  // JSON Body Parser
  app.use(express.json({limit:'64kb'}));
  app.get('/api/config', (_req,res)=>{res.set('Cache-Control','no-store').json({demoMode:isDemoMode(),carbon:getCarbonConfigPublic()});});

  // Health check endpoint for Cloud Run and container rollout (Essential for deployment rollout probe)
  app.get('/api/health', async (req, res) => {
    try { const database = await checkPersistence();
    res.status(200).json({
      database,
      status: 'ok',
      system: 'SocieT Circular - TPS 3R Operating System',
      version: '2.4.0',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
    }); } catch {res.status(503).json({status:'unavailable'});}
  });

  // System info endpoint
  app.get('/api/info', (req, res) => {
    res.json({
      name: 'SocieT Circular',
      description: 'TPS 3R Sukamaju Mandiri Waste Management & Circular Economy OS',
      features: ['real-time-map', 'bank-sampah', 'sla-dispatch', 'pwa-ready'],
    });
  });

  // Mount REST API Router before Vite/static middleware
  app.use('/api', apiRouter);
  app.use('/api', (_req,res)=>{res.status(404).json({error:'Endpoint tidak ditemukan'});});
  app.use('/api', (err:unknown, _req:express.Request,res:express.Response,_next:express.NextFunction)=>{res.status(400).json({error:'Permintaan tidak valid'});});

  // Mount Vite middleware in development
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    // In production, serve built dist files
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.resolve(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[SocieT-Circular] Server running at http://0.0.0.0:${PORT}`);
    console.log(`[SocieT-Circular] Health check available at http://0.0.0.0:${PORT}/api/health`);
  });
}

startServer().catch((err) => {
  console.error('[SocieT-Circular] Fatal server start failure:', err);
  process.exit(1);
});
