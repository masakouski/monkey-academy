import { DotLottieReact, setWasmUrl } from '@lottiefiles/dotlottie-react';
import wasmUrl from '@lottiefiles/dotlottie-web/dotlottie-player.wasm?url';
import { useState } from 'react';
import { usePrefersReducedMotion } from '../../shared/ui/usePrefersReducedMotion';
import styles from './LoadingPage.module.css';
import { LOTTIE_SRC } from './lottieAsset';
import { SwingingMonkey } from './SwingingMonkey';

// Self-host the renderer WASM (bundled by Vite) instead of the library's default CDN fetch.
setWasmUrl(wasmUrl);

/**
 * Lazy-loaded (React.lazy) so the Lottie runtime + WASM never weigh down the quiz screen.
 * The SVG scene stays on screen until the file has loaded, and comes back if it fails: no blank or error flash.
 * With prefers-reduced-motion the animation is rendered on its first frame and not autoplayed.
 */
export default function MonkeyAnimation() {
  const reducedMotion = usePrefersReducedMotion();
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading');

  if (status === 'failed') return <SwingingMonkey />;

  return (
    <div className={styles.lottieSlot}>
      <DotLottieReact
        className={status === 'ready' ? `${styles.animation} ${styles.ready}` : styles.animation}
        src={LOTTIE_SRC}
        autoplay={!reducedMotion}
        loop={!reducedMotion}
        aria-hidden="true"
        dotLottieRefCallback={(instance) => {
          instance?.addEventListener('load', () => setStatus('ready'));
          instance?.addEventListener('loadError', () => setStatus('failed'));
        }}
      />
      {status === 'loading' && (
        <div className={styles.lottieCover}>
          <SwingingMonkey />
        </div>
      )}
    </div>
  );
}
