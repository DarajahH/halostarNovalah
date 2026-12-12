import { useState } from 'react';
import { api } from '../api.js';

export default function EventForm({ calId, defaultDate, onCreated }) {
  const [f, setF] = useState({ title: '', event_date: defaultDate, event_time: '', notes: '' });
  const [error, setError] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const submit = async (e) => {
    e.preventDefault(); setError('');
    try { await api(`/calendars/${calId}/events`, { method: 'POST', body: f }); setF({ ...f, title: '', notes: '' }); onCreated(); }
    catch (err) { setError(err.message); }
  };
  return (
    <form className="card" onSubmit={submit}>
      <h3>Add an event</h3>
      {error && <p className="error" role="alert">{error}</p>}
      <input value={f.title} onChange={set('title')} placeholder="Event title" required maxLength={100} />
      <div className="grid2">
        <label>Date<input type="date" value={f.event_date} onChange={set('event_date')} required /></label>
        <label>Time (optional)<input type="time" value={f.event_time} onChange={set('event_time')} /></label>
      </div>
      <textarea value={f.notes} onChange={set('notes')} placeholder="Notes (optional)" rows={2} maxLength={500} />
      <button>Add event</button>
    </form>
  );
}
