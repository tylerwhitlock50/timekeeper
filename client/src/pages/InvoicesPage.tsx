import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../api';
import { fmtDate, fmtDateShort, fmtMoney, fmtMoneySmart } from '../lib/format';
import type { Charge, InvoiceDetail } from '@shared';
import { fmtDayShort, isEstimate } from '../lib/charges';
import { Field, Icon, Modal, Stat, useToast } from '../components/ui';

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
  const { data: allUnbilledCharges = [] } = useQuery({
    queryKey: ['charges', 'unbilled'],
    queryFn: () => api.charges.list({ billed: 'false' }),
  });

  const [clientId, setClientId] = useState<number | ''>('');
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [selectedCharges, setSelectedCharges] = useState<Set<number>>(new Set());
  const [notes, setNotes] = useState('');
  const [viewId, setViewId] = useState<number | null>(null);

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

  // The client's unbilled charges, preselected like entries.
  const { data: clientCharges = [] } = useQuery({
    queryKey: ['charges', 'unbilled', clientId || undefined],
    queryFn: () => api.charges.list({ client_id: clientId as number, billed: 'false' }),
    enabled: clientId !== '',
  });
  useEffect(() => {
    setSelectedCharges(new Set(clientCharges.map((c) => c.id)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clientId, clientCharges.length]);

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['invoices'] });
    qc.invalidateQueries({ queryKey: ['entries'] });
    qc.invalidateQueries({ queryKey: ['charges'] });
  };

  const create = useMutation({
    mutationFn: () =>
      api.invoices.create({
        client_id: clientId as number,
        entry_ids: [...selected],
        charge_ids: [...selectedCharges],
        notes: notes || undefined,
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

  const toggleCharge = (id: number) =>
    setSelectedCharges((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const allChargesOn =
    clientCharges.length > 0 && clientCharges.every((c) => selectedCharges.has(c.id));
  const toggleAllCharges = () =>
    setSelectedCharges(allChargesOn ? new Set() : new Set(clientCharges.map((c) => c.id)));

  const selRows = billable.filter((e) => selected.has(e.id));
  const selCharges = clientCharges.filter((c) => selectedCharges.has(c.id));
  const selTotal =
    selRows.reduce((s, e) => s + (e.amount ?? 0), 0) +
    selCharges.reduce((s, c) => s + c.amount, 0);
  const selHours = selRows.reduce((s, e) => s + (e.hours ?? 0), 0);
  const selEstimates = selCharges.filter(isEstimate).length;

  const lifetimeBilled = invoices.reduce((s, inv) => s + inv.total, 0);
  const unbilledTotal =
    allEntries
      .filter((e) => !e.invoice_id && e.ended_at)
      .reduce((s, e) => s + (e.amount ?? 0), 0) +
    allUnbilledCharges.reduce((s, c) => s + c.amount, 0);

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
        style={{ gridTemplateColumns: 'repeat(3,1fr)', marginBottom: 22 }}
      >
        <Stat
          k="Lifetime billed"
          icon="dollar"
          value={fmtMoneySmart(Math.round(lifetimeBilled))}
          sub={`${invoices.length} invoices`}
        />
        <Stat
          k="Unbilled"
          icon="trend"
          value={fmtMoneySmart(Math.round(unbilledTotal))}
          sub="ready to bill"
          hot
        />
        <Stat
          k="Active clients"
          icon="users"
          value={clients.filter((c) => !c.archived).length}
          sub="on the roster"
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
          (billable.length === 0 && clientCharges.length === 0 ? (
            <div className="empty" style={{ borderTop: '1px solid var(--line)' }}>
              No unbilled entries or charges for this client. 🎉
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
                  {billable.length === 0 && (
                    <tr>
                      <td colSpan={6}>
                        <div className="empty" style={{ padding: 18 }}>
                          No unbilled time for this client.
                        </div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
              {clientCharges.length > 0 && (
                <ChargeChecklist
                  charges={clientCharges}
                  selected={selectedCharges}
                  allOn={allChargesOn}
                  onToggle={toggleCharge}
                  onToggleAll={toggleAllCharges}
                />
              )}
              <div className="inv-total-bar">
                <input
                  className="inp"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Notes — printed on the invoice…"
                  style={{ maxWidth: 340 }}
                />
                <div className="grow"></div>
                <div style={{ textAlign: 'right' }}>
                  <div className="lab">
                    {selected.size} entries · {selHours.toFixed(2)}h
                    {selCharges.length > 0 && ` · ${selCharges.length} charges`}
                  </div>
                  {selEstimates > 0 && (
                    <div className="lab" style={{ color: 'var(--warn)' }}>
                      {selEstimates} estimate{selEstimates === 1 ? '' : 's'} unconfirmed
                    </div>
                  )}
                  <div className="amt">{fmtMoney(selTotal)}</div>
                </div>
                <button
                  className="btn primary"
                  disabled={selected.size + selectedCharges.size === 0 || create.isPending}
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
      <div className="section-title">Invoice history</div>
      <section className="panel">
        {invoices.length === 0 ? (
          <div className="empty">No invoices yet.</div>
        ) : (
          <table className="tbl">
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
                  <td className="invchip">{inv.invoice_number}</td>
                  <td className="strong">{inv.client_name}</td>
                  <td className="mono faint">{fmtDate(inv.issue_date)}</td>
                  <td className="num faint">
                    {inv.entry_count}
                    {inv.charge_count > 0 && ` + ${inv.charge_count} chg`}
                  </td>
                  <td className="num strong">{fmtMoney(inv.total)}</td>
                  <td className="row-actions">
                    <button className="lbtn" onClick={() => setViewId(inv.id)}>
                      View
                    </button>
                    <button
                      className="lbtn danger"
                      onClick={() => {
                        if (
                          confirm(
                            `Void ${inv.invoice_number}? Its entries and charges return to unbilled.`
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

      {viewId != null && <InvoicePreview id={viewId} onClose={() => setViewId(null)} />}
    </div>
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
          {inv.charges.length > 0 && <PreviewCharges inv={inv} />}
          <div className="row" style={{ justifyContent: 'flex-end', gap: 30, padding: '4px 14px' }}>
            <span className="faint">TOTAL DUE</span>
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

/* ---------- Builder: the client's unbilled charges ---------- */
function ChargeChecklist({
  charges,
  selected,
  allOn,
  onToggle,
  onToggleAll,
}: {
  charges: Charge[];
  selected: Set<number>;
  allOn: boolean;
  onToggle: (id: number) => void;
  onToggleAll: () => void;
}) {
  return (
    <table className="tbl" style={{ borderTop: '1px solid var(--line)' }}>
      <thead>
        <tr>
          <th style={{ width: 40 }}>
            <div className={'chk' + (allOn ? ' on' : '')} onClick={onToggleAll}>
              <Icon name="check" size={12} />
            </div>
          </th>
          <th>Date</th>
          <th>Expenses &amp; other charges</th>
          <th className="num">Qty</th>
          <th className="num">Unit</th>
          <th className="num">Amount</th>
        </tr>
      </thead>
      <tbody>
        {charges.map((c) => {
          const on = selected.has(c.id);
          const estimate = isEstimate(c);
          return (
            <tr
              key={c.id}
              className={estimate ? 'estimate' : undefined}
              onClick={() => onToggle(c.id)}
              style={{ cursor: 'pointer', opacity: on ? 1 : 0.45 }}
            >
              <td>
                <div className={'chk' + (on ? ' on' : '')}>
                  <Icon name="check" size={12} />
                </div>
              </td>
              <td className="mono faint">{fmtDayShort(c.charge_date)}</td>
              <td>
                {c.project_name && <span className="faint">{c.project_name} — </span>}
                {c.description}
                {c.reference && <span className="faint"> · {c.reference}</span>}
                {estimate && (
                  <>
                    {' '}
                    <span
                      className="badge warn"
                      title="Generated from a recurring schedule. Check the real bill and edit the amount on the Charges page."
                    >
                      estimate · confirm amount
                    </span>
                  </>
                )}
              </td>
              <td className="num">{c.quantity}</td>
              <td className="num faint">{fmtMoneySmart(c.unit_amount)}</td>
              <td className="num strong">{fmtMoney(c.amount)}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/* ---------- Preview: charges + subtotals ---------- */
function PreviewCharges({ inv }: { inv: InvoiceDetail }) {
  return (
    <>
      <table className="tbl" style={{ marginBottom: 18 }}>
        <thead>
          <tr>
            <th>Expenses &amp; other charges</th>
            <th className="num">Qty</th>
            <th className="num">Unit</th>
            <th className="num">Amount</th>
          </tr>
        </thead>
        <tbody>
          {inv.charges.map((c) => (
            <tr key={c.id}>
              <td style={{ fontFamily: 'var(--sans)' }}>
                {c.description}
                <div className="faint" style={{ fontFamily: 'var(--mono)', fontSize: 11 }}>
                  {fmtDayShort(c.charge_date)}
                  {c.project_name ? ` · ${c.project_name}` : ''}
                  {c.reference ? ` · ${c.reference}` : ''}
                </div>
              </td>
              <td className="num">{c.quantity}</td>
              <td className="num faint">{fmtMoneySmart(c.unit_amount)}</td>
              <td className="num strong">{fmtMoney(c.amount)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {[
        ['TIME SUBTOTAL', inv.time_subtotal],
        ['CHARGES SUBTOTAL', inv.charges_subtotal],
      ].map(([label, value]) => (
        <div
          key={label}
          className="row"
          style={{ justifyContent: 'flex-end', gap: 30, padding: '2px 14px' }}
        >
          <span className="faint">{label}</span>
          <span style={{ minWidth: 110, textAlign: 'right' }}>{fmtMoney(value as number)}</span>
        </div>
      ))}
    </>
  );
}
