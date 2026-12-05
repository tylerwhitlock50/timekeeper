import { useQuery } from '@tanstack/react-query';
import type { BudgetState, ClientBudgetStatus } from '@shared';
import { api } from '../api';

/** This month's budget status for every active client that has a budget. */
export function useBudgetStatus(live = false) {
  return useQuery({
    queryKey: ['budget-status'],
    queryFn: () => api.clients.budgetStatus(),
    // A running timer keeps adding hours; refresh so the numbers creep up.
    refetchInterval: live ? 60_000 : false,
  });
}

const STATE_LABEL: Record<BudgetState, string> = {
  ok: 'on track',
  warning: 'nearing budget',
  over: 'over budget',
  'under-pace': 'behind pace',
};

/** 18.5 → "18.5", 20 → "20". */
export const fmtH = (h: number) => String(Math.round(h * 10) / 10);

const monthLabel = (ym: string) =>
  new Date(`${ym}-01T00:00:00`).toLocaleDateString(undefined, { month: 'long' });

/** Progress bar for a client card: used / budget, pace marker, projection. */
export function BudgetBar({ status: s }: { status: ClientBudgetStatus }) {
  return (
    <div className={`budget budget-${s.state}`}>
      <div className="budget-head">
        <span className="budget-k">
          {s.budget_kind === 'retainer' ? 'Retainer' : 'Cap'} · {monthLabel(s.month)}
        </span>
        <span className="budget-v">
          <b>{fmtH(s.used_hours)}</b> / {fmtH(s.budget_hours)} h
        </span>
      </div>
      <div
        className="budget-track"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.min(100, s.percent)}
        aria-label={`${s.percent}% of monthly budget used`}
      >
        <div className="budget-fill" style={{ width: `${Math.min(100, s.percent)}%` }} />
        {s.month_elapsed > 0 && s.month_elapsed < 1 && (
          <div
            className="budget-pace"
            style={{ left: `${s.month_elapsed * 100}%` }}
            title="Where you'd be at an even pace"
          />
        )}
      </div>
      <div className="budget-foot">
        <span>{s.percent}%</span>
        <span>projected {fmtH(s.projected_hours)} h</span>
        <span className="budget-state">{STATE_LABEL[s.state]}</span>
      </div>
    </div>
  );
}

/** Compact one-liner for the timer: "18.5 / 20 h this month". */
export function BudgetLine({ status: s }: { status: ClientBudgetStatus }) {
  return (
    <span className={`budget-line budget-${s.state}`} title={STATE_LABEL[s.state]}>
      {fmtH(s.used_hours)} / {fmtH(s.budget_hours)} h this month
      {s.budget_kind === 'retainer' ? ' (retainer)' : ''}
      {s.state !== 'ok' && ` · ${STATE_LABEL[s.state]}`}
    </span>
  );
}
