// How numbers are written on screen. One place, so the resource bar, the planning panel and the
// quarterly report all agree.

const sign = (value: number): string => (value < 0 ? "-" : "");

/**
 * Career only: a 49-year career can pass $1B, which then reads "$1.07B" and not "$1069M". The race never turns this
 * on, so every figure it shows stays exactly as it was. The app sets it from the mode in play (App.tsx).
 */
let billions = false;
export const moneyInBillions = (on: boolean): void => {
  billions = on;
};

/** $950, $420K, $1.23M, $37.5M, $250M (and, in a career, $1.07B); a minus goes before the dollar sign. */
export const money = (value: number): string => {
  const abs = Math.abs(value);
  if (billions && abs >= 999_500_000) return `${sign(value)}$${(Math.round(abs / 10_000_000) / 100).toFixed(2)}B`;
  if (abs < 1_000) return `${sign(value)}$${Math.round(abs)}`;
  if (abs < 999_500) return `${sign(value)}$${Math.round(abs / 1_000)}K`;
  if (abs < 9_995_000) return `${sign(value)}$${(Math.round(abs / 10_000) / 100).toFixed(2)}M`;
  if (abs < 99_950_000) return `${sign(value)}$${(Math.round(abs / 100_000) / 10).toFixed(1)}M`;
  return `${sign(value)}$${Math.round(abs / 1_000_000)}M`;
};

/**
 * `money`, but an amount under $1M that is not a whole thousand keeps one decimal of its thousands: $12,500 reads
 * "$12.5K", where `money` says "$13K". Where a decimal would be wrong it reads as `money` does: under $1,000, a whole
 * thousand, from $1M up, and just short of $1M, where one decimal would write "$1000.0K" for what `money` calls "$1.00M".
 * For the figures a player is charged and may add up by hand.
 */
export const moneyExact = (value: number): string => {
  const abs = Math.abs(value);
  if (abs < 1_000) return money(value);
  const tenths = Math.round(abs / 100);
  if (tenths >= 10_000) return money(value);
  return `${sign(value)}$${tenths % 10 === 0 ? tenths / 10 : (tenths / 10).toFixed(1)}K`;
};

/**
 * Users and people: 9,950 in full, then 12.4K, 250K, 1.15M. Shortened figures are cut, not rounded:
 * a company 400 users short of the 330K it needs must not read "330K".
 */
export const count = (value: number): string => {
  const abs = Math.abs(value);
  if (abs < 10_000) return `${sign(value)}${Math.round(abs).toLocaleString("en-US")}`;
  if (abs < 100_000) return `${sign(value)}${String(Math.floor(abs / 100) / 10)}K`;
  if (abs < 1_000_000) return `${sign(value)}${Math.floor(abs / 1_000)}K`;
  return `${sign(value)}${(Math.floor(abs / 10_000) / 100).toFixed(2)}M`;
};

/** A change: always with its direction. */
export const signed = (value: number, format: (value: number) => string): string => (value > 0 ? `+${format(value)}` : format(value));

/** A share between 0 and 1 as a percentage. */
export const percent = (share: number, digits = 0): string => `${(share * 100).toFixed(digits)}%`;

export const quarter = (turn: number): string => `Q${turn}`;

/** Runway in turns, cut to one decimal so 1.96 never reads as the 2 turns a board asks for; null means the last quarter was profitable. */
export const runwayText = (runway: number | null): string => {
  if (runway === null) return "profitable";
  if (runway <= 0) return "0 turns";
  if (runway > 40) return "40+ turns";
  const text = (Math.floor(runway * 10) / 10).toFixed(1);
  return `${text} ${text === "1.0" ? "turn" : "turns"}`;
};

/** How long something that counts the quarter under way still lasts: a funding climate with 2 turns left ends after the next quarter. */
export const quartersLeft = (turnsLeft: number): string =>
  turnsLeft <= 1 ? "this quarter only" : turnsLeft === 2 ? "this quarter and the next" : `this quarter and ${turnsLeft - 1} more`;

/** Runway in years, cut to one decimal like runwayText; null means the last year was profitable. */
export const yearRunwayText = (runway: number | null): string => {
  if (runway === null) return "profitable";
  if (runway <= 0) return "0 years";
  if (runway > 40) return "40+ years";
  const text = (Math.floor(runway * 10) / 10).toFixed(1);
  return `${text} ${text === "1.0" ? "year" : "years"}`;
};

/** How long something that counts the year under way still lasts: a climate with 2 years left ends after the next year. */
export const yearsLeft = (turnsLeft: number): string =>
  turnsLeft <= 1 ? "this year only" : turnsLeft === 2 ? "this year and the next" : `this year and ${turnsLeft - 1} more`;
