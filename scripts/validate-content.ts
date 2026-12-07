import fs from 'node:fs';
import path from 'node:path';

const rootDir = process.cwd();
const errors: string[] = [];

function checkNoForbiddenFiles() {
  const forbidden = [
    '_routes.json',
    'public/_routes.json',
    'functions',
    '.env',
    '.dev.vars',
  ];
  for (const rel of forbidden) {
    if (fs.existsSync(path.join(rootDir, rel))) {
      errors.push(`禁止ファイルが存在します（Cloudflare Pages設定または秘密ファイル）: ${rel}`);
    }
  }
}

function checkWranglerConfig() {
  const wranglerPath = path.join(rootDir, 'wrangler.jsonc');
  if (!fs.existsSync(wranglerPath)) {
    errors.push('wrangler.jsonc が存在しません');
    return;
  }
  const content = fs.readFileSync(wranglerPath, 'utf8');
  if (content.includes('pages_build_output_dir')) {
    errors.push('wrangler.jsonc に Cloudflare Pages 設定 (pages_build_output_dir) が含まれています');
  }
  if (!content.includes('"assets"')) {
    errors.push('wrangler.jsonc に Workers Static Assets ("assets") 設定がありません');
  }
  if (!content.includes('"preview"')) {
    errors.push('wrangler.jsonc に preview 環境分離設定がありません');
  }
  if (!content.includes('"PUBLIC_GA4_MEASUREMENT_ID": ""')) {
    errors.push('wrangler.jsonc の preview 環境で PUBLIC_GA4_MEASUREMENT_ID が空文字に固定されていません');
  }
}

function checkEnvExample() {
  const envExamplePath = path.join(rootDir, '.env.example');
  if (!fs.existsSync(envExamplePath)) {
    errors.push('.env.example が存在しません');
    return;
  }
  const content = fs.readFileSync(envExamplePath, 'utf8');
  const secretPattern = /(API_TOKEN|SECRET|PASSWORD)\s*=\s*\S+/i;
  if (secretPattern.test(content)) {
    errors.push('.env.example に秘密値の記載が疑われる行があります');
  }
}

checkNoForbiddenFiles();
checkWranglerConfig();
checkEnvExample();

if (errors.length > 0) {
  console.error('[validate:content] Phase 1-A 基盤検証に失敗しました:');
  for (const err of errors) {
    console.error(`  - ${err}`);
  }
  process.exit(1);
}

console.log(
  '[validate:content] Phase 1-A 基盤検証OK（Pages設定なし / 秘密ファイル非混入 / preview分離確認）。コンテンツコレクション横断検証は Phase 1-B で追加します。',
);
