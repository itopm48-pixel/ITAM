import React, { useEffect, useMemo, useState } from 'react';
import {
  MagnifyingGlass,
  Funnel,
  ArrowsDownUp,
  Columns,
  DownloadSimple,
  CaretRight,
  CaretDown,
  CaretLeft,
  ArrowUp,
  ArrowDown,
  X,
  Rows,
  DesktopTower,
  FileText,
  ArrowSquareOut,
} from '@phosphor-icons/react';
import { Asset, AssetNavigationFilters, AssetStatus } from '../types';
import { HardwareIcon, BrandTag } from './HardwareIcon';
import { CopyButton } from './CopyButton';
import { exportAssetsToExcel } from '../utils/exportExcel';

export type GroupByOption = 'none' | 'category' | 'status' | 'department' | 'location';
export type SortField = 'asset_tag' | 'category' | 'serial_number' | 'status' | 'assigned_to_name' | 'location' | 'last_audited_at';

interface ColumnConfig {
  id: 'category' | 'serial_number' | 'network' | 'status' | 'custody' | 'location' | 'last_audited_at' | 'invoice';
  label: string;
}

const OPTIONAL_COLUMNS: ColumnConfig[] = [
  { id: 'category', label: 'Categoría' },
  { id: 'serial_number', label: 'Número de Serie' },
  { id: 'network', label: 'IP / MAC' },
  { id: 'status', label: 'Estado' },
  { id: 'custody', label: 'Custodia' },
  { id: 'location', label: 'Sede / Área' },
  { id: 'last_audited_at', label: 'Última Auditoría' },
  { id: 'invoice', label: 'Factura' },
];

interface AssetDataTableProps {
  title: string;
  assets: Asset[];
  loading?: boolean;
  emptyMessage?: string;
  defaultColumns?: ColumnConfig['id'][];
  hiddenColumns?: ColumnConfig['id'][];
  actionsHeaderLabel?: string;
  includeInvoiceInExport?: boolean;
  initialFilters?: AssetNavigationFilters | null;
  filterNonce?: number;
  headerActions?: React.ReactNode;
  renderActions?: (asset: Asset) => React.ReactNode;
  onSelectAsset?: (asset: Asset) => void;
}

export const AssetDataTable: React.FC<AssetDataTableProps> = ({
  title,
  assets,
  loading = false,
  emptyMessage = 'No se encontraron equipos con los filtros aplicados.',
  defaultColumns = ['category', 'serial_number', 'status', 'custody', 'location', 'last_audited_at'],
  hiddenColumns = [],
  actionsHeaderLabel = 'Acciones',
  includeInvoiceInExport = false,
  initialFilters,
  filterNonce,
  headerActions,
  renderActions,
  onSelectAsset,
}) => {
  // Filtros instantáneos
  const [search, setSearch] = useState(() => initialFilters?.search ?? '');
  const [categoryFilter, setCategoryFilter] = useState(() => initialFilters?.category ?? '');
  const [categoriesFilter, setCategoriesFilter] = useState<string[]>(() => initialFilters?.categories ?? []);
  const [statusFilter, setStatusFilter] = useState(() => initialFilters?.status ?? '');
  const [locationFilter, setLocationFilter] = useState(() => initialFilters?.location ?? '');
  const [departmentFilter, setDepartmentFilter] = useState(() => initialFilters?.department ?? '');
  const [filtersOpen, setFiltersOpen] = useState(true);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    if (initialFilters === undefined) return;
    setSearch(initialFilters?.search ?? '');
    setCategoryFilter(initialFilters?.category ?? '');
    setCategoriesFilter(initialFilters?.categories ?? []);
    setStatusFilter(initialFilters?.status ?? '');
    setLocationFilter(initialFilters?.location ?? '');
    setDepartmentFilter(initialFilters?.department ?? '');
    setPage(1);
  }, [initialFilters, filterNonce]);

  // Agrupación, ordenamiento, columnas y paginación
  const [groupBy, setGroupBy] = useState<GroupByOption>('none');
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [sortField, setSortField] = useState<SortField>('asset_tag');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [visibleCols, setVisibleCols] = useState<Record<ColumnConfig['id'], boolean>>(() => ({
    category: defaultColumns.includes('category') && !hiddenColumns.includes('category'),
    serial_number: defaultColumns.includes('serial_number') && !hiddenColumns.includes('serial_number'),
    network: defaultColumns.includes('network') && !hiddenColumns.includes('network'),
    status: defaultColumns.includes('status') && !hiddenColumns.includes('status'),
    custody: defaultColumns.includes('custody') && !hiddenColumns.includes('custody'),
    location: defaultColumns.includes('location') && !hiddenColumns.includes('location'),
    last_audited_at: defaultColumns.includes('last_audited_at') && !hiddenColumns.includes('last_audited_at'),
    invoice: defaultColumns.includes('invoice') && !hiddenColumns.includes('invoice'),
  }));
  const [columnsOpen, setColumnsOpen] = useState(false);
  const [pageSize, setPageSize] = useState(25);
  const [page, setPage] = useState(1);

  const uniqueCategories = useMemo(() => {
    const set = new Set<string>(assets.map((a) => a.category).filter(Boolean));
    if (categoryFilter) set.add(categoryFilter);
    return Array.from(set).sort();
  }, [assets, categoryFilter]);
  const uniqueDepartments = useMemo(() => {
    const set = new Set(assets.map((a) => a.department).filter(Boolean) as string[]);
    if (departmentFilter) set.add(departmentFilter);
    return Array.from(set).sort();
  }, [assets, departmentFilter]);

  // Filtrado instantáneo en memoria
  const filteredAssets = useMemo(() => {
    const q = search.trim().toLowerCase();
    return assets.filter((a) => {
      if (categoryFilter && a.category !== categoryFilter) return false;
      if (categoriesFilter.length > 0 && !categoriesFilter.includes(a.category)) return false;
      if (statusFilter && a.status !== statusFilter) return false;
      if (locationFilter && a.location !== locationFilter) return false;
      if (departmentFilter && (a.department || '') !== departmentFilter) return false;
      if (!q) return true;
      return (
        a.asset_tag.toLowerCase().includes(q) ||
        (a.serial_number || '').toLowerCase().includes(q) ||
        (a.brand || '').toLowerCase().includes(q) ||
        (a.model || '').toLowerCase().includes(q) ||
        (a.category || '').toLowerCase().includes(q) ||
        (a.assigned_to_name || '').toLowerCase().includes(q) ||
        (a.assigned_to_workstation_name || '').toLowerCase().includes(q) ||
        (a.ip_address || '').toLowerCase().includes(q) ||
        (a.mac_address || '').toLowerCase().includes(q) ||
        (a.department || '').toLowerCase().includes(q) ||
        (a.invoice_number || '').toLowerCase().includes(q) ||
        (a.invoice_vendor || '').toLowerCase().includes(q)
      );
    });
  }, [assets, search, categoryFilter, categoriesFilter, statusFilter, locationFilter, departmentFilter]);

  // Ordenamiento
  const sortedAssets = useMemo(() => {
    const copy = [...filteredAssets];
    copy.sort((a, b) => {
      const av =
        sortField === 'assigned_to_name'
          ? String(a.assigned_to_name || a.assigned_to_workstation_name || '').toLowerCase()
          : String((a as any)[sortField] || '').toLowerCase();
      const bv =
        sortField === 'assigned_to_name'
          ? String(b.assigned_to_name || b.assigned_to_workstation_name || '').toLowerCase()
          : String((b as any)[sortField] || '').toLowerCase();
      if (av < bv) return sortDir === 'asc' ? -1 : 1;
      if (av > bv) return sortDir === 'asc' ? 1 : -1;
      return 0;
    });
    return copy;
  }, [filteredAssets, sortField, sortDir]);

  // Paginación
  const totalCount = sortedAssets.length;
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * pageSize;
  const endIdx = Math.min(startIdx + pageSize, totalCount);
  const pagedAssets = useMemo(
    () => sortedAssets.slice(startIdx, endIdx),
    [sortedAssets, startIdx, endIdx]
  );

  // Agrupación sobre la página (o filas filtradas si está agrupado)
  const groupedRows = useMemo(() => {
    if (groupBy === 'none') return null;
    const map = new Map<string, Asset[]>();
    sortedAssets.forEach((a) => {
      let key = 'Sin especificar';
      if (groupBy === 'category') key = a.category || 'Sin categoría';
      else if (groupBy === 'status') key = a.status || 'Sin estado';
      else if (groupBy === 'department') key = a.department || 'Sin departamento';
      else if (groupBy === 'location') key = a.location || 'Sin sede';
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(a);
    });
    return Array.from(map.entries()).sort((a, b) => b[1].length - a[1].length);
  }, [sortedAssets, groupBy]);

  const activeFilterCount =
    (categoryFilter ? 1 : 0) +
    (categoriesFilter.length > 0 ? 1 : 0) +
    (statusFilter ? 1 : 0) +
    (locationFilter ? 1 : 0) +
    (departmentFilter ? 1 : 0);

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir('asc');
    }
    setPage(1);
  };

  const resetFilters = () => {
    setSearch('');
    setCategoryFilter('');
    setCategoriesFilter([]);
    setStatusFilter('');
    setLocationFilter('');
    setDepartmentFilter('');
    setPage(1);
  };

  const exportExcel = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      await exportAssetsToExcel(sortedAssets, includeInvoiceInExport ? 'finanzas_activos' : 'activos', includeInvoiceInExport);
    } finally {
      setExporting(false);
    }
  };

  const getStatusBadge = (status: AssetStatus) => {
    switch (status) {
      case 'ASSIGNED':
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-sky-50 text-sky-700 border border-sky-200">
            ASSIGNED
          </span>
        );
      case 'AVAILABLE':
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
            AVAILABLE
          </span>
        );
      case 'MAINTENANCE':
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
            MAINTENANCE
          </span>
        );
      case 'RETIRED':
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-600 border border-slate-200">
            RETIRED
          </span>
        );
      case 'LOST':
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
            LOST
          </span>
        );
    }
  };

  const renderSortHeader = (label: string, field: SortField) => {
    const active = sortField === field;
    return (
      <button
        type="button"
        onClick={() => toggleSort(field)}
        className="inline-flex items-center gap-1 font-semibold text-slate-500 hover:text-slate-900 transition"
      >
        <span>{label}</span>
        {active &&
          (sortDir === 'asc' ? (
            <ArrowUp weight="bold" className="w-3 h-3 text-[#5B4FE9]" />
          ) : (
            <ArrowDown weight="bold" className="w-3 h-3 text-[#5B4FE9]" />
          ))}
      </button>
    );
  };

  const renderRow = (a: Asset) => (
    <tr key={a.id} className="group hover:bg-[#F8FAFC] transition-colors">
      {/* Primera Columna Fijada (Pinned Left) */}
      <td className="sticky left-0 z-10 bg-white group-hover:bg-[#F8FAFC] py-3 pl-5 pr-4 border-r border-slate-100 shadow-[2px_0_6px_-2px_rgba(15,23,42,0.06)]">
        <div
          onClick={onSelectAsset ? () => onSelectAsset(a) : undefined}
          role={onSelectAsset ? 'button' : undefined}
          tabIndex={onSelectAsset ? 0 : undefined}
          onKeyDown={
            onSelectAsset
              ? (e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectAsset(a);
                  }
                }
              : undefined
          }
          className={`flex items-center gap-3 min-w-[210px] ${
            onSelectAsset ? 'cursor-pointer group/asset focus:outline-none focus-visible:ring-2 focus-visible:ring-[#5B4FE9] rounded-lg' : ''
          }`}
        >
          <div className="w-8 h-8 rounded-xl bg-[#F6F7FB] border border-[#E6E8F0] flex items-center justify-center shrink-0 overflow-hidden group-hover/asset:border-[#C7D2FE] group-hover/asset:bg-[#F3F2FF] transition-colors">
            {a.icon_url ? (
              <img src={a.icon_url} alt={a.model || a.asset_tag} className="w-full h-full object-contain p-0.5 bg-white" />
            ) : (
              <HardwareIcon category={a.category} className="w-4 h-4" />
            )}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="font-mono font-bold text-slate-900 text-xs group-hover/asset:text-[#5B4FE9] transition-colors">
                {a.asset_tag}
              </span>
              <span onClick={(e) => e.stopPropagation()} className="inline-flex items-center">
                <CopyButton value={a.asset_tag} label="tag" />
              </span>
              <BrandTag brand={a.brand} />
            </div>
            <div className="text-[11px] text-slate-500 truncate max-w-[180px]">
              {a.model || a.category}
            </div>
          </div>
        </div>
      </td>

      {visibleCols.category && (
        <td className="py-3 px-4 font-semibold text-slate-700 whitespace-nowrap">{a.category}</td>
      )}

      {visibleCols.serial_number && (
        <td className="py-3 px-4 font-mono text-slate-700 tabular-nums whitespace-nowrap">
          <div className="inline-flex items-center gap-1">
            <span>{a.serial_number || '—'}</span>
            <CopyButton value={a.serial_number} label="número de serie" />
          </div>
        </td>
      )}

      {visibleCols.network && (
        <td className="py-3 px-4 font-mono text-[11px] text-slate-600 whitespace-nowrap">
          {a.ip_address || a.mac_address ? (
            <div className="space-y-0.5">
              {a.ip_address && (
                <div className="flex items-center gap-1">
                  <span className="text-slate-800 font-semibold">{a.ip_address}</span>
                  <CopyButton value={a.ip_address} label="IP" />
                </div>
              )}
              {a.mac_address && (
                <div className="flex items-center gap-1 text-[10px] text-slate-500">
                  <span>{a.mac_address}</span>
                  <CopyButton value={a.mac_address} label="MAC" />
                </div>
              )}
            </div>
          ) : (
            <span className="text-slate-400 italic">—</span>
          )}
        </td>
      )}

      {visibleCols.status && <td className="py-3 px-4 whitespace-nowrap">{getStatusBadge(a.status)}</td>}

      {visibleCols.custody && (
        <td className="py-3 px-4 whitespace-nowrap">
          {a.assigned_to_name ? (
            <span className="font-semibold text-slate-800">{a.assigned_to_name}</span>
          ) : a.assigned_to_workstation_name ? (
            <span className="inline-flex items-center gap-1.5 font-semibold text-[#4F46E5] bg-[#F3F2FF] border border-[#E4E2F8] px-2 py-0.5 rounded-md text-[11px]">
              <DesktopTower className="w-3.5 h-3.5 shrink-0" weight="duotone" />
              <span>{a.assigned_to_workstation_name}</span>
            </span>
          ) : (
            <span className="text-slate-400 italic">Sin asignar</span>
          )}
        </td>
      )}

      {visibleCols.location && (
        <td className="py-3 px-4 whitespace-nowrap">
          <div className="flex items-center gap-1.5">
            <span className="font-bold text-sky-800 bg-sky-50 px-2 py-0.5 rounded-md text-[10px] border border-sky-200">
              {a.location}
            </span>
            {a.department && (
              <span className="text-[11px] text-slate-600 font-medium truncate max-w-[130px]" title={a.department}>
                {a.department}
              </span>
            )}
          </div>
        </td>
      )}

      {visibleCols.last_audited_at && !hiddenColumns.includes('last_audited_at') && (
        <td className="py-3 px-4 text-slate-500 tabular-nums whitespace-nowrap">
          {a.last_audited_at ? (
            new Date(a.last_audited_at).toLocaleDateString('es-MX', {
              day: '2-digit',
              month: 'short',
              year: 'numeric',
            })
          ) : (
            <span className="text-amber-700 font-semibold text-[11px]">Sin auditar</span>
          )}
        </td>
      )}

      {visibleCols.invoice && !hiddenColumns.includes('invoice') && (
        <td className="py-3 px-4 whitespace-nowrap">
          {a.invoice_number || a.invoice_file_url || a.invoice_url ? (
            <div className="flex items-center gap-2">
              <div>
                <div className="font-mono font-bold text-slate-800 text-[11px]">
                  {a.invoice_number || 'Documento adjunto'}
                </div>
                {(a.invoice_vendor || (a.invoice_amount ?? 0) > 0) && (
                  <div className="text-[10px] text-slate-500 tabular-nums">
                    {a.invoice_vendor ? `${a.invoice_vendor}` : ''}
                    {a.invoice_vendor && (a.invoice_amount ?? 0) > 0 ? ' · ' : ''}
                    {(a.invoice_amount ?? 0) > 0
                      ? `${Number(a.invoice_amount).toLocaleString('es-MX', { minimumFractionDigits: 2 })} ${a.invoice_currency || 'MXN'}`
                      : ''}
                  </div>
                )}
              </div>
              {(a.invoice_file_url || a.invoice_url) && (
                <a
                  href={a.invoice_file_url || a.invoice_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Ver factura de ${a.asset_tag}`}
                  title="Abrir factura vinculada"
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#F3F2FF] border border-[#E4E2F8] text-[#4F46E5] hover:bg-[#E4E2F8] text-[10px] font-semibold transition"
                >
                  <FileText weight="duotone" className="w-3.5 h-3.5" />
                  <ArrowSquareOut weight="bold" className="w-3 h-3" />
                </a>
              )}
            </div>
          ) : (
            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
              Sin factura
            </span>
          )}
        </td>
      )}

      {renderActions && (
        <td className="py-3 pl-4 pr-5 text-right whitespace-nowrap">
          <div className="inline-flex items-center justify-end gap-1">{renderActions(a)}</div>
        </td>
      )}
    </tr>
  );

  return (
    <div className="bg-white rounded-2xl border border-[#E6E8F0] shadow-2xs overflow-hidden">
      {/* Toolbar superior estilo referencia (Title + Search instantáneo + Filter + Group + Sort + Columns + Export) */}
      <div className="px-5 py-4 border-b border-[#E6E8F0] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <h3 className="text-sm font-bold text-slate-900">{title}</h3>
          <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-[#F3F2FF] text-[#4F46E5] border border-[#E4E2F8] tabular-nums">
            {totalCount}
          </span>
          {categoriesFilter.length > 0 && (
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
              <span>Otros (&lt; 5%): {categoriesFilter.join(', ')}</span>
              <button
                type="button"
                onClick={() => {
                  setCategoriesFilter([]);
                  setPage(1);
                }}
                aria-label="Quitar filtro de categorías menores"
                className="text-amber-700 hover:text-rose-600"
              >
                <X weight="bold" className="w-3 h-3" />
              </button>
            </span>
          )}
          {(search || activeFilterCount > 0) && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-rose-600 px-2 py-0.5 rounded-lg hover:bg-rose-50 transition"
            >
              <X weight="bold" className="w-3 h-3" />
              <span>Limpiar</span>
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Búsqueda Instantánea */}
          <div className="relative flex-1 sm:flex-initial sm:w-64">
            <MagnifyingGlass
              weight="duotone"
              className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Buscar al instante (tag, serie, modelo...)"
              aria-label="Buscar activos al instante"
              className="w-full pl-9 pr-8 py-1.5 bg-[#F6F7FB] border border-[#E6E8F0] rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:bg-white transition"
            />
            {search && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setPage(1);
                }}
                aria-label="Limpiar búsqueda"
                className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-700"
              >
                <X weight="bold" className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Botón Filtros */}
          <button
            type="button"
            onClick={() => setFiltersOpen((o) => !o)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition ${
              filtersOpen || activeFilterCount > 0
                ? 'bg-[#F3F2FF] border-[#C7D2FE] text-[#4F46E5]'
                : 'bg-white border-[#E6E8F0] text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Funnel weight="duotone" className="w-3.5 h-3.5" />
            <span>Filtros</span>
            {activeFilterCount > 0 && (
              <span className="px-1.5 py-0.2 rounded-full bg-[#5B4FE9] text-white text-[10px] tabular-nums">
                {activeFilterCount}
              </span>
            )}
          </button>

          {/* Selector Agrupar por (Row Grouping) */}
          <div className="inline-flex items-center gap-1.5 bg-white border border-[#E6E8F0] rounded-xl px-2.5 py-1.5 text-xs">
            <Rows weight="duotone" className="w-3.5 h-3.5 text-slate-500" />
            <select
              value={groupBy}
              onChange={(e) => setGroupBy(e.target.value as GroupByOption)}
              aria-label="Agrupar filas por"
              className="bg-transparent font-semibold text-slate-700 text-xs focus:outline-none cursor-pointer"
            >
              <option value="none">Sin agrupar</option>
              <option value="category">Agrupar: Categoría</option>
              <option value="status">Agrupar: Estado</option>
              <option value="department">Agrupar: Depto / Site</option>
              <option value="location">Agrupar: Sede</option>
            </select>
          </div>

          {/* Selector Ordenar */}
          <div className="inline-flex items-center gap-1.5 bg-white border border-[#E6E8F0] rounded-xl px-2.5 py-1.5 text-xs">
            <ArrowsDownUp weight="duotone" className="w-3.5 h-3.5 text-slate-500" />
            <select
              value={sortField}
              onChange={(e) => {
                setSortField(e.target.value as SortField);
                setPage(1);
              }}
              aria-label="Ordenar por"
              className="bg-transparent font-semibold text-slate-700 text-xs focus:outline-none cursor-pointer"
            >
              <option value="asset_tag">Orden: Tag</option>
              <option value="category">Orden: Categoría</option>
              <option value="serial_number">Orden: Serie</option>
              <option value="status">Orden: Estado</option>
              <option value="assigned_to_name">Orden: Custodia</option>
            </select>
          </div>

          {/* Selector de Columnas */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setColumnsOpen((o) => !o)}
              aria-label="Administrar columnas"
              className="p-2 rounded-xl bg-white border border-[#E6E8F0] text-slate-600 hover:bg-slate-50 transition"
              title="Mostrar / ocultar columnas"
            >
              <Columns weight="duotone" className="w-4 h-4" />
            </button>
            {columnsOpen && (
              <div className="absolute right-0 mt-2 w-52 bg-white rounded-xl border border-[#E6E8F0] shadow-lg p-2.5 z-30 space-y-1">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 px-2 pb-1">
                  Columnas visibles
                </div>
                {OPTIONAL_COLUMNS.filter((c) => !hiddenColumns.includes(c.id)).map((col) => (
                  <label
                    key={col.id}
                    className="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-slate-50 text-xs text-slate-700 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={visibleCols[col.id]}
                      onChange={(e) =>
                        setVisibleCols((prev) => ({ ...prev, [col.id]: e.target.checked }))
                      }
                      className="rounded border-slate-300 text-[#5B4FE9]"
                    />
                    <span>{col.label}</span>
                  </label>
                ))}
              </div>
            )}
          </div>

          {/* Exportar Excel (.xlsx) */}
          <button
            type="button"
            onClick={exportExcel}
            disabled={exporting}
            aria-label="Exportar a Excel"
            title="Exportar vista filtrada a Excel (.xlsx)"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white border border-[#E6E8F0] text-slate-700 hover:bg-slate-50 transition text-xs font-semibold disabled:opacity-50"
          >
            <DownloadSimple weight="duotone" className="w-4 h-4 text-emerald-600" />
            <span>{exporting ? 'Exportando...' : 'Excel'}</span>
          </button>

          {headerActions}
        </div>
      </div>

      {/* Panel de Filtros Instantáneos */}
      {filtersOpen && (
        <div className="px-5 py-3 bg-[#F6F7FB] border-b border-[#E6E8F0] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <select
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setCategoriesFilter([]);
              setPage(1);
            }}
            aria-label="Filtrar por categoría"
            className="bg-white border border-[#E6E8F0] rounded-xl px-3 py-2 font-medium text-slate-700"
          >
            <option value="">Todas las Categorías</option>
            {uniqueCategories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filtrar por estado"
            className="bg-white border border-[#E6E8F0] rounded-xl px-3 py-2 font-medium text-slate-700"
          >
            <option value="">Todos los Estados</option>
            <option value="ASSIGNED">Asignado (ASSIGNED)</option>
            <option value="AVAILABLE">Disponible (AVAILABLE)</option>
            <option value="MAINTENANCE">Mantenimiento</option>
            <option value="RETIRED">Retirado</option>
            <option value="LOST">Extraviado</option>
          </select>

          <select
            value={locationFilter}
            onChange={(e) => {
              setLocationFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filtrar por sede"
            className="bg-white border border-[#E6E8F0] rounded-xl px-3 py-2 font-medium text-slate-700"
          >
            <option value="">Todas las Sedes</option>
            <option value="OPM">OPM</option>
            <option value="OMEX">OMEX</option>
          </select>

          <select
            value={departmentFilter}
            onChange={(e) => {
              setDepartmentFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filtrar por departamento o site"
            className="bg-white border border-[#E6E8F0] rounded-xl px-3 py-2 font-medium text-slate-700"
          >
            <option value="">Todos los Deptos / Sites</option>
            {uniqueDepartments.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Tabla con Primera Columna Fija */}
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="bg-[#F8FAFC] border-b border-[#E6E8F0] text-[11px] uppercase tracking-wider">
              <th className="sticky left-0 z-10 bg-[#F8FAFC] py-3 pl-5 pr-4 border-r border-slate-100 shadow-[2px_0_6px_-2px_rgba(15,23,42,0.06)]">
                {renderSortHeader('Activo & Tag', 'asset_tag')}
              </th>
              {visibleCols.category && (
                <th className="py-3 px-4">{renderSortHeader('Categoría', 'category')}</th>
              )}
              {visibleCols.serial_number && (
                <th className="py-3 px-4">{renderSortHeader('Número de Serie', 'serial_number')}</th>
              )}
              {visibleCols.network && (
                <th className="py-3 px-4 font-semibold text-slate-500 whitespace-nowrap">IP / MAC</th>
              )}
              {visibleCols.status && (
                <th className="py-3 px-4">{renderSortHeader('Estado', 'status')}</th>
              )}
              {visibleCols.custody && (
                <th className="py-3 px-4">{renderSortHeader('Custodia', 'assigned_to_name')}</th>
              )}
              {visibleCols.location && (
                <th className="py-3 px-4">{renderSortHeader('Sede / Área', 'location')}</th>
              )}
              {visibleCols.last_audited_at && !hiddenColumns.includes('last_audited_at') && (
                <th className="py-3 px-4">{renderSortHeader('Auditoría', 'last_audited_at')}</th>
              )}
              {visibleCols.invoice && !hiddenColumns.includes('invoice') && (
                <th className="py-3 px-4 font-semibold text-slate-500 whitespace-nowrap">Factura</th>
              )}
              {renderActions && (
                <th className="py-3 pl-4 pr-5 text-right font-semibold text-slate-500">{actionsHeaderLabel}</th>
              )}
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-100">
            {groupedRows ? (
              groupedRows.map(([groupName, items]) => {
                const isCollapsed = !!collapsedGroups[groupName];
                return (
                  <React.Fragment key={groupName}>
                    <tr
                      onClick={() =>
                        setCollapsedGroups((prev) => ({ ...prev, [groupName]: !prev[groupName] }))
                      }
                      className="bg-[#F6F7FB] hover:bg-slate-100 cursor-pointer transition"
                    >
                      <td colSpan={8} className="py-2.5 px-5 font-bold text-slate-800">
                        <div className="flex items-center gap-2">
                          {isCollapsed ? (
                            <CaretRight weight="bold" className="w-3.5 h-3.5 text-slate-500" />
                          ) : (
                            <CaretDown weight="bold" className="w-3.5 h-3.5 text-[#5B4FE9]" />
                          )}
                          <span>{groupName}</span>
                          <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
                            ({items.length})
                          </span>
                        </div>
                      </td>
                    </tr>
                    {!isCollapsed && items.map(renderRow)}
                  </React.Fragment>
                );
              })
            ) : (
              pagedAssets.map(renderRow)
            )}

            {!loading && totalCount === 0 && (
              <tr>
                <td colSpan={8} className="py-12 text-center text-slate-400 italic">
                  {emptyMessage}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Footer de Paginación */}
      {groupBy === 'none' && totalCount > 0 && (
        <div className="px-5 py-3 border-t border-[#E6E8F0] bg-[#FAFBFD] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-600">
          <div className="flex items-center gap-2">
            <span>Mostrar</span>
            <select
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setPage(1);
              }}
              aria-label="Filas por página"
              className="bg-white border border-[#E6E8F0] rounded-lg px-2 py-1 font-semibold text-slate-800"
            >
              <option value={15}>15</option>
              <option value={25}>25</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
            </select>
            <span>por página</span>
          </div>

          <div className="flex items-center gap-3">
            <span className="tabular-nums font-medium">
              {startIdx + 1}–{endIdx} de {totalCount}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                aria-label="Página anterior"
                className="p-1.5 rounded-lg bg-white border border-[#E6E8F0] text-slate-600 hover:bg-slate-50 disabled:opacity-40"
              >
                <CaretLeft weight="bold" className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                aria-label="Página siguiente"
                className="p-1.5 rounded-lg bg-white border border-[#E6E8F0] text-slate-600 hover:bg-slate-50 disabled:opacity-40"
              >
                <CaretRight weight="bold" className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
