export type LoudnessMeterAria = {
  role?: "meter";
  "aria-label"?: string;
  "aria-valuemin"?: number;
  "aria-valuemax"?: number;
  "aria-valuenow"?: number;
  "aria-valuetext"?: string;
};

/**
 * Builds the ARIA for the loudness meter.
 *
 * An ARIA `meter` role requires a value, so the role and its value attributes
 * appear only once there is a measured relative level. Before that — including
 * a pinned level with no recent speech — the bar stays decorative and carries no
 * meter role, which keeps axe's required-attr rule satisfied in every state.
 * Kept pure and DOM-free so the awkward "pinned but not yet speaking" state can
 * be unit-tested directly.
 */
export function loudnessMeterAria(
  ready: boolean,
  relativeDb: number | null,
  shownDb: number,
  stateLabel: string,
  holding: boolean,
): LoudnessMeterAria {
  if (!ready || relativeDb == null) return {};
  const magnitude = Math.abs(relativeDb).toFixed(1);
  const offset =
    relativeDb > 0.05
      ? `${magnitude} decibels above your level`
      : relativeDb < -0.05
        ? `${magnitude} decibels below your level`
        : "right at your level";
  const state = holding ? `${stateLabel}, holding` : stateLabel;
  return {
    role: "meter",
    "aria-label": "Loudness relative to your level",
    "aria-valuemin": -12,
    "aria-valuemax": 12,
    "aria-valuenow": Math.round(shownDb),
    "aria-valuetext": `${state}, ${offset}`,
  };
}
