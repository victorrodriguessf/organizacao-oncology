// Copyright © 2026 Victor Rodrigues (@victorrodriguessf). Consulte LICENSE.
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { animate, createScope, stagger } from 'animejs';
import { AlertCircle, Eye, EyeOff, LoaderCircle, ShieldCheck } from 'lucide-react';
import { useAuth } from './auth';
import { BotaoTema } from './tema';
import './login.css';

export default function Login({ notice }: { notice: string }) {
  const { login } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const root = useRef<HTMLDivElement>(null);
  const usernameRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    document.title = 'Acesso · Oncology Group';
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return () => { document.title = 'Organização · Oncology Group'; };
    const scope = createScope({ root }).add(() => {
      animate('.login-card', { opacity: [0, 1], translateY: [18, 0], duration: 650, ease: 'out(3)' });
      animate('.login-enter', { opacity: [0, 1], translateY: [10, 0], delay: stagger(60, { start: 180 }), duration: 550, ease: 'out(3)' });
    });
    return () => { scope.revert(); document.title = 'Organização · Oncology Group'; };
  }, []);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setError(''); setBusy(true);
    try { await login(username.trim(), password); }
    catch (e) { setError(e instanceof Error ? e.message : 'Não foi possível entrar.'); setPassword(''); usernameRef.current?.focus(); }
    finally { setBusy(false); }
  };

  return <div className="login-page" ref={root}>
    <BotaoTema className="login-theme" />
    <main className="login-card">
      <section className="login-hero" aria-label="Oncology Group">
        <span className="login-bubble b1" aria-hidden="true" /><span className="login-bubble b2" aria-hidden="true" />
        <div className="login-hero-inner">
          <img className="login-hero-logo login-enter" src="/logos/oncology.png" alt="Oncology Group" />
          <h2 className="login-enter">Bem-vindo ao Guia Comercial</h2>
          <p className="login-enter">Profissionais, convênios, exames e preparos de cada unidade do Oncology Group — um único acesso para toda a equipe.</p>
        </div>
      </section>
      <section className="login-access" aria-labelledby="login-title">
        <div className="login-form-wrap">
          <img className="login-mobile-logo" src="/logos/oncology.png" alt="Oncology Group" />
          <header className="login-intro login-enter"><h1 id="login-title">Acessar o sistema</h1><p>Entre com suas credenciais</p></header>
          <form className="login-form" onSubmit={submit} aria-busy={busy}>
            {notice && !error && <div className="login-notice" role="status"><ShieldCheck size={17} /><span>{notice}</span></div>}
            {error && <div className="login-error" role="alert" id="login-error"><AlertCircle size={17} /><span>{error}</span></div>}
            <div className="login-field login-enter">
              <label htmlFor="login-username">Usuário</label>
              <div className="login-input"><input ref={usernameRef} id="login-username" name="username" autoComplete="username" autoCapitalize="none" spellCheck={false} placeholder="Seu usuário" value={username} onChange={e => setUsername(e.target.value)} required maxLength={100} disabled={busy} aria-invalid={!!error} aria-describedby={error ? 'login-error' : undefined} /></div>
            </div>
            <div className="login-field login-enter">
              <label htmlFor="login-password">Senha</label>
              <div className="login-input"><input id="login-password" name="password" type={show ? 'text' : 'password'} autoComplete="current-password" placeholder="Sua senha" value={password} onChange={e => setPassword(e.target.value)} required maxLength={256} disabled={busy} aria-invalid={!!error} aria-describedby={error ? 'login-error' : undefined} /><button type="button" aria-label={show ? 'Ocultar senha' : 'Mostrar senha'} aria-pressed={show} onClick={() => setShow(!show)} disabled={busy}>{show ? <EyeOff size={18} /> : <Eye size={18} />}</button></div>
            </div>
            <button className="login-submit login-enter" type="submit" disabled={busy}>{busy ? <><LoaderCircle size={18} className="login-spinner" />Entrando…</> : 'Entrar'}</button>
            <p className="login-private login-enter"><span aria-hidden="true" />Conexão segura · acesso exclusivo à equipe autorizada</p>
          </form>
        </div>
      </section>
    </main>
    <footer className="login-footer">Oncology Group © {new Date().getFullYear()} · Pessoas. Conexões. Cuidado.</footer>
  </div>;
}
