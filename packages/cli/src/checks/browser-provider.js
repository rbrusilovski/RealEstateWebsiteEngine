// Browser runtime provider. Phase 1 stub: no runtime (ADR-0001; Phase 3 resolves RE_ENGINE_CHROMIUM,
// then Playwright-managed Chromium, then @sparticuz/chromium).

/** @returns {Promise<{ available: false, reason: string } | { available: true, browser: any }>} */
export async function getBrowser() {
  return { available: false, reason: 'No browser runtime in Phase 1 (ADR-0001: provided from Phase 3)' };
}
