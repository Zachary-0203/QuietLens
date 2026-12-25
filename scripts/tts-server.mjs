/**
 * GPT text-to-speech, server side only. Used by the Vite dev server
 * (`/api/tts`) and by scripts/gen-tts.mjs. Every clip is cached into
 * public/tts/<key>.mp3 + manifest.json, so a static build ships the voice
 * without ever exposing the API key.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { TTS, ttsKey } from '../src/speechText.js';

export const TTS_DIR = new URL('../public/tts/', import.meta.url).pathname;

export async function synthesize({ apiKey, voiceId, text }) {
  const v = TTS.voices[voiceId];
  if (!v) throw new Error(`unknown voice "${voiceId}"`);
  const res = await fetch('https://api.openai.com/v1/audio/speech', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: TTS.model,
      voice: v.voice,
      input: text,
      instructions: v.instructions,
      response_format: 'mp3',
    }),
  });
  if (!res.ok) throw new Error(`OpenAI TTS ${res.status}: ${(await res.text()).slice(0, 300)}`);
  return Buffer.from(await res.arrayBuffer());
}

function manifestPath() {
  return join(TTS_DIR, 'manifest.json');
}

export function readManifest() {
  try {
    return JSON.parse(readFileSync(manifestPath(), 'utf8'));
  } catch {
    return { keys: [] };
  }
}

export function clipPath(key) {
  return join(TTS_DIR, `${key}.mp3`);
}

export function saveClip(key, buf) {
  mkdirSync(TTS_DIR, { recursive: true });
  writeFileSync(clipPath(key), buf);
  const m = readManifest();
  if (!m.keys.includes(key)) {
    m.keys.push(key);
    writeFileSync(manifestPath(), JSON.stringify(m));
  }
}

/** Synthesize (or reuse) one clip; returns the mp3 buffer. */
export async function getOrCreateClip({ apiKey, voiceId, text }) {
  const key = ttsKey(voiceId, text);
  const file = clipPath(key);
  if (existsSync(file)) return readFileSync(file);
  if (!apiKey) throw Object.assign(new Error('OPENAI_API_KEY is not set'), { status: 503 });
  const buf = await synthesize({ apiKey, voiceId, text });
  saveClip(key, buf);
  return buf;
}

export function ttsPlugin({ apiKey }) {
  return {
    name: 'quietlens-tts',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url || !req.url.startsWith('/api/tts')) return next();
        const url = new URL(req.url, 'http://localhost');
        if (url.pathname === '/api/tts/health') {
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ ok: true, hasKey: !!apiKey, model: TTS.model }));
          return;
        }
        if (url.pathname !== '/api/tts') return next();
        const voiceId = url.searchParams.get('v') || 'teacher';
        const text = (url.searchParams.get('t') || '').trim();
        if (!TTS.voices[voiceId] || !text || text.length > 400) {
          res.statusCode = 400;
          res.end('bad request');
          return;
        }
        try {
          const buf = await getOrCreateClip({ apiKey, voiceId, text });
          res.setHeader('Content-Type', 'audio/mpeg');
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          res.end(buf);
        } catch (err) {
          server.config.logger.warn(`[tts] ${err.message}`);
          res.statusCode = err.status || 502;
          res.end(err.message);
        }
      });
    },
  };
}
