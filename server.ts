import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { handleGenerateWorkoutRequest } from './server/workoutGenerator.ts';
import { handleGenerateNutritionRequest } from './server/nutritionGenerator.ts';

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

  app.use('/api', (err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error('API middleware error:', err);
    return res.status(400).json({
      error: 'Requisição inválida ao servidor do Personal IA.',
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
