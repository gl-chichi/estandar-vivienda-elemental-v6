import ExcelJS from 'exceljs';
import { saveAs } from 'file-saver';

interface SheetItem {
  instanceId: string;
  partidaId: string;
  customText: string;
  specification: string;
  isIndustrializado: boolean;
  customUM: string;
  unit?: string;
  tipo?: string;
  data: any; // KeynoteEntry
}

const formatUnit = (unit: string) => {
  if (!unit) return "";
  let formatted = unit.toLowerCase();
  const rules: { [key: string]: string } = {
    m2: "m²",
    m3: "m³",
  };
  return rules[formatted] || formatted;
};

export const exportToExcel = async (projectTitle: string, items: any[]) => {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Elemental App';
  workbook.lastModifiedBy = 'Elemental App';
  workbook.created = new Date();
  workbook.modified = new Date();

  // 1. Add "PRESUPUESTO DE OBRAS" sheet first
  const presupuestoSheet = workbook.addWorksheet('PRESUPUESTO DE OBRAS');
  presupuestoSheet.protect('elemental', {
    selectLockedCells: true,
    selectUnlockedCells: true,
    formatCells: true,
    formatColumns: true,
    formatRows: true,
  });
  
  // Helper for adding merged title cells
  const addMergedTitle = (sheet: ExcelJS.Worksheet, range: string, title: string, align: any = { horizontal: 'left' }) => {
    sheet.mergeCells(range);
    const cell = sheet.getCell(range.split(':')[0]);
    cell.value = (title || "").toUpperCase(); // Force uppercase
    cell.font = { bold: true, size: 11, name: 'Arial' };
    cell.alignment = align;
    cell.protection = { locked: true };
  };

  // Helper for placeholder/input text
  const setInputField = (sheet: ExcelJS.Worksheet, row: number, col: number, value: string, isPlaceholder: boolean = true) => {
    const cell = sheet.getCell(row, col);
    cell.value = (value || "").toUpperCase();
    cell.font = { 
      color: isPlaceholder ? { argb: 'FF999999' } : { argb: 'FF000000' }, 
      size: 11, 
      name: 'Arial',
      bold: !isPlaceholder 
    };
    cell.alignment = { horizontal: 'left', vertical: 'middle' };
    cell.protection = { locked: false }; // Allow editing
  };

  // Main Title
  addMergedTitle(presupuestoSheet, 'A1:J1', 'PRESUPUESTO DE OBRAS', { horizontal: 'center', vertical: 'middle' });
  presupuestoSheet.getCell('A1').font = { bold: true, size: 14, name: 'Arial' };

  // Left column information labels
  addMergedTitle(presupuestoSheet, 'A2:B2', 'PROGRAMA');
  addMergedTitle(presupuestoSheet, 'A3:B3', 'TIPO DE PROYECTO');
  addMergedTitle(presupuestoSheet, 'A6:B6', 'NOMBRE DE PROYECTO');
  addMergedTitle(presupuestoSheet, 'A7:B7', 'CODIGO DE PROYECTO');
  addMergedTitle(presupuestoSheet, 'A8:B8', 'REGION');
  addMergedTitle(presupuestoSheet, 'A9:B9', 'CALLE');
  addMergedTitle(presupuestoSheet, 'A10:B10', 'BLOCK');
  addMergedTitle(presupuestoSheet, 'A11:B11', 'POBLACION/VILLA');
  addMergedTitle(presupuestoSheet, 'A12:B12', 'N° DE FAMILIAS');
  addMergedTitle(presupuestoSheet, 'A13:B13', 'SUPERFICIE DE LA VIVIENDA');
  addMergedTitle(presupuestoSheet, 'A14:B14', 'EMPRESA CONSTRUCTORA');
  addMergedTitle(presupuestoSheet, 'A15:B15', 'ENTIDAD PATROCINANTE');
  addMergedTitle(presupuestoSheet, 'A16:B16', 'COMITÉ');

  // Input fields for left column
  setInputField(presupuestoSheet, 2, 3, '[INGRESE PROGRAMA]');
  setInputField(presupuestoSheet, 3, 3, '[INGRESE TIPO PROYECTO]');
  
  // Metadata collection for C6
  let c6Value = projectTitle;
  const item00010200 = items.find(it => it.data?.code === '00 01 02 00');
  if (item00010200 && item00010200.customText && item00010200.customText.trim() !== "") {
    c6Value = item00010200.customText;
  }
  const item00020100 = items.find(it => it.data?.code === '00 02 01 00');
  if (item00020100 && item00020100.customText && item00020100.customText.trim() !== "") {
    c6Value = item00020100.customText;
  }
  setInputField(presupuestoSheet, 6, 3, c6Value, false);

  setInputField(presupuestoSheet, 7, 3, '[INGRESE CODIGO]');
  setInputField(presupuestoSheet, 8, 3, '[INGRESE REGION]');
  setInputField(presupuestoSheet, 9, 3, '[INGRESE CALLE]');
  setInputField(presupuestoSheet, 10, 3, '[INGRESE BLOCK]');
  setInputField(presupuestoSheet, 11, 3, '[INGRESE POBLACION/VILLA]');
  setInputField(presupuestoSheet, 12, 3, '[INGRESE N° FAMILIAS]');
  setInputField(presupuestoSheet, 13, 3, '[INGRESE SUPERFICIE]');
  setInputField(presupuestoSheet, 14, 3, '[INGRESE EMPRESA]');
  setInputField(presupuestoSheet, 15, 3, '[INGRESE ENTIDAD]');
  setInputField(presupuestoSheet, 16, 3, '[INGRESE COMITE]');

  // Right column information labels
  addMergedTitle(presupuestoSheet, 'D9:E9', 'NUMERO');
  addMergedTitle(presupuestoSheet, 'D10:E10', 'DEPARTAMENTO');
  addMergedTitle(presupuestoSheet, 'D12:E12', 'TIPO DE VIVIENDA');
  addMergedTitle(presupuestoSheet, 'D14:E14', 'RUT EMPRESA CONSTRUCTORA');
  addMergedTitle(presupuestoSheet, 'D15:E15', 'RUT ENTIDAD PATROCINANTE');
  addMergedTitle(presupuestoSheet, 'D16:E16', 'RUT COMITE');

  // Input fields for right column
  setInputField(presupuestoSheet, 9, 6, '[N°]');
  setInputField(presupuestoSheet, 10, 6, '[DPTO]');
  setInputField(presupuestoSheet, 12, 6, '[TIPO VIVIENDA]');
  setInputField(presupuestoSheet, 14, 6, '[RUT EMPRESA]');
  setInputField(presupuestoSheet, 15, 6, '[RUT ENTIDAD]');
  setInputField(presupuestoSheet, 16, 6, '[RUT COMITE]');

  // Set some column widths for the first sheet
  presupuestoSheet.getColumn(1).width = 15;
  presupuestoSheet.getColumn(2).width = 15;
  presupuestoSheet.getColumn(3).width = 40;
  presupuestoSheet.getColumn(6).width = 25;

  // 2. Technical sections
  // Duplicate detection logic
  const partidaCounts: Record<string, number> = {};
  items.forEach(it => {
    partidaCounts[it.partidaId] = (partidaCounts[it.partidaId] || 0) + 1;
  });

  // Section title mapping
  const sectionTitles: Record<string, string> = {
    'A': 'SECCION A: GASTO COMPLEMENTARIO, OBRA PROVISORIA Y TRABAJO PRELIMINAR',
    'B': 'SECCION B: OBRA DE HABILITACIÓN DEL TERRENO',
    'C': 'SECCION C: OBRA GRUESA',
    'D': 'SECCION D: TERMINACION',
    'E': 'SECCION E: INSTALACIÓN',
    'F': 'SECCION F: SISTEMA MECANICO DE TRANSPORTE',
    'H': 'SECCION H: OBRA EXTERIOR',
    'I': 'SECCION I: URBANIZACIÓN'
  };

  const groupedByL1: Record<string, any[]> = {};
  
  items.forEach(item => {
    const l1Code = item.data.code.substring(0, 1); // Group by first letter A, B, C...
    if (!groupedByL1[l1Code]) {
      groupedByL1[l1Code] = [];
    }
    groupedByL1[l1Code].push(item);
  });

  // Sort L1 codes to create sheets in order
  const l1Codes = Object.keys(groupedByL1).sort();

  for (const l1Code of l1Codes) {
    const sectionItems = groupedByL1[l1Code];
    const customTitle = sectionTitles[l1Code] || `SECCIÓN ${l1Code}`;
    const worksheet = workbook.addWorksheet(l1Code); // Sheet name just the letter for brevity
    
    // Protect technical sheets
    worksheet.protect('elemental', {
      selectLockedCells: true,
      selectUnlockedCells: true,
      formatCells: true,
      formatColumns: true,
      formatRows: true,
    });

    // Each sheet must have the title of its section in cells A1:G1
    addMergedTitle(worksheet, 'A1:G1', customTitle, { horizontal: 'center', vertical: 'middle' });
    const titleRow = worksheet.getRow(1);
    titleRow.height = 35;
    worksheet.getCell('A1').font = { bold: true, size: 12, name: 'Arial' };

    // Define column headers at Row 2
    const headerRow = worksheet.getRow(2);
    headerRow.values = [
      'CÓDIGO PARTIDA',
      'NOMBRE PARTIDA',
      'INDICACIÓN',
      'UNIDAD',
      'CANTIDAD',
      'PRECIO UNITARIO UF',
      'PRECIO TOTAL UF'
    ];

    // Define column widths
    worksheet.getColumn(1).width = 20;
    worksheet.getColumn(2).width = 45;
    worksheet.getColumn(3).width = 60;
    worksheet.getColumn(4).width = 12;
    worksheet.getColumn(5).width = 15;
    worksheet.getColumn(6).width = 22;
    worksheet.getColumn(7).width = 22;

    // Style headers (Row 2)
    headerRow.eachCell((cell) => {
      cell.font = { bold: true, size: 11, name: 'Arial' };
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFEFEFEF' }
      };
      cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      cell.border = {
        top: { style: 'thin' },
        left: { style: 'thin' },
        bottom: { style: 'thin' },
        right: { style: 'thin' }
      };
      cell.protection = { locked: true };
    });

    // Add items starting from Row 3
    sectionItems.forEach((item, index) => {
      const rowNumber = index + 3;
      const isDuplicate = partidaCounts[item.partidaId] > 1;

      const rowData = [
        item.data.code,
        (item.data.name || "").toUpperCase(),
        (item.customText || "").toUpperCase(),
        (formatUnit(item.unit || item.data.unit || "")).toUpperCase(),
        '', // Qty empty (placeholder)
        '', // Price empty (placeholder)
        { formula: `E${rowNumber}*F${rowNumber}` }
      ];

      const row = worksheet.addRow(rowData);

      // Set placeholders for input cells and unlock them
      const qtyCell = row.getCell(5);
      qtyCell.value = '[CANTIDAD]';
      qtyCell.font = { color: { argb: 'FF999999' }, name: 'Arial', size: 11 };
      qtyCell.protection = { locked: false };
      
      const priceCell = row.getCell(6);
      priceCell.value = '[PRECIO UF]';
      priceCell.font = { color: { argb: 'FF999999' }, name: 'Arial', size: 11 };
      priceCell.protection = { locked: false };

      // Style based on level
      if (item.data.level === 1) {
          row.font = { bold: true, size: 12, name: 'Arial' };
          row.fill = {
              type: 'pattern',
              pattern: 'solid',
              fgColor: { argb: 'FFF5F5F5' }
          };
      } else if (item.data.level === 2) {
          row.font = { bold: true, size: 11, name: 'Arial' };
      } else {
          row.font = { size: 11, name: 'Arial' };
      }

      // If duplicate, apply green background
      if (isDuplicate) {
        row.eachCell((cell) => {
          cell.fill = {
            type: 'pattern',
            pattern: 'solid',
            fgColor: { argb: 'FFE8F5E9' } // Light green
          };
        });
      }

      // Border and general styling
      row.eachCell((cell, colNumber) => {
          if (!cell.font) cell.font = { size: 11, name: 'Arial' };
          else cell.font.name = 'Arial';

          // Lock all except Qty and Price (which are col 5 and 6)
          if (colNumber !== 5 && colNumber !== 6) {
            cell.protection = { locked: true };
          }

          cell.border = {
              top: { style: 'thin' },
              left: { style: 'thin' },
              bottom: { style: 'thin' },
              right: { style: 'thin' }
          };
          cell.alignment = { 
            wrapText: true, 
            vertical: 'middle', 
            horizontal: (colNumber >= 4) ? 'center' : 'left' 
          };
      });
      
      row.getCell(7).numFmt = '0.00'; // Total UF format
    });

    // Finalize column widths (ensure we don't exceed reasonable limits)
    worksheet.columns.forEach(column => {
        column.alignment = column.alignment || { vertical: 'middle' };
    });
  }

  // Generate Buffer
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  saveAs(blob, `Itemizado_${projectTitle.replace(/[\/\\?%*:|"<>]/g, '-')}.xlsx`);
};
