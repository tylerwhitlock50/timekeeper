import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../api';
import { fmtElapsedParts, fmtMoneySmart, startOfTodayMs } from '../lib/format';
import {
  ACCENT_OPTIONS,
  LIVE_OPTIONS,
  tweakStyle,
  useTweaks,
  type Tweaks,
} from '../lib/theme';
import { Field, Icon, Modal, ToastProvider, useTick, useToast } from './ui';
import type { IconName } from './ui';

const NAV: { to: string; label: string; icon: IconName; count?: 'entries' | 'clients' | 'invoices' }[] = [
  { to: '/', label: 'Timer', icon: 'timer' },
  { to: '/entries', label: 'Entries', icon: 'list', count: 'entries' },
  { to: '/clients', label: 'Clients', icon: 'users', count: 'clients' },
  { to: '/invoices', label: 'Invoices', icon: 'invoice', count: 'invoices' },
];

export function Layout() {
  const [tweaks, setTweak] = useTweaks();
  const [showAppearance, setShowAppearance] = useState(false);

  return (
    <ToastProvider>
      <div className="shell" style={tweakStyle(tweaks)}>
        <Rail onAppearance={() => setShowAppearance(true)} />
        <div className="main">
          <GlobalBar />
          <div className="view">
            <Outlet />
          </div>
        </div>
        <MobileNav />
        {showAppearance && (
          <AppearancePanel
            tweaks={tweaks}
            setTweak={setTweak}
            onClose={() => setShowAppearance(false)}
          />
        )}
      </div>
    </ToastProvider>
  );
}

/* ============================================================
   LEFT RAIL
   ============================================================ */
function Rail({ onAppearance }: { onAppearance: () => void }) {
  const { data: clients = [] } = useQuery({
    queryKey: ['clients'],
    queryFn: () => api.clients.list(),
  });
  const { data: entries = [] } = useQuery({
    queryKey: ['entries', 'all'],
    queryFn: () => api.entries.list(),
  });
  const { data: invoices = [] } = useQuery({
    queryKey: ['invoices'],
    queryFn: api.invoices.list,
  });

  const today0 = startOfTodayMs();
  const todayHours = entries
    .filter((e) => new Date(e.started_at).getTime() >= today0 && e.ended_at)
    .reduce((s, e) => s + (e.hours ?? 0), 0);
  const unbilled = entries
    .filter((e) => !e.invoice_id && e.ended_at)
    .reduce((s, e) => s + (e.amount ?? 0), 0);

  const counts = {
    entries: entries.length,
    clients: clients.filter((c) => !c.archived).length,
    invoices: invoices.length,
  };

  return (
    <aside className="rail">
      <div className="wordmark">
        <span className="glyph">
          <Icon name="hourglass" size={20} />
        </span>
        <span>
          <div className="name">Timekeeper</div>
          <div className="sub">TW · Analytics</div>
        </span>
      </div>

      <nav className="nav">
        <div className="nav-label">Workspace</div>
        {NAV.map((n) => (
          <NavLink
            key={n.to}
            to={n.to}
            end={n.to === '/'}
            className={({ isActive }) => 'nav-item' + (isActive ? ' active' : '')}
          >
            <Icon name={n.icon} />
            {n.label}
            {n.count && <span className="count">{counts[n.count]}</span>}
          </NavLink>
        ))}
      </nav>

      <div className="rail-foot">
        <div className="rail-mini">
          <div className="k">Tracked today</div>
          <div className="v">
            {todayHours.toFixed(1)}
            <small> h</small>
          </div>
        </div>
        <div className="rail-mini">
          <div className="k">Unbilled</div>
          <div className="v">{fmtMoneySmart(Math.round(unbilled))}</div>
        </div>
        <NavLink
          to="/settings"
          className={({ isActive }) => 'lbtn row gap8' + (isActive ? ' active' : '')}
          style={{ alignSelf: 'flex-start', textDecoration: 'none' }}
        >
          <Icon name="briefcase" size={13} />
          Business settings
        </NavLink>
        <button className="lbtn row gap8" onClick={onAppearance} style={{ alignSelf: 'flex-start' }}>
          <Icon name="sliders" size={13} />
          Appearance
        </button>
      </div>
    </aside>
  );
}

/* ============================================================
   GLOBAL TIMER BAR — follows you across every screen
   ============================================================ */
function GlobalBar() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const toast = useToast();

  const { data: running } = useQuery({
    queryKey: ['timer'],
    queryFn: api.timer.current,
    refetchInterval: 30_000,
  });
  useTick(!!running);

  const stop = useMutation({
    mutationFn: () => api.timer.stop({}),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['timer'] });
      qc.invalidateQueries({ queryKey: ['entries'] });
      toast('Clocked out — entry saved');
    },
    onError: (err) => alert(err.message),
  });

  if (running) {
    const e = fmtElapsedParts(Date.now() - new Date(running.started_at).getTime());
    return (
      <div className="gbar">
        <span className="live-dot"></span>
        <span className="gb-tag">Recording</span>
        <span
          className="gb-where"
          onClick={() => navigate('/')}
          style={{ cursor: 'pointer' }}
        >
          <b>{running.client_name}</b>
          {running.project_name ? ` · ${running.project_name}` : ''} —{' '}
          {running.description || 'Untitled'}
        </span>
        <span className="gb-clock">
          {e.h}:{e.m}:{e.s}
        </span>
        <button
          className="gb-btn stop"
          onClick={() => stop.mutate()}
          disabled={stop.isPending}
        >
          <Icon name="stop" size={13} />
          <span>Clock out</span>
        </button>
      </div>
    );
  }

  return (
    <div className="gbar">
      <span className="gb-tag idle">Idle</span>
      <span className="gb-where faint">No timer running</span>
      <span className="gb-clock idle">00:00:00</span>
      <button className="gb-btn" onClick={() => navigate('/')}>
        <Icon name="play" size={13} />
        <span>Start a timer</span>
      </button>
    </div>
  );
}

/* ============================================================
   MOBILE BOTTOM TAB BAR
   ============================================================ */
function MobileNav() {
  return (
    <nav className="mobnav">
      {NAV.map((n) => (
        <NavLink
          key={n.to}
          to={n.to}
          end={n.to === '/'}
          className={({ isActive }) => 'mobnav-item' + (isActive ? ' active' : '')}
        >
          <Icon name={n.icon} size={20} />
          <span>{n.label}</span>
        </NavLink>
      ))}
    </nav>
  );
}

/* ============================================================
   APPEARANCE PANEL — runtime theme tweaks
   ============================================================ */
function Swatches({
  options,
  value,
  onChange,
}: {
  options: string[];
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div className="swatch-row">
      {options.map((c) => (
        <button
          key={c}
          className={'swatch' + (c === value ? ' on' : '')}
          style={{ background: c }}
          onClick={() => onChange(c)}
          aria-label={c}
        >
          {c === value && (
            <Icon name="check" size={14} style={{ color: '#0a0b0d' }} />
          )}
        </button>
      ))}
    </div>
  );
}

function SegToggle<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <span className="seg">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          className={o.value === value ? 'on' : ''}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </span>
  );
}

function AppearancePanel({
  tweaks,
  setTweak,
  onClose,
}: {
  tweaks: Tweaks;
  setTweak: (patch: Partial<Tweaks>) => void;
  onClose: () => void;
}) {
  const onOff = (v: boolean): 'on' | 'off' => (v ? 'on' : 'off');
  return (
    <Modal title="Appearance" onClose={onClose}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
        <Field label="Accent">
          <Swatches
            options={ACCENT_OPTIONS}
            value={tweaks.accent}
            onChange={(accent) => setTweak({ accent })}
          />
        </Field>
        <Field label="Live / record">
          <Swatches
            options={LIVE_OPTIONS}
            value={tweaks.live}
            onChange={(live) => setTweak({ live })}
          />
        </Field>
        <Field label="Density">
          <SegToggle
            options={[
              { value: 'compact', label: 'Compact' },
              { value: 'regular', label: 'Regular' },
              { value: 'comfy', label: 'Comfy' },
            ]}
            value={tweaks.density}
            onChange={(density) => setTweak({ density })}
          />
        </Field>
        <Field label={`Corner radius · ${tweaks.radius}px`}>
          <input
            type="range"
            className="range"
            min={2}
            max={26}
            step={2}
            value={tweaks.radius}
            onChange={(e) => setTweak({ radius: Number(e.target.value) })}
          />
        </Field>
        <div className="row" style={{ gap: 24 }}>
          <Field label="Timer glow">
            <SegToggle
              options={[
                { value: 'on', label: 'On' },
                { value: 'off', label: 'Off' },
              ]}
              value={onOff(tweaks.glow)}
              onChange={(v) => setTweak({ glow: v === 'on' })}
            />
          </Field>
          <Field label="Film grain">
            <SegToggle
              options={[
                { value: 'on', label: 'On' },
                { value: 'off', label: 'Off' },
              ]}
              value={onOff(tweaks.grain)}
              onChange={(v) => setTweak({ grain: v === 'on' })}
            />
          </Field>
        </div>
      </div>
    </Modal>
  );
}
