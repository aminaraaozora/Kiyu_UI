// Hosting panels pull code but never run `npm install`, so a new dependency would
// silently break the feature that needs it. Install just the missing optional module
// on boot (no lockfile churn, no pruning of the panel's existing tree) and keep going
// if the registry is unreachable.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
const OPTIONAL_RUNTIME = [
    '@napi-rs/canvas'
];
export function ensureDependencies() {
    const missing = OPTIONAL_RUNTIME.filter((name)=>!existsSync(`node_modules/${name}`));
    if (missing.length === 0) return true;
    console.log(`[bootstrap] installing missing dependencies: ${missing.join(', ')}`);
    const result = spawnSync('npm', [
        'install',
        ...missing,
        '--no-save',
        '--include=optional',
        '--no-audit',
        '--no-fund'
    ], {
        stdio: 'inherit',
        timeout: 240_000
    });
    if (result.status !== 0) {
        console.warn('[bootstrap] npm install failed, canvas cards will use the text fallback');
        return false;
    }
    return true;
}
