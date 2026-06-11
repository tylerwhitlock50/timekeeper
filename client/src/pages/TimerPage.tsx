import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, ApiError } from '../api';
import { fmtElapsed, fmtHours, fmtTime, startOfTodayIso } from '../lib/format';

function Elapsed({ since }: { since: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  return <div className="elapsed">{fmtElapsed(now - new Date(since).getTime())}</div>;
}

export function TimerPage() {
  const qc = useQueryClient();
  const { data: running, isLoading } = useQuery({
    queryKey: ['timer'],
    queryFn: api.timer.current,
    refetchInterval: 30_000,
  });
  const { data: clients = [] } = useQuery({
    queryKey: ['clients'],
    queryFn: () => api.clients.list(),
  });

  const [clientId, setClientId] = useState<number | ''>('');
  const [projectId, setProjectId] = useState<number | ''>('');
  const [description, setDescription] = useState('');
  const [stopDescription, setStopDescription] = useState('');

  const { data: projects = [] } = useQuery({
    queryKey: ['projects', clientId || undefined],
    queryFn: () => api.projects.list(clientId as number),
    enabled: clientId !== '',
  });

  // Keep the editable stop-description in sync with the running entry.
  useEffect(() => {
    setStopDescription(running?.description ?? '');
  }, [running?.id]);

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['timer'] });
    qc.invalidateQueries({ queryKey: ['entries'] });
  };

  const start = useMutation({
    mutationFn: api.timer.start,
    onSuccess: () => {
      setDescription('');
      invalidate();
    },
    onError: (err, vars) => {
      if (err instanceof ApiError && err.status === 409) {
        if (confirm('A timer is already running. Stop it and start the new one?')) {
          start.mutate({ ...vars, stop_current: true });
        }
      } else {
        alert(err.message);
      }
    },
  });

  const stop = useMutation({
    mutationFn: () => api.timer.stop({ description: stopDescription }),
    onSuccess: invalidate,
    onError: (err) => alert(err.message),
  });

  const { data: todayEntries = [] } = useQuery({
    queryKey: ['entries', 'today'],
    queryFn: () => api.entries.list({ from: startOfTodayIso() }),
  });
  const todayHours = todayEntries.reduce((sum, e) => sum + (e.hours ?? 0), 0);

  if (isLoading) return <p className="muted">Loading…</p>;

  return (
    <div className="timer-page">
      {running ? (
        <section className="card timer-card running">
          <div className="timer-meta">
            <span className="badge badge-green">Running</span>
            <h2>
              {running.client_name}
              {running.project_name ? ` · ${running.project_name}` : ''}
            </h2>
          </div>
          <Elapsed since={running.started_at} />
          <p className="muted">Started at {fmtTime(running.started_at)}</p>
          <input
            value={stopDescription}
            onChange={(e) => setStopDescription(e.target.value)}
            placeholder="What are you working on?"
          />
          <button
            className="btn-big btn-stop"
            onClick={() => stop.mutate()}
            disabled={stop.isPending}
          >
            Clock Out
          </button>
        </section>
      ) : (
        <section className="card timer-card">
          <h2>Clock In</h2>
          <div className="form-grid">
            <label>
              Client
              <select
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
            </label>
            <label>
              Project <span className="muted">(optional)</span>
              <select
                value={projectId}
                onChange={(e) => setProjectId(e.target.value ? Number(e.target.value) : '')}
                disabled={clientId === ''}
              >
                <option value="">No project</option>
                {projects
                  .filter((p) => !p.archived)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
              </select>
            </label>
            <label className="span-2">
              Description
              <input
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="What are you working on?"
              />
            </label>
          </div>
          <button
            className="btn-big btn-start"
            disabled={clientId === '' || start.isPending}
            onClick={() =>
              start.mutate({
                client_id: clientId as number,
                project_id: projectId === '' ? null : projectId,
                description,
              })
            }
          >
            Clock In
          </button>
        </section>
      )}

      <section className="card">
        <div className="card-header">
          <h3>Today</h3>
          <span className="muted">{todayHours.toFixed(2)} h</span>
        </div>
        {todayEntries.length === 0 ? (
          <p className="muted">No time tracked today yet.</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Time</th>
                <th>Client</th>
                <th>Description</th>
                <th className="num">Hours</th>
              </tr>
            </thead>
            <tbody>
              {todayEntries.map((e) => (
                <tr key={e.id}>
                  <td>
                    {fmtTime(e.started_at)}
                    {e.ended_at ? ` – ${fmtTime(e.ended_at)}` : ' –'}
                  </td>
                  <td>
                    {e.client_name}
                    {e.project_name ? ` · ${e.project_name}` : ''}
                  </td>
                  <td>{e.description}</td>
                  <td className="num">{e.ended_at ? fmtHours(e.hours) : '⏱'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
