export type LocationType = 'OPM' | 'OMEX';

export type AssetCategory =
  | 'LAPTOP'
  | 'MONITOR'
  | 'DOCKING'
  | 'PC'
  | 'AUDIFONOS'
  | 'TELEFONO'
  | 'TELEFONO FIJO'
  | 'SIM-CARD'
  | 'IMPRESORA'
  | 'SCANNER'
  | 'IPAD'
  | 'FIREWALL'
  | 'SWITCH'
  | 'ACCESS POINT'
  | 'SERVER'
  | 'NVR'
  | 'DVR'
  | 'ROUTER'
  | 'NO-BREAK'
  | 'PDU'
  | 'PROYECTOR'
  | 'TELEVISION'
  | 'TRITURADORA'
  | 'CONTROL TV'
  | 'CONVERTIDOR DE MEDIOS'
  | 'CAMARA'
  | 'RADIO'
  | 'RACK MOUNT TRAY'
  | 'ADAPTADOR DE RED'
  | 'BOCINA'
  | 'BATERIA'
  | 'CARGADOR BATERIA'
  | 'QUEMADOR DE CD'
  | 'PERIPHERAL'
  | 'OTHER';

export interface Department {
  id: string;
  name: string;
  created_at: string;
}

export interface DepartmentSummary {
  name: string;
  total_assets: number;
  direct_assets: number;
  user_assets: number;
  users_count: number;
  is_site: boolean;
  area_type?: 'SITE' | 'MEETING_ROOM' | 'SHARED_SPACE' | 'DEPARTMENT';
}

export interface DepartmentUserGroup {
  user: User;
  assets: Asset[];
}

export interface DepartmentDiagramResponse {
  department: string;
  direct_assets: Asset[];
  user_groups: DepartmentUserGroup[];
  nodes: DiagramNode[];
  edges: DiagramEdge[];
  summary: {
    total: number;
    direct: number;
    assigned_to_users: number;
    users_count: number;
  };
}

export type AssetStatus = 'AVAILABLE' | 'ASSIGNED' | 'MAINTENANCE' | 'RETIRED' | 'LOST';
export type ResponsivaStatus = 'PENDING' | 'SIGNED' | 'NOT_REQUIRED';
export type DiscrepancyType = 'MATCH' | 'WRONG_USER' | 'WRONG_LOCATION' | 'UNEXPECTED_STATUS' | 'MISSING';
export type AlertSeverity = 'HIGH' | 'MEDIUM' | 'INFO';

export interface User {
  id: string;
  employee_code: string;
  full_name: string;
  email: string;
  department: string;
  position?: string;
  location: LocationType;
  is_active: boolean;
  created_at: string;
  assigned_assets?: Asset[];
  assets_count?: number;
  laptops_count?: number;
  monitors_count?: number;
  dockings_count?: number;
  peripherals_count?: number;
}

export interface Asset {
  id: string;
  asset_tag: string;
  serial_number: string;
  category: AssetCategory;
  brand: string;
  model: string;
  status: AssetStatus;
  assigned_to_user_id?: string;
  assigned_to_name?: string;
  assigned_to_workstation_id?: string;
  assigned_to_workstation_name?: string;
  parent_asset_id?: string;
  parent_asset_tag?: string;
  location: LocationType;
  department?: string;
  ip_address?: string;
  mac_address?: string;
  specs: Record<string, any>;
  warranty_expiry?: string;
  last_audited_at?: string;
  invoice_number?: string;
  invoice_url?: string;
  invoice_file_url?: string;
  invoice_date?: string;
  invoice_vendor?: string;
  invoice_amount?: number;
  invoice_currency?: string;
  invoice_notes?: string;
  icon_url?: string;
  created_at: string;
  children?: Asset[];
}

export interface AssetHistory {
  id: string;
  asset_id: string;
  asset_tag?: string;
  asset_model?: string;
  action_type: 'CREATE' | 'ASSIGN' | 'UNASSIGN' | 'SWAP' | 'STATUS_CHANGE' | 'AUDIT_MATCH' | 'AUDIT_DISCREPANCY' | 'INVOICE_LINKED';
  previous_user_id?: string;
  previous_user_name?: string;
  new_user_id?: string;
  new_user_name?: string;
  notes: string;
  responsiva_status: ResponsivaStatus;
  responsiva_doc_path?: string;
  created_at: string;
}

export interface DiagramNode {
  id: string;
  type: string;
  position: { x: number; y: number };
  data: Record<string, any>;
}

export interface DiagramEdge {
  id: string;
  source: string;
  target: string;
  label?: string;
  animated?: boolean;
}

export interface UserDiagramResponse {
  user: User;
  nodes: DiagramNode[];
  edges: DiagramEdge[];
  summary: {
    total: number;
    laptops: number;
    phones?: number;
    dockings: number;
    monitors: number;
    peripherals: number;
    others: number;
  };
}

export interface ResponsivaPayload {
  folio: string;
  generated_at: string;
  employee: User;
  primary_laptop?: Asset;
  attached_assets: Asset[];
  total_items: number;
  terms_and_conditions: string;
  pending_history_id?: string;
}

export interface AuditCampaign {
  id: string;
  name: string;
  target_location: string;
  target_type?: 'USER' | 'LOCATION';
  target_id?: string;
  target_name?: string;
  status: 'OPEN' | 'CLOSED';
  created_at: string;
  closed_at?: string;
  total_expected?: number;
  total_scanned: number;
  total_matches?: number;
  total_missing?: number;
  discrepancies_count: number;
  resolved_count: number;
  notes?: string;
  scans?: AuditScan[];
}

export interface AuditScan {
  id: string;
  campaign_id: string;
  campaign_name?: string;
  asset_id: string;
  asset_tag: string;
  asset_brand: string;
  asset_model: string;
  asset_category: AssetCategory;
  expected_user_id?: string;
  expected_user_name?: string;
  found_with_user_id?: string;
  found_with_user_name?: string;
  expected_location: string;
  found_location: string;
  discrepancy_type: DiscrepancyType | 'UNASSIGNED' | 'UNASSIGNED_LOCATION';
  resolved: boolean;
  notes?: string;
  scanned_at: string;
}

export interface DashboardStats {
  total_assets: number;
  category_counts: Record<string, number>;
  status_counts: Record<string, number>;
  location_counts: Record<string, number>;
  active_discrepancies: number;
  pending_responsivas: number;
  expiring_warranties_30_days: number;
  unaudited_assets_over_90_days: number;
  total_users: number;
}

export interface AlertItem {
  id: string;
  severity: AlertSeverity;
  type: 'UNAUDITED_90_DAYS' | 'EXPIRING_WARRANTY' | 'PENDING_RESPONSIVA' | 'ACTIVE_DISCREPANCY';
  title: string;
  description: string;
  asset_id?: string;
  asset_tag?: string;
  user_id?: string;
  user_name?: string;
  date: string;
}

export interface PendingResponsivaItem {
  history_id: string;
  asset_id: string;
  asset_tag: string;
  asset_model: string;
  action_type: string;
  user_id?: string;
  user_name?: string;
  employee_code?: string;
  notes: string;
  responsiva_status: ResponsivaStatus;
  created_at: string;
}

export type ConsumableKind = 'TONER' | 'CARTUCHO' | 'CINTA' | 'TAMBOR' | 'OTRO';
export type ConsumableColor = 'NEGRO' | 'CIAN' | 'MAGENTA' | 'AMARILLO' | 'COLOR' | 'NA';

export interface Consumable {
  id: string;
  code: string;
  name: string;
  kind: ConsumableKind;
  brand: string;
  color: ConsumableColor;
  compatible_models: string;
  location: LocationType;
  stock: number;
  min_stock: number;
  ideal_stock: number;
  unit_cost: number;
  page_yield: number;
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface ConsumableMovement {
  id: string;
  consumable_id: string;
  consumable_code: string;
  consumable_name: string;
  movement_type: 'IN' | 'OUT' | 'ADJUST';
  quantity: number;
  printer_asset_id?: string;
  printer_tag?: string;
  printer_model?: string;
  department: string;
  notes: string;
  created_at: string;
}

export type MaintenanceServiceType = 'PREVENTIVO' | 'CORRECTIVO' | 'GARANTIA' | 'DIAGNOSTICO';
export type MaintenancePriority = 'BAJA' | 'MEDIA' | 'ALTA' | 'CRITICA';
export type MaintenanceStatus = 'OPEN' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';

export interface MaintenanceRecord {
  id: string;
  folio: string;
  asset_id?: string;
  asset_tag: string;
  serial_number: string;
  equipment_name: string;
  location: LocationType;
  department: string;
  reported_by: string;
  technician: string;
  service_type: MaintenanceServiceType;
  priority: MaintenancePriority;
  status: MaintenanceStatus;
  issue_description: string;
  diagnosis: string;
  actions_taken: string;
  parts_replaced: string;
  cost: number;
  entry_date: string;
  completion_date: string;
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface Workstation {
  id: string;
  code: string;
  name: string;
  account_name: string;
  enrollment_type: string;
  department: string;
  location: LocationType;
  notes: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  assigned_assets?: Asset[];
  assets_count?: number;
  pcs_count?: number;
  monitors_count?: number;
  peripherals_count?: number;
}

export interface WorkstationDiagramResponse {
  workstation: Workstation;
  nodes: DiagramNode[];
  edges: DiagramEdge[];
  summary: {
    total_assets: number;
    pcs: number;
    monitors: number;
    peripherals: number;
  };
}

export type AuthRole = 'ADMIN' | 'OPERATOR' | 'VIEWER';

export interface AuthAccount {
  id: string;
  username: string;
  full_name: string;
  role: AuthRole;
  allowed_views: string[];
  can_create: boolean;
  can_edit: boolean;
  can_delete: boolean;
  department_scope: string;
  location_scope: string;
  active: boolean;
  last_login_at?: string;
  created_at: string;
  updated_at: string;
}

export interface AuthAccountPayload {
  username?: string;
  full_name: string;
  password?: string;
  role: AuthRole;
  allowed_views: string[];
  can_create: boolean;
  can_edit: boolean;
  can_delete: boolean;
  department_scope: string;
  location_scope: string;
  active: boolean;
}

export interface AssetNavigationFilters {
  category?: string;
  categories?: string[];
  status?: string;
  location?: string;
  department?: string;
  search?: string;
  assetId?: string;
}

export interface NavigationOptions {
  assetFilters?: AssetNavigationFilters;
  userId?: string;
  workstationId?: string;
  departmentName?: string;
}
