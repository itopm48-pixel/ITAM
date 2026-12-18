// Package models define las entidades de dominio, constantes de estado y DTOs
// JSON compartidos entre la capa de base de datos SQLite y los handlers HTTP.
package models

import (
	"encoding/json"
	"time"
)

// Categories
const (
	CategoryLaptop     = "LAPTOP"
	CategoryMonitor    = "MONITOR"
	CategoryDocking    = "DOCKING"
	CategoryPeripheral = "PERIPHERAL"
	CategoryOther      = "OTHER"
)

// Asset Status
const (
	StatusAvailable   = "AVAILABLE"
	StatusAssigned    = "ASSIGNED"
	StatusMaintenance = "MAINTENANCE"
	StatusRetired     = "RETIRED"
	StatusLost        = "LOST"
)

// Action Types for History
const (
	ActionCreate           = "CREATE"
	ActionAssign           = "ASSIGN"
	ActionUnassign         = "UNASSIGN"
	ActionSwap             = "SWAP"
	ActionStatusChange     = "STATUS_CHANGE"
	ActionAuditMatch       = "AUDIT_MATCH"
	ActionAuditDiscrepancy = "AUDIT_DISCREPANCY"
)

// Responsiva Status
const (
	ResponsivaPending     = "PENDING"
	ResponsivaSigned      = "SIGNED"
	ResponsivaNotRequired = "NOT_REQUIRED"
)

// Discrepancy Types
const (
	DiscrepancyMatch            = "MATCH"
	DiscrepancyWrongUser        = "WRONG_USER"
	DiscrepancyWrongLocation    = "WRONG_LOCATION"
	DiscrepancyUnexpectedStatus = "UNEXPECTED_STATUS"
	DiscrepancyMissing          = "MISSING"
)

// Department representa un departamento corporativo
type Department struct {
	ID        string    `json:"id"`
	Name      string    `json:"name"`
	CreatedAt time.Time `json:"created_at"`
}

// User representa al usuario primario/empleado
type User struct {
	ID               string     `json:"id"`
	EmployeeCode     string     `json:"employee_code"`
	FullName         string     `json:"full_name"`
	Email            string     `json:"email"`
	Department       string     `json:"department"`
	Position         string     `json:"position"`
	Location         string     `json:"location"`
	IsActive         bool       `json:"is_active"`
	CreatedAt        time.Time  `json:"created_at"`
	AssignedAssets   []Asset    `json:"assigned_assets,omitempty"`
	AssetsCount      int        `json:"assets_count"`
	LaptopsCount     int        `json:"laptops_count"`
	MonitorsCount    int        `json:"monitors_count"`
	DockingsCount    int        `json:"dockings_count"`
	PeripheralsCount int        `json:"peripherals_count"`
}

// Asset representa cualquier equipo de TI
type Asset struct {
	ID               string          `json:"id"`
	AssetTag         string          `json:"asset_tag"`
	SerialNumber     string          `json:"serial_number"`
	Category         string          `json:"category"`
	Brand            string          `json:"brand"`
	Model            string          `json:"model"`
	Status           string          `json:"status"`
	AssignedToUserID        *string         `json:"assigned_to_user_id,omitempty"`
	AssignedToName          *string         `json:"assigned_to_name,omitempty"`
	AssignedToWorkstationID *string         `json:"assigned_to_workstation_id,omitempty"`
	AssignedToWorkstationName *string       `json:"assigned_to_workstation_name,omitempty"`
	ParentAssetID           *string         `json:"parent_asset_id,omitempty"`
	ParentAssetTag   *string         `json:"parent_asset_tag,omitempty"`
	Location         string          `json:"location"`
	Department       string          `json:"department"`
	IPAddress        string          `json:"ip_address"`
	MACAddress       string          `json:"mac_address"`
	Specs            json.RawMessage `json:"specs"`
	WarrantyExpiry   *string         `json:"warranty_expiry,omitempty"`
	LastAuditedAt    *time.Time      `json:"last_audited_at,omitempty"`
	InvoiceNumber    string          `json:"invoice_number"`
	InvoiceURL       string          `json:"invoice_url"`
	InvoiceFileURL   string          `json:"invoice_file_url"`
	InvoiceDate      string          `json:"invoice_date"`
	InvoiceVendor    string          `json:"invoice_vendor"`
	InvoiceAmount    float64         `json:"invoice_amount"`
	InvoiceCurrency  string          `json:"invoice_currency"`
	InvoiceNotes     string          `json:"invoice_notes"`
	IconURL          string          `json:"icon_url"`
	CreatedAt        time.Time       `json:"created_at"`
	Children         []Asset         `json:"children,omitempty"`
}

// UpdateAssetInvoiceRequest contiene los metadatos de facturación vinculados a un activo.
type UpdateAssetInvoiceRequest struct {
	InvoiceNumber   string  `json:"invoice_number"`
	InvoiceURL      string  `json:"invoice_url"`
	InvoiceDate     string  `json:"invoice_date"`
	InvoiceVendor   string  `json:"invoice_vendor"`
	InvoiceAmount   float64 `json:"invoice_amount"`
	InvoiceCurrency string  `json:"invoice_currency"`
	InvoiceNotes    string  `json:"invoice_notes"`
}

// AssetHistory registra el audit log inmutable
type AssetHistory struct {
	ID                 string    `json:"id"`
	AssetID            string    `json:"asset_id"`
	AssetTag           string    `json:"asset_tag,omitempty"`
	AssetModel         string    `json:"asset_model,omitempty"`
	ActionType         string    `json:"action_type"`
	PreviousUserID     *string   `json:"previous_user_id,omitempty"`
	PreviousUserName   *string   `json:"previous_user_name,omitempty"`
	NewUserID          *string   `json:"new_user_id,omitempty"`
	NewUserName        *string   `json:"new_user_name,omitempty"`
	Notes              string    `json:"notes"`
	ResponsivaStatus   string    `json:"responsiva_status"`
	ResponsivaDocPath  *string   `json:"responsiva_doc_path,omitempty"`
	CreatedAt          time.Time `json:"created_at"`
}

// AuditCampaign gestiona campañas de inventario físico vs. lógico
type AuditCampaign struct {
	ID                 string     `json:"id"`
	Name               string     `json:"name"`
	TargetLocation     string     `json:"target_location"`
	TargetType         string     `json:"target_type"` // "USER" | "LOCATION"
	TargetID           *string    `json:"target_id,omitempty"`
	TargetName         string     `json:"target_name"`
	Status             string     `json:"status"` // "OPEN" | "CLOSED"
	TotalExpected      int        `json:"total_expected"`
	TotalScans         int        `json:"total_scans"`
	TotalMatches       int        `json:"total_matches"`
	DiscrepanciesCount int        `json:"discrepancies_count"`
	MissingCount       int        `json:"missing_count"`
	ResolvedCount      int        `json:"resolved_count"`
	Notes              *string    `json:"notes,omitempty"`
	CreatedAt          time.Time  `json:"created_at"`
	ClosedAt           *time.Time `json:"closed_at,omitempty"`
	Scans              []AuditScan `json:"scans,omitempty"`
}

// AuditScan lectura física comparada contra el inventario lógico
type AuditScan struct {
	ID                string    `json:"id"`
	CampaignID        string    `json:"campaign_id"`
	AssetID           string    `json:"asset_id"`
	AssetTag          string    `json:"asset_tag"`
	AssetBrand        string    `json:"asset_brand"`
	AssetModel        string    `json:"asset_model"`
	AssetCategory     string    `json:"asset_category"`
	ExpectedUserID    *string   `json:"expected_user_id,omitempty"`
	ExpectedUserName  *string   `json:"expected_user_name,omitempty"`
	FoundWithUserID   *string   `json:"found_with_user_id,omitempty"`
	FoundWithUserName *string   `json:"found_with_user_name,omitempty"`
	ExpectedLocation  string    `json:"expected_location"`
	FoundLocation     string    `json:"found_location"`
	DiscrepancyType   string    `json:"discrepancy_type"`
	Resolved          bool      `json:"resolved"`
	Notes             *string   `json:"notes,omitempty"`
	ScannedAt         time.Time `json:"scanned_at"`
}

// DiagramNode y DiagramEdge para @xyflow/react
type DiagramNode struct {
	ID       string                 `json:"id"`
	Type     string                 `json:"type"`
	Position NodePosition           `json:"position"`
	Data     map[string]interface{} `json:"data"`
}

// NodePosition define las coordenadas X/Y de un nodo dentro del diagrama React Flow.
type NodePosition struct {
	X float64 `json:"x"`
	Y float64 `json:"y"`
}

// DiagramEdge representa una arista de conexión entre dos nodos en React Flow.
type DiagramEdge struct {
	ID        string `json:"id"`
	Source    string `json:"source"`
	Target    string `json:"target"`
	Label     string `json:"label,omitempty"`
	Animated  bool   `json:"animated"`
	Style     string `json:"style,omitempty"`
}

// UserDiagramResponse agrupa al colaborador, los nodos/aristas y el resumen de su diagrama de custodia.
type UserDiagramResponse struct {
	User     User          `json:"user"`
	Nodes    []DiagramNode `json:"nodes"`
	Edges    []DiagramEdge `json:"edges"`
	Summary  map[string]int`json:"summary"`
}

// ResponsivaPayload estructura limpia para la Carta de Responsiva
type ResponsivaPayload struct {
	Folio          string    `json:"folio"`
	GeneratedAt    time.Time `json:"generated_at"`
	Employee       User      `json:"employee"`
	PrimaryLaptop  *Asset    `json:"primary_laptop,omitempty"`
	AttachedAssets []Asset   `json:"attached_assets"`
	TotalItems     int       `json:"total_items"`
	TermsAndConditions string `json:"terms_and_conditions"`
	PendingHistoryID   string `json:"pending_history_id,omitempty"`
}

// CreateUserRequest representa el payload para registrar un nuevo colaborador.
type CreateUserRequest struct {
	EmployeeCode string `json:"employee_code"`
	FullName     string `json:"full_name"`
	Email        string `json:"email"`
	Department   string `json:"department"`
	Position     string `json:"position"`
	Location     string `json:"location"`
}

// UpdateUserRequest representa el payload para actualizar datos o vigencia de un colaborador.
type UpdateUserRequest struct {
	EmployeeCode string `json:"employee_code"`
	FullName     string `json:"full_name"`
	Email        string `json:"email"`
	Department   string `json:"department"`
	Position     string `json:"position"`
	Location     string `json:"location"`
	IsActive     bool   `json:"is_active"`
}

// CreateAssetRequest representa el payload para dar de alta un activo en el inventario.
type CreateAssetRequest struct {
	AssetTag         string          `json:"asset_tag"`
	SerialNumber     string          `json:"serial_number"`
	Category         string          `json:"category"`
	Brand            string          `json:"brand"`
	Model            string          `json:"model"`
	Status           string          `json:"status"`
	AssignedToUserID        *string         `json:"assigned_to_user_id"`
	AssignedToWorkstationID *string         `json:"assigned_to_workstation_id"`
	ParentAssetID           *string         `json:"parent_asset_id"`
	Location         string          `json:"location"`
	Department       string          `json:"department"`
	IPAddress        string          `json:"ip_address"`
	MACAddress       string          `json:"mac_address"`
	Specs            json.RawMessage `json:"specs"`
	WarrantyExpiry   *string         `json:"warranty_expiry"`
}

// UpdateAssetRequest representa el payload para editar los atributos y custodia de un activo existente.
type UpdateAssetRequest struct {
	AssetTag         string          `json:"asset_tag"`
	SerialNumber     string          `json:"serial_number"`
	Category         string          `json:"category"`
	Brand            string          `json:"brand"`
	Model            string          `json:"model"`
	Status           string          `json:"status"`
	AssignedToUserID        *string         `json:"assigned_to_user_id"`
	AssignedToWorkstationID *string         `json:"assigned_to_workstation_id"`
	ParentAssetID           *string         `json:"parent_asset_id"`
	Location         string          `json:"location"`
	Department       string          `json:"department"`
	IPAddress        string          `json:"ip_address"`
	MACAddress       string          `json:"mac_address"`
	Specs            json.RawMessage `json:"specs"`
	WarrantyExpiry   *string         `json:"warranty_expiry"`
}

// AssignAssetRequest representa la solicitud para asignar un activo a un colaborador.
type AssignAssetRequest struct {
	AssetID       string  `json:"asset_id"`
	UserID        string  `json:"user_id"`
	ParentAssetID *string `json:"parent_asset_id"`
	Location      string  `json:"location"`
	Notes         string  `json:"notes"`
}

// UnassignAssetRequest representa la solicitud para liberar un activo hacia stock o mantenimiento.
type UnassignAssetRequest struct {
	AssetID    string `json:"asset_id"`
	NextStatus string `json:"next_status"` // AVAILABLE o MAINTENANCE
	Location   string `json:"location"`
	Notes      string `json:"notes"`
}

// SwapAssetRequest define la transacción atómica de reemplazo de equipo para un colaborador.
type SwapAssetRequest struct {
	UserID                  string  `json:"user_id"`
	OldAssetID              string  `json:"old_asset_id"`
	NewAssetID              string  `json:"new_asset_id"`
	OldAssetNextStatus      string  `json:"old_asset_next_status"` // AVAILABLE, MAINTENANCE, RETIRED
	MoveChildrenToNewAsset  bool    `json:"move_children_to_new_asset"`
	Notes                   string  `json:"notes"`
}

// ScanAssetRequest representa la lectura física de un tag durante una campaña de auditoría.
type ScanAssetRequest struct {
	AssetTag        string  `json:"asset_tag"`
	FoundWithUserID *string `json:"found_with_user_id"`
	FoundLocation   string  `json:"found_location"`
}

// ResolveDiscrepancyRequest define la acción de conciliación aplicada sobre una discrepancia de auditoría.
type ResolveDiscrepancyRequest struct {
	Action string `json:"action"` // ACCEPT_PHYSICAL, MARK_LOST, KEEP_LOGICAL
	Notes  string `json:"notes"`
}

// DashboardStats concentra los indicadores KPI de inventario, auditorías y garantías para el panel principal.
type DashboardStats struct {
	TotalAssets                int            `json:"total_assets"`
	CategoryCounts             map[string]int `json:"category_counts"`
	StatusCounts               map[string]int `json:"status_counts"`
	LocationCounts             map[string]int `json:"location_counts"`
	ActiveDiscrepancies        int            `json:"active_discrepancies"`
	PendingResponsivas         int            `json:"pending_responsivas"`
	ExpiringWarranties30Days   int            `json:"expiring_warranties_30_days"`
	UnauditedAssetsOver90Days  int            `json:"unaudited_assets_over_90_days"`
	TotalUsers                 int            `json:"total_users"`
}

// AlertItem para el Centro de Alertas
type AlertItem struct {
	ID          string    `json:"id"`
	Severity    string    `json:"severity"` // 'HIGH', 'MEDIUM', 'INFO'
	Type        string    `json:"type"`     // 'UNAUDITED_90_DAYS', 'EXPIRING_WARRANTY', 'PENDING_RESPONSIVA', 'ACTIVE_DISCREPANCY'
	Title       string    `json:"title"`
	Description string    `json:"description"`
	AssetID     *string   `json:"asset_id,omitempty"`
	AssetTag    *string   `json:"asset_tag,omitempty"`
	UserID      *string   `json:"user_id,omitempty"`
	UserName    *string   `json:"user_name,omitempty"`
	Date        time.Time `json:"date"`
}

// Consumable representa un consumible de impresión (tóner, cartucho o cinta) en inventario.
type Consumable struct {
	ID               string    `json:"id"`
	Code             string    `json:"code"`
	Name             string    `json:"name"`
	Kind             string    `json:"kind"`
	Brand            string    `json:"brand"`
	Color            string    `json:"color"`
	CompatibleModels string    `json:"compatible_models"`
	Location         string    `json:"location"`
	Stock            int       `json:"stock"`
	MinStock         int       `json:"min_stock"`
	IdealStock       int       `json:"ideal_stock"`
	UnitCost         float64   `json:"unit_cost"`
	PageYield        int       `json:"page_yield"`
	Notes            string    `json:"notes"`
	CreatedAt        time.Time `json:"created_at"`
	UpdatedAt        time.Time `json:"updated_at"`
}

// ConsumableMovement registra una entrada o salida de stock de consumibles.
type ConsumableMovement struct {
	ID             string    `json:"id"`
	ConsumableID   string    `json:"consumable_id"`
	ConsumableCode string    `json:"consumable_code"`
	ConsumableName string    `json:"consumable_name"`
	MovementType   string    `json:"movement_type"`
	Quantity       int       `json:"quantity"`
	PrinterAssetID *string   `json:"printer_asset_id,omitempty"`
	PrinterTag     *string   `json:"printer_tag,omitempty"`
	PrinterModel   *string   `json:"printer_model,omitempty"`
	Department     string    `json:"department"`
	Notes          string    `json:"notes"`
	CreatedAt      time.Time `json:"created_at"`
}

// CreateConsumableRequest representa el payload para registrar un consumible en el catálogo.
type CreateConsumableRequest struct {
	Code             string `json:"code"`
	Name             string `json:"name"`
	Kind             string `json:"kind"`
	Brand            string `json:"brand"`
	Color            string `json:"color"`
	CompatibleModels string `json:"compatible_models"`
	Location         string `json:"location"`
	Stock            int     `json:"stock"`
	MinStock         int     `json:"min_stock"`
	IdealStock       int     `json:"ideal_stock"`
	UnitCost         float64 `json:"unit_cost"`
	PageYield        int     `json:"page_yield"`
	Notes            string  `json:"notes"`
}

// ConsumableMovementRequest representa el payload para registrar un movimiento de entrada o salida de consumible.
type ConsumableMovementRequest struct {
	MovementType   string  `json:"movement_type"`
	Quantity       int     `json:"quantity"`
	PrinterAssetID *string `json:"printer_asset_id,omitempty"`
	Department     string  `json:"department"`
	Notes          string  `json:"notes"`
}

// MaintenanceRecord representa una orden de mantenimiento o reparación de hardware.
type MaintenanceRecord struct {
	ID               string    `json:"id"`
	Folio            string    `json:"folio"`
	AssetID          *string   `json:"asset_id,omitempty"`
	AssetTag         string    `json:"asset_tag"`
	SerialNumber     string    `json:"serial_number"`
	EquipmentName    string    `json:"equipment_name"`
	Location         string    `json:"location"`
	Department       string    `json:"department"`
	ReportedBy       string    `json:"reported_by"`
	Technician       string    `json:"technician"`
	ServiceType      string    `json:"service_type"`
	Priority         string    `json:"priority"`
	Status           string    `json:"status"`
	IssueDescription string    `json:"issue_description"`
	Diagnosis        string    `json:"diagnosis"`
	ActionsTaken     string    `json:"actions_taken"`
	PartsReplaced    string    `json:"parts_replaced"`
	Cost             float64   `json:"cost"`
	EntryDate        string    `json:"entry_date"`
	CompletionDate   string    `json:"completion_date"`
	Notes            string    `json:"notes"`
	CreatedAt        time.Time `json:"created_at"`
	UpdatedAt        time.Time `json:"updated_at"`
}

// MaintenanceRequest representa el payload para crear o actualizar una orden de mantenimiento.
type MaintenanceRequest struct {
	AssetID          *string `json:"asset_id,omitempty"`
	AssetTag         string  `json:"asset_tag"`
	SerialNumber     string  `json:"serial_number"`
	EquipmentName    string  `json:"equipment_name"`
	Location         string  `json:"location"`
	Department       string  `json:"department"`
	ReportedBy       string  `json:"reported_by"`
	Technician       string  `json:"technician"`
	ServiceType      string  `json:"service_type"`
	Priority         string  `json:"priority"`
	Status           string  `json:"status"`
	IssueDescription string  `json:"issue_description"`
	Diagnosis        string  `json:"diagnosis"`
	ActionsTaken     string  `json:"actions_taken"`
	PartsReplaced    string  `json:"parts_replaced"`
	Cost             float64 `json:"cost"`
	EntryDate        string  `json:"entry_date"`
	CompletionDate   string  `json:"completion_date"`
	Notes            string  `json:"notes"`
	SyncAssetStatus  string  `json:"sync_asset_status,omitempty"`
}

// Workstation representa una estación de trabajo con cuenta vinculada, enrolamiento y periféricos.
type Workstation struct {
	ID              string    `json:"id"`
	Code            string    `json:"code"`
	Name            string    `json:"name"`
	AccountName     string    `json:"account_name"`
	EnrollmentType  string    `json:"enrollment_type"`
	Department      string    `json:"department"`
	Location        string    `json:"location"`
	Notes           string    `json:"notes"`
	IsActive        bool      `json:"is_active"`
	CreatedAt       time.Time `json:"created_at"`
	UpdatedAt       time.Time `json:"updated_at"`
	AssignedAssets  []Asset   `json:"assigned_assets,omitempty"`
	AssetsCount     int       `json:"assets_count"`
	PCsCount        int       `json:"pcs_count"`
	MonitorsCount   int       `json:"monitors_count"`
	PeripheralsCount int      `json:"peripherals_count"`
}

// CreateWorkstationRequest representa el payload para crear una nueva Workstation.
type CreateWorkstationRequest struct {
	Code           string `json:"code"`
	Name           string `json:"name"`
	AccountName    string `json:"account_name"`
	EnrollmentType string `json:"enrollment_type"`
	Department     string `json:"department"`
	Location       string `json:"location"`
	Notes          string `json:"notes"`
}

// UpdateWorkstationRequest representa el payload para actualizar una Workstation existente.
type UpdateWorkstationRequest struct {
	Code           string `json:"code"`
	Name           string `json:"name"`
	AccountName    string `json:"account_name"`
	EnrollmentType string `json:"enrollment_type"`
	Department     string `json:"department"`
	Location       string `json:"location"`
	Notes          string `json:"notes"`
	IsActive       bool   `json:"is_active"`
}

// WorkstationDiagramResponse agrupa la estación, nodos/aristas React Flow y resumen de equipos conectados.
type WorkstationDiagramResponse struct {
	Workstation Workstation    `json:"workstation"`
	Nodes       []DiagramNode  `json:"nodes"`
	Edges       []DiagramEdge  `json:"edges"`
	Summary     map[string]int `json:"summary"`
}

// AuthAccount representa una cuenta de acceso al sistema Opti ITAM
type AuthAccount struct {
	ID              string     `json:"id"`
	Username        string     `json:"username"`
	FullName        string     `json:"full_name"`
	PasswordHash    string     `json:"-"`
	Role            string     `json:"role"` // ADMIN, OPERATOR, VIEWER
	AllowedViews    []string   `json:"allowed_views"`
	CanCreate       bool       `json:"can_create"`
	CanEdit         bool       `json:"can_edit"`
	CanDelete       bool       `json:"can_delete"`
	DepartmentScope string     `json:"department_scope"`
	LocationScope   string     `json:"location_scope"`
	Active          bool       `json:"active"`
	LastLoginAt     *time.Time `json:"last_login_at,omitempty"`
	CreatedAt       time.Time  `json:"created_at"`
	UpdatedAt       time.Time  `json:"updated_at"`
}

// LoginRequest contiene las credenciales enviadas al iniciar sesión en Opti ITAM.
type LoginRequest struct {
	Username string `json:"username"`
	Password string `json:"password"`
}

// CreateAccountRequest representa el payload para crear una nueva cuenta de acceso y sus permisos RBAC.
type CreateAccountRequest struct {
	Username        string   `json:"username"`
	FullName        string   `json:"full_name"`
	Password        string   `json:"password"`
	Role            string   `json:"role"`
	AllowedViews    []string `json:"allowed_views"`
	CanCreate       bool     `json:"can_create"`
	CanEdit         bool     `json:"can_edit"`
	CanDelete       bool     `json:"can_delete"`
	DepartmentScope string   `json:"department_scope"`
	LocationScope   string   `json:"location_scope"`
	Active          *bool    `json:"active"`
}

// UpdateAccountRequest representa el payload para modificar datos, permisos o contraseña de una cuenta.
type UpdateAccountRequest struct {
	FullName        string   `json:"full_name"`
	Password        string   `json:"password,omitempty"`
	Role            string   `json:"role"`
	AllowedViews    []string `json:"allowed_views"`
	CanCreate       bool     `json:"can_create"`
	CanEdit         bool     `json:"can_edit"`
	CanDelete       bool     `json:"can_delete"`
	DepartmentScope string   `json:"department_scope"`
	LocationScope   string   `json:"location_scope"`
	Active          bool     `json:"active"`
}

// ChangePasswordRequest contiene la contraseña actual y la nueva para el cambio de clave de sesión.
type ChangePasswordRequest struct {
	CurrentPassword string `json:"current_password"`
	NewPassword     string `json:"new_password"`
}
