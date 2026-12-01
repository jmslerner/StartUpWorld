# StartUpWorld

Rules for Claude working in this repo.

- Never read `src/engine/resolveTurn.ts` whole. Search it for what you need, or read only the lines you need (Read with `offset` and `limit`). It is about 600 lines, and a whole read stays in context for the rest of the session.
- Put that rule in the brief of any subagent that will look at that file: the built-in `Explore` and `Plan` agents do not load this file.
