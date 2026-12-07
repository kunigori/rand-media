import fs from 'node:fs';
import path from 'node:path';

const rootDir = process.cwd();
const distDir = path.join(rootDir, 'dist');
const clientDir = path.join(distDir, 'client');
const serverDir = path.join(distDir, 'server');
const errors: string[] = [];

if (!fs.existsSync(distDir)) {
  errors.push('dist/ ディレクトリが存在しません。先に npm run build を実行してください。');
}

const staticRoot = fs.existsSync(clientDir) ? clientDir : distDir;

for (const requiredFile of ['index.html', '404.html', 'robots.txt', '_headers']) {
  const target = path.join(staticRoot, requiredFile);
  if (!fs.existsSync(target)) {
    errors.push(`必須の静的出力ファイルが見つかりません: ${path.relative(rootDir, target)}`);
  }
}

if (!fs.existsSync(serverDir)) {
  errors.push('dist/server/（Cloudflare Workers サーバー出力）が見つかりません。');
} else {
  const generatedWrangler = path.join(serverDir, 'wrangler.json');
  if (!fs.existsSync(generatedWrangler)) {
    errors.push('dist/server/wrangler.json が生成されていません。');
  }
}

// Ensure no preview directory or secret-like tokens leaked into built HTML
function walkFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full));
    } else {
      results.push(full);
    }
  }
  return results;
}

const isProductionBuild = (process.env.PUBLIC_SITE_ENV ?? '').trim().toLowerCase() === 'production';
const htmlFiles = walkFiles(staticRoot).filter((f) => f.endsWith('.html'));

for (const file of htmlFiles) {
  const rel = path.relative(staticRoot, file);
  if (isProductionBuild && rel.startsWith('_preview')) {
    errors.push(`本番ビルド成果物に _preview ページが混入しています: ${rel}`);
  }
  const text = fs.readFileSync(file, 'utf8');
  if (/CLOUDFLARE_API_TOKEN/i.test(text)) {
    errors.push(`ビルド成果物にシークレット名が含まれています: ${rel}`);
  }
  if (isProductionBuild && /fixture-(kobo|maker|guide|pr|event|ad|camp|asset)/i.test(text)) {
    errors.push(`本番ビルド成果物にテスト用 fixture ID が混入しています: ${rel}`);
  }
}

const searchIndexPath = path.join(staticRoot, 'search-index.json');
if (isProductionBuild && fs.existsSync(searchIndexPath)) {
  const idxText = fs.readFileSync(searchIndexPath, 'utf8');
  if (/fixture-(kobo|maker|guide|pr|event|ad|camp|asset)/i.test(idxText)) {
    errors.push('本番 search-index.json にテスト用 fixture が混入しています');
  }
}

if (errors.length > 0) {
  console.error('[verify:build] ビルド成果物検証に失敗しました:');
  for (const err of errors) {
    console.error(`  - ${err}`);
  }
  process.exit(1);
}

console.log(
  `[verify:build] ビルド成果物検証OK（静的出力: ${path.relative(rootDir, staticRoot)} / HTML数: ${htmlFiles.length} / Workers出力: dist/server）。`,
);
