import { useState } from 'react';
import { api } from '../api.js';

export default function AuthForm({ onAuth }) {
  const [mode, setMode] = useState('login');
  const [f, setF] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const submit = async (e) => {
    e.preventDefault(); setError('');
    try { onAuth((await api(`/auth/${mode}`, { method: 'POST', body: f })).user); }
    catch (err) { setError(err.message); }
  };
  return (
    <form className="card narrow" onSubmit={submit}>
      <h2>{mode === 'login' ? 'Welcome back' : 'Create your family account'}</h2>
      {error && <p className="error" role="alert">{error}</p>}
      {mode === 'register' && <label>Name<input value={f.name} onChange={set('name')} required maxLength={50} /></label>}
      <label>Email<input type="email" value={f.email} onChange={set('email')} required /></label>
      <label>Password<input type="password" value={f.password} onChange={set('password')} minLength={8} required /></label>
      <button>{mode === 'login' ? 'Log in' : 'Sign up'}</button>
      <p><button type="button" className="link" onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError(''); }}>
        {mode === 'login' ? 'New here? Create an account' : 'Have an account? Log in'}</button></p>
    </form>
  );
}
