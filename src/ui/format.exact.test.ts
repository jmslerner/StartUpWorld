import { afterEach, describe, expect, it } from "vitest";
import { money, moneyExact, moneyInBillions } from "./format";

// moneyExact is money() with one more digit under a million: a dev team's $12,500 a year is not "$13K".

/** What the figure says, in dollars: "$12.5K" is 12,500, "$1.23M" is 1,230,000. */
const read = (text: string): number => {
  const [, minus, digits, unit] = /^(-?)\$([\d.]+)([KMB]?)$/.exec(text) ?? [];
  if (digits === undefined) throw new Error(`not a money figure: ${text}`);
  return (minus === "-" ? -1 : 1) * Math.round(Number(digits) * ({ "": 1, K: 1e3, M: 1e6, B: 1e9 }[unit as "" | "K" | "M" | "B"] as number));
};

describe("moneyExact", () => {
  afterEach(() => moneyInBillions(false));

  it("keeps one decimal of the thousands when the amount is not a whole thousand", () => {
    const cases: readonly (readonly [number, string])[] = [
      [12_500, "$12.5K"],
      [-12_500, "-$12.5K"],
      [25_000, "$25K"],
      [50_000, "$50K"],
      [1_000, "$1K"],
      [1_500, "$1.5K"],
      [999_000, "$999K"],
      [0, "$0"],
      [950, "$950"],
      [-950, "-$950"],
      [1_230_000, "$1.23M"],
      [37_500_000, "$37.5M"],
      [250_000_000, "$250M"],
    ];
    for (const [value, text] of cases) expect(moneyExact(value), `${value}`).toBe(text);
  });

  it("rounds an amount that would need more than one decimal to one", () => {
    expect(moneyExact(12_340)).toBe("$12.3K");
    expect(moneyExact(12_360)).toBe("$12.4K");
    expect(moneyExact(12_350)).toBe("$12.4K");
    expect(moneyExact(-12_340)).toBe("-$12.3K");
    expect(moneyExact(1_040)).toBe("$1K");
    expect(moneyExact(1_060)).toBe("$1.1K");
  });

  it("never prints a thousand thousands: just short of a million it reads as money() does", () => {
    expect(moneyExact(999_500)).toBe("$999.5K");
    expect(moneyExact(999_940)).toBe("$999.9K");
    expect(moneyExact(999_960)).toBe(money(999_960));
    expect(moneyExact(999_960)).toBe("$1.00M");
    expect(moneyExact(-999_960)).toBe("-$1.00M");
  });

  it("agrees with money on every whole thousand, either sign", () => {
    for (let value = 0; value <= 1_000_000; value += 1_000) {
      expect(moneyExact(value), `${value}`).toBe(money(value));
      expect(moneyExact(-value), `${-value}`).toBe(money(-value));
    }
  });

  it("agrees with money under a thousand and from a million up", () => {
    for (let value = 0; value < 1_000; value += 1) expect(moneyExact(value), `${value}`).toBe(money(value));
    for (let value = 1_000_000; value <= 400_000_000; value += 99_991) {
      expect(moneyExact(value), `${value}`).toBe(money(value));
      expect(moneyExact(-value), `${-value}`).toBe(money(-value));
    }
    for (const value of [1_000_000, 1_000_001, 9_994_999, 9_995_000, 99_949_999, 99_950_000, 999_999_999]) {
      expect(moneyExact(value), `${value}`).toBe(money(value));
    }
  });

  it("in a career it reads the billions as money does", () => {
    moneyInBillions(true);
    for (const value of [999_500_000, 1_069_000_000, 12_345_000_000, -2_500_000_000]) expect(moneyExact(value), `${value}`).toBe(money(value));
    expect(moneyExact(12_500)).toBe("$12.5K");
  });

  it("is within a twentieth of a thousand of the amount, for every amount between $1K and $1M", () => {
    for (let value = 1_000; value < 1_000_000; value += 37) {
      for (const signed of [value, -value]) {
        const text = moneyExact(signed);
        expect(Math.abs(read(text) - signed), `${signed} read as ${text}`).toBeLessThanOrEqual(50);
        // At most one decimal, and none that is a zero.
        expect(text, `${signed}`).toMatch(/^-?\$(\d+(\.\d)?K|\d\.\d\dM)$/);
        expect(text, `${signed}`).not.toMatch(/\.0K/);
      }
    }
  });
});
