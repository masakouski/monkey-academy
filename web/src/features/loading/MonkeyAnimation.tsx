import { DotLottieReact, setWasmUrl } from '@lottiefiles/dotlottie-react';
import wasmUrl from '@lottiefiles/dotlottie-web/dotlottie-player.wasm?url';
import { useState } from 'react';
import { usePrefersReducedMotion } from '../../shared/ui/usePrefersReducedMotion';
import styles from './LoadingPage.module.css';
import { MonkeyFallback } from './MonkeyFallback';

// Self-host the renderer WASM (bundled by Vite) instead of the library's default CDN fetch.
setWasmUrl(wasmUrl);

/** Served from web/public. Placeholder path — drop an original .lottie file there (see README). */
const ANIMATION_SRC = '/monkey.lottie';

/**
 * Lazy-loaded (React.lazy) so the Lottie runtime + WASM never weigh down the quiz screen.
 * With prefers-reduced-motion the animation is rendered on its first frame and not autoplayed.
 */
export default function MonkeyAnimation() {
  const reducedMotion = usePrefersReducedMotion();
  const [failed, setFailed] = useState(false);

  if (failed) return <MonkeyFallback />;

  return (
    <DotLottieReact
      className={styles.animation}
      src={ANIMATION_SRC}
      autoplay={!reducedMotion}
      loop={!reducedMotion}
      aria-hidden="true"
      dotLottieRefCallback={(instance) => {
        instance?.addEventListener('loadError', () => setFailed(true));
      }}
    />
  );
}
