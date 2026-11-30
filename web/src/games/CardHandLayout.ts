/** Keep every card inside its hand, with readable large cards and rank overlap. */
export function cardHandFrame(width: number, count: number, maximum = 112) {
  const card = Math.max(1, Math.min(maximum, width));
  const step =
    count > 1 ? Math.max(0, Math.min(card + 6, (width - card) / (count - 1))) : 0;
  const used = card + Math.max(0, count - 1) * step;
  return { card, step, inset: Math.max(0, (width - used) / 2) };
}
