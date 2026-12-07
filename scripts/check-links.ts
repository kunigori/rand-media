import fs from 'node:fs';
import path from 'node:path';

const rootDir = process.cwd();
const clientDir = path.join(rootDir, 'dist', 'client');
const staticRoot = fs.existsSync(clientDir) ? clientDir : path.join(rootDir, 'dist');

if (!fs.existsSync(staticRoot)) {
  console.error('[check:links] dist/ が見つかりません。先に npm run build を実行してください。');
  process.exit(1);
}

function walkHtml(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walkHtml(full));
    } else if (entry.name.endsWith('.html')) {
      out.push(full);
    }
  }
  return out;
}

const dynamicAllowedPrefixes = ['/api/', '/_server-islands/'];
const broken: string[] = [];
const htmlFiles = walkHtml(staticRoot);

for (const file of htmlFiles) {
  const html = fs.readFileSync(file, 'utf8');
  const hrefMatches = html.matchAll(/href="([^"]+)"/g);
  for (const match of hrefMatches) {
    const href = match[1];
    if (!href || href.startsWith('#') || href.startsWith('http://') || href.startsWith('https://') || href.startsWith('mailto:')) {
      continue;
    }
    if (dynamicAllowedPrefixes.some((p) => href.startsWith(p))) {
      continue;
    }
    const clean = href.split('#')[0]?.split('?')[0] ?? '';
    if (!clean.startsWith('/')) continue;

    const candidateDirect = path.join(staticRoot, clean);
    const candidateIndex = path.join(staticRoot, clean, 'index.html');
    if (!fs.existsSync(candidateDirect) && !fs.existsSync(candidateIndex)) {
      broken.push(`${path.relative(staticRoot, file)} -> ${href}`);
    }
  }
}

if (broken.length > 0) {
  console.error('[check:links] 内部リンク切れを検出しました:');
  for (const item of broken) {
    console.error(`  - ${item}`);
  }
  process.exit(1);
}

console.log(
  `[check:links] Phase 1-A 内部リンク検査OK（対象HTML: ${htmlFiles.length}件）。外部リンク検査（再試行・403/429分類）は Phase 1-B で追加します。`,
);
