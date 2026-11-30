import { preview } from 'vite';
import config from '../vite.config.js';

const server = await preview({ ...config, configFile: false, preview: {
  host: '127.0.0.1', port: Number(process.env.PREVIEW_PORT || 4173),
  proxy: config.server.proxy,
} });
server.printUrls();
