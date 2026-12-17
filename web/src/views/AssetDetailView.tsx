import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Barcode,
  Wrench,
  PencilSimple,
  DesktopTower,
  Cube,
  UserCircle,
  ArrowsClockwise,
  ShieldCheck,
  CheckCircle,
  WarningCircle,
  Receipt,
  WifiHigh,
  Cpu,
  HardDrive,
  Monitor,
  Plug,
  Tag,
  ArrowSquareOut,
  CalendarBlank,
  Info,
  CaretRight,
  ImageSquare,
  UploadSimple,
  Copy,
  Check,
  X,
} from '@phosphor-icons/react';
import type { Icon as PhosphorIcon } from '@phosphor-icons/react';
import { api } from '../api';
import { Asset, AssetHistory, AssetStatus, MaintenanceRecord, NavigationOptions } from '../types';
import { NavView } from '../components/Sidebar';
import { HardwareIcon, BrandTag } from '../components/HardwareIcon';
import { CopyButton } from '../components/CopyButton';

interface AssetDetailViewProps {
  assetId: string;
  initialAsset?: Asset | null;
  backLabel?: string;
  hideAudit?: boolean;
  hideActions?: boolean;
  refreshKey?: number;
  onBack: () => void;
  onEdit?: (asset: Asset) => void;
  onPrintLabel?: (asset: Asset) => void;
  onOpenMaintenance?: (asset: Asset) => void;
  onNavigate?: (view: NavView, opts?: NavigationOptions) => void;
  onAssetUpdated?: (asset: Asset) => void;
}

interface TimelineNode {
  id: string;
  dateLabel: string;
  sortTime: number;
  title: string;
  subtitle: string;
  icon: PhosphorIcon;
  tone: 'indigo' | 'emerald' | 'amber' | 'rose' | 'sky';
  details: {
    badge: string;
    description: string;
    extraLabel?: string;
    extraUrl?: string;
  };
}

interface SpecCardItem {
  id: string;
  label: string;
  value: string;
  pillText: string;
  pillTone: 'emerald' | 'sky' | 'amber' | 'slate' | 'indigo';
  icon: PhosphorIcon;
  copyValue?: string;
}

const SPEC_LABELS: Record<string, string> = {
  ram: 'Memoria RAM',
  cpu: 'Procesador',
  storage: 'Almacenamiento',
  hostname: 'Hostname',
  os: 'Sistema Operativo',
  inches: 'Tamaño de Pantalla',
  resolution: 'Resolución',
  panel: 'Tipo de Panel',
  ports: 'Puertos',
  watts: 'Potencia',
  type: 'Tipo',
  connector: 'Conectividad',
};

const MONTH_NAMES_ES = [
  'Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun',
  'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic',
];

const parseTagDate = (
  assetTag?: string | null
): { displayLabel: string; isoDate: string; sortTime: number } | null => {
  if (!assetTag) return null;
  const match = assetTag.trim().toUpperCase().match(/^(?:[A-Z]{2,6}-)+(\d{2})(\d{2})(?=[A-Z]|-)/);
  if (!match) return null;

  const yy = parseInt(match[1], 10);
  const mm = parseInt(match[2], 10);
  if (yy < 15 || yy > 35 || mm < 1 || mm > 12) return null;

  const year = 2000 + yy;
  const isoDate = `${year}-${String(mm).padStart(2, '0')}-01`;
  const d = new Date(`${isoDate}T12:00:00`);
  return {
    displayLabel: `${MONTH_NAMES_ES[mm - 1]} ${year}`,
    isoDate,
    sortTime: d.getTime(),
  };
};

const buildIconPrompt = (asset: Asset): string => {
  const fullModel = `${asset.brand || ''} ${asset.model || ''}`.trim() || asset.category;
  const cat = (asset.category || '').toUpperCase();

  let subjectDetails = `an enterprise ${fullModel} (${asset.category.toLowerCase()})`;
  let angleDetails = 'Centered symmetrically in a clean frontal studio perspective with generous white margin around the device so it fits neatly inside a circular avatar crop.';

  if (cat === 'LAPTOP') {
    subjectDetails = `an open ${fullModel} business laptop`;
    angleDetails =
      'Centered symmetrically in a high-angle top-down frontal perspective (both the open display with an abstract deep-blue/indigo glass-wave wallpaper and the full keyboard/touchpad deck clearly visible), with generous white margin around the laptop so it fits neatly inside a circular avatar crop.';
  } else if (cat === 'MONITOR') {
    subjectDetails = `a ${fullModel} enterprise computer monitor on its stand`;
    angleDetails =
      'Centered symmetrically in a clean straight-on frontal perspective with a subtle deep-blue/indigo abstract wallpaper on screen and generous white margin so it fits neatly inside a circular avatar crop.';
  } else if (cat === 'PC' || cat === 'WORKSTATION') {
    subjectDetails = `a ${fullModel} enterprise desktop workstation tower`;
  } else if (cat === 'IMPRESORA' || cat === 'SCANNER') {
    subjectDetails = `a ${fullModel} corporate office ${cat === 'IMPRESORA' ? 'printer' : 'scanner'}`;
  } else if (cat === 'RADIO') {
    subjectDetails = `a ${fullModel} two-way industrial walkie-talkie radio with antenna`;
  }

  return [
    `Generate a clean, studio-grade 1:1 square product icon image of ${subjectDetails} on a pure solid white (#FFFFFF) background.`,
    `Exact angle and composition: ${angleDetails}`,
    `Hardware fidelity: accurate physical proportions, matte chassis color and finish of the real ${fullModel}, crisp studio product lighting.`,
    `Lighting & background: pure flat solid white (#FFFFFF) background with only an ultra-soft natural studio contact shadow directly beneath the device. NO circular border, NO grey circle frame, NO text, NO letters, NO logos, NO watermarks anywhere.`,
  ].join('\n');
};

const formatShortDate = (raw?: string | null): string => {
  if (!raw) return '—';
  const normalized = raw.length === 10 ? `${raw}T12:00:00` : raw;
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return raw;
  return d.toLocaleDateString('es-MX', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

const getWarrantySummary = (expiryRaw?: string | null) => {
  if (!expiryRaw) {
    return {
      expiryLabel: 'Sin registro',
      remainingLabel: '—',
      statusLabel: 'Sin garantía',
      statusClass: 'bg-slate-100 text-slate-600 border-slate-200',
    };
  }
  const expiry = new Date(expiryRaw.length === 10 ? `${expiryRaw}T23:59:59` : expiryRaw);
  if (Number.isNaN(expiry.getTime())) {
    return {
      expiryLabel: expiryRaw,
      remainingLabel: '—',
      statusLabel: 'Registrada',
      statusClass: 'bg-slate-100 text-slate-700 border-slate-200',
    };
  }

  const now = new Date();
  const diffMs = expiry.getTime() - now.getTime();
  const diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24));

  if (diffDays < 0) {
    const absDays = Math.abs(diffDays);
    return {
      expiryLabel: formatShortDate(expiryRaw),
      remainingLabel: absDays === 1 ? 'Venció hace 1 día' : `Venció hace ${absDays} días`,
      statusLabel: 'Vencida',
      statusClass: 'bg-rose-50 text-rose-700 border-rose-200',
    };
  }

  const months = Math.floor(diffDays / 30);
  const days = diffDays % 30;
  const remainingLabel =
    months > 0
      ? `${months} ${months === 1 ? 'mes' : 'meses'} ${String(days).padStart(2, '0')} días`
      : `${diffDays} ${diffDays === 1 ? 'día' : 'días'}`;

  if (diffDays <= 45) {
    return {
      expiryLabel: formatShortDate(expiryRaw),
      remainingLabel,
      statusLabel: 'Por vencer',
      statusClass: 'bg-amber-50 text-amber-800 border-amber-200',
    };
  }

  return {
    expiryLabel: formatShortDate(expiryRaw),
    remainingLabel,
    statusLabel: 'Vigente',
    statusClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  };
};

const getStatusBadge = (status: AssetStatus) => {
  switch (status) {
    case 'ASSIGNED':
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-sky-50 text-sky-700 border border-sky-200">
          Asignado
        </span>
      );
    case 'AVAILABLE':
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
          Disponible
        </span>
      );
    case 'MAINTENANCE':
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
          Mantenimiento
        </span>
      );
    case 'RETIRED':
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-600 border border-slate-200">
          Retirado
        </span>
      );
    case 'LOST':
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
          Extraviado
        </span>
      );
  }
};

const TONE_GRADIENTS: Record<TimelineNode['tone'], { from: string; to: string; shadow: string; badge: string }> = {
  indigo: {
    from: '#6D63F7',
    to: '#4A3FD8',
    shadow: 'rgba(91, 79, 233, 0.28)',
    badge: 'bg-[#F3F2FF] text-[#4F46E5] border-[#E4E2F8]',
  },
  emerald: {
    from: '#10B981',
    to: '#047857',
    shadow: 'rgba(16, 185, 129, 0.25)',
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  amber: {
    from: '#F59E0B',
    to: '#D97706',
    shadow: 'rgba(245, 158, 11, 0.26)',
    badge: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  rose: {
    from: '#F43F5E',
    to: '#BE123C',
    shadow: 'rgba(225, 29, 72, 0.26)',
    badge: 'bg-rose-50 text-rose-700 border-rose-200',
  },
  sky: {
    from: '#0EA5E9',
    to: '#0369A1',
    shadow: 'rgba(2, 132, 199, 0.26)',
    badge: 'bg-sky-50 text-sky-700 border-sky-200',
  },
};

const PILL_TONES: Record<SpecCardItem['pillTone'], string> = {
  emerald: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  sky: 'bg-sky-50 text-sky-700 border-sky-200',
  amber: 'bg-amber-50 text-amber-800 border-amber-200',
  slate: 'bg-slate-100 text-slate-600 border-slate-200',
  indigo: 'bg-[#F3F2FF] text-[#4F46E5] border-[#E4E2F8]',
};

export const AssetDetailView: React.FC<AssetDetailViewProps> = ({
  assetId,
  initialAsset = null,
  backLabel = 'Inventario',
  hideAudit = false,
  hideActions = false,
  refreshKey = 0,
  onBack,
  onEdit,
  onPrintLabel,
  onOpenMaintenance,
  onNavigate,
  onAssetUpdated,
}) => {
  const [asset, setAsset] = useState<Asset | null>(initialAsset);
  const [history, setHistory] = useState<AssetHistory[]>([]);
  const [maintenance, setMaintenance] = useState<MaintenanceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);

  // Modal de Subir Ícono por Modelo
  const [iconModalOpen, setIconModalOpen] = useState(false);
  const [iconFile, setIconFile] = useState<File | null>(null);
  const [iconPreviewUrl, setIconPreviewUrl] = useState<string | null>(null);
  const [uploadingIcon, setUploadingIcon] = useState(false);
  const [iconError, setIconError] = useState<string | null>(null);
  const [promptCopied, setPromptCopied] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    Promise.all([
      api.getAsset(assetId),
      api.getAssetHistory(assetId).catch(() => []),
      api.getMaintenanceRecords(assetId).catch(() => []),
    ])
      .then(([assetRes, historyRes, maintRes]) => {
        if (!active) return;
        setAsset(assetRes);
        setHistory(historyRes);
        setMaintenance(maintRes);
      })
      .catch((err: any) => {
        if (!active) return;
        setError(err?.message || 'No se pudo cargar la información del activo.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [assetId, refreshKey]);

  const specsObj = useMemo(() => {
    if (!asset?.specs || typeof asset.specs !== 'object') return {} as Record<string, any>;
    return asset.specs;
  }, [asset]);

  const tagDate = useMemo(() => parseTagDate(asset?.asset_tag), [asset?.asset_tag]);

  const acquisitionDateLabel = tagDate
    ? tagDate.displayLabel
    : formatShortDate(
        (typeof specsObj.start_date === 'string' && specsObj.start_date) || asset?.created_at || ''
      );

  const warranty = useMemo(() => getWarrantySummary(asset?.warranty_expiry), [asset?.warranty_expiry]);

  // Tarjetas dinámicas estilo "Especificaciones Técnicas y Red"
  const specCards = useMemo<SpecCardItem[]>(() => {
    if (!asset) return [];
    const cards: SpecCardItem[] = [];

    // 1. Siempre Red / Conectividad
    cards.push({
      id: 'network',
      label: 'Red e IP',
      value: asset.ip_address || 'Sin IP asignada',
      pillText: asset.mac_address ? `MAC ${asset.mac_address}` : 'Sin MAC registrada',
      pillTone: asset.ip_address || asset.mac_address ? 'sky' : 'slate',
      icon: WifiHigh,
      copyValue: asset.ip_address || asset.mac_address || undefined,
    });

    const cat = (asset.category || '').toUpperCase();
    if (cat === 'LAPTOP' || cat === 'PC') {
      cards.push({
        id: 'cpu',
        label: 'Procesador y Host',
        value: specsObj.cpu || 'Sin especificar',
        pillText: specsObj.hostname ? `Host: ${specsObj.hostname}` : 'Sin hostname',
        pillTone: specsObj.cpu ? 'indigo' : 'slate',
        icon: Cpu,
      });
      cards.push({
        id: 'memory',
        label: 'Memoria y Disco',
        value: specsObj.ram || 'Sin especificar',
        pillText: specsObj.storage || 'Almacenamiento N/D',
        pillTone: specsObj.ram || specsObj.storage ? 'emerald' : 'slate',
        icon: HardDrive,
      });
      cards.push({
        id: 'os',
        label: 'Sistema Operativo',
        value: specsObj.os || 'Sin especificar',
        pillText: asset.assigned_to_workstation_name ? 'Enrolado Workstation' : 'Configuración base',
        pillTone: specsObj.os ? 'emerald' : 'slate',
        icon: ShieldCheck,
      });
      return cards;
    }

    if (cat === 'MONITOR') {
      cards.push({
        id: 'display',
        label: 'Pantalla y Panel',
        value: specsObj.inches ? `${specsObj.inches}"` : 'Sin especificar',
        pillText: specsObj.panel || 'Panel estándar',
        pillTone: specsObj.inches ? 'indigo' : 'slate',
        icon: Monitor,
      });
      cards.push({
        id: 'res',
        label: 'Resolución',
        value: specsObj.resolution || 'Sin especificar',
        pillText: 'Display',
        pillTone: specsObj.resolution ? 'emerald' : 'slate',
        icon: Monitor,
      });
      cards.push({
        id: 'ports',
        label: 'Puertos',
        value: specsObj.ports || 'Sin especificar',
        pillText: 'Conectividad',
        pillTone: specsObj.ports ? 'sky' : 'slate',
        icon: Plug,
      });
      return cards;
    }

    // Otras categorías: mapear llaves reales de specs excluyendo start_date
    const otherEntries = Object.entries(specsObj).filter(
      ([k, v]) => k !== 'start_date' && v !== null && v !== undefined && String(v).trim() !== ''
    );
    otherEntries.slice(0, 3).forEach(([k, v]) => {
      cards.push({
        id: `spec-${k}`,
        label: SPEC_LABELS[k] || k.replace(/_/g, ' '),
        value: String(v),
        pillText: asset.category,
        pillTone: 'indigo',
        icon: Tag,
      });
    });

    if (cards.length < 4) {
      cards.push({
        id: 'custody-card',
        label: 'Resguardo',
        value: asset.assigned_to_name || asset.assigned_to_workstation_name || 'En Stock TI',
        pillText: asset.department || asset.location,
        pillTone: asset.assigned_to_name || asset.assigned_to_workstation_name ? 'emerald' : 'slate',
        icon: UserCircle,
      });
    }
    if (cards.length < 4) {
      cards.push({
        id: 'children-card',
        label: 'Periféricos Asociados',
        value:
          asset.children && asset.children.length > 0
            ? `${asset.children.length} equipo(s)`
            : 'Sin periféricos',
        pillText: asset.parent_asset_tag ? `Hijo de ${asset.parent_asset_tag}` : 'Nodo principal',
        pillTone: asset.children && asset.children.length > 0 ? 'indigo' : 'slate',
        icon: Plug,
      });
    }

    return cards;
  }, [asset, specsObj]);

  // Construcción cronológica de la línea de tiempo hexagonal
  const timelineNodes = useMemo<TimelineNode[]>(() => {
    if (!asset) return [];
    const nodes: TimelineNode[] = [];

    const filteredHistory = hideAudit
      ? history.filter((h) => h.action_type !== 'AUDIT_MATCH' && h.action_type !== 'AUDIT_DISCREPANCY')
      : history;

    filteredHistory.forEach((h) => {
      const ts = new Date(h.created_at).getTime() || 0;
      let title = 'Movimiento';
      let subtitle = h.notes || h.asset_tag || '';
      let icon: PhosphorIcon = ArrowsClockwise;
      let tone: TimelineNode['tone'] = 'indigo';
      let badge: string = h.action_type;

      switch (h.action_type) {
        case 'CREATE':
          title = 'Registro / Alta';
          subtitle = `Activo ${asset.asset_tag} ingresado`;
          icon = Cube;
          tone = 'indigo';
          badge = 'Alta';
          break;
        case 'ASSIGN':
          title = 'Asignación';
          subtitle = h.new_user_name || 'Asignado a custodia';
          icon = UserCircle;
          tone = 'sky';
          badge = 'Asignación';
          break;
        case 'UNASSIGN':
          title = 'Devolución';
          subtitle = h.previous_user_name ? `De ${h.previous_user_name}` : 'Devuelto a stock';
          icon = ArrowsClockwise;
          tone = 'indigo';
          badge = 'Desasignación';
          break;
        case 'SWAP':
          title = 'Cambio / Swap';
          subtitle = h.new_user_name || h.previous_user_name || 'Reemplazo de equipo';
          icon = ArrowsClockwise;
          tone = 'indigo';
          badge = 'Swap';
          break;
        case 'STATUS_CHANGE':
          title = 'Cambio de Estado';
          subtitle = h.notes || 'Actualización de estatus';
          icon = ShieldCheck;
          tone = h.notes.includes('MAINTENANCE') ? 'amber' : 'indigo';
          badge = 'Estado';
          break;
        case 'AUDIT_MATCH':
          title = 'Auditoría Verificada';
          subtitle = 'Conciliación física correcta';
          icon = CheckCircle;
          tone = 'emerald';
          badge = 'Auditoría OK';
          break;
        case 'AUDIT_DISCREPANCY':
          title = 'Discrepancia';
          subtitle = h.notes || 'Diferencia en auditoría';
          icon = WarningCircle;
          tone = 'rose';
          badge = 'Discrepancia';
          break;
        case 'INVOICE_LINKED':
          title = 'Factura Vinculada';
          subtitle = asset.invoice_number || h.notes || 'Registro fiscal';
          icon = Receipt;
          tone = 'emerald';
          badge = 'Finanzas';
          break;
      }

      if (subtitle.length > 28) {
        subtitle = subtitle.slice(0, 26) + '…';
      }

      const custodyTransition =
        h.previous_user_name || h.new_user_name
          ? ` (${h.previous_user_name || 'Stock'} → ${h.new_user_name || 'Stock'})`
          : '';

      const isCreate = h.action_type === 'CREATE';
      const eventDateLabel =
        isCreate && tagDate ? tagDate.displayLabel : formatShortDate(h.created_at);
      const eventSortTime =
        isCreate && tagDate ? tagDate.sortTime : ts;
      const eventDescription =
        isCreate && tagDate
          ? `${h.notes || title} · Fecha detectada por Asset Tag (${tagDate.displayLabel})`
          : `${h.notes || title}${custodyTransition}`;

      nodes.push({
        id: `his-${h.id}`,
        dateLabel: eventDateLabel,
        sortTime: eventSortTime,
        title,
        subtitle,
        icon,
        tone,
        details: {
          badge,
          description: eventDescription,
          extraLabel: h.responsiva_doc_path ? 'Ver responsiva firmada' : undefined,
          extraUrl: h.responsiva_doc_path || undefined,
        },
      });
    });

    maintenance.forEach((m) => {
      const dateStr = m.entry_date || m.created_at;
      const ts = new Date(dateStr.length === 10 ? `${dateStr}T12:00:00` : dateStr).getTime() || 0;
      nodes.push({
        id: `mnt-${m.id}`,
        dateLabel: formatShortDate(dateStr),
        sortTime: ts,
        title: `Mantenimiento`,
        subtitle: `${m.folio} · ${m.service_type.toLowerCase()}`,
        icon: Wrench,
        tone: m.status === 'COMPLETED' ? 'emerald' : 'amber',
        details: {
          badge: `${m.folio} · ${m.status}`,
          description: `${m.issue_description}${m.diagnosis ? ` — Diagnóstico: ${m.diagnosis}` : ''}${
            m.technician ? ` · Técnico: ${m.technician}` : ''
          }`,
        },
      });
    });

    nodes.sort((a, b) => a.sortTime - b.sortTime);

    // Nodo final: Estado actual del dispositivo
    let currentTitle = 'En Stock TI';
    let currentSub = `${asset.location}${asset.department ? ` · ${asset.department}` : ''}`;
    let currentTone: TimelineNode['tone'] = 'emerald';
    if (asset.status === 'ASSIGNED') {
      currentTitle = 'Asignación Activa';
      currentSub = asset.assigned_to_name || asset.assigned_to_workstation_name || currentSub;
      currentTone = 'indigo';
    } else if (asset.status === 'MAINTENANCE') {
      currentTitle = 'En Mantenimiento';
      currentTone = 'amber';
    } else if (asset.status === 'LOST' || asset.status === 'RETIRED') {
      currentTitle = asset.status === 'LOST' ? 'Extraviado' : 'Retirado';
      currentTone = 'rose';
    }

    nodes.push({
      id: 'current-state',
      dateLabel: 'Actual',
      sortTime: Number.MAX_SAFE_INTEGER,
      title: currentTitle,
      subtitle: currentSub.length > 28 ? currentSub.slice(0, 26) + '…' : currentSub,
      icon: asset.status === 'ASSIGNED' ? UserCircle : CheckCircle,
      tone: currentTone,
      details: {
        badge: 'Estado Actual',
        description: `${currentTitle}: ${
          asset.assigned_to_name
            ? `En resguardo de ${asset.assigned_to_name}`
            : asset.assigned_to_workstation_name
            ? `Vinculado a Workstation ${asset.assigned_to_workstation_name}`
            : `Ubicado en ${asset.location}${asset.department ? ` (${asset.department})` : ''}`
        }.`,
      },
    });

    return nodes;
  }, [asset, history, maintenance, hideAudit, tagDate]);

  const activeDetailNode = useMemo(() => {
    if (!timelineNodes.length) return null;
    return timelineNodes.find((n) => n.id === selectedNodeId) || null;
  }, [timelineNodes, selectedNodeId]);

  if (loading && !asset) {
    return (
      <div className="p-4 sm:p-8 max-w-6xl mx-auto">
        <div className="bg-white rounded-2xl border border-[#E6E8F0] p-10 text-center text-xs font-semibold text-slate-500">
          Cargando ficha del activo...
        </div>
      </div>
    );
  }

  if (error || !asset) {
    return (
      <div className="p-4 sm:p-8 max-w-6xl mx-auto space-y-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#5B4FE9]"
        >
          <ArrowLeft weight="bold" className="w-3.5 h-3.5" />
          <span>Volver a {backLabel}</span>
        </button>
        <div className="bg-white rounded-2xl border border-rose-200 p-6 text-xs text-rose-700 font-medium">
          {error || 'Activo no encontrado.'}
        </div>
      </div>
    );
  }

  const displayName = `${asset.brand || ''} ${asset.model || ''}`.trim() || asset.category;
  const hasInvoice = Boolean(
    asset.invoice_number || asset.invoice_vendor || asset.invoice_url || asset.invoice_file_url || (asset.invoice_amount ?? 0) > 0
  );

  return (
    <div className="p-4 sm:p-8 max-w-6xl mx-auto space-y-5">
      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-slate-500">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 font-semibold text-slate-500 hover:text-[#5B4FE9] transition"
        >
          <ArrowLeft weight="bold" className="w-3.5 h-3.5" />
          <span>{backLabel}</span>
        </button>
        <CaretRight weight="bold" className="w-3 h-3 text-slate-400" />
        <span className="font-mono font-bold text-slate-800 bg-white px-2.5 py-0.5 rounded-lg border border-[#E6E8F0]">
          {asset.asset_tag}
        </span>
      </nav>

      {/* Hero Header (como referencia: avatar circular + título + Edit pill) */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 py-1">
        <div className="flex items-center gap-4 min-w-0">
          <div className="w-16 h-16 rounded-full bg-white border border-[#E6E8F0] shadow-xs flex items-center justify-center shrink-0 overflow-hidden">
            {asset.icon_url ? (
              <img
                src={asset.icon_url}
                alt={displayName}
                className="w-full h-full object-contain p-1.5 bg-white"
              />
            ) : (
              <HardwareIcon category={asset.category} className="w-8 h-8" />
            )}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-display text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight truncate">
                {displayName} - <span className="font-mono">{asset.asset_tag}</span>
              </h1>
              <BrandTag brand={asset.brand} />
            </div>
            <p className="text-xs sm:text-sm text-slate-500 font-medium mt-0.5">
              {asset.category} · Sede {asset.location}
              {asset.department ? ` · ${asset.department}` : ''}
            </p>
          </div>
        </div>

        {!hideActions && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setIconFile(null);
                setIconPreviewUrl(null);
                setIconError(null);
                setPromptCopied(false);
                setIconModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white border border-[#E6E8F0] text-xs font-semibold text-slate-700 hover:bg-[#F3F2FF] hover:text-[#4F46E5] hover:border-[#C7D2FE] shadow-2xs transition active:scale-[0.98]"
            >
              <ImageSquare weight="duotone" className="w-4 h-4 text-[#5B4FE9]" />
              <span>Subir Ícono</span>
            </button>
            {onPrintLabel && (
              <button
                type="button"
                onClick={() => onPrintLabel(asset)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white border border-[#E6E8F0] text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:border-slate-300 shadow-2xs transition active:scale-[0.98]"
              >
                <Barcode weight="duotone" className="w-4 h-4 text-[#5B4FE9]" />
                <span>Etiqueta</span>
              </button>
            )}
            {onOpenMaintenance && (
              <button
                type="button"
                onClick={() => onOpenMaintenance(asset)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white border border-[#E6E8F0] text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:border-slate-300 shadow-2xs transition active:scale-[0.98]"
              >
                <Wrench weight="duotone" className="w-4 h-4 text-amber-600" />
                <span>Mantenimiento</span>
              </button>
            )}
            {onEdit && (
              <button
                type="button"
                onClick={() => onEdit(asset)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white border border-[#E6E8F0] text-xs font-bold text-slate-800 hover:bg-[#F3F2FF] hover:text-[#4F46E5] hover:border-[#C7D2FE] shadow-2xs transition active:scale-[0.98]"
              >
                <PencilSimple weight="duotone" className="w-4 h-4" />
                <span>Editar Activo</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Tarjeta 1: Detalles del Activo (5 columnas x 2 filas) */}
      <section className="bg-white rounded-2xl border border-[#E6E8F0] shadow-2xs p-6">
        <h3 className="font-display text-sm font-bold text-slate-900 mb-5">Detalles del Activo</h3>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-x-6 gap-y-5 text-xs">
          {/* Fila 1 */}
          <div className="relative group/tip min-w-0">
            <div className="text-[11px] font-medium text-slate-400 mb-1">Equipo / Modelo</div>
            <div className="font-semibold text-slate-900 truncate cursor-default">{displayName}</div>
            <div className="pointer-events-none opacity-0 group-hover/tip:opacity-100 transition-opacity absolute left-0 top-full mt-1.5 z-20 px-2.5 py-1.5 rounded-lg bg-slate-900 text-white text-[11px] font-medium whitespace-nowrap shadow-lg">
              {displayName}
            </div>
          </div>

          <div>
            <div className="text-[11px] font-medium text-slate-400 mb-1">Categoría</div>
            <div className="font-semibold text-slate-900">{asset.category}</div>
          </div>

          <div>
            <div className="text-[11px] font-medium text-slate-400 mb-1">Fecha de Ingreso</div>
            <div className="font-semibold text-slate-900 tabular-nums">
              {acquisitionDateLabel}
            </div>
          </div>

          <div>
            <div className="text-[11px] font-medium text-slate-400 mb-1">Estado</div>
            <div>{getStatusBadge(asset.status)}</div>
          </div>

          <div className="min-w-0">
            <div className="text-[11px] font-medium text-slate-400 mb-1">Asignado a</div>
            {asset.assigned_to_name ? (
              asset.assigned_to_user_id && onNavigate && !hideActions ? (
                <button
                  type="button"
                  onClick={() => onNavigate('users', { userId: asset.assigned_to_user_id! })}
                  className="font-semibold text-[#5B4FE9] hover:underline truncate text-left max-w-full block"
                  title="Ver colaborador"
                >
                  {asset.assigned_to_name}
                </button>
              ) : (
                <div className="font-semibold text-[#5B4FE9] truncate" title={asset.assigned_to_name}>
                  {asset.assigned_to_name}
                </div>
              )
            ) : asset.assigned_to_workstation_name ? (
              asset.assigned_to_workstation_id && onNavigate && !hideActions ? (
                <button
                  type="button"
                  onClick={() => onNavigate('workstations', { workstationId: asset.assigned_to_workstation_id! })}
                  className="inline-flex items-center gap-1 font-semibold text-[#5B4FE9] hover:underline truncate max-w-full"
                  title="Ver workstation"
                >
                  <DesktopTower weight="duotone" className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{asset.assigned_to_workstation_name}</span>
                </button>
              ) : (
                <div className="inline-flex items-center gap-1 font-semibold text-[#5B4FE9] truncate">
                  <DesktopTower weight="duotone" className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{asset.assigned_to_workstation_name}</span>
                </div>
              )
            ) : (
              <div className="font-medium text-slate-400 italic">En Stock</div>
            )}
          </div>

          {/* Fila 2 */}
          <div>
            <div className="text-[11px] font-medium text-slate-400 mb-1">Fabricante</div>
            <div className="font-semibold text-slate-900">{asset.brand || '—'}</div>
          </div>

          <div className="min-w-0">
            <div className="text-[11px] font-medium text-slate-400 mb-1">Ubicación / Área</div>
            <div className="font-semibold text-slate-900 truncate" title={`${asset.location} ${asset.department || ''}`}>
              <span>{asset.location}</span>
              {asset.department && (
                <>
                  <span> · </span>
                  {onNavigate && !hideActions ? (
                    <button
                      type="button"
                      onClick={() => onNavigate('departments', { departmentName: asset.department })}
                      className="text-[#5B4FE9] hover:underline font-semibold"
                      title="Ver departamento"
                    >
                      {asset.department}
                    </button>
                  ) : (
                    <span>{asset.department}</span>
                  )}
                </>
              )}
            </div>
          </div>

          <div>
            <div className="text-[11px] font-medium text-slate-400 mb-1">Asset Tag</div>
            <div className="inline-flex items-center gap-1 font-mono font-bold text-slate-900">
              <span>{asset.asset_tag}</span>
              <CopyButton value={asset.asset_tag} label="Asset Tag" />
            </div>
          </div>

          <div>
            <div className="text-[11px] font-medium text-slate-400 mb-1">Número de Serie</div>
            <div className="inline-flex items-center gap-1 font-mono font-semibold text-slate-900">
              <span className="truncate max-w-[140px]">{asset.serial_number || '—'}</span>
              <CopyButton value={asset.serial_number} label="Número de Serie" />
            </div>
          </div>

          <div>
            <div className="text-[11px] font-medium text-slate-400 mb-1">Asociación</div>
            {asset.parent_asset_tag ? (
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-indigo-50 text-[#4F46E5] border border-indigo-200 font-mono">
                Padre: {asset.parent_asset_tag}
              </span>
            ) : asset.children && asset.children.length > 0 ? (
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 tabular-nums">
                {asset.children.length} periférico(s)
              </span>
            ) : (
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-600 border border-slate-200">
                Equipo principal
              </span>
            )}
          </div>
        </div>
      </section>

      {/* Tarjeta 2: Especificaciones Técnicas y Red (4 mini-tarjetas) */}
      <section className="bg-white rounded-2xl border border-[#E6E8F0] shadow-2xs p-6 space-y-4">
        <h3 className="font-display text-sm font-bold text-slate-900">
          Especificaciones Técnicas y Red
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {specCards.map((card) => {
            const Icon = card.icon;
            return (
              <div
                key={card.id}
                className="rounded-xl bg-[#FAFBFD] border border-[#E6E8F0] p-4 flex flex-col justify-between gap-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
                    <Icon weight="duotone" className="w-4 h-4 text-[#5B4FE9] shrink-0" />
                    <span>{card.label}</span>
                  </div>
                  {card.copyValue && <CopyButton value={card.copyValue} label={card.label} />}
                </div>
                <div className="text-sm font-bold text-slate-900 truncate" title={card.value}>
                  {card.value}
                </div>
                <div>
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold border truncate max-w-full ${
                      PILL_TONES[card.pillTone]
                    }`}
                    title={card.pillText}
                  >
                    {card.pillText}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        {asset.children && asset.children.length > 0 && (
          <div className="pt-3 border-t border-[#E6E8F0]">
            <div className="text-xs font-bold text-slate-700 mb-2.5">
              Equipos y periféricos conectados ({asset.children.length})
            </div>
            <div className="flex flex-wrap gap-2">
              {asset.children.map((ch) => (
                <div
                  key={ch.id}
                  className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#F6F7FB] border border-[#E6E8F0] text-xs"
                >
                  <HardwareIcon category={ch.category} iconUrl={ch.icon_url} alt={ch.model || ch.asset_tag} className="w-4 h-4" />
                  <span className="font-mono font-bold text-slate-800">{ch.asset_tag}</span>
                  <span className="text-slate-500">{ch.model || ch.category}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Tarjeta 3: Historial del Dispositivo (Línea de tiempo hexagonal escalonada) */}
      <section className="bg-white rounded-2xl border border-[#E6E8F0] shadow-2xs p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-6">
          <div>
            <h3 className="font-display text-sm font-bold text-slate-900">
              Historial del Dispositivo
            </h3>
            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
              {timelineNodes.length} eventos registrados · Ciclo de vida y estado del equipo (clic en un ícono para ver detalle)
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
            <CalendarBlank weight="duotone" className="w-3.5 h-3.5" />
            <span>Cronológico</span>
          </span>
        </div>

        <div className="overflow-x-auto pb-4">
          <div className="inline-flex items-start min-w-full justify-start lg:justify-center px-4 py-2 gap-1 sm:gap-2">
            {timelineNodes.map((node, idx) => {
              const isTop = idx % 2 === 0;
              const Icon = node.icon;
              const toneStyle = TONE_GRADIENTS[node.tone];
              const isSelected = activeDetailNode?.id === node.id;
              const gradId = `hex-grad-${idx}-${node.tone}`;

              const labelBlock = (
                <div className="text-center w-32 px-1">
                  <div className="text-[11px] text-slate-400 font-medium tabular-nums">
                    {node.dateLabel}
                  </div>
                  <div className="text-xs font-bold text-slate-800 mt-0.5 leading-tight">
                    {node.title}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5 truncate" title={node.subtitle}>
                    {node.subtitle}
                  </div>
                </div>
              );

              const hexButton = (
                <button
                  type="button"
                  onClick={() =>
                    setSelectedNodeId((prev) => (prev === node.id ? null : node.id))
                  }
                  aria-label={`${node.title} (${node.dateLabel})`}
                  className={`relative w-24 h-24 flex items-center justify-center transition-transform duration-200 hover:-translate-y-1 hover:scale-105 active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#5B4FE9] rounded-2xl ${
                    isSelected ? 'scale-105' : ''
                  }`}
                  style={{
                    filter: `drop-shadow(0 8px 14px ${toneStyle.shadow})`,
                  }}
                >
                  <svg viewBox="0 0 100 100" className="w-full h-full">
                    <defs>
                      <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stopColor={toneStyle.from} />
                        <stop offset="100%" stopColor={toneStyle.to} />
                      </linearGradient>
                    </defs>
                    <path
                      d="M44 6.5 C47.7 4.3 52.3 4.3 56 6.5 L87 24.4 C90.7 26.5 93 30.5 93 34.8 L93 65.2 C93 69.5 90.7 73.5 87 75.6 L56 93.5 C52.3 95.7 47.7 95.7 44 93.5 L13 75.6 C9.3 73.5 7 69.5 7 65.2 L7 34.8 C7 30.5 9.3 26.5 13 24.4 Z"
                      fill={`url(#${gradId})`}
                      stroke={isSelected ? '#0F172A' : '#FFFFFF'}
                      strokeWidth={isSelected ? '3' : '1.5'}
                    />
                  </svg>
                  <Icon weight="duotone" className="w-8 h-8 text-white absolute pointer-events-none" />
                </button>
              );

              return (
                <div
                  key={node.id}
                  className={`flex flex-col items-center shrink-0 -mx-2 sm:-mx-1 ${
                    isTop ? 'mt-0' : 'mt-16'
                  }`}
                >
                  {isTop ? (
                    <>
                      <div className="mb-2 min-h-[54px] flex items-end justify-center">
                        {labelBlock}
                      </div>
                      {hexButton}
                    </>
                  ) : (
                    <>
                      {hexButton}
                      <div className="mt-2 min-h-[54px] flex items-start justify-center">
                        {labelBlock}
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Detalle expandido del evento seleccionado */}
        {activeDetailNode && (
          <div className="mt-4 rounded-xl bg-[#F6F7FB] border border-[#E6E8F0] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <Info weight="duotone" className="w-5 h-5 text-[#5B4FE9] shrink-0 mt-0.5" />
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-bold text-slate-900">{activeDetailNode.title}</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                      TONE_GRADIENTS[activeDetailNode.tone].badge
                    }`}
                  >
                    {activeDetailNode.details.badge}
                  </span>
                  <span className="text-[11px] font-mono text-slate-500">
                    {activeDetailNode.dateLabel}
                  </span>
                </div>
                <p className="text-xs text-slate-600 mt-1">{activeDetailNode.details.description}</p>
              </div>
            </div>
            {activeDetailNode.details.extraUrl && (
              <a
                href={activeDetailNode.details.extraUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-[#E6E8F0] text-xs font-semibold text-[#5B4FE9] hover:bg-[#F3F2FF] shrink-0"
              >
                <span>{activeDetailNode.details.extraLabel}</span>
                <ArrowSquareOut weight="bold" className="w-3.5 h-3.5" />
              </a>
            )}
          </div>
        )}
      </section>

      {/* Tarjeta 4: Ciclo de Vida, Garantía y Facturación */}
      <section className="bg-white rounded-2xl border border-[#E6E8F0] shadow-2xs p-6 space-y-5">
        <div>
          <h3 className="font-display text-sm font-bold text-slate-900 mb-4">
            Ciclo de Vida y Garantía del Fabricante
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-x-6 gap-y-4 text-xs">
            <div>
              <div className="text-[11px] font-medium text-slate-400 mb-1">
                {tagDate ? 'Ingreso (por Tag)' : 'Registro en Sistema'}
              </div>
              <div className="font-semibold text-slate-900 tabular-nums">
                {tagDate ? tagDate.displayLabel : formatShortDate(asset.created_at)}
              </div>
            </div>

            {!hideAudit ? (
              <div>
                <div className="text-[11px] font-medium text-slate-400 mb-1">Última Auditoría</div>
                <div className="font-semibold text-slate-900 tabular-nums">
                  {asset.last_audited_at ? formatShortDate(asset.last_audited_at) : 'Sin auditar'}
                </div>
              </div>
            ) : (
              <div>
                <div className="text-[11px] font-medium text-slate-400 mb-1">Registro en Sistema</div>
                <div className="font-semibold text-slate-900 tabular-nums">
                  {formatShortDate(asset.created_at)}
                </div>
              </div>
            )}

            <div>
              <div className="text-[11px] font-medium text-slate-400 mb-1">Vencimiento Garantía</div>
              <div className="font-semibold text-slate-900 tabular-nums">{warranty.expiryLabel}</div>
            </div>

            <div>
              <div className="text-[11px] font-medium text-slate-400 mb-1">Vigencia Restante</div>
              <div className="font-semibold text-slate-900 tabular-nums">{warranty.remainingLabel}</div>
            </div>

            <div>
              <div className="text-[11px] font-medium text-slate-400 mb-1">Estado Garantía</div>
              <span
                className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${warranty.statusClass}`}
              >
                {warranty.statusLabel}
              </span>
            </div>
          </div>
        </div>

        {hasInvoice && (
          <div className="pt-4 border-t border-[#E6E8F0]">
            <div className="flex items-center gap-2 mb-3">
              <Receipt weight="duotone" className="w-4 h-4 text-[#5B4FE9]" />
              <span className="text-xs font-bold text-slate-800">Facturación Vinculada</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-x-6 gap-y-3 text-xs items-center">
              <div>
                <div className="text-[11px] font-medium text-slate-400 mb-0.5">No. Factura</div>
                <div className="font-mono font-bold text-slate-900">
                  {asset.invoice_number || '—'}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-medium text-slate-400 mb-0.5">Proveedor</div>
                <div className="font-semibold text-slate-900 truncate">
                  {asset.invoice_vendor || '—'}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-medium text-slate-400 mb-0.5">Fecha Factura</div>
                <div className="font-semibold text-slate-900 tabular-nums">
                  {formatShortDate(asset.invoice_date)}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-medium text-slate-400 mb-0.5">Monto</div>
                <div className="font-bold text-slate-900 tabular-nums">
                  {(asset.invoice_amount ?? 0) > 0
                    ? `${Number(asset.invoice_amount).toLocaleString('es-MX', {
                        minimumFractionDigits: 2,
                      })} ${asset.invoice_currency || 'MXN'}`
                    : '—'}
                </div>
              </div>
              <div>
                {asset.invoice_file_url || asset.invoice_url ? (
                  <a
                    href={asset.invoice_file_url || asset.invoice_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F3F2FF] border border-[#E4E2F8] text-[#4F46E5] hover:bg-[#E4E2F8] text-xs font-semibold transition"
                  >
                    <span>Abrir factura</span>
                    <ArrowSquareOut weight="bold" className="w-3.5 h-3.5" />
                  </a>
                ) : (
                  <span className="text-[11px] text-slate-400">Sin enlace adjunto</span>
                )}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Modal Subir Ícono por Modelo + Copiar Prompt */}
      {iconModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl border border-[#E6E8F0] shadow-xl w-full max-w-lg overflow-hidden my-8">
            <div className="px-6 py-4 border-b border-[#E6E8F0] flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <ImageSquare weight="duotone" className="w-5 h-5 text-[#5B4FE9]" />
                <div>
                  <h4 className="font-display font-bold text-slate-900 text-sm">
                    Subir Ícono del Modelo
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    Modelo: <span className="font-semibold text-slate-700">{displayName}</span>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIconModalOpen(false)}
                aria-label="Cerrar modal"
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X weight="bold" className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              {iconError && (
                <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                  {iconError}
                </div>
              )}

              {/* Vista previa + Dropzone */}
              <div className="flex items-center gap-4">
                <div className="w-16 h-16 rounded-full bg-white border border-[#E6E8F0] shadow-xs flex items-center justify-center shrink-0 overflow-hidden">
                  {iconPreviewUrl || asset.icon_url ? (
                    <img
                      src={iconPreviewUrl || asset.icon_url}
                      alt={displayName}
                      className="w-full h-full object-contain p-1.5 bg-white"
                    />
                  ) : (
                    <HardwareIcon category={asset.category} className="w-8 h-8" />
                  )}
                </div>

                <label className="flex-1 flex items-center justify-between gap-2 px-4 py-3 rounded-xl border border-dashed border-[#C7D2FE] bg-[#F8F8FF] hover:bg-[#F3F2FF] cursor-pointer transition text-xs">
                  <div className="flex items-center gap-2.5 text-slate-700 truncate">
                    <UploadSimple weight="duotone" className="w-4 h-4 text-[#5B4FE9] shrink-0" />
                    <span className="truncate font-medium">
                      {iconFile ? iconFile.name : 'Seleccionar imagen PNG, JPG o WEBP...'}
                    </span>
                  </div>
                  <span className="text-[11px] font-bold text-[#5B4FE9] shrink-0">Explorar</span>
                  <input
                    type="file"
                    accept=".png,.jpg,.jpeg,.webp"
                    onChange={(e) => {
                      const f = e.target.files?.[0] || null;
                      setIconFile(f);
                      setIconError(null);
                      if (f) {
                        const reader = new FileReader();
                        reader.onload = () => setIconPreviewUrl(String(reader.result || ''));
                        reader.readAsDataURL(f);
                      } else {
                        setIconPreviewUrl(null);
                      }
                    }}
                    className="hidden"
                  />
                </label>
              </div>

              <div className="rounded-xl bg-[#F3F2FF] border border-[#E4E2F8] px-3.5 py-2 text-[11px] font-medium text-[#4F46E5]">
                Al guardar, este ícono se asignará automáticamente a todos los activos con modelo{' '}
                <span className="font-bold">{displayName}</span>.
              </div>

              {/* Prompt adaptado al dispositivo y modelo */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-800">
                    Prompt sugerido para generar el ícono ({displayName})
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(buildIconPrompt(asset));
                      setPromptCopied(true);
                      setTimeout(() => setPromptCopied(false), 1800);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-[#E6E8F0] hover:border-[#C7D2FE] hover:bg-[#F3F2FF] text-[11px] font-bold text-[#5B4FE9] transition"
                  >
                    {promptCopied ? (
                      <>
                        <Check weight="bold" className="w-3.5 h-3.5 text-emerald-600" />
                        <span className="text-emerald-700">Copiado</span>
                      </>
                    ) : (
                      <>
                        <Copy weight="duotone" className="w-3.5 h-3.5" />
                        <span>Copiar prompt</span>
                      </>
                    )}
                  </button>
                </div>
                <textarea
                  readOnly
                  rows={5}
                  value={buildIconPrompt(asset)}
                  onClick={(e) => (e.target as HTMLTextAreaElement).select()}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#F6F7FB] border border-[#E6E8F0] text-[11px] font-mono text-slate-700 leading-relaxed focus:outline-none focus:border-[#5B4FE9]"
                />
              </div>

              <div className="pt-3 border-t border-[#E6E8F0] flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIconModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-[#E6E8F0] text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={!iconFile || uploadingIcon}
                  onClick={async () => {
                    if (!iconFile) return;
                    setUploadingIcon(true);
                    setIconError(null);
                    try {
                      const updated = await api.uploadAssetIcon(asset.id, iconFile, true);
                      setAsset(updated);
                      onAssetUpdated?.(updated);
                      setIconModalOpen(false);
                    } catch (err: any) {
                      setIconError(err?.message || 'Error al subir el ícono');
                    } finally {
                      setUploadingIcon(false);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#5B4FE9] hover:bg-[#4B3FD8] disabled:opacity-50 text-white text-xs font-semibold shadow-xs transition"
                >
                  <CheckCircle weight="duotone" className="w-4 h-4" />
                  <span>{uploadingIcon ? 'Subiendo...' : 'Guardar Ícono'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
