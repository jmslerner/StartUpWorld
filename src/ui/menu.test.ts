import { describe, expect, it } from "vitest";
import { CAREER } from "../config";
import { menuModes, onceProbe, REFUSED_NOTE, resumeButtons, startTarget } from "./menu";

describe("the first screen's menu", () => {
  it("Career is the map career on a desktop that can draw it, today's career elsewhere", () => {
    expect(menuModes(true).map((mode) => mode.key)).toEqual(["race", "career", "classic"]);
    expect(menuModes(true).map((mode) => [mode.key, mode.label, mode.sub])).toEqual([
      ["race", "Quick race", "5 years"],
      ["career", "Career", "1990 to 2038, on a map"],
      ["classic", "Classic career", "1990 to 2038"],
    ]);
    expect(menuModes(false).map((mode) => [mode.key, mode.label, mode.sub])).toEqual([
      ["race", "Quick race", "5 years"],
      ["career", "Career", "1990 to 2038"],
    ]);
    expect(startTarget("career", true)).toBe("map");
    expect(startTarget("career", false)).toBe("career");
    expect(startTarget("classic", true)).toBe("career");
    expect(startTarget("classic", false)).toBe("career");
    expect(startTarget("race", true)).toBe("race");
    expect(startTarget("race", false)).toBe("race");
  });

  it("the machine is probed once, on the first ask", () => {
    const calls = { canDraw: 0, desktop: 0 };
    const ask = onceProbe(
      () => {
        calls.canDraw += 1;
        return true;
      },
      () => {
        calls.desktop += 1;
        return true;
      },
    );
    expect(calls).toEqual({ canDraw: 0, desktop: 0 });
    expect([ask(), ask(), ask()]).toEqual([true, true, true]);
    expect(calls).toEqual({ canDraw: 1, desktop: 1 });
  });

  it("a machine that is not a desktop is never probed for WebGL", () => {
    let probed = 0;
    const ask = onceProbe(
      () => {
        probed += 1;
        return true;
      },
      () => false,
    );
    expect([ask(), ask()]).toEqual([false, false]);
    expect(probed).toBe(0);
  });

  it("a probe that fails is a machine that cannot play the map career, and is not asked again", () => {
    let asked = 0;
    const ask = onceProbe(
      () => {
        asked += 1;
        throw new Error("no canvas");
      },
      () => true,
    );
    expect([ask(), ask()]).toEqual([false, false]);
    expect(asked).toBe(1);
    expect(onceProbe(() => true, () => false)()).toBe(false);
    expect(onceProbe(() => false, () => true)()).toBe(false);
  });

  it("a refused save's note says this version cannot resume it, whatever the reason it was refused", () => {
    // parseMapSave refuses a save from another version and a malformed record alike: the note names neither cause.
    expect(REFUSED_NOTE).toBe("Your saved map career cannot be resumed by this version of the game.");
    expect(REFUSED_NOTE).not.toMatch(/older/);
  });

  it("resume buttons on a map desktop name the map career and the classic one", () => {
    const buttons = resumeButtons({ mapCareer: true, race: 3, career: { turn: 15, over: false }, map: { turn: 8, over: false }, config: CAREER });
    expect(buttons).toEqual([
      { key: "map", label: "Resume your career (1997)" },
      { key: "career", label: "Resume your classic career (2004)" },
      { key: "race", label: "Resume your race (Q3)" },
    ]);
    const ended = resumeButtons({ mapCareer: true, race: null, career: { turn: 7, over: true }, map: { turn: 22, over: true }, config: CAREER });
    expect(ended).toEqual([
      { key: "map", label: "See how your career ended (2011)" },
      { key: "career", label: "See how your classic career ended (1996)" },
    ]);
    // A career that ran to its end is dated in its last year, never the one after.
    expect(resumeButtons({ mapCareer: true, race: null, career: null, map: { turn: 50, over: true }, config: CAREER })).toEqual([
      { key: "map", label: "See how your career ended (2038)" },
    ]);
    expect(resumeButtons({ mapCareer: true, race: null, career: null, map: null, config: CAREER })).toEqual([]);
  });

  it("elsewhere they are today's", () => {
    const buttons = resumeButtons({ mapCareer: false, race: 3, career: { turn: 6, over: false }, map: { turn: 8, over: false }, config: CAREER });
    expect(buttons).toEqual([
      { key: "career", label: "Resume your career (1995)" },
      { key: "race", label: "Resume your race (Q3)" },
    ]);
    expect(resumeButtons({ mapCareer: false, race: null, career: { turn: 20, over: true }, map: null, config: CAREER })).toEqual([
      { key: "career", label: "See how your career ended (2009)" },
    ]);
  });
});
