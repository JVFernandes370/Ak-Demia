import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { handleGenerateWorkoutRequest } from './server/workoutGenerator.ts';
import { handleGenerateNutritionRequest } from './server/nutritionGenerator.ts';
import { handleRodizioRequest } from './server/rodizioEngine.ts';
import { handleReferralRequest } from './server/referralEngine.ts';
import { handleNotificationRequest } from './server/notificationEngine.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.post('/api/ai/generate-workout', async (req, res) => {
    try {
      const result = await handleGenerateWorkoutRequest(req.headers.authorization, req.body);
      return res.status(result.status).json(result.body);
    } catch (err) {
      console.error('Unhandled /api/ai/generate-workout error:', err);
      return res.status(500).json({
        error: 'Erro interno ao gerar o treino. Tente novamente em instantes.',
      });
    }
  });

  app.post('/api/ai/generate-nutrition', async (req, res) => {
    try {
      const result = await handleGenerateNutritionRequest(req.headers.authorization, req.body);
      return res.status(result.status).json(result.body);
    } catch (err) {
      console.error('Unhandled /api/ai/generate-nutrition error:', err);
      return res.status(500).json({
        error: 'Erro interno ao gerar o plano nutricional. Tente novamente em instantes.',
      });
    }
  });

  app.post('/api/rodizio/:action', async (req, res) => {
    try {
      const result = await handleRodizioRequest(
        req.params.action,
        req.headers.authorization,
        req.body,
      );
      return res.status(result.status).json(result.body);
    } catch (err) {
      console.error('Unhandled /api/rodizio error:', err);
      return res.status(500).json({
        error: 'Erro interno ao processar o Rodízio. Tente novamente em instantes.',
      });
    }
  });

  app.post('/api/referrals/:action', async (req, res) => {
    try {
      const forwardedFor = req.headers['x-forwarded-for'];
      const clientIp = Array.isArray(forwardedFor) ? forwardedFor[0] : forwardedFor || req.ip;
      const result = await handleReferralRequest(
        req.params.action,
        req.headers.authorization,
        req.body,
        clientIp,
      );
      return res.status(result.status).json(result.body);
    } catch (err) {
      console.error('Unhandled /api/referrals error:', err);
      return res.status(500).json({
        error: 'Erro interno ao processar a indicação. Tente novamente em instantes.',
      });
    }
  });

  app.post('/api/notifications/:action', async (req, res) => {
    try {
      const result = await handleNotificationRequest(
        req.params.action,
        req.headers.authorization,
        req.body && typeof req.body === 'object' ? req.body : {},
      );
      return res.status(result.status).json(result.body);
    } catch (err) {
      console.error('Unhandled /api/notifications error:', err);
      return res.status(500).json({
        error: 'Erro interno ao processar notificações. Tente novamente em instantes.',
      });
    }
  });

  app.use('/api', (err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error('API middleware error:', err);
    return res.status(400).json({
      error: 'Requisição inválida ao servidor do ForjaFit.',
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`ForjaFit server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
