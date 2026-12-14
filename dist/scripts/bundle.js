import { rm } from 'node:fs/promises';
import { build } from 'esbuild';
// Optional native/telemetry modules: never present on a panel, always guarded by the caller.
const external = [
    'zlib-sync',
    'bufferutil',
    'utf-8-validate',
    'erlpack',
    '@discordjs/opus',
    '@discordjs/voice',
    'pino-pretty',
    'kerberos',
    '@mongodb-js/zstd',
    'snappy',
    'aws4',
    'mongodb-client-encryption',
    '@aws-sdk/credential-providers',
    'bson-ext',
    'cardinal',
    'gifenc',
    'pngjs',
    '@napi-rs/canvas'
];
const requireShim = [
    "import { createRequire as __createRequire } from 'node:module';",
    'const require = __createRequire(import.meta.url);'
].join('\n');
await rm('dist/bundle', {
    recursive: true,
    force: true
});
await build({
    entryPoints: {
        index: 'src/index.ts',
        'deploy-commands': 'scripts/deploy-commands.ts',
        'sync-emojis': 'scripts/sync-emojis.ts'
    },
    outdir: 'dist/bundle',
    outExtension: {
        '.js': '.mjs'
    },
    bundle: true,
    splitting: true,
    chunkNames: 'chunk-[hash]',
    minifyWhitespace: true,
    minifySyntax: true,
    platform: 'node',
    format: 'esm',
    target: 'node22',
    external,
    banner: {
        js: requireShim
    },
    logLevel: 'info'
});
