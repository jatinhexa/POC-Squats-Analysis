import { defineConfig, type Plugin } from 'vite';
import preact from '@preact/preset-vite';
import basicSsl from '@vitejs/plugin-basic-ssl';
import { mkdirSync, writeFileSync } from 'node:fs';
import { basename, resolve } from 'node:path';

/**
 * Dev only: POST /__dev-save?name=<file> writes the request body to dev/output/<file>.
 * Lets test tooling save generated reports (PDF, CSV, zip) to disk. Accepts requests from this
 * computer only (not from phones on the Wi-Fi), sanitises the file name, max 50 MB.
 */
function devSave(): Plugin {
  const dir = resolve(__dirname, 'dev/output');
  return {
    name: 'dev-save',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__dev-save', (req, res) => {
        const ip = req.socket.remoteAddress ?? '';
        if (req.method !== 'POST' || !['::1', '127.0.0.1', '::ffff:127.0.0.1'].includes(ip)) {
          res.statusCode = 403;
          res.end('forbidden');
          return;
        }
        const raw = new URL(req.url ?? '', 'http://localhost').searchParams.get('name') ?? 'file.bin';
        const name = basename(raw).replace(/[^\w.-]/g, '_') || 'file.bin';
        const chunks: Buffer[] = [];
        let size = 0;
        req.on('data', (c: Buffer) => {
          size += c.length;
          if (size > 50e6) req.destroy();
          else chunks.push(c);
        });
        req.on('end', () => {
          mkdirSync(dir, { recursive: true });
          const path = resolve(dir, name);
          writeFileSync(path, Buffer.concat(chunks));
          res.setHeader('content-type', 'application/json');
          res.end(JSON.stringify({ saved: path, bytes: size }));
        });
      });
    },
  };
}

// HTTPS in dev so a phone on the same Wi-Fi can open the camera (https://<laptop-ip>:5173).
// `vite --mode http` serves plain HTTP for laptop-only use (localhost is allowed to use the camera).
export default defineConfig(({ mode }) => ({
  plugins: [preact(), devSave(), ...(mode === 'http' ? [] : [basicSsl()])],
  server: {
    port: 5173,
    // Large test videos and saved outputs: don't watch them (Windows locks files while copying -> EBUSY crash).
    watch: { ignored: ['**/dev/clips/**', '**/dev/output/**'] },
  },
  build: {
    target: 'es2022',
    rollupOptions: {
      // The dev debug page is built too, so it can be opened on the hosted link for testing.
      input: { main: 'index.html', debug: 'dev/debug.html' },
    },
  },
}));
