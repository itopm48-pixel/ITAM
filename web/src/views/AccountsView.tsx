import React, { useEffect, useMemo, useState } from 'react';
import {
  ShieldCheck,
  Plus,
  MagnifyingGlass,
  PencilSimple,
  Trash,
  X,
  CheckCircle,
  LockKey,
  UserPlus,
  WarningCircle,
} from '@phosphor-icons/react';
import { api } from '../api';
import { AuthAccount, AuthAccountPayload, AuthRole } from '../types';

interface AccountsViewProps {
  currentAccount: AuthAccount;
}

const MODULE_OPTIONS: { id: string; label: string; desc: string }[] = [
  { id: 'dashboard', label: 'Inicio', desc: 'Resumen general y mapa de sedes' },
  { id: 'assets', label: 'Inventario', desc: 'Listado y consulta de activos TI' },
  { id: 'users', label: 'Colaboradores', desc: 'Equipos por usuario y diagramas' },
  { id: 'workstations', label: 'Workstations', desc: 'Estaciones de trabajo y cuentas' },
  { id: 'departments', label: 'Deptos & Sites', desc: 'Infraestructura por área o bodega' },
  { id: 'consumables', label: 'Tóners & Cartuchos', desc: 'Stock y movimientos de consumibles' },
  { id: 'maintenance', label: 'Mantenimiento', desc: 'Órdenes de servicio técnico' },
  { id: 'finance', label: 'Finanzas', desc: 'Inventario de activos con vinculación de facturas (sin auditorías)' },
  { id: 'audits', label: 'Auditorías', desc: 'Campañas de escaneo físico' },
  { id: 'discrepancies', label: 'Discrepancias', desc: 'Diferencias físico vs. lógico' },
  { id: 'alerts', label: 'Alertas', desc: 'Garantías y pendientes preventivos' },
  { id: 'documents', label: 'Responsivas', desc: 'Cartas responsivas y archivos' },
];

const ROLE_DEFAULTS: Record<
  AuthRole,
  { views: string[]; can_create: boolean; can_edit: boolean; can_delete: boolean }
> = {
  ADMIN: {
    views: MODULE_OPTIONS.map((m) => m.id),
    can_create: true,
    can_edit: true,
    can_delete: true,
  },
  OPERATOR: {
    views: ['dashboard', 'assets', 'users', 'workstations', 'maintenance', 'consumables'],
    can_create: true,
    can_edit: true,
    can_delete: false,
  },
  VIEWER: {
    views: ['dashboard', 'assets', 'maintenance'],
    can_create: false,
    can_edit: false,
    can_delete: false,
  },
};

export const AccountsView: React.FC<AccountsViewProps> = ({ currentAccount }) => {
  const [accounts, setAccounts] = useState<AuthAccount[]>([]);
  const [departments, setDepartments] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<AuthAccount | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [form, setForm] = useState<AuthAccountPayload>({
    username: '',
    full_name: '',
    password: '',
    role: 'VIEWER',
    allowed_views: ROLE_DEFAULTS.VIEWER.views,
    can_create: false,
    can_edit: false,
    can_delete: false,
    department_scope: '',
    location_scope: '',
    active: true,
  });

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [accs, depts] = await Promise.all([
        api.getAuthAccounts(),
        api.getDepartments().catch(() => []),
      ]);
      setAccounts(accs);
      setDepartments(depts.map((d) => d.name).sort());
    } catch (err: any) {
      setError(err?.message || 'Error al cargar cuentas de acceso');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return accounts;
    return accounts.filter(
      (a) =>
        a.username.toLowerCase().includes(q) ||
        a.full_name.toLowerCase().includes(q) ||
        a.role.toLowerCase().includes(q) ||
        (a.department_scope || '').toLowerCase().includes(q)
    );
  }, [accounts, search]);

  const openCreateModal = () => {
    setEditingAccount(null);
    setFormError(null);
    setForm({
      username: '',
      full_name: '',
      password: '',
      role: 'VIEWER',
      allowed_views: [...ROLE_DEFAULTS.VIEWER.views],
      can_create: ROLE_DEFAULTS.VIEWER.can_create,
      can_edit: ROLE_DEFAULTS.VIEWER.can_edit,
      can_delete: ROLE_DEFAULTS.VIEWER.can_delete,
      department_scope: '',
      location_scope: '',
      active: true,
    });
    setModalOpen(true);
  };

  const openEditModal = (acc: AuthAccount) => {
    setEditingAccount(acc);
    setFormError(null);
    setForm({
      username: acc.username,
      full_name: acc.full_name,
      password: '',
      role: acc.role,
      allowed_views: acc.allowed_views.filter((v) => v !== 'accounts'),
      can_create: acc.can_create,
      can_edit: acc.can_edit,
      can_delete: acc.can_delete,
      department_scope: acc.department_scope || '',
      location_scope: acc.location_scope || '',
      active: acc.active,
    });
    setModalOpen(true);
  };

  const handleRoleChange = (role: AuthRole) => {
    const preset = ROLE_DEFAULTS[role];
    setForm((prev) => ({
      ...prev,
      role,
      allowed_views: [...preset.views],
      can_create: preset.can_create,
      can_edit: preset.can_edit,
      can_delete: preset.can_delete,
    }));
  };

  const toggleView = (viewId: string) => {
    setForm((prev) => {
      const exists = prev.allowed_views.includes(viewId);
      const nextViews = exists
        ? prev.allowed_views.filter((v) => v !== viewId)
        : [...prev.allowed_views, viewId];
      return { ...prev, allowed_views: nextViews };
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!editingAccount && (!form.username || form.username.trim().length < 3)) {
      setFormError('El nombre de usuario debe tener al menos 3 caracteres.');
      return;
    }
    if (!form.full_name.trim()) {
      setFormError('El nombre completo es obligatorio.');
      return;
    }
    if (!editingAccount && (!form.password || form.password.length < 6)) {
      setFormError('La contraseña debe tener al menos 6 caracteres.');
      return;
    }
    if (editingAccount && form.password && form.password.length < 6) {
      setFormError('Si deseas cambiar la contraseña, debe tener al menos 6 caracteres.');
      return;
    }
    if (form.role !== 'ADMIN' && form.allowed_views.length === 0) {
      setFormError('Selecciona al menos un módulo visible para esta cuenta.');
      return;
    }

    setSaving(true);
    try {
      if (editingAccount) {
        await api.updateAuthAccount(editingAccount.id, form);
      } else {
        await api.createAuthAccount(form);
      }
      setModalOpen(false);
      await loadData();
    } catch (err: any) {
      setFormError(err?.message || 'Error al guardar la cuenta');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (acc: AuthAccount) => {
    if (acc.id === currentAccount.id) return;
    if (!window.confirm(`¿Eliminar la cuenta "${acc.username}" (${acc.full_name})?`)) return;
    try {
      await api.deleteAuthAccount(acc.id);
      await loadData();
    } catch (err: any) {
      setError(err?.message || 'No se pudo eliminar la cuenta');
    }
  };

  const getRoleBadge = (role: AuthRole) => {
    switch (role) {
      case 'ADMIN':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#F3F2FF] text-[#4F46E5] border border-[#E4E2F8]">
            ADMIN
          </span>
        );
      case 'OPERATOR':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-sky-50 text-sky-700 border border-sky-200">
            OPERADOR
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
            LECTURA
          </span>
        );
    }
  };

  return (
    <div className="p-4 sm:p-8 max-w-7xl mx-auto space-y-6">
      {/* Encabezado y Acciones */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white rounded-2xl border border-[#E6E8F0] p-5 shadow-2xs">
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-[#F3F2FF] border border-[#E4E2F8] flex items-center justify-center shrink-0">
            <ShieldCheck weight="duotone" className="w-6 h-6 text-[#5B4FE9]" />
          </div>
          <div>
            <h3 className="text-base font-extrabold text-slate-900 font-display">
              Cuentas y Control de Accesos
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Administra usuarios de inicio de sesión, módulos visibles y permisos para otros departamentos.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center justify-center gap-2 bg-[#5B4FE9] hover:bg-[#4B3FD8] text-white text-xs font-semibold px-4 py-2.5 rounded-xl shadow-xs transition active:scale-[0.98]"
        >
          <UserPlus weight="duotone" className="w-4 h-4" />
          <span>Nueva Cuenta</span>
        </button>
      </div>

      {error && (
        <div className="flex items-center gap-2.5 rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs font-medium text-rose-700">
          <WarningCircle weight="duotone" className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Tabla de Cuentas */}
      <div className="bg-white rounded-2xl border border-[#E6E8F0] shadow-2xs overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E6E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs font-semibold text-slate-600">
            Mostrando <span className="font-bold text-slate-900 tabular-nums">{filtered.length}</span> de{' '}
            <span className="font-bold text-slate-900 tabular-nums">{accounts.length}</span> cuentas
          </div>
          <div className="relative w-full sm:w-72">
            <MagnifyingGlass
              weight="duotone"
              className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar usuario, nombre o depto..."
              className="w-full pl-9 pr-3 py-1.5 rounded-xl border border-[#E6E8F0] text-xs bg-[#F6F7FB] focus:bg-white focus:outline-none focus:border-[#5B4FE9] focus:ring-2 focus:ring-[#5B4FE9]/20"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#F6F7FB] border-b border-[#E6E8F0] text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <th className="px-5 py-3">Usuario / Nombre</th>
                <th className="px-4 py-3">Rol</th>
                <th className="px-4 py-3">Permisos</th>
                <th className="px-4 py-3">Módulos Visibles</th>
                <th className="px-4 py-3">Estado</th>
                <th className="px-4 py-3">Último Acceso</th>
                <th className="px-5 py-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6E8F0] text-xs">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-5 py-10 text-center text-slate-400">
                    Cargando cuentas de acceso...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-10 text-center text-slate-400">
                    No se encontraron cuentas.
                  </td>
                </tr>
              ) : (
                filtered.map((acc) => (
                  <tr key={acc.id} className="hover:bg-slate-50/70 transition">
                    <td className="px-5 py-3.5">
                      <div className="font-bold text-slate-900">{acc.full_name}</div>
                      <div className="font-mono text-[11px] text-slate-500">
                        @{acc.username}
                        {acc.department_scope ? ` · ${acc.department_scope}` : ''}
                        {acc.location_scope ? ` (${acc.location_scope})` : ''}
                      </div>
                    </td>
                    <td className="px-4 py-3.5">{getRoleBadge(acc.role)}</td>
                    <td className="px-4 py-3.5">
                      <div className="flex flex-wrap gap-1">
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-semibold text-[10px]">
                          Ver
                        </span>
                        {acc.can_create && (
                          <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold text-[10px]">
                            Agregar
                          </span>
                        )}
                        {acc.can_edit && (
                          <span className="px-2 py-0.5 rounded-md bg-sky-50 text-sky-700 border border-sky-200 font-semibold text-[10px]">
                            Editar
                          </span>
                        )}
                        {acc.can_delete && (
                          <span className="px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 border border-rose-200 font-semibold text-[10px]">
                            Eliminar
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      {acc.role === 'ADMIN' ? (
                        <span className="text-slate-600 font-medium">Acceso total (todos)</span>
                      ) : (
                        <span className="text-slate-700 font-medium tabular-nums">
                          {acc.allowed_views.length} módulos
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      {acc.active ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          Activa
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-500 border border-slate-200">
                          Inactiva
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 font-mono text-[11px] text-slate-500 tabular-nums">
                      {acc.last_login_at
                        ? new Date(acc.last_login_at).toLocaleString('es-MX', {
                            dateStyle: 'short',
                            timeStyle: 'short',
                          })
                        : 'Sin ingresos'}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditModal(acc)}
                          aria-label={`Editar cuenta ${acc.username}`}
                          title="Editar permisos o contraseña"
                          className="p-2 rounded-xl border border-[#E6E8F0] text-slate-600 hover:bg-slate-50 hover:text-[#5B4FE9] transition"
                        >
                          <PencilSimple weight="duotone" className="w-4 h-4" />
                        </button>
                        {acc.id !== currentAccount.id && (
                          <button
                            type="button"
                            onClick={() => handleDelete(acc)}
                            aria-label={`Eliminar cuenta ${acc.username}`}
                            title="Eliminar cuenta"
                            className="p-2 rounded-xl border border-[#E6E8F0] text-slate-500 hover:bg-rose-50 hover:text-rose-600 hover:border-rose-200 transition"
                          >
                            <Trash weight="duotone" className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Crear / Editar Cuenta */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl border border-[#E6E8F0] shadow-xl w-full max-w-2xl overflow-hidden my-8">
            <div className="px-6 py-4 border-b border-[#E6E8F0] flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <LockKey weight="duotone" className="w-5 h-5 text-[#5B4FE9]" />
                <h4 className="font-display font-bold text-slate-900 text-base">
                  {editingAccount ? `Editar Cuenta · @${editingAccount.username}` : 'Nueva Cuenta de Acceso'}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Cerrar modal"
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X weight="bold" className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-6 space-y-5 max-h-[80vh] overflow-y-auto">
              {formError && (
                <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {!editingAccount && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Usuario *
                    </label>
                    <input
                      type="text"
                      value={form.username || ''}
                      onChange={(e) => setForm({ ...form, username: e.target.value.toLowerCase().replace(/\s+/g, '') })}
                      placeholder="ej. rh.consulta"
                      className="w-full px-3 py-2 rounded-xl border border-[#E6E8F0] text-xs font-mono focus:outline-none focus:border-[#5B4FE9]"
                    />
                  </div>
                )}

                <div className={editingAccount ? 'sm:col-span-2' : ''}>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nombre completo / Área *
                  </label>
                  <input
                    type="text"
                    value={form.full_name}
                    onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                    placeholder="ej. Recursos Humanos / Juan Pérez"
                    className="w-full px-3 py-2 rounded-xl border border-[#E6E8F0] text-xs focus:outline-none focus:border-[#5B4FE9]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {editingAccount ? 'Nueva contraseña (opcional)' : 'Contraseña *'}
                  </label>
                  <input
                    type="password"
                    value={form.password || ''}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                    placeholder={editingAccount ? 'Dejar vacío para mantener actual' : 'Mínimo 6 caracteres'}
                    className="w-full px-3 py-2 rounded-xl border border-[#E6E8F0] text-xs focus:outline-none focus:border-[#5B4FE9]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Rol Base
                  </label>
                  <select
                    value={form.role}
                    onChange={(e) => handleRoleChange(e.target.value as AuthRole)}
                    className="w-full px-3 py-2 rounded-xl border border-[#E6E8F0] text-xs bg-white font-semibold focus:outline-none focus:border-[#5B4FE9]"
                  >
                    <option value="ADMIN">ADMIN (Acceso total)</option>
                    <option value="OPERATOR">OPERADOR (Ver + Agregar/Editar)</option>
                    <option value="VIEWER">LECTURA (Solo ver seleccionados)</option>
                  </select>
                </div>
              </div>

              {/* Alcance opcional */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Depto. referencia (opcional)
                  </label>
                  <select
                    value={form.department_scope}
                    onChange={(e) => setForm({ ...form, department_scope: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-[#E6E8F0] text-xs bg-white focus:outline-none focus:border-[#5B4FE9]"
                  >
                    <option value="">Todos los departamentos</option>
                    {departments.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Sede referencia (opcional)
                  </label>
                  <select
                    value={form.location_scope}
                    onChange={(e) => setForm({ ...form, location_scope: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-[#E6E8F0] text-xs bg-white focus:outline-none focus:border-[#5B4FE9]"
                  >
                    <option value="">Todas (OPM y OMEX)</option>
                    <option value="OPM">OPM</option>
                    <option value="OMEX">OMEX</option>
                  </select>
                </div>

                <div className="flex items-end pb-1">
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.active}
                      onChange={(e) => setForm({ ...form, active: e.target.checked })}
                      className="rounded border-slate-300 text-[#5B4FE9]"
                    />
                    <span>Cuenta activa</span>
                  </label>
                </div>
              </div>

              {form.role !== 'ADMIN' && (
                <>
                  {/* Permisos de acciones y plantilla rápida Finanzas */}
                  <div className="rounded-xl bg-[#F6F7FB] border border-[#E6E8F0] p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-xs font-bold text-slate-800">Permisos de acción</div>
                      <button
                        type="button"
                        onClick={() =>
                          setForm((prev) => ({
                            ...prev,
                            role: 'OPERATOR',
                            allowed_views: ['finance'],
                            can_create: true,
                            can_edit: false,
                            can_delete: false,
                          }))
                        }
                        className="px-2.5 py-1 rounded-lg bg-[#F3F2FF] border border-[#C7D2FE] text-[11px] font-bold text-[#4F46E5] hover:bg-[#E4E2F8] transition"
                      >
                        Plantilla: Solo Finanzas
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-4 text-xs">
                      <label className="inline-flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={form.can_create}
                          onChange={(e) => setForm({ ...form, can_create: e.target.checked })}
                          className="rounded border-slate-300 text-[#5B4FE9]"
                        />
                        <span className="font-medium text-slate-700">Puede agregar datos</span>
                      </label>
                      <label className="inline-flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={form.can_edit}
                          onChange={(e) => setForm({ ...form, can_edit: e.target.checked })}
                          className="rounded border-slate-300 text-[#5B4FE9]"
                        />
                        <span className="font-medium text-slate-700">Puede editar / asignar</span>
                      </label>
                      <label className="inline-flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={form.can_delete}
                          onChange={(e) => setForm({ ...form, can_delete: e.target.checked })}
                          className="rounded border-slate-300 text-[#5B4FE9]"
                        />
                        <span className="font-medium text-slate-700">Puede eliminar</span>
                      </label>
                    </div>
                  </div>

                  {/* Módulos visibles */}
                  <div className="space-y-2.5">
                    <div className="text-xs font-bold text-slate-800">
                      Módulos visibles en el menú ({form.allowed_views.length} seleccionados)
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {MODULE_OPTIONS.map((mod) => {
                        const checked = form.allowed_views.includes(mod.id);
                        return (
                          <label
                            key={mod.id}
                            className={`flex items-start gap-2.5 p-2.5 rounded-xl border cursor-pointer transition ${
                              checked
                                ? 'bg-[#F3F2FF] border-[#C7D2FE]'
                                : 'bg-white border-[#E6E8F0] hover:bg-slate-50'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleView(mod.id)}
                              className="mt-0.5 rounded border-slate-300 text-[#5B4FE9]"
                            />
                            <div>
                              <div className="text-xs font-bold text-slate-800">{mod.label}</div>
                              <div className="text-[11px] text-slate-500">{mod.desc}</div>
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}

              <div className="pt-3 border-t border-[#E6E8F0] flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-[#E6E8F0] text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#5B4FE9] hover:bg-[#4B3FD8] disabled:opacity-60 text-white text-xs font-semibold shadow-xs transition"
                >
                  <CheckCircle weight="duotone" className="w-4 h-4" />
                  <span>{saving ? 'Guardando...' : editingAccount ? 'Guardar Cambios' : 'Crear Cuenta'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
