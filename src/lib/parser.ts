import { L1_NAMES } from '../constants';
import { KeynoteEntry } from './transformer';
import { pad, cleanText } from './utils';

export const parseCSVPartidas = (data: string[][]): KeynoteEntry[] => {
  const entries: Map<string, KeynoteEntry> = new Map();
  
  data.forEach((row) => {
    if (!row || row.length === 0) return;
    const firstCol = (row[0] || '').toString().trim().toLowerCase();
    if (firstCol === '' || firstCol.startsWith('nivel') || firstCol === 'seccion' || firstCol === 'id') return;

    // Pad inputs to 2 digits. pad() handles A->A and 0->00.
    const colA = pad(row[0] || '0');
    const colB = pad(row[1] || '0');
    const colC = pad(row[2] || '0');
    const colD = pad(row[3] || '0');
    
    // Column E (index 4) is the strict name source for most levels
    const rawName = (row[4] || '').toString().trim();
    if (!rawName && row[0] !== '0' && !row[0]) return;
    
    // Clean name for levels 2-4
    const cleanName = cleanText(rawName, colA);
    
    // Determine level based on which columns are "00" or equivalent
    let depth = 4;
    if (colB === '00' && colC === '00' && colD === '00') depth = 1;
    else if (colC === '00' && colD === '00') depth = 2;
    else if (colD === '00') depth = 3;

    // Fixed codes: Nivel 1 is short, others are 4 segments
    const l1Code = colA; 
    const l2Code = `${colA} ${colB} 00 00`;
    const l3Code = `${colA} ${colB} ${colC} 00`;
    const l4Code = `${colA} ${colB} ${colC} ${colD}`;

    const levelCodes = [l1Code, l2Code, l3Code, l4Code];

    // Ensure all parent levels exist
    for (let i = 0; i < depth; i++) {
      const currentCode = levelCodes[i];
      const parentCode = i === 0 ? null : levelCodes[i - 1];
      const currentLevel = i + 1;
      const isActualRowLevel = (currentLevel === depth);

      if (!entries.has(currentCode) || isActualRowLevel) {
        let finalName = cleanName;
        
        // Rule 1: Level 1 name mapping override
        if (currentLevel === 1) {
          finalName = L1_NAMES[colA] || rawName || currentCode;
        }

        // Only overwrite name if it's the actual row level we are parsing
        const finalDisplayName = isActualRowLevel ? finalName : (entries.get(currentCode)?.name || finalName);
        const unit = isActualRowLevel ? (row[9] || '').toString().trim() : (entries.get(currentCode)?.unit || '');
        const tipo = isActualRowLevel ? (row[10] || '').toString().trim() : (entries.get(currentCode)?.tipo || '');

        entries.set(currentCode, {
          code: currentCode,
          name: finalDisplayName,
          unit: unit,
          tipo: tipo,
          columnK: tipo,
          parentCode: parentCode,
          level: currentLevel
        });
      }
    }
  });

  return Array.from(entries.values());
};
