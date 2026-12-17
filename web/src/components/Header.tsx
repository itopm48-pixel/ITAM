import React from 'react';
import { Barcode, List, SignOut, UserCircle } from '@phosphor-icons/react';
import type { AuthAccount } from '../types';

interface HeaderProps {
  title: string;
  subtitle?: string;
  onOpenScanner: () => void;
  onOpenMobileMenu?: () => void;
  account?: AuthAccount | null;
  canScan?: boolean;
  onLogout?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  title,
  subtitle,
  onOpenScanner,
  onOpenMobileMenu,
  account,
  canScan = true,
  onLogout,
}) => {
  const roleLabel =
    account?.role === 'ADMIN' ? 'Admin' : account?.role === 'OPERATOR' ? 'Operador' : 'Lectura';

  return (
    <header className="h-16 bg-white/95 backdrop-blur-sm border-b border-[#E6E8F0] px-4 sm:px-8 flex items-center justify-between sticky top-0 z-20 gap-3">
      <div className="flex items-center gap-3 min-w-0">
        {onOpenMobileMenu && (
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Abrir menú de navegación"
            className="lg:hidden p-2 rounded-xl border border-[#E6E8F0] text-slate-600 hover:bg-slate-50"
          >
            <List weight="bold" className="w-4 h-4" />
          </button>
        )}
        <div className="min-w-0">
          <h2 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight truncate">
            {title}
          </h2>
          {subtitle && (
            <p className="text-xs text-slate-500 font-medium truncate hidden sm:block">
              {subtitle}
            </p>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2.5 shrink-0">
        {canScan && (
          <button
            type="button"
            onClick={onOpenScanner}
            className="flex items-center gap-2 bg-[#5B4FE9] hover:bg-[#4B3FD8] text-white text-xs font-semibold px-3.5 py-2 rounded-xl shadow-xs transition-all active:scale-[0.98]"
          >
            <Barcode weight="duotone" className="w-4 h-4" />
            <span className="hidden sm:inline">Escanear Código</span>
            <span className="sm:hidden">Escanear</span>
          </button>
        )}

        {account && (
          <div className="flex items-center gap-1.5 pl-2 border-l border-[#E6E8F0]">
            <div className="hidden md:flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-[#F6F7FB] border border-[#E6E8F0]">
              <UserCircle weight="duotone" className="w-4 h-4 text-[#5B4FE9]" />
              <div className="leading-none">
                <p className="text-[11px] font-bold text-slate-800">{account.full_name}</p>
                <p className="text-[10px] text-slate-500 font-mono mt-0.5">
                  @{account.username} · {roleLabel}
                </p>
              </div>
            </div>

            {onLogout && (
              <button
                type="button"
                onClick={onLogout}
                aria-label="Cerrar sesión"
                title="Cerrar sesión"
                className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl border border-[#E6E8F0] text-xs font-semibold text-slate-600 hover:bg-rose-50 hover:text-rose-600 hover:border-rose-200 transition"
              >
                <SignOut weight="duotone" className="w-4 h-4" />
                <span className="hidden sm:inline">Salir</span>
              </button>
            )}
          </div>
        )}
      </div>
    </header>
  );
};
