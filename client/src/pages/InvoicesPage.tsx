import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../api';
import { fmtDate, fmtHours, fmtMoney } from '../lib/format';

export function InvoicesPage() {
  const qc = useQueryClient();
  const { data: invoices = [] } = useQuery({
    queryKey: ['invoices'],
    queryFn: api.invoices.list,
  });
  const { data: clients = [] } = useQuery({
    queryKey: ['clients'],
    queryFn: () => api.clients.list(),
  });

  const [clientId, setClientId] = useState<number | ''>('');
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [notes, setNotes] = useState('');

  const { data: unbilled = [] } = useQuery({
    queryKey: ['entries', 'unbilled', clientId || undefined],
    queryFn: () => api.entries.list({ client_id: clientId as number, billed: 'false' }),
    enabled: clientId !== '',
  });
  // Exclude the still-running entry; preselect everything billable.
  const billable = unbilled.filter((e) => e.ended_at != null);

  useEffect(() => {
    setSelected(new Set(billable.map((e) => e.id)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clientId, unbilled.length]);

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['invoices'] });
    qc.invalidateQueries({ queryKey: ['entries'] });
  };

  const create = useMutation({
    mutationFn: () =>
      api.invoices.create({
        client_id: clientId as number,
        entry_ids: [...selected],
        notes: notes || undefined,
      }),
    onSuccess: (invoice) => {
      setNotes('');
      invalidate();
      window.open(`/api/invoices/${invoice.id}/pdf`, '_blank');
    },
    onError: (err) => alert(err.message),
  });

  const remove = useMutation({
    mutationFn: api.invoices.remove,
    onSuccess: invalidate,
    onError: (err) => alert(err.message),
  });

  const toggle = (id: number) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectedTotal = billable
    .filter((e) => selected.has(e.id))
    .reduce((s, e) => s + (e.amount ?? 0), 0);

  return (
    <div>
      <div className="page-header">
        <h2>Invoices</h2>
      </div>

      <section className="card">
        <h3>New invoice</h3>
        <div className="form-grid">
          <label>
            Client
            <select
              value={clientId}
              onChange={(e) => setClientId(e.target.value ? Number(e.target.value) : '')}
            >
              <option value="">Select a client…</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
        </div>

        {clientId !== '' && (
          <>
            {billable.length === 0 ? (
              <p className="muted">No unbilled entries for this client.</p>
            ) : (
              <>
                <table>
                  <thead>
                    <tr>
                      <th></th>
                      <th>Date</th>
                      <th>Description</th>
                      <th className="num">Hours</th>
                      <th className="num">Rate</th>
                      <th className="num">Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {billable.map((e) => (
                      <tr key={e.id}>
                        <td>
                          <input
                            type="checkbox"
                            checked={selected.has(e.id)}
                            onChange={() => toggle(e.id)}
                          />
                        </td>
                        <td>{fmtDate(e.started_at)}</td>
                        <td>
                          {e.project_name ? `${e.project_name} — ` : ''}
                          {e.description}
                        </td>
                        <td className="num">{fmtHours(e.hours)}</td>
                        <td className="num">{fmtMoney(e.rate)}</td>
                        <td className="num">{fmtMoney(e.amount ?? 0)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="invoice-footer">
                  <input
                    className="notes"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Notes (printed on the invoice)…"
                  />
                  <strong>{fmtMoney(selectedTotal)}</strong>
                  <button
                    disabled={selected.size === 0 || create.isPending}
                    onClick={() => create.mutate()}
                  >
                    Create invoice ({selected.size})
                  </button>
                </div>
              </>
            )}
          </>
        )}
      </section>

      <section className="card">
        <h3>Past invoices</h3>
        {invoices.length === 0 ? (
          <p className="muted">No invoices yet.</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Invoice</th>
                <th>Client</th>
                <th>Issued</th>
                <th className="num">Entries</th>
                <th className="num">Total</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {invoices.map((inv) => (
                <tr key={inv.id}>
                  <td>{inv.invoice_number}</td>
                  <td>{inv.client_name}</td>
                  <td>{fmtDate(inv.issue_date)}</td>
                  <td className="num">{inv.entry_count}</td>
                  <td className="num">{fmtMoney(inv.total)}</td>
                  <td className="actions">
                    <a href={`/api/invoices/${inv.id}/pdf`} target="_blank" rel="noreferrer">
                      PDF
                    </a>
                    <button
                      className="btn-link danger"
                      onClick={() => {
                        if (
                          confirm(
                            `Void ${inv.invoice_number}? Its entries go back to unbilled.`
                          )
                        )
                          remove.mutate(inv.id);
                      }}
                    >
                      Void
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
