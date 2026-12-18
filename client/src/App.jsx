import React, { useEffect, useState } from 'react';
import { Link, Navigate, NavLink, Route, Routes } from 'react-router-dom';
import { api, today } from './data';
import Journal from './Journal';
import Care, { DailyCare } from './Care';
const Reports = React.lazy(() => import('./Reports'));

function Brand() {
  return <span className="brand"><span aria-hidden="true" className="brand-mark">✳</span> Sweety</span>;
}

function Access({ register, onUser }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const body = Object.fromEntries(new FormData(event.currentTarget));
      const data = await api('/auth/' + (register ? 'register' : 'login'), { method: 'POST', body });
      onUser(data.user);
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  }
  return <main className="access">
    <section className="access-art"><Brand /><div><p className="kicker">Your glucose journal</p>
      <h1>A day in<br />readings.</h1></div>
      <div className="orbit" aria-hidden="true"><i /><i /><i /><i /></div>
    </section>
    <section className="access-form"><h2>{register ? 'Create your account' : 'Welcome back'}</h2>
      <form onSubmit={submit}>
        {register && <label>Name<input autoComplete="name" name="name" required maxLength={100} /></label>}
        <label>Email<input type="email" autoComplete="email" name="email" required /></label>
        <label>Password<input type="password" autoComplete={register ? 'new-password' : 'current-password'} name="password" required /></label>
        {error && <p role="alert">{error}</p>}
        <button className="primary" disabled={busy}>{register ? 'Create account' : 'Log in'}</button>
      </form>
      <Link to={register ? '/login' : '/register'}>{register ? 'Already registered? Log in' : 'Create an account'}</Link>
    </section>
  </main>;
}

export default function App() {
  const [user, setUser] = useState(undefined);
  const [error, setError] = useState('');
  const [date, setDate] = useState(today);
  useEffect(() => {
    api('/auth/me').then(data => setUser(data.user)).catch(err => {
      if (err.status === 401) setUser(null); else setError(err.message);
    });
    const expire = () => setUser(null);
    window.addEventListener('session-expired', expire);
    return () => window.removeEventListener('session-expired', expire);
  }, []);
  if (user === undefined) return <main><p role="status">{error || 'Opening your journal…'}</p>
    {error && <button onClick={() => location.reload()}>Retry</button>}</main>;
  if (!user) return <Routes>
    <Route path="/login" element={<Access key="login" onUser={setUser} />} />
    <Route path="/register" element={<Access key="register" register onUser={setUser} />} />
    <Route path="*" element={<Navigate to="/login" replace />} />
  </Routes>;
  async function logout() {
    try { await api('/auth/logout', { method: 'POST' }); setUser(null); setError(''); }
    catch (err) { setError(err.message); }
  }
  return <><a href="#content" className="skip">Skip to content</a>
    <header><div className="header-inner"><Link className="home" to="/"><Brand /></Link>
      <nav aria-label="Main"><NavLink end to="/">Journal</NavLink><NavLink to="/care">Daily care</NavLink><NavLink to="/reports">Reports</NavLink></nav>
      <button className="logout" onClick={logout}>Log out</button></div></header>
    <main id="content">{error && <p role="alert">{error}</p>}
      <Routes><Route element={<Care key={user.id} userId={user.id} />}>
        <Route path="/" element={<Journal date={date} onDate={setDate} />} />
        <Route path="/care" element={<DailyCare />} />
        <Route path="/reports" element={<React.Suspense fallback={<p role="status">Loading reports…</p>}><Reports date={date} onDate={setDate} /></React.Suspense>} />
        <Route path="*" element={<Navigate to="/" replace />} /></Route></Routes>
    </main></>;
}
