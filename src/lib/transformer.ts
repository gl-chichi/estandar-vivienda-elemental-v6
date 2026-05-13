import { L1_NAMES } from '../constants';
import { pad } from './utils';

/**
 * Utility to transform CSV data to Revit Keynote format
 */

export interface KeynoteEntry {
  id?: string;
  code: string;
  name: string;
  parentCode: string | null;
  level: number;
  unit?: string;
  tipo?: string;
  columnK?: string;
  isCustom?: boolean;
}

export const transformCsvToKeynote = (data: string[][]): string => {
  const entries: Map<string, KeynoteEntry> = new Map();
  
  // Process each row
  data.forEach((row) => {
    if (!row || row.length === 0) return;

    // Skip potential header rows
    const firstCol = (row[0] || '').toString().trim().toLowerCase();
    if (firstCol === '' || firstCol.startsWith('nivel') || firstCol === 'seccion' || firstCol === 'id') return;

    const colA = row[0] ? pad(row[0]) : '00';
    const colB = row[1] ? pad(row[1]) : '';
    const colC = row[2] ? pad(row[2]) : '';
    const colD = row[3] ? pad(row[3]) : '';
    
    // Skip Section 0 as requested
    if (colA === '00' && (!row[1] && !row[2] && !row[3])) return;

    // Determine current row's level
    let depth = 0;
    if (row[3] && row[3].toString().trim()) depth = 4;
    else if (row[2] && row[2].toString().trim()) depth = 3;
    else if (row[1] && row[1].toString().trim()) depth = 2;
    else if (row[0] && row[0].toString().trim()) depth = 1;
    
    if (depth === 0) return;

    // Extract name - prioritize Column E (index 4)
    let name = row[4] ? row[4].toString().trim() : '';
    if (!name) {
      for (let i = 5; i < row.length; i++) {
          if (row[i] && row[i].toString().trim()) {
              name = row[i].toString().trim();
              break;
          }
      }
    }

    // Ancestry generation: Ensure every level has an entry
    const levelCodes = [
      colA, // L1
      `${colA} ${colB || '00'}`, // L2
      `${colA} ${colB || '00'} ${colC || '00'}`, // L3
      `${colA} ${colB || '00'} ${colC || '00'} ${colD || '00'}` // L4
    ];

    // Only process up to current depth
    for (let i = 0; i < depth; i++) {
      const currentCode = levelCodes[i];
      const parentCode = i === 0 ? null : levelCodes[i - 1];
      const isActualRow = (i === depth - 1);

      // Level 1 specific name override
      let finalName = isActualRow ? name : `(Grupo ${currentCode})`;
      if (i === 0 && L1_NAMES[currentCode]) {
        finalName = L1_NAMES[currentCode];
      }

      if (!entries.has(currentCode)) {
        entries.set(currentCode, {
          code: currentCode,
          name: finalName,
          parentCode: parentCode,
          level: i + 1,
          unit: isActualRow ? (row[9] || '').toString().trim() : ''
        });
      } else if (isActualRow && name) {
        // Update existing entry name if this row provides a specific name for a previously auto-created group
        const existing = entries.get(currentCode)!;
        if (existing.name.startsWith('(Grupo') || (i === 0 && L1_NAMES[currentCode])) {
          // Keep the L1_NAMES if it's level 1, otherwise update if it was a generic group name
          if (i === 0 && L1_NAMES[currentCode]) {
            existing.name = L1_NAMES[currentCode];
          } else if (existing.name.startsWith('(Grupo')) {
            existing.name = name;
          }
        }
        // Update unit if this is the actual row
        if (row[9]) existing.unit = (row[9] || '').toString().trim();
      }
    }
  });

  // Extract root categories (Level 1)
  const rootEntries = Array.from(entries.values())
    .filter(e => e.level === 1)
    .sort((a, b) => a.code.localeCompare(b.code));

  // Extract breakdown (Level 2+)
  const breakdownEntries = Array.from(entries.values())
    .filter(e => e.level > 1)
    .sort((a, b) => a.code.localeCompare(b.code));

  // Build Output String using CRLF
  let output = '';

  // Block 1: Root Categories
  rootEntries.forEach(e => {
    output += `${e.code}\t${e.name}\r\n`;
  });

  output += '\r\n';

  // Block 2: Hierarchical Breakdown
  breakdownEntries.forEach(e => {
    output += `${e.code}\t${e.name}\t${e.parentCode || ''}\r\n`;
  });

  return output;
};

export const transformPartidasToKeynote = (partidas: KeynoteEntry[]): string => {
  // Sort all entries
  const sortedPartidas = [...partidas].sort((a, b) => a.code.localeCompare(b.code));

  // Build Output String using CRLF
  let output = '';
  
  // Block 1: Root Categories (Level 1)
  sortedPartidas.filter(p => p.level === 1).forEach(p => {
    output += `${p.code}\t${p.name}\r\n`;
  });

  output += '\r\n';

  // Block 2: Hierarchical Breakdown (Level 2+)
  sortedPartidas.filter(p => p.level > 1).forEach(e => {
    output += `${e.code}\t${e.name}\t${e.parentCode || ''}\r\n`;
  });

  return output;
};
