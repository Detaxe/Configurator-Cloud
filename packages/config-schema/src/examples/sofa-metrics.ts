/** Shared module sizes for the procedural sofa. The document and the renderer both use these numbers. */
export const SOFA_METRICS = {
  legHeight: 0.16,
  seat: { width: 0.9, depth: 0.9, body: 0.18, pad: 0.06 },
  arm: { width: 0.14, depth: 0.9, height: 0.46 },
  back: { width: 0.9, depth: 0.14, low: 0.36, standard: 0.5, high: 0.66 },
  cornerReturn: 0.9,
  cushion: { width: 0.74, depth: 0.68, height: 0.07 },
  footInset: 0.13,
} as const;
