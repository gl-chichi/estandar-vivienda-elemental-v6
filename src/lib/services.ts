import { 
  collection, 
  addDoc, 
  setDoc,
  updateDoc, 
  deleteDoc, 
  doc, 
  getDocs, 
  getDoc,
  onSnapshot,
  query, 
  where, 
  serverTimestamp,
  writeBatch
} from 'firebase/firestore';
import { db, auth, OperationType, handleFirestoreError } from './firebase';
import { supabase } from './supabase';
import { pad, cleanText } from './utils';
import { L1_NAMES } from '../constants';
import { KeynoteEntry } from './transformer';

export const ProjectService = {
  subscribeProjects(userEmail: string, userId: string, onUpdate: (projects: any[]) => void) {
    const path = 'projects';
    const qOwner = query(collection(db, path), where('ownerId', '==', userId));
    const qCollab = query(collection(db, path), where('collaboratorEmails', 'array-contains', userEmail));

    let ownerDocs: any[] = [];
    let collabDocs: any[] = [];

    const mergeAndCallback = () => {
      const map = new Map();
      ownerDocs.forEach(d => map.set(d.id, { id: d.id, ...d.data() }));
      collabDocs.forEach(d => map.set(d.id, { id: d.id, ...d.data() }));
      const merged = Array.from(map.values()).sort((a: any, b: any) => 
        (b.updatedAt?.seconds || 0) - (a.updatedAt?.seconds || 0)
      );
      onUpdate(merged);
    };

    const unsubOwner = onSnapshot(qOwner, (snap) => {
      ownerDocs = snap.docs;
      mergeAndCallback();
    }, (e) => handleFirestoreError(e, OperationType.LIST, path));

    const unsubCollab = onSnapshot(qCollab, (snap) => {
      collabDocs = snap.docs;
      mergeAndCallback();
    }, (e) => handleFirestoreError(e, OperationType.LIST, path));

    return () => {
      unsubOwner();
      unsubCollab();
    };
  },

  async getProjects(userEmail: string, userId: string) {
    const path = 'projects';
    try {
      // Find projects where user is owner OR a collaborator email is in collaboratorEmails
      const qOwner = query(collection(db, path), where('ownerId', '==', userId));
      const qCollab = query(collection(db, path), where('collaboratorEmails', 'array-contains', userEmail));
      
      const [ownerSnap, collabSnap] = await Promise.all([getDocs(qOwner), getDocs(qCollab)]);
      
      const projectsMap = new Map();
      ownerSnap.docs.forEach(d => projectsMap.set(d.id, { id: d.id, ...d.data() }));
      collabSnap.docs.forEach(d => projectsMap.set(d.id, { id: d.id, ...d.data() }));
      
      return Array.from(projectsMap.values()).sort((a: any, b: any) => 
        (b.updatedAt?.seconds || 0) - (a.updatedAt?.seconds || 0)
      );
    } catch (e) {
      handleFirestoreError(e, OperationType.LIST, path);
      return [];
    }
  },

  getMasterCatalog: (() => {
    let cachedCatalog: KeynoteEntry[] | null = null;
    let loadingPromise: Promise<KeynoteEntry[]> | null = null;
    const CACHE_KEY = 'eett_master_catalog';
    const CACHE_TIME_KEY = 'eett_master_catalog_time';
    const TWENTY_FOUR_HOURS = 24 * 60 * 60 * 1000;

    return async function(): Promise<KeynoteEntry[]> {
      if (cachedCatalog) return cachedCatalog;
      if (loadingPromise) return loadingPromise;

      // Try local storage cache first
      try {
        const cachedStr = localStorage.getItem(CACHE_KEY);
        const cachedTime = localStorage.getItem(CACHE_TIME_KEY);
        if (cachedStr && cachedTime) {
          const time = parseInt(cachedTime, 10);
          if (Date.now() - time < TWENTY_FOUR_HOURS) {
            console.log('Usando catálogo maestro desde caché local.');
            cachedCatalog = JSON.parse(cachedStr);
            return cachedCatalog!;
          }
        }
      } catch (e) {
        console.warn('Error al leer caché local:', e);
      }

      loadingPromise = (async () => {
        try {
          console.log('Consultando tabla "NCH 1156" en Supabase...');
          const { data, error } = await supabase
            .from('NCH 1156')
            .select('SECCION, ELEMENTO, TITULO, SUBTITULO, "PARTID A", "UNIDAD 1", PRESUPUESTO');
          
          if (error) {
            console.error('Error de Supabase:', error);
            throw new Error(`Error de Supabase: ${error.message}`);
          }
          
          if (!data || data.length === 0) {
            console.warn('Supabase returned no data for "NCH 1156"');
            return [];
          }

          console.log(`Recibidos ${data.length} registros de Supabase. Procesando...`);
          const entries: Map<string, KeynoteEntry> = new Map();
          
          data.forEach((row: any) => {
            const colA = pad((row.SECCION ?? '0').toString());
            const colB = pad((row.ELEMENTO ?? '0').toString());
            const colC = pad((row.TITULO ?? '0').toString());
            const colD = pad((row.SUBTITULO ?? '0').toString());
            
            const rawName = (row['PARTID A'] ?? '').toString().trim();
            const cleanName = rawName ? cleanText(rawName, colA) : '';
            
            let depth = 4;
            if (colB === '00' && colC === '00' && colD === '00') depth = 1;
            else if (colC === '00' && colD === '00') depth = 2;
            else if (colD === '00') depth = 3;

            const l1Code = colA; 
            const l2Code = `${colA} ${colB} 00 00`;
            const l3Code = `${colA} ${colB} ${colC} 00`;
            const l4Code = `${colA} ${colB} ${colC} ${colD}`;

            const levelCodes = [l1Code, l2Code, l3Code, l4Code];

            for (let i = 0; i < depth; i++) {
              const currentCode = levelCodes[i];
              if (entries.has(currentCode) && i < depth - 1) continue;

              const parentCode = i === 0 ? null : levelCodes[i - 1];
              const currentLevel = i + 1;
              const isActualRowLevel = (currentLevel === depth);

              let finalName = cleanName;
              if (currentLevel === 1) {
                finalName = L1_NAMES[colA] || rawName || currentCode;
              }

              const existingEntry = entries.get(currentCode);
              const finalDisplayName = isActualRowLevel ? finalName : (existingEntry?.name || finalName);
              const unit = isActualRowLevel ? (row['UNIDAD 1'] ?? '').toString().trim() : (existingEntry?.unit || '');
              const tipo = isActualRowLevel ? (row.PRESUPUESTO ?? '').toString().trim() : (existingEntry?.tipo || '');

              entries.set(currentCode, {
                code: currentCode,
                name: finalDisplayName,
                unit: unit,
                tipo: tipo,
                columnK: tipo,
                parentCode: parentCode,
                level: currentLevel,
                id: currentCode 
              });
            }
          });

          cachedCatalog = Array.from(entries.values());
          
          // Save to local storage
          try {
            localStorage.setItem(CACHE_KEY, JSON.stringify(cachedCatalog));
            localStorage.setItem(CACHE_TIME_KEY, Date.now().toString());
          } catch (e) {
            console.warn('Error al guardar en caché local:', e);
          }

          loadingPromise = null;
          return cachedCatalog;
        } catch (err: any) {
          loadingPromise = null;
          console.error('Error detallado en getMasterCatalog:', err);
          throw err;
        }
      })();

      return loadingPromise;
    };
  })(),

  async createProject(userId: string, title: string, _catalog: any[], onProgress?: (p: number) => void, initialData?: any) {
    const path = 'projects';
    try {
      if (onProgress) onProgress(10);
      
      const projectId = crypto.randomUUID();
      const userEmail = auth.currentUser?.email || '';

      const baseData = {
        title,
        ownerId: userId,
        collaborators: [],
        collaboratorEmails: [],
        updatedBy: userId,
        updatedByEmail: userEmail,
        paperSize: initialData?.paperSize || 'A4',
        sheetItems: initialData?.sheetItems || [],
        customPartidas: [], 
        isLite: true
      };

      if (onProgress) onProgress(30);

      // Mirror in Firestore (Real-time and Source of Truth)
      const projectData = {
        ...baseData,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      };

      await setDoc(doc(db, path, projectId), projectData);
      
      if (onProgress) onProgress(100);
      return projectId;
    } catch (e: any) {
      console.error("Error en createProject:", e);
      handleFirestoreError(e, OperationType.CREATE, path);
    }
  },

  async exportProject(projectId: string) {
    try {
      const project = await this.getProject(projectId);
      const catalog = await this.getPartidas(projectId);
      
      if (!project) throw new Error("Proyecto no encontrado");
      
      const bundle = {
        version: "1.0",
        type: "EETT_PROJECT_EXPORT",
        project: {
          title: project.title,
          paperSize: project.paperSize || 'A4',
          sheetItems: project.sheetItems || []
        },
        catalog: catalog
      };
      
      return bundle;
    } catch (e) {
      handleFirestoreError(e, OperationType.GET, `projects/${projectId}`);
    }
  },

  async importProject(userId: string, bundle: any, onProgress?: (p: number) => void) {
    if (bundle.type !== "EETT_PROJECT_EXPORT") {
      throw new Error("Formato de archivo inválido. Debe ser un archivo exportado por esta aplicación.");
    }
    
    return await this.createProject(
      userId, 
      bundle.project.title + " (Importado)", 
      bundle.catalog,
      onProgress,
      bundle.project
    );
  },

  async updateProject(projectId: string, data: any) {
    const path = `projects/${projectId}`;
    try {
      const userId = auth.currentUser?.uid || '';
      const userEmail = auth.currentUser?.email || '';

      const updateData = { 
        ...data, 
        updatedBy: userId,
        updatedByEmail: userEmail,
        updatedAt: serverTimestamp()
      };

      // Source of Truth - Firestore
      const docRef = doc(db, 'projects', projectId);
      await updateDoc(docRef, updateData);

    } catch (e: any) {
      console.error("Error en updateProject:", e);
      handleFirestoreError(e, OperationType.UPDATE, path);
    }
  },

  async deleteProject(projectId: string) {
    const path = `projects/${projectId}`;
    try {
      // Delete in Firestore
      const projectRef = doc(db, 'projects', projectId);
      const catalogRef = doc(db, `projects/${projectId}/catalog/all`);
      
      const batch = writeBatch(db);
      batch.delete(projectRef);
      batch.delete(catalogRef);
      await batch.commit();

    } catch (e: any) {
      console.error("Error en deleteProject:", e);
      handleFirestoreError(e, OperationType.DELETE, path);
    }
  },

  async getProject(projectId: string): Promise<any> {
    const path = `projects/${projectId}`;
    try {
      const snapshot = await getDoc(doc(db, 'projects', projectId));
      return snapshot.exists() ? { id: snapshot.id, ...snapshot.data() } : null;
    } catch (e) {
      handleFirestoreError(e, OperationType.GET, path);
    }
  },

  async getPartidas(projectId: string): Promise<any[]> {
    try {
      // 1. Obtener catálogo maestro de Supabase
      const masterCatalog = await this.getMasterCatalog();
      
      // 2. Obtener metadata del proyecto para buscar partidas personalizadas
      const project = await this.getProject(projectId);
      const customPartidas = project?.customPartidas || [];
      
      // 3. Fusionar y retornar
      return [...masterCatalog, ...customPartidas];
    } catch (e) {
      console.error("Error al obtener partidas fusionadas:", e);
      return await this.getMasterCatalog(); // Fallback al maestro si falla algo
    }
  }
};
