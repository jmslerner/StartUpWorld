/**
 * The fence around the map's rules.
 *
 * Everything under src/map and src/ai/map is pure: no React, three.js or zustand, no import from the screens, the
 * store, the 3D world, the scene builder, the lab or the audio; and, outside test files, no clock, no randomness and
 * no inexact maths (a replay must be the same in a browser worker and in node).
 *
 * The two rules are checked on the real source files, read with node:fs, and again on small made-up sources that
 * break them, so that a rule which stops looking fails here instead of passing in silence. The word rule is plain
 * text: a comment that spells one of the words trips it too.
 */
/// <reference types="node" />
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, posix, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

/** Every file of the checked folders, by its path from the repository's root, with forward slashes. */
type Files = ReadonlyMap<string, string>;

const FOLDERS = ["src/map", "src/ai/map"];
const FORBIDDEN_PACKAGES = ["react", "react-dom", "three", "zustand"];
const CLOSED_FOLDERS = ["src/ui", "src/state", "src/world", "src/scene", "src/lab", "src/audio"];
const FORBIDDEN_WORDS = [
  "Math.random",
  "Date.now",
  "new Date(",
  "performance.",
  "document.",
  "window.",
  "localStorage",
  "setTimeout",
  "Math.pow",
  "Math.sin",
  "Math.cos",
  "Math.exp",
  "Math.log",
];

/**
 * The exponent operator, `Math.pow` by another name, alone or as an assignment. Two stars next to a slash, or to a
 * third star, open or close a block comment and are not it.
 */
const EXPONENT = /(?<![/*])\*\*(?![/*])/;
const EXPONENT_PROBLEM = "the exponent operator";

const isTest = (path: string): boolean => /\.test\.tsx?$/.test(path);

const specifiersOf = (source: string): string[] => {
  const found: string[] = [];
  const reading = /(?:\b(?:import|export)\s[^"';]*?\bfrom\s*|\bimport\s*\(?\s*)["']([^"']+)["']/g;
  for (const match of source.matchAll(reading)) found.push(match[1] ?? "");
  return found;
};

const isForbiddenPackage = (specifier: string): boolean =>
  FORBIDDEN_PACKAGES.some((name) => specifier === name || specifier.startsWith(`${name}/`));

const isClosedFolder = (path: string): boolean => CLOSED_FOLDERS.some((folder) => path === folder || path.startsWith(`${folder}/`));

const importProblems = (files: Files): string[] => {
  const problems: string[] = [];
  for (const [path, source] of files) {
    for (const specifier of specifiersOf(source)) {
      if (isForbiddenPackage(specifier)) {
        problems.push(`${path} imports ${specifier}`);
      } else if (specifier.startsWith(".")) {
        const target = posix.normalize(posix.join(posix.dirname(path), specifier));
        if (isClosedFolder(target)) problems.push(`${path} imports ${specifier} (${target})`);
      }
    }
  }
  return problems;
};

const wordProblems = (files: Files): string[] => {
  const problems: string[] = [];
  for (const [path, source] of files) {
    if (isTest(path)) continue;
    for (const word of FORBIDDEN_WORDS) {
      if (source.includes(word)) problems.push(`${path} uses ${word}`);
    }
    if (EXPONENT.test(source)) problems.push(`${path} uses ${EXPONENT_PROBLEM}`);
  }
  return problems;
};

const ROOT = fileURLToPath(new URL("../..", import.meta.url));

/** The `.ts` and `.tsx` files under the checked folders. A folder that does not exist is an empty list. */
const readFiles = (): Files => {
  const files = new Map<string, string>();
  const walk = (folder: string): void => {
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
      const full = join(folder, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (/\.tsx?$/.test(entry.name)) files.set(relative(ROOT, full).split(sep).join("/"), readFileSync(full, "utf8"));
    }
  };
  for (const folder of FOLDERS) {
    if (existsSync(join(ROOT, folder))) walk(join(ROOT, folder));
  }
  return files;
};

/** A made-up import line. The specifier is a parameter, so that this file holds no import of its own to be caught. */
const importLine = (specifier: string): string => `import { thing } from "${specifier}";\nexport const used = thing;`;
const multiLineImport = (specifier: string): string => ["import {", "  thing,", `} from "${specifier}";`].join("\n");
const reExport = (specifier: string): string => `export { thing } from "${specifier}";`;
const dynamicImport = (specifier: string): string => `const later = import("${specifier}");`;

describe("the map's rules code is pure", () => {
  it("imports nothing outside the rules", () => {
    expect(importProblems(readFiles())).toEqual([]);
  });

  it("uses no clock, no randomness and no inexact maths", () => {
    expect(wordProblems(readFiles())).toEqual([]);
  });

  it("the fence can fail", () => {
    const badImports: Record<string, string> = {
      "src/map/a.ts": importLine("react"),
      "src/map/b.ts": importLine("react-dom/client"),
      "src/map/c.ts": importLine("three"),
      "src/map/d.ts": importLine("three/examples/jsm/controls/OrbitControls.js"),
      "src/map/e.ts": importLine("zustand"),
      "src/map/f.ts": importLine("../ui/Screen"),
      "src/map/g.ts": importLine("../state/store"),
      "src/map/h.ts": importLine("../world/types"),
      "src/map/i.ts": importLine("../scene/build"),
      "src/map/j.ts": importLine("../lab/lab"),
      "src/map/k.ts": importLine("../audio/sound"),
      "src/ai/map/l.ts": importLine("../../ui/Screen"),
      "src/map/m.test.ts": importLine("react"),
      "src/map/n.ts": multiLineImport("../state/store"),
      "src/map/o.ts": reExport("../ui/Screen"),
      "src/map/p.ts": dynamicImport("three"),
    };
    const caught = importProblems(new Map(Object.entries(badImports)));
    expect(caught).toHaveLength(Object.keys(badImports).length);
    for (const path of Object.keys(badImports)) expect(caught.some((problem) => problem.startsWith(`${path} `))).toBe(true);

    const fine = new Map([
      ["src/map/ok.ts", importLine("./hex")],
      ["src/map/ok2.ts", importLine("../engine/rng")],
      ["src/map/ok3.ts", importLine("../config")],
      ["src/map/ok4.ts", importLine("../ai/cpu")],
      ["src/map/ok5.ts", importLine("reactive-thing")],
      ["src/map/ok6.ts", importLine("../ui-kit/thing")],
      ["src/map/ok7.test.ts", importLine("vitest")],
    ]);
    expect(importProblems(fine)).toEqual([]);

    const badWords = new Map(FORBIDDEN_WORDS.map((word, index) => [`src/map/w${index}.ts`, `export const x = () => ${word};`]));
    const heard = wordProblems(badWords);
    expect(heard).toHaveLength(FORBIDDEN_WORDS.length);
    for (const [index, word] of FORBIDDEN_WORDS.entries()) expect(heard).toContain(`src/map/w${index}.ts uses ${word}`);

    const inTests = new Map(FORBIDDEN_WORDS.map((word, index) => [`src/map/w${index}.test.ts`, `const x = ${word};`]));
    expect(wordProblems(inTests)).toEqual([]);
    expect(wordProblems(new Map([["src/map/clean.ts", "export const half = Math.sqrt(4) + Math.round(1.5);"]]))).toEqual([]);

    // The operator is spelled from its parts, so that the sources below are the only ones that hold it.
    const power = "*".repeat(2);
    const badPowers = new Map([
      ["src/map/p1.ts", `export const cube = (x: number): number => x ${power} 3;`],
      ["src/map/p2.ts", `export const grow = (x: number): number => {\n  let y = x;\n  y ${power}= 2;\n  return y;\n};`],
      ["src/ai/map/p3.ts", `export const tight = 2${power}0.5;`],
    ]);
    expect(wordProblems(badPowers)).toEqual([...badPowers.keys()].map((path) => `${path} uses ${EXPONENT_PROBLEM}`));
    expect(wordProblems(new Map([["src/map/p4.test.ts", `const cube = 2 ${power} 3;`]]))).toEqual([]);
    const comments = new Map([
      ["src/map/doc.ts", `/${power} One line. */\nexport const one = 1;`],
      ["src/map/doc2.ts", `/${power}\n * Several lines,\n * the last one closing.\n */\nexport const two = 2 * 1;`],
      ["src/map/doc3.ts", `/${power}${power}\n * A banner.\n ${power}${power}/\nexport const three = 3;`],
    ]);
    expect(wordProblems(comments)).toEqual([]);
  });

  it("an absent src/ai/map folder is an empty list, not an error", () => {
    expect(() => readFiles()).not.toThrow();
  });
});
