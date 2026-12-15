/**
 * How many people an outing has, said the same way on every screen: those who entered count, and those still
 * waiting to enter are named apart, so the number is never two numbers.
 */
export function peopleLabel(joined: number, waiting = 0): string {
  const base = `${joined} ${joined === 1 ? "pessoa" : "pessoas"}`;
  return waiting > 0 ? `${base} · ${waiting} aguardando entrar` : base;
}
