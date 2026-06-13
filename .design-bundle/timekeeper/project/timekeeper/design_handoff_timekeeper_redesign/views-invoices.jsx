/* ============================================================
   INVOICES VIEW — builder + history
   ============================================================ */
function InvoicesView({ store }) {
  const { Field, Select, Input, Stat, I } = window.UI;
  const fmt = window.TK.fmt;
  const [clientId, setClientId] = useState('');
  const [selected, setSelected] = useState(new Set());
  const [notes, setNotes] = useState('');
  const [created, setCreated] = useState(null); // the just-created invoice preview

  const billable = store.entries.filter(e=>e._end && !e.invoice_id && (clientId? e.client_id===Number(clientId):false));

  // preselect all when client changes
  useEffect(()=>{ setSelected(new Set(billable.map(e=>e.id))); }, [clientId, billable.length]);

  const toggle = (id) => setSelected(prev => { const n=new Set(prev); n.has(id)?n.delete(id):n.add(id); return n; });
  const allOn = billable.length>0 && billable.every(e=>selected.has(e.id));
  const toggleAll = () => setSelected(allOn ? new Set() : new Set(billable.map(e=>e.id)));

  const selTotal = billable.filter(e=>selected.has(e.id)).reduce((s,e)=>s+(e.amount||0),0);
  const selHours = billable.filter(e=>selected.has(e.id)).reduce((s,e)=>s+(e.hours||0),0);

  const create = () => {
    if (selected.size===0) return;
    const inv = store.createInvoice(Number(clientId), [...selected], notes);
    const cli = store.clients.find(c=>c.id===Number(clientId));
    setCreated({ ...inv, client: cli, total: selTotal, hours: selHours, count: selected.size, notes });
    setNotes(''); setClientId('');
  };

  // history stats
  const totalBilled = store.invoices.reduce((sum,inv)=>{
    return sum + store.entries.filter(e=>e.invoice_id===inv.id).reduce((s,e)=>s+(e.amount||0),0);
  },0);
  const invTotal = (id) => store.entries.filter(e=>e.invoice_id===id).reduce((s,e)=>s+(e.amount||0),0);
  const invCount = (id) => store.entries.filter(e=>e.invoice_id===id).length;
  const clientName = (id) => store.clients.find(c=>c.id===id)?.name ?? '—';

  return (
    <div className="view-inner fadein">
      <div className="phead">
        <div>
          <div className="eyebrow">Billing</div>
          <h1>Invoices</h1>
          <p>Roll up unbilled time into a clean invoice and keep a record of what you’ve sent.</p>
        </div>
      </div>

      <div className="stat-strip" style={{gridTemplateColumns:'repeat(3,1fr)', marginBottom:22}}>
        <Stat k="Lifetime billed" icon="dollar" value={fmt.money(Math.round(totalBilled))} sub={`${store.invoices.length} invoices`} />
        <Stat k="Unbilled" icon="trend" value={fmt.money(Math.round(store.entries.filter(e=>!e.invoice_id&&e._end).reduce((s,e)=>s+(e.amount||0),0)))} sub="ready to bill" hot />
        <Stat k="Active clients" icon="users" value={store.clients.filter(c=>!c.archived).length} sub="on the roster" />
      </div>

      {/* BUILDER */}
      <div className="section-title">New invoice</div>
      <section className="panel" style={{marginBottom:30}}>
        <div className="panel-pad" style={{paddingBottom: clientId?14:22}}>
          <div style={{maxWidth:320}}>
            <Field label="Bill to">
              <Select value={clientId} onChange={(e)=>setClientId(e.target.value)}>
                <option value="">Select a client…</option>
                {store.clients.filter(c=>!c.archived).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
              </Select>
            </Field>
          </div>
        </div>

        {clientId!=='' && (billable.length===0 ? (
          <div className="empty" style={{borderTop:'1px solid var(--line)'}}>No unbilled entries for this client. 🎉</div>
        ) : (
          <>
            <table className="tbl">
              <thead>
                <tr>
                  <th style={{width:40}}><div className={"chk"+(allOn?" on":"")} onClick={toggleAll}><I name="check" size={12} /></div></th>
                  <th>Date</th><th>Description</th>
                  <th className="num">Hours</th><th className="num">Rate</th><th className="num">Amount</th>
                </tr>
              </thead>
              <tbody>
                {billable.map(e=>{
                  const on = selected.has(e.id);
                  return (
                    <tr key={e.id} onClick={()=>toggle(e.id)} style={{cursor:'pointer', opacity:on?1:0.45}}>
                      <td><div className={"chk"+(on?" on":"")}><I name="check" size={12} /></div></td>
                      <td className="mono faint">{fmt.date(e._start)}</td>
                      <td>{e.project_name && <span className="faint">{e.project_name} — </span>}{e.description||'Untitled'}</td>
                      <td className="num">{e.hours.toFixed(2)}</td>
                      <td className="num faint">{fmt.money(e.rate)}</td>
                      <td className="num strong">{fmt.money2(e.amount)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <div className="inv-total-bar">
              <Input value={notes} onChange={(e)=>setNotes(e.target.value)} placeholder="Notes — printed on the invoice…" style={{maxWidth:340}} />
              <div className="grow"></div>
              <div style={{textAlign:'right'}}>
                <div className="lab">{selected.size} entries · {selHours.toFixed(2)}h</div>
                <div className="amt">{fmt.money2(selTotal)}</div>
              </div>
              <button className="btn primary" disabled={selected.size===0} onClick={create} style={{padding:'13px 22px'}}>
                <I name="invoice" size={15} />Create invoice
              </button>
            </div>
          </>
        ))}
      </section>

      {/* HISTORY */}
      <div className="section-title">Invoice history</div>
      <section className="panel">
        {store.invoices.length===0 ? <div className="empty">No invoices yet.</div> : (
          <table className="tbl">
            <thead>
              <tr><th>Invoice</th><th>Client</th><th>Issued</th><th className="num">Entries</th><th className="num">Total</th><th></th></tr>
            </thead>
            <tbody>
              {store.invoices.map(inv=>(
                <tr key={inv.id}>
                  <td className="invchip">{inv.invoice_number}</td>
                  <td className="strong">{clientName(inv.client_id)}</td>
                  <td className="mono faint">{fmt.dateY(new Date(inv.issue_date).getTime())}</td>
                  <td className="num faint">{invCount(inv.id)}</td>
                  <td className="num strong">{fmt.money2(invTotal(inv.id))}</td>
                  <td className="row-actions">
                    <button className="lbtn" onClick={()=>setCreated({ id:inv.id, invoice_number:inv.invoice_number, client: store.clients.find(c=>c.id===inv.client_id), total: invTotal(inv.id), hours: store.entries.filter(e=>e.invoice_id===inv.id).reduce((s,e)=>s+(e.hours||0),0), count: invCount(inv.id), notes: inv.notes, issue_date: inv.issue_date })}>View</button>
                    <button className="lbtn danger" onClick={()=>{ if(confirm(`Void ${inv.invoice_number}? Its entries return to unbilled.`)) store.voidInvoice(inv.id); }}>Void</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {created && <InvoicePreview store={store} inv={created} onClose={()=>setCreated(null)} />}
    </div>
  );
}

/* ---------- Invoice preview (the "PDF") ---------- */
function InvoicePreview({ store, inv, onClose }) {
  const { Modal, I } = window.UI;
  const fmt = window.TK.fmt;
  const lines = store.entries.filter(e=>e.invoice_id===inv.id);
  const cli = inv.client;
  const footer = (<>
    <button className="btn ghost" onClick={onClose}>Close</button>
    <button className="btn primary" onClick={()=>store.toast?.('PDF downloaded')}><I name="pdf" size={15} />Download PDF</button>
  </>);
  return (
    <Modal title={inv.invoice_number} onClose={onClose} footer={footer}>
      <div style={{fontFamily:'var(--mono)', fontSize:13}}>
        <div className="row" style={{justifyContent:'space-between', alignItems:'flex-start', marginBottom:22}}>
          <div>
            <div style={{fontFamily:'var(--sans)', fontSize:22, fontWeight:700, letterSpacing:'-0.02em'}}>Invoice</div>
            <div className="faint" style={{marginTop:4}}>{inv.invoice_number}</div>
          </div>
          <div style={{textAlign:'right'}}>
            <div className="faint">ISSUED</div>
            <div>{fmt.dateY(new Date(inv.issue_date||Date.now()).getTime())}</div>
          </div>
        </div>
        <div className="row" style={{gap:40, marginBottom:22}}>
          <div>
            <div className="faint" style={{marginBottom:6}}>FROM</div>
            <div style={{fontFamily:'var(--sans)', fontWeight:600}}>TW · Analytics</div>
            <div className="faint">freelance@tw-analytics.io</div>
          </div>
          <div>
            <div className="faint" style={{marginBottom:6}}>BILL TO</div>
            <div style={{fontFamily:'var(--sans)', fontWeight:600}}>{cli?.name}</div>
            {(cli?.address||'').split('\n').map((l,i)=><div key={i} className="faint">{l}</div>)}
          </div>
        </div>
        <table className="tbl" style={{marginBottom:18}}>
          <thead><tr><th>Description</th><th className="num">Hrs</th><th className="num">Rate</th><th className="num">Amount</th></tr></thead>
          <tbody>
            {lines.map(e=>(
              <tr key={e.id}>
                <td style={{fontFamily:'var(--sans)'}}>{e.description||'Untitled'}<div className="faint" style={{fontFamily:'var(--mono)',fontSize:11}}>{fmt.date(e._start)}{e.project_name?` · ${e.project_name}`:''}</div></td>
                <td className="num">{e.hours.toFixed(2)}</td>
                <td className="num faint">{fmt.money(e.rate)}</td>
                <td className="num strong">{fmt.money2(e.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="row" style={{justifyContent:'flex-end', gap:30, padding:'4px 14px'}}>
          <span className="faint">TOTAL DUE</span>
          <span style={{fontFamily:'var(--mono)', fontSize:22, fontWeight:700}}>{fmt.money2(inv.total)}</span>
        </div>
        {inv.notes && <div style={{marginTop:18, paddingTop:16, borderTop:'1px solid var(--line)'}} className="faint">{inv.notes}</div>}
      </div>
    </Modal>
  );
}
window.InvoicesView = InvoicesView;
