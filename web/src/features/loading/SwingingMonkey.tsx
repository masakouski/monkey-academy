import { useId, type CSSProperties } from 'react';
import styles from './SwingingMonkey.module.css';

/** One full loop: vine 1 → vine 2 → vine 3 → out on the right, back in on the left onto vine 1. */
export const SWING_CYCLE_MS = 4000;

/*
 * Geometry (SVG user units). Each vine hangs from the branch at a "slot" origin; slots are 120 apart and
 * the scene is 360 wide, so the jump from vine 3 to vine 1 is the same jump shifted by the scene width:
 * a ghost copy of the flying monkey enters on the left while the real one leaves on the right.
 *
 * All slots run the same keyframes (see the CSS module), shifted by a third of the cycle each:
 *   0%      catch the vine at rest (hand at 0, 90)
 *   0–24.5% swing right, back left, forward again; release at −32° (hand at 47.7, 76.3)
 *   24.5–33.3% fly in an arc to the next vine's catch point (120, 90)
 * The hanging monkey lives inside the rotating vine; the flying one is a separate copy.
 * Only the visible copy switches (step-end opacity), so positions match exactly at release and catch.
 */
const SLOT_SPACING = 120;
const SLOTS = [0, 1, 2];
const VINE_LENGTH = 90;

const slotStyle = (slot: number): CSSProperties =>
  ({
    // Negative delay = start mid-cycle, so slot k's swing begins k/3 of a cycle after slot 0's.
    '--slot-delay': `${((slot / SLOTS.length) - 1) * SWING_CYCLE_MS}ms`,
  }) as CSSProperties;

function Vine() {
  return (
    <>
      <path className={styles.vine} d="M0 0 C 5 20, -5 38, 0 56 S -4 80, 0 90" />
      <ellipse className={styles.leaf} cx={6} cy={26} rx={7} ry={3} transform="rotate(-30 6 26)" />
      <ellipse className={styles.leaf} cx={-6} cy={52} rx={7} ry={3} transform="rotate(30 -6 52)" />
      <ellipse className={styles.leaf} cx={5} cy={72} rx={6} ry={2.6} transform="rotate(-25 5 72)" />
    </>
  );
}

/** Original monkey made of basic shapes. Origin = the gripping hand; the body hangs below it. */
function MonkeyShape({ id }: { id: string }) {
  return (
    <g id={id}>
      <path className={styles.limb} d="M-7 45 C -24 48, -26 63, -15 67 C -8 69, -6 62, -11 60" />
      <path className={styles.limb} d="M-9 47 Q -12 55 -9 61" />
      <path className={styles.limb} d="M1 47 Q 4 55 1 61" />
      <path className={styles.limb} d="M0 0 Q 3 14 2 30" />
      <ellipse className={styles.fur} cx={-4} cy={38} rx={9} ry={12} />
      <ellipse className={styles.skin} cx={-4} cy={40} rx={5.5} ry={8} />
      <path className={styles.limb} d="M-11 32 Q -20 40 -16 50" />
      <circle className={styles.fur} cx={-15} cy={18} r={3.6} />
      <circle className={styles.fur} cx={3} cy={18} r={3.6} />
      <circle className={styles.skin} cx={-15} cy={18} r={1.8} />
      <circle className={styles.skin} cx={3} cy={18} r={1.8} />
      <circle className={styles.fur} cx={-6} cy={19} r={8.5} />
      <ellipse className={styles.skin} cx={-6} cy={21.5} rx={6} ry={5.2} />
      <circle className={styles.eye} cx={-8.3} cy={19.8} r={1.3} />
      <circle className={styles.eye} cx={-3.7} cy={19.8} r={1.3} />
      <path className={styles.mouth} d="M-8 24 Q -6 26 -4 24" />
      <circle className={styles.fur} cx={0} cy={0} r={3} />
    </g>
  );
}

/**
 * Loading-screen scene, drawn and animated in code (CSS keyframes only). Decorative: the page title says
 * what is happening. With prefers-reduced-motion it is a still frame of the monkey hanging on the middle vine.
 */
export function SwingingMonkey() {
  const monkeyId = `monkey-${useId().replace(/:/g, '')}`;
  const href = `#${monkeyId}`;

  return (
    <svg
      className={styles.scene}
      viewBox="0 0 360 170"
      aria-hidden="true"
      focusable="false"
      data-testid="swinging-monkey"
      style={{ '--swing-cycle': `${SWING_CYCLE_MS}ms` } as CSSProperties}
    >
      <defs>
        <MonkeyShape id={monkeyId} />
      </defs>

      <path className={styles.branch} d="M-10 5 C 80 -2, 150 11, 240 4 S 330 9, 370 3" />
      <ellipse className={styles.leaf} cx={24} cy={8} rx={9} ry={3.5} transform="rotate(20 24 8)" />
      <ellipse className={styles.leaf} cx={120} cy={7} rx={9} ry={3.5} transform="rotate(-15 120 7)" />
      <ellipse className={styles.leaf} cx={238} cy={8} rx={9} ry={3.5} transform="rotate(18 238 8)" />
      <ellipse className={styles.leaf} cx={336} cy={8} rx={9} ry={3.5} transform="rotate(-20 336 8)" />

      {SLOTS.map((slot) => (
        <g
          key={slot}
          className={styles.slot}
          data-slot={slot}
          transform={`translate(${60 + slot * SLOT_SPACING} 4)`}
          style={slotStyle(slot)}
        >
          <g className={styles.swing}>
            <Vine />
            <use className={styles.hang} href={href} x={0} y={VINE_LENGTH} />
          </g>
        </g>
      ))}

      {/* Flying copies drawn last so they pass in front of the vines; slot −1 is the ghost entering on the left. */}
      {[...SLOTS, -1].map((slot) => (
        <g
          key={`fly-${slot}`}
          transform={`translate(${60 + slot * SLOT_SPACING} 4)`}
          style={slotStyle(slot === -1 ? SLOTS.length - 1 : slot)}
        >
          <use className={styles.fly} href={href} />
        </g>
      ))}
    </svg>
  );
}
