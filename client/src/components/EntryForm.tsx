import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { TimeEntry } from '@shared';
import { api } from '../api';
import { fromInputs, toDateInput, toTimeInput } from '../lib/format';

interface Props {
  entry: TimeEntry | null; // null = create
  onClose: () => void;
}

export function EntryForm({ entry, onClose }: Props) {
  const qc = useQueryClient();
  const { data: clients = [] } = useQuery({
    queryKey: ['clients'],
    queryFn: () => api.clients.list(),
  });

  const [clientId, setClientId] = useState<number | ''>(entry?.client_id ?? '');
  const [projectId, setProjectId] = useState<number | ''>(entry?.project_id ?? '');
  const [description, setDescription] = useState(entry?.description ?? '');
  const [date, setDate] = useState(
    toDateInput(entry ? new Date(entry.started_at) : new Date())
  );
  const [startTime, setStartTime] = useState(
    entry ? toTimeInput(new Date(entry.started_at)) : '09:00'
  );
  const [mode, setMode] = useState<'end' | 'duration'>('end');
  const [endTime, setEndTime] = useState(
    entry?.ended_at ? toTimeInput(new Date(entry.ended_at)) : '10:00'
  );
  const [duration, setDuration] = useState('1');
  const [rate, setRate] = useState(entry ? String(entry.rate) : '');

  const { data: projects = [] } = useQuery({
    queryKey: ['projects', clientId || undefined],
    queryFn: () => api.projects.list(clientId as number),
    enabled: clientId !== '',
  });

  const selectedClient = clients.find((c) => c.id === clientId);

  const save = useMutation({
    mutationFn: (body: {
      client_id: number;
      project_id: number | null;
      description: string;
      started_at: string;
      ended_at: string;
      rate?: number;
    }) => (entry ? api.entries.update(entry.id, body) : api.entries.create(body)),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['entries'] });
      onClose();
    },
    onError: (err) => alert(err.message),
  });

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (clientId === '') return;
    const started_at = fromInputs(date, startTime);
    let ended_at: string;
    if (mode === 'end') {
      ended_at = fromInputs(date, endTime);
      if (ended_at <= started_at) {
        alert('End time must be after start time.');
        return;
      }
    } else {
      const hours = parseFloat(duration);
      if (!(hours > 0)) {
        alert('Duration must be a positive number of hours.');
        return;
      }
      ended_at = new Date(
        new Date(started_at).getTime() + hours * 3_600_000
      ).toISOString();
    }
    save.mutate({
      client_id: clientId,
      project_id: projectId === '' ? null : projectId,
      description,
      started_at,
      ended_at,
      ...(rate !== '' ? { rate: parseFloat(rate) } : {}),
    });
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <form className="modal card" onClick={(e) => e.stopPropagation()} onSubmit={submit}>
        <h3>{entry ? 'Edit entry' : 'Add entry'}</h3>
        <div className="form-grid">
          <label>
            Client
            <select
              required
              value={clientId}
              onChange={(e) => {
                setClientId(e.target.value ? Number(e.target.value) : '');
                setProjectId('');
              }}
            >
              <option value="">Select…</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Project
            <select
              value={projectId}
              onChange={(e) => setProjectId(e.target.value ? Number(e.target.value) : '')}
              disabled={clientId === ''}
            >
              <option value="">No project</option>
              {projects
                .filter((p) => !p.archived || p.id === entry?.project_id)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
            </select>
          </label>
          <label className="span-2">
            Description
            <input value={description} onChange={(e) => setDescription(e.target.value)} />
          </label>
          <label>
            Date
            <input
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </label>
          <label>
            Start
            <input
              type="time"
              required
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
            />
          </label>
          <label>
            <span className="mode-toggle">
              <button
                type="button"
                className={mode === 'end' ? 'active' : ''}
                onClick={() => setMode('end')}
              >
                End time
              </button>
              <button
                type="button"
                className={mode === 'duration' ? 'active' : ''}
                onClick={() => setMode('duration')}
              >
                Duration
              </button>
            </span>
            {mode === 'end' ? (
              <input
                type="time"
                required
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
              />
            ) : (
              <input
                type="number"
                step="0.25"
                min="0.01"
                required
                value={duration}
                onChange={(e) => setDuration(e.target.value)}
                placeholder="Hours"
              />
            )}
          </label>
          <label>
            Rate ($/h)
            <input
              type="number"
              step="0.01"
              min="0"
              value={rate}
              onChange={(e) => setRate(e.target.value)}
              placeholder={
                selectedClient ? `${selectedClient.default_rate} (client default)` : ''
              }
            />
          </label>
        </div>
        <div className="modal-actions">
          <button type="button" className="btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" disabled={save.isPending}>
            {entry ? 'Save' : 'Add entry'}
          </button>
        </div>
      </form>
    </div>
  );
}
