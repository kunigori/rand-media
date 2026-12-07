/// <reference types="astro/client" />

declare module 'cloudflare:workers' {
  export const env: Record<string, unknown>;
}

declare module 'virtual:rand-ad-manifest' {
  import type { AdRuntimeManifest } from '@/lib/ad-runtime';
  export const AD_MANIFEST: AdRuntimeManifest;
}
