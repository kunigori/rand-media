import fs from 'node:fs';
import path from 'node:path';

export interface ExternalLinkCheckResult {
  url: string;
  status: 'ok' | 'needs_manual_check' | 'broken';
  httpStatus?: number;
  note?: string;
}

export async function checkExternalUrlWithRetry(
  url: string,
  options: { retries?: number; timeoutMs?: number; fetchImpl?: typeof fetch } = {},
): Promise<ExternalLinkCheckResult> {
  const retries = options.retries ?? 2;
  const timeoutMs = options.timeoutMs ?? 8000;
  const fetchFn = options.fetchImpl ?? fetch;

  let lastStatus: number | undefined;
  let lastErr: string | undefined;

  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      let res = await fetchFn(url, {
        method: 'HEAD',
        redirect: 'follow',
        signal: controller.signal,
        headers: { 'User-Agent': 'rand-media-link-checker/1.0' },
      });
      if (res.status === 405 || res.status === 501) {
        res = await fetchFn(url, {
          method: 'GET',
          redirect: 'follow',
          signal: controller.signal,
          headers: { 'User-Agent': 'rand-media-link-checker/1.0' },
        });
      }
      clearTimeout(timer);
      lastStatus = res.status;

      if (res.status >= 200 && res.status < 400) {
        return { url, status: 'ok', httpStatus: res.status };
      }
      // MASTER_SPEC §5: 403/429 or transient 5xx should be classified as needs_manual_check after retries
      if (res.status === 403 || res.status === 429) {
        return {
          url,
          status: 'needs_manual_check',
          httpStatus: res.status,
          note: '外部サイトの bot 制限 / レート制限の可能性（要目視確認）',
        };
      }
      if (res.status >= 500) {
        lastErr = `HTTP ${res.status}`;
        continue;
      }
      return { url, status: 'broken', httpStatus: res.status };
    } catch (err) {
      clearTimeout(timer);
      lastErr = err instanceof Error ? err.message : String(err);
    }
  }

  return {
    url,
    status: 'needs_manual_check',
    httpStatus: lastStatus,
    note: `一時障害またはタイムアウト (${lastErr ?? 'unknown'})`,
  };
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

async function runCli() {
  const rootDir = process.cwd();
  const clientDir = path.join(rootDir, 'dist', 'client');
  const staticRoot = fs.existsSync(clientDir) ? clientDir : path.join(rootDir, 'dist');

  if (!fs.existsSync(staticRoot)) {
    console.error('[check:links] dist/ が見つかりません。先に npm run build を実行してください。');
    process.exit(1);
  }

  const dynamicAllowedPrefixes = ['/api/', '/media/', '/_server-islands/'];
  // P0 routes scheduled for Phase 1-D (media routes) and Phase 1-E (policy/about/advertising)
  const pendingPhase1d1eRoutes = new Set([
    '/feature/',
    '/guide/',
    '/news/',
    '/brand/',
    '/item/',
    '/event/',
    '/voice/',
    '/search/',
    '/about/',
    '/editorial-policy/',
    '/advertising/',
    '/privacy/',
    '/contact/',
  ]);
  const brokenInternal: string[] = [];
  const pendingInternal = new Set<string>();
  const externalUrls = new Set<string>();
  const htmlFiles = walkHtml(staticRoot);

  for (const file of htmlFiles) {
    const html = fs.readFileSync(file, 'utf8');
    for (const match of html.matchAll(/href="([^"]+)"/g)) {
      const href = match[1];
      if (!href || href.startsWith('#') || href.startsWith('mailto:')) continue;
      if (href.startsWith('https://') || href.startsWith('http://')) {
        externalUrls.add(href);
        continue;
      }
      if (dynamicAllowedPrefixes.some((p) => href.startsWith(p))) continue;
      const clean = href.split('#')[0]?.split('?')[0] ?? '';
      if (!clean.startsWith('/')) continue;

      const candidateDirect = path.join(staticRoot, clean);
      const candidateIndex = path.join(staticRoot, clean, 'index.html');
      if (!fs.existsSync(candidateDirect) && !fs.existsSync(candidateIndex)) {
        if (pendingPhase1d1eRoutes.has(clean)) {
          pendingInternal.add(clean);
        } else {
          brokenInternal.push(`${path.relative(staticRoot, file)} -> ${href}`);
        }
      }
    }
  }

  if (brokenInternal.length > 0) {
    console.error('[check:links] 内部リンク切れを検出しました:');
    for (const item of brokenInternal) console.error(`  - ${item}`);
    process.exit(1);
  }

  const checkExternal = process.argv.includes('--check-external');
  if (checkExternal && externalUrls.size > 0) {
    const brokenExt: ExternalLinkCheckResult[] = [];
    const manualExt: ExternalLinkCheckResult[] = [];
    for (const url of externalUrls) {
      const res = await checkExternalUrlWithRetry(url);
      if (res.status === 'broken') brokenExt.push(res);
      else if (res.status === 'needs_manual_check') manualExt.push(res);
    }
    for (const m of manualExt) {
      console.warn(`[check:links] 要確認 (${m.httpStatus ?? 'ERR'}): ${m.url} — ${m.note}`);
    }
    if (brokenExt.length > 0) {
      console.error('[check:links] 外部リンク切れを検出しました:');
      for (const b of brokenExt) console.error(`  - (${b.httpStatus}) ${b.url}`);
      process.exit(1);
    }
  }

  console.log(
    `[check:links] OK（対象HTML: ${htmlFiles.length}件 / 内部リンク切れ: 0件 / 外部URL検出: ${externalUrls.size}件 / 外部疎通検査: ${checkExternal ? '実施' : 'スキップ'}）。`,
  );
}

if (import.meta.url === `file://${process.argv[1]}`) {
  runCli().catch((err) => {
    console.error('[check:links] ERROR:', err);
    process.exit(1);
  });
}
