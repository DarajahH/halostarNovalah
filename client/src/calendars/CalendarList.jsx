import { useEffect, useState } from 'react';
import { api } from '../api.js';

export default function CalendarList({ onOpen }) {
  const [calendars, setCalendars] = useState([]);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  useEffect(() => { api('/calendars').then((d) => setCalendars(d.calendars)); }, []);
  const go = (path, body) => async (e) => {
    e.preventDefault(); setError('');
    try { onOpen((await api(path, { method: 'POST', body })).calendar.id); } catch (err) { setError(err.message); }
  };
  return (
    <>
      <h2>Your family calendars</h2>
      {error && <p className="error" role="alert">{error}</p>}
      {calendars.map((c) => <button key={c.id} className="card row" onClick={() => onOpen(c.id)}>{c.name}</button>)}
      <div className="grid2">
        <form className="card" onSubmit={go('/calendars', { name })}><h3>Create a calendar</h3>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="The Smith Family" required maxLength={60} /><button>Create</button></form>
        <form className="card" onSubmit={go('/calendars/join', { code })}><h3>Join with a code</h3>
          <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="Invite code" required /><button>Join</button></form>
      </div>
    </>
  );
}
