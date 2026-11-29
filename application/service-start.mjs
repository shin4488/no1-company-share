import { existsSync } from 'node:fs';
import { loadEnvFile } from 'node:process';

// Nitro does not load .env in production and reads PORT rather than NUXT_PORT. Load .env and fall back to NUXT_PORT to keep the existing VPS settings.
if (existsSync('.env')) {
  loadEnvFile('.env');
}
process.env.PORT ||= process.env.NUXT_PORT || '3000';
// Only the reverse proxy on the same host connects to the app, so listen on loopback unless a host is given.
if (!process.env.NITRO_HOST && !process.env.HOST) {
  process.env.NITRO_HOST = '127.0.0.1';
}

await import('./.output/server/index.mjs');
