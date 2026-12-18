/** Served from web/public. Not committed: drop an original or licensed .lottie file there (see README). */
export const LOTTIE_SRC = '/monkey.lottie';

let check: Promise<boolean> | null = null;

/**
 * True only when /monkey.lottie really exists. Dev servers and the Vercel SPA rewrite answer a missing
 * file with index.html (200, text/html), so the content type is checked too. Cached per page load.
 * While this is false the Lottie chunk (runtime + WASM) is never downloaded.
 */
export function hasLottieAsset(): Promise<boolean> {
  check ??= fetch(LOTTIE_SRC, { method: 'HEAD' }).then(
    (res) => res.ok && !(res.headers.get('content-type') ?? '').includes('text/html'),
    () => false,
  );
  return check;
}

/** Test helper. */
export function resetLottieAssetCheck(): void {
  check = null;
}
