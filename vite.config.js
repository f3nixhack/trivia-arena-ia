import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, loadEnv } from 'vite';
import tailwindcss from '@tailwindcss/vite';
import { handleApiRequest } from './server/api.js';

const resolvedRoot = fs.realpathSync.native(process.cwd());

/**
 * Middleware de desarrollo local:
 * Permite probar TODO (Frontend + /api/* con Gemini y salas) corriendo un solo `npm run dev`.
 * En producción, Cloudflare Pages usa automáticamente `functions/api/[[route]].js`.
 */
function localApiPlugin() {
  return {
    name: 'trivia-arena-local-api',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url || !req.url.startsWith('/api/')) {
          return next();
        }
        try {
          const fileEnv = loadEnv(server.config.mode, process.cwd(), '');
          const mergedEnv = { ...process.env, ...fileEnv };
          if (!mergedEnv.DEV_ALLOW_MOCK_AUTH && !mergedEnv.TELEGRAM_BOT_TOKEN) {
            mergedEnv.DEV_ALLOW_MOCK_AUTH = 'true';
          }

          const origin = `http://${req.headers.host || 'localhost:5173'}`;
          const fullUrl = new URL(req.url, origin);

          let body;
          if (req.method !== 'GET' && req.method !== 'HEAD') {
            const chunks = [];
            for await (const chunk of req) chunks.push(chunk);
            body = Buffer.concat(chunks);
          }

          const headers = new Headers();
          for (const [k, v] of Object.entries(req.headers)) {
            if (Array.isArray(v)) headers.set(k, v.join(', '));
            else if (typeof v === 'string') headers.set(k, v);
          }

          const webReq = new Request(fullUrl, {
            method: req.method,
            headers,
            body: body && body.length > 0 ? body : undefined,
          });

          const webRes = await handleApiRequest(webReq, mergedEnv);
          res.statusCode = webRes.status;
          webRes.headers.forEach((value, key) => res.setHeader(key, value));
          const resBuffer = Buffer.from(await webRes.arrayBuffer());
          res.end(resBuffer);
        } catch (err) {
          console.error('[Local API Error]', err);
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ ok: false, error: 'Error interno en la API local.' }));
        }
      });
    },
  };
}

export default defineConfig({
  root: resolvedRoot,
  plugins: [tailwindcss(), localApiPlugin()],
  resolve: {
    preserveSymlinks: true,
  },
  server: {
    fs: {
      strict: false,
    },
  },
  build: {
    target: 'es2020',
    minify: 'esbuild',
    rollupOptions: {
      input: {
        main: path.resolve(resolvedRoot, 'index.html'),
        radio: path.resolve(resolvedRoot, 'radio.html'),
      },
    },
  },
});
