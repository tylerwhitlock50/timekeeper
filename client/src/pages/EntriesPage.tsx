import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { TimeEntry } from '@shared';
import { api, type EntryFilters } from '../api';
import { EntryForm } from '../components/EntryForm';
import { fmtDateShort, fmtMoney, fmtMoneySmart, fmtTime, toDateInput } from '../lib/format';
import { RANGE_PRESETS, describeRange, isRangeKey, resolveRange, type RangeKey } from '../lib/ranges';
import { Field, Icon, Stat, useToast } from '../components/ui';

export function EntriesPage() {
  const qc = useQueryClient();
  const toast = useToast();
  const [editing, setEditing] = useState<TimeEntry | null>(null);
  const [showForm, setShowForm] = useState(false);

  // Filters live in the URL so a view is linkable and survives reload.
  const [params, setParams] = useSearchParams();
  const rangeParam = params.get('range');
  const range: RangeKey = isRangeKey(rangeParam) ? rangeParam : 'all';
  const customFrom = params.get('from') ?? '';
  const customTo = params.get('to') ?? '';
  const clientId = Number(params.get('client')) || '';
  const projectId = (clientId && Number(params.get('project'))) || '';
  const statusParam = params.get('status');
  const billed = statusParam === 'true' || statusParam === 'false' ? statusParam : '';
  const search = params.get('q') ?? '';

  const setFilters = (patch: Record<string, string | number | null>) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        for (const [k, v] of Object.entries(patch)) {
          if (v === null || v === '') next.delete(k);
          else next.set(k, String(v));
        }
        return next;
      },
      { replace: true }
    );

  const { data: clients = [] } = useQuery({
    queryKey: ['clients'],
    queryFn: () => api.clients.list(),
  });
  const { data: projects = [] } = useQuery({
    queryKey: ['projects', clientId],
    queryFn: () => api.projects.list(clientId as number),
    enabled: clientId !== '',
  });

  const dates = resolveRange(range, { from: customFrom, to: customTo });
  const filters: EntryFilters = {
    client_id: clientId === '' ? undefined : clientId,
    project_id: projectId === '' ? undefined : projectId,
    from: dates.from?.toISOString(),
    to: dates.to?.toISOString(),
    billed: billed === '' ? undefined : billed,
  };

  const { data: entries = [] } = useQuery({
    queryKey: ['entries', filters],
    queryFn: () => api.entries.list(filters),
  });

  const remove = useMutation({
    mutationFn: api.entries.remove,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['entries'] });
      toast('Entry deleted');
    },
    onError: (err) => alert(err.message),
  });

  // Completed entries only; search filters client-side on description/client
  // (the CSV export applies the same match server-side via `q`).
  let rows = entries.filter((e) => e.ended_at != null);
  if (search.trim()) {
    const q = search.trim().toLowerCase();
    rows = rows.filter(
      (e) =>
        (e.description ?? '').toLowerCase().includes(q) ||
        e.client_name.toLowerCase().includes(q)
    );
  }

  const sum = (list: TimeEntry[], k: 'hours' | 'amount') =>
    list.reduce((s, e) => s + (e[k] ?? 0), 0);
  const billedRows = rows.filter((e) => e.invoice_id != null);
  const unbilledRows = rows.filter((e) => e.invoice_id == null);
  const totalHours = sum(rows, 'hours');
  const totalAmount = sum(rows, 'amount');

  const exportUrl = api.entries.exportUrl({ ...filters, q: search.trim() || undefined });
  const hasFilters = params.toString() !== '';

  const pickRange = (key: RangeKey) => {
    if (key === 'custom') {
      // Seed the custom inputs from whatever range was showing.
      const seed = range === 'all' ? resolveRange('month') : dates;
      setFilters({
        range: key,
        from: customFrom || (seed.from ? toDateInput(seed.from) : null),
        to:
          customTo ||
          (seed.to ? toDateInput(new Date(seed.to.getTime() - 86_400_000 / 2)) : null),
      });
    } else {
      setFilters({ range: key === 'all' ? null : key, from: null, to: null });
    }
  };

  return (
    <div className="view-inner fadein">
      <div className="phead">
        <div>
          <div className="eyebrow">Log</div>
          <h1>Time entries</h1>
          <p>Every tracked session. Filter, edit, and get them ready to bill.</p>
        </div>
        <div className="phead-actions">
          <a className="btn ghost" href={exportUrl} download title="Download the filtered entries as CSV">
            <Icon name="download" size={15} />
            Export CSV
          </a>
          <button
            className="btn primary"
            onClick={() => {
              setEditing(null);
              setShowForm(true);
            }}
          >
            <Icon name="plus" size={15} />
            Add entry
          </button>
        </div>
      </div>

      <div className="panel panel-pad" style={{ marginBottom: 18 }}>
        <div className="filterbar">
          <Field label="Date range">
            <select
              className="inp"
              value={range}
              onChange={(e) => pickRange(e.target.value as RangeKey)}
            >
              {RANGE_PRESETS.map((p) => (
                <option key={p.key} value={p.key}>
                  {p.label}
                </option>
              ))}
            </select>
          </Field>
          {range === 'custom' && (
            <>
              <Field label="From">
                <input
                  className="inp"
                  type="date"
                  value={customFrom}
                  max={customTo || undefined}
                  onChange={(e) => setFilters({ from: e.target.value })}
                />
              </Field>
              <Field label="To">
                <input
                  className="inp"
                  type="date"
                  value={customTo}
                  min={customFrom || undefined}
                  onChange={(e) => setFilters({ to: e.target.value })}
                />
              </Field>
            </>
          )}
          <Field label="Client">
            <select
              className="inp"
              value={clientId}
              onChange={(e) => setFilters({ client: e.target.value, project: null })}
            >
              <option value="">All clients</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </Field>
          {clientId !== '' && projects.length > 0 && (
            <Field label="Project">
              <select
                className="inp"
                value={projectId}
                onChange={(e) => setFilters({ project: e.target.value })}
              >
                <option value="">All projects</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <Field label="Status">
            <select
              className="inp"
              value={billed}
              onChange={(e) => setFilters({ status: e.target.value })}
            >
              <option value="">All</option>
              <option value="false">Unbilled</option>
              <option value="true">Billed</option>
            </select>
          </Field>
          <Field label="Search">
            <input
              className="inp"
              value={search}
              onChange={(e) => setFilters({ q: e.target.value })}
              placeholder="Description or client…"
            />
          </Field>
          <div className="summary">
            <b>{describeRange(dates)}</b>
            {hasFilters && (
              <>
                {' · '}
                <button className="lbtn" onClick={() => setParams({}, { replace: true })}>
                  Clear filters
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      <div className="stat-strip" style={{ marginBottom: 18 }}>
        <Stat
          k="Hours"
          icon="timer"
          value={totalHours.toFixed(2)}
          unit="h"
          sub={`${rows.length} ${rows.length === 1 ? 'entry' : 'entries'}`}
        />
        <Stat k="Amount" icon="dollar" value={fmtMoney(totalAmount)} sub={describeRange(dates)} />
        <Stat
          k="Billed"
          icon="invoice"
          value={fmtMoney(sum(billedRows, 'amount'))}
          sub={`${sum(billedRows, 'hours').toFixed(2)}h · ${billedRows.length} entries`}
        />
        <Stat
          k="Unbilled"
          icon="hourglass"
          value={fmtMoney(sum(unbilledRows, 'amount'))}
          sub={`${sum(unbilledRows, 'hours').toFixed(2)}h · ${unbilledRows.length} entries`}
        />
      </div>

      <section className="panel">
        <table className="tbl">
          <thead>
            <tr>
              <th>Date</th>
              <th>Client / Project</th>
              <th>Description</th>
              <th className="num">Hours</th>
              <th className="num">Rate</th>
              <th className="num">Amount</th>
              <th>Status</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((e) => (
              <tr key={e.id}>
                <td className="mono faint">
                  {fmtDateShort(e.started_at)}
                  <div style={{ fontSize: 11 }}>{fmtTime(e.started_at)}</div>
                </td>
                <td>
                  <span className="strong">{e.client_name}</span>
                  {e.project_name && (
                    <div className="cell-sub" style={{ fontSize: 12 }}>
                      {e.project_name}
                    </div>
                  )}
                </td>
                <td>{e.description || <span className="faint">—</span>}</td>
                <td className="num strong">{(e.hours ?? 0).toFixed(2)}</td>
                <td className="num faint">{fmtMoneySmart(e.rate)}</td>
                <td className="num strong">{fmtMoney(e.amount ?? 0)}</td>
                <td>
                  {e.invoice_id ? (
                    <span className="badge pos">{e.invoice_number}</span>
                  ) : (
                    <span className="badge">Unbilled</span>
                  )}
                </td>
                <td className="row-actions">
                  {!e.invoice_id && (
                    <>
                      <button
                        className="lbtn"
                        onClick={() => {
                          setEditing(e);
                          setShowForm(true);
                        }}
                      >
                        Edit
                      </button>
                      <button
                        className="lbtn danger"
                        onClick={() => {
                          if (confirm('Delete this entry?')) remove.mutate(e.id);
                        }}
                      >
                        Delete
                      </button>
                    </>
                  )}
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={8}>
                  <div className="empty">No entries match these filters.</div>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </section>

      {showForm && <EntryForm entry={editing} onClose={() => setShowForm(false)} />}
    </div>
  );
}
