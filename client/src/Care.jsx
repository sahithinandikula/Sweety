import React, { useEffect, useRef, useState } from 'react';
import { Link, Outlet, useMatch, useOutletContext } from 'react-router-dom';
import { api, label, today, zone } from './data';
import MealPlan from './MealPlan';
import './care.css';

const nutrients = {
  water: 'Water (ml)', protein: 'Protein (g)', vitaminC: 'Vitamin C (mg)',
  vitaminD: 'Vitamin D (µg)', vitaminB12: 'Vitamin B12 (µg)'
};
const targets = { ...nutrients, fasting: 'Fasting ceiling (mg/dl)', afterMeal: 'After-meal ceiling (mg/dl)' };
const reminderId = item => item.type + '@' + item.time;
const minute = () => new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: zone });

export function pending(plan, time) {
  return plan.reminders.filter(item => item.time <= time && !plan.completed.includes(reminderId(item)));
}

export default function Care({ userId }) {
  const [plan, setPlan] = useState();
  const [time, setTime] = useState(minute);
  const [day, setDay] = useState(today);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [notify, setNotify] = useState(false);
  const alerted = useRef(new Set());
  const showPlan = useMatch('/care');
  const current = plan?.date === day ? plan : null;
  const due = current ? pending(current, time) : [];

  useEffect(() => {
    function tick() { setTime(minute()); setDay(today()); }
    const timer = setInterval(tick, 10000);
    window.addEventListener('focus', tick);
    return () => { clearInterval(timer); window.removeEventListener('focus', tick); };
  }, []);
  useEffect(() => {
    let active = true;
    function refresh() {
      api('/care?account=' + userId).then(data => {
        if (active) {
          setPlan(old => old?.date === data.date && old.revision >= data.revision ? old : data);
          setError('');
        }
      }).catch(err => { if (active) setError(err.message); });
    }
    refresh();
    window.addEventListener('focus', refresh);
    return () => { active = false; window.removeEventListener('focus', refresh); };
  }, [day, userId]);

  useEffect(() => {
    const key = day + time;
    if (!notify || !current || alerted.current.has(key) ||
        !pending(current, time).some(item => item.time === time)) return;
    alerted.current.add(key);
    try {
      new Notification('Sweety', { body: 'Check your daily care plan.', tag: key });
    } catch { setNotify(false); setError('Browser alerts unavailable. In-app reminders still work.'); }
  }, [current, day, time, notify]);

  async function save(changes) {
    setBusy(true);
    setError('');
    try {
      const result = await api('/care?account=' + userId, { method: 'PUT', body: { ...current, ...changes } });
      setPlan(result);
      return true;
    } catch (err) { setError(err.message); return false; }
    finally { setBusy(false); }
  }
  async function toggleAlerts() {
    if (notify) return setNotify(false);
    try {
      if (!('Notification' in window) || await Notification.requestPermission() !== 'granted') throw new Error();
      setNotify(true);
    } catch { setError('Browser alerts unavailable. In-app reminders still work.'); }
  }
  return <>
    {due.length > 0 && !showPlan && <p className="due" role="status">
      {due.map(item => item.type + ' · ' + item.time).join(' / ')} — <Link to="/care">Review reminders</Link>
    </p>}
    {error && <p role="alert">Daily care · {error} <button onClick={() => location.reload()}>Reload</button></p>}
    <Outlet context={{ current, day, due, busy, save, notify, toggleAlerts, error }} />
  </>;
}

export function DailyCare() {
  const { current, day, due, busy, save, notify, toggleAlerts, error } = useOutletContext();
  if (!current) return error ? null : <p role="status">Opening daily care…</p>;
  return <div className="care" key={day}>
      <div className="section-head"><div><p className="kicker">{label(day, { weekday: 'long', month: 'long', day: 'numeric' })}</p>
        <h1>Daily care</h1></div><Link to="/">Open journal ↗</Link></div>
      <MealPlan plan={current} />
      <div className="care-grid">
        <Schedule {...{ plan: current, due, busy, save, notify, toggleAlerts }} />
        <Intake {...{ plan: current, busy, save }} />
      </div>
    </div>;
}

function Schedule({ plan, due, busy, save, notify, toggleAlerts }) {
  const { reminders, completed } = plan;
  const [warning, setWarning] = useState('');
  function add(event) {
    event.preventDefault();
    const item = Object.fromEntries(new FormData(event.currentTarget));
    if (reminders.some(r => reminderId(r) === reminderId(item))) return setWarning('Already scheduled at this time.');
    setWarning('');
    save({ reminders: [...reminders, item].sort((a, b) => a.time.localeCompare(b.time)) });
  }
  return <section>
    <p className="kicker">Every day · {zone}</p><h2>Reminders</h2>
    <p>Use your prescribed pill times. Check your records before taking medication. An unchecked reminder doesn’t mean you missed a dose.</p>
    <form className="care-row" onSubmit={add}>
      <label>Reminder<select name="type"><option>Pills</option><option>Water</option><option>Balanced meal</option></select></label>
      <label>Time<input type="time" required name="time" /></label>
      <button disabled={busy || reminders.length >= 32} className="primary">Add</button>
    </form>
    {warning && <p role="alert">{warning}</p>}
    <p role="status">{due.length ? due.length + ' to review' : 'Nothing due right now'}</p>
    {reminders.map(item => {
      const id = reminderId(item);
      const checked = completed.includes(id);
      const rest = completed.filter(saved => saved !== id);
      return <div className={'task' + (due.includes(item) ? ' pending' : '')} key={id}>
        <label><input type="checkbox" checked={checked} disabled={busy}
          onChange={() => save({ completed: checked ? rest : [...completed, id] })} />
          {item.time} · {item.type} {checked ? '✓' : due.includes(item) ? '· Due' : ''}</label>
        <button disabled={busy} aria-label={'Remove ' + item.type + ' at ' + item.time}
          onClick={() => save({ reminders: reminders.filter(r => r !== item), completed: rest })}>×</button>
      </div>;
    })}
    <p>Reminders work while Sweety is open and signed in. Sleeping tabs may delay alerts. Keep a separate medication alarm.</p>
    <button onClick={toggleAlerts}>{notify ? 'Turn off browser alerts' : 'Enable browser alerts for this session'}</button>
  </section>;
}

export function Intake({ plan, save, busy }) {
  const [mode, setMode] = useState(null);
  const { intake, goals } = plan;
  async function submit(event) {
    event.preventDefault();
    const entries = [...new FormData(event.currentTarget)].filter(([, value]) => value !== '');
    const values = Object.fromEntries(entries.map(([key, value]) => [key, Number(value)]));
    if (await save({ [mode]: values })) setMode(null);
  }
  return <section>
    <p className="kicker">From your food log</p><h2>Today’s intake</h2>
    <p>Enter daily totals from labels or your food diary. Progress reflects only what you log. It can’t confirm nutritional adequacy.</p>
    {Object.entries(nutrients).map(([key, name]) => {
      const amount = intake[key], goal = goals[key];
      const status = amount == null ? 'Not logged' : !goal ? 'No goal' : amount >= goal ? 'Goal reached' : 'Below goal';
      return <div className="nutrient" key={key}>
        <div className="ends"><strong>{name}</strong><span>{amount ?? '—'} / {goal ?? '—'} · {status}</span></div>
        {goal && amount != null && <progress aria-label={name + ' progress'} value={Math.min(amount, goal)} max={goal} />}
      </div>;
    })}
    {!mode ? <div className="care-row">
      <button className="primary" onClick={() => setMode('intake')}>Edit daily totals</button>
      <button onClick={() => setMode('goals')}>Set personal goals</button>
    </div> : <form onSubmit={submit} key={mode}>
      <h3>{mode === 'goals' ? 'Personal goals' : 'Today’s totals'}</h3>
      <p>{mode === 'goals' ? 'Use goals from your care team. Optional glucose ceilings are for meal planning only (70–249).' : 'Replace totals, don’t add increments.'} Leave blank to clear.</p>
      <div className="care-fields">{Object.entries(mode === 'goals' ? targets : nutrients).map(([key, name]) => {
        const glucose = !(key in nutrients);
        return <label key={key}>{name}<input name={key} type="number" min={glucose ? 70 : mode === 'goals' ? 0.01 : 0}
          max={glucose ? 249 : 100000} step={glucose ? 1 : 0.01} defaultValue={plan[mode][key] ?? ''} /></label>;
      })}</div>
      <button className="primary" disabled={busy}>Save {mode}</button>{' '}
      <button type="button" disabled={busy} onClick={() => setMode(null)}>Cancel</button>
    </form>}
  </section>;
}
