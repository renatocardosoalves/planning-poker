import { gsap } from "gsap";

/** Media queries used by every feedback animation (Principle V, R12). */
export const MOTION_QUERIES = {
  full: "(prefers-reduced-motion: no-preference)",
  reduced: "(prefers-reduced-motion: reduce)",
} as const;

/** With reduced motion, animations become an opacity change of at most 150 ms (FR-038). */
export const REDUCED_MOTION_DURATION_S = 0.15;

export interface MotionVariants {
  /** Full animation, when the user has no motion preference. */
  readonly full: () => void;
  /** Minimal replacement; omit it to show the final state with no animation at all. */
  readonly reduced?: () => void;
}

/**
 * Registers the two variants with gsap.matchMedia(). Call it inside a useGSAP() callback: the
 * matchMedia is recorded in that context and reverted with it when the component unmounts.
 * The state is already rendered when this runs, so the animation never delays it.
 */
export function animateWithMotionPreference(variants: MotionVariants): void {
  const mm = gsap.matchMedia();
  mm.add(MOTION_QUERIES.full, variants.full);
  const { reduced } = variants;
  if (reduced) mm.add(MOTION_QUERIES.reduced, reduced);
}

/** The minimal transition used by the reduced variant: a short fade-in of `targets`. */
export function fadeIn(targets: gsap.TweenTarget): void {
  gsap.from(targets, { opacity: 0, duration: REDUCED_MOTION_DURATION_S, ease: "none" });
}
