// Package db gestiona la conexión SQLite3 sin CGO (modernc.org/sqlite), los
// pragmas de bajo consumo y modo WAL para Raspberry Pi, así como las migraciones
// DDL embebidas y datos semilla iniciales.
package db

import (
	"database/sql"
	_ "embed"
	"fmt"
	"log"
	"os"
	"path/filepath"

	"github.com/google/uuid"
	_ "modernc.org/sqlite"

	"opti-itam/internal/auth"
)

//go:embed schema.sql
var schemaSQL string

//go:embed seed.sql
var seedSQL string

// InitDB inicializa la base de datos SQLite con configuraciones estrictas para bajo consumo
func InitDB(dbPath string) (*sql.DB, error) {
	// Asegurar que el directorio de datos existe
	dir := filepath.Dir(dbPath)
	if err := os.MkdirAll(dir, 0755); err != nil {
		return nil, fmt.Errorf("error al crear directorio para DB: %w", err)
	}

	// Abrir conexión SQLite con el driver modernc.org/sqlite (sin CGO)
	db, err := sql.Open("sqlite", dbPath)
	if err != nil {
		return nil, fmt.Errorf("error al abrir SQLite: %w", err)
	}

	// Configurar límite de conexiones para bajo consumo de RAM en Raspberry Pi
	db.SetMaxOpenConns(5)
	db.SetMaxIdleConns(2)

	// Ejecutar pragmas obligatorios para concurrencia WAL, consistencia y llaves foráneas
	pragmas := []string{
		"PRAGMA journal_mode=WAL;",
		"PRAGMA synchronous=NORMAL;",
		"PRAGMA foreign_keys=ON;",
		"PRAGMA busy_timeout=5000;",
		"PRAGMA cache_size=-2000;", // ~2MB de caché de páginas
	}

	for _, pragma := range pragmas {
		if _, err := db.Exec(pragma); err != nil {
			return nil, fmt.Errorf("fallo al aplicar %s: %w", pragma, err)
		}
	}

	// Ejecutar migraciones DDL (schema.sql)
	if err := runMigrations(db); err != nil {
		return nil, fmt.Errorf("error ejecutando migraciones DDL: %w", err)
	}

	// Verificar si la base de datos está vacía para sembrar datos de prueba
	var userCount int
	err = db.QueryRow("SELECT COUNT(*) FROM users").Scan(&userCount)
	if err == nil && userCount == 0 {
		log.Println("[ITAM-DB] Base de datos vacía detectada. Aplicando seed.sql inicial...")
		if err := runSeed(db); err != nil {
			log.Printf("[ITAM-DB] Advertencia al aplicar seed.sql: %v", err)
		} else {
			log.Println("[ITAM-DB] Datos semilla cargados exitosamente.")
		}
	}

	log.Printf("[ITAM-DB] SQLite inicializada exitosamente en modo WAL: %s", dbPath)
	return db, nil
}

func runMigrations(db *sql.DB) error {
	if _, err := db.Exec(schemaSQL); err != nil {
		return err
	}

	// Migraciones incrementales seguras para bases de datos existentes
	alters := []string{
		"ALTER TABLE audit_campaigns ADD COLUMN target_type TEXT NOT NULL DEFAULT 'LOCATION';",
		"ALTER TABLE audit_campaigns ADD COLUMN target_id TEXT NULLABLE;",
		"ALTER TABLE audit_campaigns ADD COLUMN target_name TEXT NOT NULL DEFAULT '';",
		"ALTER TABLE audit_campaigns ADD COLUMN total_expected INTEGER NOT NULL DEFAULT 0;",
		"ALTER TABLE audit_campaigns ADD COLUMN total_scanned INTEGER NOT NULL DEFAULT 0;",
		"ALTER TABLE audit_campaigns ADD COLUMN total_matches INTEGER NOT NULL DEFAULT 0;",
		"ALTER TABLE audit_campaigns ADD COLUMN total_discrepancies INTEGER NOT NULL DEFAULT 0;",
		"ALTER TABLE audit_campaigns ADD COLUMN total_missing INTEGER NOT NULL DEFAULT 0;",
		"ALTER TABLE audit_campaigns ADD COLUMN notes TEXT NULLABLE;",
		"ALTER TABLE audit_scans ADD COLUMN notes TEXT NULLABLE;",
		"ALTER TABLE users ADD COLUMN position TEXT NOT NULL DEFAULT '';",
		`UPDATE assets
		 SET department = (SELECT department FROM users WHERE users.id = assets.assigned_to_user_id)
		 WHERE assigned_to_user_id IS NOT NULL AND assigned_to_user_id != ''
		   AND EXISTS (SELECT 1 FROM users WHERE users.id = assets.assigned_to_user_id AND users.department != '');`,
		`UPDATE assets SET category = 'CAMARA' WHERE UPPER(category) = 'GOPRO';`,
		"ALTER TABLE consumables ADD COLUMN ideal_stock INTEGER NOT NULL DEFAULT 4;",
		"ALTER TABLE consumables ADD COLUMN unit_cost REAL NOT NULL DEFAULT 0;",
		"ALTER TABLE consumables ADD COLUMN page_yield INTEGER NOT NULL DEFAULT 0;",
		"ALTER TABLE assets ADD COLUMN ip_address TEXT NOT NULL DEFAULT '';",
		"ALTER TABLE assets ADD COLUMN mac_address TEXT NOT NULL DEFAULT '';",
		"UPDATE assets SET category = 'PC' WHERE UPPER(category) = 'WORKSTATION';",
		"ALTER TABLE assets ADD COLUMN assigned_to_workstation_id TEXT NULLABLE REFERENCES workstations(id) ON DELETE SET NULL;",
		"CREATE INDEX IF NOT EXISTS idx_assets_assigned_workstation ON assets(assigned_to_workstation_id);",
		"ALTER TABLE assets ADD COLUMN invoice_number TEXT NOT NULL DEFAULT '';",
		"ALTER TABLE assets ADD COLUMN invoice_url TEXT NOT NULL DEFAULT '';",
		"ALTER TABLE assets ADD COLUMN invoice_file_url TEXT NOT NULL DEFAULT '';",
		"ALTER TABLE assets ADD COLUMN invoice_date TEXT NOT NULL DEFAULT '';",
		"ALTER TABLE assets ADD COLUMN invoice_vendor TEXT NOT NULL DEFAULT '';",
		"ALTER TABLE assets ADD COLUMN invoice_amount REAL NOT NULL DEFAULT 0;",
		"ALTER TABLE assets ADD COLUMN invoice_currency TEXT NOT NULL DEFAULT 'MXN';",
		"ALTER TABLE assets ADD COLUMN invoice_notes TEXT NOT NULL DEFAULT '';",
		"ALTER TABLE assets ADD COLUMN icon_url TEXT NOT NULL DEFAULT '';",
	}
	for _, alter := range alters {
		_, _ = db.Exec(alter)
	}

	if err := seedDefaultAdmin(db); err != nil {
		return fmt.Errorf("error inicializando cuenta admin: %w", err)
	}

	return nil
}

func seedDefaultAdmin(db *sql.DB) error {
	var count int
	if err := db.QueryRow("SELECT COUNT(*) FROM auth_accounts").Scan(&count); err != nil {
		return err
	}
	if count > 0 {
		return nil
	}

	defaultPass := os.Getenv("ITAM_ADMIN_PASSWORD")
	if defaultPass == "" {
		defaultPass = "OptiAdmin2026!"
	}
	hash, err := auth.HashPassword(defaultPass)
	if err != nil {
		return err
	}

	allViews := `["dashboard","assets","users","workstations","departments","consumables","maintenance","audits","discrepancies","alerts","documents","finance","accounts"]`
	_, err = db.Exec(`
		INSERT INTO auth_accounts (id, username, full_name, password_hash, role, allowed_views, can_create, can_edit, can_delete, department_scope, location_scope, active)
		VALUES (?, 'admin', 'Administrador TI', ?, 'ADMIN', ?, 1, 1, 1, '', '', 1)
	`, "acc-"+uuid.New().String()[:8], hash, allViews)
	if err != nil {
		return err
	}
	log.Println("[ITAM-AUTH] Cuenta inicial creada: usuario 'admin' (rol ADMIN).")
	return nil
}

func runSeed(db *sql.DB) error {
	_, err := db.Exec(seedSQL)
	return err
}
