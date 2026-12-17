package handlers

import (
	"context"
	"database/sql"
	"encoding/json"
	"net/http"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"

	"opti-itam/internal/auth"
	"opti-itam/internal/models"
)

type authContextKey struct{}

const sessionCookieName = "opti_session"

var allValidViews = []string{
	"dashboard",
	"assets",
	"users",
	"workstations",
	"departments",
	"consumables",
	"maintenance",
	"audits",
	"discrepancies",
	"alerts",
	"documents",
	"finance",
	"accounts",
}

// AccountFromContext obtiene la cuenta autenticada inyectada por RequireAuth.
func AccountFromContext(ctx context.Context) *models.AuthAccount {
	acc, _ := ctx.Value(authContextKey{}).(*models.AuthAccount)
	return acc
}

func extractSessionToken(r *http.Request) string {
	if c, err := r.Cookie(sessionCookieName); err == nil && strings.TrimSpace(c.Value) != "" {
		return strings.TrimSpace(c.Value)
	}
	authHdr := strings.TrimSpace(r.Header.Get("Authorization"))
	if strings.HasPrefix(strings.ToLower(authHdr), "bearer ") {
		return strings.TrimSpace(authHdr[7:])
	}
	return ""
}

func scanAuthAccountRow(scanner interface {
	Scan(dest ...interface{}) error
}) (*models.AuthAccount, error) {
	var acc models.AuthAccount
	var allowedViewsRaw string
	var canCreate, canEdit, canDelete, active int
	var lastLoginStr *string
	var createdStr, updatedStr string

	err := scanner.Scan(
		&acc.ID,
		&acc.Username,
		&acc.FullName,
		&acc.PasswordHash,
		&acc.Role,
		&allowedViewsRaw,
		&canCreate,
		&canEdit,
		&canDelete,
		&acc.DepartmentScope,
		&acc.LocationScope,
		&active,
		&lastLoginStr,
		&createdStr,
		&updatedStr,
	)
	if err != nil {
		return nil, err
	}

	acc.CanCreate = canCreate == 1
	acc.CanEdit = canEdit == 1
	acc.CanDelete = canDelete == 1
	acc.Active = active == 1
	acc.LastLoginAt = ParseNullTime(lastLoginStr)
	if t := ParseNullTime(&createdStr); t != nil {
		acc.CreatedAt = *t
	}
	if t := ParseNullTime(&updatedStr); t != nil {
		acc.UpdatedAt = *t
	}

	if err := json.Unmarshal([]byte(allowedViewsRaw), &acc.AllowedViews); err != nil || acc.AllowedViews == nil {
		acc.AllowedViews = []string{}
	}
	return &acc, nil
}

func (h *AppHandler) loadAccountBySession(token string) (*models.AuthAccount, error) {
	if token == "" {
		return nil, sql.ErrNoRows
	}
	row := h.DB.QueryRow(`
		SELECT a.id, a.username, a.full_name, a.password_hash, a.role, a.allowed_views,
		       a.can_create, a.can_edit, a.can_delete, a.department_scope, a.location_scope,
		       a.active, a.last_login_at, a.created_at, a.updated_at
		FROM auth_sessions s
		JOIN auth_accounts a ON a.id = s.account_id
		WHERE s.token = ? AND s.expires_at > CURRENT_TIMESTAMP AND a.active = 1
	`, token)
	return scanAuthAccountRow(row)
}

func setSessionCookie(w http.ResponseWriter, token string, maxAge int) {
	http.SetCookie(w, &http.Cookie{
		Name:     sessionCookieName,
		Value:    token,
		Path:     "/",
		HttpOnly: true,
		SameSite: http.SameSiteLaxMode,
		MaxAge:   maxAge,
	})
}

// Login autentica usuario y contraseña y crea una sesión con cookie HttpOnly.
func (h *AppHandler) Login(w http.ResponseWriter, r *http.Request) {
	var req models.LoginRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		ErrorResponse(w, http.StatusBadRequest, "Cuerpo de solicitud inválido")
		return
	}

	username := strings.ToLower(strings.TrimSpace(req.Username))
	if username == "" || req.Password == "" {
		ErrorResponse(w, http.StatusBadRequest, "Ingresa usuario y contraseña")
		return
	}

	row := h.DB.QueryRow(`
		SELECT id, username, full_name, password_hash, role, allowed_views,
		       can_create, can_edit, can_delete, department_scope, location_scope,
		       active, last_login_at, created_at, updated_at
		FROM auth_accounts
		WHERE LOWER(username) = ?
	`, username)

	acc, err := scanAuthAccountRow(row)
	if err != nil {
		ErrorResponse(w, http.StatusUnauthorized, "Usuario o contraseña incorrectos")
		return
	}
	if !acc.Active {
		ErrorResponse(w, http.StatusForbidden, "Esta cuenta está desactivada")
		return
	}
	if !auth.VerifyPassword(req.Password, acc.PasswordHash) {
		ErrorResponse(w, http.StatusUnauthorized, "Usuario o contraseña incorrectos")
		return
	}

	token, err := auth.GenerateToken(32)
	if err != nil {
		ErrorResponse(w, http.StatusInternalServerError, "Error al generar sesión")
		return
	}

	expiresAt := time.Now().UTC().Add(7 * 24 * time.Hour).Format("2006-01-02 15:04:05")
	if _, err := h.DB.Exec(`INSERT INTO auth_sessions (token, account_id, expires_at) VALUES (?, ?, ?)`, token, acc.ID, expiresAt); err != nil {
		ErrorResponse(w, http.StatusInternalServerError, "Error al guardar sesión")
		return
	}

	// Limpiar sesiones expiradas y actualizar último acceso
	_, _ = h.DB.Exec(`DELETE FROM auth_sessions WHERE expires_at <= CURRENT_TIMESTAMP`)
	_, _ = h.DB.Exec(`UPDATE auth_accounts SET last_login_at = CURRENT_TIMESTAMP WHERE id = ?`, acc.ID)
	now := time.Now().UTC()
	acc.LastLoginAt = &now

	setSessionCookie(w, token, 7*24*3600)
	JSONResponse(w, http.StatusOK, map[string]interface{}{
		"token":   token,
		"account": acc,
	})
}

// Logout elimina la sesión actual.
func (h *AppHandler) Logout(w http.ResponseWriter, r *http.Request) {
	token := extractSessionToken(r)
	if token != "" {
		_, _ = h.DB.Exec(`DELETE FROM auth_sessions WHERE token = ?`, token)
	}
	setSessionCookie(w, "", -1)
	JSONResponse(w, http.StatusOK, map[string]string{"status": "ok"})
}

// Me devuelve la cuenta autenticada actual o 401.
func (h *AppHandler) Me(w http.ResponseWriter, r *http.Request) {
	token := extractSessionToken(r)
	acc, err := h.loadAccountBySession(token)
	if err != nil {
		ErrorResponse(w, http.StatusUnauthorized, "Sesión no válida o expirada")
		return
	}
	JSONResponse(w, http.StatusOK, map[string]interface{}{"account": acc})
}

// ChangePassword permite al usuario autenticado cambiar su propia contraseña.
func (h *AppHandler) ChangePassword(w http.ResponseWriter, r *http.Request) {
	acc := AccountFromContext(r.Context())
	if acc == nil {
		ErrorResponse(w, http.StatusUnauthorized, "No autenticado")
		return
	}

	var req models.ChangePasswordRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		ErrorResponse(w, http.StatusBadRequest, "Solicitud inválida")
		return
	}
	if !auth.VerifyPassword(req.CurrentPassword, acc.PasswordHash) {
		ErrorResponse(w, http.StatusUnauthorized, "La contraseña actual no es correcta")
		return
	}
	if len(strings.TrimSpace(req.NewPassword)) < 6 {
		ErrorResponse(w, http.StatusBadRequest, "La nueva contraseña debe tener al menos 6 caracteres")
		return
	}

	newHash, err := auth.HashPassword(req.NewPassword)
	if err != nil {
		ErrorResponse(w, http.StatusInternalServerError, "Error al procesar contraseña")
		return
	}
	if _, err := h.DB.Exec(`UPDATE auth_accounts SET password_hash = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`, newHash, acc.ID); err != nil {
		ErrorResponse(w, http.StatusInternalServerError, "Error al actualizar contraseña")
		return
	}

	JSONResponse(w, http.StatusOK, map[string]string{"message": "Contraseña actualizada"})
}

// RequireAuth middleware verifica sesión válida e inyecta *models.AuthAccount en el contexto.
func (h *AppHandler) RequireAuth(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		token := extractSessionToken(r)
		acc, err := h.loadAccountBySession(token)
		if err != nil {
			ErrorResponse(w, http.StatusUnauthorized, "Sesión requerida. Inicia sesión para continuar.")
			return
		}
		ctx := context.WithValue(r.Context(), authContextKey{}, acc)
		next.ServeHTTP(w, r.WithContext(ctx))
	})
}

// RequireAdmin middleware restringe la ruta a usuarios con rol ADMIN.
func (h *AppHandler) RequireAdmin(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		acc := AccountFromContext(r.Context())
		if acc == nil {
			ErrorResponse(w, http.StatusUnauthorized, "No autenticado")
			return
		}
		if acc.Role != "ADMIN" {
			ErrorResponse(w, http.StatusForbidden, "Se requieren permisos de Administrador")
			return
		}
		next.ServeHTTP(w, r)
	})
}

func hasAnyView(allowed []string, targets ...string) bool {
	for _, a := range allowed {
		for _, t := range targets {
			if a == t {
				return true
			}
		}
	}
	return false
}

func isOperationalPost(path string) bool {
	ops := []string{
		"/assign",
		"/assign-department",
		"/unassign",
		"/swap",
		"/print-brother",
		"/upload",
		"/resolve",
		"/move",
		"/close",
		"/scan",
		"/target-scan",
		"/target-finish",
		"/target-reconcile",
	}
	for _, s := range ops {
		if strings.Contains(path, s) {
			return true
		}
	}
	return false
}

// RequirePermission middleware valida módulo permitido y permisos CRUD para cuentas no ADMIN.
func (h *AppHandler) RequirePermission(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		acc := AccountFromContext(r.Context())
		if acc == nil {
			ErrorResponse(w, http.StatusUnauthorized, "No autenticado")
			return
		}
		if acc.Role == "ADMIN" {
			next.ServeHTTP(w, r)
			return
		}

		path := r.URL.Path

		// Cambio de contraseña propia siempre permitido para cuentas autenticadas
		if path == "/api/auth/change-password" {
			next.ServeHTTP(w, r)
			return
		}

		// Cuentas de acceso son exclusivas de ADMIN
		if strings.HasPrefix(path, "/api/auth/accounts") {
			ErrorResponse(w, http.StatusForbidden, "Se requieren permisos de Administrador")
			return
		}

		// Verificar permisos por módulo en base a allowed_views
		switch {
		case strings.HasPrefix(path, "/api/consumables"):
			if !hasAnyView(acc.AllowedViews, "consumables") {
				ErrorResponse(w, http.StatusForbidden, "No tienes acceso al módulo de Tóners & Cartuchos")
				return
			}
		case strings.HasPrefix(path, "/api/maintenance"):
			if !hasAnyView(acc.AllowedViews, "maintenance", "assets") {
				ErrorResponse(w, http.StatusForbidden, "No tienes acceso al módulo de Mantenimiento")
				return
			}
		case strings.HasPrefix(path, "/api/workstations"):
			if !hasAnyView(acc.AllowedViews, "workstations", "assets") {
				ErrorResponse(w, http.StatusForbidden, "No tienes acceso al módulo de Workstations")
				return
			}
		case strings.HasPrefix(path, "/api/responsivas"):
			if !hasAnyView(acc.AllowedViews, "documents", "users") {
				ErrorResponse(w, http.StatusForbidden, "No tienes acceso al módulo de Responsivas")
				return
			}
		case strings.HasPrefix(path, "/api/discrepancies"):
			if !hasAnyView(acc.AllowedViews, "discrepancies", "audits") {
				ErrorResponse(w, http.StatusForbidden, "No tienes acceso al módulo de Discrepancias")
				return
			}
		case strings.HasPrefix(path, "/api/audits"):
			if r.Method != http.MethodGet && !hasAnyView(acc.AllowedViews, "audits", "discrepancies") {
				ErrorResponse(w, http.StatusForbidden, "No tienes acceso al módulo de Auditorías")
				return
			}
		case strings.HasPrefix(path, "/api/assets"):
			isInvoiceRoute := strings.HasSuffix(path, "/invoice") || strings.HasSuffix(path, "/invoice-file") || strings.HasPrefix(path, "/api/assets/invoice-file/")
			if r.Method == http.MethodGet {
				if !hasAnyView(acc.AllowedViews, "assets", "finance", "dashboard", "users", "workstations", "departments", "maintenance", "audits", "consumables") {
					ErrorResponse(w, http.StatusForbidden, "No tienes acceso a información de activos")
					return
				}
			} else if isInvoiceRoute {
				if !hasAnyView(acc.AllowedViews, "finance", "assets") {
					ErrorResponse(w, http.StatusForbidden, "No tienes acceso al módulo de Finanzas")
					return
				}
			} else if !hasAnyView(acc.AllowedViews, "assets", "users", "workstations", "departments") {
				ErrorResponse(w, http.StatusForbidden, "No tienes permiso para modificar activos")
				return
			}
		case strings.HasPrefix(path, "/api/users"):
			if r.Method != http.MethodGet && !hasAnyView(acc.AllowedViews, "users", "assets") {
				ErrorResponse(w, http.StatusForbidden, "No tienes acceso al módulo de Colaboradores")
				return
			}
		case strings.HasPrefix(path, "/api/departments"):
			if r.Method != http.MethodGet && !hasAnyView(acc.AllowedViews, "departments") {
				ErrorResponse(w, http.StatusForbidden, "No tienes acceso al módulo de Deptos & Sites")
				return
			}
		}

		// Validar permiso CRUD según método HTTP
		switch r.Method {
		case http.MethodGet, http.MethodHead, http.MethodOptions:
			// Lectura permitida si pasó el filtro de módulo
		case http.MethodPost:
			if strings.Contains(path, "/print-brother") {
				// Impresión de etiquetas solo requiere tener acceso a activos
				break
			}
			if strings.HasSuffix(path, "/invoice-file") || strings.HasSuffix(path, "/icon") || isOperationalPost(path) {
				if !acc.CanEdit && !acc.CanCreate {
					ErrorResponse(w, http.StatusForbidden, "Tu usuario no tiene permiso para realizar esta acción")
					return
				}
			} else if !acc.CanCreate {
				ErrorResponse(w, http.StatusForbidden, "Tu usuario no tiene permiso para agregar registros")
				return
			}
		case http.MethodPut, http.MethodPatch:
			if strings.HasSuffix(path, "/invoice") {
				if !acc.CanEdit && !acc.CanCreate {
					ErrorResponse(w, http.StatusForbidden, "Tu usuario no tiene permiso para vincular facturas")
					return
				}
			} else if !acc.CanEdit {
				ErrorResponse(w, http.StatusForbidden, "Tu usuario no tiene permiso para editar registros")
				return
			}
		case http.MethodDelete:
			if !acc.CanDelete {
				ErrorResponse(w, http.StatusForbidden, "Tu usuario no tiene permiso para eliminar registros")
				return
			}
		}

		next.ServeHTTP(w, r)
	})
}

// ListAuthAccounts lista todas las cuentas de acceso (solo ADMIN).
func (h *AppHandler) ListAuthAccounts(w http.ResponseWriter, r *http.Request) {
	rows, err := h.DB.Query(`
		SELECT id, username, full_name, password_hash, role, allowed_views,
		       can_create, can_edit, can_delete, department_scope, location_scope,
		       active, last_login_at, created_at, updated_at
		FROM auth_accounts
		ORDER BY CASE role WHEN 'ADMIN' THEN 1 WHEN 'OPERATOR' THEN 2 ELSE 3 END, full_name ASC
	`)
	if err != nil {
		ErrorResponse(w, http.StatusInternalServerError, "Error al consultar cuentas de acceso")
		return
	}
	defer rows.Close()

	accounts := []*models.AuthAccount{}
	for rows.Next() {
		acc, err := scanAuthAccountRow(rows)
		if err != nil {
			continue
		}
		accounts = append(accounts, acc)
	}
	JSONResponse(w, http.StatusOK, accounts)
}

func normalizeRoleAndViews(role string, views []string) (string, []string) {
	r := strings.ToUpper(strings.TrimSpace(role))
	if r != "ADMIN" && r != "OPERATOR" && r != "VIEWER" {
		r = "VIEWER"
	}
	if r == "ADMIN" {
		return r, append([]string{}, allValidViews...)
	}
	if views == nil {
		views = []string{}
	}
	clean := make([]string, 0, len(views))
	seen := map[string]bool{}
	for _, v := range views {
		v = strings.TrimSpace(v)
		if v == "" || v == "accounts" || seen[v] {
			continue
		}
		seen[v] = true
		clean = append(clean, v)
	}
	return r, clean
}

// CreateAuthAccount crea una cuenta de acceso (solo ADMIN).
func (h *AppHandler) CreateAuthAccount(w http.ResponseWriter, r *http.Request) {
	var req models.CreateAccountRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		ErrorResponse(w, http.StatusBadRequest, "Solicitud inválida")
		return
	}

	username := strings.ToLower(strings.TrimSpace(req.Username))
	fullName := strings.TrimSpace(req.FullName)
	if username == "" || len(username) < 3 {
		ErrorResponse(w, http.StatusBadRequest, "El nombre de usuario debe tener al menos 3 caracteres")
		return
	}
	if strings.ContainsAny(username, " \t\n\r") {
		ErrorResponse(w, http.StatusBadRequest, "El nombre de usuario no puede contener espacios")
		return
	}
	if fullName == "" {
		ErrorResponse(w, http.StatusBadRequest, "El nombre completo es obligatorio")
		return
	}
	if len(strings.TrimSpace(req.Password)) < 6 {
		ErrorResponse(w, http.StatusBadRequest, "La contraseña debe tener al menos 6 caracteres")
		return
	}

	var exists int
	if err := h.DB.QueryRow(`SELECT COUNT(*) FROM auth_accounts WHERE LOWER(username) = ?`, username).Scan(&exists); err == nil && exists > 0 {
		ErrorResponse(w, http.StatusConflict, "Ya existe una cuenta con ese usuario")
		return
	}

	role, views := normalizeRoleAndViews(req.Role, req.AllowedViews)
	canCreate, canEdit, canDelete := req.CanCreate, req.CanEdit, req.CanDelete
	if role == "ADMIN" {
		canCreate, canEdit, canDelete = true, true, true
	}
	active := true
	if req.Active != nil {
		active = *req.Active
	}

	hash, err := auth.HashPassword(req.Password)
	if err != nil {
		ErrorResponse(w, http.StatusInternalServerError, "Error al generar hash de contraseña")
		return
	}

	viewsJSON, _ := json.Marshal(views)
	id := "acc-" + uuid.New().String()[:8]

	_, err = h.DB.Exec(`
		INSERT INTO auth_accounts (id, username, full_name, password_hash, role, allowed_views, can_create, can_edit, can_delete, department_scope, location_scope, active)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
	`, id, username, fullName, hash, role, string(viewsJSON), boolToInt(canCreate), boolToInt(canEdit), boolToInt(canDelete), strings.TrimSpace(req.DepartmentScope), strings.TrimSpace(req.LocationScope), boolToInt(active))
	if err != nil {
		ErrorResponse(w, http.StatusInternalServerError, "Error al crear cuenta: "+err.Error())
		return
	}

	row := h.DB.QueryRow(`
		SELECT id, username, full_name, password_hash, role, allowed_views,
		       can_create, can_edit, can_delete, department_scope, location_scope,
		       active, last_login_at, created_at, updated_at
		FROM auth_accounts WHERE id = ?
	`, id)
	acc, err := scanAuthAccountRow(row)
	if err != nil {
		ErrorResponse(w, http.StatusInternalServerError, "Cuenta creada pero error al leer registro")
		return
	}
	JSONResponse(w, http.StatusCreated, acc)
}

// UpdateAuthAccount actualiza datos, rol, permisos o contraseña de una cuenta (solo ADMIN).
func (h *AppHandler) UpdateAuthAccount(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	if id == "" {
		ErrorResponse(w, http.StatusBadRequest, "ID de cuenta requerido")
		return
	}

	var existingRole string
	var existingActive int
	err := h.DB.QueryRow(`SELECT role, active FROM auth_accounts WHERE id = ?`, id).Scan(&existingRole, &existingActive)
	if err != nil {
		ErrorResponse(w, http.StatusNotFound, "Cuenta no encontrada")
		return
	}

	var req models.UpdateAccountRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		ErrorResponse(w, http.StatusBadRequest, "Solicitud inválida")
		return
	}

	fullName := strings.TrimSpace(req.FullName)
	if fullName == "" {
		ErrorResponse(w, http.StatusBadRequest, "El nombre completo es obligatorio")
		return
	}

	role, views := normalizeRoleAndViews(req.Role, req.AllowedViews)
	canCreate, canEdit, canDelete := req.CanCreate, req.CanEdit, req.CanDelete
	if role == "ADMIN" {
		canCreate, canEdit, canDelete = true, true, true
	}

	// Proteger último administrador activo
	if existingRole == "ADMIN" && existingActive == 1 && (role != "ADMIN" || !req.Active) {
		var adminCount int
		_ = h.DB.QueryRow(`SELECT COUNT(*) FROM auth_accounts WHERE role = 'ADMIN' AND active = 1`).Scan(&adminCount)
		if adminCount <= 1 {
			ErrorResponse(w, http.StatusBadRequest, "Debe existir al menos un administrador activo")
			return
		}
	}

	viewsJSON, _ := json.Marshal(views)
	if strings.TrimSpace(req.Password) != "" {
		if len(strings.TrimSpace(req.Password)) < 6 {
			ErrorResponse(w, http.StatusBadRequest, "La nueva contraseña debe tener al menos 6 caracteres")
			return
		}
		newHash, err := auth.HashPassword(req.Password)
		if err != nil {
			ErrorResponse(w, http.StatusInternalServerError, "Error al procesar contraseña")
			return
		}
		_, err = h.DB.Exec(`
			UPDATE auth_accounts
			SET full_name = ?, password_hash = ?, role = ?, allowed_views = ?,
			    can_create = ?, can_edit = ?, can_delete = ?,
			    department_scope = ?, location_scope = ?, active = ?, updated_at = CURRENT_TIMESTAMP
			WHERE id = ?
		`, fullName, newHash, role, string(viewsJSON), boolToInt(canCreate), boolToInt(canEdit), boolToInt(canDelete), strings.TrimSpace(req.DepartmentScope), strings.TrimSpace(req.LocationScope), boolToInt(req.Active), id)
		if err != nil {
			ErrorResponse(w, http.StatusInternalServerError, "Error al actualizar cuenta")
			return
		}
	} else {
		_, err = h.DB.Exec(`
			UPDATE auth_accounts
			SET full_name = ?, role = ?, allowed_views = ?,
			    can_create = ?, can_edit = ?, can_delete = ?,
			    department_scope = ?, location_scope = ?, active = ?, updated_at = CURRENT_TIMESTAMP
			WHERE id = ?
		`, fullName, role, string(viewsJSON), boolToInt(canCreate), boolToInt(canEdit), boolToInt(canDelete), strings.TrimSpace(req.DepartmentScope), strings.TrimSpace(req.LocationScope), boolToInt(req.Active), id)
		if err != nil {
			ErrorResponse(w, http.StatusInternalServerError, "Error al actualizar cuenta")
			return
		}
	}

	if !req.Active {
		_, _ = h.DB.Exec(`DELETE FROM auth_sessions WHERE account_id = ?`, id)
	}

	row := h.DB.QueryRow(`
		SELECT id, username, full_name, password_hash, role, allowed_views,
		       can_create, can_edit, can_delete, department_scope, location_scope,
		       active, last_login_at, created_at, updated_at
		FROM auth_accounts WHERE id = ?
	`, id)
	acc, err := scanAuthAccountRow(row)
	if err != nil {
		ErrorResponse(w, http.StatusInternalServerError, "Error al leer cuenta actualizada")
		return
	}
	JSONResponse(w, http.StatusOK, acc)
}

// DeleteAuthAccount elimina una cuenta de acceso (solo ADMIN).
func (h *AppHandler) DeleteAuthAccount(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	caller := AccountFromContext(r.Context())
	if caller != nil && caller.ID == id {
		ErrorResponse(w, http.StatusBadRequest, "No puedes eliminar tu propia cuenta activa")
		return
	}

	var targetRole string
	var targetActive int
	if err := h.DB.QueryRow(`SELECT role, active FROM auth_accounts WHERE id = ?`, id).Scan(&targetRole, &targetActive); err != nil {
		ErrorResponse(w, http.StatusNotFound, "Cuenta no encontrada")
		return
	}
	if targetRole == "ADMIN" && targetActive == 1 {
		var adminCount int
		_ = h.DB.QueryRow(`SELECT COUNT(*) FROM auth_accounts WHERE role = 'ADMIN' AND active = 1`).Scan(&adminCount)
		if adminCount <= 1 {
			ErrorResponse(w, http.StatusBadRequest, "No puedes eliminar al último administrador activo")
			return
		}
	}

	if _, err := h.DB.Exec(`DELETE FROM auth_accounts WHERE id = ?`, id); err != nil {
		ErrorResponse(w, http.StatusInternalServerError, "Error al eliminar cuenta")
		return
	}
	JSONResponse(w, http.StatusOK, map[string]string{"message": "Cuenta eliminada"})
}

func boolToInt(b bool) int {
	if b {
		return 1
	}
	return 0
}
