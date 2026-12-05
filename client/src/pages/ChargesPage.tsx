import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Charge, ChargeCategory, ChargeFrequency, RecurringCharge } from '@shared';
import { api, type ChargeFilters } from '../api';
import { fmtMoney, fmtMoneySmart, toDateInput } from '../lib/format';
import {
  CATEGORY_LABELS,
  FREQUENCY_LABELS,
  fmtDay,
  fmtDayShort,
  isEstimate,
} from '../lib/charges';
import { Field, Icon, Modal, useToast } from '../components/ui';

const CATEGORIES = Object.keys(CATEGORY_LABELS) as ChargeCategory[];
const FREQUENCIES = Object.keys(FREQUENCY_LABELS) as ChargeFrequency[];

export function ChargesPage() {
  const qc = useQueryClient();
  const toast = useToast();
  const [clientId, setClientId] = useState<number | ''>('');
  const [billed, setBilled] = useState<'' | 'true' | 'false'>('false');
  const [editingCharge, setEditingCharge] = useState<Charge | null>(null);
  const [showChargeForm, setShowChargeForm] = useState(false);
  const [editingSchedule, setEditingSchedule] = useState<RecurringCharge | null>(null);
  const [showScheduleForm, setShowScheduleForm] = useState(false);

  const { data: clients = [] } = useQuery({
    queryKey: ['clients'],
    queryFn: () => api.clients.list(),
  });
  const { data: schedules = [] } = useQuery({
    queryKey: ['recurring-charges'],
    queryFn: api.recurring.list,
  });

  const filters: ChargeFilters = {
    client_id: clientId === '' ? undefined : clientId,
    billed: billed === '' ? undefined : billed,
  };
  const { data: charges = [] } = useQuery({
    queryKey: ['charges', filters],
    queryFn: () => api.charges.list(filters),
  });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['charges'] });
    qc.invalidateQueries({ queryKey: ['recurring-charges'] });
  };

  const removeCharge = useMutation({
    mutationFn: api.charges.remove,
    onSuccess: () => {
      invalidate();
      toast('Charge deleted');
    },
    onError: (err) => alert(err.message),
  });
  const confirmCharge = useMutation({
    mutationFn: (id: number) => api.charges.update(id, { amount_confirmed: true }),
    onSuccess: () => {
      invalidate();
      toast('Amount confirmed');
    },
    onError: (err) => alert(err.message),
  });
  const toggleSchedule = useMutation({
    mutationFn: (s: RecurringCharge) => api.recurring.update(s.id, { active: !s.active }),
    onSuccess: (s) => {
      invalidate();
      toast(s.active ? 'Schedule resumed' : 'Schedule paused');
    },
    onError: (err) => alert(err.message),
  });
  const removeSchedule = useMutation({
    mutationFn: api.recurring.remove,
    onSuccess: () => {
      invalidate();
      toast('Schedule deleted');
    },
    onError: (err) => alert(err.message),
  });
  const runNow = useMutation({
    mutationFn: api.recurring.run,
    onSuccess: ({ created }) => {
      invalidate();
      toast(created ? `Generated ${created} charge${created === 1 ? '' : 's'}` : 'Nothing due');
    },
    onError: (err) => alert(err.message),
  });

  const total = charges.reduce((s, c) => s + c.amount, 0);
  const estimates = charges.filter(isEstimate).length;

  return (
    <div className="view-inner fadein">
      <div className="phead">
        <div>
          <div className="eyebrow">Expenses</div>
          <h1>Charges</h1>
          <p>
            Reimbursements, subscriptions and fixed fees. Anything billable that isn’t
            time.
          </p>
        </div>
        <button
          className="btn primary"
          onClick={() => {
            setEditingCharge(null);
            setShowChargeForm(true);
          }}
        >
          <Icon name="plus" size={15} />
          Add charge
        </button>
      </div>

      {/* RECURRING */}
      <div className="row" style={{ gap: 12, marginBottom: 14 }}>
        <div className="section-title" style={{ flex: 1, margin: 0 }}>
          Recurring
        </div>
        <div className="row gap8">
          <button
            className="btn sm ghost"
            disabled={runNow.isPending}
            onClick={() => runNow.mutate()}
          >
            <Icon name="bolt" size={13} />
            Generate now
          </button>
          <button
            className="btn sm ghost"
            onClick={() => {
              setEditingSchedule(null);
              setShowScheduleForm(true);
            }}
          >
            <Icon name="plus" size={13} />
            Add schedule
          </button>
        </div>
      </div>
      <section className="panel" style={{ marginBottom: 30 }}>
        {schedules.length === 0 ? (
          <div className="empty">
            No recurring charges. Add one for anything that hits your card every month,
            like a client’s hosting.
          </div>
        ) : (
          <table className="tbl">
            <thead>
              <tr>
                <th>Client</th>
                <th>Description</th>
                <th className="num">Amount</th>
                <th>Frequency</th>
                <th>Next</th>
                <th>Active</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {schedules.map((s) => {
                const ended = s.end_date != null && s.next_date > s.end_date;
                return (
                  <tr key={s.id} style={{ opacity: s.active ? 1 : 0.55 }}>
                    <td>
                      <span className="strong">{s.client_name}</span>
                      {s.project_name && (
                        <div className="cell-sub" style={{ fontSize: 12 }}>
                          {s.project_name}
                        </div>
                      )}
                    </td>
                    <td>
                      {s.description}
                      <div className="cell-sub" style={{ fontSize: 12 }}>
                        {CATEGORY_LABELS[s.category] ?? s.category}
                        {s.quantity !== 1 && ` · ${s.quantity} × ${fmtMoneySmart(s.unit_amount)}`}
                      </div>
                    </td>
                    <td className="num strong">{fmtMoney(s.amount)}</td>
                    <td className="faint">
                      {FREQUENCY_LABELS[s.frequency]} · day {s.day_of_month}
                    </td>
                    <td className="mono faint">
                      {ended ? 'ended' : s.active ? fmtDay(s.next_date) : 'paused'}
                    </td>
                    <td>
                      <div
                        className={'chk' + (s.active ? ' on' : '')}
                        role="switch"
                        aria-checked={s.active}
                        title={s.active ? 'Pause schedule' : 'Resume schedule'}
                        style={{ cursor: 'pointer' }}
                        onClick={() => toggleSchedule.mutate(s)}
                      >
                        <Icon name="check" size={12} />
                      </div>
                    </td>
                    <td className="row-actions">
                      <button
                        className="lbtn"
                        onClick={() => {
                          setEditingSchedule(s);
                          setShowScheduleForm(true);
                        }}
                      >
                        Edit
                      </button>
                      <button
                        className="lbtn danger"
                        onClick={() => {
                          if (
                            confirm(
                              'Delete this schedule? Charges it already generated are kept.'
                            )
                          )
                            removeSchedule.mutate(s.id);
                        }}
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>

      {/* CHARGES */}
      <div className="section-title">Charges</div>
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
              <option value="false">Unbilled</option>
              <option value="true">Billed</option>
              <option value="">All</option>
            </select>
          </Field>
          <div className="summary">
            <b>{charges.length}</b> charges · <b>{fmtMoney(total)}</b>
            {estimates > 0 && (
              <>
                {' '}
                · <b className="warn-text">{estimates}</b> to confirm
              </>
            )}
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
              <th className="num">Qty</th>
              <th className="num">Unit</th>
              <th className="num">Amount</th>
              <th>Status</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {charges.map((c) => {
              const estimate = isEstimate(c);
              return (
                <tr key={c.id} className={estimate ? 'estimate' : undefined}>
                  <td className="mono faint">{fmtDayShort(c.charge_date)}</td>
                  <td>
                    <span className="strong">{c.client_name}</span>
                    {c.project_name && (
                      <div className="cell-sub" style={{ fontSize: 12 }}>
                        {c.project_name}
                      </div>
                    )}
                  </td>
                  <td>
                    {c.description}{' '}
                    {c.recurring_charge_id != null && <span className="badge">recurring</span>}
                    <div className="cell-sub" style={{ fontSize: 12 }}>
                      {CATEGORY_LABELS[c.category] ?? c.category}
                      {c.reference && ` · ${c.reference}`}
                    </div>
                    {estimate && (
                      <div className="warn-text" style={{ fontSize: 12, marginTop: 2 }}>
                        Estimate, confirm amount
                      </div>
                    )}
                  </td>
                  <td className="num">{c.quantity}</td>
                  <td className="num faint">{fmtMoneySmart(c.unit_amount)}</td>
                  <td className="num strong">{fmtMoney(c.amount)}</td>
                  <td>
                    {c.invoice_id ? (
                      <span className="badge pos">{c.invoice_number}</span>
                    ) : (
                      <span className="badge">Unbilled</span>
                    )}
                  </td>
                  <td className="row-actions">
                    {!c.invoice_id && (
                      <>
                        {estimate && (
                          <button
                            className="lbtn"
                            title="The estimate matches the real bill"
                            onClick={() => confirmCharge.mutate(c.id)}
                          >
                            Confirm
                          </button>
                        )}
                        <button
                          className="lbtn"
                          onClick={() => {
                            setEditingCharge(c);
                            setShowChargeForm(true);
                          }}
                        >
                          Edit
                        </button>
                        <button
                          className="lbtn danger"
                          onClick={() => {
                            if (confirm('Delete this charge?')) removeCharge.mutate(c.id);
                          }}
                        >
                          Delete
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              );
            })}
            {charges.length === 0 && (
              <tr>
                <td colSpan={8}>
                  <div className="empty">No charges match these filters.</div>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </section>

      {showChargeForm && (
        <ChargeForm
          charge={editingCharge}
          onDone={invalidate}
          onClose={() => setShowChargeForm(false)}
        />
      )}
      {showScheduleForm && (
        <ScheduleForm
          schedule={editingSchedule}
          onDone={invalidate}
          onClose={() => setShowScheduleForm(false)}
        />
      )}
    </div>
  );
}

/* ---------- shared form bits ---------- */

function useClientProjects(clientId: number | '') {
  const { data: clients = [] } = useQuery({
    queryKey: ['clients'],
    queryFn: () => api.clients.list(),
  });
  const { data: projects = [] } = useQuery({
    queryKey: ['projects', clientId || undefined],
    queryFn: () => api.projects.list(clientId as number),
    enabled: clientId !== '',
  });
  return { clients, projects: projects.filter((p) => !p.archived) };
}

const parseMoney = (v: string) => Math.round(parseFloat(v) * 100) / 100;

/* ---------- one-off charge editor ---------- */

function ChargeForm({
  charge,
  onDone,
  onClose,
}: {
  charge: Charge | null; // null = create
  onDone: () => void;
  onClose: () => void;
}) {
  const toast = useToast();
  const [clientId, setClientId] = useState<number | ''>(charge?.client_id ?? '');
  const [projectId, setProjectId] = useState<number | ''>(charge?.project_id ?? '');
  const [date, setDate] = useState(charge?.charge_date ?? toDateInput(new Date()));
  const [description, setDescription] = useState(charge?.description ?? '');
  const [category, setCategory] = useState<ChargeCategory>(charge?.category ?? 'reimbursement');
  const [quantity, setQuantity] = useState(charge ? String(charge.quantity) : '1');
  const [unitAmount, setUnitAmount] = useState(charge ? String(charge.unit_amount) : '');
  const [reference, setReference] = useState(charge?.reference ?? '');
  const { clients, projects } = useClientProjects(clientId);

  const qty = parseMoney(quantity);
  const unit = parseMoney(unitAmount);
  const amount = qty > 0 && !Number.isNaN(unit) ? Math.round(qty * unit * 100) / 100 : 0;

  const save = useMutation({
    mutationFn: () => {
      const body = {
        client_id: clientId as number,
        project_id: projectId === '' ? null : projectId,
        description,
        category,
        charge_date: date,
        quantity: qty,
        unit_amount: unit,
        reference: reference.trim() || null,
      };
      if (!charge) return api.charges.create(body);
      // Only send the amount when it changed: that's what confirms an estimate.
      const { quantity: q, unit_amount: u, ...rest } = body;
      const amountChanged = q !== charge.quantity || u !== charge.unit_amount;
      return api.charges.update(charge.id, amountChanged ? body : rest);
    },
    onSuccess: () => {
      toast(charge ? 'Charge updated' : 'Charge added');
      onDone();
      onClose();
    },
    onError: (err) => alert(err.message),
  });

  const submit = () => {
    if (clientId === '' || !description.trim() || !date) return;
    if (!(qty > 0) || Number.isNaN(unit)) {
      alert('Enter a positive quantity and a unit amount.');
      return;
    }
    save.mutate();
  };

  const footer = (
    <>
      <button type="button" className="btn ghost" onClick={onClose}>
        Cancel
      </button>
      <button type="button" className="btn primary" disabled={save.isPending} onClick={submit}>
        {charge ? 'Save changes' : 'Add charge'}
      </button>
    </>
  );

  return (
    <Modal title={charge ? 'Edit charge' : 'New charge'} onClose={onClose} footer={footer}>
      {charge && isEstimate(charge) && (
        <div className="warn-text" style={{ fontSize: 13, marginBottom: 14 }}>
          This amount is the schedule’s estimate. Check the actual bill and enter the
          real figure.
        </div>
      )}
      <form
        className="form-grid"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <Field label="Client">
          <select
            className="inp"
            required
            value={clientId}
            onChange={(e) => {
              setClientId(e.target.value ? Number(e.target.value) : '');
              setProjectId('');
            }}
          >
            <option value="">Select a client…</option>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Project" opt="optional">
          <select
            className="inp"
            value={projectId}
            disabled={clientId === ''}
            onChange={(e) => setProjectId(e.target.value ? Number(e.target.value) : '')}
          >
            <option value="">No project</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Description" span>
          <input
            className="inp"
            required
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="DigitalOcean hosting"
          />
        </Field>
        <Field label="Date">
          <input
            className="inp mono"
            type="date"
            required
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </Field>
        <Field label="Category">
          <select
            className="inp"
            value={category}
            onChange={(e) => setCategory(e.target.value as ChargeCategory)}
          >
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {CATEGORY_LABELS[c]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Quantity">
          <input
            className="inp mono"
            type="number"
            step="0.01"
            min="0.01"
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
          />
        </Field>
        <Field label="Unit amount" opt={amount ? `total ${fmtMoney(amount)}` : '$'}>
          <input
            className="inp mono"
            type="number"
            step="0.01"
            value={unitAmount}
            onChange={(e) => setUnitAmount(e.target.value)}
            placeholder="0.00"
          />
        </Field>
        <Field label="Reference" opt="receipt / invoice #" span>
          <input
            className="inp"
            value={reference}
            onChange={(e) => setReference(e.target.value)}
            placeholder="DO invoice #123"
          />
        </Field>
      </form>
    </Modal>
  );
}

/* ---------- recurring schedule editor ---------- */

function ScheduleForm({
  schedule,
  onDone,
  onClose,
}: {
  schedule: RecurringCharge | null; // null = create
  onDone: () => void;
  onClose: () => void;
}) {
  const toast = useToast();
  const today = toDateInput(new Date());
  const [clientId, setClientId] = useState<number | ''>(schedule?.client_id ?? '');
  const [projectId, setProjectId] = useState<number | ''>(schedule?.project_id ?? '');
  const [description, setDescription] = useState(schedule?.description ?? '');
  const [category, setCategory] = useState<ChargeCategory>(
    schedule?.category ?? 'reimbursement'
  );
  const [quantity, setQuantity] = useState(schedule ? String(schedule.quantity) : '1');
  const [unitAmount, setUnitAmount] = useState(schedule ? String(schedule.unit_amount) : '');
  const [frequency, setFrequency] = useState<ChargeFrequency>(
    schedule?.frequency ?? 'monthly'
  );
  const [startDate, setStartDate] = useState(schedule?.start_date ?? today);
  const [day, setDay] = useState(
    String(schedule?.day_of_month ?? Math.min(new Date().getDate(), 28))
  );
  const [endDate, setEndDate] = useState(schedule?.end_date ?? '');
  const [notes, setNotes] = useState(schedule?.notes ?? '');
  const [active, setActive] = useState(schedule?.active ?? true);
  const { clients, projects } = useClientProjects(clientId);

  const qty = parseMoney(quantity);
  const unit = parseMoney(unitAmount);
  const dayNum = Number(day);

  const save = useMutation({
    mutationFn: () => {
      const body = {
        client_id: clientId as number,
        project_id: projectId === '' ? null : projectId,
        description,
        category,
        quantity: qty,
        unit_amount: unit,
        frequency,
        day_of_month: dayNum,
        start_date: startDate,
        end_date: endDate || null,
        notes: notes.trim() || null,
      };
      if (!schedule) return api.recurring.create(body);
      // Only send schedule fields that changed, so the server can keep the
      // pending occurrence in place.
      const changed = Object.fromEntries(
        Object.entries({ ...body, active }).filter(
          ([k, v]) => schedule[k as keyof RecurringCharge] !== v
        )
      );
      if (Object.keys(changed).length === 0) return Promise.resolve(schedule);
      return api.recurring.update(schedule.id, changed);
    },
    onSuccess: () => {
      toast(schedule ? 'Schedule updated' : 'Schedule added');
      onDone();
      onClose();
    },
    onError: (err) => alert(err.message),
  });

  const submit = () => {
    if (clientId === '' || !description.trim() || !startDate) return;
    if (!(qty > 0) || Number.isNaN(unit)) {
      alert('Enter a positive quantity and a unit amount.');
      return;
    }
    if (!(dayNum >= 1 && dayNum <= 28)) {
      alert('Day of month must be between 1 and 28.');
      return;
    }
    save.mutate();
  };

  const footer = (
    <>
      <button type="button" className="btn ghost" onClick={onClose}>
        Cancel
      </button>
      <button type="button" className="btn primary" disabled={save.isPending} onClick={submit}>
        {schedule ? 'Save changes' : 'Add schedule'}
      </button>
    </>
  );

  return (
    <Modal
      title={schedule ? 'Edit recurring charge' : 'New recurring charge'}
      onClose={onClose}
      footer={footer}
    >
      <p className="faint" style={{ fontSize: 13, marginTop: 0, marginBottom: 14 }}>
        Each occurrence becomes an unbilled charge at this amount, marked as an estimate
        until you confirm it against the real bill.
        {schedule && ' Changing the amount only affects future charges.'}
      </p>
      <form
        className="form-grid"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <Field label="Client">
          <select
            className="inp"
            required
            value={clientId}
            onChange={(e) => {
              setClientId(e.target.value ? Number(e.target.value) : '');
              setProjectId('');
            }}
          >
            <option value="">Select a client…</option>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Project" opt="optional">
          <select
            className="inp"
            value={projectId}
            disabled={clientId === ''}
            onChange={(e) => setProjectId(e.target.value ? Number(e.target.value) : '')}
          >
            <option value="">No project</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Description" span>
          <input
            className="inp"
            required
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="DigitalOcean hosting"
          />
        </Field>
        <Field label="Category">
          <select
            className="inp"
            value={category}
            onChange={(e) => setCategory(e.target.value as ChargeCategory)}
          >
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {CATEGORY_LABELS[c]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Frequency">
          <select
            className="inp"
            value={frequency}
            onChange={(e) => setFrequency(e.target.value as ChargeFrequency)}
          >
            {FREQUENCIES.map((f) => (
              <option key={f} value={f}>
                {FREQUENCY_LABELS[f]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Quantity">
          <input
            className="inp mono"
            type="number"
            step="0.01"
            min="0.01"
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
          />
        </Field>
        <Field label="Unit amount" opt="estimate">
          <input
            className="inp mono"
            type="number"
            step="0.01"
            value={unitAmount}
            onChange={(e) => setUnitAmount(e.target.value)}
            placeholder="0.00"
          />
        </Field>
        <Field label="Start date">
          <input
            className="inp mono"
            type="date"
            required
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
          />
        </Field>
        <Field label="Day of month" opt="1–28">
          <input
            className="inp mono"
            type="number"
            min="1"
            max="28"
            value={day}
            onChange={(e) => setDay(e.target.value)}
          />
        </Field>
        <Field label="End date" opt="optional">
          <input
            className="inp mono"
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
          />
        </Field>
        {schedule ? (
          <Field label="Status">
            <select
              className="inp"
              value={active ? 'on' : 'off'}
              onChange={(e) => setActive(e.target.value === 'on')}
            >
              <option value="on">Active · next {fmtDay(schedule.next_date)}</option>
              <option value="off">Paused</option>
            </select>
          </Field>
        ) : (
          <div />
        )}
        <Field label="Notes" opt="internal" span>
          <textarea
            className="inp"
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </Field>
      </form>
    </Modal>
  );
}
