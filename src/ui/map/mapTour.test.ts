import { describe, expect, it } from "vitest";
import { MAP_CAREER } from "../../config";
import { withMap } from "../../map/testKit";
import { tourSteps } from "../careerTour";
import { MAP_TOUR_KEY, mapTabFor, mapTourSteps, readMapTourSeen, writeMapTourSeen } from "./mapTour";

describe("the map career's start tour", () => {
  const steps = mapTourSteps(MAP_CAREER);

  it("the map's steps come after the goal, and point at the map and the orders", () => {
    expect(steps.map((step) => step.id)).toEqual(["goal", "city", "office", "team", "money", "cash", "end", "report", "done"]);
    expect(steps.find((step) => step.id === "city")).toMatchObject({ target: "map", title: "Your city" });
    expect(steps.find((step) => step.id === "office")).toMatchObject({ target: "orders", title: "Orders" });
  });

  it("End is reworded for the rivals' moves, and the report names no phone's tab; the career's other steps are its own", () => {
    expect(steps.find((step) => step.id === "end")?.text).toBe("When your orders and plan look right, press End. Your rivals move, then the year plays out.");
    const report = steps.find((step) => step.id === "report")?.text ?? "";
    expect(report).toContain("Last report");
    expect(report).not.toMatch(/phone|Report tab/);
    const career = tourSteps(MAP_CAREER, { office: false });
    for (const id of ["goal", "team", "money", "cash", "done"]) {
      expect(steps.find((step) => step.id === id)).toEqual(career.find((step) => step.id === id));
    }
  });

  it("the orders step takes its numbers from the config", () => {
    expect(steps.find((step) => step.id === "office")?.text).toContain("3 orders");
    expect(mapTourSteps(withMap({ orders: { base: 5 } })).find((step) => step.id === "office")?.text).toContain("5 orders");
  });

  it("no step says turn or quarter", () => {
    const all = steps.map((step) => `${step.title} ${step.text}`).join(" ");
    expect(all).not.toMatch(/\b(quarters?|quarterly|turns?)\b|\bQ\d/i);
  });

  it("a step on the orders, the plan or the cash shows the Plan tab", () => {
    expect(["orders", "team", "money", "cash"].map((target) => mapTabFor(target as "orders"))).toEqual(["plan", "plan", "plan", "plan"]);
    expect(mapTabFor("map")).toBeNull();
    expect(mapTabFor("end")).toBeNull();
    expect(mapTabFor(null)).toBeNull();
  });
});

describe("whether this browser has seen the map's tour", () => {
  const storage = () => {
    const items = new Map<string, string>();
    return { items, getItem: (key: string) => items.get(key) ?? null, setItem: (key: string, value: string) => void items.set(key, value) };
  };

  it("is remembered under its own key, apart from the career's", () => {
    const store = storage();
    expect(readMapTourSeen(store)).toBe(false);
    store.items.set("startupworld:tour:v1", "done");
    expect(readMapTourSeen(store)).toBe(false);
    writeMapTourSeen(store, "skipped");
    expect(store.items.get(MAP_TOUR_KEY)).toBe("skipped");
    expect(readMapTourSeen(store)).toBe(true);
  });

  it("missing or blocked storage reads as seen, and a blocked write throws nothing", () => {
    expect(readMapTourSeen(null)).toBe(true);
    const blocked = {
      getItem: (): string | null => {
        throw new Error("blocked");
      },
      setItem: (): void => {
        throw new Error("blocked");
      },
    };
    expect(readMapTourSeen(blocked)).toBe(true);
    expect(() => writeMapTourSeen(blocked, "done")).not.toThrow();
  });
});
