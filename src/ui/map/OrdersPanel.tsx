import { useId, useRef, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import type { MapAction } from "../../map";
import { money } from "../format";
import { BUTTON, HINT, LABEL, PRIMARY, TONE } from "../styles";
import { useDialog } from "../useDialog";
import type { BuyoutOption, OrderOption, OrdersView, TeamRow, TeamsView } from "./mapOrders";
import { dragHintFor } from "./walkDrag";

interface AskProps {
  question: string;
  onYes: () => void;
  onNo: () => void;
}

/**
 * A small dialog over the whole page: the question, then "Do it" or "Cancel". Escape cancels. Rendered into the body,
 * so no panel's backdrop filter makes it the containing block of the dialog's fixed box: the screen puts it beside its
 * other dialogs and makes the page behind it inert.
 */
export const Ask = ({ question, onYes, onNo }: AskProps) => {
  const titleId = useId();
  const cancelRef = useRef<HTMLButtonElement | null>(null);
  const cancel = useDialog(onNo, cancelRef);
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/80 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby={titleId}>
      <div className="panel-surface w-full max-w-sm rounded-xl p-4">
        <p id={titleId} className="text-sm text-gray-100">
          {question}
        </p>
        <div className="mt-4 flex justify-end gap-2">
          <button ref={cancelRef} type="button" onClick={cancel} className={`${BUTTON} px-3 py-2 text-sm`}>
            Cancel
          </button>
          <button type="button" onClick={onYes} className={PRIMARY}>
            Do it
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
};

interface OrderButtonProps {
  order: OrderOption;
  onPick: (order: OrderOption) => void;
  /** More under the button, after the reason it is blocked for. */
  children?: ReactNode;
}

/** One order: a button that says what it is and what it costs; blocked, it says why, in the button's title and under it. */
const OrderButton = ({ order, onPick, children }: OrderButtonProps) => (
  <li>
    <button
      type="button"
      disabled={order.blocked !== null}
      title={order.blocked ?? undefined}
      onClick={() => onPick(order)}
      className={`${BUTTON} w-full px-3 py-2 text-left`}
    >
      <span className="block text-sm text-gray-100">{order.label}</span>
      <span className={`${HINT} block`}>{order.detail}</span>
    </button>
    {order.blocked !== null && <p className={`${HINT} ${TONE.caution} mt-0.5 px-1`}>{order.blocked}</p>}
    {children}
  </li>
);

interface GroupProps {
  title: string;
  orders: readonly OrderOption[];
  onPick: (order: OrderOption) => void;
}

const Group = ({ title, orders, onPick }: GroupProps) =>
  orders.length === 0 ? null : (
    <div className="mt-3">
      <h3 className={LABEL}>{title}</h3>
      <ul className="mt-1.5 space-y-1.5">
        {orders.map((order) => (
          <OrderButton key={order.key} order={order} onPick={onPick} />
        ))}
      </ul>
    </div>
  );

interface BuyoutsProps {
  bids: readonly BuyoutOption[];
  onPick: (order: OrderOption) => void;
}

/**
 * The bids for the rivals still in the game (B11): each as the other groups' buttons, and under a bid that can be given
 * what sets its board's chance, one reason a line. A bid that is blocked says only why, as every blocked order does.
 */
const Buyouts = ({ bids, onPick }: BuyoutsProps) =>
  bids.length === 0 ? null : (
    <div className="mt-3">
      <h3 className={LABEL}>Buy out a rival</h3>
      <ul className="mt-1.5 space-y-1.5">
        {bids.map((bid) => (
          <OrderButton key={bid.key} order={bid} onPick={onPick}>
            {bid.blocked === null && (
              <ul className={`${HINT} mt-0.5 list-disc space-y-0.5 pl-6`}>
                {bid.reasons.map((reason) => (
                  <li key={reason}>{reason}</li>
                ))}
              </ul>
            )}
          </OrderButton>
        ))}
      </ul>
    </div>
  );

interface TeamsProps {
  teams: TeamsView;
  hereRef?: RefObject<HTMLUListElement | null>;
  onPick: (order: OrderOption) => void;
  onShow: (tile: number) => void;
  /** A mouse or a trackpad is the pointer: the note says a team can be dragged onto a tile. */
  finePointer: boolean;
}

/** What a row says its team works at: the rate where it stands, and the teams there where the crowd lowers it. */
const worksAt = (row: TeamRow): string => `works at × ${row.rate}${row.crowd === null ? "" : ` with ${row.crowd} teams here`}`;

/** The button a walk is given with, as the fine print names it: the one team's by its name, else any team's. */
const moveButton = (rows: readonly TeamRow[]): string => `"Move ${rows.length === 1 ? rows[0].name : "Dev team …"} here"`;

/**
 * The player's dev teams: how many it holds of how many it may, a row for each with a button that shows it on the map,
 * and what the selected tile offers them. Nothing at all while dev teams are switched off.
 */
const Teams = ({ teams, hereRef, onPick, onShow, finePointer }: TeamsProps) =>
  teams.summary === null ? null : (
    <div className="mt-3">
      <h3 className={LABEL}>Dev teams</h3>
      <p className={`${HINT} mt-1.5`}>{teams.summary}</p>
      {teams.rows.length > 0 && (
        <>
          <ul className="mt-1.5 space-y-1.5">
            {teams.rows.map((row) => (
              <li key={row.number} className="flex items-center gap-2 rounded-lg bg-steel/15 px-3 py-1.5">
                <div className="min-w-0 flex-1">
                  <span className="block text-sm text-gray-100">{row.name}</span>
                  <span className={`${HINT} block`}>
                    {row.place} · {worksAt(row)} · {row.movesLeft} {row.movesLeft === 1 ? "move" : "moves"} left
                  </span>
                </div>
                <button type="button" aria-label={`Show ${row.name}`} onClick={() => onShow(row.tile)} className={`${BUTTON} shrink-0 px-2.5 py-1.5 text-xs`}>
                  Show
                </button>
              </li>
            ))}
          </ul>
          <p className={`${HINT} mt-1.5`}>
            To move a team, select a tile on the map, then press {moveButton(teams.rows)} below. With a team's own tile selected, the tiles it can still reach
            this year are drawn brighter.{dragHintFor(finePointer)}
          </p>
        </>
      )}
      {teams.here.length > 0 && (
        <ul ref={hereRef} data-team-orders className="mt-1.5 space-y-1.5">
          {teams.here.map((order) => (
            <OrderButton key={order.key} order={order} onPick={onPick} />
          ))}
        </ul>
      )}
    </div>
  );

interface OrdersPanelProps {
  view: OrdersView;
  /** A free order, taken at once. */
  onOrder: (action: MapAction) => void;
  /** An order that asks first: the screen asks its question (Ask) and gives the order on "Do it". */
  onAsk: (order: OrderOption) => void;
  /** "Show" on a dev team's row: its tile is the one to select on the map, and to bring into view. */
  onShow: (tile: number) => void;
  /** The dev teams' orders for the selected tile, where the group has any: the screen brings them into view. */
  teamOrdersRef?: RefObject<HTMLUListElement | null>;
  /** A mouse or a trackpad is the pointer (a finger has no drag): the dev teams' note says a team can be dragged. Off when left out. */
  finePointer?: boolean;
}

/**
 * The year's orders: what the selected tile offers, the dev teams, funding, poaching, bids for the rivals, what has been
 * taken, and where the plan leaves the cash.
 */
export const OrdersPanel = ({ view, onOrder, onAsk, onShow, teamOrdersRef, finePointer = false }: OrdersPanelProps) => {
  const pick = (order: OrderOption): void => {
    if (order.confirm === null) onOrder(order.action);
    else onAsk(order);
  };
  return (
    <section aria-label="Orders" data-tutorial="orders" className="panel-surface rounded-xl p-3">
      <h2 className={LABEL}>
        {view.left} of {view.budget} orders left
      </h2>
      <Group title="Here" orders={view.here} onPick={pick} />
      <Teams teams={view.teams} hereRef={teamOrdersRef} onPick={pick} onShow={onShow} finePointer={finePointer} />
      <Group title="Funding" orders={view.funding} onPick={pick} />
      <Group title="Poach from a rival" orders={view.poach} onPick={pick} />
      {view.buyouts !== undefined && <Buyouts bids={view.buyouts} onPick={pick} />}
      {view.taken.length > 0 && (
        <div className="mt-3">
          <h3 className={LABEL}>Taken this year</h3>
          <ul className={`${HINT} mt-1.5 list-disc space-y-0.5 pl-4`}>
            {view.taken.map((line, index) => (
              <li key={`${index}:${line}`}>{line}</li>
            ))}
          </ul>
        </div>
      )}
      <p className={`${HINT} mt-3`}>
        The plan ends the year with <span className="tabular-nums text-gray-100">{money(view.cash.projected)}</span>.
      </p>
      {view.cash.warning !== null && <p className={`${HINT} ${TONE.danger} mt-1`}>{view.cash.warning}</p>}
    </section>
  );
};
