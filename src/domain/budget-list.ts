import type { Budget } from '../types';

/** Local draft reference, not a server-side sequence or uniqueness guarantee. */
export function buildBudgetReference(budgets: readonly Pick<Budget,'ref'>[], now: Date, uniqueId: string): string {
  const prefix = `ORC-${now.getFullYear()}-`;
  let max = 0n;
  for (const budget of budgets) {
    if (!budget.ref?.startsWith(prefix)) continue;
    const match = budget.ref.slice(prefix.length).match(/^(\d+)/);
    if (!match) continue;
    const value = BigInt(match[1]);
    if (value > max) max = value;
  }
  return `${prefix}${String(max + 1n).padStart(4, '0')}-${uniqueId.slice(0, 6).toUpperCase()}`;
}

/** A continuation can only use the cursor of the last successfully loaded page. */
export function canAppendBudgetPage(input: {
  reading: boolean;
  appending: boolean;
  hasCursor: boolean;
  cursorFilter: string;
  requestedFilter: string;
}): boolean {
  return !input.reading && !input.appending && input.hasCursor && input.cursorFilter === input.requestedFilter;
}

/** Preserve ordering and replace existing rows by ID in linear time. */
export function mergeBudgetPage<T extends { id: string }>(previous: readonly T[], loaded: readonly T[]): T[] {
  const loadedIds = new Set(loaded.map(row => row.id));
  return [...previous.filter(row => !loadedIds.has(row.id)), ...loaded];
}
