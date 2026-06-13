/* ============================================================
   TIMER VIEW — the showpiece
   ============================================================ */
function TimerView({ store }) {
  const { running, clients, projects } = store;
  const { Field, Select, Stat, I } = window.UI;
  const fmt = window.TK.fmt;

  const [clientId, setClientId] = useState('');
  const [projectId, setProjectId] = useState('');
  const [desc, setDesc] = useState('');
  const [stopDesc, setStopDesc] = useState(running?.description ?? '');

  useEffect(()=>{ setStopDesc(running?.description ?? ''); }, [running?.id]);

  const activeProjects = projects.filter(p=>p.client_id===Number(clientId) && !p.archived);

  // live tick
  const [, tick] = useState(0);
  useEffect(()=>{ if(!running) return; const t=setInterval(()=>tick(x=>x+1),1000); return ()=>clearInterval(t); }, [running]);

  // ---- stats ----
  const today0 = window.TK.startOfToday();
  const weekStart = today0 - ((new Date().getDay()+6)%7)*window.TK.HOUR*24;
  const doneToday = store.entries.filter(e=>e._start>=today0 && e._end);
  const liveAdd = running ? (Date.now()-new Date(running.started_at).getTime())/window.TK.HOUR : 0;
  const todayH = doneToday.reduce((s,e)=>s+(e.hours||0),0) + liveAdd;
  const todayEarn = doneToday.reduce((s,e)=>s+(e.amount||0),0) + liveAdd*(running?.rate||0);
  const weekH = store.entries.filter(e=>e._start>=weekStart && e._end).reduce((s,e)=>s+(e.hours||0),0)+liveAdd;
  const unbilled = store.entries.filter(e=>!e.invoice_id && e._end).reduce((s,e)=>s+(e.amount||0),0);

  // spark = last 7 days hours
  const spark = Array.from({length:7}, (_,i)=>{
    const d0 = today0 - (6-i)*window.TK.HOUR*24;
    const d1 = d0 + window.TK.HOUR*24;
    const h = store.entries.filter(e=>e._start>=d0 && e._start<d1 && e._end).reduce((s,e)=>s+(e.hours||0),0);
    return h;
  });
  const sparkMax = Math.max(...spark, 1);
  const sparkN = spark.map(h=>h/sparkMax);

  const todayList = [...store.entries.filter(e=>e._start>=today0)].sort((a,b)=>b._start-a._start);
  const e = running ? fmt.elapsed(Date.now()-new Date(running.started_at).getTime()) : null;
  const runCli = running && clients.find(c=>c.id===running.client_id);
  const runPrj = running && projects.find(p=>p.id===running.project_id);

  return (
    <div className="view-inner fadein">
      <div className="phead">
        <div>
          <div className="eyebrow">{new Date().toLocaleDateString(undefined,{weekday:'long', month:'long', day:'numeric'})}</div>
          <h1>{running ? 'On the clock.' : 'Ready when you are.'}</h1>
        </div>
      </div>

      {/* HERO */}
      {running ? (
        <section className="hero running">
          <div className="hero-top">
            <span className="badge live dot">Recording</span>
            <span className="hero-where"><b>{runCli?.name}</b>{runPrj?` · ${runPrj.name}`:''}</span>
          </div>
          <div className="bigclock glow">
            {e.h}<span className="sec">:{e.m}</span><span className="sec">:{e.s}</span>
          </div>
          <div className="hero-meta">
            <span>STARTED {fmt.time(new Date(running.started_at).getTime()).toUpperCase()}</span>
            <span className="dot"></span>
            <span>{fmt.money2(liveAdd*running.rate)} EARNED</span>
            <span className="dot"></span>
            <span>{fmt.money(running.rate)}/HR</span>
          </div>

          <input className="hero-desc-inp" value={stopDesc}
            onChange={(ev)=>{ setStopDesc(ev.target.value); store.updateRunningDesc(ev.target.value); }}
            placeholder="What are you working on?" />

          <div className="hero-actions">
            <button className="btn-clock out" onClick={()=>store.clockOut(stopDesc)}>
              <I name="stop" size={18} />Clock out
            </button>
          </div>
        </section>
      ) : (
        <section className="hero">
          <div className="hero-top">
            <span className="badge dot">Idle</span>
            <span className="hero-where faint">Pick a client and clock in</span>
          </div>
          <div className="bigclock"><span className="faint">00</span><span className="sec">:00</span><span className="sec">:00</span></div>

          <div className="composer">
            <Field label="Client">
              <Select value={clientId} onChange={(ev)=>{ setClientId(ev.target.value); setProjectId(''); }}>
                <option value="">Select a client…</option>
                {clients.filter(c=>!c.archived).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
              </Select>
            </Field>
            <Field label="Project" opt="optional">
              <Select value={projectId} onChange={(ev)=>setProjectId(ev.target.value)} disabled={!clientId}>
                <option value="">No project</option>
                {activeProjects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
              </Select>
            </Field>
            <Field label="Description" span>
              <input className="hero-desc-inp" value={desc} onChange={(ev)=>setDesc(ev.target.value)} placeholder="What are you working on?" />
            </Field>
          </div>

          <div className="hero-actions">
            <button className="btn-clock in" disabled={!clientId}
              onClick={()=>{ store.clockIn({client_id:Number(clientId), project_id: projectId?Number(projectId):null, description:desc}); setDesc(''); }}>
              <I name="play" size={18} />Clock in
            </button>
            {!clientId && <span className="faint mono" style={{fontSize:12}}>Select a client to begin</span>}
          </div>
        </section>
      )}

      {/* STATS */}
      <div className="stat-strip mt28">
        <Stat k="Today" icon="timer" value={todayH.toFixed(2)} unit="h" sub={running?'tracking live':`${doneToday.length} entries`} hot={!!running} spark={sparkN} />
        <Stat k="Earned today" icon="dollar" value={fmt.money(Math.round(todayEarn))} sub="across all clients" />
        <Stat k="This week" icon="cal" value={weekH.toFixed(1)} unit="h" sub="Mon — today" />
        <Stat k="Unbilled" icon="trend" value={fmt.money(Math.round(unbilled))} sub="ready to invoice" />
      </div>

      {/* TODAY */}
      <div className="section-title mt28">Today’s timeline</div>
      <section className="panel panel-pad">
        {todayList.length===0 ? (
          <div className="empty">Nothing tracked yet today. Clock in above to start.</div>
        ) : (
          <div className="tline">
            {todayList.map(t => (
              <div className="tline-row" key={t.id}>
                <div className="tline-time">{fmt.time(t._start)}{t._end?` – ${fmt.time(t._end)}`:' – now'}</div>
                <div className="tline-what">
                  <b>{t.description || 'Untitled'}</b>
                  <div className="who">{t.client_name}{t.project_name?` · ${t.project_name}`:''}</div>
                </div>
                <div className="tline-hrs">{t._end ? `${t.hours.toFixed(2)}h` : <span className="badge live dot">live</span>}</div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
window.TimerView = TimerView;
