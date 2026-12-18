export const CHECKLIST_ITEMS = [
  "Matching lessons to your monkey's age",
  'Prioritising your goals',
  'Packing the banana budget',
];

/** Item i is done at (i + 1) / (n + 1) of the duration, so the last check lands before the page moves on. */
export const checklistDoneAt = (index: number, count: number, durationMs: number): number =>
  Math.round(((index + 1) * durationMs) / (count + 1));
