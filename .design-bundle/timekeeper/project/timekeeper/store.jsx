/* ============================================================
   STORE — seed data, formatters, icons, actions
   Exposes window.TK = { useStore, fmt, Icon, ICONS }
   ============================================================ */

/* ---------- time helpers ---------- */
const HOUR = 3600000;
const now = () => Date.now();
const iso = (ms) => new Date(ms).toISOString();
const startOfToday = () => { const d = new Date(); d.setHours(0,0,0,0); return d.getTime(); };
const daysAgo = (n) => startOfToday() - n * 24 * HOUR;
// a time on day-offset n, at hour h (24h), minute m
const at = (n, h, m=0) => daysAgo(n) + h*HOUR + m*60000;

/* ---------- formatters ---------- */
const fmt = {
  money: (n) => (n==null ? '—' : n.toLocaleString('en-US',{style:'currency',currency:'USD',minimumFractionDigits: n%1?2:0, maximumFractionDigits:2})),
  money2: (n) => (n==null ? '—' : n.toLocaleString('en-US',{style:'currency',currency:'USD'})),
  hours: (h) => (h==null ? '—' : h.toFixed(2)),
  date: (ms) => new Date(ms).toLocaleDateString(undefined,{month:'short',day:'numeric'}),
  dateY: (ms) => new Date(ms).toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'}),
  time: (ms) => new Date(ms).toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'}),
  elapsed: (ms) => {
    const s = Math.max(0, Math.floor(ms/1000));
    const p = (n)=>String(n).padStart(2,'0');
    return { h: p(Math.floor(s/3600)), m: p(Math.floor((s%3600)/60)), s: p(s%60) };
  },
  dayLabel: (ms) => {
    const d0 = startOfToday();
    if (ms >= d0) return 'Today';
    if (ms >= d0 - 24*HOUR) return 'Yesterday';
    return new Date(ms).toLocaleDateString(undefined,{weekday:'long', month:'short', day:'numeric'});
  },
};

/* ---------- seed ---------- */
let _id = 100;
const nid = () => ++_id;

const SEED_CLIENTS = [
  { id: 1, name: 'Northwind Studio', contact_name: 'Dana Okafor', email: 'dana@northwind.studio', address: '88 Foundry Rd\nBrooklyn, NY 11201', default_rate: 145, archived: false },
  { id: 2, name: 'Atlas Robotics',  contact_name: 'Priya Menon',  email: 'priya@atlasrobotics.io', address: '2400 Innovation Way\nAustin, TX 78701', default_rate: 175, archived: false },
  { id: 3, name: 'Meridian Health', contact_name: 'Sam Tran',     email: 'stran@meridianhealth.org', address: '17 Clearwater Blvd\nSeattle, WA 98101', default_rate: 135, archived: false },
  { id: 4, name: 'Foxglove Coffee', contact_name: 'Lena Vogt',    email: 'lena@foxglove.coffee', address: '5 Market St\nPortland, OR 97201', default_rate: 110, archived: true },
];

const SEED_PROJECTS = [
  { id: 11, client_id: 1, name: 'Brand Refresh', archived: false },
  { id: 12, client_id: 1, name: 'Marketing Site', archived: false },
  { id: 13, client_id: 1, name: 'Q1 Campaign', archived: true },
  { id: 21, client_id: 2, name: 'Control Dashboard', archived: false },
  { id: 22, client_id: 2, name: 'Mobile App', archived: false },
  { id: 31, client_id: 3, name: 'Patient Portal', archived: false },
  { id: 32, client_id: 3, name: 'Design System', archived: false },
  { id: 41, client_id: 4, name: 'Packaging', archived: false },
];

// helper to build an entry
function E(client_id, project_id, desc, startMs, endMs, rate, invoice_id=null) {
  return { id: nid(), client_id, project_id, description: desc, started_at: iso(startMs), ended_at: endMs?iso(endMs):null, rate, invoice_id };
}

const SEED_ENTRIES = [
  // ---- billed (on invoice 9001 / 9002) ----
  E(1, 11, 'Logo exploration & moodboards', at(9, 9, 0),  at(9, 12, 30), 145, 9001),
  E(1, 11, 'Type system + color tokens',    at(8, 13, 0), at(8, 17, 15), 145, 9001),
  E(1, 12, 'Homepage wireframes',           at(7, 10, 0), at(7, 13, 0),  145, 9001),
  E(2, 21, 'Telemetry charts spec',         at(8, 9, 30), at(8, 12, 0),  175, 9002),
  E(2, 21, 'Realtime socket prototype',     at(7, 14, 0), at(7, 18, 30), 175, 9002),

  // ---- unbilled, completed ----
  E(2, 22, 'Onboarding flow redesign',      at(4, 9, 15), at(4, 12, 45), 175),
  E(2, 21, 'Dark mode pass on dashboard',   at(3, 13, 0), at(3, 16, 20), 175),
  E(3, 31, 'Appointment booking UX',        at(3, 9, 0),  at(3, 11, 30), 135),
  E(3, 32, 'Button + form components',      at(2, 10, 0), at(2, 14, 0),  135),
  E(1, 12, 'Responsive nav + footer',       at(2, 14, 30),at(2, 17, 45), 145),
  E(3, 31, 'Accessibility audit fixes',     at(1, 9, 30), at(1, 12, 0),  135),
  E(2, 22, 'Push notification settings',    at(1, 13, 0), at(1, 15, 40), 175),
  // ---- today ----
  E(1, 11, 'Brand guidelines doc',          at(0, 8, 45), at(0, 10, 30), 145),
  E(3, 32, 'Icon set — first pass',         at(0, 10, 45),at(0, 12, 5),  135),
];

const SEED_INVOICES = [
  { id: 9001, invoice_number: 'INV-0007', client_id: 1, issue_date: iso(daysAgo(6)), notes: 'Net 15. Thank you!' },
  { id: 9002, invoice_number: 'INV-0006', client_id: 2, issue_date: iso(daysAgo(6)), notes: '' },
];

// a running entry started 47 minutes ago
const SEED_RUNNING = E(2, 21, 'Building the settings panel', now() - 47*60000 - 12000, null, 175);

/* ---------- derived helpers ---------- */
function enrich(entry, clients, projects) {
  const c = clients.find(x=>x.id===entry.client_id);
  const p = entry.project_id ? projects.find(x=>x.id===entry.project_id) : null;
  const start = new Date(entry.started_at).getTime();
  const end = entry.ended_at ? new Date(entry.ended_at).getTime() : null;
  const hours = end ? (end-start)/HOUR : null;
  const amount = hours!=null ? hours*entry.rate : null;
  return { ...entry, _start:start, _end:end, hours, amount, client_name: c?.name ?? '—', project_name: p?.name ?? null };
}

/* ============================================================
   STORE HOOK
   ============================================================ */
function useStore() {
  const [clients, setClients]   = React.useState(SEED_CLIENTS);
  const [projects, setProjects] = React.useState(SEED_PROJECTS);
  const [entries, setEntries]   = React.useState(SEED_ENTRIES);
  const [invoices, setInvoices] = React.useState(SEED_INVOICES);
  const [running, setRunning]   = React.useState(SEED_RUNNING);
  const [toasts, setToasts]     = React.useState([]);

  const toast = (msg) => {
    const id = nid();
    setToasts(t => [...t, { id, msg }]);
    setTimeout(() => setToasts(t => t.filter(x=>x.id!==id)), 2600);
  };

  const ent = React.useMemo(()=> entries.map(e=>enrich(e, clients, projects)), [entries, clients, projects]);
  const invoiceNumber = (id) => invoices.find(i=>i.id===id)?.invoice_number;

  const api = {
    // timer
    clockIn: ({client_id, project_id, description}) => {
      const rate = clients.find(c=>c.id===client_id)?.default_rate ?? 0;
      setRunning(E(client_id, project_id, description, now(), null, rate));
      toast('Clocked in — timer running');
    },
    clockOut: (description) => {
      if (!running) return;
      const finished = { ...running, ended_at: iso(now()), description: description ?? running.description };
      setEntries(es => [finished, ...es]);
      setRunning(null);
      toast('Clocked out — entry saved');
    },
    updateRunningDesc: (d) => setRunning(r => r ? {...r, description:d} : r),

    // entries
    addEntry: (e) => { setEntries(es=>[{...e, id:nid(), invoice_id:null}, ...es]); toast('Entry added'); },
    updateEntry: (id, patch) => { setEntries(es=>es.map(e=>e.id===id?{...e,...patch}:e)); toast('Entry updated'); },
    removeEntry: (id) => { setEntries(es=>es.filter(e=>e.id!==id)); toast('Entry deleted'); },

    // clients
    addClient: (c) => { setClients(cs=>[...cs,{...c,id:nid(),archived:false}]); toast('Client added'); },
    updateClient: (id, patch) => { setClients(cs=>cs.map(c=>c.id===id?{...c,...patch}:c)); },
    // projects
    addProject: (client_id, name) => { setProjects(ps=>[...ps,{id:nid(),client_id,name,archived:false}]); },
    updateProject: (id, patch) => { setProjects(ps=>ps.map(p=>p.id===id?{...p,...patch}:p)); },

    // invoices
    createInvoice: (client_id, entry_ids, notes) => {
      const num = 'INV-' + String(7 + invoices.length + 1).padStart(4,'0');
      const id = nid();
      setInvoices(iv => [{ id, invoice_number:num, client_id, issue_date: iso(now()), notes: notes||'' }, ...iv]);
      setEntries(es => es.map(e => entry_ids.includes(e.id) ? {...e, invoice_id:id} : e));
      toast(`${num} created`);
      return { id, invoice_number:num };
    },
    voidInvoice: (id) => {
      setInvoices(iv => iv.filter(i=>i.id!==id));
      setEntries(es => es.map(e => e.invoice_id===id ? {...e, invoice_id:null} : e));
      toast('Invoice voided');
    },
  };

  return { clients, projects, entries: ent, invoices, running, toasts, invoiceNumber, toast, ...api };
}

/* ============================================================
   ICONS
   ============================================================ */
const ICONS = {
  timer:    'M12 8v5l3 2M12 21a9 9 0 100-18 9 9 0 000 18zM9 2h6',
  list:     'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01',
  users:    'M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2M9 11a4 4 0 100-8 4 4 0 000 8zM23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75',
  invoice:  'M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8zM14 2v6h6M9 13h6M9 17h6M9 9h1',
  play:     'M5 3l14 9-14 9V3z',
  stop:     'M5 5h14v14H5z',
  plus:     'M12 5v14M5 12h14',
  check:    'M20 6L9 17l-5-5',
  x:        'M18 6L6 18M6 6l12 12',
  bolt:     'M13 2L3 14h9l-1 8 10-12h-9z',
  dollar:   'M12 1v22M17 5H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6',
  cal:      'M3 4h18v18H3zM16 2v4M8 2v4M3 10h18',
  trend:    'M23 6l-9.5 9.5-5-5L1 18M17 6h6v6',
  archive:  'M21 8v13H3V8M1 3h22v5H1zM10 12h4',
  edit:     'M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7M18.5 2.5a2.12 2.12 0 013 3L12 15l-4 1 1-4 9.5-9.5z',
  trash:    'M3 6h18M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2',
  pdf:      'M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8zM14 2v6h6M9 15h6M9 18h3',
  chevR:    'M9 18l6-6-6-6',
  search:   'M21 21l-4.35-4.35M11 18a7 7 0 100-14 7 7 0 000 14z',
  hourglass:'M5 22h14M5 2h14M17 22v-4.17a2 2 0 00-.59-1.42L12 12l-4.41 4.41A2 2 0 007 17.83V22M7 2v4.17a2 2 0 00.59 1.42L12 12l4.41-4.41A2 2 0 0017 6.17V2',
  arrowR:   'M5 12h14M12 5l7 7-7 7',
};

function Icon({ name, size, style }) {
  const d = ICONS[name];
  return React.createElement('svg', {
    viewBox:'0 0 24 24', width:size||18, height:size||18, fill:'none',
    stroke:'currentColor', strokeWidth:2, strokeLinecap:'round', strokeLinejoin:'round', style,
  }, React.createElement('path', { d }));
}

window.TK = { useStore, fmt, Icon, ICONS, HOUR, startOfToday };
