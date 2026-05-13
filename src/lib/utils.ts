export const pad = (val: string): string => {
  if (!val) return '00';
  let trimmed = val.toString().trim();
  if (!trimmed) return '00';
  
  // Nivel 1 specific overrides: 
  // "0" -> "00"
  if (trimmed === '0') return '00';
  
  // If it's a single letter (A-I), keep it as is
  if (/^[A-Ia-i]$/.test(trimmed)) {
    return trimmed.toUpperCase();
  }
  
  // Remove dots for numbers
  trimmed = trimmed.replace(/\./g, '');
  
  // If it's numeric, pad to 2 digits
  if (/^\d+$/.test(trimmed)) {
    return trimmed.padStart(2, '0');
  }
  
  return trimmed;
};

/**
 * Clean Column E text by removing leading section letters or code prefixes.
 * Ensures the name is "clean" as requested.
 */
export const cleanText = (text: string, section: string): string => {
  let cleaned = text.trim();
  
  // Check if it starts with the section letter followed by a space (e.g., "A ")
  if (section && cleaned.toUpperCase().startsWith(section.toUpperCase() + ' ')) {
    cleaned = cleaned.substring(section.length).trim();
  }
  
  // Remove any leading numbers/dots that look like a code index (e.g., "01. ", "01.01-")
  cleaned = cleaned.replace(/^[\d\.]+[\s\-]+/, '').trim();
  
  return cleaned;
};
