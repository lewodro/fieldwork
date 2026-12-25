import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

await build({
  absWorkingDir: root,
  entryPoints: ['ui/src/main.jsx'],
  outfile: 'fieldwork-ui.js',
  bundle: true,
  format: 'iife',
  platform: 'browser',
  target: ['es2020', 'chrome100', 'safari15.4', 'firefox100'],
  jsx: 'automatic',
  minify: true,
  legalComments: 'eof',
  charset: 'utf8',
  define: {
    'process.env.NODE_ENV': '"production"'
  },
  banner: {
    js: '/*! Fieldwork UI bundle — built from ui/src with React and Motion. Runtime users need no build step. */'
  }
});
console.log('Built fieldwork-ui.js');
