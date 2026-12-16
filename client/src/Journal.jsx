import React, { useCallback, useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { asUTC, label, offset, report, slots, today, useResource } from './data';
import Editor from './Editor';

export function DatePicker({ date, onDate }) {
  return <label className="picker">Selected date<input type="date" value={date} max={today()} onChange={e => {
    if (e.target.value && e.target.value <= today()) onDate(e.target.value);
  }} /></label>;
}

export default function Journal({ date, onDate }) {
  const [revision, setRevision] = useState(0);
  const [editing, setEditing] = useState(null);
  const [saved, setSaved] = useState(null);
  const start = offset(date, -((asUTC(date).getUTCDay() + 6) % 7));
  const load = useCallback(signal => Promise.all(Array.from({ length: 7 }, (_, i) =>
    report('daily', offset(start, i), signal))), [start]);
  const { data: week, error } = useResource(start + ':' + revision, load);
  const current = week?.find(day => day.date === date);
  useEffect(() => {
    if (!current || !saved) return;
    const timer = setTimeout(() => setSaved(null), 1400);
    return () => clearTimeout(timer);
  }, [current, saved]);
  return <><div className="section-head"><div><p className="kicker">Glucose journal</p><h1>Your day</h1></div><DatePicker date={date} onDate={onDate} /></div>
    <section className="sky" aria-label="Daily readings"><div className="sky-head">
      <h2>{label(date, { weekday: 'long', month: 'long', day: 'numeric' })}</h2>
      <span>{current ? current.stats.count + ' of 4 recorded' : '—'}</span></div>
      <div className="arc">
        {slots.map((slot, i) => {
          const reading = current?.readings.find(r => r.slot === slot);
          return <motion.button key={slot} className={'point phase-' + i} disabled={!current}
            aria-label={(reading ? 'Edit ' : 'Add ') + slot + (reading ? ', ' + reading.value + ' mg/dl' : '')} whileTap={{ scale: .98 }}
            onClick={() => setEditing(reading || { date, slot })}>
            <span className="sky-object" aria-hidden="true" />
            <span className="clay-control">
              <span className="slot">{slot}</span>
              <strong>{reading ? reading.value : '+'}</strong>
              <small>{reading ? 'mg/dl' : 'Add reading'}</small>
              {current && saved?.date === date && saved.slot === slot &&
                <span className="save-ripple" aria-hidden="true" />}
            </span></motion.button>;
        })}</div>
    </section>
    {error && <p role="alert">{error} <button onClick={() => setRevision(n => n + 1)}>Retry</button></p>}
    {!error && !week && <p role="status">Loading readings…</p>}
    <section className="week"><div className="week-head"><h2>This week</h2>
      <div><button aria-label="Previous week" onClick={() => onDate(offset(date, -7))}>←</button>
      <button aria-label="Next week" disabled={offset(start, 7) > today()} onClick={() => onDate(offset(date, 7) > today() ? today() : offset(date, 7))}>→</button></div></div>
      <div className="week-strip">{Array.from({ length: 7 }, (_, i) => {
        const day = offset(start, i);
        const count = week?.[i].stats.count;
        return <button key={day} aria-pressed={date === day} disabled={day > today()} onClick={() => onDate(day)}
          aria-label={label(day,{weekday:'long',month:'long',day:'numeric'}) + (count == null ? '' : ', ' + count + ' of 4 readings')}>
          <span>{label(day, { weekday: 'short' })}</span><b>{Number(day.slice(-2))}</b>
          <span className="dots" aria-hidden="true">{slots.map((s, j) => <i key={s} className={j < count ? 'filled' : ''} />)}</span>
          <small>{count ?? '–'}/4</small></button>;
      })}</div></section>
    {editing && <Editor initial={editing} onClose={() => setEditing(null)} onSaved={(next, slot) => {
      setSaved(slot ? { date: next, slot } : null);
      setEditing(null); onDate(next); setRevision(n => n + 1);
    }} />}
  </>;
}