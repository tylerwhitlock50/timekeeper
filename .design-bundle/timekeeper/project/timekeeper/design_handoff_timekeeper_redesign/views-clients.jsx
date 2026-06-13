/* ============================================================
   CLIENTS VIEW
   ============================================================ */
function ClientEditor({ store, client, onClose }) {
  const { Field, Input, Modal } = window.UI;
  const [name, setName] = useState(client?.name ?? '');
  const [contact, setContact] = useState(client?.contact_name ?? '');
  const [email, setEmail] = useState(client?.email ?? '');
  const [address, setAddress] = useState(client?.address ?? '');
  const [rate, setRate] = useState(client ? String(client.default_rate) : '');

  const save = (ev) => {
    ev.preventDefault();
    if (!name.trim()) return;
    const body = { name, contact_name:contact||null, email:email||null, address:address||null, default_rate: rate===''?0:parseFloat(rate) };
    if (client) store.updateClient(client.id, body); else store.addClient(body);
    onClose();
  };
  const footer = (<>
    <button className="btn ghost" onClick={onClose}>Cancel</button>
    <button className="btn primary" onClick={save}>{client?'Save changes':'Add client'}</button>
  </>);

  return (
    <Modal title={client?`Edit ${client.name}`:'New client'} onClose={onClose} footer={footer}>
      <form onSubmit={save} className="form-grid">
        <Field label="Name"><Input required value={name} onChange={(e)=>setName(e.target.value)} /></Field>
        <Field label="Default rate" opt="$/h"><Input type="number" step="0.01" min="0" value={rate} onChange={(e)=>setRate(e.target.value)} mono placeholder="0" /></Field>
        <Field label="Contact name"><Input value={contact} onChange={(e)=>setContact(e.target.value)} /></Field>
        <Field label="Email"><Input value={email} onChange={(e)=>setEmail(e.target.value)} /></Field>
        <Field label="Billing address" opt="on invoices" span><textarea className="inp" rows={2} value={address} onChange={(e)=>setAddress(e.target.value)} /></Field>
      </form>
    </Modal>
  );
}

function ClientCard({ store, client }) {
  const { I } = window.UI;
  const fmt = window.TK.fmt;
  const [newProj, setNewProj] = useState('');
  const [editing, setEditing] = useState(false);
  const projects = store.projects.filter(p=>p.client_id===client.id);
  const stats = store.entries.filter(e=>e.client_id===client.id && e._end);
  const hours = stats.reduce((s,e)=>s+(e.hours||0),0);
  const unbilled = stats.filter(e=>!e.invoice_id).reduce((s,e)=>s+(e.amount||0),0);
  const initials = client.name.split(' ').map(w=>w[0]).slice(0,2).join('').toUpperCase();

  return (
    <>
    <div className={"panel client-card"+(client.archived?" archived":"")}>
      <div className="cc-top">
        <div className="row gap12">
          <div className="avatar">{initials}</div>
          <div>
            <div className="cc-name">{client.name} {client.archived && <span className="badge">archived</span>}</div>
            <div className="cc-contact">{[client.contact_name, client.email].filter(Boolean).join(' · ') || 'No contact info'}</div>
          </div>
        </div>
        <div className="cc-rate">{fmt.money(client.default_rate)}<small>/h</small></div>
      </div>

      <div className="row" style={{gap:18, fontFamily:'var(--mono)', fontSize:12.5}}>
        <span className="faint">{hours.toFixed(1)}h tracked</span>
        {unbilled>0 && <span className="badge pos dot">{fmt.money(Math.round(unbilled))} unbilled</span>}
      </div>

      <div className="cc-projects">
        <span className="lab" style={{fontFamily:'var(--mono)',fontSize:10,letterSpacing:'.16em',textTransform:'uppercase',color:'var(--faint)'}}>Projects</span>
        {projects.length===0 && <span className="faint" style={{fontSize:12.5}}>none yet</span>}
        {projects.map(p=>(
          <span key={p.id} className={"badge"+(p.archived?"":"")} style={p.archived?{opacity:.5}:{}}>
            {p.name}
            <button className="bx" title={p.archived?'Restore':'Archive'} onClick={()=>store.updateProject(p.id,{archived:!p.archived})}>{p.archived?'↺':'×'}</button>
          </span>
        ))}
      </div>

      <div className="row" style={{justifyContent:'space-between', marginTop:4}}>
        <form className="inline-add" onSubmit={(e)=>{e.preventDefault(); if(newProj.trim()){store.addProject(client.id,newProj.trim()); setNewProj('');}}}>
          <input className="inp" value={newProj} onChange={(e)=>setNewProj(e.target.value)} placeholder="New project…" />
          <button type="submit" className="btn sm ghost"><I name="plus" size={13} /></button>
        </form>
        <div className="cc-actions">
          <button className="lbtn" onClick={()=>setEditing(true)}>Edit</button>
          <button className="lbtn" onClick={()=>store.updateClient(client.id,{archived:!client.archived})}>{client.archived?'Restore':'Archive'}</button>
        </div>
      </div>
    </div>
    {editing && <ClientEditor store={store} client={client} onClose={()=>setEditing(false)} />}
    </>
  );
}

function ClientsView({ store }) {
  const { I } = window.UI;
  const [adding, setAdding] = useState(false);
  const active = store.clients.filter(c=>!c.archived);
  const archived = store.clients.filter(c=>c.archived);

  return (
    <div className="view-inner fadein">
      <div className="phead">
        <div>
          <div className="eyebrow">Roster</div>
          <h1>Clients</h1>
          <p>Rates, contacts, and projects. Everything that flows into your invoices.</p>
        </div>
        <button className="btn primary" onClick={()=>setAdding(true)}><I name="plus" size={15} />Add client</button>
      </div>

      <div className="grid-2">
        {active.map(c=><ClientCard key={c.id} store={store} client={c} />)}
      </div>

      {archived.length>0 && <>
        <div className="section-title mt28">Archived</div>
        <div className="grid-2">{archived.map(c=><ClientCard key={c.id} store={store} client={c} />)}</div>
      </>}

      {active.length===0 && archived.length===0 && <div className="panel empty">No clients yet — add your first to start tracking.</div>}

      {adding && <ClientEditor store={store} onClose={()=>setAdding(false)} />}
    </div>
  );
}
window.ClientsView = ClientsView;
