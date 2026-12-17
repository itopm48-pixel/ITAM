import React, { useState, useEffect } from 'react';
import { Sidebar, NavView } from './components/Sidebar';
import { Header } from './components/Header';
import { DashboardView } from './views/DashboardView';
import { AssetsView } from './views/AssetsView';
import { UsersDiagramView } from './views/UsersDiagramView';
import { WorkstationsView } from './views/WorkstationsView';
import { DepartmentsView } from './views/DepartmentsView';
import { AuditsView } from './views/AuditsView';
import { DiscrepanciesView } from './views/DiscrepanciesView';
import { AlertsView } from './views/AlertsView';
import { DocumentsView } from './views/DocumentsView';
import { ConsumablesView } from './views/ConsumablesView';
import { MaintenanceView } from './views/MaintenanceView';
import { FinanceView } from './views/FinanceView';
import { AccountsView } from './views/AccountsView';
import { LoginView } from './views/LoginView';
import { ScannerModal } from './components/ScannerModal';
import { api } from './api';
import {
  Asset,
  AssetNavigationFilters,
  AuditCampaign,
  AuthAccount,
  NavigationOptions,
  User,
} from './types';

const VIEW_TO_PATH: Record<NavView, string> = {
  dashboard: '/',
  assets: '/inventario',
  users: '/colaboradores',
  workstations: '/workstations',
  departments: '/departamentos',
  consumables: '/consumibles',
  maintenance: '/mantenimiento',
  finance: '/finanzas',
  audits: '/auditorias',
  discrepancies: '/discrepancias',
  alerts: '/alertas',
  documents: '/responsivas',
  accounts: '/accesos',
};

const PATH_TO_VIEW: Record<string, NavView> = {
  '/': 'dashboard',
  '/inventario': 'assets',
  '/colaboradores': 'users',
  '/workstations': 'workstations',
  '/departamentos': 'departments',
  '/consumibles': 'consumables',
  '/mantenimiento': 'maintenance',
  '/finanzas': 'finance',
  '/auditorias': 'audits',
  '/discrepancias': 'discrepancies',
  '/alertas': 'alerts',
  '/responsivas': 'documents',
  '/accesos': 'accounts',
};

const getViewFromPath = (pathname: string): NavView => {
  const normalized = pathname.replace(/\/+$/, '') || '/';
  if (PATH_TO_VIEW[normalized]) return PATH_TO_VIEW[normalized];
  const firstSegment = '/' + normalized.split('/').filter(Boolean)[0];
  return PATH_TO_VIEW[firstSegment] ?? 'dashboard';
};

const canAccessView = (account: AuthAccount | null, view: NavView): boolean => {
  if (!account) return false;
  if (account.role === 'ADMIN') return true;
  if (view === 'accounts') return false;
  return account.allowed_views.includes(view);
};

export const App: React.FC = () => {
  const [authAccount, setAuthAccount] = useState<AuthAccount | null>(null);
  const [authChecking, setAuthChecking] = useState(true);

  const [currentView, setCurrentView] = useState<NavView>(() =>
    getViewFromPath(window.location.pathname)
  );
  const [scannerOpen, setScannerOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [maintenancePrefillAsset, setMaintenancePrefillAsset] = useState<Asset | null>(null);
  const [assetNavFilters, setAssetNavFilters] = useState<AssetNavigationFilters | null>(null);
  const [selectedUserIdNav, setSelectedUserIdNav] = useState<string | null>(null);
  const [selectedWorkstationIdNav, setSelectedWorkstationIdNav] = useState<string | null>(null);
  const [selectedDeptNav, setSelectedDeptNav] = useState<string | null>(null);
  const [navNonce, setNavNonce] = useState(0);

  const navigateTo = (view: NavView, opts?: NavigationOptions) => {
    setCurrentView(view);
    setNavNonce((n) => n + 1);

    let targetPath = VIEW_TO_PATH[view] || '/';
    if (view === 'assets') {
      setAssetNavFilters(opts?.assetFilters ?? null);
    } else if (view === 'users') {
      const uid = opts?.userId ?? null;
      setSelectedUserIdNav(uid);
      targetPath = uid ? `/colaboradores/${encodeURIComponent(uid)}` : '/colaboradores';
    } else if (view === 'workstations') {
      const wid = opts?.workstationId ?? null;
      setSelectedWorkstationIdNav(wid);
      targetPath = wid ? `/workstations/${encodeURIComponent(wid)}` : '/workstations';
    } else if (view === 'departments') {
      const dname = opts?.departmentName ?? null;
      setSelectedDeptNav(dname);
      targetPath = dname ? `/departamentos/${encodeURIComponent(dname)}` : '/departamentos';
    }

    if (window.location.pathname !== targetPath) {
      window.history.pushState({ view, opts }, '', targetPath);
    }
  };

  useEffect(() => {
    let mounted = true;
    api
      .getMe()
      .then((res) => {
        if (mounted) setAuthAccount(res.account);
      })
      .catch(() => {
        if (mounted) setAuthAccount(null);
      })
      .finally(() => {
        if (mounted) setAuthChecking(false);
      });

    const handleUnauthorized = () => {
      setAuthAccount(null);
    };
    window.addEventListener('opti:unauthorized', handleUnauthorized);
    return () => {
      mounted = false;
      window.removeEventListener('opti:unauthorized', handleUnauthorized);
    };
  }, []);

  useEffect(() => {
    const handlePopState = () => {
      setCurrentView(getViewFromPath(window.location.pathname));
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Redirigir si el usuario no tiene acceso a la vista actual
  useEffect(() => {
    if (!authAccount) return;
    if (!canAccessView(authAccount, currentView)) {
      const fallback = (authAccount.allowed_views.find((v) => v !== 'accounts') as NavView) || 'dashboard';
      navigateTo(fallback);
    }
  }, [authAccount, currentView]);

  // Datos globales compartidos
  const [campaigns, setCampaigns] = useState<AuditCampaign[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [discrepanciesCount, setDiscrepanciesCount] = useState(0);
  const [alertsCount, setAlertsCount] = useState(0);
  const [pendingResponsivasCount, setPendingResponsivasCount] = useState(0);

  useEffect(() => {
    if (!authAccount) return;
    loadGlobalBadges();
  }, [currentView, authAccount]);

  const loadGlobalBadges = async () => {
    try {
      const [stats, alerts, allCampaigns, allUsers] = await Promise.all([
        api.getStats().catch(() => null),
        api.getAlerts().catch(() => []),
        api.getCampaigns().catch(() => []),
        api.getUsers({ active: true }).catch(() => []),
      ]);

      if (stats) {
        setDiscrepanciesCount(stats.active_discrepancies);
        setPendingResponsivasCount(stats.pending_responsivas);
      }
      setAlertsCount(alerts.length);
      setCampaigns(allCampaigns);
      setUsers(allUsers);
    } catch (err) {
      console.error('Error cargando datos globales:', err);
    }
  };

  const handleLogout = async () => {
    try {
      await api.logout();
    } catch {
      // Ignorar error de red al cerrar sesión
    }
    setAuthAccount(null);
  };

  const getHeaderInfo = () => {
    switch (currentView) {
      case 'dashboard':
        return {
          title: 'Panel de Control',
          subtitle: 'Resumen de inventario, sedes en San Juan del Río y movimientos recientes',
        };
      case 'assets':
        return {
          title: 'Inventario de Hardware',
          subtitle: 'Altas, edición, etiquetas Brother y trazabilidad por número de serie',
        };
      case 'users':
        return {
          title: 'Colaboradores y Custodia',
          subtitle: 'Equipos asignados, diagramas jerárquicos y cartas responsivas',
        };
      case 'workstations':
        return {
          title: 'Workstations y Estaciones de Trabajo',
          subtitle: 'Estaciones con cuenta vinculada, tipo de enrolamiento, equipos conectados y diagrama',
        };
      case 'departments':
        return {
          title: 'Departamentos, Bodegas y Sites',
          subtitle: 'Asignación de infraestructura por área/bodega y diagramas separados por colaborador',
        };
      case 'consumables':
        return {
          title: 'Tóners, Cartuchos y Consumibles',
          subtitle: 'Control de stock, entradas, salidas hacia impresoras y alertas de reposición',
        };
      case 'maintenance':
        return {
          title: 'Mantenimiento y Reparaciones',
          subtitle: 'Registro de órdenes de servicio técnico preventivo/correctivo y formato imprimible',
        };
      case 'finance':
        return {
          title: 'Finanzas y Facturación',
          subtitle: 'Inventario de activos y vinculación de facturas',
        };
      case 'audits':
        return {
          title: 'Campañas e Historial de Auditorías',
          subtitle: 'Registro formal de auditorías físicas por colaborador y por sede',
        };
      case 'discrepancies':
        return {
          title: 'Centro de Resolución de Discrepancias',
          subtitle: 'Conciliación en 1 clic de diferencias entre el inventario físico y lógico',
        };
      case 'alerts':
        return {
          title: 'Centro de Alertas Preventivas',
          subtitle: 'Garantías por vencer, custodias pendientes y falta de auditoría',
        };
      case 'documents':
        return {
          title: 'Gestor Documental de Responsivas',
          subtitle: 'Control de firmas y actas de entrega-recepción de hardware',
        };
      case 'accounts':
        return {
          title: 'Accesos y Cuentas del Sistema',
          subtitle: 'Administración de usuarios, roles y permisos por departamento',
        };
    }
  };

  if (authChecking) {
    return (
      <div className="min-h-screen bg-[#F6F7FB] flex items-center justify-center">
        <div className="flex items-center gap-3 bg-white px-5 py-3.5 rounded-2xl border border-[#E6E8F0] shadow-xs text-xs font-semibold text-slate-600">
          <span className="w-3 h-3 rounded-full border-2 border-[#5B4FE9] border-t-transparent animate-spin" />
          <span>Verificando sesión...</span>
        </div>
      </div>
    );
  }

  if (!authAccount) {
    return (
      <LoginView
        onLoginSuccess={(acc) => {
          setAuthAccount(acc);
          if (!canAccessView(acc, currentView)) {
            const firstView = (acc.allowed_views.find((v) => v !== 'accounts') as NavView) || 'dashboard';
            navigateTo(firstView);
          }
        }}
      />
    );
  }

  const headerInfo = getHeaderInfo();
  const canScan =
    authAccount.role === 'ADMIN' ||
    ((authAccount.allowed_views.includes('audits') || authAccount.allowed_views.includes('assets')) &&
      (authAccount.can_create || authAccount.can_edit));

  return (
    <div className="min-h-screen bg-[#F6F7FB] flex text-slate-800">
      {/* Barra Lateral Izquierda Fija */}
      <Sidebar
        currentView={currentView}
        onNavigate={navigateTo}
        discrepanciesCount={discrepanciesCount}
        alertsCount={alertsCount}
        pendingResponsivasCount={pendingResponsivasCount}
        mobileOpen={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
        accountRole={authAccount.role}
        allowedViews={authAccount.allowed_views}
      />

      {/* Contenedor Principal (con margen izquierdo en desktop para respetar el sidebar fijo) */}
      <div className="flex-1 lg:ml-64 flex flex-col min-w-0">
        {/* Barra Superior Fija */}
        <Header
          title={headerInfo.title}
          subtitle={headerInfo.subtitle}
          onOpenScanner={() => setScannerOpen(true)}
          onOpenMobileMenu={() => setMobileNavOpen(true)}
          account={authAccount}
          canScan={canScan}
          onLogout={handleLogout}
        />

        {/* Vista Actual */}
        <main className="flex-1 overflow-y-auto">
          {currentView === 'dashboard' && (
            <DashboardView
              onNavigate={navigateTo}
              onOpenScanner={() => setScannerOpen(true)}
              userName={authAccount.full_name || authAccount.username}
            />
          )}
          {currentView === 'assets' && (
            <AssetsView
              initialFilters={assetNavFilters}
              filterNonce={navNonce}
              onNavigate={navigateTo}
              onOpenMaintenance={(asset) => {
                setMaintenancePrefillAsset(asset);
                navigateTo('maintenance');
              }}
            />
          )}
          {currentView === 'users' && (
            <UsersDiagramView
              initialUserId={selectedUserIdNav}
              navNonce={navNonce}
              onOpenAsset={(asset) => navigateTo('assets', { assetFilters: { assetId: asset.id } })}
              onOpenMaintenance={(asset) => {
                setMaintenancePrefillAsset(asset);
                navigateTo('maintenance');
              }}
            />
          )}
          {currentView === 'workstations' && (
            <WorkstationsView
              initialWorkstationId={selectedWorkstationIdNav}
              navNonce={navNonce}
              onOpenAsset={(asset) => navigateTo('assets', { assetFilters: { assetId: asset.id } })}
              onOpenMaintenance={(asset) => {
                setMaintenancePrefillAsset(asset);
                navigateTo('maintenance');
              }}
            />
          )}
          {currentView === 'departments' && (
            <DepartmentsView
              initialDepartment={selectedDeptNav}
              navNonce={navNonce}
              onNavigate={navigateTo}
              onOpenAsset={(asset) => navigateTo('assets', { assetFilters: { assetId: asset.id } })}
              onOpenMaintenance={(asset) => {
                setMaintenancePrefillAsset(asset);
                navigateTo('maintenance');
              }}
            />
          )}
          {currentView === 'consumables' && <ConsumablesView />}
          {currentView === 'maintenance' && (
            <MaintenanceView
              prefillAsset={maintenancePrefillAsset}
              onPrefillConsumed={() => setMaintenancePrefillAsset(null)}
            />
          )}
          {currentView === 'finance' && <FinanceView account={authAccount} />}
          {currentView === 'audits' && <AuditsView />}
          {currentView === 'discrepancies' && (
            <DiscrepanciesView
              onDiscrepancyResolved={loadGlobalBadges}
              onNavigate={navigateTo}
            />
          )}
          {currentView === 'alerts' && <AlertsView onNavigate={navigateTo} />}
          {currentView === 'documents' && <DocumentsView />}
          {currentView === 'accounts' && authAccount.role === 'ADMIN' && (
            <AccountsView currentAccount={authAccount} />
          )}
        </main>
      </div>

      {/* Modal de Escáner Global QR / Cámara */}
      {scannerOpen && (
        <ScannerModal
          campaigns={campaigns}
          users={users}
          onClose={() => setScannerOpen(false)}
          onScanCompleted={() => {
            loadGlobalBadges();
          }}
        />
      )}
    </div>
  );
};
export default App;
