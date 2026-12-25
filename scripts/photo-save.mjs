/**
 * Dev server endpoint for photo mode (?photo=1): POST /__photo/save?name=<shot>
 * with a PNG body writes it to <workspace>/cover/<shot>.png (default "blockout").
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const COVER_DIR = new URL('../../cover/', import.meta.url).pathname;

export function photoSavePlugin() {
  return {
    name: 'quietlens-photo-save',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = new URL(req.url || '/', 'http://localhost');
        if (url.pathname !== '/__photo/save' || req.method !== 'POST') return next();
        const name = url.searchParams.get('name') || 'blockout';
        res.setHeader('Content-Type', 'application/json');
        if (!/^[\w-]{1,64}$/.test(name)) {
          res.statusCode = 400;
          res.end(JSON.stringify({ ok: false, error: 'bad name' }));
          return;
        }
        const chunks = [];
        req.on('data', (c) => chunks.push(c));
        req.on('end', () => {
          const buf = Buffer.concat(chunks);
          if (buf.length < 24 || buf.readUInt32BE(0) !== 0x89504e47) {
            res.statusCode = 400;
            res.end(JSON.stringify({ ok: false, error: 'not a PNG' }));
            return;
          }
          mkdirSync(COVER_DIR, { recursive: true });
          const path = join(COVER_DIR, `${name}.png`);
          writeFileSync(path, buf);
          const width = buf.readUInt32BE(16);
          const height = buf.readUInt32BE(20);
          server.config.logger.info(`[photo] ${path} ${width}x${height}`);
          res.end(JSON.stringify({ ok: true, path, width, height }));
        });
      });
    },
  };
}
