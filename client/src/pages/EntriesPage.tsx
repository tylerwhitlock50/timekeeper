import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { TimeEntry } from '@shared';
import { api, type EntryFilters } from '../api';
import { EntryForm } from '../components/EntryForm';
import { fmtDateShort, fmtMoney, fmtMoneySmart, fmtTime } from '../lib/format';
import { Field, Icon, useToast } from '../components/ui';

export function EntriesPage() {
  const qc = useQueryClient();
  const toast = useToast();
  const [clientId, setClientId] = useState<number | ''>('');
  const [billed, setBilled] = useState<'' | 'true' | 'false'>('');
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<TimeEntry | null>(null);
  const [showForm, setShowForm] = useState(false);

  const { data: clients = [] } = useQuery({
    queryKey: ['clients'],
    queryFn: () => api.clients.list(),
  });

  const filters: EntryFilters = {
    client_id: clientId === '' ? undefined : clientId,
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

  // Completed entries only; search filters client-side on description/client.
  let rows = entries.filter((e) => e.ended_at != null);
  if (search.trim()) {
    const q = search.toLowerCase();
    rows = rows.filter(
      (e) =>
        (e.description ?? '').toLowerCase().includes(q) ||
        e.client_name.toLowerCase().includes(q)
    );
  }

  const totalHours = rows.reduce((s, e) => s + (e.hours ?? 0), 0);
  const totalAmount = rows.reduce((s, e) => s + (e.amount ?? 0), 0);

  return (
    <div className="view-inner fadein">
      <div className="phead">
        <div>
          <div className="eyebrow">Log</div>
          <h1>Time entries</h1>
          <p>Every tracked session. Filter, edit, and get them ready to bill.</p>
        </div>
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

      <div className="panel panel-pad" style={{ marginBottom: 18 }}>
        <div className="filterbar">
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
                </option>
              ))}
            </select>
          </Field>
          <Field label="Status">
            <select
              className="inp"
              value={billed}
              onChange={(e) => setBilled(e.target.value as '' | 'true' | 'false')}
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
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Description or client…"
            />
          </Field>
          <div className="summary">
            <b>{rows.length}</b> entries · <b>{totalHours.toFixed(2)}h</b> ·{' '}
            <b>{fmtMoney(totalAmount)}</b>
          </div>
        </div>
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
