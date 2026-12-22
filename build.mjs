// Собирает игру в один автономный index.html (код, стили и шрифты внутри).
import { build } from 'esbuild';
import { readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';

export async function run() {
  const r = await build({ entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'iife', target: 'es2021', write: false, outdir: 'out', loader: { '.woff2': 'dataurl' }, legalComments: 'none', charset: 'utf8' });
  const get = (e) => r.outputFiles.find((f) => f.path.endsWith(e)).text;
  const html = readFileSync('src/template.html', 'utf8').replace('/*CSS*/', () => get('.css')).replace('/*JS*/', () => get('.js').replace(/<\/script/gi, '<\\/script'));
  writeFileSync('index.html', html); console.log(`index.html: ${(html.length / 1024).toFixed(0)} КБ`);
}
await run();
if (process.argv.includes('--serve')) createServer(async (_, res) => { try { await run(); } catch (e) { console.error(e.message); } res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }); res.end(readFileSync('index.html')); }).listen(8080, '0.0.0.0', () => console.log('http://localhost:8080'));
