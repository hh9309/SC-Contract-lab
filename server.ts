import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { runPythonScript } from './serverPythonRunner.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.post('/api/run-python', async (req, res) => {
    try {
      const { code } = req.body as { code?: string };
      if (typeof code !== 'string' || !code.trim()) {
        res.status(400).json({ error: '请提供有效的 Python 代码。' });
        return;
      }
      const result = await runPythonScript(code);
      res.json(result);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Python 执行失败';
      res.status(400).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ContractLab SCM server running at http://0.0.0.0:${PORT}`);
  });
}

startServer();
