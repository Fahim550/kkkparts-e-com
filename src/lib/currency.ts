export const OMR_DECIMALS = 3;

/**
 * Rounds an amount cleanly to 3 decimal places (1 OMR = 1000 Baisa),
 * normalizing negative zero (-0) to 0.
 */
export function roundOMR(value: number | string | null | undefined): number {
  const numeric = Number(value ?? 0);
  if (!Number.isFinite(numeric)) return 0;
  const rounded = Math.round(numeric * 1000) / 1000;
  return Object.is(rounded, -0) ? 0 : rounded;
}

/**
 * Formats an OMR monetary value strictly with 3 digits after the radix point.
 */
export function formatOMR(value: number | string | null | undefined): string {
  return roundOMR(value).toFixed(OMR_DECIMALS);
}

/**
 * Formats an OMR monetary value with the `OMR` currency prefix.
 */
export function formatOMRWithLabel(
  value: number | string | null | undefined,
): string {
  return `OMR ${formatOMR(value)}`;
}
