import { useEffect, useState } from 'react';
import { ArrowRight, BookOpen, Eye, EyeOff, LockKeyhole, Mail } from 'lucide-react';
import App from './App';
import { SessionContext, setAccount } from './services/session';
import { finishLibraryWrites, syncLibrary } from './stores/useLibrary';
import './account.css';

function refreshTabs() {
  try {
    localStorage.setItem('reader-session-change', Date.now().toString());
  } catch { /* Storage may be disabled, but this tab must still reset. */ }
  window.location.reload();
}

export function AccountGate() {
  const [demoEndsAt, setDemoEndsAt] = useState('');
  const [email, setEmail] = useState<string | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    let expiry: number;
    let unsubscribe: (() => void) | undefined;
    const check = async () => {
      try {
        const res = await fetch('/api/auth/me', { cache: 'no-store' });
        if (res.status === 401) {
          if (active) setEmail('');
          return;
        }
        if (!res.ok) throw new Error();
        const account = await res.json();
        if (!active) return;
        expiry = window.setTimeout(() => window.location.reload(), (account.remainingSeconds + 1) * 1000);
        setAccount(account.id);
        unsubscribe = syncLibrary(account.library);
        if (account.demo) {
          const end = new Date(Date.now() + account.remainingSeconds * 1000);
          setDemoEndsAt(end.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }));
        }
        setEmail(account.email);
      } catch {
        if (active) setError('Unable to connect to your reader.');
      }
    };
    void check();
    const changed = (event: StorageEvent) => {
      if (event.key === 'reader-session-change') window.location.reload();
    };
    const failed = () => setError('Library changes could not be saved. Check your connection.');
    window.addEventListener('storage', changed);
    window.addEventListener('library-save-error', failed);
    return () => {
      active = false;
      clearTimeout(expiry);
      unsubscribe?.();
      window.removeEventListener('storage', changed);
      window.removeEventListener('library-save-error', failed);
    };
  }, []);
  async function logout() {
    try {
      await finishLibraryWrites();
      if (!(await fetch('/api/auth/logout', { method: 'POST' })).ok) throw new Error();
      refreshTabs();
    } catch { setError('Could not sign out. Reconnect and try again.'); }
  }
  if (email === null) return <div className="account-loading">{error || 'Opening SmartPDF…'}
    {error && <button onClick={() => window.location.reload()}>Retry</button>}</div>;
  if (!email) return <Landing />;
  return <SessionContext.Provider value={{ email, demoEndsAt, logout }}>
    {error && <button role="alert" className="session-error" onClick={() => setError('')}>{error} ×</button>}
    <App />
  </SessionContext.Provider>;
}

function Landing() {
  const [register, setRegister] = useState(false);
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState<'demo' | 'account' | null>(null);
  const [error, setError] = useState('');
  async function submit(form?: HTMLFormElement) {
    setBusy(form ? 'account' : 'demo');
    setError('');
    try {
      const response = form
        ? await fetch(register ? '/api/auth/register' : '/api/auth/login', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(Object.fromEntries(new FormData(form))),
          })
        : await fetch('/api/auth/demo', { method: 'POST' });
      if (response.ok) { refreshTabs(); return; }
      const body = await response.json();
      setError(typeof body.detail === 'string' ? body.detail : 'Check your email and password.');
    } catch { setError('Unable to connect. Please try again.'); }
    setBusy(null);
  }
  return <main className="account-page">
    <section className="account-art">
      <div className="account-brand"><BookOpen size={27} /><strong>Smart<span>PDF</span></strong></div>
      <div className="account-story">
        <h1>Your library.<br /><em>Your space.</em></h1>
        <p>Chat with your PDF for answers backed by the text, quick summaries, and clear AI explanations.</p>
        <img src="/reading.svg" alt="" />
      </div>
    </section>
    <section className="account-entry">
      <form onSubmit={e => { e.preventDefault(); void submit(e.currentTarget); }}>
        <h2>{register ? 'Create your account' : 'Welcome back'}</h2>
        <p>{register ? 'Set up your personal PDF library.' : 'Sign in to open your PDF workspace.'}</p>
        <label htmlFor="email">Email address</label>
        <div className="account-input"><Mail size={18} />
          <input id="email" name="email" type="email" autoComplete="email" placeholder="you@example.com" required maxLength={254} />
        </div>
        <label htmlFor="password">Password</label>
        <div className="account-input"><LockKeyhole size={18} />
          <input id="password" name="password" type={show ? 'text' : 'password'} autoComplete={register ? 'new-password' : 'current-password'} placeholder={register ? 'At least 12 characters' : 'Enter your password'} required minLength={12} maxLength={256} />
          <button type="button" aria-label={show ? 'Hide password' : 'Show password'} onClick={() => setShow(!show)}>
            {show ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        </div>
        {error && <p role="alert">{error}</p>}
        <button className="account-submit" disabled={!!busy}>{busy === 'account' ? 'Please wait…' : register ? 'Create account' : 'Sign in'}<ArrowRight size={18} /></button>
        <button type="button" className="account-demo" disabled={!!busy} onClick={() => void submit()}>
          <BookOpen size={17} /> {busy === 'demo' ? 'Preparing demo...' : 'Try demo'}
        </button>
        <p className="demo-info">Explore three sample PDFs or upload your own. Demo files are deleted at sign-out or after one hour.</p>
        <p className="account-switch">{register ? 'Already have an account?' : 'New to SmartPDF?'}{' '}
          <button type="button" disabled={!!busy} onClick={() => { setRegister(!register); setError(''); setShow(false); }}>
            {register ? 'Sign in' : 'Create account'}
          </button>
        </p>
      </form>
    </section>
  </main>;
}
