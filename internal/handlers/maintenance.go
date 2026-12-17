package handlers

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
	"opti-itam/internal/models"
)

func scanMaintenanceRecord(scanner interface {
	Scan(dest ...interface{}) error
}) (models.MaintenanceRecord, error) {
	var rec models.MaintenanceRecord
	err := scanner.Scan(
		&rec.ID, &rec.Folio, &rec.AssetID, &rec.AssetTag, &rec.SerialNumber, &rec.EquipmentName,
		&rec.Location, &rec.Department, &rec.ReportedBy, &rec.Technician,
		&rec.ServiceType, &rec.Priority, &rec.Status, &rec.IssueDescription,
		&rec.Diagnosis, &rec.ActionsTaken, &rec.PartsReplaced, &rec.Cost,
		&rec.EntryDate, &rec.CompletionDate, &rec.Notes, &rec.CreatedAt, &rec.UpdatedAt,
	)
	return rec, err
}

const maintenanceSelectCols = `
	id, folio, asset_id, asset_tag, serial_number, equipment_name,
	location, department, reported_by, technician,
	service_type, priority, status, issue_description,
	diagnosis, actions_taken, parts_replaced, cost,
	entry_date, completion_date, notes, created_at, updated_at
`

func normalizeMaintenanceReq(req *models.MaintenanceRequest) {
	req.AssetTag = strings.TrimSpace(req.AssetTag)
	req.SerialNumber = strings.TrimSpace(req.SerialNumber)
	req.EquipmentName = strings.TrimSpace(req.EquipmentName)
	req.Department = strings.TrimSpace(req.Department)
	req.ReportedBy = strings.TrimSpace(req.ReportedBy)
	req.Technician = strings.TrimSpace(req.Technician)
	req.IssueDescription = strings.TrimSpace(req.IssueDescription)
	req.Diagnosis = strings.TrimSpace(req.Diagnosis)
	req.ActionsTaken = strings.TrimSpace(req.ActionsTaken)
	req.PartsReplaced = strings.TrimSpace(req.PartsReplaced)
	req.EntryDate = strings.TrimSpace(req.EntryDate)
	req.CompletionDate = strings.TrimSpace(req.CompletionDate)
	req.Notes = strings.TrimSpace(req.Notes)

	loc := strings.ToUpper(strings.TrimSpace(req.Location))
	if loc != "OPM" && loc != "OMEX" {
		loc = "OPM"
	}
	req.Location = loc

	st := strings.ToUpper(strings.TrimSpace(req.ServiceType))
	switch st {
	case "PREVENTIVO", "CORRECTIVO", "GARANTIA", "DIAGNOSTICO":
		req.ServiceType = st
	default:
		req.ServiceType = "CORRECTIVO"
	}

	pr := strings.ToUpper(strings.TrimSpace(req.Priority))
	switch pr {
	case "BAJA", "MEDIA", "ALTA", "CRITICA":
		req.Priority = pr
	default:
		req.Priority = "MEDIA"
	}

	status := strings.ToUpper(strings.TrimSpace(req.Status))
	switch status {
	case "OPEN", "IN_PROGRESS", "COMPLETED", "CANCELLED":
		req.Status = status
	default:
		req.Status = "OPEN"
	}

	if req.Cost < 0 {
		req.Cost = 0
	}
	if req.EntryDate == "" {
		req.EntryDate = time.Now().Format("2006-01-02")
	}
}

func applyAssetStatusSync(tx *sql.Tx, assetID *string, syncStatus string, folio string) error {
	if assetID == nil || strings.TrimSpace(*assetID) == "" {
		return nil
	}
	cleanID := strings.TrimSpace(*assetID)
	syncStatus = strings.ToUpper(strings.TrimSpace(syncStatus))
	if syncStatus != models.StatusMaintenance && syncStatus != models.StatusAvailable && syncStatus != models.StatusAssigned {
		return nil
	}

	var currentStatus string
	err := tx.QueryRow("SELECT status FROM assets WHERE id = ?", cleanID).Scan(&currentStatus)
	if err != nil {
		return nil
	}
	if currentStatus == syncStatus {
		return nil
	}

	if _, err := tx.Exec("UPDATE assets SET status = ? WHERE id = ?", syncStatus, cleanID); err != nil {
		return err
	}

	histID := "his-" + uuid.New().String()[:8]
	notes := fmt.Sprintf("Orden %s: cambio de estado %s -> %s", folio, currentStatus, syncStatus)
	_, err = tx.Exec(`
		INSERT INTO asset_history (id, asset_id, action_type, notes, responsiva_status)
		VALUES (?, ?, ?, ?, ?)
	`, histID, cleanID, models.ActionStatusChange, notes, models.ResponsivaNotRequired)
	return err
}

// ListMaintenanceRecords devuelve todas las órdenes de mantenimiento y reparación (o filtradas por asset_id)
func (h *AppHandler) ListMaintenanceRecords(w http.ResponseWriter, r *http.Request) {
	assetID := strings.TrimSpace(r.URL.Query().Get("asset_id"))

	var rows *sql.Rows
	var err error
	if assetID != "" {
		rows, err = h.DB.Query(`
			SELECT `+maintenanceSelectCols+`
			FROM maintenance_records
			WHERE asset_id = ?
			ORDER BY created_at DESC
		`, assetID)
	} else {
		rows, err = h.DB.Query(`
			SELECT ` + maintenanceSelectCols + `
			FROM maintenance_records
			ORDER BY created_at DESC
		`)
	}
	if err != nil {
		ErrorResponse(w, http.StatusInternalServerError, "Error al consultar órdenes de mantenimiento: "+err.Error())
		return
	}
	defer rows.Close()

	list := []models.MaintenanceRecord{}
	for rows.Next() {
		rec, err := scanMaintenanceRecord(rows)
		if err != nil {
			ErrorResponse(w, http.StatusInternalServerError, "Error leyendo órdenes de mantenimiento: "+err.Error())
			return
		}
		list = append(list, rec)
	}
	JSONResponse(w, http.StatusOK, list)
}

// CreateMaintenanceRecord crea una orden de mantenimiento/reparación con folio secuencial MNT-YYYY-NNNN
func (h *AppHandler) CreateMaintenanceRecord(w http.ResponseWriter, r *http.Request) {
	var req models.MaintenanceRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		ErrorResponse(w, http.StatusBadRequest, "Payload inválido: "+err.Error())
		return
	}

	normalizeMaintenanceReq(&req)
	if req.EquipmentName == "" && req.AssetTag == "" {
		ErrorResponse(w, http.StatusBadRequest, "El nombre del equipo o Asset Tag es obligatorio")
		return
	}
	if req.IssueDescription == "" {
		ErrorResponse(w, http.StatusBadRequest, "La descripción de la falla o servicio es obligatoria")
		return
	}

	var assetIDPtr *string
	if req.AssetID != nil && strings.TrimSpace(*req.AssetID) != "" {
		clean := strings.TrimSpace(*req.AssetID)
		assetIDPtr = &clean
	}

	yearPrefix := fmt.Sprintf("MNT-%d-", time.Now().Year())
	rows, err := h.DB.Query("SELECT folio FROM maintenance_records WHERE folio LIKE ?", yearPrefix+"%")
	maxNum := 0
	if err == nil {
		defer rows.Close()
		for rows.Next() {
			var f string
			if err := rows.Scan(&f); err == nil {
				suffix := strings.TrimPrefix(f, yearPrefix)
				if n, err := strconv.Atoi(suffix); err == nil && n > maxNum {
					maxNum = n
				}
			}
		}
	}

	nextNum := maxNum + 1
	var folio string
	for {
		folio = fmt.Sprintf("%s%04d", yearPrefix, nextNum)
		var exists int
		if err := h.DB.QueryRow("SELECT COUNT(*) FROM maintenance_records WHERE folio = ?", folio).Scan(&exists); err != nil || exists == 0 {
			break
		}
		nextNum++
	}

	newID := "mnt-" + uuid.New().String()[:8]

	tx, err := h.DB.Begin()
	if err != nil {
		ErrorResponse(w, http.StatusInternalServerError, "Error de transacción: "+err.Error())
		return
	}
	defer tx.Rollback()

	_, err = tx.Exec(`
		INSERT INTO maintenance_records (
			id, folio, asset_id, asset_tag, serial_number, equipment_name,
			location, department, reported_by, technician,
			service_type, priority, status, issue_description,
			diagnosis, actions_taken, parts_replaced, cost,
			entry_date, completion_date, notes
		) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
	`, newID, folio, assetIDPtr, req.AssetTag, req.SerialNumber, req.EquipmentName,
		req.Location, req.Department, req.ReportedBy, req.Technician,
		req.ServiceType, req.Priority, req.Status, req.IssueDescription,
		req.Diagnosis, req.ActionsTaken, req.PartsReplaced, req.Cost,
		req.EntryDate, req.CompletionDate, req.Notes)
	if err != nil {
		ErrorResponse(w, http.StatusInternalServerError, "Error al crear orden de mantenimiento: "+err.Error())
		return
	}

	if err := applyAssetStatusSync(tx, assetIDPtr, req.SyncAssetStatus, folio); err != nil {
		ErrorResponse(w, http.StatusInternalServerError, "Error al sincronizar estado del activo: "+err.Error())
		return
	}

	if err := tx.Commit(); err != nil {
		ErrorResponse(w, http.StatusInternalServerError, "Error al confirmar transacción: "+err.Error())
		return
	}

	created, err := scanMaintenanceRecord(h.DB.QueryRow(
		"SELECT "+maintenanceSelectCols+" FROM maintenance_records WHERE id = ?", newID,
	))
	if err != nil {
		ErrorResponse(w, http.StatusInternalServerError, "Error recuperando orden creada: "+err.Error())
		return
	}
	JSONResponse(w, http.StatusCreated, created)
}

// UpdateMaintenanceRecord actualiza una orden existente y sincroniza estado del activo si se solicita
func (h *AppHandler) UpdateMaintenanceRecord(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	var req models.MaintenanceRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		ErrorResponse(w, http.StatusBadRequest, "Payload inválido: "+err.Error())
		return
	}

	normalizeMaintenanceReq(&req)
	if req.EquipmentName == "" && req.AssetTag == "" {
		ErrorResponse(w, http.StatusBadRequest, "El nombre del equipo o Asset Tag es obligatorio")
		return
	}
	if req.IssueDescription == "" {
		ErrorResponse(w, http.StatusBadRequest, "La descripción de la falla o servicio es obligatoria")
		return
	}

	var existingFolio string
	err := h.DB.QueryRow("SELECT folio FROM maintenance_records WHERE id = ?", id).Scan(&existingFolio)
	if err == sql.ErrNoRows {
		ErrorResponse(w, http.StatusNotFound, "Orden de mantenimiento no encontrada")
		return
	} else if err != nil {
		ErrorResponse(w, http.StatusInternalServerError, "Error consultando orden: "+err.Error())
		return
	}

	var assetIDPtr *string
	if req.AssetID != nil && strings.TrimSpace(*req.AssetID) != "" {
		clean := strings.TrimSpace(*req.AssetID)
		assetIDPtr = &clean
	}

	tx, err := h.DB.Begin()
	if err != nil {
		ErrorResponse(w, http.StatusInternalServerError, "Error de transacción: "+err.Error())
		return
	}
	defer tx.Rollback()

	_, err = tx.Exec(`
		UPDATE maintenance_records
		SET asset_id = ?, asset_tag = ?, serial_number = ?, equipment_name = ?,
		    location = ?, department = ?, reported_by = ?, technician = ?,
		    service_type = ?, priority = ?, status = ?, issue_description = ?,
		    diagnosis = ?, actions_taken = ?, parts_replaced = ?, cost = ?,
		    entry_date = ?, completion_date = ?, notes = ?, updated_at = CURRENT_TIMESTAMP
		WHERE id = ?
	`, assetIDPtr, req.AssetTag, req.SerialNumber, req.EquipmentName,
		req.Location, req.Department, req.ReportedBy, req.Technician,
		req.ServiceType, req.Priority, req.Status, req.IssueDescription,
		req.Diagnosis, req.ActionsTaken, req.PartsReplaced, req.Cost,
		req.EntryDate, req.CompletionDate, req.Notes, id)
	if err != nil {
		ErrorResponse(w, http.StatusInternalServerError, "Error al actualizar orden de mantenimiento: "+err.Error())
		return
	}

	if err := applyAssetStatusSync(tx, assetIDPtr, req.SyncAssetStatus, existingFolio); err != nil {
		ErrorResponse(w, http.StatusInternalServerError, "Error al sincronizar estado del activo: "+err.Error())
		return
	}

	if err := tx.Commit(); err != nil {
		ErrorResponse(w, http.StatusInternalServerError, "Error confirmando actualización: "+err.Error())
		return
	}

	updated, err := scanMaintenanceRecord(h.DB.QueryRow(
		"SELECT "+maintenanceSelectCols+" FROM maintenance_records WHERE id = ?", id,
	))
	if err != nil {
		ErrorResponse(w, http.StatusInternalServerError, "Error recuperando orden actualizada: "+err.Error())
		return
	}
	JSONResponse(w, http.StatusOK, updated)
}

// DeleteMaintenanceRecord elimina una orden de mantenimiento
func (h *AppHandler) DeleteMaintenanceRecord(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	res, err := h.DB.Exec("DELETE FROM maintenance_records WHERE id = ?", id)
	if err != nil {
		ErrorResponse(w, http.StatusInternalServerError, "Error al eliminar orden de mantenimiento: "+err.Error())
		return
	}
	if rows, _ := res.RowsAffected(); rows == 0 {
		ErrorResponse(w, http.StatusNotFound, "Orden de mantenimiento no encontrada")
		return
	}
	JSONResponse(w, http.StatusOK, map[string]string{"message": "Orden de mantenimiento eliminada"})
}
