import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Client } from '@shared';
import { api } from '../api';
import { fmtMoney } from '../lib/format';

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

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['clients'] });
    qc.invalidateQueries({ queryKey: ['projects'] });
  };

  const [showAdd, setShowAdd] = useState(false);

  return (
    <div>
      <div className="page-header">
        <h2>Clients</h2>
        <button onClick={() => setShowAdd((v) => !v)}>
          {showAdd ? 'Close' : '+ Add client'}
        </button>
      </div>

      {showAdd && (
        <ClientEditor
          onDone={() => {
            setShowAdd(false);
            invalidate();
          }}
        />
      )}

      {clients.map((c) => (
        <ClientCard
          key={c.id}
          client={c}
          projects={projects.filter((p) => p.client_id === c.id)}
          onChange={invalidate}
        />
      ))}
      {clients.length === 0 && (
        <p className="muted">No clients yet — add your first one to start tracking.</p>
      )}
    </div>
  );
}

function ClientCard({
  client,
  projects,
  onChange,
}: {
  client: Client;
  projects: { id: number; name: string; archived: boolean }[];
  onChange: () => void;
}) {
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

  if (editing) {
    return (
      <ClientEditor
        client={client}
        onDone={() => {
          setEditing(false);
          onChange();
        }}
        onCancel={() => setEditing(false)}
      />
    );
  }

  return (
    <div className={`card client-card ${client.archived ? 'archived' : ''}`}>
      <div className="card-header">
        <h3>
          {client.name}{' '}
          {client.archived && <span className="badge">archived</span>}
        </h3>
        <div>
          <span className="rate">{fmtMoney(client.default_rate)}/h</span>
          <button className="btn-link" onClick={() => setEditing(true)}>
            Edit
          </button>
          <button
            className="btn-link"
            onClick={() => updateClient.mutate({ archived: !client.archived })}
          >
            {client.archived ? 'Unarchive' : 'Archive'}
          </button>
        </div>
      </div>
      <p className="muted">
        {[client.contact_name, client.email].filter(Boolean).join(' · ') || 'No contact info'}
      </p>
      <div className="projects">
        <strong>Projects:</strong>
        {projects.length === 0 && <span className="muted"> none</span>}
        {projects.map((p) => (
          <span key={p.id} className={`badge ${p.archived ? '' : 'badge-blue'}`}>
            {p.name}
            <button
              className="badge-x"
              title={p.archived ? 'Unarchive project' : 'Archive project'}
              onClick={() => updateProject.mutate({ id: p.id, archived: !p.archived })}
            >
              {p.archived ? '↺' : '×'}
            </button>
          </span>
        ))}
        <form
          className="inline-form"
          onSubmit={(e) => {
            e.preventDefault();
            if (newProject.trim()) addProject.mutate();
          }}
        >
          <input
            value={newProject}
            onChange={(e) => setNewProject(e.target.value)}
            placeholder="New project…"
          />
          <button type="submit" className="btn-secondary">
            Add
          </button>
        </form>
      </div>
    </div>
  );
}

function ClientEditor({
  client,
  onDone,
  onCancel,
}: {
  client?: Client;
  onDone: () => void;
  onCancel?: () => void;
}) {
  const [name, setName] = useState(client?.name ?? '');
  const [contactName, setContactName] = useState(client?.contact_name ?? '');
  const [email, setEmail] = useState(client?.email ?? '');
  const [address, setAddress] = useState(client?.address ?? '');
  const [rate, setRate] = useState(client ? String(client.default_rate) : '');

  const save = useMutation({
    mutationFn: () => {
      const body = {
        name,
        contact_name: contactName || null,
        email: email || null,
        address: address || null,
        default_rate: rate === '' ? 0 : parseFloat(rate),
      };
      return client ? api.clients.update(client.id, body) : api.clients.create(body);
    },
    onSuccess: onDone,
    onError: (err) => alert(err.message),
  });

  return (
    <form
      className="card"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate();
      }}
    >
      <h3>{client ? `Edit ${client.name}` : 'New client'}</h3>
      <div className="form-grid">
        <label>
          Name
          <input required value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label>
          Default rate ($/h)
          <input
            type="number"
            step="0.01"
            min="0"
            value={rate}
            onChange={(e) => setRate(e.target.value)}
          />
        </label>
        <label>
          Contact name
          <input value={contactName} onChange={(e) => setContactName(e.target.value)} />
        </label>
        <label>
          Email
          <input value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="span-2">
          Address <span className="muted">(printed on invoices)</span>
          <textarea
            rows={2}
            value={address}
            onChange={(e) => setAddress(e.target.value)}
          />
        </label>
      </div>
      <div className="modal-actions">
        {onCancel && (
          <button type="button" className="btn-secondary" onClick={onCancel}>
            Cancel
          </button>
        )}
        <button type="submit" disabled={save.isPending}>
          {client ? 'Save' : 'Add client'}
        </button>
      </div>
    </form>
  );
}
