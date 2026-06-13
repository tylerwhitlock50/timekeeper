/* ============================================================
   ENTRIES VIEW + ENTRY FORM MODAL
   ============================================================ */
function EntryForm({ store, entry, onClose }) {
  const { Field, Select, Input, Modal } = window.UI;
  const { clients, projects } = store;
  const fmt = window.TK.fmt;

  const toDateInput = (ms)=>{ const d=new Date(ms); const p=n=>String(n).padStart(2,'0'); return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}`; };
  const toTimeInput = (ms)=>{ const d=new Date(ms); const p=n=>String(n).padStart(2,'0'); return `${p(d.getHours())}:${p(d.getMinutes())}`; };

  const [clientId, setClientId] = useState(entry?.client_id ?? '');
  const [projectId, setProjectId] = useState(entry?.project_id ?? '');
  const [desc, setDesc] = useState(entry?.description ?? '');
  const [date, setDate] = useState(toDateInput(entry?._start ?? Date.now()));
  const [startT, setStartT] = useState(entry?._start ? toTimeInput(entry._start) : '09:00');
  const [mode, setMode] = useState('end');
  const [endT, setEndT] = useState(entry?._end ? toTimeInput(entry._end) : '10:00');
  const [dur, setDur] = useState('1');
  const [rate, setRate] = useState(entry ? String(entry.rate) : '');

  const activeProjects = projects.filter(p=>p.client_id===Number(clientId) && (!p.archived || p.id===entry?.project_id));
  const selClient = clients.find(c=>c.id===Number(clientId));

  const submit = (ev) => {
    ev.preventDefault();
    if (!clientId) return;
    const started_at = new Date(`${date}T${startT}`).toISOString();
    let ended_at;
    if (mode==='end') {
      ended_at = new Date(`${date}T${endT}`).toISOString();
      if (ended_at <= started_at) { store && store.toast; alert('End time must be after start time.'); return; }
    } else {
      const h = parseFloat(dur);
      if (!(h>0)) { alert('Duration must be positive.'); return; }
      ended_at = new Date(new Date(started_at).getTime()+h*window.TK.HOUR).toISOString();
    }
    const body = {
      client_id: Number(clientId),
      project_id: projectId?Number(projectId):null,
      description: desc, started_at, ended_at,
      rate: rate!=='' ? parseFloat(rate) : (selClient?.default_rate ?? 0),
    };
    if (entry) store.updateEntry(entry.id, body); else store.addEntry(body);
    onClose();
  };

  const footer = (
    <>
      <button className="btn ghost" onClick={onClose}>Cancel</button>
      <button className="btn primary" onClick={submit}>{entry?'Save changes':'Add entry'}</button>
    </>
  );

  return (
    <Modal title={entry?'Edit entry':'Add entry'} onClose={onClose} footer={footer}>
      <form onSubmit={submit} className="form-grid">
        <Field label="Client">
          <Select required value={clientId} onChange={(e)=>{setClientId(e.target.value); setProjectId('');}}>
            <option value="">Select…</option>
            {clients.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
        </Field>
        <Field label="Project" opt="optional">
          <Select value={projectId} onChange={(e)=>setProjectId(e.target.value)} disabled={!clientId}>
            <option value="">No project</option>
            {activeProjects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
          </Select>
        </Field>
        <Field label="Description" span>
          <Input value={desc} onChange={(e)=>setDesc(e.target.value)} placeholder="What did you work on?" />
        </Field>
        <Field label="Date">
          <Input type="date" required value={date} onChange={(e)=>setDate(e.target.value)} mono />
        </Field>
        <Field label="Start">
          <Input type="time" required value={startT} onChange={(e)=>setStartT(e.target.value)} mono />
        </Field>
        <Field label={<span className="row gap8">End <span className="seg" style={{marginLeft:'auto'}}>
            <button type="button" className={mode==='end'?'on':''} onClick={()=>setMode('end')}>Time</button>
            <button type="button" className={mode==='duration'?'on':''} onClick={()=>setMode('duration')}>Hours</button>
          </span></span>}>
          {mode==='end'
            ? <Input type="time" required value={endT} onChange={(e)=>setEndT(e.target.value)} mono />
            : <Input type="number" step="0.25" min="0.01" required value={dur} onChange={(e)=>setDur(e.target.value)} placeholder="Hours" mono />}
        </Field>
        <Field label="Rate" opt="$/h">
          <Input type="number" step="0.01" min="0" value={rate} onChange={(e)=>setRate(e.target.value)} mono
            placeholder={selClient?`${selClient.default_rate} (default)`:'—'} />
        </Field>
      </form>
    </Modal>
  );
}

function EntriesView({ store }) {
  const { Field, Select, Input, I } = window.UI;
  const fmt = window.TK.fmt;
  const [clientId, setClientId] = useState('');
  const [status, setStatus] = useState('');
  const [q, setQ] = useState('');
  const [editing, setEditing] = useState(undefined); // undefined=closed, null=new

  let rows = store.entries.filter(e=>e._end);
  if (clientId) rows = rows.filter(e=>e.client_id===Number(clientId));
  if (status==='unbilled') rows = rows.filter(e=>!e.invoice_id);
  if (status==='billed') rows = rows.filter(e=>e.invoice_id);
  if (q.trim()) { const s=q.toLowerCase(); rows = rows.filter(e=>(e.description||'').toLowerCase().includes(s) || e.client_name.toLowerCase().includes(s)); }
  rows = [...rows].sort((a,b)=>b._start-a._start);

  const totalH = rows.reduce((s,e)=>s+(e.hours||0),0);
  const totalA = rows.reduce((s,e)=>s+(e.amount||0),0);

  return (
    <div className="view-inner fadein">
      <div className="phead">
        <div>
          <div className="eyebrow">Log</div>
          <h1>Time entries</h1>
          <p>Every tracked session. Filter, edit, and get them ready to bill.</p>
        </div>
        <button className="btn primary" onClick={()=>setEditing(null)}><I name="plus" size={15} />Add entry</button>
      </div>

      <div className="panel panel-pad" style={{marginBottom:18}}>
        <div className="filterbar">
          <Field label="Client">
            <Select value={clientId} onChange={(e)=>setClientId(e.target.value)}>
              <option value="">All clients</option>
              {store.clients.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </Field>
          <Field label="Status">
            <Select value={status} onChange={(e)=>setStatus(e.target.value)}>
              <option value="">All</option>
              <option value="unbilled">Unbilled</option>
              <option value="billed">Billed</option>
            </Select>
          </Field>
          <Field label="Search">
            <Input value={q} onChange={(e)=>setQ(e.target.value)} placeholder="Description or client…" />
          </Field>
          <div className="summary"><b>{rows.length}</b> entries · <b>{totalH.toFixed(2)}h</b> · <b>{fmt.money2(totalA)}</b></div>
        </div>
      </div>

      <section className="panel">
        <table className="tbl">
          <thead>
            <tr>
              <th>Date</th><th>Client / Project</th><th>Description</th>
              <th className="num">Hours</th><th className="num">Rate</th><th className="num">Amount</th>
              <th>Status</th><th></th>
            </tr>
          </thead>
          <tbody>
            {rows.map(e=>(
              <tr key={e.id}>
                <td className="mono faint">{fmt.date(e._start)}<div style={{fontSize:11}}>{fmt.time(e._start)}</div></td>
                <td><span className="strong">{e.client_name}</span>{e.project_name && <div className="cell-sub" style={{fontSize:12}}>{e.project_name}</div>}</td>
                <td>{e.description || <span className="faint">—</span>}</td>
                <td className="num strong">{e.hours.toFixed(2)}</td>
                <td className="num faint">{fmt.money(e.rate)}</td>
                <td className="num strong">{fmt.money2(e.amount)}</td>
                <td>{e.invoice_id
                  ? <span className="badge pos">{store.invoiceNumber(e.invoice_id)}</span>
                  : <span className="badge">Unbilled</span>}</td>
                <td className="row-actions">
                  {!e.invoice_id && (
                    <>
                      <button className="lbtn" onClick={()=>setEditing(e)}>Edit</button>
                      <button className="lbtn danger" onClick={()=>{ if(confirm('Delete this entry?')) store.removeEntry(e.id); }}>Delete</button>
                    </>
                  )}
                </td>
              </tr>
            ))}
            {rows.length===0 && <tr><td colSpan={8}><div className="empty">No entries match these filters.</div></td></tr>}
          </tbody>
        </table>
      </section>

      {editing!==undefined && <EntryForm store={store} entry={editing} onClose={()=>setEditing(undefined)} />}
    </div>
  );
}
window.EntriesView = EntriesView;
