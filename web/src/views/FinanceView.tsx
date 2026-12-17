import React, { useEffect, useMemo, useState } from 'react';
import {
  Receipt,
  CheckCircle,
  Clock,
  Plus,
  X,
  FileText,
  LinkSimple,
  ArrowSquareOut,
  WarningCircle,
} from '@phosphor-icons/react';
import { api } from '../api';
import { Asset, AuthAccount } from '../types';
import { AssetDataTable } from '../components/AssetDataTable';
import { AssetDetailView } from './AssetDetailView';

interface FinanceViewProps {
  account: AuthAccount;
}

export const FinanceView: React.FC<FinanceViewProps> = ({ account }) => {
  const [assets, setAssets] = useState<Asset[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedAsset, setSelectedAsset] = useState<Asset | null>(null);
  const [detailAsset, setDetailAsset] = useState<Asset | null>(null);
  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const [invoiceForm, setInvoiceForm] = useState({
    invoice_number: '',
    invoice_vendor: '',
    invoice_date: '',
    invoice_amount: '',
    invoice_currency: 'MXN',
    invoice_url: '',
    invoice_notes: '',
  });

  const canLinkInvoice =
    account.role === 'ADMIN' || account.can_create || account.can_edit;

  const loadAssets = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.getAssets();
      setAssets(data);
    } catch (err: any) {
      setError(err?.message || 'Error al cargar inventario para Finanzas');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAssets();
  }, []);

  const stats = useMemo(() => {
    const total = assets.length;
    const withInvoice = assets.filter(
      (a) => Boolean(a.invoice_number || a.invoice_file_url || a.invoice_url)
    ).length;
    return {
      total,
      withInvoice,
      pending: Math.max(0, total - withInvoice),
    };
  }, [assets]);

  const openInvoiceModal = (asset: Asset) => {
    setSelectedAsset(asset);
    setModalError(null);
    setInvoiceForm({
      invoice_number: asset.invoice_number || '',
      invoice_vendor: asset.invoice_vendor || '',
      invoice_date: asset.invoice_date || '',
      invoice_amount:
        asset.invoice_amount && asset.invoice_amount > 0
          ? String(asset.invoice_amount)
          : '',
      invoice_currency: asset.invoice_currency || 'MXN',
      invoice_url: asset.invoice_url || '',
      invoice_notes: asset.invoice_notes || '',
    });
  };

  const handleSaveInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAsset) return;
    setModalError(null);

    if (
      !invoiceForm.invoice_number.trim() &&
      !invoiceForm.invoice_url.trim() &&
      !selectedAsset.invoice_file_url
    ) {
      setModalError(
        'Ingresa al menos el número de factura o un enlace externo.'
      );
      return;
    }

    setSaving(true);
    try {
      const amountNum = parseFloat(invoiceForm.invoice_amount) || 0;
      const updated = await api.updateAssetInvoice(selectedAsset.id, {
        invoice_number: invoiceForm.invoice_number.trim(),
        invoice_vendor: invoiceForm.invoice_vendor.trim(),
        invoice_date: invoiceForm.invoice_date.trim(),
        invoice_amount: amountNum,
        invoice_currency: invoiceForm.invoice_currency || 'MXN',
        invoice_url: invoiceForm.invoice_url.trim(),
        invoice_notes: invoiceForm.invoice_notes.trim(),
      });

      setAssets((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
      setSelectedAsset(null);
    } catch (err: any) {
      setModalError(err?.message || 'Error al vincular factura');
    } finally {
      setSaving(false);
    }
  };

  if (detailAsset) {
    return (
      <AssetDetailView
        assetId={detailAsset.id}
        initialAsset={detailAsset}
        backLabel="Finanzas"
        hideAudit={true}
        hideActions={true}
        onBack={() => setDetailAsset(null)}
      />
    );
  }

  return (
    <div className="p-4 sm:p-8 max-w-7xl mx-auto space-y-6">
      {/* Tarjetas Resumen */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl border border-[#E6E8F0] p-5 shadow-2xs flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-slate-500">Total de Activos</p>
            <p className="text-2xl font-extrabold text-slate-900 mt-1 tabular-nums font-display">
              {stats.total}
            </p>
          </div>
          <div className="w-11 h-11 rounded-2xl bg-[#F3F2FF] border border-[#E4E2F8] flex items-center justify-center">
            <Receipt weight="duotone" className="w-6 h-6 text-[#5B4FE9]" />
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#E6E8F0] p-5 shadow-2xs flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-slate-500">Con Factura Vinculada</p>
            <p className="text-2xl font-extrabold text-emerald-700 mt-1 tabular-nums font-display">
              {stats.withInvoice}
            </p>
          </div>
          <div className="w-11 h-11 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-center">
            <CheckCircle weight="duotone" className="w-6 h-6 text-emerald-600" />
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#E6E8F0] p-5 shadow-2xs flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-slate-500">Sin Factura</p>
            <p className="text-2xl font-extrabold text-amber-700 mt-1 tabular-nums font-display">
              {stats.pending}
            </p>
          </div>
          <div className="w-11 h-11 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center">
            <Clock weight="duotone" className="w-6 h-6 text-amber-600" />
          </div>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2.5 rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs font-medium text-rose-700">
          <WarningCircle weight="duotone" className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Tabla compartida de Activos sin auditoría y con acción única '+' para vincular factura */}
      <AssetDataTable
        title="Inventario · Control de Facturas"
        assets={assets}
        loading={loading}
        onSelectAsset={(asset) => setDetailAsset(asset)}
        defaultColumns={['category', 'serial_number', 'status', 'custody', 'location', 'invoice']}
        hiddenColumns={['last_audited_at']}
        actionsHeaderLabel="Factura"
        includeInvoiceInExport={true}
        renderActions={
          canLinkInvoice
            ? (asset) => (
                <button
                  type="button"
                  onClick={() => openInvoiceModal(asset)}
                  aria-label={`Vincular factura a ${asset.asset_tag}`}
                  title={
                    asset.invoice_number || asset.invoice_file_url || asset.invoice_url
                      ? 'Editar o vincular factura'
                      : 'Vincular factura'
                  }
                  className="inline-flex items-center justify-center w-8 h-8 rounded-xl bg-[#F3F2FF] border border-[#E4E2F8] text-[#5B4FE9] hover:bg-[#5B4FE9] hover:text-white transition active:scale-[0.98]"
                >
                  <Plus weight="bold" className="w-4 h-4" />
                </button>
              )
            : undefined
        }
      />

      {/* Modal Vincular Factura */}
      {selectedAsset && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl border border-[#E6E8F0] shadow-xl w-full max-w-lg overflow-hidden my-8">
            <div className="px-6 py-4 border-b border-[#E6E8F0] flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Receipt weight="duotone" className="w-5 h-5 text-[#5B4FE9]" />
                <div>
                  <h4 className="font-display font-bold text-slate-900 text-sm">
                    Vincular Factura
                  </h4>
                  <p className="text-[11px] font-mono text-slate-500">
                    {selectedAsset.asset_tag} · {selectedAsset.brand} {selectedAsset.model}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedAsset(null)}
                aria-label="Cerrar modal"
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X weight="bold" className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveInvoice} className="p-6 space-y-4">
              {modalError && (
                <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                  {modalError}
                </div>
              )}

              <div className="rounded-xl bg-[#F6F7FB] border border-[#E6E8F0] px-3.5 py-2.5 flex items-center justify-between text-xs">
                <div>
                  <span className="text-slate-500">Serie: </span>
                  <span className="font-mono font-bold text-slate-800">
                    {selectedAsset.serial_number || '—'}
                  </span>
                </div>
                <span className="font-bold text-sky-800 bg-sky-50 px-2 py-0.5 rounded-md text-[10px] border border-sky-200">
                  {selectedAsset.location}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    No. / Folio de Factura
                  </label>
                  <input
                    type="text"
                    value={invoiceForm.invoice_number}
                    onChange={(e) =>
                      setInvoiceForm({ ...invoiceForm, invoice_number: e.target.value })
                    }
                    placeholder="ej. FAC-2026-0412"
                    className="w-full px-3 py-2 rounded-xl border border-[#E6E8F0] text-xs font-mono focus:outline-none focus:border-[#5B4FE9]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Proveedor
                  </label>
                  <input
                    type="text"
                    value={invoiceForm.invoice_vendor}
                    onChange={(e) =>
                      setInvoiceForm({ ...invoiceForm, invoice_vendor: e.target.value })
                    }
                    placeholder="ej. Dell México / CompuSoluciones"
                    className="w-full px-3 py-2 rounded-xl border border-[#E6E8F0] text-xs focus:outline-none focus:border-[#5B4FE9]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Fecha de Factura
                  </label>
                  <input
                    type="date"
                    value={invoiceForm.invoice_date}
                    onChange={(e) =>
                      setInvoiceForm({ ...invoiceForm, invoice_date: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-[#E6E8F0] text-xs focus:outline-none focus:border-[#5B4FE9]"
                  />
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div className="col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Monto
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={invoiceForm.invoice_amount}
                      onChange={(e) =>
                        setInvoiceForm({ ...invoiceForm, invoice_amount: e.target.value })
                      }
                      placeholder="0.00"
                      className="w-full px-3 py-2 rounded-xl border border-[#E6E8F0] text-xs tabular-nums focus:outline-none focus:border-[#5B4FE9]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Moneda
                    </label>
                    <select
                      value={invoiceForm.invoice_currency}
                      onChange={(e) =>
                        setInvoiceForm({ ...invoiceForm, invoice_currency: e.target.value })
                      }
                      className="w-full px-2 py-2 rounded-xl border border-[#E6E8F0] text-xs bg-white font-semibold focus:outline-none focus:border-[#5B4FE9]"
                    >
                      <option value="MXN">MXN</option>
                      <option value="USD">USD</option>
                      <option value="EUR">EUR</option>
                    </select>
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Enlace externo (SharePoint / Drive / Carpeta)
                </label>
                <div className="relative">
                  <LinkSimple
                    weight="duotone"
                    className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
                  />
                  <input
                    type="url"
                    value={invoiceForm.invoice_url}
                    onChange={(e) =>
                      setInvoiceForm({ ...invoiceForm, invoice_url: e.target.value })
                    }
                    placeholder="https://..."
                    className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#E6E8F0] text-xs focus:outline-none focus:border-[#5B4FE9]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Adjuntar archivo de factura (PDF, XML o imagen)
                </label>
                <div
                  aria-disabled="true"
                  className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border border-dashed border-slate-200 bg-slate-50 text-xs text-slate-400 cursor-not-allowed select-none"
                >
                  <div className="flex items-center gap-2 truncate">
                    <FileText weight="duotone" className="w-4 h-4 text-slate-400 shrink-0" />
                    <span className="truncate font-medium">
                      Carga de archivos PDF, XML o imagen
                    </span>
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-slate-200/80 text-slate-600 text-[10px] font-bold shrink-0">
                    No disponible por el momento
                  </span>
                </div>

                {selectedAsset.invoice_file_url && (
                  <a
                    href={selectedAsset.invoice_file_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-2 inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#5B4FE9] hover:underline"
                  >
                    <FileText weight="duotone" className="w-3.5 h-3.5" />
                    <span>Ver archivo actual adjunto</span>
                    <ArrowSquareOut weight="bold" className="w-3 h-3" />
                  </a>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Notas / Orden de compra (opcional)
                </label>
                <textarea
                  rows={2}
                  value={invoiceForm.invoice_notes}
                  onChange={(e) =>
                    setInvoiceForm({ ...invoiceForm, invoice_notes: e.target.value })
                  }
                  placeholder="OC, centro de costos o comentarios..."
                  className="w-full px-3 py-2 rounded-xl border border-[#E6E8F0] text-xs focus:outline-none focus:border-[#5B4FE9]"
                />
              </div>

              <div className="pt-3 border-t border-[#E6E8F0] flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedAsset(null)}
                  className="px-4 py-2 rounded-xl border border-[#E6E8F0] text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#5B4FE9] hover:bg-[#4B3FD8] disabled:opacity-60 text-white text-xs font-semibold shadow-xs transition"
                >
                  <CheckCircle weight="duotone" className="w-4 h-4" />
                  <span>{saving ? 'Guardando...' : 'Guardar Factura'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
