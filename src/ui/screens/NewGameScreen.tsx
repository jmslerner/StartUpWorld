import { useId, useMemo, useState, type FormEvent } from "react";
import { CAREER, MAP_CAREER } from "../../config";
import { yearOf } from "../../engine/career";
import { useGame } from "../../state/useGame";
import { HowToPlay } from "../components/HowToPlay";
import { Segmented } from "../components/Segmented";
import { SoundMenu } from "../components/SoundMenu";
import { mapHelp } from "../map/mapHelp";
import { mapCareerHere, menuModes, resumeButtons, startTarget, type MenuMode, type ResumeButton } from "../menu";
import { SFX } from "../sound";
import { BUTTON, HINT, LABEL, PRIMARY } from "../styles";
import { appMapPlay, useMapPlay } from "../useMapPlay";

const MAX_SEED = 2_000_000_000;

/**
 * The first screen: choose the mode, name the company, read the rules, start, or resume a saved game. On a desktop
 * that can draw the map, Career is the map career and Classic career today's; elsewhere it is as it always was.
 */
export const NewGameScreen = () => {
  const startGame = useGame((state) => state.startGame);
  const startCareer = useGame((state) => state.startCareer);
  const resume = useGame((state) => state.resume);
  const configs = useGame((state) => state.configs);
  const resumable = useGame((state) => state.resumable);
  const preferred = useGame((state) => state.preferred);
  const mapPoint = useMapPlay((state) => state.point);
  const refused = useMapPlay((state) => state.refused);
  // The page's one probe, asked once and kept.
  const mapCareer = mapCareerHere();
  const modes = useMemo(() => menuModes(mapCareer), [mapCareer]);
  const resumes = useMemo(
    () => resumeButtons({ mapCareer, race: resumable.race, career: resumable.career, map: mapPoint, config: CAREER }),
    [mapCareer, resumable, mapPoint],
  );
  const mapHelpSections = useMemo(() => mapHelp(MAP_CAREER), []);
  const [mode, setMode] = useState<MenuMode>(preferred);
  const [name, setName] = useState("");
  const [seedText, setSeedText] = useState("");
  const nameId = useId();
  const seedId = useId();

  const typedSeed = Number(seedText);
  const seedIsValid = seedText.trim() === "" || (Number.isInteger(typedSeed) && typedSeed >= 1 && typedSeed <= MAX_SEED);

  const target = startTarget(mode, mapCareer);
  const config = target === "race" ? configs.race : configs.career;
  const career = configs.career.career;
  const saved = target === "map" ? mapPoint : resumable[target];

  const start = (event: FormEvent) => {
    event.preventDefault();
    if (!seedIsValid) return;
    // A game is its seed plus the plans made: the same seed deals the same rivals and events.
    const seed = seedText.trim() === "" ? 1 + Math.floor(Math.random() * MAX_SEED) : typedSeed;
    SFX.opportunity();
    if (target === "map") appMapPlay().getState().open({ kind: "new", name, seed });
    else if (target === "career") startCareer(name, seed);
    else startGame(name, seed);
  };

  const onResume = (button: ResumeButton) => {
    if (button.key === "map") appMapPlay().getState().open({ kind: "resume" });
    else resume(button.key);
  };

  return (
    <main className="mx-auto flex min-h-[100dvh] w-full max-w-2xl flex-col justify-center gap-3 px-3 py-6">
      <section className="panel-surface rounded-xl px-4 py-5 sm:px-6">
        <div className="flex items-center justify-between gap-3">
          <p className={LABEL}>StartUpWorld</p>
          <SoundMenu />
        </div>
        {resumes.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {resumes.map((button) => (
              <button key={button.key} type="button" onClick={() => onResume(button)} className={`${BUTTON} px-3 py-2 text-xs`}>
                {button.label}
              </button>
            ))}
          </div>
        )}
        {refused && <p className={`${HINT} mt-3`}>Your saved map career was made by an older version of the game and cannot be resumed.</p>}

        <div className="mt-3">
          <Segmented label="Mode" options={modes} selected={mode} onSelect={setMode} />
        </div>

        {target === "map" ? (
          <>
            <h1 className="mt-3 text-xl font-semibold leading-tight text-gray-100 sm:text-2xl">Build a company across a map, from 1990 to 2038.</h1>
            <p className="mt-2 text-sm leading-relaxed text-mist">
              Choose the city of your headquarters, open offices in others and win the users round them, against three rivals. Play {MAP_CAREER.game.maxTurns} years, one at a time; the largest founder&apos;s stake after{" "}
              {yearOf(MAP_CAREER.game.maxTurns, MAP_CAREER.career)} wins.
            </p>
          </>
        ) : target === "career" && career !== undefined ? (
          <>
            <h1 className="mt-3 text-xl font-semibold leading-tight text-gray-100 sm:text-2xl">Run one company from 1990 to 2038.</h1>
            <p className="mt-2 text-sm leading-relaxed text-mist">
              Play {config.game.maxTurns} years, one at a time, from a garage through eight eras of technology. Go public when you choose; survive one rescue; the largest founder&apos;s stake after{" "}
              {yearOf(config.game.maxTurns, career)} wins.
            </p>
          </>
        ) : (
          <>
            <h1 className="mt-3 text-xl font-semibold leading-tight text-gray-100 sm:text-2xl">Run a startup against three rivals.</h1>
            <p className="mt-2 text-sm leading-relaxed text-mist">
              One turn is a quarter. You have {config.game.maxTurns} of them to take your company public before a blitzscaler, a bootstrapper or the incumbent gets there first.
            </p>
          </>
        )}

        <form onSubmit={start} className="mt-5">
          <label htmlFor={nameId} className="block text-sm text-gray-100">
            Name your startup
          </label>
          <div className="mt-1.5 flex flex-col gap-2 sm:flex-row">
            {/* 16px on phones: iOS zooms in on a text box under 16px, and keeps the zoom for the whole game. */}
            <input
              id={nameId}
              type="text"
              value={name}
              maxLength={24}
              autoComplete="off"
              placeholder="Your Startup"
              onChange={(event) => setName(event.target.value)}
              className="min-w-0 flex-1 rounded-lg border border-white/10 bg-black/30 px-3 py-2.5 text-base text-gray-100 sm:text-sm placeholder:text-mist/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-neon/70"
            />
            <button type="submit" disabled={!seedIsValid} className={PRIMARY}>
              {target === "map" ? "Choose your city" : target === "career" ? "Start in 1990" : "Start the first quarter"}
            </button>
          </div>
          {saved !== null && <p className={`${HINT} mt-1.5`}>Starting anew replaces the saved one.</p>}

          <details className="mt-3">
            <summary className={`${HINT} cursor-pointer select-none`}>Replay a game with its seed</summary>
            <label htmlFor={seedId} className={`${HINT} mt-2 block`}>
              A seed fixes the rivals and the events. Leave it empty for a new game.
            </label>
            <input
              id={seedId}
              type="text"
              inputMode="numeric"
              value={seedText}
              placeholder="for example 20417"
              onChange={(event) => setSeedText(event.target.value)}
              aria-invalid={!seedIsValid}
              className="mt-1.5 w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-base text-gray-100 sm:text-sm placeholder:text-mist/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-neon/70 sm:w-56"
            />
            {!seedIsValid && <p className="mt-1 text-xs text-amber-400">A seed is a whole number from 1 to {MAX_SEED.toLocaleString("en-US")}.</p>}
          </details>
        </form>
      </section>

      <section className="panel-surface rounded-xl px-4 py-5 sm:px-6">
        <h2 className={`${LABEL} mb-3`}>How to play</h2>
        {target === "map" ? <HowToPlay config={MAP_CAREER} sections={mapHelpSections} /> : <HowToPlay config={config} />}
      </section>
    </main>
  );
};
