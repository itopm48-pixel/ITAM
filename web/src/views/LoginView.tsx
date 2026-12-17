import React, { useState } from 'react';
import { Eye, EyeSlash, LockKey, UserCircle, ArrowRight, WarningCircle } from '@phosphor-icons/react';
import { api } from '../api';
import { AuthAccount } from '../types';

interface LoginViewProps {
  onLoginSuccess: (account: AuthAccount) => void;
}

export const LoginView: React.FC<LoginViewProps> = ({ onLoginSuccess }) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmedUser = username.trim();
    if (!trimmedUser || !password) {
      setError('Ingresa tu usuario y contraseña para continuar.');
      return;
    }

    setLoading(true);
    try {
      const res = await api.login(trimmedUser, password);
      onLoginSuccess(res.account);
    } catch (err: any) {
      setError(err?.message || 'Usuario o contraseña incorrectos.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F7FB] flex items-center justify-center p-4 sm:p-8 text-slate-900">
      <div className="w-full max-w-[1000px] bg-white rounded-[28px] border border-[#E6E8F0] shadow-xl shadow-slate-200/60 p-3 sm:p-4 grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-6 items-stretch">
        {/* Panel Izquierdo Visual */}
        <div className="lg:col-span-6 relative rounded-[20px] overflow-hidden min-h-[260px] sm:min-h-[340px] lg:min-h-[580px] bg-[#0B0D17] flex flex-col justify-between p-7 sm:p-9 select-none">
          <img
            src="/login-hero.png"
            alt="Gestión empresarial de activos de TI"
            className="absolute inset-0 w-full h-full object-cover object-center"
          />
          <div
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(180deg, rgba(9,11,20,0.86) 0%, rgba(9,11,20,0.34) 44%, rgba(16,14,42,0.82) 100%)',
            }}
          />

          {/* Titular Superior */}
          <div className="relative z-10 max-w-sm">
            <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-white tracking-tight leading-[1.12]">
              Control Total de Activos TI
            </h1>
            <p className="mt-3 text-xs sm:text-sm text-slate-300/90 leading-relaxed font-normal">
              Inventario centralizado, custodia por colaborador y trazabilidad en tiempo real.
            </p>
          </div>

          {/* Pie del panel izquierdo */}
          <div className="relative z-10 flex items-center justify-between pt-4 border-t border-white/10">
            <div>
              <p className="text-xs font-semibold text-white">Optibelt de México</p>
              <p className="text-[11px] text-slate-300/80 font-mono">San Juan del Río · OMEX &amp; OPM</p>
            </div>
          </div>
        </div>

        {/* Panel Derecho: Formulario limpio (Solo Usuario y Contraseña) */}
        <div className="lg:col-span-6 flex flex-col justify-center px-4 py-6 sm:px-10 sm:py-10">
          <div className="w-full max-w-sm mx-auto">
            {/* Logo Optibelt + Marca */}
            <div className="flex items-center gap-3 mb-7">
              <div className="w-11 h-11 rounded-2xl bg-[#F3F2FF] border border-[#E4E2F8] flex items-center justify-center p-1.5 shrink-0">
                <img
                  src="/optibelt-logo.webp"
                  alt="Optibelt"
                  className="w-full h-full object-contain"
                />
              </div>
              <div>
                <div className="text-sm font-extrabold text-slate-900 tracking-tight font-display">
                  Opti ITAM
                </div>
                <div className="text-[11px] text-slate-500 font-medium">
                  Gestión de Activos y Custodia
                </div>
              </div>
            </div>

            <h2 className="font-display text-2xl sm:text-[26px] font-extrabold text-slate-900 tracking-tight">
              Iniciar sesión
            </h2>
            <p className="mt-1.5 text-xs sm:text-[13px] text-slate-500 leading-relaxed">
              Ingresa tus credenciales asignadas para acceder al sistema.
            </p>

            {error && (
              <div
                role="alert"
                className="mt-5 flex items-start gap-2.5 rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-medium text-rose-700"
              >
                <WarningCircle weight="duotone" className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div>
                <label
                  htmlFor="login-username"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Usuario
                </label>
                <div className="relative">
                  <UserCircle
                    weight="duotone"
                    className="w-4.5 h-4.5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  />
                  <input
                    id="login-username"
                    type="text"
                    autoComplete="username"
                    autoFocus
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="ej. admin"
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-white border border-[#E6E8F0] text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#5B4FE9] focus:ring-2 focus:ring-[#5B4FE9]/20 transition"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="login-password"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Contraseña
                </label>
                <div className="relative">
                  <LockKey
                    weight="duotone"
                    className="w-4.5 h-4.5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  />
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••••••"
                    className="w-full pl-10 pr-10 py-2.5 rounded-xl bg-white border border-[#E6E8F0] text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#5B4FE9] focus:ring-2 focus:ring-[#5B4FE9]/20 transition"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-1 rounded-lg focus-visible:ring-2 focus-visible:ring-[#5B4FE9]"
                  >
                    {showPassword ? (
                      <EyeSlash weight="duotone" className="w-4 h-4" />
                    ) : (
                      <Eye weight="duotone" className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full mt-2 inline-flex items-center justify-center gap-2 bg-[#5B4FE9] hover:bg-[#4B3FD8] disabled:opacity-60 text-white font-semibold text-sm py-3 px-4 rounded-xl shadow-sm transition-all active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-[#5B4FE9] focus-visible:ring-offset-2"
              >
                <span>{loading ? 'Verificando acceso...' : 'Iniciar sesión'}</span>
                {!loading && <ArrowRight weight="bold" className="w-4 h-4" />}
              </button>
            </form>

            <div className="mt-7 pt-5 border-t border-[#E6E8F0] flex items-center justify-between text-[11px] text-slate-400">
              <span>Acceso exclusivo para personal autorizado</span>
              <span className="font-mono">v1.0</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
