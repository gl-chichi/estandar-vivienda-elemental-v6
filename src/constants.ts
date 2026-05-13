export const L1_NAMES: Record<string, string> = {
  '0': 'INFORMACIÓN GENERAL DEL PROYECTO',
  'A': 'SECCIÓN A: GASTO COMPLEMENTARIO, OBRA PROVISORIA Y TRABAJO PRELIMINAR',
  'B': 'SECCIÓN B: OBRA DE HABILITACIÓN DEL TERRENO',
  'C': 'SECCIÓN C: OBRA GRUESA',
  'D': 'SECCIÓN D: TERMINACIÓN',
  'E': 'SECCIÓN E: INSTALACIÓN',
  'F': 'SECCIÓN F: SISTEMA MECANICO DE TRANSPORTE',
  'H': 'SECCIÓN H: OBRA EXTERIOR',
  'I': 'SECCIÓN I: URBANIZACIÓN'
};

export const COMPONENTE_CATEGORIES = [
  "Muro perimetral",
  "Muro divisorio",
  "Techumbre",
  "Entrepiso",
  "Piso ventilado",
  "Muro interior",
  "Modulo estructural"
].sort((a, b) => a.localeCompare(b, 'es'));

// NOTA: Estas son las categorías para los componentes industrializados.
// Si deseas agregar o quitar categorías, hazlo en el arreglo de arriba.
// El sistema las ordena alfabéticamente de forma automática.
