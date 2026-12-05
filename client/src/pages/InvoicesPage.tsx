import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Invoice, InvoiceStatus } from '@shared';
import { api } from '../api';
import { fmtDate, fmtDateShort, fmtMoney, fmtMoneySmart, toDateInput } from '../lib/format';
import { Field, Icon, Modal, Stat, useToast } from '../components/ui';

const TERMS: { days: number; label: string }[] = [
  { days: 0, label: 'Due on receipt' },
  { days: 15, label: 'Net 15' },
  { days: 30, label: 'Net 30' },
  { days: 45, label: 'Net 45' },
  { days: 60, label: 'Net 60' },
];

type HistoryFilter = 'all' | 'outstanding' | 'overdue' | 'paid';
const FILTERS: { value: HistoryFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'outstanding', label: 'Outstanding' },
  { value: 'overdue', label: 'Overdue' },
  { value: 'paid', label: 'Paid' },
];
function matchesFilter(inv: Invoice, f: HistoryFilter): boolean {
  if (f === 'all') return true;
  if (f === 'outstanding') return inv.status !== 'paid';
  return inv.status === f;
}

type InvoiceUpdate = Parameters<typeof api.invoices.update>[1];

export function InvoicesPage() {
  const qc = useQueryClient();
  const toast = useToast();

  const { data: invoices = [] } = useQuery({
    queryKey: ['invoices'],
    queryFn: api.invoices.list,
  });
  const { data: clients = [] } = useQuery({
    queryKey: ['clients'],
    queryFn: () => api.clients.list(),
  });
  const { data: allEntries = [] } = useQuery({
    queryKey: ['entries', 'all'],
    queryFn: () => api.entries.list(),
  });

  const [clientId, setClientId] = useState<number | ''>('');
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [notes, setNotes] = useState('');
  const [viewId, setViewId] = useState<number | null>(null);
  const [termsDays, setTermsDays] = useState(30);
  const [filter, setFilter] = useState<HistoryFilter>('all');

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
        terms_days: termsDays,
      }),
    onSuccess: (invoice) => {
      setNotes('');
      setClientId('');
      invalidate();
      toast(`${invoice.invoice_number} created`);
      setViewId(invoice.id);
    },
    onError: (err) => alert(err.message),
  });

  const remove = useMutation({
    mutationFn: api.invoices.remove,
    onSuccess: () => {
      invalidate();
      toast('Invoice voided');
    },
    onError: (err) => alert(err.message),
  });

  const update = useInvoiceUpdate();

  const toggle = (id: number) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const allOn = billable.length > 0 && billable.every((e) => selected.has(e.id));
  const toggleAll = () =>
    setSelected(allOn ? new Set() : new Set(billable.map((e) => e.id)));

  const selRows = billable.filter((e) => selected.has(e.id));
  const selTotal = selRows.reduce((s, e) => s + (e.amount ?? 0), 0);
  const selHours = selRows.reduce((s, e) => s + (e.hours ?? 0), 0);

  const lifetimeBilled = invoices.reduce((s, inv) => s + inv.total, 0);
  const unbilledTotal = allEntries
    .filter((e) => !e.invoice_id && e.ended_at)
    .reduce((s, e) => s + (e.amount ?? 0), 0);
  const outstanding = invoices.filter((inv) => inv.status !== 'paid');
  const outstandingTotal = outstanding.reduce((s, inv) => s + inv.total, 0);
  const overdue = invoices.filter((inv) => inv.status === 'overdue');
  const overdueTotal = overdue.reduce((s, inv) => s + inv.total, 0);
  const collected = lifetimeBilled - outstandingTotal;
  const shown = invoices.filter((inv) => matchesFilter(inv, filter));

  return (
    <div className="view-inner fadein">
      <div className="phead">
        <div>
          <div className="eyebrow">Billing</div>
          <h1>Invoices</h1>
          <p>Roll up unbilled time into a clean invoice and keep a record of what you’ve sent.</p>
        </div>
      </div>

      <div
        className="stat-strip"
        style={{ gridTemplateColumns: 'repeat(4,1fr)', marginBottom: 22 }}
      >
        <Stat
          k="Outstanding"
          icon="invoice"
          value={fmtMoneySmart(Math.round(outstandingTotal))}
          sub={`${outstanding.length} unpaid`}
        />
        <Stat
          k="Overdue"
          icon="cal"
          value={
            <span style={overdue.length ? { color: 'var(--warn)' } : undefined}>
              {fmtMoneySmart(Math.round(overdueTotal))}
            </span>
          }
          sub={overdue.length ? `${overdue.length} past due` : 'all current'}
        />
        <Stat
          k="Unbilled"
          icon="trend"
          value={fmtMoneySmart(Math.round(unbilledTotal))}
          sub="ready to bill"
          hot
        />
        <Stat
          k="Lifetime billed"
          icon="dollar"
          value={fmtMoneySmart(Math.round(lifetimeBilled))}
          sub={`${invoices.length} invoices · ${fmtMoneySmart(Math.round(collected))} collected`}
        />
      </div>

      {/* BUILDER */}
      <div className="section-title">New invoice</div>
      <section className="panel" style={{ marginBottom: 30 }}>
        <div className="panel-pad" style={{ paddingBottom: clientId !== '' ? 14 : 22 }}>
          <div style={{ maxWidth: 320 }}>
            <Field label="Bill to">
              <select
                className="inp"
                value={clientId}
                onChange={(e) => setClientId(e.target.value ? Number(e.target.value) : '')}
              >
                <option value="">Select a client…</option>
                {clients
                  .filter((c) => !c.archived)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
              </select>
            </Field>
          </div>
        </div>

        {clientId !== '' &&
          (billable.length === 0 ? (
            <div className="empty" style={{ borderTop: '1px solid var(--line)' }}>
              No unbilled entries for this client. 🎉
            </div>
          ) : (
            <>
              <table className="tbl">
                <thead>
                  <tr>
                    <th style={{ width: 40 }}>
                      <div className={'chk' + (allOn ? ' on' : '')} onClick={toggleAll}>
                        <Icon name="check" size={12} />
                      </div>
                    </th>
                    <th>Date</th>
                    <th>Description</th>
                    <th className="num">Hours</th>
                    <th className="num">Rate</th>
                    <th className="num">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {billable.map((e) => {
                    const on = selected.has(e.id);
                    return (
                      <tr
                        key={e.id}
                        onClick={() => toggle(e.id)}
                        style={{ cursor: 'pointer', opacity: on ? 1 : 0.45 }}
                      >
                        <td>
                          <div className={'chk' + (on ? ' on' : '')}>
                            <Icon name="check" size={12} />
                          </div>
                        </td>
                        <td className="mono faint">{fmtDateShort(e.started_at)}</td>
                        <td>
                          {e.project_name && (
                            <span className="faint">{e.project_name} — </span>
                          )}
                          {e.description || 'Untitled'}
                        </td>
                        <td className="num">{(e.hours ?? 0).toFixed(2)}</td>
                        <td className="num faint">{fmtMoneySmart(e.rate)}</td>
                        <td className="num strong">{fmtMoney(e.amount ?? 0)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <div className="inv-total-bar">
                <input
                  className="inp"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Notes — printed on the invoice…"
                  style={{ maxWidth: 340 }}
                />
                <select
                  className="inp"
                  value={termsDays}
                  onChange={(e) => setTermsDays(Number(e.target.value))}
                  title="Payment terms"
                  style={{ width: 'auto' }}
                >
                  {TERMS.map((t) => (
                    <option key={t.days} value={t.days}>
                      {t.label}
                    </option>
                  ))}
                </select>
                <div className="grow"></div>
                <div style={{ textAlign: 'right' }}>
                  <div className="lab">
                    {selected.size} entries · {selHours.toFixed(2)}h
                  </div>
                  <div className="amt">{fmtMoney(selTotal)}</div>
                </div>
                <button
                  className="btn primary"
                  disabled={selected.size === 0 || create.isPending}
                  onClick={() => create.mutate()}
                  style={{ padding: '13px 22px' }}
                >
                  <Icon name="invoice" size={15} />
                  Create invoice
                </button>
              </div>
            </>
          ))}
      </section>

      {/* HISTORY */}
      <div className="row" style={{ gap: 14, marginBottom: 14 }}>
        <div className="section-title" style={{ margin: 0, flex: 1 }}>
          Invoice history
        </div>
        {invoices.length > 0 && (
          <span className="seg">
            {FILTERS.map((f) => {
              const n = invoices.filter((inv) => matchesFilter(inv, f.value)).length;
              return (
                <button
                  key={f.value}
                  type="button"
                  className={f.value === filter ? 'on' : ''}
                  onClick={() => setFilter(f.value)}
                >
                  {f.label}
                  {f.value !== 'all' && n > 0 && <span className="faint"> {n}</span>}
                </button>
              );
            })}
          </span>
        )}
      </div>
      <section className="panel">
        {invoices.length === 0 ? (
          <div className="empty">No invoices yet.</div>
        ) : shown.length === 0 ? (
          <div className="empty">
            {filter === 'overdue' ? 'Nothing overdue. 🎉' : 'No invoices match this filter.'}
          </div>
        ) : (
          <table className="tbl">
            <thead>
              <tr>
                <th>Invoice</th>
                <th>Client</th>
                <th>Issued</th>
                <th>Due</th>
                <th>Status</th>
                <th className="num">Total</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {shown.map((inv) => (
                <tr key={inv.id}>
                  <td className="invchip">{inv.invoice_number}</td>
                  <td className="strong">{inv.client_name}</td>
                  <td className="mono faint">{fmtDate(inv.issue_date)}</td>
                  <td className="mono faint">{fmtDate(inv.due_date)}</td>
                  <td>
                    <StatusPill inv={inv} />
                  </td>
                  <td className="num strong">{fmtMoney(inv.total)}</td>
                  <td className="row-actions">
                    {inv.status === 'draft' && (
                      <button
                        className="lbtn"
                        disabled={update.isPending}
                        onClick={() => update.mutate({ id: inv.id, body: { sent: true } })}
                      >
                        Mark sent
                      </button>
                    )}
                    {inv.status !== 'paid' && (
                      <button
                        className="lbtn"
                        disabled={update.isPending}
                        onClick={() => update.mutate({ id: inv.id, body: { paid: true } })}
                      >
                        Mark paid
                      </button>
                    )}
                    <button className="lbtn" onClick={() => setViewId(inv.id)}>
                      View
                    </button>
                    {inv.status !== 'paid' && (
                      <button
                        className="lbtn danger"
                        onClick={() => {
                          if (
                            confirm(
                              `Void ${inv.invoice_number}? Its entries return to unbilled.`
                            )
                          )
                            remove.mutate(inv.id);
                        }}
                      >
                        Void
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {viewId != null && <InvoicePreview id={viewId} onClose={() => setViewId(null)} />}
    </div>
  );
}

/* ---------- Payment status ---------- */
function useInvoiceUpdate() {
  const qc = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: ({ id, body }: { id: number; body: InvoiceUpdate }) =>
      api.invoices.update(id, body),
    onSuccess: (inv, { body }) => {
      // ['invoices'] prefix also refreshes the open detail query.
      qc.invalidateQueries({ queryKey: ['invoices'] });
      const what =
        body.paid === true || body.paid_on
          ? 'marked paid'
          : body.paid === false
            ? 'marked unpaid'
            : body.sent === true
              ? 'marked sent'
              : body.sent === false
                ? 'back to draft'
                : 'updated';
      toast(`${inv.invoice_number} ${what}`);
    },
    onError: (err) => alert(err.message),
  });
}

const STATUS_LABEL: Record<InvoiceStatus, string> = {
  draft: 'Draft',
  sent: 'Sent',
  overdue: 'Overdue',
  paid: 'Paid',
};
const STATUS_CLASS: Record<InvoiceStatus, string> = {
  draft: 'badge',
  sent: 'badge sent dot',
  overdue: 'badge warn dot',
  paid: 'badge pos',
};

function StatusPill({ inv }: { inv: Invoice }) {
  const title =
    inv.status === 'paid' && inv.paid_on
      ? `Paid ${fmtDate(inv.paid_on)}`
      : inv.status === 'overdue'
        ? `Due ${fmtDate(inv.due_date)}${inv.sent_at ? '' : ' · not marked sent'}`
        : inv.sent_at
          ? `Sent ${fmtDate(inv.sent_at)}`
          : 'Not sent yet';
  return (
    <span className={STATUS_CLASS[inv.status]} title={title}>
      {STATUS_LABEL[inv.status]}
      {inv.status === 'overdue' && ` · ${inv.days_overdue}d`}
    </span>
  );
}

/* ---------- Invoice preview (the "PDF") ---------- */
function InvoicePreview({ id, onClose }: { id: number; onClose: () => void }) {
  const { data: inv } = useQuery({
    queryKey: ['invoices', id],
    queryFn: () => api.invoices.get(id),
  });

  const footer = (
    <>
      <button className="btn ghost" onClick={onClose}>
        Close
      </button>
      <a
        className="btn primary"
        href={`/api/invoices/${id}/pdf`}
        target="_blank"
        rel="noreferrer"
        style={{ textDecoration: 'none' }}
      >
        <Icon name="pdf" size={15} />
        Download PDF
      </a>
    </>
  );

  return (
    <Modal title={inv?.invoice_number ?? 'Invoice'} onClose={onClose} footer={footer}>
      {!inv ? (
        <div className="empty">Loading…</div>
      ) : (
        <div style={{ fontFamily: 'var(--mono)', fontSize: 13 }}>
          <PaymentBar inv={inv} />
          <div
            className="row"
            style={{ justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 22 }}
          >
            <div>
              <div
                style={{
                  fontFamily: 'var(--sans)',
                  fontSize: 22,
                  fontWeight: 700,
                  letterSpacing: '-0.02em',
                }}
              >
                Invoice
              </div>
              <div className="faint" style={{ marginTop: 4 }}>
                {inv.invoice_number}
              </div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div className="faint">ISSUED</div>
              <div>{fmtDate(inv.issue_date)}</div>
              <div className="faint" style={{ marginTop: 8 }}>
                DUE
              </div>
              <div style={inv.status === 'overdue' ? { color: 'var(--warn)' } : undefined}>
                {fmtDate(inv.due_date)}
              </div>
            </div>
          </div>
          <div className="row" style={{ gap: 40, marginBottom: 22, alignItems: 'flex-start' }}>
            <div>
              <div className="faint" style={{ marginBottom: 6 }}>
                FROM
              </div>
              <div style={{ fontFamily: 'var(--sans)', fontWeight: 600 }}>TW · Analytics</div>
            </div>
            <div>
              <div className="faint" style={{ marginBottom: 6 }}>
                BILL TO
              </div>
              <div style={{ fontFamily: 'var(--sans)', fontWeight: 600 }}>{inv.client_name}</div>
              {(inv.address ?? '').split('\n').filter(Boolean).map((l, i) => (
                <div key={i} className="faint">
                  {l}
                </div>
              ))}
            </div>
          </div>
          <table className="tbl" style={{ marginBottom: 18 }}>
            <thead>
              <tr>
                <th>Description</th>
                <th className="num">Hrs</th>
                <th className="num">Rate</th>
                <th className="num">Amount</th>
              </tr>
            </thead>
            <tbody>
              {inv.entries.map((e) => (
                <tr key={e.id}>
                  <td style={{ fontFamily: 'var(--sans)' }}>
                    {e.description || 'Untitled'}
                    <div className="faint" style={{ fontFamily: 'var(--mono)', fontSize: 11 }}>
                      {fmtDateShort(e.started_at)}
                      {e.project_name ? ` · ${e.project_name}` : ''}
                    </div>
                  </td>
                  <td className="num">{(e.hours ?? 0).toFixed(2)}</td>
                  <td className="num faint">{fmtMoneySmart(e.rate)}</td>
                  <td className="num strong">{fmtMoney(e.amount ?? 0)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="row" style={{ justifyContent: 'flex-end', gap: 30, padding: '4px 14px' }}>
            <span className="faint">{inv.status === 'paid' ? 'TOTAL · PAID' : 'TOTAL DUE'}</span>
            <span style={{ fontFamily: 'var(--mono)', fontSize: 22, fontWeight: 700 }}>
              {fmtMoney(inv.total)}
            </span>
          </div>
          {inv.notes && (
            <div
              className="faint"
              style={{ marginTop: 18, paddingTop: 16, borderTop: '1px solid var(--line)' }}
            >
              {inv.notes}
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}

/* ---------- Payment bar (status, due date, mark sent/paid) ---------- */
function PaymentBar({ inv }: { inv: Invoice }) {
  const update = useInvoiceUpdate();
  const [paidOn, setPaidOn] = useState(() => toDateInput(new Date()));
  const [due, setDue] = useState(inv.due_date);
  useEffect(() => setDue(inv.due_date), [inv.due_date]);
  const save = (body: InvoiceUpdate) => update.mutate({ id: inv.id, body });

  return (
    <div
      className="row"
      style={{
        gap: 10,
        flexWrap: 'wrap',
        padding: '10px 12px',
        marginBottom: 22,
        background: 'var(--bg-2)',
        border: '1px solid var(--line)',
        borderRadius: 'var(--radius-sm)',
        fontSize: 12.5,
      }}
    >
      <StatusPill inv={inv} />
      <label className="row gap8 faint">
        Due
        <input
          type="date"
          className="inp"
          value={due}
          min={inv.issue_date}
          onChange={(e) => setDue(e.target.value)}
          style={{ width: 'auto', padding: '5px 8px' }}
        />
      </label>
      {due && due !== inv.due_date && (
        <button
          className="lbtn"
          disabled={update.isPending}
          onClick={() => save({ due_date: due })}
        >
          Save
        </button>
      )}
      <div style={{ flex: 1 }}></div>
      {inv.status === 'paid' ? (
        <>
          <span className="faint">Paid {inv.paid_on && fmtDate(inv.paid_on)}</span>
          <button
            className="lbtn"
            disabled={update.isPending}
            onClick={() => save({ paid: false })}
          >
            Mark unpaid
          </button>
        </>
      ) : (
        <>
          {inv.sent_at ? (
            <button
              className="lbtn"
              disabled={update.isPending}
              onClick={() => save({ sent: false })}
              title={`Sent ${fmtDate(inv.sent_at)}`}
            >
              Unmark sent
            </button>
          ) : (
            <button
              className="lbtn"
              disabled={update.isPending}
              onClick={() => save({ sent: true })}
            >
              Mark sent
            </button>
          )}
          <input
            type="date"
            className="inp"
            value={paidOn}
            onChange={(e) => setPaidOn(e.target.value)}
            title="Payment date"
            style={{ width: 'auto', padding: '5px 8px' }}
          />
          <button
            className="btn primary"
            disabled={update.isPending || !paidOn}
            onClick={() => save({ paid_on: paidOn })}
            style={{ padding: '6px 12px' }}
          >
            <Icon name="check" size={13} />
            Mark paid
          </button>
        </>
      )}
    </div>
  );
}
