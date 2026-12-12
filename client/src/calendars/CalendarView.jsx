import { useCallback, useEffect, useState } from 'react';
import { api } from '../api.js';
import EventForm from '../events/EventForm.jsx';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export default function CalendarView({ id, onBack }) {
  const now = new Date();
  const [ym, setYm] = useState({ y: now.getFullYear(), m: now.getMonth() });
  const [info, setInfo] = useState(null);
  const [events, setEvents] = useState([]);
  const key = `${ym.y}-${String(ym.m + 1).padStart(2, '0')}`;
  const load = useCallback(() => api(`/calendars/${id}/events?month=${key}`).then((d) => setEvents(d.events)), [id, key]);
  useEffect(() => { api(`/calendars/${id}`).then(setInfo); }, [id]);
  useEffect(() => { load(); }, [load]);
  if (!info) return null;

  const shift = (n) => { const d = new Date(ym.y, ym.m + n, 1); setYm({ y: d.getFullYear(), m: d.getMonth() }); };
  const blanks = new Date(ym.y, ym.m, 1).getDay();
  const total = new Date(ym.y, ym.m + 1, 0).getDate();
  const cells = [...Array(blanks).fill(null), ...Array.from({ length: total }, (_, i) => i + 1)];
  const onDay = (d) => events.filter((e) => Number(e.event_date.slice(8)) === d);

  return (
    <>
      <button className="link" onClick={onBack}>← All calendars</button>
      <h2>{info.calendar.name}</h2>
      <p className="muted">Invite code: <b>{info.calendar.invite_code}</b> · Members: {info.members.map((m) => m.name).join(', ')}</p>
      <div className="nav"><button onClick={() => shift(-1)}>←</button>
        <b>{new Date(ym.y, ym.m).toLocaleString(undefined, { month: 'long', year: 'numeric' })}</b>
        <button onClick={() => shift(1)}>→</button></div>
      <div className="cal">
        {DAYS.map((d) => <div key={d} className="dh">{d}</div>)}
        {cells.map((d, i) => (
          <div key={i} className="day">{d && <><div className="dn">{d}</div>
            {onDay(d).map((e) => <div key={e.id} className="ev" title={`${e.notes} (${e.author})`}>{e.event_time} {e.title}</div>)}</>}</div>
        ))}
      </div>
      <EventForm calId={id} defaultDate={`${key}-01`} onCreated={load} />
    </>
  );
}
