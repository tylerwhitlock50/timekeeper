import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, ApiError } from '../api';
import {
  fmtElapsedParts,
  fmtMoney,
  fmtMoneySmart,
  fmtTime,
  startOfTodayMs,
} from '../lib/format';
import { Field, Icon, Stat, useTick, useToast } from '../components/ui';
import { BudgetLine, fmtH, useBudgetStatus } from '../components/budget';

const HOUR = 3_600_000;

export function TimerPage() {
  const qc = useQueryClient();
  const toast = useToast();

  const { data: running, isLoading } = useQuery({
    queryKey: ['timer'],
    queryFn: api.timer.current,
    refetchInterval: 30_000,
  });
  const { data: clients = [] } = useQuery({
    queryKey: ['clients'],
    queryFn: () => api.clients.list(),
  });
  const { data: entries = [] } = useQuery({
    queryKey: ['entries', 'all'],
    queryFn: () => api.entries.list(),
  });

  const { data: budgets = [] } = useBudgetStatus(!!running);
  const budgetFor = (id: number | '' | undefined) => budgets.find((b) => b.client_id === id);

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

  useTick(!!running);

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['timer'] });
    qc.invalidateQueries({ queryKey: ['entries'] });
    qc.invalidateQueries({ queryKey: ['budget-status'] });
  };

  const start = useMutation({
    mutationFn: api.timer.start,
    onSuccess: (entry, vars) => {
      setDescription('');
      invalidate();
      const b = budgetFor(vars.client_id);
      if (b && b.budget_kind === 'cap' && b.state === 'over') {
        toast(
          `Heads up: ${entry.client_name} is already over its cap (${fmtH(b.used_hours)} / ${fmtH(b.budget_hours)} h)`
        );
      } else {
        toast('Clocked in — timer running');
      }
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
    onSuccess: () => {
      invalidate();
      toast('Clocked out — entry saved');
    },
    onError: (err) => alert(err.message),
  });

  /* ---- stats ---- */
  const today0 = startOfTodayMs();
  const weekStart = today0 - ((new Date().getDay() + 6) % 7) * 24 * HOUR;
  const startMs = (iso: string) => new Date(iso).getTime();

  const doneToday = entries.filter((e) => startMs(e.started_at) >= today0 && e.ended_at);
  const liveHours = running
    ? (Date.now() - new Date(running.started_at).getTime()) / HOUR
    : 0;
  const todayHours = doneToday.reduce((s, e) => s + (e.hours ?? 0), 0) + liveHours;
  const todayEarned =
    doneToday.reduce((s, e) => s + (e.amount ?? 0), 0) + liveHours * (running?.rate ?? 0);
  const weekHours =
    entries
      .filter((e) => startMs(e.started_at) >= weekStart && e.ended_at)
      .reduce((s, e) => s + (e.hours ?? 0), 0) + liveHours;
  const unbilled = entries
    .filter((e) => !e.invoice_id && e.ended_at)
    .reduce((s, e) => s + (e.amount ?? 0), 0);

  // sparkline: hours per day, last 7 days
  const spark = Array.from({ length: 7 }, (_, i) => {
    const d0 = today0 - (6 - i) * 24 * HOUR;
    const d1 = d0 + 24 * HOUR;
    return entries
      .filter((e) => startMs(e.started_at) >= d0 && startMs(e.started_at) < d1 && e.ended_at)
      .reduce((s, e) => s + (e.hours ?? 0), 0);
  });
  const sparkMax = Math.max(...spark, 1);
  const sparkNorm = spark.map((h) => h / sparkMax);

  const todayList = entries
    .filter((e) => startMs(e.started_at) >= today0)
    .sort((a, b) => startMs(b.started_at) - startMs(a.started_at));

  const elapsed = running
    ? fmtElapsedParts(Date.now() - new Date(running.started_at).getTime())
    : null;
  const activeProjects = projects.filter((p) => !p.archived);

  if (isLoading) return <p className="muted">Loading…</p>;

  return (
    <div className="view-inner fadein">
      <div className="phead">
        <div>
          <div className="eyebrow">
            {new Date().toLocaleDateString(undefined, {
              weekday: 'long',
              month: 'long',
              day: 'numeric',
            })}
          </div>
          <h1>{running ? 'On the clock.' : 'Ready when you are.'}</h1>
        </div>
      </div>

      {/* HERO */}
      {running && elapsed ? (
        <section className="hero running">
          <div className="hero-top">
            <span className="badge live dot">Recording</span>
            <span className="hero-where">
              <b>{running.client_name}</b>
              {running.project_name ? ` · ${running.project_name}` : ''}
            </span>
          </div>
          <div className="bigclock glow">
            {elapsed.h}
            <span className="sec">:{elapsed.m}</span>
            <span className="sec">:{elapsed.s}</span>
          </div>
          <div className="hero-meta">
            <span>STARTED {fmtTime(running.started_at).toUpperCase()}</span>
            <span className="dot"></span>
            <span>{fmtMoney(liveHours * running.rate)} EARNED</span>
            <span className="dot"></span>
            <span>{fmtMoneySmart(running.rate)}/HR</span>
          </div>
          {budgetFor(running.client_id) && (
            <BudgetLine status={budgetFor(running.client_id)!} />
          )}

          <input
            className="hero-desc-inp"
            value={stopDescription}
            onChange={(e) => setStopDescription(e.target.value)}
            placeholder="What are you working on?"
          />

          <div className="hero-actions">
            <button
              className="btn-clock out"
              onClick={() => stop.mutate()}
              disabled={stop.isPending}
            >
              <Icon name="stop" size={18} />
              Clock out
            </button>
          </div>
        </section>
      ) : (
        <section className="hero">
          <div className="hero-top">
            <span className="badge dot">Idle</span>
            <span className="hero-where faint">Pick a client and clock in</span>
          </div>
          <div className="bigclock">
            <span className="faint">00</span>
            <span className="sec">:00</span>
            <span className="sec">:00</span>
          </div>

          <div className="composer">
            <Field label="Client">
              <select
                className="inp"
                value={clientId}
                onChange={(e) => {
                  setClientId(e.target.value ? Number(e.target.value) : '');
                  setProjectId('');
                }}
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
            <Field label="Project" opt="optional">
              <select
                className="inp"
                value={projectId}
                onChange={(e) => setProjectId(e.target.value ? Number(e.target.value) : '')}
                disabled={clientId === ''}
              >
                <option value="">No project</option>
                {activeProjects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Description" span>
              <input
                className="hero-desc-inp"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="What are you working on?"
              />
            </Field>
          </div>

          <div className="hero-actions">
            <button
              className="btn-clock in"
              disabled={clientId === '' || start.isPending}
              onClick={() =>
                start.mutate({
                  client_id: clientId as number,
                  project_id: projectId === '' ? null : projectId,
                  description,
                })
              }
            >
              <Icon name="play" size={18} />
              Clock in
            </button>
            {clientId === '' && (
              <span className="faint mono" style={{ fontSize: 12 }}>
                Select a client to begin
              </span>
            )}
            {budgetFor(clientId) && <BudgetLine status={budgetFor(clientId)!} />}
          </div>
        </section>
      )}

      {/* STATS */}
      <div className="stat-strip mt28">
        <Stat
          k="Today"
          icon="timer"
          value={todayHours.toFixed(2)}
          unit="h"
          sub={running ? 'tracking live' : `${doneToday.length} entries`}
          hot={!!running}
          spark={sparkNorm}
        />
        <Stat
          k="Earned today"
          icon="dollar"
          value={fmtMoneySmart(Math.round(todayEarned))}
          sub="across all clients"
        />
        <Stat k="This week" icon="cal" value={weekHours.toFixed(1)} unit="h" sub="Mon — today" />
        <Stat
          k="Unbilled"
          icon="trend"
          value={fmtMoneySmart(Math.round(unbilled))}
          sub="ready to invoice"
        />
      </div>

      {/* TODAY */}
      <div className="section-title mt28">Today’s timeline</div>
      <section className="panel panel-pad">
        {todayList.length === 0 ? (
          <div className="empty">Nothing tracked yet today. Clock in above to start.</div>
        ) : (
          <div className="tline">
            {todayList.map((t) => (
              <div className="tline-row" key={t.id}>
                <div className="tline-time">
                  {fmtTime(t.started_at)}
                  {t.ended_at ? ` – ${fmtTime(t.ended_at)}` : ' – now'}
                </div>
                <div className="tline-what">
                  <b>{t.description || 'Untitled'}</b>
                  <div className="who">
                    {t.client_name}
                    {t.project_name ? ` · ${t.project_name}` : ''}
                  </div>
                </div>
                <div className="tline-hrs">
                  {t.ended_at ? (
                    `${(t.hours ?? 0).toFixed(2)}h`
                  ) : (
                    <span className="badge live dot">live</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
