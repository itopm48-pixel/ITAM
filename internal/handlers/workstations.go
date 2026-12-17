package handlers

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"net/http"
	"strings"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
	"opti-itam/internal/models"
)

func scanWorkstation(scanner interface {
	Scan(dest ...interface{}) error
}) (models.Workstation, error) {
	var w models.Workstation
	err := scanner.Scan(
		&w.ID, &w.Code, &w.Name, &w.AccountName, &w.EnrollmentType,
		&w.Department, &w.Location, &w.Notes, &w.IsActive, &w.CreatedAt, &w.UpdatedAt,
	)
	return w, err
}

const workstationSelectCols = `
	id, code, name, account_name, enrollment_type, department, location, notes, is_active, created_at, updated_at
`

// ListWorkstations devuelve todas las estaciones de trabajo con conteos y resumen de activos
func (h *AppHandler) ListWorkstations(w http.ResponseWriter, r *http.Request) {
	rows, err := h.DB.Query(`
		SELECT ` + workstationSelectCols + `
		FROM workstations
		ORDER BY name ASC
	`)
	if err != nil {
		ErrorResponse(w, http.StatusInternalServerError, "Error al consultar workstations: "+err.Error())
		return
	}
	defer rows.Close()

	list := []models.Workstation{}
	byID := map[string]int{}
	for rows.Next() {
		ws, err := scanWorkstation(rows)
		if err != nil {
			ErrorResponse(w, http.StatusInternalServerError, "Error leyendo workstations: "+err.Error())
			return
		}
		ws.AssignedAssets = []models.Asset{}
		byID[ws.ID] = len(list)
		list = append(list, ws)
	}

	assetRows, err := h.DB.Query(`
		SELECT id, asset_tag, serial_number, category, brand, model, status,
		       assigned_to_workstation_id, location, COALESCE(department, ''),
		       COALESCE(ip_address, ''), COALESCE(mac_address, ''), specs, COALESCE(icon_url, '')
		FROM assets
		WHERE assigned_to_workstation_id IS NOT NULL AND assigned_to_workstation_id != ''
	`)
	if err == nil {
		defer assetRows.Close()
		for assetRows.Next() {
			var a models.Asset
			var specsStr string
			if err := assetRows.Scan(
				&a.ID, &a.AssetTag, &a.SerialNumber, &a.Category, &a.Brand, &a.Model, &a.Status,
				&a.AssignedToWorkstationID, &a.Location, &a.Department, &a.IPAddress, &a.MACAddress, &specsStr, &a.IconURL,
			); err == nil && a.AssignedToWorkstationID != nil {
				a.Specs = json.RawMessage(specsStr)
				if idx, ok := byID[*a.AssignedToWorkstationID]; ok {
					list[idx].AssignedAssets = append(list[idx].AssignedAssets, a)
					list[idx].AssetsCount++
					cat := strings.ToUpper(a.Category)
					switch cat {
					case "PC", "LAPTOP", "WORKSTATION":
						list[idx].PCsCount++
					case "MONITOR":
						list[idx].MonitorsCount++
					default:
						list[idx].PeripheralsCount++
					}
				}
			}
		}
	}

	JSONResponse(w, http.StatusOK, list)
}

// GetWorkstation devuelve el detalle de una workstation con sus activos conectados
func (h *AppHandler) GetWorkstation(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	ws, err := scanWorkstation(h.DB.QueryRow(
		"SELECT "+workstationSelectCols+" FROM workstations WHERE id = ?", id,
	))
	if err == sql.ErrNoRows {
		ErrorResponse(w, http.StatusNotFound, "Workstation no encontrada")
		return
	} else if err != nil {
		ErrorResponse(w, http.StatusInternalServerError, "Error al consultar workstation: "+err.Error())
		return
	}

	ws.AssignedAssets = []models.Asset{}
	rows, err := h.DB.Query(`
		SELECT id, asset_tag, serial_number, category, brand, model, status,
		       assigned_to_workstation_id, parent_asset_id, location, COALESCE(department, ''),
		       COALESCE(ip_address, ''), COALESCE(mac_address, ''), specs, warranty_expiry, last_audited_at, COALESCE(icon_url, ''), created_at
		FROM assets
		WHERE assigned_to_workstation_id = ?
		ORDER BY CASE WHEN category IN ('PC', 'LAPTOP') THEN 1 WHEN category = 'MONITOR' THEN 2 ELSE 3 END, asset_tag ASC
	`, id)
	if err == nil {
		defer rows.Close()
		for rows.Next() {
			var a models.Asset
			var specsStr string
			var lastAuditedStr *string
			if err := rows.Scan(
				&a.ID, &a.AssetTag, &a.SerialNumber, &a.Category, &a.Brand, &a.Model, &a.Status,
				&a.AssignedToWorkstationID, &a.ParentAssetID, &a.Location, &a.Department,
				&a.IPAddress, &a.MACAddress, &specsStr, &a.WarrantyExpiry, &lastAuditedStr, &a.IconURL, &a.CreatedAt,
			); err == nil {
				a.LastAuditedAt = ParseNullTime(lastAuditedStr)
				a.Specs = json.RawMessage(specsStr)
				ws.AssignedAssets = append(ws.AssignedAssets, a)
				ws.AssetsCount++
				cat := strings.ToUpper(a.Category)
				switch cat {
				case "PC", "LAPTOP", "WORKSTATION":
					ws.PCsCount++
				case "MONITOR":
					ws.MonitorsCount++
				default:
					ws.PeripheralsCount++
				}
			}
		}
	}

	JSONResponse(w, http.StatusOK, ws)
}

// CreateWorkstation crea una nueva estación de trabajo
func (h *AppHandler) CreateWorkstation(w http.ResponseWriter, r *http.Request) {
	var req models.CreateWorkstationRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		ErrorResponse(w, http.StatusBadRequest, "Payload inválido: "+err.Error())
		return
	}

	req.Code = strings.ToUpper(strings.TrimSpace(req.Code))
	req.Name = strings.TrimSpace(req.Name)
	req.AccountName = strings.TrimSpace(req.AccountName)
	req.EnrollmentType = strings.TrimSpace(req.EnrollmentType)
	req.Department = strings.TrimSpace(req.Department)
	req.Notes = strings.TrimSpace(req.Notes)
	loc := strings.ToUpper(strings.TrimSpace(req.Location))
	if loc != "OPM" && loc != "OMEX" {
		loc = "OPM"
	}
	req.Location = loc

	if req.Code == "" || req.Name == "" {
		ErrorResponse(w, http.StatusBadRequest, "Código y Nombre de la Workstation son obligatorios")
		return
	}

	newID := "wks-" + uuid.New().String()[:8]
	_, err := h.DB.Exec(`
		INSERT INTO workstations (id, code, name, account_name, enrollment_type, department, location, notes, is_active)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)
	`, newID, req.Code, req.Name, req.AccountName, req.EnrollmentType, req.Department, req.Location, req.Notes)
	if err != nil {
		ErrorResponse(w, http.StatusConflict, "Error al crear Workstation (verifique código duplicado): "+err.Error())
		return
	}

	created, err := scanWorkstation(h.DB.QueryRow(
		"SELECT "+workstationSelectCols+" FROM workstations WHERE id = ?", newID,
	))
	if err != nil {
		ErrorResponse(w, http.StatusInternalServerError, "Error al recuperar workstation creada: "+err.Error())
		return
	}
	created.AssignedAssets = []models.Asset{}
	JSONResponse(w, http.StatusCreated, created)
}

// UpdateWorkstation actualiza una estación de trabajo y sincroniza sede/depto en sus activos si aplica
func (h *AppHandler) UpdateWorkstation(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	var req models.UpdateWorkstationRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		ErrorResponse(w, http.StatusBadRequest, "Payload inválido: "+err.Error())
		return
	}

	req.Code = strings.ToUpper(strings.TrimSpace(req.Code))
	req.Name = strings.TrimSpace(req.Name)
	req.AccountName = strings.TrimSpace(req.AccountName)
	req.EnrollmentType = strings.TrimSpace(req.EnrollmentType)
	req.Department = strings.TrimSpace(req.Department)
	req.Notes = strings.TrimSpace(req.Notes)
	loc := strings.ToUpper(strings.TrimSpace(req.Location))
	if loc != "OPM" && loc != "OMEX" {
		loc = "OPM"
	}
	req.Location = loc

	if req.Code == "" || req.Name == "" {
		ErrorResponse(w, http.StatusBadRequest, "Código y Nombre son obligatorios")
		return
	}

	res, err := h.DB.Exec(`
		UPDATE workstations
		SET code = ?, name = ?, account_name = ?, enrollment_type = ?, department = ?,
		    location = ?, notes = ?, is_active = ?, updated_at = CURRENT_TIMESTAMP
		WHERE id = ?
	`, req.Code, req.Name, req.AccountName, req.EnrollmentType, req.Department,
		req.Location, req.Notes, req.IsActive, id)
	if err != nil {
		ErrorResponse(w, http.StatusConflict, "Error al actualizar Workstation: "+err.Error())
		return
	}
	if rows, _ := res.RowsAffected(); rows == 0 {
		ErrorResponse(w, http.StatusNotFound, "Workstation no encontrada")
		return
	}

	// Sincronizar sede y departamento en activos conectados
	if req.Department != "" {
		_, _ = h.DB.Exec("UPDATE assets SET location = ?, department = ? WHERE assigned_to_workstation_id = ?", req.Location, req.Department, id)
	} else {
		_, _ = h.DB.Exec("UPDATE assets SET location = ? WHERE assigned_to_workstation_id = ?", req.Location, id)
	}

	updated, err := scanWorkstation(h.DB.QueryRow(
		"SELECT "+workstationSelectCols+" FROM workstations WHERE id = ?", id,
	))
	if err != nil {
		ErrorResponse(w, http.StatusInternalServerError, "Error al recuperar workstation: "+err.Error())
		return
	}
	JSONResponse(w, http.StatusOK, updated)
}

// DeleteWorkstation elimina una workstation y libera sus activos conectados a AVAILABLE
func (h *AppHandler) DeleteWorkstation(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	tx, err := h.DB.Begin()
	if err != nil {
		ErrorResponse(w, http.StatusInternalServerError, "Error de transacción: "+err.Error())
		return
	}
	defer tx.Rollback()

	_, _ = tx.Exec(`
		UPDATE assets
		SET status = 'AVAILABLE', assigned_to_workstation_id = NULL, parent_asset_id = NULL
		WHERE assigned_to_workstation_id = ?
	`, id)

	res, err := tx.Exec("DELETE FROM workstations WHERE id = ?", id)
	if err != nil {
		ErrorResponse(w, http.StatusInternalServerError, "Error al eliminar Workstation: "+err.Error())
		return
	}
	if rows, _ := res.RowsAffected(); rows == 0 {
		ErrorResponse(w, http.StatusNotFound, "Workstation no encontrada")
		return
	}

	if err := tx.Commit(); err != nil {
		ErrorResponse(w, http.StatusInternalServerError, "Error al confirmar eliminación: "+err.Error())
		return
	}
	JSONResponse(w, http.StatusOK, map[string]string{"message": "Workstation eliminada"})
}

// AssignAssetToWorkstation asigna un activo a una Workstation (desvinculándolo de usuario previo si tuviera)
func (h *AppHandler) AssignAssetToWorkstation(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	var req struct {
		AssetID string `json:"asset_id"`
		Notes   string `json:"notes"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || strings.TrimSpace(req.AssetID) == "" {
		ErrorResponse(w, http.StatusBadRequest, "asset_id es obligatorio")
		return
	}

	ws, err := scanWorkstation(h.DB.QueryRow("SELECT "+workstationSelectCols+" FROM workstations WHERE id = ?", id))
	if err != nil {
		ErrorResponse(w, http.StatusNotFound, "Workstation no encontrada")
		return
	}

	var prevUserID *string
	err = h.DB.QueryRow("SELECT assigned_to_user_id FROM assets WHERE id = ?", req.AssetID).Scan(&prevUserID)
	if err == sql.ErrNoRows {
		ErrorResponse(w, http.StatusNotFound, "Activo no encontrado")
		return
	}

	tx, err := h.DB.Begin()
	if err != nil {
		ErrorResponse(w, http.StatusInternalServerError, "Error de transacción: "+err.Error())
		return
	}
	defer tx.Rollback()

	_, err = tx.Exec(`
		UPDATE assets
		SET status = 'ASSIGNED', assigned_to_workstation_id = ?, assigned_to_user_id = NULL,
		    parent_asset_id = NULL, location = ?, department = ?
		WHERE id = ?
	`, id, ws.Location, ws.Department, req.AssetID)
	if err != nil {
		ErrorResponse(w, http.StatusInternalServerError, "Error al asignar activo a workstation: "+err.Error())
		return
	}

	notes := strings.TrimSpace(req.Notes)
	if notes == "" {
		notes = fmt.Sprintf("Asignado a Workstation %s (%s)", ws.Name, ws.Code)
	}
	histID := "his-" + uuid.New().String()[:8]
	_, err = tx.Exec(`
		INSERT INTO asset_history (id, asset_id, action_type, previous_user_id, new_user_id, notes, responsiva_status)
		VALUES (?, ?, 'ASSIGN', ?, NULL, ?, 'NOT_REQUIRED')
	`, histID, req.AssetID, prevUserID, notes)
	if err != nil {
		ErrorResponse(w, http.StatusInternalServerError, "Error al registrar historial: "+err.Error())
		return
	}

	if err := tx.Commit(); err != nil {
		ErrorResponse(w, http.StatusInternalServerError, "Error commit: "+err.Error())
		return
	}

	h.getAssetByIDOrTag(w, "a.id = ?", req.AssetID)
}

// UnassignAssetFromWorkstation desasigna un activo de la Workstation regresándolo a stock
func (h *AppHandler) UnassignAssetFromWorkstation(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	var req struct {
		AssetID string `json:"asset_id"`
		Notes   string `json:"notes"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || strings.TrimSpace(req.AssetID) == "" {
		ErrorResponse(w, http.StatusBadRequest, "asset_id es obligatorio")
		return
	}

	ws, err := scanWorkstation(h.DB.QueryRow("SELECT "+workstationSelectCols+" FROM workstations WHERE id = ?", id))
	if err != nil {
		ErrorResponse(w, http.StatusNotFound, "Workstation no encontrada")
		return
	}

	tx, err := h.DB.Begin()
	if err != nil {
		ErrorResponse(w, http.StatusInternalServerError, "Error de transacción: "+err.Error())
		return
	}
	defer tx.Rollback()

	_, err = tx.Exec(`
		UPDATE assets
		SET status = 'AVAILABLE', assigned_to_workstation_id = NULL, parent_asset_id = NULL
		WHERE id = ?
	`, req.AssetID)
	if err != nil {
		ErrorResponse(w, http.StatusInternalServerError, "Error al desasignar de workstation: "+err.Error())
		return
	}

	notes := strings.TrimSpace(req.Notes)
	if notes == "" {
		notes = fmt.Sprintf("Desasignado de Workstation %s (%s) y devuelto a stock", ws.Name, ws.Code)
	}
	histID := "his-" + uuid.New().String()[:8]
	_, err = tx.Exec(`
		INSERT INTO asset_history (id, asset_id, action_type, notes, responsiva_status)
		VALUES (?, ?, 'UNASSIGN', ?, 'NOT_REQUIRED')
	`, histID, req.AssetID, notes)
	if err != nil {
		ErrorResponse(w, http.StatusInternalServerError, "Error al registrar historial: "+err.Error())
		return
	}

	if err := tx.Commit(); err != nil {
		ErrorResponse(w, http.StatusInternalServerError, "Error commit: "+err.Error())
		return
	}

	h.getAssetByIDOrTag(w, "a.id = ?", req.AssetID)
}

// GetWorkstationDiagram construye nodos y enlaces React Flow para una Workstation y sus equipos conectados
func (h *AppHandler) GetWorkstationDiagram(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	ws, err := scanWorkstation(h.DB.QueryRow("SELECT "+workstationSelectCols+" FROM workstations WHERE id = ?", id))
	if err == sql.ErrNoRows {
		ErrorResponse(w, http.StatusNotFound, "Workstation no encontrada")
		return
	} else if err != nil {
		ErrorResponse(w, http.StatusInternalServerError, "Error consultando workstation: "+err.Error())
		return
	}

	assignedAssets := []models.Asset{}
	rows, err := h.DB.Query(`
		SELECT id, asset_tag, serial_number, category, brand, model, status,
		       assigned_to_workstation_id, parent_asset_id, location, COALESCE(department, ''),
		       COALESCE(ip_address, ''), COALESCE(mac_address, ''), specs, warranty_expiry, last_audited_at, COALESCE(icon_url, ''), created_at
		FROM assets
		WHERE assigned_to_workstation_id = ?
		ORDER BY CASE WHEN category IN ('PC', 'LAPTOP') THEN 1 WHEN category = 'MONITOR' THEN 2 ELSE 3 END, asset_tag ASC
	`, id)
	if err == nil {
		defer rows.Close()
		for rows.Next() {
			var a models.Asset
			var specsStr string
			var lastAuditedStr *string
			if err := rows.Scan(
				&a.ID, &a.AssetTag, &a.SerialNumber, &a.Category, &a.Brand, &a.Model, &a.Status,
				&a.AssignedToWorkstationID, &a.ParentAssetID, &a.Location, &a.Department,
				&a.IPAddress, &a.MACAddress, &specsStr, &a.WarrantyExpiry, &lastAuditedStr, &a.IconURL, &a.CreatedAt,
			); err == nil {
				a.LastAuditedAt = ParseNullTime(lastAuditedStr)
				a.Specs = json.RawMessage(specsStr)
				assignedAssets = append(assignedAssets, a)
			}
		}
	}

	summary := map[string]int{
		"total_assets": len(assignedAssets),
		"pcs":          0,
		"monitors":     0,
		"peripherals":  0,
	}
	for _, a := range assignedAssets {
		cat := strings.ToUpper(a.Category)
		switch cat {
		case "PC", "LAPTOP", "WORKSTATION":
			summary["pcs"]++
		case "MONITOR":
			summary["monitors"]++
		default:
			summary["peripherals"]++
		}
	}

	nodes := []models.DiagramNode{}
	edges := []models.DiagramEdge{}

	wsNodeID := fmt.Sprintf("node-wks-%s", ws.ID)
	centerX := 550.0
	nodes = append(nodes, models.DiagramNode{
		ID:   wsNodeID,
		Type: "workstationNode",
		Position: models.NodePosition{
			X: centerX - 130.0,
			Y: 20,
		},
		Data: map[string]interface{}{
			"id":              ws.ID,
			"code":            ws.Code,
			"name":            ws.Name,
			"account_name":    ws.AccountName,
			"enrollment_type": ws.EnrollmentType,
			"department":      ws.Department,
			"location":        ws.Location,
			"total_assets":    len(assignedAssets),
		},
	})

	// Separar PC principal / equipos directos vs periféricos (misma lógica jerárquica que Colaboradores)
	isPC := func(cat string) bool {
		c := strings.ToUpper(cat)
		return c == "PC" || c == "LAPTOP" || c == "WORKSTATION"
	}

	primaryPCs := []models.Asset{}
	others := []models.Asset{}
	for _, a := range assignedAssets {
		if isPC(a.Category) {
			primaryPCs = append(primaryPCs, a)
		} else {
			others = append(others, a)
		}
	}

	// Si hay PCs, los demás activos se cuelgan de la primera PC; si no, se cuelgan directo del nodo Workstation
	if len(primaryPCs) > 0 {
		spacingPC := 340.0
		startX := centerX - (float64(len(primaryPCs)-1)*spacingPC)/2.0
		if startX < 40 {
			startX = 40
		}
		for i, pc := range primaryPCs {
			pcNodeID := fmt.Sprintf("node-ast-%s", pc.ID)
			pcX := startX + float64(i)*spacingPC
			pcY := 200.0
			nodes = append(nodes, models.DiagramNode{
				ID:       pcNodeID,
				Type:     "laptopNode",
				Position: models.NodePosition{X: pcX, Y: pcY},
				Data: map[string]interface{}{
					"id":            pc.ID,
					"asset_tag":     pc.AssetTag,
					"serial_number": pc.SerialNumber,
					"category":      pc.Category,
					"brand":         pc.Brand,
					"model":         pc.Model,
					"status":        pc.Status,
					"location":      pc.Location,
					"ip_address":    pc.IPAddress,
					"mac_address":   pc.MACAddress,
					"icon_url":      pc.IconURL,
				},
			})
			edges = append(edges, models.DiagramEdge{
				ID:       fmt.Sprintf("edge-%s-%s", wsNodeID, pcNodeID),
				Source:   wsNodeID,
				Target:   pcNodeID,
				Label:    pc.Category,
				Animated: true,
			})
		}

		parentID := fmt.Sprintf("node-ast-%s", primaryPCs[0].ID)
		numChildren := len(others)
		spacingChild := 260.0
		startChildX := centerX - (float64(numChildren-1)*spacingChild)/2.0
		if startChildX < 30 {
			startChildX = 30
		}
		for idx, ch := range others {
			chNodeID := fmt.Sprintf("node-ast-%s", ch.ID)
			chX := startChildX + float64(idx)*spacingChild
			chY := 390.0
			nodes = append(nodes, models.DiagramNode{
				ID:       chNodeID,
				Type:     "peripheralNode",
				Position: models.NodePosition{X: chX, Y: chY},
				Data: map[string]interface{}{
					"id":            ch.ID,
					"asset_tag":     ch.AssetTag,
					"serial_number": ch.SerialNumber,
					"category":      ch.Category,
					"brand":         ch.Brand,
					"model":         ch.Model,
					"status":        ch.Status,
					"location":      ch.Location,
					"icon_url":      ch.IconURL,
				},
			})
			edges = append(edges, models.DiagramEdge{
				ID:       fmt.Sprintf("edge-%s-%s", parentID, chNodeID),
				Source:   parentID,
				Target:   chNodeID,
				Label:    ch.Category,
				Animated: false,
			})
		}
	} else {
		numChildren := len(others)
		spacingChild := 270.0
		startX := centerX - (float64(numChildren-1)*spacingChild)/2.0
		if startX < 30 {
			startX = 30
		}
		for idx, ch := range others {
			chNodeID := fmt.Sprintf("node-ast-%s", ch.ID)
			nodes = append(nodes, models.DiagramNode{
				ID:       chNodeID,
				Type:     "peripheralNode",
				Position: models.NodePosition{X: startX + float64(idx)*spacingChild, Y: 220.0},
				Data: map[string]interface{}{
					"id":            ch.ID,
					"asset_tag":     ch.AssetTag,
					"serial_number": ch.SerialNumber,
					"category":      ch.Category,
					"brand":         ch.Brand,
					"model":         ch.Model,
					"status":        ch.Status,
					"location":      ch.Location,
					"icon_url":      ch.IconURL,
				},
			})
			edges = append(edges, models.DiagramEdge{
				ID:       fmt.Sprintf("edge-%s-%s", wsNodeID, chNodeID),
				Source:   wsNodeID,
				Target:   chNodeID,
				Label:    ch.Category,
				Animated: true,
			})
		}
	}

	JSONResponse(w, http.StatusOK, models.WorkstationDiagramResponse{
		Workstation: ws,
		Nodes:       nodes,
		Edges:       edges,
		Summary:     summary,
	})
}
