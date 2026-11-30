import { build } from 'vite';
import config from '../vite.config.js';

// The config is already ESM. Import it directly instead of generating a temporary bundled
// config, which also makes builds work in restricted Windows workspaces.
await build({ ...config, configFile: false });
