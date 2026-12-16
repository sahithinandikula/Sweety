import React, { useCallback, useState } from 'react';
import { LineChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { DatePicker } from './Journal';
import { label, offset, report, useResource } from './data';

function chartDays(data) {
  const groups = new Map();
  for (const r of data.readings) {
    const values = groups.get(r.date) || [];
    values.push(r.value);
    groups.set(r.date, values);
  }
  const days = [];
  for (let date = data.range.start; date <= data.range.end; date = offset(date, 1)) {
    const values = groups.get(date);
    days.push({ date, count: values?.length || 0, day: date.slice(5), average: values ? Number((values.reduce((a,b) => a+b,0) / values.length).toFixed(1)) : null });
  }
  return days;
}

function DayTooltip({ active, payload }) {
  const day = payload?.[0]?.payload;
  if (!active || !day) return null;
  return <div className="chart-detail" role="status" aria-live="polite">
    <b>{label(day.date, { month: 'short', day: 'numeric' })}</b>
    {day.count ? <span>{day.average.toFixed(1)} mg/dl · {day.count} {day.count === 1 ? 'reading' : 'readings'}</span>
      : <span>No readings</span>}
  </div>;
}

export default function Reports({ date, onDate }) {
  const [type, setType] = useState('daily');
  const [retry, setRetry] = useState(0);
  const load = useCallback(signal => report(type, date, signal), [type, date]);
  const { data, error } = useResource(type + date + retry, load);
  const stats = data?.stats;
  return <><div className="section-head"><div><p className="kicker">Glucose journal</p><h1>Reports</h1></div><DatePicker date={date} onDate={onDate} /></div>
    <div className="switches">{[['daily','Daily'],['month-to-date','Month to date'],['monthly','Previous month']].map(([id, name]) =>
      <button key={id} aria-pressed={id === type} onClick={() => setType(id)}>{name}</button>)}</div>
    {error ? <p role="alert">{error} <button onClick={() => setRetry(n => n + 1)}>Retry</button></p> : !data ? <p role="status">Loading report…</p> :
    <section className="report"><p className="kicker">{data.range.start} — {data.range.end}</p>
      {!stats.count ? <h2>{data.message}</h2> : <><h2>Average glucose</h2>
      <div className="average">{stats.average} <small>mg/dl</small></div><p>{stats.count} {stats.count === 1 ? 'reading' : 'readings'}</p>
      <div className="range-track"><i style={{ left: (stats.highest === stats.lowest ? 50 : (Number(stats.average)-stats.lowest)/(stats.highest-stats.lowest)*100) + '%' }} /></div>
      <div className="ends"><span>Lowest · {stats.lowest}</span><span>Highest · {stats.highest}</span></div>
      {type !== 'daily' && <><h3>Daily averages</h3><ResponsiveContainer width="100%" height={200}>
        <LineChart accessibilityLayer title="Daily averages. Use left and right arrow keys to inspect dates." data={chartDays(data)} margin={{ left: 0, right: 15, top: 10, bottom: 0 }}><XAxis dataKey="day" minTickGap={25} /><YAxis width={40} domain={['auto','auto']} />
          <Tooltip content={<DayTooltip />} filterNull={false} isAnimationActive={false} cursor={{ stroke: '#584b87', strokeDasharray: '4 4' }} /><Line dataKey="average" name="Average (mg/dl)" stroke="#584b87" strokeWidth={2.5} activeDot={{ r: 6, fill: '#51457d', stroke: 'white', strokeWidth: 2 }} dot={{ r: 3 }} isAnimationActive={false} /></LineChart></ResponsiveContainer></>}
      <h3>Readings</h3><ul className="entries">{data.readings.map(r => <li key={r.id}><span>{type !== 'daily' && label(r.date,{month:'short',day:'numeric'}) + ' · '}{r.slot}</span><b>{r.value} mg/dl</b></li>)}</ul></>}
    </section>}
  </>;
}