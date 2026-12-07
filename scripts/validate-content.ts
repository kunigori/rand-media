import fs from 'node:fs';
import path from 'node:path';
import { validateContentDirectory } from '../src/lib/validator';

const rootDir = process.cwd();
const infraErrors: string[] = [];

function checkNoForbiddenFiles() {
  const forbidden = ['_routes.json', 'public/_routes.json', 'functions', '.env', '.dev.vars'];
  for (const rel of forbidden) {
    if (fs.existsSync(path.join(rootDir, rel))) {
      infraErrors.push(`禁止ファイルが存在します（Cloudflare Pages設定または秘密ファイル）: ${rel}`);
    }
  }
}

function checkWranglerConfig() {
  const wranglerPath = path.join(rootDir, 'wrangler.jsonc');
  if (!fs.existsSync(wranglerPath)) {
    infraErrors.push('wrangler.jsonc が存在しません');
    return;
  }
  const content = fs.readFileSync(wranglerPath, 'utf8');
  if (content.includes('pages_build_output_dir')) {
    infraErrors.push('wrangler.jsonc に Cloudflare Pages 設定 (pages_build_output_dir) が含まれています');
  }
  if (!content.includes('"assets"')) {
    infraErrors.push('wrangler.jsonc に Workers Static Assets ("assets") 設定がありません');
  }
  if (!content.includes('"preview"')) {
    infraErrors.push('wrangler.jsonc に preview 環境分離設定がありません');
  }
  if (!content.includes('"PUBLIC_GA4_MEASUREMENT_ID": ""')) {
    infraErrors.push('wrangler.jsonc の preview 環境で PUBLIC_GA4_MEASUREMENT_ID が空文字に固定されていません');
  }
}

function checkEnvExample() {
  const envExamplePath = path.join(rootDir, '.env.example');
  if (!fs.existsSync(envExamplePath)) {
    infraErrors.push('.env.example が存在しません');
    return;
  }
  const content = fs.readFileSync(envExamplePath, 'utf8');
  if (/(API_TOKEN|SECRET|PASSWORD)\s*=\s*\S+/i.test(content)) {
    infraErrors.push('.env.example に秘密値の記載が疑われる行があります');
  }
}

checkNoForbiddenFiles();
checkWranglerConfig();
checkEnvExample();

const contentDirArg = process.argv.find((a) => a.startsWith('--content-dir='));
const contentDir = contentDirArg
  ? path.resolve(rootDir, contentDirArg.slice('--content-dir='.length))
  : path.join(rootDir, 'src', 'content');

const allowFixtures = process.argv.includes('--allow-fixtures');
const nowArg = process.argv.find((a) => a.startsWith('--now='));
const now = nowArg ? new Date(nowArg.slice('--now='.length)) : new Date();

const result = validateContentDirectory({
  contentDir,
  now,
  strictNoFixtures: !allowFixtures,
});

for (const w of result.warnings) {
  console.warn(`[validate:content] WARNING [${w.code}] ${w.file}: ${w.message}`);
}

if (infraErrors.length > 0 || !result.ok) {
  console.error('[validate:content] 検証に失敗しました:');
  for (const err of infraErrors) {
    console.error(`  - [INFRA] ${err}`);
  }
  for (const err of result.errors) {
    console.error(`  - [${err.code}] ${err.file}: ${err.message}`);
  }
  process.exit(1);
}

console.log(
  `[validate:content] OK (${path.relative(rootDir, contentDir)} | brands:${result.stats.brands} items:${result.stats.items} events:${result.stats.events} articles:${result.stats.articles} media:${result.stats.media_rights} campaigns:${result.stats.campaigns} ads:${result.stats.ad_placements} | warnings:${result.warnings.length})`,
);
