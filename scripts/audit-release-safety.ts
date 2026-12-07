import fs from 'node:fs';
import path from 'node:path';

interface AuditFinding {
  severity: 'error' | 'info';
  message: string;
}

const SECRET_OR_PII_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  { label: 'Private Key Block', regex: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
  { label: 'Cloudflare API Token literal', regex: /CLOUDFLARE_API_TOKEN\s*=\s*\S+/ },
  { label: 'GitHub Token literal', regex: /\bgh[pousr]_[A-Za-z0-9]{20,}\b/ },
  { label: 'Raw Email Address', regex: /[A-Z0-9._%+-]+@(?!example\.invalid)[A-Z0-9.-]+\.[A-Z]{2,}/i },
];

function walkFiles(dir: string): string[] {
  const out: string[] = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(full));
    else out.push(full);
  }
  return out;
}

function main() {
  const rootDir = process.cwd();
  const clientDir = path.join(rootDir, 'dist', 'client');
  const siteEnv = (process.env.PUBLIC_SITE_ENV ?? 'local').trim().toLowerCase();
  const findings: AuditFinding[] = [];

  if (!fs.existsSync(clientDir)) {
    console.error('[audit:release] dist/client が見つかりません。先に npm run build を実行してください。');
    process.exit(1);
  }

  const allFiles = walkFiles(clientDir);
  const textFiles = allFiles.filter((f) => /\.(html|json|xml|txt|js|css)$/.test(f));
  let totalClientBytes = 0;
  let htmlCount = 0;

  for (const file of allFiles) {
    totalClientBytes += fs.statSync(file).size;
    if (file.endsWith('.html')) htmlCount++;
  }

  for (const file of textFiles) {
    const rel = path.relative(clientDir, file);
    const content = fs.readFileSync(file, 'utf8');

    // 1. Secret / PII leak scan (always enforced)
    for (const pat of SECRET_OR_PII_PATTERNS) {
      if (pat.regex.test(content)) {
        findings.push({
          severity: 'error',
          message: `機密情報またはPIIパターン検出 (${pat.label}): ${rel}`,
        });
      }
    }

    // 2. Production-only strict isolation checks
    if (siteEnv === 'production') {
      if (rel.startsWith('_preview/') || rel === '_preview') {
        findings.push({ severity: 'error', message: `本番成果物に _preview が混入: ${rel}` });
      }
      if (/fixture-[a-z0-9-]+/i.test(content)) {
        findings.push({ severity: 'error', message: `本番成果物に fixture ID が混入: ${rel}` });
      }
      if (rel === 'search/index.html' && !content.includes('content="noindex, follow"')) {
        findings.push({
          severity: 'error',
          message: '本番 /search/index.html に noindex, follow が設定されていません',
        });
      }
    } else {
      // Non-production must never embed Google Analytics gtag.js
      if (content.includes('googletagmanager.com/gtag/js')) {
        findings.push({
          severity: 'error',
          message: `非本番ビルド (${siteEnv}) に gtag.js が含まれています: ${rel}`,
        });
      }
    }
  }

  // 3. Sitemap verification in production
  if (siteEnv === 'production') {
    const sitemapIndex = path.join(clientDir, 'sitemap-index.xml');
    const sitemapZero = path.join(clientDir, 'sitemap-0.xml');
    if (!fs.existsSync(sitemapIndex) || !fs.existsSync(sitemapZero)) {
      findings.push({
        severity: 'error',
        message: '本番ビルドに sitemap-index.xml / sitemap-0.xml が生成されていません',
      });
    } else {
      const sm = fs.readFileSync(sitemapZero, 'utf8');
      if (sm.includes('/search/') || sm.includes('/_preview/') || sm.includes('/api/')) {
        findings.push({
          severity: 'error',
          message: 'sitemap-0.xml に除外対象URL (/search/, /_preview/, /api/) が混入しています',
        });
      }
    }
  }

  const errors = findings.filter((f) => f.severity === 'error');
  if (errors.length > 0) {
    console.error(`[audit:release] FAILED (${errors.length} errors):`);
    for (const err of errors) console.error(`  - ${err.message}`);
    process.exit(1);
  }

  const totalKb = (totalClientBytes / 1024).toFixed(1);
  console.log(
    `[audit:release] OK (env=${siteEnv} | files=${allFiles.length} | html=${htmlCount} | static_size=${totalKb} KB | errors=0)`,
  );
}

main();
