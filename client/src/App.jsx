// React hooks: useEffect runs setup work after render; useState creates
// component-owned values that update the UI when their values change.
import { useEffect, useState } from 'react';

// Shared API helper: sends requests to the /api backend and returns JSON.
// It is used by App and the components below.
import { api } from './api.js';

// Authentication screen: updates the App-level user state after login/register.
import AuthForm from './auth/AuthForm.jsx';

// Calendar selection screen: lets the user open or create/join a calendar.
// It calls onOpen to pass the selected calendar ID back to App.
import CalendarList from './calendars/CalendarList.jsx';

// Calendar detail screen: displays and manages one calendar selected by App.
import CalendarView from './calendars/CalendarView.jsx';

export default function App() {
  // undefined = authentication is still being checked;
  // null = no authenticated user; an object = the current user.
  const [user, setUser] = useState(undefined);

  // null = show the calendar list; an ID = show that calendar in CalendarView.
  const [calId, setCalId] = useState(null);

  // Run once on startup. This checks the server session and updates user,
  // connecting the initial page state to the /auth/me API endpoint.
  useEffect(() => { api('/auth/me').then((d) => setUser(d.user)).catch(() => setUser(null)); }, []);

  // Keep the UI blank while the session check is pending.
  if (user === undefined) return null;

  // Log out through the API, then reset both App-level states so the login
  // form is shown and no calendar remains selected.
  const logout = async () => { await api('/auth/logout', { method: 'POST' }); setUser(null); setCalId(null); };

  return (
    <>
      {/* Header is shared by every screen. It only shows account actions once
          authentication succeeds, and logout updates the state defined above. */}
      <header>
        <b className="brand">Halo<span>Star</span></b>
        {user && <span>{user.name} <button className="link" onClick={logout}>Log out</button></span>}
      </header>

      {/* Main content chooses exactly one screen based on shared App state:
          1. AuthForm for a signed-out user
          2. CalendarView for a selected calendar
          3. CalendarList for a signed-in user with no calendar selected */}
      <main>
        {!user ? <AuthForm onAuth={setUser} />
          : calId ? <CalendarView id={calId} onBack={() => setCalId(null)} />
          : <CalendarList onOpen={setCalId} />}
      </main>
    </>
  );
}
