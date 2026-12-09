// Copyright © 2026 Victor Rodrigues (@victorrodriguessf). Consulte LICENSE.
// Tema claro/escuro. O site abre no claro; a troca feita pela pessoa fica salva no navegador.
// O index.html aplica o tema antes do React carregar, para a tela não piscar.
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { Moon, Sun } from 'lucide-react';

export type Tema = 'claro' | 'escuro';
const CHAVE = 'oncology:tema';
const Ctx = createContext<{ tema: Tema; definir: (t: Tema) => void; alternar: () => void } | null>(null);

function inicial(): Tema {
  try { const salvo = localStorage.getItem(CHAVE); if (salvo === 'claro' || salvo === 'escuro') return salvo; } catch { /* armazenamento bloqueado */ }
  return 'claro';
}

function aplicar(t: Tema) {
  const raiz = document.documentElement;
  raiz.dataset.theme = t === 'escuro' ? 'dark' : 'light';
  raiz.style.colorScheme = t === 'escuro' ? 'dark' : 'light';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t === 'escuro' ? '#0d1117' : '#1f5fae');
}

export function TemaProvider({ children }: { children: ReactNode }) {
  const [tema, setTema] = useState<Tema>(inicial);
  useEffect(() => { aplicar(tema); }, [tema]);
  const definir = useCallback((t: Tema) => { setTema(t); try { localStorage.setItem(CHAVE, t); } catch { /* segue em memória */ } }, []);
  const alternar = useCallback(() => definir(tema === 'escuro' ? 'claro' : 'escuro'), [tema, definir]);
  return <Ctx.Provider value={{ tema, definir, alternar }}>{children}</Ctx.Provider>;
}

export function useTema() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useTema fora do TemaProvider');
  return c;
}

// Seletor "Claro | Escuro" do menu do usuário
export function SeletorTema() {
  const { tema, definir } = useTema();
  return <div className="theme-switch" role="radiogroup" aria-label="Tema">
    <button type="button" role="radio" aria-checked={tema === 'claro'} className={tema === 'claro' ? 'active' : ''} onClick={() => definir('claro')}><Sun size={16} />Claro</button>
    <button type="button" role="radio" aria-checked={tema === 'escuro'} className={tema === 'escuro' ? 'active' : ''} onClick={() => definir('escuro')}><Moon size={16} />Escuro</button>
  </div>;
}

// Botão redondo de alternância (tela de login)
export function BotaoTema({ className = '' }: { className?: string }) {
  const { tema, alternar } = useTema();
  const escuro = tema === 'escuro';
  return <button type="button" className={`theme-toggle ${className}`} onClick={alternar} aria-label={escuro ? 'Usar tema claro' : 'Usar tema escuro'} title={escuro ? 'Tema claro' : 'Tema escuro'}>{escuro ? <Sun size={17} /> : <Moon size={17} />}</button>;
}
