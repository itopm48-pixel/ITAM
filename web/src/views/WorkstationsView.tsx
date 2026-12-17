import React, { useEffect, useMemo, useState } from 'react';
import {
  ReactFlow,
  Controls,
  Background,
  Node,
  Edge,
  Handle,
  Position,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import {
  DesktopTower,
  UserCircle,
  ShieldCheck,
  Laptop,
  Monitor,
  PlugCharging,
  Package,
  Printer,
  ArrowsClockwise,
  Plus,
  MagnifyingGlass,
  ArrowLeft,
  PencilSimple,
  Trash,
  Eye,
  CaretRight,
  CaretDown,
  CaretLeft,
  Rows,
  ArrowsDownUp,
  X,
  CheckCircle,
  WarningCircle,
  LinkBreak,
  GitBranch,
  ListBullets,
  Wrench,
  Barcode,
} from '@phosphor-icons/react';
import { api } from '../api';
import {
  Asset,
  Department,
  LocationType,
  Workstation,
  WorkstationDiagramResponse,
} from '../types';
import { HardwareIcon, BrandTag } from '../components/HardwareIcon';
import { CopyButton } from '../components/CopyButton';
import { AssetFormModal } from '../components/AssetFormModal';
import { BarcodeStickerModal } from '../components/BarcodeStickerModal';

const ENROLLMENT_OPTIONS = [
  'Intune / Autopilot',
  'Active Directory (Local)',
  'Entra ID Joined',
  'Cuenta Local / Standalone',
  'Kiosk / Piso Producción',
  'Linux / Thin Client',
];

// ============================================================================
// NODOS REACT FLOW PARA WORKSTATION Y EQUIPOS
// ============================================================================
const WorkstationRootNode = ({ data }: { data: any }) => (
  <div className="bg-white border-2 border-[#5B4FE9] rounded-2xl shadow-lg px-5 py-4 min-w-[260px]">
    <Handle type="source" position={Position.Bottom} className="w-3 h-3 !bg-[#5B4FE9]" />
    <div className="flex items-center gap-3">
      <div className="w-11 h-11 rounded-xl bg-[#F3F2FF] border border-[#E4E2F8] flex items-center justify-center text-[#5B4FE9] shrink-0">
        <DesktopTower weight="duotone" className="w-6 h-6" />
      </div>
      <div className="min-w-0">
        <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#4F46E5] bg-[#F3F2FF] px-2 py-0.5 rounded-md border border-[#E4E2F8]">
          {data.code}
        </span>
        <div className="font-display font-bold text-slate-900 text-sm truncate mt-1">
          {data.name}
        </div>
        <div className="text-[11px] text-slate-500">
          {data.department || 'Sin depto'} • <strong className="text-sky-700">{data.location}</strong>
        </div>
      </div>
    </div>
    <div className="mt-3 pt-2.5 border-t border-slate-100 space-y-1 text-[11px]">
      <div className="flex items-center justify-between gap-2">
        <span className="text-slate-400">Cuenta vinculada:</span>
        <span className="font-mono font-semibold text-slate-800 truncate max-w-[140px]">
          {data.account_name || 'Sin cuenta'}
        </span>
      </div>
      <div className="flex items-center justify-between gap-2">
        <span className="text-slate-400">Enrolamiento:</span>
        <span className="font-semibold text-emerald-700 truncate max-w-[140px]">
          {data.enrollment_type || 'No especificado'}
        </span>
      </div>
    </div>
  </div>
);

const StationPCNode = ({ data }: { data: any }) => (
  <div className="bg-white border-2 border-slate-700 rounded-xl shadow-md px-4 py-3 min-w-[235px]">
    <Handle type="target" position={Position.Top} className="w-3 h-3 !bg-slate-700" />
    <Handle type="source" position={Position.Bottom} className="w-3 h-3 !bg-slate-700" />
    <div className="flex items-center justify-between gap-2 mb-1">
      <div className="flex items-center gap-1.5">
        <HardwareIcon category={data.category} iconUrl={data.icon_url} alt={data.model || data.asset_tag} className="w-4 h-4" />
        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-600">
          {data.category}
        </span>
      </div>
      <span className="text-[10px] font-mono font-bold text-slate-800 bg-slate-100 px-2 py-0.5 rounded">
        {data.asset_tag}
      </span>
    </div>
    <div className="font-bold text-slate-900 text-xs truncate">
      {data.brand} {data.model}
    </div>
    <div className="text-[10px] font-mono text-slate-500 mt-1">
      S/N: {data.serial_number}
    </div>
    {(data.ip_address || data.mac_address) && (
      <div className="text-[10px] font-mono text-sky-700 mt-0.5 truncate">
        {data.ip_address ? `IP: ${data.ip_address}` : ''}{' '}
        {data.mac_address ? `MAC: ${data.mac_address}` : ''}
      </div>
    )}
  </div>
);

const StationPeripheralNode = ({ data }: { data: any }) => (
  <div className="bg-white border border-slate-300 rounded-xl shadow-sm px-3.5 py-2.5 min-w-[205px]">
    <Handle type="target" position={Position.Top} className="w-2.5 h-2.5 !bg-slate-400" />
    <div className="flex items-center justify-between gap-2 mb-1">
      <div className="flex items-center gap-1.5">
        <HardwareIcon category={data.category} iconUrl={data.icon_url} alt={data.model || data.asset_tag} className="w-4 h-4" />
        <span className="text-[10px] font-bold uppercase text-slate-500">{data.category}</span>
      </div>
      <span className="text-[10px] font-mono font-semibold text-slate-700 bg-slate-100 px-1.5 py-0.5 rounded">
        {data.asset_tag}
      </span>
    </div>
    <div className="font-semibold text-slate-900 text-xs truncate">
      {data.brand} {data.model}
    </div>
    <div className="text-[10px] font-mono text-slate-400 mt-0.5">
      S/N: {data.serial_number}
    </div>
  </div>
);

const nodeTypes = {
  workstationNode: WorkstationRootNode,
  laptopNode: StationPCNode,
  peripheralNode: StationPeripheralNode,
};

const getWorkstationIdFromPath = (): string | null => {
  const parts = window.location.pathname.split('/').filter(Boolean);
  if (parts[0] === 'workstations' && parts[1]) {
    try {
      return decodeURIComponent(parts[1]);
    } catch {
      return parts[1];
    }
  }
  return null;
};

interface WorkstationsViewProps {
  initialWorkstationId?: string | null;
  navNonce?: number;
  onOpenMaintenance?: (asset: Asset) => void;
  onOpenAsset?: (asset: Asset) => void;
}

export const WorkstationsView: React.FC<WorkstationsViewProps> = ({
  initialWorkstationId,
  navNonce,
  onOpenMaintenance,
  onOpenAsset,
}) => {
  const [selectedWsId, setSelectedWsId] = useState<string | null>(() => initialWorkstationId ?? getWorkstationIdFromPath());

  const selectWorkstation = (wsId: string | null) => {
    setSelectedWsId(wsId);
    const targetPath = wsId ? `/workstations/${encodeURIComponent(wsId)}` : '/workstations';
    if (window.location.pathname !== targetPath) {
      window.history.pushState({ view: 'workstations', wsId }, '', targetPath);
    }
  };

  useEffect(() => {
    if (navNonce !== undefined) {
      setSelectedWsId(initialWorkstationId ?? getWorkstationIdFromPath());
    }
  }, [initialWorkstationId, navNonce]);

  useEffect(() => {
    const handlePopState = () => {
      setSelectedWsId(getWorkstationIdFromPath());
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Lista y filtros (Vista 1)
  const [workstations, setWorkstations] = useState<Workstation[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDept, setSelectedDept] = useState('ALL');
  const [selectedLocation, setSelectedLocation] = useState('ALL');
  const [selectedEnrollment, setSelectedEnrollment] = useState('ALL');
  const [custodyFilter, setCustodyFilter] = useState<'ALL' | 'WITH_ASSETS' | 'WITHOUT_ASSETS'>('ALL');
  const [groupBy, setGroupBy] = useState<'none' | 'department' | 'location' | 'enrollment_type'>('none');
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [sortBy, setSortBy] = useState<'name_asc' | 'name_desc' | 'assets_desc' | 'dept_asc'>('name_asc');
  const [pageSize, setPageSize] = useState(25);
  const [page, setPage] = useState(1);

  // Detalle (Vista 2)
  const [currentWs, setCurrentWs] = useState<Workstation | null>(null);
  const [diagramData, setDiagramData] = useState<WorkstationDiagramResponse | null>(null);
  const [activeTab, setActiveTab] = useState<'LIST' | 'DIAGRAM'>('LIST');
  const [assetSearch, setAssetSearch] = useState('');
  const [loadingDetail, setLoadingDetail] = useState(false);

  // Brother print feedback
  const [printingAssetId, setPrintingAssetId] = useState<string | null>(null);
  const [printingAll, setPrintingAll] = useState(false);
  const [printFeedback, setPrintFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Modal Alta/Edición de Workstation
  const [wsFormOpen, setWsFormOpen] = useState(false);
  const [wsToEdit, setWsToEdit] = useState<Workstation | null>(null);
  const [fCode, setFCode] = useState('');
  const [fName, setFName] = useState('');
  const [fAccount, setFAccount] = useState('');
  const [fEnrollment, setFEnrollment] = useState('Intune / Autopilot');
  const [fDept, setFDept] = useState('');
  const [fLocation, setFLocation] = useState<LocationType>('OPM');
  const [fNotes, setFNotes] = useState('');
  const [savingWs, setSavingWs] = useState(false);
  const [wsFormError, setWsFormError] = useState<string | null>(null);

  // Modal Asignación Rápida de Equipos a Workstation
  const [assignModalWs, setAssignModalWs] = useState<Workstation | null>(null);
  const [stockAssets, setStockAssets] = useState<Asset[]>([]);
  const [assignSearch, setAssignSearch] = useState('');
  const [assignCatFilter, setAssignCatFilter] = useState('');
  const [assigningId, setAssigningId] = useState<string | null>(null);
  const [assignMsg, setAssignMsg] = useState<string | null>(null);

  // Modal Editar Activo / Código de Barras desde la Workstation
  const [editingAsset, setEditingAsset] = useState<Asset | null>(null);
  const [barcodeModalAsset, setBarcodeModalAsset] = useState<Asset | null>(null);
  const [usersForAssetModal, setUsersForAssetModal] = useState<any[]>([]);

  useEffect(() => {
    loadWorkstations();
  }, []);

  useEffect(() => {
    if (selectedWsId) {
      loadWorkstationDetails(selectedWsId);
    }
  }, [selectedWsId]);

  const loadWorkstations = async () => {
    try {
      setLoading(true);
      const [wsList, deptList] = await Promise.all([
        api.getWorkstations().catch(() => []),
        api.getDepartments().catch(() => []),
      ]);
      setWorkstations(wsList);
      setDepartments(deptList);
    } finally {
      setLoading(false);
    }
  };

  const loadWorkstationDetails = async (id: string) => {
    try {
      setLoadingDetail(true);
      setPrintFeedback(null);
      const [wsDetail, diag] = await Promise.all([
        api.getWorkstation(id),
        api.getWorkstationDiagram(id),
      ]);
      setCurrentWs(wsDetail);
      setDiagramData(diag);
    } catch (err) {
      console.error('Error cargando detalle de workstation:', err);
    } finally {
      setLoadingDetail(false);
    }
  };

  const openCreateWs = () => {
    setWsToEdit(null);
    setFCode(`WKS-${String(workstations.length + 1).padStart(3, '0')}`);
    setFName('');
    setFAccount('');
    setFEnrollment('Intune / Autopilot');
    setFDept('');
    setFLocation('OPM');
    setFNotes('');
    setWsFormError(null);
    setWsFormOpen(true);
  };

  const openEditWs = (ws: Workstation) => {
    setWsToEdit(ws);
    setFCode(ws.code);
    setFName(ws.name);
    setFAccount(ws.account_name);
    setFEnrollment(ws.enrollment_type || 'Intune / Autopilot');
    setFDept(ws.department || '');
    setFLocation(ws.location || 'OPM');
    setFNotes(ws.notes || '');
    setWsFormError(null);
    setWsFormOpen(true);
  };

  const handleSaveWs = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fCode.trim() || !fName.trim()) {
      setWsFormError('El código y nombre de la Workstation son obligatorios.');
      return;
    }
    try {
      setSavingWs(true);
      setWsFormError(null);
      const payload = {
        code: fCode.trim().toUpperCase(),
        name: fName.trim(),
        account_name: fAccount.trim(),
        enrollment_type: fEnrollment.trim(),
        department: fDept.trim(),
        location: fLocation,
        notes: fNotes.trim(),
        is_active: true,
      };
      const saved = wsToEdit
        ? await api.updateWorkstation(wsToEdit.id, payload)
        : await api.createWorkstation(payload);
      setWsFormOpen(false);
      await loadWorkstations();
      if (selectedWsId === saved.id) {
        await loadWorkstationDetails(saved.id);
      }
    } catch (err: any) {
      setWsFormError(err.message || 'No se pudo guardar la Workstation');
    } finally {
      setSavingWs(false);
    }
  };

  const handleDeleteWs = async (ws: Workstation) => {
    if (!window.confirm(`¿Eliminar la Workstation ${ws.name} (${ws.code})? Sus equipos conectados regresarán a stock (AVAILABLE).`)) {
      return;
    }
    try {
      await api.deleteWorkstation(ws.id);
      if (selectedWsId === ws.id) {
        selectWorkstation(null);
      }
      await loadWorkstations();
    } catch (err: any) {
      alert(err.message || 'Error al eliminar workstation');
    }
  };

  const openAssignModal = async (ws: Workstation) => {
    setAssignModalWs(ws);
    setAssignSearch('');
    setAssignCatFilter('');
    setAssignMsg(null);
    try {
      const available = await api.getAssets({ status: 'AVAILABLE' });
      setStockAssets(available);
    } catch {
      setStockAssets([]);
    }
  };

  const handleAssignToWs = async (asset: Asset) => {
    if (!assignModalWs) return;
    try {
      setAssigningId(asset.id);
      await api.assignAssetToWorkstation(assignModalWs.id, { asset_id: asset.id });
      setAssignMsg(`${asset.asset_tag} (${asset.model}) asignado a ${assignModalWs.name}`);
      setStockAssets((prev) => prev.filter((a) => a.id !== asset.id));
      await loadWorkstations();
      if (selectedWsId === assignModalWs.id) {
        await loadWorkstationDetails(assignModalWs.id);
      }
    } catch (err: any) {
      setAssignMsg(`Error: ${err.message || 'No se pudo asignar'}`);
    } finally {
      setAssigningId(null);
    }
  };

  const handleUnassignFromWs = async (asset: Asset) => {
    if (!currentWs) return;
    if (!window.confirm(`¿Desasignar ${asset.asset_tag} (${asset.model}) de la workstation ${currentWs.name}?`)) return;
    try {
      await api.unassignAssetFromWorkstation(currentWs.id, { asset_id: asset.id });
      await loadWorkstationDetails(currentWs.id);
      await loadWorkstations();
    } catch (err: any) {
      alert(err.message || 'Error al desasignar');
    }
  };

  const handlePrintBrother = async (asset: Asset) => {
    try {
      setPrintingAssetId(asset.id);
      setPrintFeedback(null);
      const res = await api.printBrotherLabel(asset.id);
      setPrintFeedback({ type: 'success', text: res.message || `Etiqueta ${asset.asset_tag} enviada` });
    } catch (err: any) {
      setPrintFeedback({ type: 'error', text: err.message || 'Error al imprimir en Brother PT-D410' });
    } finally {
      setPrintingAssetId(null);
    }
  };

  const handlePrintAllLabels = async () => {
    if (!currentWs?.assigned_assets?.length) return;
    try {
      setPrintingAll(true);
      setPrintFeedback(null);
      const ids = currentWs.assigned_assets.map((a) => a.id);
      const res = await api.printBrotherBatch(ids);
      setPrintFeedback({ type: 'success', text: res.message || `Lote de ${ids.length} etiquetas enviado` });
    } catch (err: any) {
      setPrintFeedback({ type: 'error', text: err.message || 'Error en impresión en lote' });
    } finally {
      setPrintingAll(false);
    }
  };

  const uniqueDepts = useMemo(
    () => Array.from(new Set(workstations.map((w) => w.department).filter(Boolean))).sort(),
    [workstations]
  );
  const uniqueEnrollments = useMemo(
    () => Array.from(new Set(workstations.map((w) => w.enrollment_type).filter(Boolean))).sort(),
    [workstations]
  );

  const filteredWorkstations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = workstations.filter((ws) => {
      if (selectedDept !== 'ALL' && ws.department !== selectedDept) return false;
      if (selectedLocation !== 'ALL' && ws.location !== selectedLocation) return false;
      if (selectedEnrollment !== 'ALL' && ws.enrollment_type !== selectedEnrollment) return false;
      if (custodyFilter === 'WITH_ASSETS' && (ws.assets_count || 0) === 0) return false;
      if (custodyFilter === 'WITHOUT_ASSETS' && (ws.assets_count || 0) > 0) return false;
      if (!q) return true;
      return (
        ws.name.toLowerCase().includes(q) ||
        ws.code.toLowerCase().includes(q) ||
        (ws.account_name || '').toLowerCase().includes(q) ||
        (ws.enrollment_type || '').toLowerCase().includes(q) ||
        (ws.department || '').toLowerCase().includes(q)
      );
    });

    filtered.sort((a, b) => {
      switch (sortBy) {
        case 'name_desc':
          return b.name.localeCompare(a.name);
        case 'assets_desc':
          return (b.assets_count || 0) - (a.assets_count || 0) || a.name.localeCompare(b.name);
        case 'dept_asc':
          return (a.department || '').localeCompare(b.department || '') || a.name.localeCompare(b.name);
        case 'name_asc':
        default:
          return a.name.localeCompare(b.name);
      }
    });
    return filtered;
  }, [workstations, searchQuery, selectedDept, selectedLocation, selectedEnrollment, custodyFilter, sortBy]);

  const totalCount = filteredWorkstations.length;
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * pageSize;
  const endIdx = Math.min(startIdx + pageSize, totalCount);
  const pagedWorkstations = useMemo(
    () => filteredWorkstations.slice(startIdx, endIdx),
    [filteredWorkstations, startIdx, endIdx]
  );

  const groupedWorkstations = useMemo(() => {
    if (groupBy === 'none') return null;
    const map = new Map<string, Workstation[]>();
    filteredWorkstations.forEach((ws) => {
      const key =
        groupBy === 'department'
          ? ws.department || 'Sin departamento'
          : groupBy === 'location'
          ? ws.location || 'Sin sede'
          : ws.enrollment_type || 'Sin enrolamiento';
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(ws);
    });
    return Array.from(map.entries()).sort((a, b) => b[1].length - a[1].length);
  }, [filteredWorkstations, groupBy]);

  const kpis = useMemo(() => {
    const total = workstations.length;
    const withAssets = workstations.filter((w) => (w.assets_count || 0) > 0).length;
    const withAccount = workstations.filter((w) => Boolean(w.account_name?.trim())).length;
    const totalConnected = workstations.reduce((acc, w) => acc + (w.assets_count || 0), 0);
    return { total, withAssets, withAccount, totalConnected };
  }, [workstations]);

  const filteredStockAssets = useMemo(() => {
    const q = assignSearch.trim().toLowerCase();
    return stockAssets.filter((a) => {
      if (assignCatFilter && a.category !== assignCatFilter) return false;
      if (!q) return true;
      return (
        a.asset_tag.toLowerCase().includes(q) ||
        (a.serial_number || '').toLowerCase().includes(q) ||
        (a.brand || '').toLowerCase().includes(q) ||
        (a.model || '').toLowerCase().includes(q) ||
        (a.category || '').toLowerCase().includes(q)
      );
    });
  }, [stockAssets, assignSearch, assignCatFilter]);

  const filteredWsAssets = useMemo(() => {
    const list = currentWs?.assigned_assets || [];
    const q = assetSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (a) =>
        a.asset_tag.toLowerCase().includes(q) ||
        (a.serial_number || '').toLowerCase().includes(q) ||
        (a.brand || '').toLowerCase().includes(q) ||
        (a.model || '').toLowerCase().includes(q) ||
        (a.category || '').toLowerCase().includes(q)
    );
  }, [currentWs, assetSearch]);

  const flowNodes: Node[] = useMemo(() => {
    if (!diagramData) return [];
    return diagramData.nodes.map((n) => ({
      id: n.id,
      type: n.type,
      position: n.position,
      data: n.data,
    }));
  }, [diagramData]);

  const flowEdges: Edge[] = useMemo(() => {
    if (!diagramData) return [];
    return diagramData.edges.map((e) => ({
      id: e.id,
      source: e.source,
      target: e.target,
      label: e.label,
      animated: e.animated,
      style: { stroke: '#5B4FE9', strokeWidth: 2 },
    }));
  }, [diagramData]);

  const renderWsRow = (ws: Workstation) => (
    <tr
      key={ws.id}
      onClick={() => selectWorkstation(ws.id)}
      className="group hover:bg-[#F8FAFC] cursor-pointer transition text-xs"
    >
      <td className="sticky left-0 z-10 bg-white group-hover:bg-[#F8FAFC] py-3 pl-5 pr-4 border-r border-slate-100 shadow-[2px_0_6px_-2px_rgba(15,23,42,0.06)]">
        <div className="flex items-center gap-3 min-w-[230px]">
          <div className="w-9 h-9 rounded-xl bg-[#F3F2FF] border border-[#E4E2F8] flex items-center justify-center text-[#5B4FE9] shrink-0">
            <DesktopTower weight="duotone" className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="font-bold text-slate-900 truncate max-w-[200px]">{ws.name}</div>
            <div className="flex items-center gap-1 mt-0.5">
              <span className="font-mono text-[11px] font-semibold text-[#4F46E5]">{ws.code}</span>
              <span onClick={(e) => e.stopPropagation()}>
                <CopyButton value={ws.code} label="código de workstation" />
              </span>
            </div>
          </div>
        </div>
      </td>
      <td className="py-3 px-4 whitespace-nowrap">
        {ws.account_name ? (
          <div className="inline-flex items-center gap-1.5">
            <UserCircle weight="duotone" className="w-4 h-4 text-slate-500 shrink-0" />
            <span className="font-mono font-semibold text-slate-800">{ws.account_name}</span>
            <span onClick={(e) => e.stopPropagation()}>
              <CopyButton value={ws.account_name} label="cuenta vinculada" />
            </span>
          </div>
        ) : (
          <span className="text-slate-400 italic">Sin cuenta vinculada</span>
        )}
      </td>
      <td className="py-3 px-4 whitespace-nowrap">
        {ws.enrollment_type ? (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
            <ShieldCheck weight="duotone" className="w-3.5 h-3.5" />
            {ws.enrollment_type}
          </span>
        ) : (
          <span className="text-slate-400 italic">No especificado</span>
        )}
      </td>
      <td className="py-3 px-4 whitespace-nowrap">
        <div className="flex items-center gap-1.5">
          <span className="font-bold text-sky-800 bg-sky-50 px-2 py-0.5 rounded-md text-[10px] border border-sky-200">
            {ws.location}
          </span>
          <span className="text-slate-700 font-medium">{ws.department || 'Sin depto'}</span>
        </div>
      </td>
      <td className="py-3 px-4 whitespace-nowrap">
        <div className="inline-flex items-center gap-1.5 tabular-nums">
          <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-800 border border-slate-200 font-bold text-[11px]">
            {ws.assets_count || 0} total
          </span>
          {(ws.pcs_count || 0) > 0 && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#F3F2FF] text-[#4F46E5] border border-[#E4E2F8] font-semibold text-[10px]">
              <Laptop weight="duotone" className="w-3 h-3" /> {ws.pcs_count}
            </span>
          )}
          {(ws.monitors_count || 0) > 0 && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-sky-50 text-sky-700 border border-sky-200 font-semibold text-[10px]">
              <Monitor weight="duotone" className="w-3 h-3" /> {ws.monitors_count}
            </span>
          )}
          {(ws.peripherals_count || 0) > 0 && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold text-[10px]">
              <PlugCharging weight="duotone" className="w-3 h-3" /> {ws.peripherals_count}
            </span>
          )}
        </div>
      </td>
      <td className="py-3 pl-4 pr-5 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
        <div className="inline-flex items-center gap-1">
          <button
            type="button"
            onClick={() => selectWorkstation(ws.id)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#F3F2FF] hover:bg-[#E4E2F8] text-[#4F46E5] border border-[#E4E2F8] font-semibold transition"
            title="Administrar Workstation y Diagrama"
          >
            <Eye weight="duotone" className="w-3.5 h-3.5" />
            <span>Ver</span>
          </button>
          <button
            type="button"
            onClick={() => openAssignModal(ws)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 font-semibold transition"
            title="Asignar equipos"
          >
            <Plus weight="bold" className="w-3.5 h-3.5" />
            <span>Asignar</span>
          </button>
          <button
            type="button"
            onClick={() => openEditWs(ws)}
            aria-label={`Editar ${ws.name}`}
            className="p-1.5 rounded-lg border border-[#E6E8F0] hover:bg-slate-100 text-slate-600 transition"
          >
            <PencilSimple weight="duotone" className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => handleDeleteWs(ws)}
            aria-label={`Eliminar ${ws.name}`}
            className="p-1.5 rounded-lg border border-[#E6E8F0] hover:bg-rose-50 hover:text-rose-600 hover:border-rose-200 text-slate-400 transition"
          >
            <Trash weight="duotone" className="w-3.5 h-3.5" />
          </button>
        </div>
      </td>
    </tr>
  );

  // =========================================================================
  // RENDERIZADO: VISTA 1 (LISTA DE WORKSTATIONS) vs VISTA 2 (DETALLE + DIAGRAMA)
  // =========================================================================
  if (!selectedWsId) {
    return (
      <div className="p-6 max-w-7xl mx-auto space-y-6">
        {/* KPIs */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white rounded-2xl border border-[#E6E8F0] p-4 shadow-2xs flex items-center justify-between hover:-translate-y-0.5 transition">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Workstations</p>
              <p className="text-2xl font-display font-bold text-slate-900 mt-1 tabular-nums">{kpis.total}</p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-[#F3F2FF] border border-[#E4E2F8] flex items-center justify-center text-[#5B4FE9]">
              <DesktopTower className="w-5 h-5" weight="duotone" />
            </div>
          </div>
          <div className="bg-white rounded-2xl border border-[#E6E8F0] p-4 shadow-2xs flex items-center justify-between hover:-translate-y-0.5 transition">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Equipos Conectados</p>
              <p className="text-2xl font-display font-bold text-emerald-700 mt-1 tabular-nums">{kpis.totalConnected}</p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600">
              <Package className="w-5 h-5" weight="duotone" />
            </div>
          </div>
          <div className="bg-white rounded-2xl border border-[#E6E8F0] p-4 shadow-2xs flex items-center justify-between hover:-translate-y-0.5 transition">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Con Cuenta Vinculada</p>
              <p className="text-2xl font-display font-bold text-sky-700 mt-1 tabular-nums">{kpis.withAccount}</p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-sky-50 border border-sky-200 flex items-center justify-center text-sky-600">
              <UserCircle className="w-5 h-5" weight="duotone" />
            </div>
          </div>
          <div className="bg-white rounded-2xl border border-[#E6E8F0] p-4 shadow-2xs flex items-center justify-between hover:-translate-y-0.5 transition">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Con Equipos en Custodia</p>
              <p className="text-2xl font-display font-bold text-amber-700 mt-1 tabular-nums">{kpis.withAssets}</p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600">
              <ShieldCheck className="w-5 h-5" weight="duotone" />
            </div>
          </div>
        </div>

        {/* Tabla principal */}
        <div className="bg-white rounded-2xl border border-[#E6E8F0] shadow-2xs overflow-hidden">
          <div className="px-6 py-4 border-b border-[#E6E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-display font-bold text-slate-900">
                Estaciones de Trabajo (Workstations)
              </h2>
              <p className="text-xs text-slate-500">
                Haz clic en una Workstation para administrar sus equipos vinculados, cuenta y diagrama
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={loadWorkstations}
                aria-label="Actualizar lista de workstations"
                className="p-2 rounded-xl border border-[#E6E8F0] bg-white hover:bg-slate-50 text-slate-600 transition active:scale-[0.98]"
              >
                <ArrowsClockwise className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} weight="bold" />
              </button>
              <button
                type="button"
                onClick={openCreateWs}
                className="inline-flex items-center gap-2 bg-[#5B4FE9] hover:bg-[#4B3FD8] text-white text-xs font-bold px-4 py-2.5 rounded-xl transition active:scale-[0.98]"
              >
                <Plus className="w-4 h-4" weight="bold" />
                <span>Nueva Workstation</span>
              </button>
            </div>
          </div>

          {/* Filtros instantáneos */}
          <div className="px-6 py-3.5 bg-[#F6F7FB]/70 border-b border-[#E6E8F0] flex flex-wrap items-center gap-3 text-xs">
            <div className="relative flex-1 min-w-[220px]">
              <MagnifyingGlass className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" weight="duotone" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setPage(1);
                }}
                placeholder="Buscar por nombre, código, cuenta vinculada, enrolamiento..."
                className="w-full bg-white border border-[#E6E8F0] rounded-xl pl-9 pr-8 py-2 text-slate-800 placeholder:text-slate-400"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Limpiar búsqueda"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-3.5 h-3.5" weight="bold" />
                </button>
              )}
            </div>

            <select
              value={selectedDept}
              onChange={(e) => {
                setSelectedDept(e.target.value);
                setPage(1);
              }}
              aria-label="Filtrar por departamento"
              className="bg-white border border-[#E6E8F0] rounded-xl px-3 py-2 font-medium text-slate-700"
            >
              <option value="ALL">Todos los Deptos</option>
              {uniqueDepts.map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>

            <select
              value={selectedLocation}
              onChange={(e) => {
                setSelectedLocation(e.target.value);
                setPage(1);
              }}
              aria-label="Filtrar por sede"
              className="bg-white border border-[#E6E8F0] rounded-xl px-3 py-2 font-medium text-slate-700"
            >
              <option value="ALL">Todas las Sedes</option>
              <option value="OPM">OPM</option>
              <option value="OMEX">OMEX</option>
            </select>

            <select
              value={selectedEnrollment}
              onChange={(e) => {
                setSelectedEnrollment(e.target.value);
                setPage(1);
              }}
              aria-label="Filtrar por tipo de enrolamiento"
              className="bg-white border border-[#E6E8F0] rounded-xl px-3 py-2 font-medium text-slate-700"
            >
              <option value="ALL">Todo Enrolamiento</option>
              {uniqueEnrollments.map((enr) => (
                <option key={enr} value={enr}>{enr}</option>
              ))}
            </select>

            <select
              value={custodyFilter}
              onChange={(e) => {
                setCustodyFilter(e.target.value as any);
                setPage(1);
              }}
              aria-label="Filtrar por custodia"
              className="bg-white border border-[#E6E8F0] rounded-xl px-3 py-2 font-medium text-slate-700"
            >
              <option value="ALL">Custodia: Todas</option>
              <option value="WITH_ASSETS">Con equipos</option>
              <option value="WITHOUT_ASSETS">Sin equipos</option>
            </select>

            <div className="inline-flex items-center gap-1.5 bg-white border border-[#E6E8F0] rounded-xl px-2.5 py-1.5">
              <Rows className="w-3.5 h-3.5 text-slate-400" weight="duotone" />
              <select
                value={groupBy}
                onChange={(e) => setGroupBy(e.target.value as any)}
                aria-label="Agrupar filas"
                className="bg-transparent font-medium text-slate-700 focus:outline-none"
              >
                <option value="none">Sin agrupar</option>
                <option value="department">Agrupar: Depto</option>
                <option value="location">Agrupar: Sede</option>
                <option value="enrollment_type">Agrupar: Enrolamiento</option>
              </select>
            </div>

            <div className="inline-flex items-center gap-1.5 bg-white border border-[#E6E8F0] rounded-xl px-2.5 py-1.5">
              <ArrowsDownUp className="w-3.5 h-3.5 text-slate-400" weight="duotone" />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as any)}
                aria-label="Ordenar workstations"
                className="bg-transparent font-medium text-slate-700 focus:outline-none"
              >
                <option value="name_asc">Nombre (A-Z)</option>
                <option value="name_desc">Nombre (Z-A)</option>
                <option value="assets_desc">Más equipos</option>
                <option value="dept_asc">Departamento</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E6E8F0] bg-slate-50/70 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="py-3 pl-5 pr-4 sticky left-0 z-20 bg-slate-50 border-r border-slate-100">
                    Workstation / Código
                  </th>
                  <th className="py-3 px-4">Cuenta Vinculada</th>
                  <th className="py-3 px-4">Tipo de Enrolamiento</th>
                  <th className="py-3 px-4">Sede / Área</th>
                  <th className="py-3 px-4">Equipos Asignados</th>
                  <th className="py-3 pl-4 pr-5 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {groupedWorkstations ? (
                  groupedWorkstations.map(([groupName, items]) => {
                    const isCollapsed = !!collapsedGroups[groupName];
                    return (
                      <React.Fragment key={groupName}>
                        <tr
                          onClick={() =>
                            setCollapsedGroups((prev) => ({ ...prev, [groupName]: !prev[groupName] }))
                          }
                          className="bg-slate-50/90 hover:bg-slate-100/80 cursor-pointer text-xs font-bold text-slate-700"
                        >
                          <td colSpan={6} className="py-2.5 px-5">
                            <div className="flex items-center gap-2">
                              {isCollapsed ? (
                                <CaretRight weight="bold" className="w-3.5 h-3.5 text-slate-500" />
                              ) : (
                                <CaretDown weight="bold" className="w-3.5 h-3.5 text-slate-500" />
                              )}
                              <span>{groupName}</span>
                              <span className="text-[11px] font-mono bg-white border border-slate-200 px-2 py-0.5 rounded-full tabular-nums">
                                {items.length}
                              </span>
                            </div>
                          </td>
                        </tr>
                        {!isCollapsed && items.map(renderWsRow)}
                      </React.Fragment>
                    );
                  })
                ) : (
                  pagedWorkstations.map(renderWsRow)
                )}
                {filteredWorkstations.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-xs text-slate-400 italic">
                      {workstations.length === 0
                        ? 'Aún no hay Workstations registradas. Haz clic en "Nueva Workstation" para crear la primera estación.'
                        : 'No se encontraron Workstations con los filtros aplicados.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {!groupedWorkstations && totalCount > 0 && (
            <div className="px-6 py-3 border-t border-[#E6E8F0] bg-slate-50/50 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
              <div className="flex items-center gap-2">
                <span>Mostrar</span>
                <select
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value));
                    setPage(1);
                  }}
                  aria-label="Registros por página"
                  className="bg-white border border-[#E6E8F0] rounded-lg px-2 py-1 font-semibold tabular-nums"
                >
                  <option value={15}>15</option>
                  <option value={25}>25</option>
                  <option value={50}>50</option>
                </select>
                <span>por página</span>
              </div>
              <div className="flex items-center gap-3 tabular-nums">
                <span>
                  {startIdx + 1}–{endIdx} de {totalCount}
                </span>
                <div className="inline-flex items-center gap-1">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    aria-label="Página anterior"
                    className="p-1.5 rounded-lg border border-[#E6E8F0] bg-white hover:bg-slate-100 disabled:opacity-40"
                  >
                    <CaretLeft weight="bold" className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    aria-label="Página siguiente"
                    className="p-1.5 rounded-lg border border-[#E6E8F0] bg-white hover:bg-slate-100 disabled:opacity-40"
                  >
                    <CaretRight weight="bold" className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Modales compartidos en Vista 1 */}
        {wsFormOpen && renderWsFormModal()}
        {assignModalWs && renderAssignModal()}
      </div>
    );
  }

  // =========================================================================
  // VISTA 2: DETALLE DE WORKSTATION + EQUIPOS + DIAGRAMA VISUAL
  // =========================================================================
  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Encabezado de Detalle */}
      <div className="bg-white rounded-2xl border border-[#E6E8F0] p-5 shadow-2xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => selectWorkstation(null)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#E6E8F0] hover:bg-slate-50 text-xs font-semibold text-slate-700 transition"
            >
              <ArrowLeft weight="bold" className="w-3.5 h-3.5" />
              <span>Volver a Workstations</span>
            </button>
            <select
              value={selectedWsId}
              onChange={(e) => selectWorkstation(e.target.value)}
              aria-label="Cambiar de Workstation"
              className="bg-slate-50 border border-[#E6E8F0] rounded-xl px-3 py-2 text-xs font-bold text-slate-800"
            >
              {workstations.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name} ({w.code})
                </option>
              ))}
            </select>
          </div>

          {currentWs && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => openEditWs(currentWs)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#E6E8F0] bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition"
              >
                <PencilSimple weight="duotone" className="w-4 h-4" />
                <span>Editar Workstation</span>
              </button>
              <button
                type="button"
                onClick={() => openAssignModal(currentWs)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#5B4FE9] hover:bg-[#4B3FD8] text-white text-xs font-bold transition active:scale-[0.98]"
              >
                <Plus weight="bold" className="w-4 h-4" />
                <span>Asignar Equipos</span>
              </button>
              <button
                type="button"
                disabled={printingAll || !currentWs.assigned_assets?.length}
                onClick={handlePrintAllLabels}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold disabled:opacity-40 transition"
              >
                <Printer weight="duotone" className="w-4 h-4" />
                <span>{printingAll ? 'Imprimiendo...' : 'Imprimir Todas'}</span>
              </button>
            </div>
          )}
        </div>

        {currentWs && (
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 pt-3 border-t border-slate-100 text-xs">
            <div>
              <span className="text-[10px] font-bold uppercase text-slate-400 block">Workstation / Código</span>
              <div className="font-display font-bold text-base text-slate-900 mt-0.5">{currentWs.name}</div>
              <div className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-[#4F46E5]">
                <span>{currentWs.code}</span>
                <CopyButton value={currentWs.code} label="código" />
              </div>
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase text-slate-400 block">Cuenta Vinculada</span>
              <div className="font-mono font-bold text-slate-800 mt-0.5 flex items-center gap-1.5">
                <span>{currentWs.account_name || 'Sin cuenta vinculada'}</span>
                {currentWs.account_name && <CopyButton value={currentWs.account_name} label="cuenta" />}
              </div>
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase text-slate-400 block">Tipo de Enrolamiento</span>
              <div className="mt-1">
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                  <ShieldCheck weight="duotone" className="w-3.5 h-3.5" />
                  {currentWs.enrollment_type || 'No especificado'}
                </span>
              </div>
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase text-slate-400 block">Sede / Área</span>
              <div className="font-semibold text-slate-800 mt-0.5">
                <strong className="text-sky-700">{currentWs.location}</strong> • {currentWs.department || 'General'}
              </div>
              {currentWs.notes && (
                <div className="text-[11px] text-slate-500 mt-0.5 truncate" title={currentWs.notes}>
                  {currentWs.notes}
                </div>
              )}
            </div>
          </div>
        )}

        {printFeedback && (
          <div
            className={`px-4 py-2.5 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
              printFeedback.type === 'success'
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                : 'bg-rose-50 text-rose-700 border-rose-200'
            }`}
          >
            {printFeedback.type === 'success' ? (
              <CheckCircle weight="duotone" className="w-4 h-4 shrink-0" />
            ) : (
              <WarningCircle weight="duotone" className="w-4 h-4 shrink-0" />
            )}
            <span>{printFeedback.text}</span>
          </div>
        )}
      </div>

      {/* Tabs: Equipos Conectados | Diagrama Visual */}
      <div className="bg-white rounded-2xl border border-[#E6E8F0] shadow-2xs overflow-hidden">
        <div className="px-6 py-3.5 border-b border-[#E6E8F0] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('LIST')}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition ${
                activeTab === 'LIST'
                  ? 'bg-[#F3F2FF] text-[#4F46E5] border border-[#E4E2F8]'
                  : 'text-slate-600 hover:bg-slate-50 border border-transparent'
              }`}
            >
              <ListBullets weight="duotone" className="w-4 h-4" />
              <span>Equipos Conectados ({currentWs?.assigned_assets?.length || 0})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('DIAGRAM')}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition ${
                activeTab === 'DIAGRAM'
                  ? 'bg-[#F3F2FF] text-[#4F46E5] border border-[#E4E2F8]'
                  : 'text-slate-600 hover:bg-slate-50 border border-transparent'
              }`}
            >
              <GitBranch weight="duotone" className="w-4 h-4" />
              <span>Diagrama de Estación</span>
            </button>
          </div>

          {activeTab === 'LIST' && (
            <div className="relative w-full sm:w-72 text-xs">
              <MagnifyingGlass className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" weight="duotone" />
              <input
                type="text"
                value={assetSearch}
                onChange={(e) => setAssetSearch(e.target.value)}
                placeholder="Filtrar equipos de esta estación..."
                className="w-full bg-[#F6F7FB] border border-[#E6E8F0] rounded-xl pl-9 pr-8 py-1.5"
              />
              {assetSearch && (
                <button
                  type="button"
                  onClick={() => setAssetSearch('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <X weight="bold" className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}
        </div>

        {loadingDetail ? (
          <div className="py-12 text-center text-xs text-slate-400">Cargando Workstation...</div>
        ) : activeTab === 'LIST' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#E6E8F0] bg-slate-50/70 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="py-3 pl-5 pr-4 sticky left-0 z-10 bg-slate-50 border-r border-slate-100">
                    Categoría / Tag
                  </th>
                  <th className="py-3 px-4">Marca y Modelo</th>
                  <th className="py-3 px-4">Número de Serie</th>
                  <th className="py-3 px-4">IP / MAC</th>
                  <th className="py-3 px-4">Estado</th>
                  <th className="py-3 pl-4 pr-5 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredWsAssets.map((a) => (
                  <tr key={a.id} className="group hover:bg-[#F8FAFC] transition">
                    <td className="sticky left-0 z-10 bg-white group-hover:bg-[#F8FAFC] py-3 pl-5 pr-4 border-r border-slate-100 shadow-[2px_0_6px_-2px_rgba(15,23,42,0.06)]">
                      <div
                        onClick={onOpenAsset ? () => onOpenAsset(a) : undefined}
                        role={onOpenAsset ? 'button' : undefined}
                        tabIndex={onOpenAsset ? 0 : undefined}
                        onKeyDown={
                          onOpenAsset
                            ? (e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  onOpenAsset(a);
                                }
                              }
                            : undefined
                        }
                        className={`flex items-center gap-2.5 min-w-[200px] ${
                          onOpenAsset ? 'cursor-pointer group/asset' : ''
                        }`}
                      >
                        <div className="w-8 h-8 rounded-xl bg-[#F6F7FB] border border-[#E6E8F0] flex items-center justify-center shrink-0 overflow-hidden group-hover/asset:border-[#C7D2FE]">
                          <HardwareIcon category={a.category} iconUrl={a.icon_url} alt={a.model || a.asset_tag} className="w-4 h-4" />
                        </div>
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono font-bold text-slate-900 group-hover/asset:text-[#5B4FE9] transition-colors">
                              {a.asset_tag}
                            </span>
                            <CopyButton value={a.asset_tag} label="tag" />
                          </div>
                          <div className="text-[10px] font-bold uppercase text-slate-500">{a.category}</div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <BrandTag brand={a.brand} />
                        <span className="font-semibold text-slate-800">{a.model}</span>
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-700 whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <span>{a.serial_number}</span>
                        <CopyButton value={a.serial_number} label="serie" />
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                      {a.ip_address || a.mac_address ? (
                        <div>
                          {a.ip_address && <div>{a.ip_address}</div>}
                          {a.mac_address && <div className="text-[10px] text-slate-400">{a.mac_address}</div>}
                        </div>
                      ) : (
                        <span className="text-slate-400 italic">—</span>
                      )}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                        {a.status}
                      </span>
                    </td>
                    <td className="py-3 pl-4 pr-5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        {onOpenAsset && (
                          <button
                            type="button"
                            onClick={() => onOpenAsset(a)}
                            aria-label={`Ver información de ${a.asset_tag}`}
                            className="p-1.5 rounded-lg border border-[#E6E8F0] hover:bg-[#F3F2FF] text-slate-600 hover:text-[#5B4FE9] transition"
                            title="Ver Información del Activo"
                          >
                            <Eye weight="duotone" className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setBarcodeModalAsset(a)}
                          aria-label={`Código de barras de ${a.asset_tag}`}
                          className="p-1.5 rounded-lg border border-[#E6E8F0] hover:bg-[#F3F2FF] text-slate-600 hover:text-[#5B4FE9] transition"
                          title="Imprimir Código de Barras"
                        >
                          <Barcode weight="duotone" className="w-3.5 h-3.5" />
                        </button>
                        {onOpenMaintenance && (
                          <button
                            type="button"
                            onClick={() => onOpenMaintenance(a)}
                            aria-label={`Mantenimiento de ${a.asset_tag}`}
                            className="p-1.5 rounded-lg border border-[#E6E8F0] hover:bg-[#F3F2FF] text-slate-600 hover:text-[#5B4FE9] transition"
                            title="Enviar a Mantenimiento / Reparación"
                          >
                            <Wrench weight="duotone" className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={printingAssetId === a.id}
                          onClick={() => handlePrintBrother(a)}
                          aria-label={`Imprimir etiqueta de ${a.asset_tag}`}
                          className="p-1.5 rounded-lg border border-[#E6E8F0] hover:bg-slate-100 text-slate-600 transition"
                          title="Imprimir etiqueta Brother"
                        >
                          <Printer weight="duotone" className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            const uList = await api.getUsers().catch(() => []);
                            setUsersForAssetModal(uList);
                            setEditingAsset(a);
                          }}
                          aria-label={`Editar ${a.asset_tag}`}
                          className="p-1.5 rounded-lg border border-[#E6E8F0] hover:bg-slate-100 text-slate-600 transition"
                          title="Editar activo"
                        >
                          <PencilSimple weight="duotone" className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleUnassignFromWs(a)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-semibold transition"
                          title="Desasignar equipo de esta Workstation"
                        >
                          <LinkBreak weight="duotone" className="w-3.5 h-3.5" />
                          <span>Quitar</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {filteredWsAssets.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-xs text-slate-400 italic">
                      Esta Workstation aún no tiene equipos conectados. Haz clic en "+ Asignar Equipos".
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="h-[520px] bg-[#F6F7FB]">
            <ReactFlow
              nodes={flowNodes}
              edges={flowEdges}
              nodeTypes={nodeTypes}
              fitView
            >
              <Background color="#CBD5E1" gap={18} />
              <Controls />
            </ReactFlow>
          </div>
        )}
      </div>

      {wsFormOpen && renderWsFormModal()}
      {assignModalWs && renderAssignModal()}
      {editingAsset && (
        <AssetFormModal
          assetToEdit={editingAsset}
          users={usersForAssetModal}
          availableLaptops={(currentWs?.assigned_assets || []).filter((x) => x.category === 'LAPTOP' || x.category === 'PC')}
          onClose={() => setEditingAsset(null)}
          onSuccess={() => {
            if (selectedWsId) loadWorkstationDetails(selectedWsId);
            loadWorkstations();
          }}
        />
      )}
      {barcodeModalAsset && (
        <BarcodeStickerModal
          asset={barcodeModalAsset}
          onClose={() => setBarcodeModalAsset(null)}
        />
      )}
    </div>
  );

  function renderWsFormModal() {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4">
        <div className="bg-white rounded-2xl shadow-xl border border-[#E6E8F0] w-full max-w-lg overflow-hidden">
          <div className="px-6 py-4 border-b border-[#E6E8F0] flex items-center justify-between bg-slate-50">
            <div>
              <h3 className="text-sm font-display font-bold text-slate-900">
                {wsToEdit ? `Editar Workstation — ${wsToEdit.code}` : 'Nueva Estación de Trabajo (Workstation)'}
              </h3>
              <p className="text-xs text-slate-500">
                Registra la estación, su cuenta vinculada y tipo de enrolamiento
              </p>
            </div>
            <button
              type="button"
              onClick={() => setWsFormOpen(false)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-200/60"
            >
              <X weight="bold" className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleSaveWs} className="p-6 space-y-4 text-xs">
            {wsFormError && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl flex items-center gap-2 font-medium">
                <WarningCircle weight="duotone" className="w-4 h-4 shrink-0" />
                <span>{wsFormError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="font-semibold text-slate-700 block mb-1">Código *:</label>
                <input
                  type="text"
                  value={fCode}
                  onChange={(e) => setFCode(e.target.value)}
                  placeholder="Ej. WKS-PROD-01"
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 font-mono font-bold text-slate-900"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="font-semibold text-slate-700 block mb-1">Nombre de Estación *:</label>
                <input
                  type="text"
                  value={fName}
                  onChange={(e) => setFName(e.target.value)}
                  placeholder="Ej. Línea 1 Empaque / Inspección"
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 font-semibold text-slate-800"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="font-semibold text-slate-700 block mb-1">Cuenta Vinculada:</label>
                <input
                  type="text"
                  value={fAccount}
                  onChange={(e) => setFAccount(e.target.value)}
                  placeholder="Ej. kiosk.prod01@optibelt.com"
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 font-mono text-slate-800"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-700 block mb-1">Tipo de Enrolamiento:</label>
                <input
                  list="enrollment-presets"
                  type="text"
                  value={fEnrollment}
                  onChange={(e) => setFEnrollment(e.target.value)}
                  placeholder="Ej. Intune / Autopilot, AD Local..."
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 font-medium text-slate-800"
                />
                <datalist id="enrollment-presets">
                  {ENROLLMENT_OPTIONS.map((opt) => (
                    <option key={opt} value={opt} />
                  ))}
                </datalist>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="font-semibold text-slate-700 block mb-1">Departamento:</label>
                <select
                  value={fDept}
                  onChange={(e) => setFDept(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 font-medium"
                >
                  <option value="">(Sin asignar)</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.name}>{d.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="font-semibold text-slate-700 block mb-1">Sede:</label>
                <select
                  value={fLocation}
                  onChange={(e) => setFLocation(e.target.value as LocationType)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 font-bold text-sky-800"
                >
                  <option value="OPM">OPM</option>
                  <option value="OMEX">OMEX</option>
                </select>
              </div>
            </div>

            <div>
              <label className="font-semibold text-slate-700 block mb-1">Notas:</label>
              <input
                type="text"
                value={fNotes}
                onChange={(e) => setFNotes(e.target.value)}
                placeholder="Ubicación exacta en planta, IP de impresora asociada, etc."
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2"
              />
            </div>

            <div className="pt-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setWsFormOpen(false)}
                className="px-4 py-2 rounded-xl border border-[#E6E8F0] font-semibold text-slate-600 hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingWs}
                className="px-5 py-2 rounded-xl bg-[#5B4FE9] hover:bg-[#4B3FD8] text-white font-bold transition disabled:opacity-50"
              >
                {savingWs ? 'Guardando...' : wsToEdit ? 'Guardar Cambios' : 'Crear Workstation'}
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  function renderAssignModal() {
    if (!assignModalWs) return null;
    const stockCategories = Array.from(new Set(stockAssets.map((a) => a.category))).sort();
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4">
        <div className="bg-white rounded-2xl shadow-xl border border-[#E6E8F0] w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden">
          <div className="px-6 py-4 border-b border-[#E6E8F0] flex items-center justify-between bg-slate-50">
            <div>
              <h3 className="text-sm font-display font-bold text-slate-900">
                Asignar Equipos a Workstation: <span className="text-[#5B4FE9]">{assignModalWs.name}</span>
              </h3>
              <p className="text-xs text-slate-500">
                {assignModalWs.code} • {assignModalWs.account_name || 'Sin cuenta'} • {assignModalWs.location}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setAssignModalWs(null)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-200/60"
            >
              <X weight="bold" className="w-4 h-4" />
            </button>
          </div>

          <div className="p-4 border-b border-[#E6E8F0] bg-[#F6F7FB]/70 space-y-2 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div className="relative sm:col-span-2">
                <MagnifyingGlass className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" weight="duotone" />
                <input
                  type="text"
                  value={assignSearch}
                  onChange={(e) => setAssignSearch(e.target.value)}
                  placeholder="Buscar equipo disponible por tag, serie o modelo..."
                  className="w-full bg-white border border-[#E6E8F0] rounded-xl pl-9 pr-3 py-2"
                />
              </div>
              <select
                value={assignCatFilter}
                onChange={(e) => setAssignCatFilter(e.target.value)}
                className="bg-white border border-[#E6E8F0] rounded-xl px-3 py-2 font-medium"
              >
                <option value="">Todas las Categorías</option>
                {stockCategories.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            {assignMsg && (
              <div className="px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 font-semibold">
                {assignMsg}
              </div>
            )}
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
            {filteredStockAssets.slice(0, 80).map((a) => (
              <div key={a.id} className="px-6 py-3 flex items-center justify-between gap-4 hover:bg-slate-50 text-xs">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-[#F6F7FB] border border-[#E6E8F0] flex items-center justify-center shrink-0 overflow-hidden">
                    <HardwareIcon category={a.category} iconUrl={a.icon_url} alt={a.model || a.asset_tag} className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-slate-900">{a.asset_tag}</span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                        {a.category}
                      </span>
                      <BrandTag brand={a.brand} />
                    </div>
                    <div className="text-slate-600 truncate mt-0.5">
                      {a.model} • S/N: <span className="font-mono">{a.serial_number}</span>
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={assigningId === a.id}
                  onClick={() => handleAssignToWs(a)}
                  className="shrink-0 bg-[#5B4FE9] hover:bg-[#4B3FD8] text-white font-bold px-3.5 py-1.5 rounded-lg transition disabled:opacity-50"
                >
                  {assigningId === a.id ? 'Asignando...' : 'Asignar aquí'}
                </button>
              </div>
            ))}
            {filteredStockAssets.length === 0 && (
              <div className="py-12 text-center text-xs text-slate-400 italic">
                No hay equipos disponibles en stock con ese filtro.
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }
};
