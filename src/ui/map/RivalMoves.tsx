import { useEffect, useRef, type RefObject } from "react";
import { LABEL, PRIMARY } from "../styles";

interface RivalMovesProps {
  /** Each rival's lines on show so far, in the order they moved. */
  beats: readonly (readonly string[])[];
  /** The year in words: "1990". */
  year: string;
  /** Show the end at once. */
  onSkip: () => void;
  /** The strip itself, so the cities' labels stay clear of it. */
  stripRef: RefObject<HTMLElement | null>;
}

/** The strip over the map while the rivals move: each rival's public moves as they come, and "Skip". */
export const RivalMoves = ({ beats, year, onSkip, stripRef }: RivalMovesProps) => {
  const skipRef = useRef<HTMLButtonElement | null>(null);
  // Skip has the focus while the rivals move, as it has while the career's year plays out.
  useEffect(() => {
    skipRef.current?.focus({ preventScroll: true });
  }, []);
  return (
    <section ref={stripRef} aria-label="Your rivals move" className="panel-surface absolute inset-x-3 top-3 z-10 mx-auto flex max-w-xl items-start gap-3 rounded-xl px-3 py-2.5">
      <div role="status" className="min-w-0 flex-1 text-xs">
        <p className={LABEL}>Your rivals move · {year}</p>
        <ul className="mt-1 space-y-0.5 text-gray-100">
          {beats.flat().map((line, index) => (
            <li key={`${index}:${line}`}>{line}</li>
          ))}
        </ul>
      </div>
      <button ref={skipRef} type="button" onClick={onSkip} className={`${PRIMARY} shrink-0`}>
        Skip
      </button>
    </section>
  );
};
