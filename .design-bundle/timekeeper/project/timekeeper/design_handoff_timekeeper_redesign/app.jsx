/* ============================================================
   APP — shell, routing, tweaks
   ============================================================ */
const TWEAK_DEFAULTS = /*EDITMODE-BEGIN*/{
  "accent": "#f4f4f5",
  "live": "#c8f135",
  "density": "regular",
  "radius": 14,
  "grain": true,
  "glow": true
}/*EDITMODE-END*/;

const ACCENTS = {
  "#f4f4f5": "244,244,245",
  "#6c8cff": "108,140,255",
  "#ff6b3d": "255,107,61",
  "#2de1c2": "45,225,194",
  "#c8f135": "200,241,53",
};
const LIVES = {
  "#c8f135": "200,241,53",
  "#5ef0a8": "94,240,168",
  "#ff6b3d": "255,107,61",
  "#6c8cff": "108,140,255",
};
const onAccent = (hex) => {
  const c = hex.replace('#',''); const r=parseInt(c.slice(0,2),16), g=parseInt(c.slice(2,4),16), b=parseInt(c.slice(4,6),16);
  return (0.299*r+0.587*g+0.114*b) > 150 ? '#0a0b0d' : '#fafafa';
};

function App() {
  const [t, setTweak] = window.useTweaks(TWEAK_DEFAULTS);
  const store = window.TK.useStore();
  const [route, setRoute] = useState(()=> localStorage.getItem('tk_route') || 'timer');
  useEffect(()=>{ localStorage.setItem('tk_route', route); }, [route]);

  const { Rail, GlobalBar, MobileNav, Toasts } = window.UI;

  // apply tweak vars
  const dens = { compact:{gap:14,pad:16}, regular:{gap:20,pad:22}, comfy:{gap:28,pad:30} }[t.density] || {gap:20,pad:22};
  const rootStyle = {
    '--accent': t.accent,
    '--accent-rgb': ACCENTS[t.accent] || '244,244,245',
    '--on-accent': onAccent(t.accent),
    '--live': t.live,
    '--live-rgb': LIVES[t.live] || '200,241,53',
    '--radius': t.radius+'px',
    '--gap': dens.gap+'px',
    '--pad': dens.pad+'px',
    '--grain': t.grain ? 1 : 0,
  };

  // toggle glow via class
  useEffect(()=>{
    document.documentElement.classList.toggle('no-glow', !t.glow);
  }, [t.glow]);

  const View = { timer: window.TimerView, entries: window.EntriesView, clients: window.ClientsView, invoices: window.InvoicesView }[route];

  return (
    <div className="shell" style={rootStyle}>
      <Rail route={route} setRoute={setRoute} store={store} />
      <div className="main">
        <GlobalBar store={store} setRoute={setRoute} />
        <div className="view"><View store={store} /></div>
      </div>
      <MobileNav route={route} setRoute={setRoute} store={store} />
      <Toasts items={store.toasts} />

      <window.TweaksPanel>
        <window.TweakSection label="Accent" />
        <window.TweakColor label="Primary" value={t.accent}
          options={["#f4f4f5","#6c8cff","#ff6b3d","#2de1c2","#c8f135"]}
          onChange={(v)=>setTweak('accent', v)} />
        <window.TweakColor label="Live / record" value={t.live}
          options={["#c8f135","#5ef0a8","#ff6b3d","#6c8cff"]}
          onChange={(v)=>setTweak('live', v)} />
        <window.TweakSection label="Form" />
        <window.TweakRadio label="Density" value={t.density}
          options={["compact","regular","comfy"]} onChange={(v)=>setTweak('density', v)} />
        <window.TweakSlider label="Corner radius" value={t.radius} min={2} max={26} step={2} unit="px"
          onChange={(v)=>setTweak('radius', v)} />
        <window.TweakSection label="Atmosphere" />
        <window.TweakToggle label="Timer glow" value={t.glow} onChange={(v)=>setTweak('glow', v)} />
        <window.TweakToggle label="Film grain" value={t.grain} onChange={(v)=>setTweak('grain', v)} />
      </window.TweaksPanel>
    </div>
  );
}

ReactDOM.createRoot(document.getElementById('root')).render(<App />);
