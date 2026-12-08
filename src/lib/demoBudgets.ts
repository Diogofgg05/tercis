import type {Budget} from '../types';
import {DEMO_BUDGETS} from '../demoData';
import {readPreference} from './browserStorage';
const DEMO_KEY = 'tercis:demo:budgets:v2';

export function readDemoBudgets(): Budget[] {
  try {
    const raw = readPreference(DEMO_KEY);
    if (raw) { const parsed: unknown = JSON.parse(raw); if (Array.isArray(parsed)) return parsed as Budget[]; }
  } catch { /* recover from interrupted demo storage */ }
  return DEMO_BUDGETS.map(b => ({ ...b, items: (b.items || []).map(i => ({ ...i })) }));
}
export function saveDemoBudgets(budgets: Budget[]) { localStorage.setItem(DEMO_KEY, JSON.stringify(budgets)); }
