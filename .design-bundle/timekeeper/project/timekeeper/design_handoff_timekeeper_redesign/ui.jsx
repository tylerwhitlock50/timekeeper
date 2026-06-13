/* ============================================================
   UI PRIMITIVES + APP SHELL
   ============================================================ */
const { useState, useEffect, useRef, useMemo } = React;
const I = (props) => React.createElement(window.TK.Icon, props);

/* ---------- Modal ---------- */
function Modal({ title, onClose, children, footer }) {
  useEffect(() => {
    const h = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, []);
  return (
    <div className="overlay" onMouseDown={onClose}>
      <div className="modal" onMouseDown={(e)=>e.stopPropagation()}>
        <div className="modal-head">
          <h3>{title}</h3>
          <button className="x-btn" onClick={onClose}><I name="x" /></button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  );
}

/* ---------- Field wrappers ---------- */
function Field({ label, opt, children, span }) {
  return (
    <label className={"field" + (span?" span2":"")}>
      <span className="lab">{label}{opt && <span className="opt"> · {opt}</span>}</span>
      {children}
    </label>
  );
}
function Select({ value, onChange, children, ...rest }) {
  return <select className="inp" value={value} onChange={onChange} {...rest}>{children}</select>;
}
function Input(props) { return <input className={"inp"+(props.mono?" mono":"")} {...props} />; }

/* ---------- Stat tile ---------- */
function Stat({ k, icon, value, unit, sub, hot, spark }) {
  return (
    <div className={"stat"+(hot?" hot":"")}>
      <div className="k">{icon && <I name={icon} size={13} />}{k}</div>
      <div className="v">{value}{unit && <small>{unit}</small>}</div>
      {sub && <div className="sub">{sub}</div>}
      {spark && (
        <div className="spark">
          {spark.map((h,i)=><i key={i} style={{height:`${Math.max(10,h*100)}%`}} />)}
        </div>
      )}
    </div>
  );
}

/* ---------- Toasts ---------- */
function Toasts({ items }) {
  return (
    <div className="toast-wrap">
      {items.map(t => (
        <div className="toast" key={t.id}><I name="check" size={15} />{t.msg}</div>
      ))}
    </div>
  );
}

/* ---------- Rail ---------- */
function Rail({ route, setRoute, store }) {
  const unbilled = store.entries.filter(e=>!e.invoice_id && e._end).reduce((s,e)=>s+(e.amount||0),0);
  const todayHours = store.entries.filter(e=>e._start>=window.TK.startOfToday() && e._end)
    .reduce((s,e)=>s+(e.hours||0),0);
  const nav = [
    { id:'timer',    label:'Timer',    icon:'timer' },
    { id:'entries',  label:'Entries',  icon:'list',    count: store.entries.length },
    { id:'clients',  label:'Clients',  icon:'users',   count: store.clients.filter(c=>!c.archived).length },
    { id:'invoices', label:'Invoices', icon:'invoice', count: store.invoices.length },
  ];
  return (
    <aside className="rail">
      <div className="wordmark">
        <span className="glyph"><I name="hourglass" size={20} /></span>
        <span>
          <div className="name">Timekeeper</div>
          <div className="sub">TW · Analytics</div>
        </span>
      </div>

      <nav className="nav">
        <div className="nav-label">Workspace</div>
        {nav.map(n => (
          <button key={n.id} className={"nav-item"+(route===n.id?" active":"")} onClick={()=>setRoute(n.id)}>
            <I name={n.icon} />
            {n.label}
            {n.count!=null && <span className="count">{n.count}</span>}
          </button>
        ))}
      </nav>

      <div className="rail-foot">
        <div className="rail-mini">
          <div className="k">Tracked today</div>
          <div className="v">{todayHours.toFixed(1)}<small> h</small></div>
        </div>
        <div className="rail-mini">
          <div className="k">Unbilled</div>
          <div className="v">{window.TK.fmt.money(Math.round(unbilled))}</div>
        </div>
      </div>
    </aside>
  );
}

/* ---------- Global timer bar ---------- */
function GlobalBar({ store, setRoute }) {
  const { running } = store;
  const [, tick] = useState(0);
  useEffect(() => {
    if (!running) return;
    const t = setInterval(()=>tick(x=>x+1), 1000);
    return ()=>clearInterval(t);
  }, [running]);

  if (running) {
    const e = window.TK.fmt.elapsed(Date.now() - new Date(running.started_at).getTime());
    const cli = store.clients.find(c=>c.id===running.client_id);
    const prj = store.projects.find(p=>p.id===running.project_id);
    return (
      <div className="gbar">
        <span className="live-dot"></span>
        <span className="gb-tag">Recording</span>
        <span className="gb-where" onClick={()=>setRoute('timer')} style={{cursor:'pointer'}}>
          <b>{cli?.name}</b>{prj?` · ${prj.name}`:''} — {running.description || 'Untitled'}
        </span>
        <span className="gb-clock">{e.h}:{e.m}:{e.s}</span>
        <button className="gb-btn stop" onClick={()=>store.clockOut()}>
          <I name="stop" size={13} />Clock out
        </button>
      </div>
    );
  }
  return (
    <div className="gbar">
      <span className="gb-tag idle">Idle</span>
      <span className="gb-where faint">No timer running</span>
      <span className="gb-clock idle">00:00:00</span>
      <button className="gb-btn" onClick={()=>setRoute('timer')}>
        <I name="play" size={13} />Start a timer
      </button>
    </div>
  );
}

window.UI = { Modal, Field, Select, Input, Stat, Toasts, Rail, GlobalBar, MobileNav, I };

/* ---------- Mobile bottom tab bar ---------- */
function MobileNav({ route, setRoute, store }) {
  const nav = [
    { id:'timer',    label:'Timer',    icon:'timer' },
    { id:'entries',  label:'Entries',  icon:'list' },
    { id:'clients',  label:'Clients',  icon:'users' },
    { id:'invoices', label:'Invoices', icon:'invoice' },
  ];
  return (
    <nav className="mobnav">
      {nav.map(n => (
        <button key={n.id} className={"mobnav-item"+(route===n.id?" active":"")} onClick={()=>setRoute(n.id)}>
          <I name={n.icon} size={20} />
          <span>{n.label}</span>
        </button>
      ))}
    </nav>
  );
}
