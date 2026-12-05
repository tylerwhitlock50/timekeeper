import { useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { ReportGroup, ReportPeriodRow, ReportTotals } from '@shared';
import { api, type ReportParams } from '../api';
import { fmtMoney, fmtMoneySmart, toDateInput } from '../lib/format';
import { Field, Stat } from '../components/ui';

/* ============================================================
   DATE RANGE PRESETS — all boundaries are local midnights,
   `to` is exclusive.
   ============================================================ */
type Preset = 'month' | 'last-month' | 'quarter' | 'ytd' | '12m' | 'custom';

const PRESETS: { value: Preset; label: string }[] = [
  { value: 'month', label: 'This month' },
  { value: 'last-month', label: 'Last month' },
  { value: 'quarter', label: 'This quarter' },
  { value: 'ytd', label: 'YTD' },
  { value: '12m', label: 'Last 12 months' },
  { value: 'custom', label: 'Custom' },
];

function presetRange(p: Exclude<Preset, 'custom'>, now = new Date()): { from: Date; to: Date } {
  const y = now.getFullYear();
  const m = now.getMonth();
  switch (p) {
    case 'month':
      return { from: new Date(y, m, 1), to: new Date(y, m + 1, 1) };
    case 'last-month':
      return { from: new Date(y, m - 1, 1), to: new Date(y, m, 1) };
    case 'quarter': {
      const q = m - (m % 3);
      return { from: new Date(y, q, 1), to: new Date(y, q + 3, 1) };
    }
    case 'ytd':
      return { from: new Date(y, 0, 1), to: new Date(y, m, now.getDate() + 1) };
    case '12m':
      return { from: new Date(y, m - 11, 1), to: new Date(y, m + 1, 1) };
  }
}

/** Month-sized ranges read better by week; longer ones by month. */
const defaultGroup = (p: Preset): ReportGroup =>
  p === 'month' || p === 'last-month' ? 'week' : 'month';

/** 'YYYY-MM-DD' → local Date (avoids the UTC-midnight shift of new Date(str)). */
function parseDay(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const fmtPct = (n: number) => `${Math.round(n * 100)}%`;

function delta(cur: number, prev: number): string {
  if (prev <= 0) return cur > 0 ? 'no prior-period data' : 'vs prev. period';
  const pct = ((cur - prev) / prev) * 100;
  const sign = pct > 0 ? '+' : pct < 0 ? '−' : '±';
  return `${sign}${Math.abs(Math.round(pct))}% vs prev. period`;
}

export function ReportsPage() {
  const [preset, setPreset] = useState<Preset>('12m');
  const [group, setGroup] = useState<ReportGroup>(defaultGroup('12m'));
  const [clientId, setClientId] = useState<number | ''>('');
  const init = presetRange('12m');
  const [customFrom, setCustomFrom] = useState(toDateInput(init.from));
  const [customTo, setCustomTo] = useState(
    toDateInput(new Date(init.to.getFullYear(), init.to.getMonth(), init.to.getDate() - 1))
  );

  const { data: clients = [] } = useQuery({
    queryKey: ['clients', 'all'],
    queryFn: () => api.clients.list(true),
  });

  // Custom "to" is an inclusive day in the UI; the API wants an exclusive bound.
  let range: { from: Date; to: Date } | null;
  if (preset === 'custom') {
    const to = customTo ? parseDay(customTo) : null;
    range =
      customFrom && to
        ? { from: parseDay(customFrom), to: new Date(to.getFullYear(), to.getMonth(), to.getDate() + 1) }
        : null;
    if (range && range.from >= range.to) range = null;
  } else {
    range = presetRange(preset);
  }

  const params: ReportParams | null = range && {
    from: range.from.toISOString(),
    to: range.to.toISOString(),
    group,
    tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
    client_id: clientId === '' ? undefined : clientId,
  };

  const { data, isLoading, error } = useQuery({
    // Under ['entries', …] so entry edits / timer stops refresh the report.
    queryKey: ['entries', 'report', params],
    queryFn: () => api.reports.summary(params!),
    enabled: params != null,
    placeholderData: keepPreviousData,
  });

  const pickPreset = (p: Preset) => {
    setPreset(p);
    if (p !== 'custom') setGroup(defaultGroup(p));
  };

  const t = data?.totals;
  const prev = data?.previous;
  const empty = data && data.totals.entry_count === 0;

  return (
    <div className="view-inner fadein">
      <div className="phead">
        <div>
          <div className="eyebrow">Insights</div>
          <h1>Reports</h1>
          <p>Where your hours go, what they earn, and how much is still waiting to be billed.</p>
        </div>
      </div>

      <div className="panel panel-pad" style={{ marginBottom: 18 }}>
        <div className="filterbar">
          <Field label="Range">
            <span className="seg rpt-presets">
              {PRESETS.map((p) => (
                <button
                  key={p.value}
                  type="button"
                  className={p.value === preset ? 'on' : ''}
                  onClick={() => pickPreset(p.value)}
                >
                  {p.label}
                </button>
              ))}
            </span>
          </Field>
          {preset === 'custom' && (
            <>
              <Field label="From">
                <input
                  type="date"
                  className="inp mono"
                  value={customFrom}
                  max={customTo || undefined}
                  onChange={(e) => setCustomFrom(e.target.value)}
                />
              </Field>
              <Field label="To">
                <input
                  type="date"
                  className="inp mono"
                  value={customTo}
                  min={customFrom || undefined}
                  onChange={(e) => setCustomTo(e.target.value)}
                />
              </Field>
            </>
          )}
          <Field label="Group by">
            <span className="seg">
              {(['week', 'month'] as const).map((g) => (
                <button
                  key={g}
                  type="button"
                  className={g === group ? 'on' : ''}
                  onClick={() => setGroup(g)}
                >
                  {g === 'week' ? 'Week' : 'Month'}
                </button>
              ))}
            </span>
          </Field>
          <Field label="Client">
            <select
              className="inp"
              value={clientId}
              onChange={(e) => setClientId(e.target.value ? Number(e.target.value) : '')}
            >
              <option value="">All clients</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                  {c.archived ? ' (archived)' : ''}
                </option>
              ))}
            </select>
          </Field>
          {range && (
            <div className="summary">
              {range.from.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}
              {' – '}
              {new Date(range.to.getTime() - 1).toLocaleDateString(undefined, {
                month: 'short',
                day: 'numeric',
                year: 'numeric',
              })}
            </div>
          )}
        </div>
      </div>

      {!range && <div className="panel empty">Pick a valid date range.</div>}
      {error && <div className="panel empty">Couldn’t load report: {(error as Error).message}</div>}
      {range && isLoading && <div className="panel empty">Crunching numbers…</div>}

      {t && prev && data && (
        <>
          <StatStrip t={t} prev={prev} />

          {empty ? (
            <div className="panel empty">No completed time entries in this range.</div>
          ) : (
            <>
              <PeriodChart rows={data.by_period} group={data.range.group} />

              <div className="section-title">By client</div>
              <section className="panel" style={{ marginBottom: 30 }}>
                <table className="tbl">
                  <thead>
                    <tr>
                      <th>Client</th>
                      <th style={{ width: '28%' }}>Share of hours</th>
                      <th className="num">Hours</th>
                      <th className="num">Amount</th>
                      <th className="num">Billed</th>
                      <th className="num">Unbilled</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.by_client.map((c) => (
                      <tr key={c.client_id}>
                        <td className="strong">{c.client_name}</td>
                        <td>
                          <ShareBar share={c.share} />
                        </td>
                        <td className="num">{c.hours.toFixed(2)}</td>
                        <td className="num strong">{fmtMoney(c.amount)}</td>
                        <td className="num faint">{fmtMoney(c.billed)}</td>
                        <td className={'num' + (c.unbilled > 0 ? ' rpt-unbilled' : ' faint')}>
                          {fmtMoney(c.unbilled)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>

              <div className="rpt-split">
                <div>
                  <div className="section-title">Top projects</div>
                  <section className="panel">
                    <table className="tbl">
                      <thead>
                        <tr>
                          <th>Project</th>
                          <th style={{ width: '26%' }}>Share</th>
                          <th className="num">Hours</th>
                          <th className="num">Amount</th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.by_project.map((p) => (
                          <tr key={`${p.client_id}-${p.project_id ?? 'none'}`}>
                            <td>
                              <div className={p.project_name ? 'strong' : 'faint'}>
                                {p.project_name ?? 'No project'}
                              </div>
                              <div className="cell-sub" style={{ fontSize: 12, marginTop: 2 }}>
                                {p.client_name}
                              </div>
                            </td>
                            <td>
                              <ShareBar share={p.share} />
                            </td>
                            <td className="num">{p.hours.toFixed(2)}</td>
                            <td className="num strong">{fmtMoneySmart(p.amount)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </section>
                </div>
                <div>
                  <div className="section-title">By weekday</div>
                  <WeekdayBars rows={data.by_weekday} />
                </div>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}

/* ============================================================
   STAT STRIP
   ============================================================ */
function StatStrip({ t, prev }: { t: ReportTotals; prev: ReportTotals }) {
  const billedPct = t.amount > 0 ? t.billed / t.amount : 0;
  return (
    <div className="stat-strip" style={{ marginBottom: 22 }}>
      <Stat
        k="Hours"
        icon="timer"
        value={t.hours.toFixed(1)}
        unit="h"
        sub={`${t.entry_count} entries · ${delta(t.hours, prev.hours)}`}
      />
      <Stat
        k="Revenue"
        icon="dollar"
        value={fmtMoneySmart(Math.round(t.amount))}
        sub={delta(t.amount, prev.amount)}
        hot
      />
      <Stat
        k="Effective rate"
        icon="trend"
        value={t.effective_rate == null ? '—' : fmtMoneySmart(Math.round(t.effective_rate))}
        unit={t.effective_rate == null ? undefined : '/h'}
        sub={
          prev.effective_rate == null || t.effective_rate == null
            ? `${t.client_count} client${t.client_count === 1 ? '' : 's'}`
            : `prev. ${fmtMoneySmart(Math.round(prev.effective_rate))}/h`
        }
      />
      <Stat
        k="Unbilled"
        icon="invoice"
        value={fmtMoneySmart(Math.round(t.unbilled))}
        sub={`${fmtPct(billedPct)} of range billed`}
      />
    </div>
  );
}

/* ============================================================
   SHARE BAR
   ============================================================ */
function ShareBar({ share }: { share: number }) {
  return (
    <div className="share">
      <div className="share-track">
        <i style={{ width: `${Math.max(share > 0 ? 2 : 0, share * 100)}%` }} />
      </div>
      <span className="share-pct">{fmtPct(share)}</span>
    </div>
  );
}

/* ============================================================
   PERIOD CHART — plain CSS bars, no chart dependency.
   Revenue view stacks billed (accent) under unbilled (live).
   ============================================================ */
function niceMax(n: number): number {
  if (n <= 0) return 1;
  const mag = 10 ** Math.floor(Math.log10(n));
  const step = [1, 2, 2.5, 5, 10].find((s) => s * mag >= n) ?? 10;
  return step * mag;
}

function periodLabel(row: ReportPeriodRow, group: ReportGroup, i: number): string {
  const d = parseDay(row.period_start);
  if (group === 'week') return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  const mon = d.toLocaleDateString(undefined, { month: 'short' });
  return i === 0 || d.getMonth() === 0 ? `${mon} ’${String(d.getFullYear()).slice(2)}` : mon;
}

function PeriodChart({ rows, group }: { rows: ReportPeriodRow[]; group: ReportGroup }) {
  const [metric, setMetric] = useState<'amount' | 'hours'>('amount');
  const [hover, setHover] = useState<number | null>(null);

  const values = rows.map((r) => (metric === 'amount' ? r.amount : r.hours));
  const max = niceMax(Math.max(0, ...values));
  const fmtVal = (v: number) => (metric === 'amount' ? fmtMoneySmart(Math.round(v)) : `${v.toFixed(1)}h`);
  // Thin out x labels so they never collide (~12 max).
  const every = Math.max(1, Math.ceil(rows.length / 12));
  const focus = hover != null ? rows[hover] : null;

  return (
    <section className="panel" style={{ marginBottom: 30 }}>
      <div className="panel-head">
        <h3>
          {metric === 'amount' ? 'Revenue' : 'Hours'} by {group}
        </h3>
        <span className="ph-meta rpt-focus">
          {focus
            ? `${parseDay(focus.period_start).toLocaleDateString(undefined, {
                month: 'short',
                day: group === 'week' ? 'numeric' : undefined,
                year: 'numeric',
              })} · ${focus.hours.toFixed(2)}h · ${fmtMoney(focus.amount)}`
            : metric === 'amount' && (
                <span className="rpt-legend">
                  <i className="billed" /> Billed <i className="unbilled" /> Unbilled
                </span>
              )}
        </span>
        <span className="seg">
          <button type="button" className={metric === 'amount' ? 'on' : ''} onClick={() => setMetric('amount')}>
            Revenue
          </button>
          <button type="button" className={metric === 'hours' ? 'on' : ''} onClick={() => setMetric('hours')}>
            Hours
          </button>
        </span>
      </div>
      <div className="panel-pad">
        <div className="chart">
          <div className="chart-axis">
            <span>{fmtVal(max)}</span>
            <span>{fmtVal(max / 2)}</span>
            <span>{fmtVal(0)}</span>
          </div>
          <div className="chart-plot" onMouseLeave={() => setHover(null)}>
            <div className="chart-grid">
              <i />
              <i />
              <i />
            </div>
            <div className="chart-bars">
              {rows.map((r, i) => {
                const v = values[i];
                const total = (v / max) * 100;
                const billed = metric === 'amount' ? (r.billed / max) * 100 : 0;
                return (
                  <div
                    key={r.period_start}
                    className={'chart-col' + (hover === i ? ' on' : '')}
                    onMouseEnter={() => setHover(i)}
                    onClick={() => setHover(i)}
                    title={`${r.period_start}: ${r.hours.toFixed(2)}h · ${fmtMoney(r.amount)}`}
                  >
                    <div className="chart-bar" style={{ height: `${total}%` }}>
                      {metric === 'amount' ? (
                        <>
                          <i className="unbilled" style={{ flexGrow: Math.max(0, total - billed) }} />
                          <i className="billed" style={{ flexGrow: billed }} />
                        </>
                      ) : (
                        <i className="billed" style={{ flexGrow: 1 }} />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
          <div />
          <div className="chart-x">
            {rows.map((r, i) => (
              <span key={r.period_start}>{i % every === 0 ? periodLabel(r, group, i) : ''}</span>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

/* ============================================================
   WEEKDAY BARS
   ============================================================ */
function WeekdayBars({ rows }: { rows: { weekday: number; hours: number }[] }) {
  const max = Math.max(0, ...rows.map((r) => r.hours));
  const total = rows.reduce((s, r) => s + r.hours, 0);
  return (
    <section className="panel panel-pad">
      <div className="wkday">
        {rows.map((r) => (
          <div className="wkday-row" key={r.weekday}>
            <span className="wkday-k">{WEEKDAYS[r.weekday - 1]}</span>
            <div className="share-track">
              <i style={{ width: `${max > 0 ? (r.hours / max) * 100 : 0}%` }} />
            </div>
            <span className="wkday-v">{r.hours.toFixed(1)}h</span>
          </div>
        ))}
      </div>
      <div className="cell-sub mono" style={{ fontSize: 11.5, marginTop: 14 }}>
        {total > 0
          ? `Weekend: ${fmtPct((rows[5].hours + rows[6].hours) / total)} of hours`
          : 'No hours in range'}
      </div>
    </section>
  );
}
