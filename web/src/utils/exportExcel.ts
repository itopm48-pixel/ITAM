import type { Asset } from '../types';

/**
 * Exporta una lista de activos a un archivo Excel (.xlsx) con formato de Tabla nativa
 * (encabezados estilizados, filtros automáticos, filas alternadas y ancho ajustado).
 */
export async function exportAssetsToExcel(
  assets: Asset[],
  filenamePrefix = 'activos',
  includeInvoice = false
): Promise<void> {
  const ExcelJSModule = await import('exceljs');
  const ExcelJS = ExcelJSModule.default ?? (ExcelJSModule as unknown as typeof import('exceljs'));

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Opti ITAM';
  workbook.created = new Date();

  const sheet = workbook.addWorksheet('Activos', {
    views: [{ state: 'frozen', ySplit: 1 }],
  });

  const headers = includeInvoice
    ? [
        'Tag',
        'Marca',
        'Modelo',
        'Categoría',
        'Serial',
        'Estado',
        'Custodia',
        'Sede',
        'Departamento',
        'Factura',
        'Proveedor',
        'Fecha Factura',
        'Monto',
        'Moneda',
        'Enlace Factura',
      ]
    : [
        'Tag',
        'Marca',
        'Modelo',
        'Categoría',
        'Serial',
        'IP',
        'MAC',
        'Estado',
        'Custodia',
        'Sede',
        'Departamento',
      ];

  const rows = assets.map((a) => {
    const custody =
      a.assigned_to_name ||
      (a.assigned_to_workstation_name ? `Workstation: ${a.assigned_to_workstation_name}` : 'En Stock');

    if (includeInvoice) {
      return [
        a.asset_tag || '',
        a.brand || '',
        a.model || '',
        a.category || '',
        a.serial_number || '',
        a.status || '',
        custody,
        a.location || '',
        a.department || '',
        a.invoice_number || '',
        a.invoice_vendor || '',
        a.invoice_date || '',
        a.invoice_amount || 0,
        a.invoice_currency || 'MXN',
        a.invoice_file_url || a.invoice_url || '',
      ];
    }

    return [
      a.asset_tag || '',
      a.brand || '',
      a.model || '',
      a.category || '',
      a.serial_number || '',
      a.ip_address || '',
      a.mac_address || '',
      a.status || '',
      custody,
      a.location || '',
      a.department || '',
    ];
  });

  if (rows.length > 0) {
    sheet.addTable({
      name: 'TablaActivos',
      ref: 'A1',
      headerRow: true,
      totalsRow: false,
      style: {
        theme: 'TableStyleMedium2',
        showRowStripes: true,
      },
      columns: headers.map((name) => ({
        name,
        filterButton: true,
      })),
      rows,
    });
  } else {
    sheet.addRow(headers);
  }

  // Estilo adicional de encabezados, alineación y ancho de columnas automático
  const headerRow = sheet.getRow(1);
  headerRow.height = 24;
  headerRow.eachCell((cell) => {
    cell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.alignment = { vertical: 'middle', horizontal: 'left' };
  });

  for (let colIdx = 1; colIdx <= headers.length; colIdx++) {
    let maxLen = headers[colIdx - 1].length + 3; // espacio para botón de filtro
    for (const r of rows) {
      const len = String(r[colIdx - 1] ?? '').length;
      if (len > maxLen) maxLen = len;
    }
    sheet.getColumn(colIdx).width = Math.min(Math.max(maxLen + 4, 12), 42);
  }

  sheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return;
    row.height = 20;
    row.eachCell((cell) => {
      cell.font = { name: 'Calibri', size: 10, color: { argb: 'FF1E293B' } };
      cell.alignment = { vertical: 'middle', horizontal: 'left' };
    });
  });

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${filenamePrefix}_${new Date().toISOString().slice(0, 10)}.xlsx`;
  link.click();
  URL.revokeObjectURL(url);
}
