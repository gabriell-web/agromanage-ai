import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
const sharp = createRequire(
  new URL('../../backend/package.json', import.meta.url),
)('sharp');
import { resolve } from 'node:path';
const out = resolve('../backend/web');
const index = resolve(out, 'index.html');
const html = await readFile(index, 'utf8');
if (!html.includes('</head>')) throw Error('HTML sem cabeçalho');
for (const size of [180, 192, 512]) {
  await sharp('assets/logo-agromanage-ai.png')
    .resize(size, size, { fit: 'contain', background: 'white' })
    .flatten({ background: 'white' })
    .png()
    .toFile(resolve(out, 'agro-' + size + '.png'));
}
await writeFile(
  resolve(out, 'manifest.webmanifest'),
  JSON.stringify({
    name: 'AgroManage AI',
    short_name: 'AgroManage',
    lang: 'pt-BR',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#ffffff',
    theme_color: '#096342',
    icons: [192, 512].map((size) => ({
      src: '/agro-' + size + '.png',
      sizes: size + 'x' + size,
      type: 'image/png',
    })),
  }),
);
await writeFile(
  index,
  html
    .replace(
      '</head>',
      '<link rel="manifest" href="/manifest.webmanifest"><link rel="apple-touch-icon" href="/agro-180.png"><meta name="theme-color" content="#096342"></head>',
    )
    .replace(/<html[^>]*>/, '<html lang="pt-BR">'),
);
