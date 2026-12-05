import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { BudgetKind, Client, ClientBudgetStatus, Project, TimeEntry } from '@shared';
import { api } from '../api';
import { fmtMoneySmart } from '../lib/format';
import { Field, Icon, Modal, useToast } from '../components/ui';
import { BudgetBar, useBudgetStatus } from '../components/budget';

export function ClientsPage() {
  const qc = useQueryClient();
  const { data: clients = [] } = useQuery({
    queryKey: ['clients', 'all'],
    queryFn: () => api.clients.list(true),
  });
  const { data: projects = [] } = useQuery({
    queryKey: ['projects', undefined],
    queryFn: () => api.projects.list(),
  });
  const { data: entries = [] } = useQuery({
    queryKey: ['entries', 'all'],
    queryFn: () => api.entries.list(),
  });
  const { data: budgets = [] } = useBudgetStatus();

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['clients'] });
    qc.invalidateQueries({ queryKey: ['projects'] });
    qc.invalidateQueries({ queryKey: ['budget-status'] });
  };

  const [adding, setAdding] = useState(false);
  const active = clients.filter((c) => !c.archived);
  const archived = clients.filter((c) => c.archived);

  const card = (c: Client) => (
    <ClientCard
      key={c.id}
      client={c}
      projects={projects.filter((p) => p.client_id === c.id)}
      entries={entries.filter((e) => e.client_id === c.id && e.ended_at)}
      budget={budgets.find((b) => b.client_id === c.id)}
      onChange={invalidate}
    />
  );

  return (
    <div className="view-inner fadein">
      <div className="phead">
        <div>
          <div className="eyebrow">Roster</div>
          <h1>Clients</h1>
          <p>Rates, contacts, and projects. Everything that flows into your invoices.</p>
        </div>
        <button className="btn primary" onClick={() => setAdding(true)}>
          <Icon name="plus" size={15} />
          Add client
        </button>
      </div>

      <div className="grid-2">{active.map(card)}</div>

      {archived.length > 0 && (
        <>
          <div className="section-title mt28">Archived</div>
          <div className="grid-2">{archived.map(card)}</div>
        </>
      )}

      {active.length === 0 && archived.length === 0 && (
        <div className="panel empty">No clients yet — add your first to start tracking.</div>
      )}

      {adding && (
        <ClientEditor
          onDone={() => {
            setAdding(false);
            invalidate();
          }}
          onCancel={() => setAdding(false)}
        />
      )}
    </div>
  );
}

function ClientCard({
  client,
  projects,
  entries,
  budget,
  onChange,
}: {
  client: Client;
  projects: Project[];
  entries: TimeEntry[];
  budget?: ClientBudgetStatus;
  onChange: () => void;
}) {
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [newProject, setNewProject] = useState('');

  const updateClient = useMutation({
    mutationFn: (body: Partial<Client>) => api.clients.update(client.id, body),
    onSuccess: onChange,
    onError: (err) => alert(err.message),
  });
  const addProject = useMutation({
    mutationFn: () => api.projects.create({ client_id: client.id, name: newProject }),
    onSuccess: () => {
      setNewProject('');
      onChange();
    },
    onError: (err) => alert(err.message),
  });
  const updateProject = useMutation({
    mutationFn: ({ id, archived }: { id: number; archived: boolean }) =>
      api.projects.update(id, { archived }),
    onSuccess: onChange,
    onError: (err) => alert(err.message),
  });

  const hours = entries.reduce((s, e) => s + (e.hours ?? 0), 0);
  const unbilled = entries
    .filter((e) => !e.invoice_id)
    .reduce((s, e) => s + (e.amount ?? 0), 0);
  const initials = client.name
    .split(' ')
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  return (
    <>
      <div className={'panel client-card' + (client.archived ? ' archived' : '')}>
        <div className="cc-top">
          <div className="row gap12">
            <div className="avatar">{initials}</div>
            <div>
              <div className="cc-name">
                {client.name} {client.archived && <span className="badge">archived</span>}
              </div>
              <div className="cc-contact">
                {[client.contact_name, client.email].filter(Boolean).join(' · ') ||
                  'No contact info'}
              </div>
            </div>
          </div>
          <div className="cc-rate">
            {fmtMoneySmart(client.default_rate)}
            <small>/h</small>
          </div>
        </div>

        <div className="row" style={{ gap: 18, fontFamily: 'var(--mono)', fontSize: 12.5 }}>
          <span className="faint">{hours.toFixed(1)}h tracked</span>
          {unbilled > 0 && (
            <span className="badge pos dot">{fmtMoneySmart(Math.round(unbilled))} unbilled</span>
          )}
        </div>

        {budget && <BudgetBar status={budget} />}

        <div className="cc-projects">
          <span
            style={{
              fontFamily: 'var(--mono)',
              fontSize: 10,
              letterSpacing: '.16em',
              textTransform: 'uppercase',
              color: 'var(--faint)',
            }}
          >
            Projects
          </span>
          {projects.length === 0 && (
            <span className="faint" style={{ fontSize: 12.5 }}>
              none yet
            </span>
          )}
          {projects.map((p) => (
            <span key={p.id} className="badge" style={p.archived ? { opacity: 0.5 } : {}}>
              {p.name}
              <button
                className="bx"
                title={p.archived ? 'Restore' : 'Archive'}
                onClick={() => updateProject.mutate({ id: p.id, archived: !p.archived })}
              >
                {p.archived ? '↺' : '×'}
              </button>
            </span>
          ))}
        </div>

        <div className="row" style={{ justifyContent: 'space-between', marginTop: 4 }}>
          <form
            className="inline-add"
            onSubmit={(e) => {
              e.preventDefault();
              if (newProject.trim()) addProject.mutate();
            }}
          >
            <input
              className="inp"
              value={newProject}
              onChange={(e) => setNewProject(e.target.value)}
              placeholder="New project…"
            />
            <button type="submit" className="btn sm ghost" aria-label="Add project">
              <Icon name="plus" size={13} />
            </button>
          </form>
          <div className="cc-actions">
            <button className="lbtn" onClick={() => setEditing(true)}>
              Edit
            </button>
            <button
              className="lbtn"
              onClick={() => {
                updateClient.mutate({ archived: !client.archived });
                toast(client.archived ? 'Client restored' : 'Client archived');
              }}
            >
              {client.archived ? 'Restore' : 'Archive'}
            </button>
          </div>
        </div>
      </div>
      {editing && (
        <ClientEditor
          client={client}
          onDone={() => {
            setEditing(false);
            onChange();
          }}
          onCancel={() => setEditing(false)}
        />
      )}
    </>
  );
}

function ClientEditor({
  client,
  onDone,
  onCancel,
}: {
  client?: Client;
  onDone: () => void;
  onCancel: () => void;
}) {
  const toast = useToast();
  const [name, setName] = useState(client?.name ?? '');
  const [contactName, setContactName] = useState(client?.contact_name ?? '');
  const [email, setEmail] = useState(client?.email ?? '');
  const [address, setAddress] = useState(client?.address ?? '');
  const [rate, setRate] = useState(client ? String(client.default_rate) : '');
  const [budgetHours, setBudgetHours] = useState(
    client?.monthly_hours_budget != null ? String(client.monthly_hours_budget) : ''
  );
  const [budgetKind, setBudgetKind] = useState<BudgetKind>(client?.budget_kind ?? 'cap');

  const hasBudget = budgetHours !== '' && parseFloat(budgetHours) > 0;

  const save = useMutation({
    mutationFn: () => {
      const body = {
        name,
        contact_name: contactName || null,
        email: email || null,
        address: address || null,
        default_rate: rate === '' ? 0 : parseFloat(rate),
        // Blank or 0 clears the budget.
        monthly_hours_budget: hasBudget ? parseFloat(budgetHours) : null,
        budget_kind: hasBudget ? budgetKind : null,
      };
      return client ? api.clients.update(client.id, body) : api.clients.create(body);
    },
    onSuccess: () => {
      toast(client ? 'Client updated' : 'Client added');
      onDone();
    },
    onError: (err) => alert(err.message),
  });

  const submit = () => {
    if (!name.trim()) return;
    save.mutate();
  };

  const footer = (
    <>
      <button type="button" className="btn ghost" onClick={onCancel}>
        Cancel
      </button>
      <button type="button" className="btn primary" disabled={save.isPending} onClick={submit}>
        {client ? 'Save changes' : 'Add client'}
      </button>
    </>
  );

  return (
    <Modal
      title={client ? `Edit ${client.name}` : 'New client'}
      onClose={onCancel}
      footer={footer}
    >
      <form
        className="form-grid"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <Field label="Name">
          <input
            className="inp"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </Field>
        <Field label="Default rate" opt="$/h">
          <input
            className="inp mono"
            type="number"
            step="0.01"
            min="0"
            value={rate}
            onChange={(e) => setRate(e.target.value)}
            placeholder="0"
          />
        </Field>
        <Field label="Contact name">
          <input
            className="inp"
            value={contactName}
            onChange={(e) => setContactName(e.target.value)}
          />
        </Field>
        <Field label="Email">
          <input className="inp" value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <Field label="Monthly hours" opt="optional budget">
          <input
            className="inp mono"
            type="number"
            step="0.5"
            min="0"
            value={budgetHours}
            onChange={(e) => setBudgetHours(e.target.value)}
            placeholder="No budget"
          />
        </Field>
        <Field label="Budget type">
          <select
            className="inp"
            value={budgetKind}
            disabled={!hasBudget}
            onChange={(e) => setBudgetKind(e.target.value as BudgetKind)}
          >
            <option value="cap">Cap: don't exceed</option>
            <option value="retainer">Retainer: hours to deliver</option>
          </select>
        </Field>
        <Field label="Billing address" opt="on invoices" span>
          <textarea
            className="inp"
            rows={2}
            value={address}
            onChange={(e) => setAddress(e.target.value)}
          />
        </Field>
      </form>
    </Modal>
  );
}
