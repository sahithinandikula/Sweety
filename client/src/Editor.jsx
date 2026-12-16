import React, { useEffect, useRef, useState } from 'react';
import { api, slots } from './data';

export default function Editor({ initial, onClose, onSaved }) {
  const dialog = useRef(null);
  const [value, setValue] = useState(String(initial.value ?? ''));
  const [date, setDate] = useState(initial.date);
  const [slot, setSlot] = useState(initial.slot);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);
  async function save(remove = false) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await api('/readings' + (initial.id ? '/' + initial.id : ''), {
        method: remove ? 'DELETE' : initial.id ? 'PUT' : 'POST',
        body: remove ? undefined : { date, slot, value }
      });
      onSaved(remove ? initial.date : date, remove ? null : slot);
    } catch (err) { setError(err.message); setBusy(false); }
  }
  const step = amount => setValue(String(Math.min(600, Math.max(40, Number(value || 100) + amount))));
  return <dialog ref={dialog} aria-labelledby="editor-title" onCancel={e => { e.preventDefault(); if (!busy) onClose(); }}>
    <div className="dialog-head"><h2 id="editor-title">{initial.id ? 'Edit reading' : 'Add reading'}</h2>
      <button aria-label="Close panel" disabled={busy} onClick={onClose}>×</button></div>
    <form noValidate onSubmit={e => { e.preventDefault(); if (!confirm) save(); }}>
      <fieldset disabled={busy}><label>Date<input type="date" value={date} onChange={e => setDate(e.target.value)} /></label>
      <label>Slot<select value={slot} onChange={e => setSlot(e.target.value)}>{slots.map(s => <option key={s}>{s}</option>)}</select></label>
      <label htmlFor="value">Glucose value (mg/dl)</label>
      <div className="stepper"><button type="button" onClick={() => step(-1)} aria-label="Decrease value">−</button>
        <input id="value" type="text" inputMode="numeric" placeholder="—" value={value} onChange={e => setValue(e.target.value)} autoFocus />
        <button type="button" onClick={() => step(1)} aria-label="Increase value">+</button></div>
      <input aria-label="Adjust glucose value" type="range" min="40" max="600" value={Number(value) || 100} onChange={e => setValue(e.target.value)} />
      {error && <p role="alert">{error}</p>}
      {confirm ? <div><p>Delete this reading?</p><button type="button" onClick={() => save(true)}>Delete reading</button> <button type="button" onClick={() => setConfirm(false)}>Keep reading</button></div>
        : <div className="actions"><button className="primary">Save reading</button>
          {initial.id && <button type="button" onClick={() => setConfirm(true)}>Delete…</button>}</div>}
      </fieldset>
    </form>
  </dialog>;
}