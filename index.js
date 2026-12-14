// Hosting panels look for index.js at the repo root. Prefer the self-contained bundle
// (no node_modules needed) and fall back to the plain swc build.
import { existsSync } from 'node:fs';
import { ensureDependencies } from './scripts/ensure-deps.mjs';

ensureDependencies();

const bundled = new URL('./dist/bundle/index.mjs', import.meta.url);
if (existsSync(bundled)) await import(bundled.href);
else await import('./dist/src/index.js');
