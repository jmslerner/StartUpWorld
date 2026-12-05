// The words for how a company went out, in one place: a screen that words an exit takes them from here, so that a rival
// bought by another company is never worded as a firing (the end screen, the Rivals tab, the timeline and the report).
// The caller says who bought it when it knows ("you" for the player); with no buyer it is "a rival".

import type { OutReason } from "../engine/types";

/** An exit in the three ways screens put it: in a list ("bankrupt in 1995"), after a name ("went bankrupt") and as a heading. */
export interface OutWords {
  readonly short: string;
  readonly past: string;
  readonly title: string;
}

export const outWords = (reason: OutReason, buyer?: string | null): OutWords => {
  switch (reason) {
    case "bankrupt":
      return { short: "bankrupt", past: "went bankrupt", title: "Bankrupt" };
    case "fired":
      return { short: "founder fired", past: "founder fired", title: "Founder fired" };
    case "acquired": {
      const who = buyer === undefined || buyer === null || buyer === "" ? "a rival" : buyer;
      return { short: `bought by ${who}`, past: `bought by ${who}`, title: `Bought by ${who}` };
    }
  }
};
