// An order that asks first ("Spend $40K on a campaign?"): the question belongs to the year and the career it was
// asked in. Once that year has ended, the rivals are moving or the career has gone, the question is gone too, so "Do
// it" never applies an order in another year, at another price.

import type { OrderOption } from "./mapOrders";

/** An order whose question is open, with the year and the career it was asked in. */
export interface AskedOrder {
  readonly order: OrderOption;
  readonly turn: number;
  readonly career: number;
}

/** The screen as it stands: the year on show (null with none), the career's number, and whether orders can be given now. */
export interface OrderMoment {
  readonly turn: number | null;
  readonly career: number;
  readonly planning: boolean;
}

/** The question for an order that asks one, in the year and career on show; null for a free order or when no order can be given. */
export const askOrder = (order: OrderOption, now: OrderMoment): AskedOrder | null =>
  order.confirm === null || !now.planning || now.turn === null ? null : { order, turn: now.turn, career: now.career };

/** The question still open: null once its year has ended, its career has gone, or orders can no longer be given. */
export const openQuestion = (asked: AskedOrder | null, now: OrderMoment): AskedOrder | null =>
  asked !== null && now.planning && now.turn === asked.turn && now.career === asked.career ? asked : null;
