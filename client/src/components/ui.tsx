import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import type { CSSProperties, ReactNode } from 'react';

/* ============================================================
   ICONS — 24×24, 2px stroke, round caps
   ============================================================ */
const ICONS = {
  timer: 'M12 8v5l3 2M12 21a9 9 0 100-18 9 9 0 000 18zM9 2h6',
  list: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01',
  users:
    'M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2M9 11a4 4 0 100-8 4 4 0 000 8zM23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75',
  invoice:
    'M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8zM14 2v6h6M9 13h6M9 17h6M9 9h1',
  play: 'M5 3l14 9-14 9V3z',
  stop: 'M5 5h14v14H5z',
  plus: 'M12 5v14M5 12h14',
  check: 'M20 6L9 17l-5-5',
  x: 'M18 6L6 18M6 6l12 12',
  bolt: 'M13 2L3 14h9l-1 8 10-12h-9z',
  dollar: 'M12 1v22M17 5H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6',
  cal: 'M3 4h18v18H3zM16 2v4M8 2v4M3 10h18',
  trend: 'M23 6l-9.5 9.5-5-5L1 18M17 6h6v6',
  archive: 'M21 8v13H3V8M1 3h22v5H1zM10 12h4',
  edit: 'M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7M18.5 2.5a2.12 2.12 0 013 3L12 15l-4 1 1-4 9.5-9.5z',
  trash:
    'M3 6h18M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2',
  pdf: 'M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8zM14 2v6h6M9 15h6M9 18h3',
  chevR: 'M9 18l6-6-6-6',
  search: 'M21 21l-4.35-4.35M11 18a7 7 0 100-14 7 7 0 000 14z',
  hourglass:
    'M5 22h14M5 2h14M17 22v-4.17a2 2 0 00-.59-1.42L12 12l-4.41 4.41A2 2 0 007 17.83V22M7 2v4.17a2 2 0 00.59 1.42L12 12l4.41-4.41A2 2 0 0017 6.17V2',
  arrowR: 'M5 12h14M12 5l7 7-7 7',
  sliders: 'M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6',
  briefcase:
    'M20 7H4a2 2 0 00-2 2v10a2 2 0 002 2h16a2 2 0 002-2V9a2 2 0 00-2-2zM16 21V5a2 2 0 00-2-2h-4a2 2 0 00-2 2v16',
} as const;

export type IconName = keyof typeof ICONS;

export function Icon({
  name,
  size = 18,
  style,
}: {
  name: IconName;
  size?: number;
  style?: CSSProperties;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      style={style}
    >
      <path d={ICONS[name]} />
    </svg>
  );
}

/* ============================================================
   MODAL
   ============================================================ */
export function Modal({
  title,
  onClose,
  children,
  footer,
}: {
  title: ReactNode;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
}) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [onClose]);

  return (
    <div className="overlay" onMouseDown={onClose}>
      <div className="modal" onMouseDown={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h3>{title}</h3>
          <button className="x-btn" onClick={onClose} aria-label="Close">
            <Icon name="x" />
          </button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  );
}

/* ============================================================
   FIELD WRAPPER
   ============================================================ */
export function Field({
  label,
  opt,
  span,
  children,
}: {
  label: ReactNode;
  opt?: string;
  span?: boolean;
  children: ReactNode;
}) {
  return (
    <label className={'field' + (span ? ' span2' : '')}>
      <span className="lab">
        {label}
        {opt && <span className="opt"> · {opt}</span>}
      </span>
      {children}
    </label>
  );
}

/* ============================================================
   STAT TILE
   ============================================================ */
export function Stat({
  k,
  icon,
  value,
  unit,
  sub,
  hot,
  spark,
}: {
  k: string;
  icon?: IconName;
  value: ReactNode;
  unit?: string;
  sub?: string;
  hot?: boolean;
  spark?: number[];
}) {
  return (
    <div className={'stat' + (hot ? ' hot' : '')}>
      <div className="k">
        {icon && <Icon name={icon} size={13} />}
        {k}
      </div>
      <div className="v">
        {value}
        {unit && <small>{unit}</small>}
      </div>
      {sub && <div className="sub">{sub}</div>}
      {spark && (
        <div className="spark">
          {spark.map((h, i) => (
            <i key={i} style={{ height: `${Math.max(10, h * 100)}%` }} />
          ))}
        </div>
      )}
    </div>
  );
}

/* ============================================================
   TOASTS
   ============================================================ */
const ToastCtx = createContext<(msg: string) => void>(() => {});

export const useToast = () => useContext(ToastCtx);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<{ id: number; msg: string }[]>([]);
  const nextId = useRef(0);

  const toast = useCallback((msg: string) => {
    const id = ++nextId.current;
    setToasts((t) => [...t, { id, msg }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 2600);
  }, []);

  return (
    <ToastCtx.Provider value={toast}>
      {children}
      <div className="toast-wrap">
        {toasts.map((t) => (
          <div className="toast" key={t.id}>
            <Icon name="check" size={15} />
            {t.msg}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

/* ============================================================
   LIVE TICK — re-render every second while active
   ============================================================ */
export function useTick(active: boolean) {
  const [, setN] = useState(0);
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => setN((x) => x + 1), 1000);
    return () => clearInterval(t);
  }, [active]);
}
