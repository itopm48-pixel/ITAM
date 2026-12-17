package main

import (
	"flag"
	"fmt"
	"io"
	"log"
	"net/http"
	"net/http/httputil"
	"net/url"
	"os"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"
	"github.com/go-chi/cors"

	"opti-itam/internal/db"
	"opti-itam/internal/handlers"
	"opti-itam/web"
)

func main() {
	remoteFlag := flag.String("remote", os.Getenv("REMOTE_SERVER"), "URL del servidor remoto (ej. http://192.168.16.132:8080)")
	portFlag := flag.String("port", "", "Puerto HTTP local")
	flag.Parse()

	port := *portFlag
	if port == "" {
		port = os.Getenv("PORT")
	}
	if port == "" {
		port = "8080"
	}

	remoteServer := strings.TrimRight(strings.TrimSpace(*remoteFlag), "/")

	r := chi.NewRouter()

	// Middlewares esenciales
	r.Use(middleware.RequestID)
	r.Use(middleware.RealIP)
	r.Use(middleware.Logger)
	r.Use(middleware.Recoverer)
	r.Use(middleware.Timeout(60 * time.Second))

	// Configuración de CORS
	r.Use(cors.Handler(cors.Options{
		AllowedOrigins:   []string{"*"},
		AllowedMethods:   []string{"GET", "POST", "PUT", "DELETE", "OPTIONS"},
		AllowedHeaders:   []string{"Accept", "Authorization", "Content-Type", "X-CSRF-Token", "Cookie"},
		ExposedHeaders:   []string{"Link"},
		AllowCredentials: true,
		MaxAge:           300,
	}))

	if remoteServer != "" {
		targetURL, err := url.Parse(remoteServer)
		if err != nil {
			log.Fatalf("[ITAM-FATAL] URL remota inválida (%s): %v", remoteServer, err)
		}

		log.Printf("[ITAM] Iniciando Opti ITAM en MODO SATÉLITE (Puerto :%s -> DB Remota: %s)", port, remoteServer)
		log.Printf("[ITAM] Impresión Brother PT-D410 habilitada localmente en este equipo.")

		proxy := httputil.NewSingleHostReverseProxy(targetURL)
		appHandler := &handlers.AppHandler{RemoteURL: remoteServer}

		r.Route("/api", func(api chi.Router) {
			api.Post("/assets/{id}/print-brother", appHandler.PrintAssetLabelBrother)
			api.Handle("/*", proxy)
		})
	} else {
		dbPath := os.Getenv("DB_PATH")
		if dbPath == "" {
			dbPath = "./data/opti.db"
		}

		uploadsDir := os.Getenv("UPLOADS_DIR")
		if uploadsDir == "" {
			uploadsDir = "./data/uploads"
		}

		log.Printf("[ITAM] Iniciando Opti ITAM Server en puerto %s...", port)
		log.Printf("[ITAM] Ruta de base de datos SQLite: %s", dbPath)
		log.Printf("[ITAM] Ruta de almacenamiento de archivos: %s", uploadsDir)

		// Inicializar SQLite con PRAGMA WAL, foreign keys y migraciones
		database, err := db.InitDB(dbPath)
		if err != nil {
			log.Fatalf("[ITAM-FATAL] Error crítico al inicializar base de datos: %v", err)
		}
		defer database.Close()

		// Crear manejador de endpoints
		appHandler := handlers.NewAppHandler(database, uploadsDir)

		// Rutas de API REST
		r.Route("/api", func(api chi.Router) {
		// Health check y estado del sistema (público)
		api.Get("/health", func(w http.ResponseWriter, r *http.Request) {
			handlers.JSONResponse(w, http.StatusOK, map[string]interface{}{
				"status":    "healthy",
				"system":    "Opti ITAM (Raspberry Pi ARM64)",
				"database":  "SQLite3 WAL",
				"timestamp": time.Now().UTC().Format(time.RFC3339),
				"version":   "1.0.0",
			})
		})

		// Rutas públicas de autenticación
		api.Route("/auth", func(authRouter chi.Router) {
			authRouter.Post("/login", appHandler.Login)
			authRouter.Post("/logout", appHandler.Logout)
			authRouter.Get("/me", appHandler.Me)
		})

		// Rutas protegidas por sesión y control de permisos (RBAC)
		api.Group(func(priv chi.Router) {
			priv.Use(appHandler.RequireAuth)
			priv.Use(appHandler.RequirePermission)

			priv.Post("/auth/change-password", appHandler.ChangePassword)

			// Gestión de cuentas de acceso (solo ADMIN)
			priv.Route("/auth/accounts", func(acc chi.Router) {
				acc.Use(appHandler.RequireAdmin)
				acc.Get("/", appHandler.ListAuthAccounts)
				acc.Post("/", appHandler.CreateAuthAccount)
				acc.Put("/{id}", appHandler.UpdateAuthAccount)
				acc.Delete("/{id}", appHandler.DeleteAuthAccount)
			})

		// Dashboard KPIs y Centro de Alertas
		priv.Get("/stats", appHandler.GetStats)
		priv.Get("/alerts", appHandler.GetAlerts)
		priv.Get("/departments", appHandler.ListDepartments)
		priv.Post("/departments", appHandler.CreateDepartment)
		priv.Get("/departments/summary", appHandler.ListDepartmentSummaries)
		priv.Get("/departments/{name}/diagram", appHandler.GetDepartmentDiagram)
		priv.Delete("/departments/{name}", appHandler.DeleteDepartment)

		// Gestión de Usuarios
		priv.Route("/users", func(u chi.Router) {
			u.Get("/", appHandler.ListUsers)
			u.Post("/", appHandler.CreateUser)
			u.Get("/{id}", appHandler.GetUser)
			u.Put("/{id}", appHandler.UpdateUser)
			u.Delete("/{id}", appHandler.DeleteUser)
			u.Get("/{id}/diagram", appHandler.GetUserDiagram)
			u.Get("/{id}/responsiva-data", appHandler.GetResponsivaData)
		})

		// Gestión de Activos (Assets)
		priv.Route("/assets", func(a chi.Router) {
			a.Get("/", appHandler.ListAssets)
			a.Get("/next-tag", appHandler.GetNextAssetTag)
			a.Post("/", appHandler.CreateAsset)
			a.Get("/{id}", appHandler.GetAsset)
			a.Put("/{id}", appHandler.UpdateAsset)
			a.Delete("/{id}", appHandler.DeleteAsset)
			a.Put("/{id}/invoice", appHandler.UpdateAssetInvoice)
			a.Post("/{id}/invoice-file", appHandler.UploadAssetInvoiceFile)
			a.Get("/invoice-file/{filename}", appHandler.ServeAssetInvoiceFile)
			a.Post("/{id}/icon", appHandler.UploadAssetIcon)
			a.Get("/icon-file/{filename}", appHandler.ServeAssetIconFile)
			a.Get("/{id}/history", appHandler.GetAssetHistory)
			a.Get("/tag/{tag}", appHandler.GetAssetByTag)

			// Acciones de ciclo de vida
			a.Post("/assign", appHandler.AssignAsset)
			a.Post("/assign-department", appHandler.AssignAssetToDepartment)
			a.Post("/unassign", appHandler.UnassignAsset)
			a.Post("/swap", appHandler.SwapAsset)
			a.Post("/{id}/print-brother", appHandler.PrintAssetLabelBrother)
		})

		// Responsivas y Carga de Documentos
		priv.Route("/responsivas", func(resp chi.Router) {
			resp.Post("/upload", appHandler.UploadSignedResponsiva)
			resp.Get("/file/{filename}", appHandler.ServeResponsivaFile)
			resp.Get("/pending", appHandler.ListPendingResponsivas)
		})

		// Centro de Discrepancias
		priv.Route("/discrepancies", func(disc chi.Router) {
			disc.Get("/", appHandler.ListAllDiscrepancies)
			disc.Post("/{id}/resolve", appHandler.ResolveDiscrepancy)
		})

		// Campañas de Auditoría y Conciliación Físico vs. Lógico
		priv.Route("/audits", func(aud chi.Router) {
			aud.Get("/campaigns", appHandler.ListCampaigns)
			aud.Post("/campaigns", appHandler.CreateCampaign)
			aud.Get("/campaigns/{id}", appHandler.GetCampaign)
			aud.Post("/campaigns/{id}/close", appHandler.CloseCampaign)
			aud.Post("/campaigns/{id}/scan", appHandler.ScanAsset)
			aud.Get("/campaigns/{id}/discrepancies", appHandler.ListDiscrepancies)
			aud.Get("/discrepancies", appHandler.ListAllDiscrepancies)
			aud.Post("/discrepancies/{id}/resolve", appHandler.ResolveDiscrepancy)

			// Auditoría Dirigida por Persona o Sede/Site
			aud.Get("/target-assets", appHandler.GetTargetExpectedAssets)
			aud.Post("/target-scan", appHandler.ScanTargetAsset)
			aud.Post("/target-finish", appHandler.FinishTargetAudit)
			aud.Post("/target-reconcile", appHandler.ReconcileTargetAsset)
		})

		// Consumibles de Impresoras (Tóners, Cartuchos, Cintas)
		priv.Route("/consumables", func(c chi.Router) {
			c.Get("/", appHandler.ListConsumables)
			c.Post("/", appHandler.CreateConsumable)
			c.Get("/movements", appHandler.ListConsumableMovements)
			c.Put("/{id}", appHandler.UpdateConsumable)
			c.Delete("/{id}", appHandler.DeleteConsumable)
			c.Post("/{id}/move", appHandler.MoveConsumable)
		})

		// Mantenimiento y Reparaciones de TI
		priv.Route("/maintenance", func(m chi.Router) {
			m.Get("/", appHandler.ListMaintenanceRecords)
			m.Post("/", appHandler.CreateMaintenanceRecord)
			m.Put("/{id}", appHandler.UpdateMaintenanceRecord)
			m.Delete("/{id}", appHandler.DeleteMaintenanceRecord)
		})

		// Workstations (Estaciones de Trabajo)
		priv.Route("/workstations", func(ws chi.Router) {
			ws.Get("/", appHandler.ListWorkstations)
			ws.Post("/", appHandler.CreateWorkstation)
			ws.Get("/{id}", appHandler.GetWorkstation)
			ws.Put("/{id}", appHandler.UpdateWorkstation)
			ws.Delete("/{id}", appHandler.DeleteWorkstation)
			ws.Get("/{id}/diagram", appHandler.GetWorkstationDiagram)
			ws.Post("/{id}/assign", appHandler.AssignAssetToWorkstation)
			ws.Post("/{id}/unassign", appHandler.UnassignAssetFromWorkstation)
		})
		}) // fin priv group
	})
	}

	// Servir frontend compilado estático embebido (SPA)
	distFS, err := web.GetFileSystem()
	if err != nil {
		log.Printf("[ITAM-WARN] Error al obtener filesystem embebido: %v", err)
	}

	fileServer := http.FileServer(http.FS(distFS))

	// Handler SPA para enrutamiento del lado del cliente
	r.Get("/*", func(w http.ResponseWriter, req *http.Request) {
		path := strings.TrimPrefix(req.URL.Path, "/")
		if path == "" {
			path = "index.html"
		}

		// Comprobar si el archivo solicitado existe en el filesystem estático
		f, err := distFS.Open(path)
		if err == nil {
			f.Close()
			fileServer.ServeHTTP(w, req)
			return
		}

		// Si el archivo no existe y no es API, servir index.html (fallback SPA)
		indexFile, err := distFS.Open("index.html")
		if err != nil {
			http.NotFound(w, req)
			return
		}
		defer indexFile.Close()

		w.Header().Set("Content-Type", "text/html; charset=utf-8")
		io.Copy(w, indexFile)
	})

	serverAddr := fmt.Sprintf(":%s", port)
	log.Printf("[ITAM-READY] Servidor web listo y escuchando en http://0.0.0.0%s", serverAddr)
	if err := http.ListenAndServe(serverAddr, r); err != nil {
		log.Fatalf("[ITAM-FATAL] Fallo al iniciar servidor HTTP: %v", err)
	}
}
