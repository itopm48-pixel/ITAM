import {
  User,
  Asset,
  AssetHistory,
  UserDiagramResponse,
  ResponsivaPayload,
  AuditCampaign,
  AuditScan,
  DashboardStats,
  AlertItem,
  PendingResponsivaItem,
  Department,
  DepartmentSummary,
  DepartmentDiagramResponse,
  AuthAccount,
  AuthAccountPayload,
} from './types';

const API_BASE = '/api';

async function fetchJSON<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${url}`, {
    ...options,
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers || {}),
    },
  });

  if (!res.ok) {
    if (res.status === 401 && !url.startsWith('/auth/login') && !url.startsWith('/auth/me')) {
      window.dispatchEvent(new Event('opti:unauthorized'));
    }
    let errorMsg = `Error ${res.status}: ${res.statusText}`;
    try {
      const errData = await res.json();
      if (errData.error) errorMsg = errData.error;
    } catch {}
    throw new Error(errorMsg);
  }

  return res.json();
}

export const api = {
  // Autenticación y Control de Acceso
  login: (username: string, password: string) =>
    fetchJSON<{ token: string; account: AuthAccount }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),
  logout: () => fetchJSON<{ status: string }>('/auth/logout', { method: 'POST' }),
  getMe: () => fetchJSON<{ account: AuthAccount }>('/auth/me'),
  changePassword: (current_password: string, new_password: string) =>
    fetchJSON<{ message: string }>('/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ current_password, new_password }),
    }),
  getAuthAccounts: () => fetchJSON<AuthAccount[]>('/auth/accounts'),
  createAuthAccount: (data: AuthAccountPayload) =>
    fetchJSON<AuthAccount>('/auth/accounts', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  updateAuthAccount: (id: string, data: AuthAccountPayload) =>
    fetchJSON<AuthAccount>(`/auth/accounts/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  deleteAuthAccount: (id: string) =>
    fetchJSON<{ message: string }>(`/auth/accounts/${id}`, { method: 'DELETE' }),
  // Stats & Alertas
  getStats: () => fetchJSON<DashboardStats>('/stats'),
  getAlerts: () => fetchJSON<AlertItem[]>('/alerts'),
  getDepartments: () => fetchJSON<Department[]>('/departments'),
  getDepartmentSummaries: () => fetchJSON<DepartmentSummary[]>('/departments/summary'),
  createDepartment: (name: string) =>
    fetchJSON<{ id: string; name: string }>('/departments', {
      method: 'POST',
      body: JSON.stringify({ name }),
    }),
  deleteDepartment: (name: string) =>
    fetchJSON<{ message: string; released_assets: number }>(
      `/departments/${encodeURIComponent(name)}`,
      { method: 'DELETE' }
    ),
  getDepartmentDiagram: (name: string) =>
    fetchJSON<DepartmentDiagramResponse>(`/departments/${encodeURIComponent(name)}/diagram`),
  assignAssetToDepartment: (payload: {
    asset_id: string;
    department: string;
    location?: string;
    status?: string;
    notes?: string;
  }) =>
    fetchJSON<Asset>('/assets/assign-department', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Usuarios
  getUsers: (params?: { search?: string; department?: string; active?: boolean }) => {
    const query = new URLSearchParams();
    if (params?.search) query.set('search', params.search);
    if (params?.department) query.set('department', params.department);
    if (params?.active) query.set('active', 'true');
    const qs = query.toString() ? `?${query.toString()}` : '';
    return fetchJSON<User[]>(`/users${qs}`);
  },
  getUser: (id: string) => fetchJSON<User>(`/users/${id}`),
  createUser: (data: Partial<User>) =>
    fetchJSON<User>('/users', { method: 'POST', body: JSON.stringify(data) }),
  updateUser: (id: string, data: Partial<User>) =>
    fetchJSON<User>(`/users/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteUser: (id: string) =>
    fetchJSON<{ message: string; status?: string }>(`/users/${id}`, { method: 'DELETE' }),
  getUserDiagram: (id: string) => fetchJSON<UserDiagramResponse>(`/users/${id}/diagram`),
  getResponsivaData: (id: string) => fetchJSON<ResponsivaPayload>(`/users/${id}/responsiva-data`),

  // Activos
  getAssets: (params?: { search?: string; category?: string; status?: string; location?: string; user_id?: string }) => {
    const query = new URLSearchParams();
    if (params?.search) query.set('search', params.search);
    if (params?.category) query.set('category', params.category);
    if (params?.status) query.set('status', params.status);
    if (params?.location) query.set('location', params.location);
    if (params?.user_id) query.set('user_id', params.user_id);
    const qs = query.toString() ? `?${query.toString()}` : '';
    return fetchJSON<Asset[]>(`/assets${qs}`);
  },
  getAsset: (id: string) => fetchJSON<Asset>(`/assets/${id}`),
  getNextAssetTag: (location: string, category: string) =>
    fetchJSON<{ tag: string }>(`/assets/next-tag?location=${encodeURIComponent(location)}&category=${encodeURIComponent(category)}`),
  getAssetByTag: (tag: string) => fetchJSON<Asset>(`/assets/tag/${encodeURIComponent(tag)}`),
  createAsset: (data: Partial<Asset>) =>
    fetchJSON<Asset>('/assets', { method: 'POST', body: JSON.stringify(data) }),
  updateAsset: (id: string, data: Partial<Asset>) =>
    fetchJSON<Asset>(`/assets/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteAsset: (id: string) =>
    fetchJSON<{ message: string; status?: string }>(`/assets/${id}`, { method: 'DELETE' }),
  getAssetHistory: (id: string) => fetchJSON<AssetHistory[]>(`/assets/${id}/history`),
  updateAssetInvoice: (
    id: string,
    data: {
      invoice_number: string;
      invoice_url: string;
      invoice_date: string;
      invoice_vendor: string;
      invoice_amount: number;
      invoice_currency: string;
      invoice_notes: string;
    }
  ) => fetchJSON<Asset>(`/assets/${id}/invoice`, { method: 'PUT', body: JSON.stringify(data) }),
  uploadAssetInvoiceFile: async (id: string, file: File): Promise<Asset> => {
    const formData = new FormData();
    formData.append('file', file);
    const res = await fetch(`${API_BASE}/assets/${id}/invoice-file`, {
      method: 'POST',
      credentials: 'same-origin',
      body: formData,
    });
    if (!res.ok) {
      if (res.status === 401) {
        window.dispatchEvent(new Event('opti:unauthorized'));
      }
      const err = await res.json().catch(() => ({ error: 'Error al subir archivo de factura' }));
      throw new Error(err.error || 'Error al subir archivo de factura');
    }
    return res.json();
  },
  uploadAssetIcon: async (id: string, file: File, applyToModel = true): Promise<Asset> => {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('apply_to_model', applyToModel ? 'true' : 'false');
    const res = await fetch(`${API_BASE}/assets/${id}/icon`, {
      method: 'POST',
      credentials: 'same-origin',
      body: formData,
    });
    if (!res.ok) {
      if (res.status === 401) {
        window.dispatchEvent(new Event('opti:unauthorized'));
      }
      const err = await res.json().catch(() => ({ error: 'Error al subir ícono del activo' }));
      throw new Error(err.error || 'Error al subir ícono del activo');
    }
    return res.json();
  },
  printBrotherLabel: (assetId: string) =>
    fetchJSON<{ status: string; message: string; printer: string; asset_tag: string }>(
      `/assets/${assetId}/print-brother`,
      { method: 'POST' }
    ),
  printBrotherBatch: (assetIds: string[]) =>
    fetchJSON<{ status: string; message: string; printer: string; count: number }>(
      `/assets/print-brother-batch`,
      { method: 'POST', body: JSON.stringify({ asset_ids: assetIds }) }
    ),

  // Asignaciones & Swap
  assignAsset: (data: { asset_id: string; user_id: string; parent_asset_id?: string; location?: string; notes?: string }) =>
    fetchJSON<Asset>('/assets/assign', { method: 'POST', body: JSON.stringify(data) }),
  unassignAsset: (data: { asset_id: string; next_status?: string; location?: string; notes?: string }) =>
    fetchJSON<Asset>('/assets/unassign', { method: 'POST', body: JSON.stringify(data) }),
  swapAsset: (data: {
    user_id: string;
    old_asset_id: string;
    new_asset_id: string;
    old_asset_next_status?: string;
    move_children_to_new_asset?: boolean;
    notes?: string;
  }) => fetchJSON<{ status: string; message: string; folio: string; history_id: string; responsiva_url: string }>('/assets/swap', {
    method: 'POST',
    body: JSON.stringify(data),
  }),

  // Responsivas & Documentos
  getPendingResponsivas: () => fetchJSON<PendingResponsivaItem[]>('/responsivas/pending'),
  uploadResponsiva: async (formData: FormData) => {
    const res = await fetch(`${API_BASE}/responsivas/upload`, {
      method: 'POST',
      credentials: 'same-origin',
      body: formData,
    });
    if (!res.ok) {
      if (res.status === 401) {
        window.dispatchEvent(new Event('opti:unauthorized'));
      }
      const err = await res.json().catch(() => ({ error: 'Error al subir responsiva' }));
      throw new Error(err.error || 'Error al subir responsiva');
    }
    return res.json();
  },

  // Auditorías & Conciliación
  getCampaigns: () => fetchJSON<AuditCampaign[]>('/audits/campaigns'),
  createCampaign: (data: { name: string; target_location: string }) =>
    fetchJSON<AuditCampaign>('/audits/campaigns', { method: 'POST', body: JSON.stringify(data) }),
  getCampaign: (id: string) => fetchJSON<AuditCampaign>(`/audits/campaigns/${id}`),
  closeCampaign: (id: string) => fetchJSON<AuditCampaign>(`/audits/campaigns/${id}/close`, { method: 'POST' }),
  scanAsset: (campaignId: string, data: { asset_tag: string; found_with_user_id?: string; found_location?: string }) =>
    fetchJSON<AuditScan>(`/audits/campaigns/${campaignId}/scan`, { method: 'POST', body: JSON.stringify(data) }),
  getDiscrepancies: (campaignId: string) => fetchJSON<AuditScan[]>(`/audits/campaigns/${campaignId}/discrepancies`),
  getAllDiscrepancies: (resolved?: boolean) => {
    const qs = resolved !== undefined ? `?resolved=${resolved}` : '';
    return fetchJSON<AuditScan[]>(`/discrepancies${qs}`);
  },
  resolveDiscrepancy: (scanId: string, data: { action: 'ACCEPT_PHYSICAL' | 'MARK_LOST' | 'MAINTENANCE' | 'KEEP_LOGICAL'; notes?: string }) =>
    fetchJSON<{ status: string; message: string }>(`/discrepancies/${scanId}/resolve`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  // Auditoría Dirigida por Persona o Locación/Site
  getTargetExpectedAssets: (type: 'USER' | 'LOCATION', target: string) =>
    fetchJSON<Asset[]>(`/audits/target-assets?type=${type}&target=${encodeURIComponent(target)}`),
  scanTargetAsset: (data: { campaign_id?: string; target_type: 'USER' | 'LOCATION'; target_id: string; target_name: string; asset_tag: string }) =>
    fetchJSON<{
      campaign_id: string;
      asset: Asset;
      discrepancy_type: 'MATCH' | 'WRONG_USER' | 'WRONG_LOCATION' | 'UNASSIGNED' | 'UNASSIGNED_LOCATION';
      message: string;
      scanned_at: string;
    }>('/audits/target-scan', { method: 'POST', body: JSON.stringify(data) }),
  finishTargetAudit: (data: { campaign_id: string; notes?: string }) =>
    fetchJSON<AuditCampaign>('/audits/target-finish', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  reconcileTargetAsset: (data: {
    campaign_id?: string;
    action: 'ASSIGN_TO_TARGET' | 'MARK_LOST';
    asset_id: string;
    target_type: 'USER' | 'LOCATION';
    target_id: string;
    notes?: string;
  }) => fetchJSON<{ status: string; message: string }>('/audits/target-reconcile', {
    method: 'POST',
    body: JSON.stringify(data),
  }),

  // Consumibles (Tóners & Cartuchos)
  getConsumables: () => fetchJSON<import('./types').Consumable[]>('/consumables'),
  createConsumable: (data: Partial<import('./types').Consumable>) =>
    fetchJSON<import('./types').Consumable>('/consumables', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  updateConsumable: (id: string, data: Partial<import('./types').Consumable>) =>
    fetchJSON<import('./types').Consumable>(`/consumables/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  deleteConsumable: (id: string) =>
    fetchJSON<{ message: string }>(`/consumables/${id}`, { method: 'DELETE' }),
  moveConsumable: (
    id: string,
    data: {
      movement_type: 'IN' | 'OUT' | 'ADJUST';
      quantity: number;
      printer_asset_id?: string;
      department?: string;
      notes?: string;
    }
  ) =>
    fetchJSON<import('./types').Consumable>(`/consumables/${id}/move`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  getConsumableMovements: (consumableId?: string) =>
    fetchJSON<import('./types').ConsumableMovement[]>(
      consumableId ? `/consumables/movements?consumable_id=${encodeURIComponent(consumableId)}` : '/consumables/movements'
    ),

  // Mantenimiento y Reparaciones
  getMaintenanceRecords: (assetId?: string) =>
    fetchJSON<import('./types').MaintenanceRecord[]>(
      assetId ? `/maintenance?asset_id=${encodeURIComponent(assetId)}` : '/maintenance'
    ),
  createMaintenanceRecord: (
    data: Partial<import('./types').MaintenanceRecord> & { sync_asset_status?: string }
  ) =>
    fetchJSON<import('./types').MaintenanceRecord>('/maintenance', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  updateMaintenanceRecord: (
    id: string,
    data: Partial<import('./types').MaintenanceRecord> & { sync_asset_status?: string }
  ) =>
    fetchJSON<import('./types').MaintenanceRecord>(`/maintenance/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  deleteMaintenanceRecord: (id: string) =>
    fetchJSON<{ message: string }>(`/maintenance/${id}`, { method: 'DELETE' }),

  // Workstations (Estaciones de Trabajo)
  getWorkstations: () => fetchJSON<import('./types').Workstation[]>('/workstations'),
  getWorkstation: (id: string) => fetchJSON<import('./types').Workstation>(`/workstations/${id}`),
  createWorkstation: (data: Partial<import('./types').Workstation>) =>
    fetchJSON<import('./types').Workstation>('/workstations', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  updateWorkstation: (id: string, data: Partial<import('./types').Workstation>) =>
    fetchJSON<import('./types').Workstation>(`/workstations/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  deleteWorkstation: (id: string) =>
    fetchJSON<{ message: string }>(`/workstations/${id}`, { method: 'DELETE' }),
  getWorkstationDiagram: (id: string) =>
    fetchJSON<import('./types').WorkstationDiagramResponse>(`/workstations/${id}/diagram`),
  assignAssetToWorkstation: (workstationId: string, data: { asset_id: string; notes?: string }) =>
    fetchJSON<Asset>(`/workstations/${workstationId}/assign`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  unassignAssetFromWorkstation: (workstationId: string, data: { asset_id: string; notes?: string }) =>
    fetchJSON<Asset>(`/workstations/${workstationId}/unassign`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),
};
