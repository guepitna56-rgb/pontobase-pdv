import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Info,
  Lock,
  LogIn,
  Mail,
  ShieldCheck,
} from 'lucide-react';
import { INITIAL_ADMIN_EMAIL, INITIAL_ADMIN_PASSWORD } from '../lib/auth';
import { BrandLogo } from './BrandLogo';

interface LoginViewProps {
  storeName: string;
  showInitialHint: boolean;
  onLogin: (email: string, password: string, rememberMe: boolean) => Promise<void>;
}

export const LoginView: React.FC<LoginViewProps> = ({
  storeName,
  showInitialHint,
  onLogin,
}) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [capsLockOn, setCapsLockOn] = useState(false);
  const [showInitialPopup, setShowInitialPopup] = useState(showInitialHint);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await onLogin(email, password, rememberMe);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível entrar.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleFillInitial = () => {
    setEmail(INITIAL_ADMIN_EMAIL);
    setPassword(INITIAL_ADMIN_PASSWORD);
    setError(null);
    setShowInitialPopup(false);
  };

  const handlePasswordKeyEvent = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (typeof e.getModifierState === 'function') {
      setCapsLockOn(e.getModifierState('CapsLock'));
    }
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center bg-slate-100 px-4 py-8 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <div className="grid w-full max-w-4xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl lg:grid-cols-12 dark:border-slate-800 dark:bg-slate-900">
        {/* Left Brand Panel */}
        <div className="flex flex-col justify-between bg-slate-900 p-8 text-slate-100 lg:col-span-5 dark:bg-slate-950">
          <div>
            <div className="inline-flex items-center gap-3">
              <BrandLogo size="md" showText={false} />
              <div>
                <div className="font-display text-lg font-bold tracking-tight text-white">
                  PontoBase <span className="text-emerald-400">PDV</span>
                </div>
                <div className="text-[11px] font-medium text-slate-400">
                  {storeName || 'Terminal de Vendas'}
                </div>
              </div>
            </div>

            <h2 className="mt-8 font-display text-2xl font-bold leading-snug tracking-tight text-white">
              Frente de caixa rápido e controle local.
            </h2>
            <p className="mt-2.5 text-xs leading-relaxed text-slate-400">
              Vendas, estoque, clientes, cupons e fechamento de caixa salvos com segurança no próprio equipamento.
            </p>
          </div>

          <div className="mt-8 space-y-2.5 border-t border-slate-800 pt-5 text-xs text-slate-300">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
              <span>Banco de dados local pronto para operar offline</span>
            </div>
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
              <span>Acesso protegido por usuário e senha</span>
            </div>
          </div>
        </div>

        {/* Right Login Form */}
        <div className="flex flex-col justify-center p-6 sm:p-8 lg:col-span-7">
          <div className="mb-6">
            <h1 className="font-display text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
              Entrar no sistema
            </h1>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Informe seu e-mail e senha para liberar o terminal de vendas
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div>
              <label
                htmlFor="login-email"
                className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                E-mail de acesso
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="login-email"
                  type="email"
                  required
                  autoComplete="email"
                  autoFocus
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="seu@email.com"
                  className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-slate-400"
                />
              </div>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label
                  htmlFor="login-password"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Senha
                </label>
                {capsLockOn && (
                  <span className="text-[11px] font-medium text-amber-600 dark:text-amber-400">
                    Caps Lock ativado
                  </span>
                )}
              </div>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  onKeyUp={handlePasswordKeyEvent}
                  onKeyDown={handlePasswordKeyEvent}
                  placeholder="Digite sua senha"
                  className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-9 pr-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-slate-400"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 accent-slate-900"
              />
              Manter sessão conectada neste computador
            </label>

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-60 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-slate-200"
            >
              <LogIn className="h-4 w-4" />
              {submitting ? 'Entrando...' : 'Entrar no PDV'}
            </button>
          </form>

          {showInitialHint && (
            <div className="mt-4 text-center">
              <button
                type="button"
                onClick={() => setShowInitialPopup(true)}
                className="text-xs font-medium text-amber-700 underline decoration-amber-300 underline-offset-2 hover:text-amber-900 dark:text-amber-400 dark:hover:text-amber-300"
              >
                Ver credenciais de primeiro acesso
              </button>
            </div>
          )}
        </div>
      </div>

      {showInitialHint && showInitialPopup && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="initial-credentials-title"
        >
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-950/70 dark:text-amber-400">
                <Info className="h-5 w-5" />
              </div>
              <div>
                <h2
                  id="initial-credentials-title"
                  className="text-base font-semibold text-slate-900 dark:text-slate-100"
                >
                  Acesso inicial do sistema
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  Use os dados abaixo para entrar pela primeira vez. Este aviso deixa de aparecer assim que você alterar o e-mail ou a senha em Configurações.
                </p>
              </div>
            </div>

            <div className="mt-4 space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs dark:border-slate-800 dark:bg-slate-950">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500 dark:text-slate-400">E-mail inicial:</span>
                <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                  {INITIAL_ADMIN_EMAIL}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500 dark:text-slate-400">Senha inicial:</span>
                <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                  {INITIAL_ADMIN_PASSWORD}
                </span>
              </div>
            </div>

            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowInitialPopup(false)}
                className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Fechar
              </button>
              <button
                type="button"
                onClick={handleFillInitial}
                className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-slate-200"
              >
                Preencher e entrar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
