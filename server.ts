import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import {
  processRfidAbsensiRequest,
  processRfidManageRequest,
} from './api/_lib/absensiHandler.mjs';
import { processSupabaseDbRequest } from './api/_lib/supabaseHandler.mjs';

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  const port = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === 'production';

  app.use('/api/db/supabase', express.json({ limit: '2mb' }));
  app.use(express.json({ limit: '16kb' }));

  app.all('/api/db/supabase', async (req, res) => {
    try {
      const result = await processSupabaseDbRequest({
        method: req.method,
        body: req.body,
        headers: req.headers,
      });
      res.setHeader('Cache-Control', 'no-store');
      res.status(result.statusCode).json(result.body);
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Internal server error',
      });
    }
  });

  app.all('/api/public/absensi', async (req, res) => {
    try {
      const result = await processRfidAbsensiRequest({
        method: req.method,
        body: req.body,
        headers: req.headers,
      });
      res.status(result.statusCode).json(result.body);
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Internal server error',
      });
    }
  });

  app.all('/api/rfid/manage', async (req, res) => {
    try {
      const result = await processRfidManageRequest({
        method: req.method,
        body: req.body,
        headers: req.headers,
      });
      res.status(result.statusCode).json(result.body);
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Internal server error',
      });
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    // Guard Vite 8's client ws.send() against undefined socket when HMR WS is unavailable behind proxy.
    app.get('/@vite/client', async (_req, res, next) => {
      try {
        const transformed = await vite.transformRequest('/@vite/client');
        if (!transformed?.code) {
          next();
          return;
        }
        const safeCode = transformed.code.replace(
          'ws.send(JSON.stringify(data));',
          'if (ws && ws.readyState === ws.OPEN) ws.send(JSON.stringify(data));'
        );
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.send(safeCode);
      } catch {
        next();
      }
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Not found');
      }
    });
  }

  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${port}`);
  });
}

void startServer();
