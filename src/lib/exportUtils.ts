import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';

export function exportToCSV(filename: string, headers: string[], rows: (string | number)[][]) {
  const escape = (v: string | number) => {
    const str = String(v ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csv = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${filename}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

export function exportToExcel(
  filename: string,
  sheetName: string,
  headers: string[],
  rows: (string | number)[][]
) {
  const worksheet = XLSX.utils.aoa_to_sheet([headers, ...rows]);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName.slice(0, 31));
  XLSX.writeFile(workbook, `${filename}.xlsx`);
}

export function exportToPDF(
  filename: string,
  title: string,
  subtitle: string,
  headers: string[],
  rows: (string | number)[][]
) {
  const doc = new jsPDF({ orientation: headers.length > 6 ? 'landscape' : 'portrait' });
  doc.setFillColor(36, 59, 100); // SIMAS Navy #243B64
  doc.rect(0, 0, doc.internal.pageSize.getWidth(), 28, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(14);
  doc.text('SIMAS PESANTREN', 14, 12);
  doc.setFontSize(10);
  doc.setTextColor(198, 166, 107); // Muted Gold #C6A66B
  doc.text(title, 14, 19);
  doc.setFontSize(8);
  doc.setTextColor(245, 240, 230); // Soft Cream
  doc.text(subtitle, 14, 24);

  autoTable(doc, {
    head: [headers],
    body: rows.map((r) => r.map((c) => String(c ?? '-'))),
    startY: 34,
    theme: 'grid',
    headStyles: {
      fillColor: [36, 59, 100],
      textColor: [255, 255, 255],
      fontSize: 8.5,
    },
    bodyStyles: {
      textColor: [48, 52, 59],
      fontSize: 8,
    },
    alternateRowStyles: {
      fillColor: [245, 240, 230],
    },
  });

  doc.save(`${filename}.pdf`);
}
