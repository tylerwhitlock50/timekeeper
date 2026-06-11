import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { TimeEntry } from '@shared';
import { api, type EntryFilters } from '../api';
import { EntryForm } from '../components/EntryForm';
import { fmtDate, fmtHours, fmtMoney, fmtTime } from '../lib/format';

export function EntriesPage() {
  const qc = useQueryClient();
  const [clientId, setClientId] = useState<number | ''>('');
  const [billed, setBilled] = useState<'' | 'true' | 'false'>('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [editing, setEditing] = useState<TimeEntry | null>(null);
  const [showForm, setShowForm] = useState(false);

  const { data: clients = [] } = useQuery({
    queryKey: ['clients'],
    queryFn: () => api.clients.list(),
  });

  const filters: EntryFilters = {
    client_id: clientId === '' ? undefined : clientId,
    billed: billed === '' ? undefined : billed,
    from: from ? new Date(`${from}T00:00`).toISOString() : undefined,
    to: to
      ? new Date(new Date(`${to}T00:00`).getTime() + 24 * 3_600_000).toISOString()
      : undefined,
  };

  const { data: entries = [] } = useQuery({
    queryKey: ['entries', filters],
    queryFn: () => api.entries.list(filters),
  });

  const remove = useMutation({
    mutationFn: api.entries.remove,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['entries'] }),
    onError: (err) => alert(err.message),
  });

  const totalHours = entries.reduce((s, e) => s + (e.hours ?? 0), 0);
  const totalAmount = entries.reduce((s, e) => s + (e.amount ?? 0), 0);

  return (
    <div>
      <div className="page-header">
        <h2>Time Entries</h2>
        <button
          onClick={() => {
            setEditing(null);
            setShowForm(true);
          }}
        >
          + Add entry
        </button>
      </div>

      <div className="filters card">
        <label>
          Client
          <select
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
        </label>
        <label>
          Status
          <select
            value={billed}
            onChange={(e) => setBilled(e.target.value as '' | 'true' | 'false')}
          >
            <option value="">All</option>
            <option value="false">Unbilled</option>
            <option value="true">Billed</option>
          </select>
        </label>
        <label>
          From
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label>
          To
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </label>
        <div className="filters-summary muted">
          {entries.length} entries · {totalHours.toFixed(2)} h · {fmtMoney(totalAmount)}
        </div>
      </div>

      <div className="card">
        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th>Time</th>
              <th>Client</th>
              <th>Description</th>
              <th className="num">Hours</th>
              <th className="num">Rate</th>
              <th className="num">Amount</th>
              <th>Status</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {entries.map((e) => (
              <tr key={e.id}>
                <td>{fmtDate(e.started_at)}</td>
                <td>
                  {fmtTime(e.started_at)}
                  {e.ended_at ? `–${fmtTime(e.ended_at)}` : ''}
                </td>
                <td>
                  {e.client_name}
                  {e.project_name ? (
                    <span className="muted"> · {e.project_name}</span>
                  ) : null}
                </td>
                <td>{e.description}</td>
                <td className="num">{e.ended_at ? fmtHours(e.hours) : '⏱ running'}</td>
                <td className="num">{fmtMoney(e.rate)}</td>
                <td className="num">{e.amount != null ? fmtMoney(e.amount) : '—'}</td>
                <td>
                  {e.invoice_id ? (
                    <span className="badge badge-blue" title="Billed — void the invoice to edit">
                      {e.invoice_number}
                    </span>
                  ) : (
                    <span className="badge">Unbilled</span>
                  )}
                </td>
                <td className="actions">
                  {!e.invoice_id && e.ended_at && (
                    <>
                      <button
                        className="btn-link"
                        onClick={() => {
                          setEditing(e);
                          setShowForm(true);
                        }}
                      >
                        Edit
                      </button>
                      <button
                        className="btn-link danger"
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
            {entries.length === 0 && (
              <tr>
                <td colSpan={9} className="muted">
                  No entries match these filters.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {showForm && <EntryForm entry={editing} onClose={() => setShowForm(false)} />}
    </div>
  );
}
