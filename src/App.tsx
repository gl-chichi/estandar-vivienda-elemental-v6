import React, { useState, useEffect, useRef, useMemo, useCallback, Component } from "react";
import {
  auth,
  db,
  googleProvider,
  signInWithPopup,
  onAuthStateChanged,
  signOut as firebaseSignOut,
  browserPopupRedirectResolver,
  OperationType,
  handleFirestoreError
} from "./lib/firebase";
import { 
  onSnapshot, 
  doc, 
  getDoc,
  collection, 
  setDoc, 
  deleteDoc, 
  updateDoc, 
  serverTimestamp,
  deleteField 
} from "firebase/firestore";
import type { User } from "firebase/auth";
import {
  LogIn,
  Plus,
  LogOut,
  Folder,
  Trash2,
  Copy,
  Edit2,
  Pencil,
  Play,
  Search,
  ArrowRight,
  X,
  ChevronRight,
  ChevronDown,
  Download,
  Filter,
  ArrowLeft,
  Check,
  ChevronsUpDown,
  RefreshCcw,
  Minus,
  Undo2,
  Redo2,
  ChevronUp,
  FileText,
  FileType,
  FileSpreadsheet,
  Layout,
  Sparkles,
  Scale,
  BookOpen,
  Upload,
  Settings,
  Paperclip,
  Eye,
  Maximize,
  Box,
  Layers,
  GripVertical,
  MoveRight,
  ChevronLeft,
  ChevronsLeft,
  ChevronsRight,
  Indent,
  Info
} from "lucide-react";
import { motion, AnimatePresence, Reorder } from "motion/react";
import { pdf } from "@react-pdf/renderer";
import { EspecificacionesPDF } from "./components/EspecificacionesPDF";
import { ProjectService } from "./lib/services";
import { L1_NAMES, COMPONENTE_CATEGORIES } from "./constants.ts";
import { GeminiService } from "./lib/gemini";
import { KeynoteEntry, transformPartidasToKeynote } from "./lib/transformer";
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { exportToWord } from "./lib/wordExport";
import { exportToExcel } from "./lib/excelExport";
import * as pdfjs from "pdfjs-dist";
import pdfWorker from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { ELEMENTAL_LOGO_BASE64 } from "./lib/assets";

// Set worker source for pdfjs
pdfjs.GlobalWorkerOptions.workerSrc = pdfWorker;

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// --- Types ---
interface SheetItem {
  instanceId: string;
  partidaId: string;
  customText: string;
  specification: string;
  customUM: string;
  isIndustrializado: boolean;
  isCollapsed?: boolean;
  unit?: string;
  tipo?: string;
}

  const getInitials = (email: string) => {
    if (!email) return "?";
    const part = email.split("@")[0];
    const segments = part.split(/[._-]/);
    if (segments.length >= 2) {
      return (segments[0].charAt(0) + segments[1].charAt(0)).toUpperCase();
    }
    return part.substring(0, 2).toUpperCase();
  };

const formatUnit = (unit: string) => {
  if (!unit) return "";
  let formatted = unit.toLowerCase();
  const rules: { [key: string]: string } = {
    m2: "m²",
    m3: "m³",
  };
  return rules[formatted] || formatted;
};

const AutoResizeTextarea = ({
  value,
  onChange,
  onFocus,
  onBlur,
  placeholder,
  className,
  style,
  autoFocus,
  spellCheck = true,
  lang = "es",
  readOnly,
}: {
  value: string;
  onChange: (val: string) => void;
  onFocus?: (e: React.FocusEvent<HTMLTextAreaElement>) => void;
  onBlur?: (e: React.FocusEvent<HTMLTextAreaElement>) => void;
  placeholder?: string;
  className?: string;
  style?: React.CSSProperties;
  autoFocus?: boolean;
  spellCheck?: boolean;
  lang?: string;
  readOnly?: boolean;
}) => {
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = "inherit";
      textareaRef.current.style.height = `${textareaRef.current.scrollHeight}px`;
    }
  }, [value]);

  return (
    <textarea
      ref={textareaRef}
      value={value}
      autoFocus={autoFocus}
      spellCheck={spellCheck}
      lang={lang}
      readOnly={readOnly}
      onChange={(e) => {
        onChange(e.target.value);
      }}
      onFocus={onFocus}
      onBlur={onBlur}
      placeholder={placeholder}
      className={className}
      style={{ ...style, resize: "none", overflow: "hidden" }}
    />
  );
};

interface Collaborator {
  email: string;
  role: "viewer" | "editor";
  access: "all" | "partial";
  allowedPartidas: string[];
}

interface Project {
  id: string;
  title: string;
  ownerId: string;
  collaborators: Collaborator[];
  collaboratorEmails: string[];
  createdAt: any;
  updatedAt: any;
  updatedBy?: string;
  updatedByEmail?: string;
  paperSize: string;
  sheetItems?: SheetItem[];
}

// --- Components ---

const Button = ({
  className,
  variant = "primary",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger";
}) => {
  const variants = {
    primary: "bg-[#1A1A1A] text-white hover:bg-black",
    secondary:
      "bg-white border border-[#D1D1CF] text-[#1A1A1A] hover:bg-[#F4F4F2]",
    ghost: "text-[#666] hover:text-[#1A1A1A] hover:bg-[#F4F4F2]",
    danger: "text-rose-500 hover:bg-rose-50",
  };
  return (
    <button
      className={cn(
        "px-4 py-2 rounded-[2px] text-[12px] font-bold uppercase tracking-wider transition-all disabled:opacity-50",
        variants[variant],
        className,
      )}
      {...props}
    />
  );
};

const Input = ({
  className,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement>) => (
  <input
    className={cn(
      "w-full px-4 py-3 bg-[#F9F9F9] border border-[#D1D1CF] rounded-[2px] text-[13px] focus:outline-none focus:border-[#1A1A1A] transition-colors",
      className,
    )}
    {...props}
  />
);

// --- Error Boundary ---
interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: any;
}

class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public state: ErrorBoundaryState = { hasError: false, error: null };

  constructor(props: ErrorBoundaryProps) {
    super(props);
  }

  static getDerivedStateFromError(error: any): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: any, errorInfo: any) {
    console.error("ErrorBoundary caught an error", error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="h-screen w-full flex flex-col items-center justify-center p-10 bg-white">
          <div className="max-w-md text-center space-y-6">
            <h1 className="text-[24px] font-bold text-rose-500 uppercase font-sans">Ups, algo salió mal</h1>
            <p className="text-[14px] text-zinc-600 font-sans leading-relaxed">
              La aplicación ha encontrado un error inesperado. Hemos registrado el problema e intentaremos solucionarlo pronto.
            </p>
            <div className="p-4 bg-zinc-50 border border-zinc-200 rounded-lg text-left">
              <p className="text-[10px] font-mono whitespace-pre-wrap break-all opacity-70">
                {String(this.state.error?.message || this.state.error)}
              </p>
            </div>
            <button
              onClick={() => window.location.reload()}
              className="px-6 py-2 bg-black text-white rounded-xl text-[12px] font-sans hover:bg-zinc-800 transition-all"
            >
              Recargar aplicación
            </button>
          </div>
        </div>
      );
    }

    return (this as any).props.children;
  }
}

// --- MAIN APP ---

export default function App() {
  return (
    <ErrorBoundary>
      <AppContent />
    </ErrorBoundary>
  );
}

function AppContent() {
  useEffect(() => {
    document.title = "Especificaciones Tecnicas ELEMENTAL";
  }, []);

  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<"dashboard" | "editor">("dashboard");
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [showPickerFor, setShowPickerFor] = useState<string | null>(null);
  const [pickerSearch, setPickerSearch] = useState("");

  const [loginError, setLoginError] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [notification, setNotification] = useState<{message: string, type: 'error' | 'success'} | null>(null);

  const isInIframe = useMemo(() => {
    try {
      return window.self !== window.top;
    } catch (e) {
      return true;
    }
  }, []);

    useEffect(() => {
      console.log("App mounted, setting up auth listener...");
      const unsubscribe = onAuthStateChanged(auth, (u) => {
        console.log("Auth state changed:", u ? u.email : "no user");
        setUser(u);
        setLoading(false);
        
        // Auto-load project if in URL
        const params = new URLSearchParams(window.location.search);
        const pId = params.get("project");
        if (pId && u) {
          setActiveProjectId(pId);
          setView("editor");
        }
      }, (error) => {
        console.error("Auth helper error:", error);
        setLoading(false);
      });
  
      // Aumento del tiempo de espera a 12 segundos para conexiones lentas
      const timer = setTimeout(() => {
        setLoading((prev) => {
          if (prev) {
            console.warn("Auth check timed out after 12s, reaching fallback state");
            return false;
          }
          return prev;
        });
      }, 12000);
  
      return () => {
        unsubscribe();
        clearTimeout(timer);
      };
    }, []);

  const login = async () => {
    if (isLoggingIn) return;

    // Verificar configuración antes de intentar
    const config = (auth.app.options as any);
    const missingKeys = [];
    if (!config.apiKey || config.apiKey.trim() === '' || config.apiKey.includes('remixed')) missingKeys.push('VITE_FIREBASE_API_KEY');
    if (!config.authDomain || config.authDomain.trim() === '' || config.authDomain.includes('remixed')) missingKeys.push('VITE_FIREBASE_AUTH_DOMAIN');

    if (missingKeys.length > 0) {
      setLoginError(`Configuración incompleta. Faltan las siguientes variables en los Secrets: ${missingKeys.join(', ')}. Por favor, configúralas en el panel de Secrets de AI Studio.`);
      return;
    }

    try {
      setIsLoggingIn(true);
      setLoginError(null);
      console.log("Iniciando login con Google...");
      
      let loginCompleted = false;
      const loginTimeout = setTimeout(() => {
        if (!loginCompleted) {
          setIsLoggingIn(false);
          setLoginError("La autenticación está tomando demasiado tiempo. Por favor, asegúrate de que los popups estén habilitados y vuelve a intentarlo.");
        }
      }, 30000);

      await signInWithPopup(auth, googleProvider, browserPopupRedirectResolver);
      loginCompleted = true;
      clearTimeout(loginTimeout);
    } catch (error: any) {
      console.error("Login detail log:", error);
      
      let friendlyMessage = "Error al iniciar sesión. Intenta de nuevo.";
      
      if (error.code === 'auth/popup-blocked') {
        friendlyMessage = "El navegador bloqueó la ventana de acceso. Por favor, habilita los popups.";
      } else if (error.code === 'auth/unauthorized-domain') {
        friendlyMessage = "Dominio no autorizado en la consola de Firebase.";
      } else if (error.code === 'auth/popup-closed-by-user') {
        // No mostrar error si el usuario cerró la ventana intencionalmente
        console.log("El usuario cerró el popup de autenticación.");
        return; 
      } else if (error.code === 'auth/cancelled-popup-request') {
        // No mostrar error alarmante si es solo una cancelación por nueva petición
        console.log("Petición de popup cancelada (posible doble clic o cierre rápido)");
        return; 
      } else if (error.code === 'auth/network-request-failed') {
        friendlyMessage = "Error de red. Revisa tu conexión.";
      } else if (error.message && error.message.includes('client secret is invalid')) {
        friendlyMessage = "Error de configuración: Client Secret inválido.";
      }
      
      setLoginError(friendlyMessage);
    } finally {
      setIsLoggingIn(false);
    }
  };
  const logout = () => firebaseSignOut(auth);

  if (loading)
    return (
      <div className="h-screen w-full flex flex-col items-center justify-center gap-4 bg-white">
        <div className="w-12 h-12 border-2 border-zinc-100 border-t-black rounded-full animate-spin" />
        <div className="font-sans text-[10px] uppercase tracking-[0.2em] text-zinc-400">
          Iniciando sistema...
        </div>
      </div>
    );

  if (!user) {
    return (
      <div className="h-screen w-full flex flex-col items-center justify-center bg-white p-6">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="w-full max-w-sm bg-white p-10 flex flex-col items-center gap-8"
        >
          <div className="flex items-center justify-center w-full">
            <img src={ELEMENTAL_LOGO_BASE64} alt="Logo" className="w-[146.594px] h-[14.3281px] object-contain" />
          </div>
          <p className="text-[12px] text-black text-center leading-relaxed font-sans">
            Especificaciones técnicas<br />
            Estándar NCh 1156
          </p>
          <button
            onClick={login}
            disabled={isLoggingIn}
            className="w-full flex items-center justify-center gap-2.5 bg-black text-white py-2.5 rounded-xl text-[12px] font-normal tracking-tight hover:bg-zinc-800 transition-all shadow-sm active:scale-[0.98] disabled:opacity-70 disabled:cursor-not-allowed font-sans"
          >
            {isLoggingIn ? (
              <RefreshCcw size={14} className="animate-spin" />
            ) : (
              <LogIn size={14} />
            )}
            {isLoggingIn ? "Autenticando..." : "Ingresar"}
          </button>
          {loginError && (
            <div className="mt-4 flex flex-col gap-3 w-full">
              <p className="text-[10px] text-rose-500 font-mono text-center bg-rose-50 p-3 border border-rose-100 w-full whitespace-pre-line">
                {loginError}
              </p>
              {isInIframe && (
                <button 
                  onClick={() => window.open(window.location.href, '_blank')}
                  className="flex items-center justify-center gap-2 text-[10px] text-black border border-zinc-200 py-2 rounded-lg hover:bg-zinc-50 transition-all font-sans"
                >
                  <Maximize size={12} />
                  Abrir en nueva pestaña
                </button>
              )}
            </div>
          )}
        </motion.div>
      </div>
    );
  }

  return (
    <div className="h-screen w-screen bg-white text-[#1A1A1A] overflow-hidden flex flex-col">
      {/* Sistema de Notificaciones Minimalista */}
      <AnimatePresence>
        {notification && (
          <motion.div 
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="fixed top-6 left-1/2 -translate-x-1/2 z-[9999] w-auto pointer-events-none"
          >
            <div className={cn(
              "px-4 py-2 rounded-full shadow-sm border flex items-center gap-3 backdrop-blur-md pointer-events-auto",
              notification.type === 'error' 
                ? "bg-white/80 border-rose-100 text-rose-900" 
                : "bg-black text-white border-transparent"
            )}>
              <span className="text-[10px] font-bold uppercase tracking-[0.1em]">{notification.message}</span>
              <button onClick={() => setNotification(null)} className="opacity-40 hover:opacity-100 transition-opacity flex-shrink-0 cursor-pointer">
                <X size={12} />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      {view === "dashboard" ? (
        <Dashboard
          user={user}
          onOpenProject={(id) => {
            setActiveProjectId(id);
            setView("editor");
          }}
          onLogout={logout}
          setNotification={setNotification}
        />
      ) : (
        <Editor
          user={user}
          projectId={activeProjectId!}
          onBack={() => setView("dashboard")}
          setNotification={setNotification}
        />
      )}
    </div>
  );
}

// --- DASHBOARD ---

function Dashboard({
  user,
  onOpenProject,
  onLogout,
  setNotification,
}: {
  user: User;
  onOpenProject: (id: string) => void;
  onLogout: () => void;
  setNotification: (notif: {message: string, type: 'error' | 'success'} | null) => void;
}) {
  const [projects, setProjects] = useState<Project[]>([]);
  const [loadingProjects, setLoadingProjects] = useState(true);
  const [renamingProjectIdListing, setRenamingProjectIdListing] = useState<string | null>(null);
  const [tempProjectTitleListing, setTempProjectTitleListing] = useState("");
  const [showModal, setShowModal] = useState(false);
  const [deletingProjectId, setDeletingProjectId] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [uploadProgress, setUploadProgress] = useState(0);
  const [isUploading, setIsUploading] = useState(false);
  const importInputRef = useRef<HTMLInputElement>(null);

  const exportProject = async (id: string, title: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      setIsUploading(true);
      setUploadProgress(20);
      const bundle = await ProjectService.exportProject(id);
      setUploadProgress(100);
      
      const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${title.replace(/\s+/g, '_')}_export.eett`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (error) {
      console.error("Error exporting project:", error);
      setNotification({ message: "Error al exportar el proyecto.", type: 'error' });
    } finally {
      setIsUploading(false);
      setUploadProgress(0);
    }
  };

  const handleImportClick = () => {
    importInputRef.current?.click();
  };

  const handleFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const bundle = JSON.parse(event.target?.result as string);
        setIsUploading(true);
        setUploadProgress(10);
        
        const newId = await ProjectService.importProject(
          user.uid, 
          bundle, 
          (p) => setUploadProgress(p)
        );
        
        if (newId) onOpenProject(newId);
      } catch (error: any) {
        console.error("Error importing project:", error);
        setNotification({ message: "Error al importar: " + (error.message || "Archivo inválido"), type: 'error' });
      } finally {
        setIsUploading(false);
        setUploadProgress(0);
        if (importInputRef.current) importInputRef.current.value = "";
      }
    };
    reader.readAsText(file);
  };

  useEffect(() => {
    // Only show loading indicator if we don't have projects yet to avoid flash
    if (projects.length === 0) {
      setLoadingProjects(true);
    }
    
    const unsub = ProjectService.subscribeProjects(
      user.email || "", 
      user.uid, 
      (data) => {
        setProjects(data);
        setLoadingProjects(false);
      }
    );
    return unsub;
  }, [user.uid, user.email]);

  const loadProjects = async () => {};

  const createProject = async () => {
    if (!newTitle) return;
    setIsUploading(true);
    setUploadProgress(10);
    try {
      console.log("Creando proyecto...");
      setUploadProgress(40);
      const id = await ProjectService.createProject(
        user.uid,
        newTitle,
        [], // Ya no necesitamos pasar el catálogo completo aquí
        (p) => setUploadProgress(40 + p / 2),
      );

      setShowModal(false);
      setNewTitle("");
      if (id) onOpenProject(id);
    } catch (error: any) {
      console.error("Error detallado en createProject:", error);
      let message = error.message || "Error desconocido";
      
      try {
        if (message.startsWith('{')) {
          const errObj = JSON.parse(message);
          message = `${errObj.error} (Op: ${errObj.operationType})`;
        }
      } catch (e) {}

      setNotification({ message: "Error al crear proyecto: " + message, type: 'error' });
    } finally {
      setIsUploading(false);
      setUploadProgress(0);
    }
  };

  const deleteProject = async (project: Project, e: React.MouseEvent) => {
    e.stopPropagation();
    if (project.ownerId !== user.uid) {
      setNotification({ message: "No puedes eliminar este proyecto porque no eres el propietario.", type: 'error' });
      return;
    }
    setDeletingProjectId(project.id);
  };

  const confirmDelete = async () => {
    if (!deletingProjectId) return;
    
    // Safety check again
    const project = projects.find(p => p.id === deletingProjectId);
    if (project && project.ownerId !== user.uid) {
      setDeletingProjectId(null);
      setNotification({ message: "Operación denegada: No eres el propietario del proyecto.", type: 'error' });
      return;
    }

    setIsDeleting(true);
    setIsUploading(true);
    setUploadProgress(10);
    try {
      console.log("Eliminando catálogo...");
      setUploadProgress(30);
      // We could also delete the catalog, but since it's a subcollection document, 
      // it might be orphaned. ProjectService.deleteProject should handle it or we do it here.
      setUploadProgress(60);
      await ProjectService.deleteProject(deletingProjectId);
      setUploadProgress(100);
      setDeletingProjectId(null);
    } catch (error) {
      console.error("Error deleting project:", error);
      setNotification({ message: "Error al eliminar el proyecto.", type: 'error' });
    } finally {
      setIsDeleting(false);
      setIsUploading(false);
      setUploadProgress(0);
    }
  };

  const renameProject = async (
    id: string,
    oldTitle: string,
    e: React.MouseEvent,
  ) => {
    e.stopPropagation();
    const newTitle = prompt("Nuevo título:", oldTitle);
    if (newTitle && newTitle !== oldTitle) {
      await ProjectService.updateProject(id, { title: newTitle });
      loadProjects();
    }
  };

  const renameProjectListing = async (id: string) => {
    if (!tempProjectTitleListing.trim()) {
      setRenamingProjectIdListing(null);
      return;
    }
    const newTitle = tempProjectTitleListing.trim();
    const oldProject = projects.find(p => p.id === id);
    if (!oldProject || newTitle === oldProject.title) {
      setRenamingProjectIdListing(null);
      return;
    }

    // Optimistic update
    setProjects(prev => prev.map(p => p.id === id ? { ...p, title: newTitle, updatedAt: { toDate: () => new Date() } as any } : p));
    setRenamingProjectIdListing(null);

    try {
      await ProjectService.updateProject(id, { title: newTitle });
    } catch (error) {
      console.error("Error renaming project listing:", error);
      loadProjects(); // Revert on failure
      setNotification({ message: "Error al renombrar el proyecto.", type: 'error' });
    }
  };

  const duplicateProject = async (p: Project, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      setIsUploading(true);
      setUploadProgress(10);
      const partidas = await ProjectService.getPartidas(p.id);
      setUploadProgress(40);
      const newId = await ProjectService.createProject(
        user.uid,
        `${p.title} (Copia)`,
        partidas,
        (prog) => setUploadProgress(40 + prog * 0.6)
      );
      if (newId) {
        await ProjectService.updateProject(newId, {
          sheetItems: p.sheetItems || [],
          paperSize: p.paperSize || "A4",
        });
      }
    } finally {
      setIsUploading(false);
      setUploadProgress(0);
    }
  };

  return (
    <div className="flex-1 flex flex-col overflow-hidden relative">
      <AnimatePresence>
        {isUploading && (
          <motion.div 
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="fixed top-0 inset-x-0 z-[100] bg-white border-b border-[#D1D1CF] px-10 py-3 flex items-center justify-between shadow-lg"
          >
            <div className="flex items-center gap-3">
              <RefreshCcw size={14} className="animate-spin text-[#1A1A1A]" />
              <span className="text-[10px] font-bold uppercase tracking-widest text-[#1A1A1A]">
                Procesando datos
              </span>
            </div>
            <div className="flex items-center gap-4 flex-1 max-w-md ml-8">
              <div className="flex-1 h-2 bg-[#F4F4F2] rounded-full overflow-hidden border border-[#D1D1CF]">
                <motion.div 
                  initial={{ width: 0 }}
                  animate={{ width: `${uploadProgress}%` }}
                  className="h-full bg-[#1A1A1A]"
                />
              </div>
              <span className="text-[12px] font-mono font-bold text-[#1A1A1A] w-12 text-right">
                {Math.round(uploadProgress)}%
              </span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <header className="h-[72px] px-10 border-none flex justify-between items-center bg-white shrink-0">
        <div className="flex items-center gap-4">
          <img src={ELEMENTAL_LOGO_BASE64} alt="Logo" className="w-[147.594px] h-[14.4px] object-contain" />
          <div className="h-6 w-[1.5px] bg-[#D1D1CF]" />
          <div className="flex items-center gap-3">
            <span className="text-[12px] font-normal text-black font-sans">
              Especificaciones técnicas
            </span>
          </div>
        </div>
        <div className="flex items-center gap-6">
          <span className="text-[12px] font-normal text-black font-sans">
            {user.email}
          </span>
          <button
            onClick={onLogout}
            className="text-[#666] hover:text-rose-500 transition-colors"
          >
            <LogOut size={18} />
          </button>
        </div>
      </header>

      <main className="flex-1 p-12 overflow-auto">
        <div className="max-w-6xl mx-auto space-y-12">
          <div className="flex justify-between items-end">
            <div>
              <h1 className="text-[18px] font-normal text-black font-sans">
                Proyectos
              </h1>
              <p className="text-[12px] text-black bg-white mt-2 font-sans lining-nums">
                {projects.length} documentos activos
              </p>
            </div>
            <div className="flex gap-4">
              <input 
                type="file" 
                ref={importInputRef} 
                onChange={handleFileImport} 
                accept=".eett,.json" 
                className="hidden" 
              />
              <button
                onClick={handleImportClick}
                disabled={isUploading}
                className="flex items-center gap-2 px-5 py-2 rounded-xl border border-zinc-200 text-black hover:border-zinc-900 transition-all text-[12px] font-sans"
              >
                <Upload size={16} />
                <span>Importar proyecto</span>
              </button>
              <button
                onClick={() => setShowModal(true)}
                disabled={isUploading}
                className="flex items-center gap-2 bg-black text-white px-6 py-2 rounded-xl text-[12px] font-sans hover:bg-zinc-800 transition-all shadow-sm active:scale-[0.98]"
              >
                <Plus size={16} />
                <span>Nuevo proyecto</span>
              </button>
            </div>
          </div>

          {loadingProjects ? (
            <div className="flex flex-col items-center justify-center py-20">
               <div className="w-10 h-10 border-2 border-zinc-200 border-t-black rounded-full animate-spin mb-4" />
               <p className="text-[12px] text-black font-sans">Cargando proyectos...</p>
            </div>
          ) : projects.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 border border-dashed border-zinc-200 rounded-lg">
               <Folder className="text-zinc-200 mb-4" size={48} />
               <p className="text-[12px] text-black font-sans">No se encontraron proyectos</p>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {projects.map((p) => (
              <motion.div
                key={p.id}
                whileHover={{ y: -2 }}
                onClick={() => onOpenProject(p.id)}
                className="bg-white border border-[#555555] p-8 flex flex-col gap-6 cursor-pointer hover:shadow-lg transition-all group rounded-2xl"
              >
                <div className="flex justify-between items-start">
                  <Folder className="text-[#1A1A1A]" size={24} />
                  <div className="flex gap-2">
                    <button
                      onClick={(e) => exportProject(p.id, p.title, e)}
                      className="p-2 text-[#888] hover:text-blue-500 transition-colors"
                      title="Exportar archivo .edt"
                    >
                      <Download size={16} />
                    </button>
                    <button
                      onClick={(e) => duplicateProject(p, e)}
                      className="p-2 text-[#888] hover:text-[#1A1A1A] transition-colors"
                      title="Duplicar"
                    >
                      <Copy size={16} />
                    </button>
                    <button
                      onClick={(e) => deleteProject(p, e)}
                      className={cn(
                        "p-2 transition-colors",
                        p.ownerId === user.uid ? "text-[#888] hover:text-rose-500" : "text-zinc-200 cursor-not-allowed"
                      )}
                      title={p.ownerId === user.uid ? "Eliminar" : "No eres propietario"}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>
                  <div>
                    {renamingProjectIdListing === p.id ? (
                      <input
                        autoFocus
                        className="text-xl font-medium w-full bg-zinc-50 border-b border-[#1A1A1A] outline-none py-1 mb-2"
                        value={tempProjectTitleListing}
                        onChange={(e) => setTempProjectTitleListing(e.target.value)}
                        onBlur={() => renameProjectListing(p.id)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") renameProjectListing(p.id);
                          if (e.key === "Escape") setRenamingProjectIdListing(null);
                        }}
                        onClick={(e) => e.stopPropagation()}
                      />
                    ) : (
                      <h3 
                        className="text-base font-normal truncate text-black font-sans transition-colors cursor-text"
                        onClick={(e) => {
                          e.stopPropagation();
                          setTempProjectTitleListing(p.title);
                          setRenamingProjectIdListing(p.id);
                        }}
                        title="Clic para renombrar"
                      >
                        {p.title}
                      </h3>
                    )}
                    <div className="flex flex-col text-[12px] text-[#7d7d7d] lowercase mt-2 font-sans gap-1">
                      <div className="flex items-center gap-2">
                        <span className="font-normal">creado:</span>
                        <span className="text-black lining-nums">{p.createdAt?.toDate().toLocaleDateString()}</span>
                      </div>
                      {p.updatedAt && (
                        <div className="flex items-center gap-2">
                          <span className="font-normal">modificado:</span>
                          <span className="font-normal text-black lining-nums">
                            {p.updatedAt?.toDate().toLocaleString(undefined, { 
                              dateStyle: 'short', 
                              timeStyle: 'short' 
                            })}
                          </span>
                        </div>
                      )}
                      {p.ownerId !== user.uid && (
                        <span className="bg-white text-black px-2 py-0.5 rounded-lg border border-zinc-200 text-[10px] font-normal self-start mt-1 font-sans">
                           Compartido
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="mt-auto pt-6 border-t border-[#F4F4F2] flex justify-between items-center">
                    <div className="flex -space-x-1.5 overflow-hidden items-center">
                      {(p.collaborators || []).map((c: any, i: number) => {
                        const email = typeof c === 'string' ? c : c.email;
                        return (
                          <div 
                            key={email + i}
                            className="w-7 h-7 rounded-full border-2 border-white flex items-center justify-center text-[8px] font-bold text-white uppercase shrink-0"
                            style={{ backgroundColor: `hsl(${(i * 137) % 360}, 60%, 45%)` }}
                            title={email}
                          >
                            {getInitials(email)}
                          </div>
                        );
                      })}
                      {(p.collaborators?.length === 0 || !p.collaborators) && (
                        <div className="text-[10px] text-[#BBB] font-mono italic">
                          Solo tú
                        </div>
                      )}
                    </div>
                  </div>
              </motion.div>
            ))}
          </div>
        </>
        )}
      </div>
    </main>

      <AnimatePresence>
        {deletingProjectId && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="w-full max-w-[320px] bg-white rounded-2xl p-6 shadow-2xl border border-zinc-200"
            >
              <div className="flex flex-col items-center text-center">
                <div className="w-12 h-12 rounded-full bg-rose-100 flex items-center justify-center mb-4">
                  <Trash2 className="text-rose-500" size={24} />
                </div>
                
                <h2 className="text-lg font-bold text-zinc-900 mb-2">
                  ¿Eliminar Proyecto?
                </h2>
                <p className="text-sm text-zinc-500 mb-8 leading-relaxed">
                  ¿Estás seguro de que quieres eliminar este proyecto? Esta acción no se puede deshacer y se perderán todos los datos.
                </p>

                <div className="flex flex-col w-full gap-2">
                  <button
                    onClick={confirmDelete}
                    disabled={isDeleting}
                    className="w-full py-2.5 bg-rose-500 hover:bg-rose-600 disabled:bg-rose-300 text-white font-medium rounded-xl transition-colors"
                  >
                    {isDeleting ? "Eliminando..." : "Eliminar"}
                  </button>
                  <button
                    onClick={() => setDeletingProjectId(null)}
                    disabled={isDeleting}
                    className="w-full py-2.5 bg-zinc-100 hover:bg-zinc-200 text-zinc-900 font-medium rounded-xl transition-colors"
                  >
                    Cancelar
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="w-full max-w-[400px] bg-white rounded-2xl p-8 shadow-2xl border border-zinc-200 relative"
            >
              <button
                onClick={() => setShowModal(false)}
                className="absolute top-6 right-6 text-zinc-400 hover:text-zinc-600 transition-colors"
              >
                <X size={20} />
              </button>
              
              <div className="mb-8">
                <h2 className="text-xl font-bold text-zinc-900 mb-1">Nuevo Proyecto</h2>
                <p className="text-sm text-zinc-500">Comienza a gestionar tus especificaciones técnicas.</p>
              </div>

              <div className="space-y-6">
                <div>
                  <label className="text-[12px] text-black block mb-1.5 ml-1 font-sans">
                    Título del proyecto
                  </label>
                  <Input
                    placeholder="Ej. Edificio Elemental"
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    className="rounded-xl border-zinc-200 bg-zinc-50/50 focus:bg-white focus:ring-2 focus:ring-zinc-900/5 transition-all"
                  />
                </div>

                <button
                  disabled={!newTitle || isUploading}
                  onClick={createProject}
                  className={cn(
                    "w-full py-3 mt-2 font-medium rounded-xl transition-all relative overflow-hidden flex items-center justify-center gap-2",
                    (!newTitle || isUploading) ? "bg-zinc-100 text-zinc-400" : "bg-black text-white hover:bg-zinc-800"
                  )}
                >
                  {isUploading ? (
                    <>
                      <RefreshCcw size={16} className="animate-spin" />
                      <span>{Math.round(uploadProgress)}%</span>
                    </>
                  ) : (
                    "Crear Proyecto"
                  )}
                  {isUploading && (
                    <motion.div 
                      initial={{ width: 0 }}
                      animate={{ width: `${uploadProgress}%` }}
                      className="absolute inset-0 bg-white/10 z-0 pointer-events-none"
                    />
                  )}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

// --- HELPER DE COLORES PARA COLABORACIÓN ---
const getUserColor = (userId: string) => {
  if (!userId) return "#3B82F6"; // Default Google Blue
  let hash = 0;
  for (let i = 0; i < userId.length; i++) {
    hash = userId.charCodeAt(i) + ((hash << 5) - hash);
  }
  // Generar HSL consistente:
  // Hue entre 0 y 360
  // Saturation alta para vibrancia (75%)
  // Lightness media (45%) para que el texto blanco sea legible
  const h = Math.abs(hash) % 360;
  return `hsl(${h}, 75%, 45%)`;
};

// --- EDITOR ---

function Editor({
  user,
  projectId,
  onBack,
  setNotification,
}: {
  user: User;
  projectId: string;
  onBack: () => void;
  setNotification: (notif: {message: string, type: 'error' | 'success'} | null) => void;
}) {
  const [project, setProject] = useState<Project | null>(null);
  const [partidas, setPartidas] = useState<KeynoteEntry[]>([]);
  const [search, setSearch] = useState("");
  const [sheetItems, setSheetItems] = useState<SheetItem[]>([]);
  const [paperSize] = useState("A4");
  const [itemHeights, setItemHeights] = useState<Record<string, number>>({});
  const itemRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const [showPickerFor, setShowPickerFor] = useState<string | null>(null);
  const [pickerSearch, setPickerSearch] = useState("");
  const [sidebarWidth, setSidebarWidth] = useState(380);
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set());
  const [showCollabs, setShowCollabs] = useState(false);
  const [collabEmail, setCollabEmail] = useState("");
  const [filterMode, setFilterMode] = useState<
    "all" | "custom" | "used" | "unused"
  >("all");
  const [showFilterMenu, setShowFilterMenu] = useState(false);
  const [editingTextId, setEditingTextId] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [lastAddedId, setLastAddedId] = useState<string | null>(null);
  const [documentosNormativos, setDocumentosNormativos] = useState<{ id: string, file: File, content: string }[]>([]);
  const [isAnalyzingNormative, setIsAnalyzingNormative] = useState<string | null>(null);
  const [normativeAnalysisResult, setNormativeAnalysisResult] = useState<{ 
    instanceId: string; 
    title: string; 
    cumple: NormativeItem[];
    falta: NormativeItem[];
  } | null>(null);
  const [expandedCitas, setExpandedCitas] = useState<Record<string, boolean>>({});
  const [showAdminDocs, setShowAdminDocs] = useState(false);
  const [history, setHistory] = useState<SheetItem[][]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);
  const isHistoryAction = useRef(false);
  const [isExporting, setIsExporting] = useState(false);
  const [isExportDropdownOpen, setIsExportDropdownOpen] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [isUploading, setIsUploading] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [parentL1, setParentL1] = useState("");
  const [parentL2, setParentL2] = useState("");
  const [parentL3, setParentL3] = useState("");
  const [newNum, setNewNum] = useState<string>("");
  const [newName, setNewName] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [codeError, setCodeError] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [deletingCode, setDeletingCode] = useState<string | null>(null);
  const [isDeletingProject, setIsDeletingProject] = useState(false);
  const [isRenamingProject, setIsRenamingProject] = useState(false);
  const [tempProjectTitle, setTempProjectTitle] = useState("");
  const [loading, setLoading] = useState(true);
  const isSavingProjectRename = useRef(false);
  const [presence, setPresence] = useState<{ userId: string, email: string }[]>([]);
  const [locks, setLocks] = useState<Record<string, { email: string, userId: string }>>({});
  const [focusedInstanceId, setFocusedInstanceId] = useState<string | null>(null);

  const allCollaborators = useMemo(() => {
    if (!project) return [];
    
    const membersMap = new Map<string, { userId?: string; email: string; isOnline: boolean }>();
    
    // 1. Usuarios en línea
    presence.forEach(p => {
      membersMap.set(p.email, { userId: p.userId, email: p.email, isOnline: true });
    });
    
    // 2. Colaboradores invitados (offline)
    project.collaboratorEmails?.forEach(email => {
      if (!membersMap.has(email)) {
        membersMap.set(email, { email, isOnline: false });
      }
    });

    // 3. Dueño (pista de email)
    if (project.ownerId && project.updatedBy === project.ownerId && project.updatedByEmail) {
      if (!membersMap.has(project.updatedByEmail)) {
        membersMap.set(project.updatedByEmail, { userId: project.ownerId, email: project.updatedByEmail, isOnline: false });
      }
    }
    
    return Array.from(membersMap.values());
  }, [presence, project]);

  const toggleIndustrializado = async (instanceId: string) => {
    const newList = sheetItems.map((item) =>
      item.instanceId === instanceId
        ? { ...item, isIndustrializado: !item.isIndustrializado }
        : item,
    );
    setSheetItems(newList);
    pushToHistory(newList);
    debouncedSaveSheetItems(newList);
    updateProjectMetadataLocally();
  };

  const [sheetSearch, setSheetSearch] = useState("");
  const [showQuickSearch, setShowQuickSearch] = useState(false);
  const [sidebarTab, setSidebarTab] = useState<"partidas" | "componentes" | "info">("partidas");
  const [panelMode, setPanelMode] = useState<"docked-collapsed" | "docked-expanded">("docked-expanded");
  const dragRef = useRef<HTMLDivElement>(null);

  const editorRef = useRef<HTMLDivElement>(null);
  const previewRefs = useRef<{ [key: string]: HTMLDivElement | null }>({});
  const isResizing = useRef(false);

  // --- HOOKS ---

  const canEditPartida = useCallback((partidaId: string) => {
    if (!project || !user) return false;
    if (project.ownerId === user.uid) return true;
    
    const collab = project.collaborators?.find(c => 
      (typeof c === 'string' ? c : c.email) === user.email
    );
    
    if (!collab) return false;
    const castCollab = typeof collab === 'string' ? { role: 'viewer', access: 'all' } : collab;
    
    if (castCollab.role !== 'editor') return false;
    if (castCollab.access === 'all') return true;
    return !!castCollab.allowedPartidas?.includes(partidaId);
  }, [project, user]);

  const partidasMap = useMemo(() => {
    const map = new Map<string, KeynoteEntry>();
    partidas.forEach(p => map.set((p as any).id, p));
    return map;
  }, [partidas]);

  const sortedSheetItems = useMemo(() => {
    let baseItems = sheetItems
      .map((item) => {
        const partida = partidasMap.get(item.partidaId);
        return partida ? { ...item, data: partida } : null;
      })
      .filter(Boolean) as (SheetItem & { data: KeynoteEntry })[];

    if (sheetSearch) {
      const q = sheetSearch.toLowerCase();
      baseItems = baseItems.filter(
        (item) =>
          item.data.name.toLowerCase().includes(q) ||
          item.data.code.toLowerCase().includes(q) ||
          item.customText.toLowerCase().includes(q),
      );
    }

    return baseItems.sort((a, b) =>
      (a as any).data.code.localeCompare((b as any).data.code),
    );
  }, [sheetItems, partidasMap, sheetSearch]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key === "z") {
        e.preventDefault();
        undo();
      } else if (
        (e.ctrlKey || e.metaKey) &&
        (e.key === "y" || (e.shiftKey && e.key === "z"))
      ) {
        e.preventDefault();
        redo();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [historyIndex, history]);

  useEffect(() => {
    if (!projectId || !user) return;

    let isMounted = true;
    console.log("Editor mounted for project:", projectId);

    const unsubProject = onSnapshot(doc(db, 'projects', projectId), (snap) => {
      if (!isMounted) return;
      if (snap.exists()) {
        const data = snap.data() as Project;
        setProject({ id: snap.id, ...data } as any);
        
        // Optimización: Solo actualizar partidas si customPartidas cambió
        const newCustom = (data as any).customPartidas || [];
        const newCustomStr = JSON.stringify(newCustom);
        if (newCustomStr !== lastCustomPartidasRef.current) {
          lastCustomPartidasRef.current = newCustomStr;
          ProjectService.getMasterCatalog().then(master => {
            if (isMounted) setPartidas([...master, ...newCustom]);
          });
        }

        // Solo actualizar sheetItems si no tenemos un guardado local pendiente para evitar saltos
        if (data.sheetItems && !isPendingLocalChange.current) {
          setSheetItems(prev => {
            const currentStr = JSON.stringify(prev);
            const newStr = JSON.stringify(data.sheetItems);
            if (currentStr === newStr) return prev;
            return data.sheetItems || [];
          });
        }
      }
    }, (err) => handleFirestoreError(err, OperationType.GET, `projects/${projectId}`));

    const loadCatalog = async () => {
      try {
        const items = await ProjectService.getPartidas(projectId);
        if (isMounted) {
          setPartidas(items);
          setLoading(false); // Make sure loading is false after catalog is ready
        }
      } catch (err) {
        console.error("Error loading optimized catalog:", err);
        if (isMounted) setLoading(false);
      }
    };
    
    loadCatalog();

    // Reducido a solo lo necesario: proyectos lite cargan el catálogo maestro una vez.
    // El onSnapshot del proyecto manejará las customPartidas si cambian.
    
    // Mantenemos la suscripción solo para compatibilidad con proyectos antiguos que guarden
    // el catálogo completo en una subcolección, pero solo si es necesario.
    let unsubCatalog = () => {};
    // Check if we should listen for subcollection catalog (legacy support)
    const checkLegacyCatalog = async () => {
      try {
        const snap = await getDoc(doc(db, `projects/${projectId}/catalog/all`));
        if (snap.exists() && isMounted) {
          const items = snap.data().items || [];
          if (items.length > 0) setPartidas(items);
          
          const u = onSnapshot(doc(db, `projects/${projectId}/catalog/all`), (s) => {
            if (s.exists() && isMounted) {
              const i = s.data().items || [];
              if (i.length > 0) setPartidas(i);
            }
          }, (err) => handleFirestoreError(err, OperationType.GET, `projects/${projectId}/catalog/all`));
          unsubCatalog = u;
        }
      } catch (err) {
        console.warn("Legacy catalog not found or unreachable:", err);
      }
    };
    checkLegacyCatalog();

    const presenceRef = collection(db, `projects/${projectId}/presence`);
    const myPresenceRef = doc(presenceRef, user.uid);
    
    setDoc(myPresenceRef, {
      userId: user.uid,
      email: user.email,
      lastSeen: serverTimestamp()
    }).catch(e => console.error("Presence error:", e));

    const unsubPresence = onSnapshot(presenceRef, (snap) => {
      if (!isMounted) return;
      const active = snap.docs.map(d => d.data() as any);
      setPresence(active);
    }, (err) => console.error("Presence check error:", err));

    const heartbeat = setInterval(() => {
      updateDoc(myPresenceRef, { lastSeen: serverTimestamp() }).catch(() => {});
    }, 60000); // Aumento a 60s para ahorrar cuota de escritura

    return () => {
      isMounted = false;
      unsubProject();
      unsubCatalog();
      unsubPresence();
      clearInterval(heartbeat);
      deleteDoc(myPresenceRef).catch(() => {});
    };
  }, [projectId, user?.uid]);

  // Debounce para guardado de sheetItems
  const pendingSaveTimeout = useRef<NodeJS.Timeout | null>(null);
  const isPendingLocalChange = useRef(false);
  const lastCustomPartidasRef = useRef<string>("");
  const myLastLockRef = useRef<string | null>(null);

  const debouncedSaveSheetItems = useCallback((items: SheetItem[]) => {
    if (pendingSaveTimeout.current) clearTimeout(pendingSaveTimeout.current);
    isPendingLocalChange.current = true;
    pendingSaveTimeout.current = setTimeout(async () => {
      try {
        await ProjectService.updateProject(projectId, { sheetItems: items });
        isPendingLocalChange.current = false;
      } catch (e: any) {
        console.error("Error debounced save:", e);
        try {
          const errData = JSON.parse(e.message);
          setNotification({ message: errData.error, type: 'error' });
        } catch {
          setNotification({ message: "Error al guardar cambios automáticamente.", type: 'error' });
        }
      }
    }, 1500); // 1.5s de espera antes de escribir en Firestore
  }, [projectId, setNotification]);

  // Debounce para locks
  const pendingLockTimeout = useRef<NodeJS.Timeout | null>(null);
  const debouncedSetLock = useCallback((instanceId: string | null) => {
    if (pendingLockTimeout.current) clearTimeout(pendingLockTimeout.current);
    pendingLockTimeout.current = setTimeout(() => {
      setLock(instanceId);
    }, 100); // Reducido a 100ms para máxima respuesta
  }, [projectId, user?.uid, user?.email]);

  useEffect(() => {
    if (focusedInstanceId) {
      debouncedSetLock(focusedInstanceId);
    } else {
      debouncedSetLock(null);
    }
  }, [focusedInstanceId, debouncedSetLock]);

  useEffect(() => {
    if (checkCodeExists(newNum)) {
      setCodeError("⚠️ Este código ya existe");
    } else {
      setCodeError(null);
    }
  }, [newNum, parentL1, parentL2, parentL3, editingId]);

  useEffect(() => {
    if (parentL1 && !editingId) suggestNextNumber();
  }, [parentL1, parentL2, parentL3, partidas, editingId]);

  const isFiltering = filterMode !== "all" || search !== "";

  const leafMatches = useMemo(() => {
    const usedIds = new Set(sheetItems.map(si => si.partidaId));
    const searchLower = search.toLowerCase();
    
    return partidas.filter((p) => {
      // Ocultar sección 0 (Información General)
      if (p.code === '0' || p.code === '00' || p.code.startsWith('0 ') || p.code.startsWith('00 ')) return false;

      const pId = (p as any).id;
      const matchesSearch =
        p.name.toLowerCase().includes(searchLower) ||
        p.code.toLowerCase().includes(searchLower);
      if (search && !matchesSearch) return false;

      if (filterMode === "custom") return !!(p as any).isCustom;
      if (filterMode === "used") return usedIds.has(pId);
      if (filterMode === "unused") return !usedIds.has(pId);
      return true;
    });
  }, [partidas, search, filterMode, sheetItems]);

  const visibleIds = useMemo(() => {
    if (!isFiltering) return new Set(partidas.map((p) => p.code));
    return new Set(leafMatches.map((p) => p.code));
  }, [leafMatches, isFiltering, partidas]);

  const filteredPartidas = useMemo(() => {
    return partidas.filter((p) => visibleIds.has(p.code));
  }, [partidas, visibleIds]);

  useEffect(() => {
    const observer = new ResizeObserver((entries) => {
      setItemHeights(prev => {
        const updates: Record<string, number> = {};
        let hasChanges = false;
        
        for (const entry of entries) {
          const id = (entry.target as HTMLElement).getAttribute("data-instance-id");
          if (id) {
            const height = entry.borderBoxSize?.[0]?.blockSize ?? entry.contentRect.height;
            if (prev[id] !== height) {
              updates[id] = height;
              hasChanges = true;
            }
          }
        }
        
        return hasChanges ? { ...prev, ...updates } : prev;
      });
    });

    (Object.values(itemRefs.current) as (HTMLDivElement | null)[]).forEach(ref => {
      if (ref) observer.observe(ref);
    });

    return () => observer.disconnect();
  }, [sortedSheetItems]);

  const pagedItems = useMemo(() => {
    const PAGE_HEIGHT = 1123;
    const PAGE_MARGIN_Y = 180; 
    const MAX_CONTENT_HEIGHT = PAGE_HEIGHT - PAGE_MARGIN_Y;
    const pages: SheetItem[][] = [[]];
    let currentPageHeight = 0;

    sortedSheetItems.forEach((item) => {
      const h = itemHeights[item.instanceId] || (item.data.level === 1 ? 40 : 100);
      const shouldBreak = (item.data.level === 1 && pages[pages.length - 1].length > 0) || 
                          (currentPageHeight + h > MAX_CONTENT_HEIGHT && pages[pages.length - 1].length > 0);
      if (shouldBreak) {
        pages.push([item]);
        currentPageHeight = h;
      } else {
        pages[pages.length - 1].push(item);
        currentPageHeight += h;
      }
    });
    return pages;
  }, [sortedSheetItems, itemHeights]);


  // --- FUNCTIONS ---

  const checkCodeExists = (num: string) => {
    if (!num) return false;
    const targetParent = parentL3 || parentL2 || parentL1;
    const level = parentL3 ? 4 : parentL2 ? 3 : 2;
    const numVal = parseInt(num);
    if (isNaN(numVal)) return false;

    const segments = targetParent.split(" ");
    segments[level - 1] = numVal.toString().padStart(2, "0");
    for (let i = level; i < 4; i++) segments[i] = "00";
    const newCode = segments.join(" ");

    return partidas.some(
      (p) => p.code === newCode && (p as any).id !== editingId,
    );
  };

  const startResizing = (e: React.MouseEvent) => {
    isResizing.current = true;
    document.addEventListener("mousemove", handleMouseMove);
    document.addEventListener("mouseup", stopResizing);
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
  };

  const stopResizing = () => {
    isResizing.current = false;
    document.removeEventListener("mousemove", handleMouseMove);
    document.removeEventListener("mouseup", stopResizing);
    document.body.style.cursor = "";
    document.body.style.userSelect = "";
  };

  const handleMouseMove = (e: MouseEvent) => {
    if (!isResizing.current) return;
    const newWidth = e.clientX;
    if (newWidth > 250 && newWidth < 800) {
      setSidebarWidth(newWidth);
    }
  };

  const handleRenameProject = async () => {
    if (isSavingProjectRename.current) return;
    if (!project || !tempProjectTitle.trim()) {
      setIsRenamingProject(false);
      return;
    }
    const newTitle = tempProjectTitle.trim();
    if (newTitle === project.title) {
      setIsRenamingProject(false);
      return;
    }

    isSavingProjectRename.current = true;
    // Optimistic UI update
    const updatedProject = { 
      ...project, 
      title: newTitle,
      updatedAt: { toDate: () => new Date() } as any,
      updatedByEmail: user?.email || "",
      updatedBy: user?.uid || "",
    };
    
    setProject(updatedProject);
    setIsRenamingProject(false); 
    document.title = `${newTitle} | Especificaciones Técnicas`;

    try {
      await ProjectService.updateProject(projectId, { title: newTitle });
    } catch (error) {
      console.error("Error renaming project:", error);
      // Revert if error
      setProject(project); 
      alert("Error al renombrar el proyecto.");
    } finally {
      isSavingProjectRename.current = false;
    }
  };

  const debouncedRenameProject = () => {
    // Para el título no debouncing masivo ya que es una acción discreta del header
    handleRenameProject();
  };

  const copyInvitationLink = () => {
    if (!projectId) return;
    const url = `${window.location.origin}?project=${projectId}`;
    navigator.clipboard.writeText(url);
    alert("Link de invitación copiado al portapapeles");
  };

  const pushToHistory = (newList: SheetItem[]) => {
    if (isHistoryAction.current) return;
    const newHistory = history.slice(0, historyIndex + 1);
    newHistory.push(JSON.parse(JSON.stringify(newList)));
    // Limit history size to 50
    if (newHistory.length > 50) newHistory.shift();
    setHistory(newHistory);
    setHistoryIndex(newHistory.length - 1);
  };

  const extractTextFromPDF = async (file: File): Promise<string> => {
    try {
      const arrayBuffer = await file.arrayBuffer();
      const pdf = await pdfjs.getDocument({ data: arrayBuffer }).promise;
      let fullText = "";
      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i);
        const textContent = await page.getTextContent();
        const pageText = textContent.items
          .map((item: any) => item.str)
          .join(" ");
        fullText += pageText + "\n";
      }
      return fullText;
    } catch (error) {
      console.error("Error extracting text from PDF:", error);
      return `Error al extraer texto de ${file.name}`;
    }
  };

  const handleNormativeFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      const newDocs = [];
      const fileList = Array.from(files) as File[];
      for (const file of fileList) {
        const content = await extractTextFromPDF(file);
        newDocs.push({
          id: crypto.randomUUID(),
          file,
          content
        });
      }
      setDocumentosNormativos(prev => [...prev, ...newDocs]);
    }
  };
  interface NormativeItem {
    descripcion: string;
    documento: string;
    pagina: string;
    cita_textual: string;
  }

  const handleExportExcel = async () => {
    if (!project || isExporting) return;
    try {
      setIsExporting(true);
      await exportToExcel(project.title, sortedSheetItems);
      setNotification({ message: "Itemizado (Excel) generado con éxito", type: 'success' });
    } catch (error) {
      console.error("Error exporting Excel:", error);
      setNotification({ message: "Error al generar el Excel.", type: 'error' });
    } finally {
      setIsExporting(false);
      setTimeout(() => setNotification(null), 2000);
    }
  };

  const handleExportPDF = async (mode: 'full' | 'summarized') => {
    if (!project || isExporting) return;
    
    setIsExporting(true);
    setIsUploading(true);
    setUploadProgress(10);
    try {
      setUploadProgress(30);
      const isSummarized = mode === 'summarized';

      const blob = await pdf(
        <EspecificacionesPDF 
          project={project} 
          items={sortedSheetItems} 
          paperSize={paperSize}
          isSummarized={isSummarized}
        />
      ).toBlob();
      
      setUploadProgress(80);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      const baseFilename = (project?.title || "proyecto").toLowerCase().replace(/\s+/g, "_");
      
      link.download = isSummarized ? `eett_resumidas_${baseFilename}.pdf` : `eett_${baseFilename}.pdf`;
      
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      setUploadProgress(100);
      setNotification({ message: "PDF generado con éxito", type: 'success' });
    } catch (error) {
      console.error("Error generating PDF:", error);
      setNotification({ message: "Error al generar el PDF.", type: 'error' });
    } finally {
      setIsExporting(false);
      setIsUploading(false);
      setUploadProgress(0);
      // Auto clear success notification faster
      setTimeout(() => setNotification(null), 2000);
    }
  };

  const handleExportWord = async (mode: 'full' | 'summarized') => {
    if (!project || isExporting) return;
    
    setIsExporting(true);
    setIsUploading(true);
    setUploadProgress(10);
    try {
      setUploadProgress(40);
      // Use sortedSheetItems which contains all project partidas
      await exportToWord(project, sortedSheetItems, mode, partidasMap);
      setUploadProgress(100);
      setNotification({ message: "Word generado con éxito", type: 'success' });
    } catch (error) {
      console.error("Error generating Word:", error);
      setNotification({ message: "Error al generar el Word.", type: 'error' });
    } finally {
      setIsExporting(false);
      setIsUploading(false);
      setUploadProgress(0);
      // Auto clear success notification faster
      setTimeout(() => setNotification(null), 2000);
    }
  };

  const handleNormativeCheck = async (instanceId: string, text: string, type: 'text' | 'spec', partidaName: string) => {
    if (!text.trim()) return;
    if (documentosNormativos.length === 0) {
      alert("Por favor, cargue primero al menos un documento normativo en el encabezado.");
      return;
    }
    
    setIsAnalyzingNormative(instanceId + '-' + type);
    setIsUploading(true);
    setUploadProgress(20);
    try {
      const contexts = documentosNormativos.map(doc => ({
        name: doc.file.name,
        content: doc.content
      }));
      
      setUploadProgress(40);
      const analysis = await GeminiService.checkNormative(text, contexts);
      setUploadProgress(90);
      
      setNormativeAnalysisResult({
        instanceId: instanceId + '-' + type,
        title: `Análisis Normativo: ${partidaName}`,
        cumple: analysis.cumple || [],
        falta: analysis.falta || []
      });
      setUploadProgress(100);
    } catch (error) {
      console.error("Error in normative check:", error);
      alert("Error al realizar el análisis normativo.");
    } finally {
      setIsAnalyzingNormative(null);
      setIsUploading(false);
      setUploadProgress(0);
    }
  };
  
  const refreshCatalog = async () => {
    if (isRefreshing) return;
    const confirmRefresh = window.confirm("¿Deseas actualizar el catálogo de partidas desde Supabase? Se mantendrán las partidas actuales y se añadirán las nuevas.");
    if (!confirmRefresh) return;

    setIsRefreshing(true);
    setIsUploading(true);
    setUploadProgress(10);
    try {
      const freshPartidas = await ProjectService.getMasterCatalog();
      setUploadProgress(40);
      if (freshPartidas && freshPartidas.length > 0) {
        // Preservar IDs existentes para no romper referencias en sheetItems
        const newPartidas = freshPartidas.map(fp => {
          const existing = partidas.find(cp => cp.code === fp.code);
          return {
            ...fp,
            id: existing?.id || crypto.randomUUID()
          };
        });
        
        setUploadProgress(60);
        setPartidas(newPartidas);
        setUploadProgress(80);

        // Recalcular la hoja por si acaso con el nuevo catálogo
        const cleanedSheet = limpiarTitulosHuerfanos(sheetItems, newPartidas);
        if (cleanedSheet.length !== sheetItems.length) {
          setSheetItems(cleanedSheet);
          debouncedSaveSheetItems(cleanedSheet);
        }
        setUploadProgress(100);

        alert("Catálogo actualizado correctamente desde Supabase.");
      }
    } catch (error) {
      console.error("Error refreshing catalog:", error);
      alert("Hubo un error al actualizar el catálogo.");
    } finally {
      setIsRefreshing(false);
      setIsUploading(false);
      setUploadProgress(0);
    }
  };

  const undo = () => {
    if (historyIndex > 0) {
      isHistoryAction.current = true;
      const prevIndex = historyIndex - 1;
      const prevItems = history[prevIndex];
      const cloned = JSON.parse(JSON.stringify(prevItems));
      setSheetItems(cloned);
      setHistoryIndex(prevIndex);
      debouncedSaveSheetItems(cloned);
      setTimeout(() => {
        isHistoryAction.current = false;
      }, 0);
    }
  };

  const redo = () => {
    if (historyIndex < history.length - 1) {
      isHistoryAction.current = true;
      const nextIndex = historyIndex + 1;
      const nextItems = history[nextIndex];
      const cloned = JSON.parse(JSON.stringify(nextItems));
      setSheetItems(cloned);
      setHistoryIndex(nextIndex);
      debouncedSaveSheetItems(cloned);
      setTimeout(() => {
        isHistoryAction.current = false;
      }, 0);
    }
  };

  const setLock = async (instanceId: string | null) => {
    if (!projectId || !user) return;
    
    // Usar actualización atómica con notación de punto para evitar race conditions
    const updateData: any = {
      updatedAt: serverTimestamp(),
      updatedBy: user.uid,
      updatedByEmail: user.email
    };

    let needsUpdate = false;

    // Si teníamos un lock y estamos cambiando a otro o a ninguno, lo removemos
    if (myLastLockRef.current && myLastLockRef.current !== instanceId) {
      updateData[`locks.${myLastLockRef.current}`] = deleteField();
      needsUpdate = true;
    }

    // Si estamos activando un nuevo lock
    if (instanceId && myLastLockRef.current !== instanceId) {
      updateData[`locks.${instanceId}`] = { userId: user.uid, email: user.email };
      myLastLockRef.current = instanceId;
      needsUpdate = true;
    } else if (!instanceId && myLastLockRef.current) {
      myLastLockRef.current = null;
      needsUpdate = true;
    }

    if (!needsUpdate) return;

    try {
      const docRef = doc(db, 'projects', projectId);
      await updateDoc(docRef, updateData);
    } catch (e) {
      handleFirestoreError(e, OperationType.UPDATE, `projects/${projectId}`);
    }
  };
  const suggestNextNumber = () => {
    const targetParent = parentL3 || parentL2 || parentL1;

    const level = parentL3 ? 4 : parentL2 ? 3 : 2;
    const segmentIndex = level - 1;

    const children = partidas.filter((p) => p.parentCode === targetParent);
    const existingNumbers = children
      .map((c) => {
        const segments = c.code.split(" ");
        return parseInt(segments[segmentIndex] || "0", 10);
      })
      .filter((n) => !isNaN(n));

    let next = 81;
    if (existingNumbers.length > 0) {
      const max = Math.max(...existingNumbers);
      next = Math.max(81, max + 1);
    }

    while (checkCodeExists(next.toString())) {
      next++;
    }

    setNewNum(next.toString());
  };

  const updateProjectMetadataLocally = () => {
    if (!project || !user) return;
    setProject({
      ...project,
      updatedAt: { toDate: () => new Date() }, // Mocking Firestore timestamp for immediate UI feedback
      updatedByEmail: user.email || "",
      updatedBy: user.uid,
    });
  };

  const loadProjectData = async () => {};

  const addCollaborator = async () => {
    if (!collabEmail || !project) return;
    
    // Validación básica de email
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(collabEmail)) {
      alert("Por favor ingresa un email válido");
      return;
    }

    const isAlreadyCollab = project.collaborators?.some(c => 
      (typeof c === 'string' ? c : c.email) === collabEmail
    );
    
    if (isAlreadyCollab) {
      alert("Este usuario ya es colaborador del proyecto");
      return;
    }

    const newCollaborator: Collaborator = {
      email: collabEmail.toLowerCase().trim(),
      role: "viewer",
      access: "all",
      allowedPartidas: []
    };

    const newCollabs = [...(project.collaborators || []), newCollaborator];
    const newEmails = [...(project.collaboratorEmails || []), collabEmail.toLowerCase().trim()];
    
    try {
      // Optimizamos: enviamos la actualización y actualizamos localmente para fluidez
      await ProjectService.updateProject(projectId, { 
        collaborators: newCollabs,
        collaboratorEmails: newEmails
      });
      
      const currentEmail = collabEmail;
      setCollabEmail("");
      
      // Auto-copy link
      const url = `${window.location.origin}?project=${projectId}`;
      await navigator.clipboard.writeText(url);
      
      alert(`¡Invitación enviada! El link de acceso se ha copiado al portapapeles. Envíaselo a ${currentEmail} para que pueda ingresar.`);

      // Sincronización local inmediata mientras llega el snapshot
      setProject({ 
        ...project, 
        collaborators: newCollabs,
        collaboratorEmails: newEmails 
      });
      
      updateProjectMetadataLocally();
    } catch (error) {
      console.error("Error adding collaborator:", error);
      alert("Error al intentar invitar al colaborador. Revisa tu conexión.");
    }
  };

  const removeCollaborator = async (email: string) => {
    if (!project) return;
    const newCollabs = (project.collaborators || []).filter((c) => 
      (typeof c === 'string' ? c : c.email) !== email
    );
    const newEmails = project.collaboratorEmails.filter((e) => e !== email);
    
    try {
      await ProjectService.updateProject(projectId, { 
        collaborators: newCollabs,
        collaboratorEmails: newEmails 
      });
    } catch (error) {
      console.error("Error removing collaborator:", error);
      alert("Error al eliminar colaborador.");
    }
  };

  const updateCollaboratorSettings = async (email: string, updates: Partial<Collaborator>) => {
    if (!project) return;
    const newCollabs = (project.collaborators || []).map(c => {
      const cEmail = typeof c === 'string' ? c : c.email;
      if (cEmail === email) {
        return { ...(typeof c === 'string' ? { email: c, role: "viewer", access: "all", allowedPartidas: [] } : c), ...updates };
      }
      return c;
    });
    
    // Actualización optimista
    setProject({ ...project, collaborators: newCollabs as Collaborator[] });
    
    try {
      await ProjectService.updateProject(projectId, { collaborators: newCollabs });
      updateProjectMetadataLocally();
    } catch (error) {
      console.error("Error updating collaborator settings:", error);
      // Revertir en fallo si es necesario (recargando el proyecto)
    }
  };

  const limpiarTitulosHuerfanos = (
    hojaActual: SheetItem[],
    catalogoMaestro: KeynoteEntry[],
  ) => {
    // FUNCION AUXILIAR INFALIBLE: Determina si un código es realmente un título
    const esTitulo = (codigo: string) => {
      // 1. REGLA ESTRUCTURAL: Nivel 1 (ej: "C") siempre es un parent/título
      const partes = codigo.trim().split(/\s+/);
      if (partes.length === 1) return true;

      // 2. REGLA POR CATÁLOGO: Buscar en la base original completa.
      const itemCat = catalogoMaestro.find((c) => c.code === codigo);
      if (!itemCat) return false;

      // Comprobar múltiples variantes de la propiedad para robustez
      const p = (itemCat as any);
      const isTitulo =
        p.tipo === "TITULO" ||
        p.presupuesto === "TITULO" ||
        p.PRESUPUESTO === "TITULO" ||
        p.columnK === "TITULO";

      return isTitulo;
    };

    // 1. Identificamos SOLO los verdaderos hijos (HOJA)
    const hijosVivos = hojaActual.filter((item) => {
      const p = catalogoMaestro.find((x) => (x as any).id === item.partidaId);
      return p && !esTitulo(p.code);
    });

    // 2. Construimos el Linaje de Supervivencia RECURSIVO
    const linajeVivo = new Set<string>();
    hijosVivos.forEach((item) => {
      const p = catalogoMaestro.find((x) => (x as any).id === item.partidaId);
      if (!p) return;
      const partes = p.code.trim().split(/\s+/);
      
      // Añadimos todos los prefijos posibles (A, A 01, A 01 01, etc.)
      let prefijoAcumulado = "";
      partes.forEach((segmento, idx) => {
        if (idx < partes.length - 1) { // No añadimos el código completo del hijo como linaje de "padre"
          prefijoAcumulado = prefijoAcumulado === "" ? segmento : `${prefijoAcumulado} ${segmento}`;
          linajeVivo.add(prefijoAcumulado);
        }
      });
    });

    // 3. Ejecutamos la purga
    return hojaActual.filter((item) => {
      const p = catalogoMaestro.find((x) => (x as any).id === item.partidaId);
      if (!p) return false; // Si no está en el catálogo actual, lo eliminamos por seguridad

      if (!esTitulo(p.code)) return true; // Hijos reales se salvan

      const codigoNormalizado = p.code.trim();
      const partesTitulo = codigoNormalizado.split(/\s+/);
      
      // Un título vive si su código base está en el linaje vivo
      // O si alguna versión reducida (quitando los '00' del final) está en el linaje vivo
      const cleanCode = partesTitulo.filter(segment => segment !== "00").join(" ");
      
      return linajeVivo.has(codigoNormalizado) || linajeVivo.has(cleanCode);
    });
  };

  const togglePartida = async (pId: string) => {
    const master = partidas.find((p) => (p as any).id === pId);
    if (!master) return;

    // RESTRICTION: Only block if it is explicitly marked as TITULO
    const masterAny = master as any;
    const isLocked =
      masterAny.tipo === "TITULO" ||
      masterAny.presupuesto === "TITULO" ||
      masterAny.PRESUPUESTO === "TITULO" ||
      masterAny.columnK === "TITULO";
    if (isLocked) return;

    const isAdding = !sheetItems.some((item) => item.partidaId === pId);
    let newList: SheetItem[];

    if (isAdding) {
      // Find missing parents and inject them
      const missingParents: SheetItem[] = [];
      let currentParentCode = master.parentCode;

      while (currentParentCode) {
        const parent = partidas.find((p) => p.code === currentParentCode);
        if (!parent) break;

        const alreadyInSheet = sheetItems.some(
          (item) => item.partidaId === (parent as any).id,
        );
        if (!alreadyInSheet) {
          missingParents.push({
            instanceId: crypto.randomUUID(),
            partidaId: (parent as any).id,
            customText: "",
            specification: "",
            customUM: "",
            isIndustrializado: false,
            unit: parent.unit || "",
            tipo: (parent as any).tipo || "",
          });
        }
        currentParentCode = parent.parentCode;
      }

      const newItem: SheetItem = {
        instanceId: crypto.randomUUID(),
        partidaId: pId,
        customText: "",
        specification: "",
        customUM: "",
        isIndustrializado: false,
        unit: master?.unit || "",
        tipo: (master as any).tipo || "",
      };

      const combined = [...sheetItems, ...missingParents, newItem];
      // Sort combined by code to maintain consistent underlying order
      newList = combined.sort((a, b) => {
        const pA = partidas.find((p) => (p as any).id === a.partidaId);
        const pB = partidas.find((p) => (p as any).id === b.partidaId);
        if (!pA || !pB) return 0;
        return pA.code.localeCompare(pB.code);
      });
      setLastAddedId(newItem.instanceId);

      setTimeout(() => {
        previewRefs.current[newItem.instanceId]?.scrollIntoView({
          behavior: "smooth",
          block: "center",
        });
      }, 100);
    } else {
      // Step 1: Surgical deletion
      const filtered = sheetItems.filter((item) => item.partidaId !== pId);
      // Step 2: Safe Garbage Collector
      newList = limpiarTitulosHuerfanos(filtered, partidas);
    }

    setSheetItems(newList);
    pushToHistory(newList);
    debouncedSaveSheetItems(newList);
    updateProjectMetadataLocally();
  };

  const duplicateOnSheet = async (instanceId: string) => {
    const idx = sheetItems.findIndex((item) => item.instanceId === instanceId);
    if (idx === -1) return;

    const original = sheetItems[idx];
    const newInstanceId = crypto.randomUUID();
    const clone: SheetItem = {
      ...original,
      instanceId: newInstanceId,
    };

    const newList = [...sheetItems];
    newList.splice(idx + 1, 0, clone);

    setSheetItems(newList);
    pushToHistory(newList);
    debouncedSaveSheetItems(newList);
    updateProjectMetadataLocally();

    setTimeout(() => {
      previewRefs.current[newInstanceId]?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    }, 100);
  };

  const removeFromSheet = async (instanceId: string) => {
    const filtered = (project?.sheetItems || []).filter((item) => item.instanceId !== instanceId);
    const newList = limpiarTitulosHuerfanos(filtered, partidas);
    
    // No longer need to remove from a list since we use componentId references
    // This simplifies removal from sheet
    await ProjectService.updateProject(projectId, { 
      sheetItems: newList
    });
    setSheetItems(newList);
    pushToHistory(newList);
    updateProjectMetadataLocally();
  };

  const updateSheetItemText = async (instanceId: string, text: string) => {
    const newList = sheetItems.map((item) =>
      item.instanceId === instanceId ? { ...item, customText: text } : item,
    );
    setSheetItems(newList);
    pushToHistory(newList);
    debouncedSaveSheetItems(newList);
    updateProjectMetadataLocally();
  };

  const updateSheetItemSpecification = async (instanceId: string, text: string) => {
    const newList = sheetItems.map((item) =>
      item.instanceId === instanceId ? { ...item, specification: text } : item,
    );
    setSheetItems(newList);
    pushToHistory(newList);
    debouncedSaveSheetItems(newList);
    updateProjectMetadataLocally();
  };

  const updateItemUM = async (instanceId: string, um: string) => {
    const newList = sheetItems.map((item) =>
      item.instanceId === instanceId ? { ...item, customUM: um } : item,
    );
    setSheetItems(newList);
    pushToHistory(newList);
    debouncedSaveSheetItems(newList);
    updateProjectMetadataLocally();
  };

  const toggleGroup = (code: string) => {
    const next = new Set(expandedGroups);
    if (next.has(code)) next.delete(code);
    else next.add(code);
    setExpandedGroups(next);
  };

  // --- LÓGICA DE ELIMINACIÓN OPTIMISTA Y POR CÓDIGO ---
  const triggerDelete = (code: string, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDeletingCode(code);
  };

  const executeDelete = async () => {
    if (!deletingCode) return;
    const code = deletingCode;
    setDeletingCode(null); // Cierra el modal inmediatamente

    setIsUploading(true);
    setUploadProgress(10);
    const p = partidas.find((item) => item.code === code);
    if (!p) {
      setIsUploading(false);
      setUploadProgress(0);
      return;
    }

    const codesToDelete = new Set<string>();
    const gatherChildren = (c: string) => {
      codesToDelete.add(c);
      partidas
        .filter((item) => item.parentCode === c)
        .forEach((child) => gatherChildren(child.code));
    };
    gatherChildren(p.code);

    setUploadProgress(30);
    const newPartidas = partidas.filter(
      (item) => !codesToDelete.has(item.code),
    );
    const deletedIds = partidas
      .filter((item) => codesToDelete.has(item.code))
      .map((item) => (item as any).id);
    const filteredSheetItems = sheetItems.filter(
      (item) => !deletedIds.includes(item.partidaId),
    );
    const newSheetItems = limpiarTitulosHuerfanos(filteredSheetItems, newPartidas);

    setUploadProgress(50);
    // Actualización optimista
    setPartidas(newPartidas);
    setSheetItems(newSheetItems);

    try {
      // Guardar las partidas personalizadas restantes en el proyecto
      const customPartidas = newPartidas.filter(p => (p as any).isCustom);
      await ProjectService.updateProject(projectId, { customPartidas });

      setUploadProgress(80);
      debouncedSaveSheetItems(newSheetItems);
      setUploadProgress(100);
      updateProjectMetadataLocally();
    } catch (error) {
      console.error("Error al eliminar en DB:", error);
    } finally {
      setIsUploading(false);
      setUploadProgress(0);
    }
  };

  const editPartida = (code: string, name: string, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const p = partidas.find((item) => item.code === code);
    if (!p) return;

    setEditingId((p as any).id);
    setNewName(p.name);

    const segments = p.code.split(" ");
    setNewNum(segments[p.level - 1]);

    if (p.level === 2) {
      setParentL1(p.parentCode!);
      setParentL2("");
      setParentL3("");
    } else if (p.level === 3) {
      const parent2 = p.parentCode!;
      const p2 = partidas.find((item) => item.code === parent2);
      setParentL1(p2?.parentCode || "");
      setParentL2(parent2);
      setParentL3("");
    } else if (p.level === 4) {
      const parent3 = p.parentCode!;
      const p3 = partidas.find((item) => item.code === parent3);
      const parent2 = p3?.parentCode || "";
      const p2 = partidas.find((item) => item.code === parent2);
      setParentL1(p2?.parentCode || "");
      setParentL2(parent2);
      setParentL3(parent3);
    }
    setShowCreateModal(true);
  };

  const duplicatePartida = (code: string, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const p = partidas.find((item) => item.code === code);
    if (!p) return;

    setEditingId(null);
    setNewName(`${p.name} COPIA`);

    const segments = p.code.split(" ");
    setNewNum(segments[p.level - 1]);

    if (p.level === 2) {
      setParentL1(p.parentCode!);
      setParentL2("");
      setParentL3("");
    } else if (p.level === 3) {
      const parent2 = p.parentCode!;
      const p2 = partidas.find((item) => item.code === parent2);
      setParentL1(p2?.parentCode || "");
      setParentL2(parent2);
      setParentL3("");
    } else if (p.level === 4) {
      const parent3 = p.parentCode!;
      const p3 = partidas.find((item) => item.code === parent3);
      const parent2 = p3?.parentCode || "";
      const p2 = partidas.find((item) => item.code === parent2);
      setParentL1(p2?.parentCode || "");
      setParentL2(parent2);
      setParentL3(parent3);
    }
    setShowCreateModal(true);
  };

  const createNewCode = async () => {
    if (!newName || !parentL1 || !newNum) return;

    const numVal = parseInt(newNum, 10);
    if (isNaN(numVal)) return;

    setIsCreating(true);
    setIsUploading(true);
    setUploadProgress(20);
    try {
      const targetParent = parentL3 || parentL2 || parentL1;
      const level = parentL3 ? 4 : parentL2 ? 3 : 2;

      const segments = targetParent.split(" ");
      segments[level - 1] = numVal.toString().padStart(2, "0");
      for (let i = level; i < 4; i++) segments[i] = "00";

      const newCode = segments.join(" ");

      if (!editingId && partidas.some((p) => p.code === newCode)) {
        alert("Error: El código ya existe.");
        return;
      }

      setUploadProgress(40);
      let newPartidas: KeynoteEntry[];
      if (editingId) {
        const oldEntry = partidas.find((p) => (p as any).id === editingId);
        const oldCode = oldEntry?.code;

        newPartidas = partidas.map((p) => {
          if ((p as any).id === editingId) {
            return {
              ...p,
              code: newCode,
              name: newName,
              parentCode: targetParent,
              level: level,
            };
          }
          if (oldCode && p.parentCode === oldCode) {
            return { ...p, parentCode: newCode };
          }
          return p;
        });
      } else {
        const newPartida: KeynoteEntry = {
          code: newCode,
          name: newName,
          parentCode: targetParent,
          level: level,
          id: crypto.randomUUID(),
          order: partidas.length,
          isCustom: true,
        } as any;
        newPartidas = [...partidas, newPartida];
      }

      setUploadProgress(60);
      setUploadProgress(100);
      setPartidas(newPartidas);

      // Guardar las partidas personalizadas en el proyecto
      const customPartidas = newPartidas.filter(p => (p as any).isCustom);
      await ProjectService.updateProject(projectId, { customPartidas });

      updateProjectMetadataLocally();
      setShowCreateModal(false);
      setEditingId(null);
      setNewName("");
      setNewNum("");

      const nextExpanded = new Set(expandedGroups);
      nextExpanded.add(parentL1);
      if (parentL2) nextExpanded.add(parentL2);
      if (parentL3) nextExpanded.add(parentL3);
      setExpandedGroups(nextExpanded);
    } catch (e: any) {
      alert("Error: " + e.message);
    } finally {
      setIsCreating(false);
      setIsUploading(false);
      setUploadProgress(0);
    }
  };

  const downloadKeynote = () => {
    // 1. Contar ocurrencias totales por código original para saber si es duplicado
    const totalCounts = new Map<string, number>();
    sortedSheetItems.forEach(item => {
      const p = partidas.find(p => p.id === item.partidaId);
      if (p) {
        totalCounts.set(p.code, (totalCounts.get(p.code) || 0) + 1);
      }
    });

    // Helper para obtener letra (0=A, 1=B...)
    const getLetter = (index: number) => String.fromCharCode(65 + index);

    // 2. Generar entradas para cada item de la hoja, con sufijos si hay duplicados
    const keynoteEntries: KeynoteEntry[] = [];
    const currentCounts = new Map<string, number>();
    const lastSeenSuffix = new Map<string, string>(); // Original code prefix -> Last assigned suffix
    const existingKeys = new Set<string>(); // Para evitar duplicados en el archivo final

    // Helper para agregar ancestros si no están ya incluidos
    const addAncestor = (pCode: string) => {
      if (!pCode || existingKeys.has(pCode)) return;
      const ancestor = partidas.find(p => p.code === pCode);
      if (ancestor) {
        // Los ancestros auto-incluidos no llevan sufijo a menos que ellos mismos estén en la hoja como duplicados
        // Pero aquí los agregamos como categorías base
        keynoteEntries.push({ ...ancestor });
        existingKeys.add(ancestor.code);
        if (ancestor.parentCode) addAncestor(ancestor.parentCode);
      }
    };

    sortedSheetItems.forEach(item => {
      const p = partidas.find(p => p.id === item.partidaId);
      if (!p) return;

      const total = totalCounts.get(p.code) || 0;
      let suffix = "";
      
      if (total > 1) {
        const current = currentCounts.get(p.code) || 0;
        suffix = `-${getLetter(current)}`;
        currentCounts.set(p.code, current + 1);
      }
      
      const finalCode = p.code + suffix;
      lastSeenSuffix.set(p.code, suffix);

      // Determinar el código del padre
      // Si el padre fue visto anteriormente en la hoja con un sufijo, usamos ese sufijo
      // De lo contrario, usamos el código base del padre (que se agregará como ancestro sin sufijo)
      let finalParentCode = p.parentCode || "";
      if (p.parentCode && lastSeenSuffix.has(p.parentCode)) {
        finalParentCode = p.parentCode + lastSeenSuffix.get(p.parentCode);
      }

      keynoteEntries.push({
        ...p,
        code: finalCode,
        parentCode: finalParentCode || null,
        name: (item.customText && item.customText.trim() !== "") ? item.customText.trim() : p.name
      });
      existingKeys.add(finalCode);

      // Asegurar jerarquía base para el padre si no existe aún
      if (p.parentCode) addAncestor(p.parentCode);
    });

    const content = transformPartidasToKeynote(keynoteEntries);
    
    // Para asegurar que los tildes y ñ se exporten bien (especialmente para Revit)
    // Convertimos a UTF-16LE y agregamos el BOM (Byte Order Mark)
    const bom = new Uint8Array([0xFF, 0xFE]); 
    const buf = new ArrayBuffer(content.length * 2);
    const bufView = new Uint16Array(buf);
    for (let i = 0; i < content.length; i++) {
      bufView[i] = content.charCodeAt(i);
    }
    
    const blob = new Blob([bom, buf], { type: "text/plain;charset=utf-16" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${project.title}_Keynotes.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const isUserCreated = (p: KeynoteEntry) => {
    if ((p as any).isCustom) return true;
    const segments = p.code.split(" ");
    return segments.some((seg) => {
      const val = parseInt(seg);
      return !isNaN(val) && val >= 81;
    });
  };

  const renderPartidaTree = (
    parentId: string | null = null,
    level = 1,
  ): React.ReactNode[] => {
    return filteredPartidas
      .filter((p) => p.parentCode === parentId && p.code !== '0' && p.code !== '00')
      .sort((a, b) => a.code.localeCompare(b.code))
      .map((p) => {
        const hasChildren = filteredPartidas.some(
          (child) => child.parentCode === p.code,
        );
        const isExpanded = expandedGroups.has(p.code);
        const isSelected = sheetItems.some(
          (si) => si.partidaId === (p as any).id,
        );
        const has80 = p.code.includes("80");

        // CHECKBOX OBLIGATORIO DESDE NIVEL 2
        const isTitulo =
          (p as any).tipo === "TITULO" || (p as any).columnK === "TITULO";
        const hasCheckbox = level >= 2 && !isTitulo;
        const userCreated = isUserCreated(p);
        const isEditable = userCreated; // Only custom items are editable
        const displayCode = p.code;

        return (
          <div
            key={(p as any).id}
            className={cn(level === 1 ? "mb-1" : "", "partida-container")}
          >
            <div
              className={cn(
                "group flex items-center justify-between py-2 px-3 cursor-pointer transition-all border rounded-[2px]",
                isSelected
                  ? "bg-[#1A1A1A] text-white border-[#1A1A1A]"
                  : "hover:bg-[#F9F9F9] border-transparent",
              )}
              onClick={() =>
                hasChildren ? toggleGroup(p.code) : togglePartida((p as any).id)
              }
            >
              <div className="flex items-center gap-2 overflow-hidden flex-1">
                <div className="w-5 flex-shrink-0 flex items-center justify-center">
                  {hasChildren &&
                    (isExpanded ? (
                      <ChevronDown
                        size={14}
                        className={isSelected ? "text-white/50" : "text-[#888]"}
                      />
                    ) : (
                      <ChevronRight
                        size={14}
                        className={isSelected ? "text-white/50" : "text-[#888]"}
                      />
                    ))}
                </div>

                <div className="w-6 flex-shrink-0 flex items-center justify-center">
                  {hasCheckbox && (
                    <div
                      className={cn(
                        "w-4 h-4 border rounded-[2px] flex items-center justify-center transition-colors",
                        isSelected
                          ? "bg-white border-white text-[#1A1A1A]"
                          : "border-[#D1D1CF] bg-white group-hover:border-[#1A1A1A]",
                      )}
                      onClick={(e) => {
                        e.stopPropagation();
                        togglePartida((p as any).id);
                      }}
                    >
                      {isSelected && <Check size={10} strokeWidth={4} />}
                    </div>
                  )}
                </div>

                <div className="flex items-baseline gap-2 min-w-0 flex-1">
                  <span
                    className={cn(
                      "text-[10px] font-mono shrink-0",
                      isSelected ? "text-white/70" : "text-[#888]",
                      p.level <= 2 &&
                        cn(
                          "font-bold text-[11px]",
                          isSelected ? "text-white" : "text-[#888]",
                        ),
                    )}
                  >
                    {displayCode}
                  </span>

                  <span
                    className={cn(
                      "text-[11px] truncate",
                      isSelected ? "text-white font-medium" : "text-[#555]",
                      p.level <= 2 &&
                        cn(
                          "font-bold uppercase tracking-tight text-[11px]",
                          isSelected ? "text-white" : "text-[#1A1A1A]",
                        ),
                    )}
                  >
                    {p.name}
                  </span>
                </div>
              </div>

              {isEditable && (
                <div className="flex gap-1 items-center ml-2 opacity-0 group-hover:opacity-100 transition-opacity">
                  <button
                    type="button"
                    onClick={(e) => editPartida(p.code, p.name, e)}
                    title="Editar partida"
                    className={cn(
                      "relative z-50 p-1 hover:bg-[#D1D1CF]/30 rounded transition-colors",
                      isSelected
                        ? "text-white/70 hover:text-white"
                        : "text-[#888] hover:text-[#1A1A1A]",
                    )}
                  >
                    <Edit2 size={12} className="pointer-events-none" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => triggerDelete(p.code, e)}
                    title="Eliminar partida"
                    className="relative z-50 p-1 hover:bg-rose-50 text-rose-400 hover:text-rose-600 rounded transition-colors"
                  >
                    <Trash2 size={12} className="pointer-events-none" />
                  </button>
                </div>
              )}
            </div>
            {hasChildren && isExpanded && (
              <div
                className={cn(
                  "mt-1 pb-1",
                  level === 1 ? "ml-5" : "ml-4 border-l border-[#D1D1CF]/40",
                )}
              >
                {renderPartidaTree(p.code, level + 1)}
              </div>
            )}
          </div>
        );
      });
  };

  const renderProjectInfoView = () => {
    if (!project) return null;
    return (
      <div className="flex-1 flex flex-col overflow-hidden px-10 py-8 space-y-8">
        <div className="space-y-4">
          <h4 className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#AAA]">Metadatos del Proyecto</h4>
          <div className="grid grid-cols-2 gap-6">
            <div className="space-y-1">
              <label className="text-[9px] text-[#888] uppercase font-bold tracking-widest">ID del Proyecto</label>
              <p className="text-[11px] font-mono select-all bg-[#F4F4F2] px-2 py-1 rounded-[2px] border border-[#D1D1CF] truncate" title={project.id}>
                {project.id}
              </p>
            </div>
            <div className="space-y-1">
              <label className="text-[9px] text-[#888] uppercase font-bold tracking-widest">Creado por</label>
              <p className="text-[11px] font-medium text-zinc-900 border-b border-[#F4F4F2] pb-1 truncate">{project.ownerEmail}</p>
            </div>
          </div>
        </div>

        <div className="space-y-2">
          <label className="text-[9px] text-[#888] uppercase font-bold tracking-widest">Descripción</label>
          <p className="text-[11px] text-[#555] leading-relaxed italic bg-zinc-50 p-3 border-l-2 border-[#D1D1CF] rounded-r-[2px]">
            {project.description || "Sin descripción proporcionada."}
          </p>
        </div>

        <div className="space-y-4">
          <div className="flex items-center justify-between border-b border-[#D1D1CF] pb-2">
            <h4 className="text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-900">Colaboradores</h4>
            <span className="text-[10px] font-mono text-[#888]">{project.collaborators?.length || 0} total</span>
          </div>
          <div className="space-y-1 max-h-[200px] overflow-auto custom-scrollbar pr-2">
            {project.collaborators?.map((collab, idx) => (
              <div key={idx} className="flex items-center gap-3 p-2 bg-[#F9F9F9] border border-transparent hover:border-[#D1D1CF] rounded-[2px] transition-all group">
                <div className="w-6 h-6 bg-white border border-[#D1D1CF] rounded-full flex items-center justify-center text-[10px] font-bold text-[#888] group-hover:text-black transition-colors shrink-0">
                  {((typeof collab === 'string' ? collab : collab.email)[0] || '?').toUpperCase()}
                </div>
                <span className="text-[11px] text-[#555] truncate flex-1">{typeof collab === 'string' ? collab : collab.email}</span>
                <div className="w-1.5 h-1.5 bg-emerald-500 rounded-full shadow-[0_0_5px_rgba(16,185,129,0.5)]" />
              </div>
            ))}
            {(!project.collaborators || project.collaborators.length === 0) && (
              <div className="py-6 text-center border-2 border-dashed border-[#F4F4F2] rounded-[2px]">
                <p className="text-[9px] text-[#AAA] uppercase tracking-widest">No hay colaboradores aún</p>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  const renderComponentesView = () => {
    return (
      <div className="flex-1 flex flex-col overflow-hidden max-h-full">
        <div className="px-6 py-4 space-y-4">
          <p className="text-[10px] text-[#888] leading-relaxed uppercase tracking-wider font-bold">
            Seleccione las categorías de los componentes industrializados que forman parte del proyecto.
          </p>
          <div className="space-y-1">
            {COMPONENTE_CATEGORIES.map(category => (
              <div key={category} className="flex items-center gap-3 p-2 hover:bg-[#F4F4F2] group cursor-pointer border border-transparent hover:border-[#D1D1CF] rounded-[2px] transition-all">
                <div className="w-8 h-8 bg-zinc-50 border border-[#D1D1CF] rounded-[2px] flex items-center justify-center shrink-0 group-hover:bg-white transition-colors">
                  <Box size={14} className="text-[#888] group-hover:text-black" />
                </div>
                <div className="flex-1 min-w-0">
                  <h4 className="text-[11px] font-bold text-zinc-900 truncate uppercase tracking-tight">{category}</h4>
                  <p className="text-[9px] text-[#AAA] truncate">0 unidades seleccionadas</p>
                </div>
                <Plus size={12} className="text-[#AAA] group-hover:text-black opacity-0 group-hover:opacity-100 transition-all" />
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  };

  if (loading) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center bg-[#FAF9F6] h-full">
        <div className="w-12 h-12 border-2 border-zinc-200 border-t-black rounded-full animate-spin mb-6" />
        <p className="text-[11px] uppercase font-bold tracking-[0.2em] text-[#AAA] animate-pulse">
          Estructurando Documento...
        </p>
      </div>
    );
  }

  if (!project) return null;

  return (
    <div className="flex-1 flex flex-col overflow-hidden bg-white relative">
      <AnimatePresence>
        {isUploading && (
          <motion.div 
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="fixed top-0 inset-x-0 z-[100] bg-white border-b border-[#D1D1CF] px-10 py-3 flex items-center justify-between shadow-lg"
          >
            <div className="flex items-center gap-3">
              <RefreshCcw size={14} className="animate-spin text-[#1A1A1A]" />
              <span className="text-[10px] font-bold uppercase tracking-widest text-[#1A1A1A]">
                Procesando datos
              </span>
            </div>
            <div className="flex items-center gap-4 flex-1 max-w-md ml-8">
              <div className="flex-1 h-2 bg-[#F4F4F2] rounded-full overflow-hidden border border-[#D1D1CF]">
                <motion.div 
                  initial={{ width: 0 }}
                  animate={{ width: `${uploadProgress}%` }}
                  className="h-full bg-[#1A1A1A]"
                />
              </div>
              <span className="text-[12px] font-mono font-bold text-[#1A1A1A] w-12 text-right">
                {Math.round(uploadProgress)}%
              </span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Header */}
      <header className="h-[72px] px-8 border-b border-[#D1D1CF] flex justify-between items-center shrink-0 z-10">
        <div className="flex items-center gap-6">
          <button
            onClick={onBack}
            className="p-2 hover:bg-[#F4F4F2] transition-colors rounded-full"
          >
            <ArrowLeft size={18} />
          </button>
          <img src={ELEMENTAL_LOGO_BASE64} alt="Logo" className="w-[146.594px] h-[14.3281px] object-contain" />
          <div className="h-8 w-[1.5px] bg-[#D1D1CF]" />
          <div className="flex items-center gap-3">
            <div className="flex flex-col">
              <div className="group flex items-center gap-2">
                {isRenamingProject ? (
                  <input
                    autoFocus
                    type="text"
                    value={tempProjectTitle}
                    onChange={(e) => setTempProjectTitle(e.target.value)}
                    onBlur={handleRenameProject}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") handleRenameProject();
                      if (e.key === "Escape") setIsRenamingProject(false);
                    }}
                    className="text-[12px] font-normal text-black capitalize bg-transparent border-b border-black outline-none min-w-[200px] font-sans"
                  />
                ) : (
                  <h2 
                    onClick={() => {
                      setTempProjectTitle(project.title);
                      setIsRenamingProject(true);
                    }}
                    title="Haga clic para renombrar"
                    className="text-[12px] font-normal text-black capitalize max-w-[400px] truncate cursor-pointer hover:bg-zinc-50 px-2 py-0.5 -mx-2 -my-0.5 rounded transition-all font-sans"
                  >
                    {project.title}
                  </h2>
                )}
              </div>
              <p className="text-[12px] text-[#7d7d7d] mt-0.5 font-sans lowercase lining-nums">
                última modificación:{" "}
                {project.updatedAt?.toDate()?.toLocaleString() || "Recién"} •{" "}
                {project.updatedByEmail || project.updatedBy || "Usuario"}
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-6">
          <div className="flex items-center gap-3 h-[45px]">
            <div className="flex items-center gap-2 mr-2">
              <div className="flex -space-x-2 items-center h-[50px]">
                {allCollaborators.map((p, idx) => (
                  <div 
                    key={p.email}
                    title={`${p.email} ${p.userId === user.uid ? '(Tú)' : p.isOnline ? '(En línea)' : '(Desconectado)'}`}
                    className={cn(
                      "inline-block h-8 w-8 rounded-full flex items-center justify-center text-[10px] text-white font-bold uppercase transition-all hover:-translate-y-1 cursor-pointer relative",
                      p.userId === user.uid ? "bg-black z-10 ring-2 ring-black ring-inset border-2 border-white shadow-md" : "border-2 border-white shadow-sm",
                      !p.isOnline && "opacity-50 grayscale"
                    )}
                    style={{ 
                      backgroundColor: p.isOnline ? getUserColor(p.userId || p.email) : "#9CA3AF",
                      zIndex: allCollaborators.length - idx 
                    }}
                    onClick={() => {
                      if (!p.isOnline) return;
                      // Buscar qué está editando este usuario
                      const editingInstanceId = Object.keys(locks).find(id => locks[id].userId === p.userId);
                      if (editingInstanceId) {
                        const el = previewRefs.current[editingInstanceId] || document.querySelector(`[data-instance-id="${editingInstanceId}"]`);
                        if (el) {
                          el.scrollIntoView({
                            behavior: 'smooth',
                            block: 'center'
                          });
                          // Visual feedback trigger local
                          setFocusedInstanceId(editingInstanceId);
                          // Quitar el focus después de 2 segundos para que no se sienta "pegado"
                          setTimeout(() => setFocusedInstanceId(null), 2000);
                        } else {
                          setNotification({ message: `No se pudo encontrar el elemento que ${p.email.split('@')[0]} está editando.`, type: 'error' });
                        }
                      } else {
                        setNotification({ message: `${p.email.split('@')[0]} no está editando nada ahora mismo.`, type: 'error' });
                      }
                    }}
                  >
                    {getInitials(p.email)}
                    {p.isOnline && Object.values(locks).some((l: any) => l.userId === p.userId) && (
                      <div className="absolute -bottom-1 -right-1 w-2.5 h-2.5 rounded-full border-2 border-white" style={{ backgroundColor: getUserColor(p.userId || "") }} />
                    )}
                  </div>
                ))}
              </div>
            </div>
            
            {project.ownerId === user.uid && (
              <button
                onClick={() => setShowCollabs(!showCollabs)}
                className="p-2 hover:bg-[#F4F4F2] transition-colors rounded-full text-[#666]"
                title="Gestionar Colaboradores"
              >
                <Plus size={18} />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <input
              type="file"
              id="normativa-upload"
              accept=".pdf"
              multiple
              className="hidden"
              onChange={handleNormativeFileUpload}
            />
            <div className="flex items-center gap-1">
              <button
                onClick={() => document.getElementById("normativa-upload")?.click()}
                className={cn(
                  "flex items-center gap-2 px-4 py-2 rounded-lg text-[12px] transition-all border font-sans",
                  documentosNormativos.length > 0 
                    ? "text-black border-zinc-200 bg-zinc-50 hover:bg-zinc-100" 
                    : "text-zinc-400 border-zinc-100 bg-white hover:bg-zinc-50"
                )}
                title="Cargar Normativa PDF"
              >
                <div className="relative">
                  <Paperclip size={14} />
                  {documentosNormativos.length > 0 && (
                    <span className="absolute -top-1.5 -right-1.5 w-3.5 h-3.5 bg-zinc-900 text-white text-[7px] flex items-center justify-center rounded-full border border-white">
                      {documentosNormativos.length}
                    </span>
                  )}
                </div>
                <span className="hidden lg:inline">
                  {documentosNormativos.length > 0 ? "Normativas" : "Cargar Normativa"}
                </span>
              </button>
              
              {documentosNormativos.length > 0 && (
                <button
                  onClick={() => setShowAdminDocs(true)}
                  className="p-2 text-zinc-400 hover:text-zinc-900 transition-colors rounded-lg hover:bg-zinc-100"
                  title="Gestionar Normativas"
                >
                  <Settings size={14} />
                </button>
              )}
            </div>

            {/* Admin Docs Popover/Modal */}
            <AnimatePresence>
              {showAdminDocs && (
                <div className="fixed inset-0 z-[120] flex items-start justify-center pt-20 bg-black/5 backdrop-blur-[2px]">
                  <motion.div
                    initial={{ opacity: 0, y: -20 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -20 }}
                    className="w-full max-w-sm bg-white border border-[#D1D1CF] shadow-2xl rounded-[2px] overflow-hidden"
                  >
                    <div className="bg-[#F4F4F2] px-4 py-3 border-b border-[#D1D1CF] flex justify-between items-center">
                      <span className="text-[10px] font-bold uppercase tracking-widest text-[#1A1A1A]">Gestionar Normativas</span>
                      <button onClick={() => setShowAdminDocs(false)} className="text-[#888] hover:text-[#1A1A1A]">
                        <X size={14} />
                      </button>
                    </div>
                    <div className="p-4 max-h-[300px] overflow-y-auto custom-scrollbar">
                      {documentosNormativos.length === 0 ? (
                        <p className="text-[11px] text-[#888] text-center py-4">No hay documentos cargados.</p>
                      ) : (
                        <div className="space-y-2">
                          {documentosNormativos.map((doc) => (
                            <div key={doc.id} className="flex items-center justify-between p-2 bg-zinc-50 border border-zinc-100 rounded-[1px] group">
                              <div className="flex items-center gap-2 overflow-hidden">
                                <FileText size={12} className="text-zinc-400 shrink-0" />
                                <span className="text-[11px] text-[#333] truncate font-medium">{doc.file.name}</span>
                              </div>
                              <button 
                                onClick={() => setDocumentosNormativos(prev => prev.filter(d => d.id !== doc.id))}
                                className="text-[#888] hover:text-rose-500 opacity-0 group-hover:opacity-100 transition-all p-1"
                              >
                                <Trash2 size={12} />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                    <div className="p-4 border-t border-[#F4F4F2] bg-zinc-50/50">
                      <button
                        onClick={() => document.getElementById("normativa-upload")?.click()}
                        className="w-full py-2 border border-dashed border-[#D1D1CF] text-[10px] uppercase font-bold text-[#666] hover:text-[#1A1A1A] hover:border-[#1A1A1A] transition-all flex items-center justify-center gap-2"
                      >
                        <Plus size={12} /> Añadir Más
                      </button>
                    </div>
                  </motion.div>
                </div>
              )}
            </AnimatePresence>
          </div>

          <div className="relative export-dropdown-container">
            <button
              onClick={() => setIsExportDropdownOpen(!isExportDropdownOpen)}
              disabled={isExporting}
              className="flex items-center gap-2 bg-white border border-zinc-100 text-black px-4 py-2 rounded-lg text-[12px] hover:bg-zinc-50 transition-all group font-sans"
            >
              {isExporting ? (
                <RefreshCcw size={14} className="animate-spin text-zinc-400" />
              ) : (
                <Download size={14} className="text-zinc-500 group-hover:text-zinc-900 transition-colors" />
              )}
              <span className="hidden sm:inline">{isExporting ? "Generando..." : "Exportar"}</span>
              <ChevronDown size={14} className={cn("transition-transform ml-1 text-zinc-400", isExportDropdownOpen && "rotate-180")} />
            </button>
            
            <AnimatePresence>
              {isExportDropdownOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 10, scale: 0.95 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 10, scale: 0.95 }}
                  transition={{ duration: 0.1 }}
                  className="absolute right-0 mt-2 w-56 bg-white border border-[#D1D1CF] rounded-[2px] shadow-lg z-50 overflow-hidden"
                >
                  {/* PDF Section */}
                  <div className="px-4 py-2 bg-zinc-50 border-b border-[#F4F4F2] text-[9px] font-bold uppercase tracking-[0.2em] text-[#AAA]">PDF</div>
                  <button
                    onClick={() => { handleExportPDF('full'); setIsExportDropdownOpen(false); }}
                    className="w-full flex items-center gap-3 px-4 py-3 text-[10px] font-bold uppercase tracking-widest text-[#1A1A1A] hover:bg-[#F4F4F2] transition-colors border-b border-[#F4F4F2]"
                  >
                    <FileText size={14} className="text-[#888]" /> EETT
                  </button>
                  <button
                    onClick={() => { handleExportPDF('summarized'); setIsExportDropdownOpen(false); }}
                    className="w-full flex items-center gap-3 px-4 py-3 text-[10px] font-bold uppercase tracking-widest text-[#1A1A1A] hover:bg-[#F4F4F2] transition-colors border-b border-[#F4F4F2]"
                  >
                    <FileText size={14} className="text-[#888]" /> EETT Resumidas
                  </button>

                  {/* WORD Section */}
                  <div className="px-4 py-2 bg-zinc-50 border-b border-[#F4F4F2] text-[9px] font-bold uppercase tracking-[0.2em] text-[#AAA]">WORD</div>
                  <button
                    onClick={() => { handleExportWord('full'); setIsExportDropdownOpen(false); }}
                    className="w-full flex items-center gap-3 px-4 py-3 text-[10px] font-bold uppercase tracking-widest text-[#1A1A1A] hover:bg-[#F4F4F2] transition-colors border-b border-[#F4F4F2]"
                  >
                    <FileType size={14} className="text-[#888]" /> EETT
                  </button>
                  <button
                    onClick={() => { handleExportWord('summarized'); setIsExportDropdownOpen(false); }}
                    className="w-full flex items-center gap-3 px-4 py-3 text-[10px] font-bold uppercase tracking-widest text-[#1A1A1A] hover:bg-[#F4F4F2] transition-colors border-b border-[#F4F4F2]"
                  >
                    <FileType size={14} className="text-[#888]" /> EETT Resumidas
                  </button>

                  {/* EXCEL Section */}
                  <div className="px-4 py-2 bg-zinc-50 border-b border-[#F4F4F2] text-[9px] font-bold uppercase tracking-[0.2em] text-[#AAA]">EXCEL</div>
                  <button
                    onClick={() => { handleExportExcel(); setIsExportDropdownOpen(false); }}
                    className="w-full flex items-center gap-3 px-4 py-3 text-[10px] font-bold uppercase tracking-widest text-[#1A1A1A] hover:bg-[#F4F4F2] transition-colors border-b border-[#F4F4F2]"
                  >
                    <FileSpreadsheet size={14} className="text-[#888]" /> Itemizado
                  </button>

                  {/* REVIT / KEYNOTE Section */}
                  <div className="px-4 py-2 bg-zinc-50 border-b border-[#F4F4F2] text-[9px] font-bold uppercase tracking-[0.2em] text-[#AAA]">REVIT</div>
                  <button
                    onClick={() => { downloadKeynote(); setIsExportDropdownOpen(false); }}
                    className="w-full flex items-center gap-3 px-4 py-3 text-[10px] font-bold uppercase tracking-widest text-[#1A1A1A] hover:bg-[#F4F4F2] transition-colors"
                  >
                    <Layout size={14} className="text-[#888]" /> Descargar Keynote
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
      </div>
    </header>

      <AnimatePresence>
        {showCollabs && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 backdrop-blur-sm p-6 overflow-y-auto">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="w-full max-w-xl bg-white border border-[#D1D1CF] shadow-2xl relative"
            >
              <div className="p-8 border-b border-[#F4F4F2] flex justify-between items-center">
                <div>
                  <h2 className="text-xl font-light">Gestionar Acceso</h2>
                  <p className="text-[12px] text-black font-sans mt-1">Colaboradores del proyecto</p>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={copyInvitationLink}
                    className="flex items-center gap-2 px-3 py-2 bg-[#F9F9F9] border border-[#D1D1CF] rounded-[2px] text-[10px] font-bold uppercase tracking-wider hover:bg-black hover:text-white transition-all"
                  >
                    <Copy size={12} /> Copiar Link
                  </button>
                  <button
                    onClick={() => setShowCollabs(false)}
                    className="p-2 hover:bg-[#F4F4F2] rounded-full transition-colors text-[#888]"
                  >
                    <X size={20} />
                  </button>
                </div>
              </div>

              <div className="p-8 space-y-8">
                <div className="flex gap-3">
                  <div className="flex-1">
                    <Input
                      placeholder="nombre@email.com"
                      value={collabEmail}
                      onChange={(e) => setCollabEmail(e.target.value)}
                      onKeyPress={(e) => e.key === "Enter" && addCollaborator()}
                      className="py-3.5"
                    />
                  </div>
                  <Button onClick={addCollaborator} className="px-8 whitespace-nowrap">
                    Invitar
                  </Button>
                </div>

                <div className="space-y-4">
                  {(project.collaborators || []).length === 0 && (
                    <div className="text-center py-12 border-2 border-dashed border-[#F4F4F2]">
                       <p className="text-[11px] text-[#AAA] tracking-widest uppercase">Sin invitados</p>
                    </div>
                  )}
                  {(project.collaborators || []).map((collab) => {
                    const c = typeof collab === 'string' ? { email: collab, role: 'viewer', access: 'all', allowedPartidas: [] } : collab;
                    return (
                      <div
                        key={c.email}
                        className="p-5 bg-white border border-[#D1D1CF] rounded-[2px] space-y-4"
                      >
                        <div className="flex justify-between items-center">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className={cn(
                              "w-8 h-8 rounded-full flex items-center justify-center text-[11px] font-bold text-white shrink-0 uppercase",
                              c.role === 'editor' ? "bg-black" : "bg-zinc-400"
                            )}>
                              {getInitials(c.email)}
                            </div>
                            <div className="min-w-0">
                              <p className="text-[12px] font-bold truncate">{c.email}</p>
                              <p className="text-[10px] text-[#888] uppercase font-mono">{c.role === 'editor' ? 'Editor' : 'Solo Lector'}</p>
                            </div>
                          </div>
                          <button
                            onClick={() => removeCollaborator(c.email)}
                            className="p-2 hover:bg-rose-50 text-rose-300 hover:text-rose-500 transition-colors"
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>

                        <div className="grid grid-cols-2 gap-4 pt-4 border-t border-[#F4F4F2]">
                          <div className="space-y-2">
                             <label className="text-[9px] font-bold uppercase text-[#888] tracking-widest">Permisos</label>
                             <select 
                               value={c.role} 
                               onChange={(e) => updateCollaboratorSettings(c.email, { role: e.target.value as any })}
                               className="w-full p-2 bg-[#F9F9F9] border border-[#D1D1CF] text-[11px] outline-none"
                             >
                               <option value="viewer">Solo Lector</option>
                               <option value="editor">Editor</option>
                             </select>
                          </div>
                          <div className="space-y-2">
                             <label className="text-[9px] font-bold uppercase text-[#888] tracking-widest">Acceso a Partidas</label>
                             <select 
                               value={c.access} 
                               onChange={(e) => updateCollaboratorSettings(c.email, { access: e.target.value as any })}
                               className="w-full p-2 bg-[#F9F9F9] border border-[#D1D1CF] text-[11px] outline-none"
                             >
                               <option value="all">Todo el proyecto</option>
                               <option value="partial">Partidas Seleccionadas</option>
                             </select>
                          </div>
                        </div>

                        {c.access === 'partial' && (
                          <div className="pt-2 animate-in fade-in slide-in-from-top-1">
                             <div className="flex justify-between items-center mb-2">
                               <label className="text-[9px] font-bold uppercase text-[#888] tracking-widest">Partidas Editables</label>
                               <button 
                                 onClick={() => setShowPickerFor(c.email)}
                                 className="text-[9px] font-bold uppercase text-blue-500 hover:underline"
                               >
                                 Seleccionar ({c.allowedPartidas?.length || 0})
                               </button>
                             </div>
                             <div className="flex flex-wrap gap-1">
                               {(!c.allowedPartidas || c.allowedPartidas.length === 0) ? (
                                 <p className="text-[10px] text-[#AAA] italic">Ninguna partida seleccionada</p>
                               ) : (
                                 c.allowedPartidas.slice(0, 5).map(id => (
                                   <div key={id} className="px-2 py-0.5 bg-[#F9F9F9] border border-[#D1D1CF] text-[9px] font-mono">
                                     {id}
                                   </div>
                                 ))
                               )}
                               {c.allowedPartidas && c.allowedPartidas.length > 5 && (
                                 <div className="px-2 py-0.5 bg-[#F9F9F9] border border-[#D1D1CF] text-[9px]">
                                   +{c.allowedPartidas.length - 5}
                                 </div>
                               )}
                             </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showPickerFor && (
          <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/40 backdrop-blur-sm p-6">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 20 }}
              className="w-full max-w-lg bg-white border border-[#D1D1CF] shadow-2xl overflow-hidden flex flex-col max-h-[80vh]"
            >
              <div className="p-6 border-b border-[#F4F4F2] flex justify-between items-center">
                <div>
                  <h3 className="text-lg font-bold text-black font-sans">Seleccionar partidas</h3>
                  <p className="text-[12px] text-black font-sans truncate max-w-[200px]">Para: {showPickerFor}</p>
                </div>
                <button 
                  onClick={() => setShowPickerFor(null)}
                  className="p-2 hover:bg-[#F4F4F2] rounded-full text-[#888]"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="p-4 bg-[#F9F9F9] border-b border-[#D1D1CF]">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-[#888]" size={14} />
                  <input 
                    type="text"
                    placeholder="Buscar por código o nombre..."
                    value={pickerSearch}
                    onChange={(e) => setPickerSearch(e.target.value)}
                    className="w-full pl-9 pr-4 py-2 bg-white border border-[#D1D1CF] text-[12px] outline-none focus:border-black transition-colors"
                  />
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-2">
                {project?.sheetItems?.filter(item => {
                  const search = pickerSearch.toLowerCase();
                  return item.partidaId.toLowerCase().includes(search) || (item.customText || item.specification || "").toLowerCase().includes(search);
                }).map(item => {
                  const collab = project.collaborators?.find(col => (typeof col === 'string' ? col : col.email) === showPickerFor);
                  const castCollab = typeof collab === 'string' ? { email: collab, role: "viewer" as const, access: "all" as const, allowedPartidas: [] } : collab;
                  const isSelected = castCollab?.allowedPartidas?.includes(item.partidaId);
                  
                  return (
                    <button
                      key={item.instanceId}
                      onClick={() => {
                        const currentAllowed = castCollab?.allowedPartidas || [];
                        const newList = isSelected 
                          ? currentAllowed.filter(id => id !== item.partidaId)
                          : [...currentAllowed, item.partidaId];
                        updateCollaboratorSettings(showPickerFor, { allowedPartidas: newList });
                      }}
                      className={cn(
                        "w-full flex items-center justify-between p-3 border transition-all text-left",
                        isSelected ? "bg-black border-black text-white" : "bg-white border-[#D1D1CF] text-[#1A1A1A] hover:border-[#888]"
                      )}
                    >
                      <div className="min-w-0">
                        <p className="text-[10px] font-mono opacity-60 mb-1">{item.partidaId}</p>
                        <p className="text-[12px] font-bold truncate">{item.customText || item.specification}</p>
                      </div>
                      {isSelected && <Check size={14} />}
                    </button>
                  );
                })}
              </div>

              <div className="p-6 border-t border-[#F4F4F2] bg-[#F9F9F9] flex justify-end">
                <Button onClick={() => setShowPickerFor(null)}>Listo</Button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <div className="flex-1 flex overflow-hidden relative">
        <div 
          className={cn(
            "border-r border-[#D1D1CF] bg-white transition-all duration-300 ease-in-out shrink-0 relative flex flex-col",
            panelMode === "docked-collapsed" ? "w-[40px]" : ""
          )}
          style={{ width: panelMode === "docked-collapsed" ? "40px" : `${sidebarWidth}px` }}
        >
          {/* Header de control estilo Photoshop - Discreto - Ultracompacto */}
          <div className="h-[20px] flex items-center justify-end shrink-0 bg-white border-b border-white">
            <button 
              onClick={() => setPanelMode(panelMode === "docked-expanded" ? "docked-collapsed" : "docked-expanded")}
              className="p-0.5 text-[#888] hover:text-[#1A1A1A] transition-colors"
              title={panelMode === "docked-expanded" ? "Colapsar" : "Expandir"}
            >
              {panelMode === "docked-expanded" ? <ChevronsLeft size={14} /> : <ChevronsRight size={14} />}
            </button>
          </div>

          {panelMode === "docked-expanded" && (
            <div
              className="absolute right-0 top-[20px] w-1 h-full cursor-col-resize hover:bg-[#1A1A1A]/10 active:bg-[#1A1A1A]/20 transition-colors z-20"
              onMouseDown={(e) => {
                document.body.style.userSelect = "none";
                startResizing(e);
              }}
            />
          )}

          <div className={cn("w-full h-full overflow-hidden flex flex-col", panelMode === "docked-collapsed" && "items-center py-4")}>
            {panelMode === "docked-collapsed" ? (
              <div className="flex flex-col h-full items-center w-full relative">
                <div className="flex flex-col gap-6 items-center flex-1">
                  <button 
                    onClick={() => {
                      setSidebarTab("partidas");
                      setPanelMode("docked-expanded");
                    }}
                    className={cn(
                      "text-[#888] hover:text-black transition-colors",
                      sidebarTab === "partidas" && "text-black"
                    )}
                    title="agregar partida"
                  >
                    <Indent size={18} />
                  </button>

                  <button 
                    onClick={() => {
                      setSidebarTab("componentes");
                      setPanelMode("docked-expanded");
                    }}
                    className={cn(
                      "text-[#888] hover:text-black transition-colors",
                      sidebarTab === "componentes" && "text-black"
                    )}
                    title="componentes industrializados"
                  >
                    <Box size={18} />
                  </button>

                  <button 
                    onClick={() => {
                      setSidebarTab("info");
                      setPanelMode("docked-expanded");
                    }}
                    className={cn(
                      "text-[#888] hover:text-black transition-colors",
                      sidebarTab === "info" && "text-black"
                    )}
                    title="información del proyecto"
                  >
                    <Info size={18} />
                  </button>
                </div>

                <div className="flex flex-col gap-5 items-center mt-auto pb-4 pt-6 border-t border-[#F4F4F2] w-full">
                  <div className="relative">
                    <button 
                      onClick={() => setShowQuickSearch(!showQuickSearch)}
                      className={cn(
                        "text-[#888] hover:text-black transition-colors mb-2",
                        showQuickSearch && "text-black"
                      )}
                      title="Buscar en presupuesto"
                    >
                      <Search size={16} />
                    </button>
                    <AnimatePresence>
                      {showQuickSearch && (
                        <>
                          <div 
                            className="fixed inset-0 z-[65]" 
                            onClick={() => setShowQuickSearch(false)}
                          />
                          <motion.div 
                            initial={{ opacity: 0, x: -10 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: -10 }}
                            className="fixed left-[40px] bottom-[140px] z-[70] bg-white border border-[#D1D1CF] shadow-xl p-2 rounded-[2px] flex items-center gap-2 border-l-0"
                          >
                            <Search size={10} className="text-[#AAA]" />
                            <input 
                              autoFocus
                              value={sheetSearch}
                              onChange={(e) => setSheetSearch(e.target.value)}
                              placeholder="Buscar en el documento..."
                              className="text-[10px] w-40 focus:outline-none font-sans placeholder:text-[#CCC]"
                            />
                            {sheetSearch && (
                              <button onClick={() => setSheetSearch("")}>
                                <X size={10} className="text-[#AAA] hover:text-black" />
                              </button>
                            )}
                          </motion.div>
                        </>
                      )}
                    </AnimatePresence>
                  </div>
                  <div className="flex flex-col gap-3">
                    <button 
                      onClick={undo} 
                      disabled={historyIndex <= 0} 
                      className="text-[#888] hover:text-black disabled:opacity-20 transition-colors"
                      title="Deshacer"
                    >
                      <Undo2 size={14} />
                    </button>
                    <button 
                      onClick={redo} 
                      disabled={historyIndex >= history.length - 1} 
                      className="text-[#888] hover:text-black disabled:opacity-20 transition-colors"
                      title="Rehacer"
                    >
                      <Redo2 size={14} />
                    </button>
                  </div>
                  <div className="flex flex-col gap-1.5 items-center">
                    <button 
                      onClick={() => setZoom(Math.min(2.5, zoom + 0.1))} 
                      className="text-[#888] hover:text-black transition-colors"
                      title="Zoom In"
                    >
                      <Plus size={12} />
                    </button>
                    <span 
                      className="text-[7px] font-mono text-[#AAA] leading-none cursor-pointer hover:text-black tabular-nums"
                      onClick={() => setZoom(1)}
                      title="Reset Zoom"
                    >
                      {Math.round(zoom * 100)}%
                    </span>
                    <button 
                      onClick={() => setZoom(Math.max(0.3, zoom - 0.1))} 
                      className="text-[#888] hover:text-black transition-colors"
                      title="Zoom Out"
                    >
                      <Minus size={12} />
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex-1 flex flex-col h-full overflow-hidden">
                <div className="p-8 pb-4 space-y-6">
                  <div className="flex justify-between items-end px-2">
                    <div className="flex flex-col gap-1">
                      <h3 className="text-[11px] font-bold uppercase tracking-[0.2em] text-zinc-900 font-sans">
                        {sidebarTab === "partidas" && "Agregar partida"}
                        {sidebarTab === "componentes" && "Componentes Industrializados"}
                        {sidebarTab === "info" && "Información del Proyecto"}
                      </h3>
                      {sidebarTab === "partidas" && isFiltering && (
                        <span className="text-[10px] font-mono text-[#1A1A1A] bg-[#F4F4F2] px-2 py-0.5 rounded-[2px] w-fit">
                          {leafMatches.length} partidas filtradas
                        </span>
                      )}
                    </div>
                    {sidebarTab === "partidas" && (
                      <div className="flex items-center gap-5 pb-0.5">
                      <button
                        onClick={() => {
                          setShowCreateModal(true);
                        }}
                        className="p-2 -m-2 text-[#1A1A1A] hover:opacity-60 transition-opacity"
                        title="➕ Crear nuevo código"
                      >
                        <Plus size={18} />
                      </button>
                      <div className="relative">
                        <button
                          onClick={() => setShowFilterMenu(!showFilterMenu)}
                          className={cn(
                            "p-2 -m-2 transition-all",
                            filterMode !== "all"
                              ? "text-[#1A1A1A]"
                              : "text-[#888] hover:text-[#1A1A1A]",
                          )}
                          title="Ícono de filtro"
                        >
                          <Filter
                            size={16}
                            fill={filterMode !== "all" ? "currentColor" : "none"}
                          />
                        </button>
                        <AnimatePresence>
                          {showFilterMenu && (
                            <>
                              <div
                                className="fixed inset-0 z-30"
                                onClick={() => setShowFilterMenu(false)}
                              />
                              <motion.div
                                initial={{ opacity: 0, y: 10 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, y: 10 }}
                                className="absolute right-0 mt-4 w-56 bg-white border border-[#D1D1CF] shadow-xl z-40 p-2 flex flex-col"
                              >
                                <div className="px-3 py-2 text-[10px] font-bold text-zinc-400 uppercase tracking-widest border-b border-zinc-100 mb-1 font-sans">
                                  Filtrar por
                                </div>
                                {[
                                  { id: "all", label: "Todas las partidas" },
                                  {
                                    id: "custom",
                                    label: "Partidas creadas por usuario",
                                  },
                                  { id: "used", label: "Partidas usadas" },
                                  { id: "unused", label: "Partidas no usadas" },
                                ].map((option) => (
                                  <button
                                    key={option.id}
                                    onClick={() => {
                                      setFilterMode(option.id as any);
                                      setShowFilterMenu(false);
                                    }}
                                    className={cn(
                                      "text-left px-3 py-2 text-[11px] hover:bg-[#F4F4F2] transition-colors rounded-[2px] flex justify-between items-center",
                                      filterMode === option.id
                                        ? "font-bold text-[#1A1A1A]"
                                        : "text-[#666]",
                                    )}
                                  >
                                    {option.label}
                                    {filterMode === option.id && <Check size={12} />}
                                  </button>
                                ))}
                              </motion.div>
                            </>
                          )}
                        </AnimatePresence>
                      </div>
                      <button
                        onClick={() => {
                          if (expandedGroups.size > 0) setExpandedGroups(new Set());
                          else {
                            const allParents = new Set(
                              partidas
                                .filter((p) =>
                                  partidas.some((c) => c.parentCode === p.code),
                                )
                                .map((p) => p.code),
                            );
                            setExpandedGroups(allParents);
                          }
                        }}
                        className="p-2 -m-2 text-[#1A1A1A] hover:opacity-60 transition-opacity"
                        title="↕️ Colapsar/Expandir todo"
                      >
                        <ChevronsUpDown size={16} />
                      </button>
                    </div>
                  )}
                </div>
                {sidebarTab === "partidas" && (
                    <div className="relative">
                      <Search
                        className="absolute left-4 top-1/2 -translate-y-1/2 text-[#888]"
                        size={14}
                      />
                      <input
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Buscar partida..."
                        className="w-full bg-[#F5F5F5] pl-11 pr-4 py-3.5 text-[12px] focus:outline-none transition-all placeholder:text-[#AAA]"
                      />
                    </div>
                  )}
                </div>
                <div className="h-[1px] w-full bg-[#D1D1CF] mx-0" />
                <div className="flex-1 overflow-y-auto p-4 pt-8 custom-scrollbar relative">
                  {sidebarTab === "partidas" ? (
                    isFiltering ? (
                    <div className="space-y-1">
                      {[...leafMatches]
                        .sort((a, b) => a.code.localeCompare(b.code))
                        .map((p) => {
                          const isSelected = sheetItems.some(
                            (si) => si.partidaId === (p as any).id,
                          );
                          const userCreated = isUserCreated(p);
                          const isTitulo =
                            (p as any).tipo === "TITULO" ||
                            (p as any).columnK === "TITULO";
                          const isEditable = userCreated;
                          const hasCheckbox = p.level >= 2 && !isTitulo;
                          return (
                            <div
                              key={(p as any).id}
                              onClick={() =>
                                hasCheckbox && togglePartida((p as any).id)
                              }
                              className={cn(
                                "group flex items-center gap-2 py-2.5 px-4 cursor-pointer transition-all border rounded-[2px] mb-2 partida-container",
                                isSelected
                                  ? "bg-[#1A1A1A] text-white border-[#1A1A1A] shadow-md"
                                  : "bg-white hover:border-[#1A1A1A] hover:shadow-sm border-[#D1D1CF]",
                                !hasCheckbox && "cursor-default opacity-80",
                              )}
                            >
                              <div className="w-6 flex-shrink-0 flex items-center justify-center">
                                {hasCheckbox && (
                                  <div
                                    className={cn(
                                      "w-4 h-4 border rounded-[2px] flex items-center justify-center transition-colors",
                                      isSelected
                                        ? "bg-white border-white text-[#1A1A1A]"
                                        : "border-[#D1D1CF] bg-[#F9F9F9]",
                                    )}
                                  >
                                    {isSelected && (
                                      <Check size={10} strokeWidth={4} />
                                    )}
                                  </div>
                                )}
                              </div>
                              <div className="flex flex-col gap-0.5 min-w-0 flex-1">
                                <span
                                  className={cn(
                                    "text-[9px] font-mono shrink-0 uppercase tracking-widest",
                                    isSelected ? "text-white/60" : "text-[#888]",
                                  )}
                                >
                                  {p.code}
                                </span>
                                <span
                                  className={cn(
                                    "text-[12px] font-bold uppercase truncate",
                                    isSelected ? "text-white" : "",
                                  )}
                                >
                                  {p.name}
                                </span>
                              </div>
                              {isEditable && (
                                <div className="flex gap-1 items-center ml-2 opacity-0 group-hover:opacity-100 transition-opacity">
                                  <button
                                    type="button"
                                    onClick={(e) => editPartida(p.code, p.name, e)}
                                    title="Editar partida"
                                    className={cn(
                                      "relative z-50 p-1 hover:bg-[#D1D1CF]/30 rounded transition-colors",
                                      isSelected
                                        ? "text-white/70 hover:text-white"
                                        : "text-[#888] hover:text-[#1A1A1A]",
                                    )}
                                  >
                                    <Edit2
                                      size={12}
                                      className="pointer-events-none"
                                    />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={(e) => triggerDelete(p.code, e)}
                                    title="Eliminar partida"
                                    className="relative z-50 p-1 hover:bg-rose-50 text-rose-400 hover:text-rose-600 rounded transition-colors"
                                  >
                                    <Trash2
                                      size={12}
                                      className="pointer-events-none"
                                    />
                                  </button>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      {leafMatches.length === 0 && (
                        <div className="text-center py-10">
                          <p className="text-[11px] text-[#888] uppercase tracking-widest">
                            No se encontraron partidas
                          </p>
                        </div>
                      )}
                    </div>
                  ) : (
                    renderPartidaTree()
                  )
                ) : sidebarTab === "componentes" ? (
                  renderComponentesView()
                ) : (
                  renderProjectInfoView()
                )}
              </div>

                {/* Sidebar Footer Controls - Adobe style */}
                <div className="mt-auto border-t border-[#F4F4F2] bg-[#F9F9F9]/50 shrink-0 h-[100px] pl-[32px] pt-[10px] pr-0 flex flex-col gap-4">
                  {/* Search for Sheet */}
                  <div className="relative pr-4">
                    <Search
                      className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#AAA]"
                      size={12}
                    />
                    <input
                      value={sheetSearch}
                      onChange={(e) => setSheetSearch(e.target.value)}
                      placeholder="Buscar en el documento..."
                      className="w-full bg-white border border-[#D1D1CF] pl-7 pr-3 h-[30px] mt-0 mr-0 text-[10px] focus:outline-none focus:border-[#1A1A1A] placeholder:text-[#AAA] rounded-[2px]"
                    />
                    {sheetSearch && (
                      <button
                        onClick={() => setSheetSearch("")}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-[#AAA] hover:text-black"
                      >
                        <X size={10} />
                      </button>
                    )}
                  </div>

                  <div className="flex items-center justify-between px-1">
                    <div className="flex gap-1">
                      <button
                        onClick={undo}
                        disabled={historyIndex <= 0}
                        className="p-1.5 hover:bg-white hover:shadow-sm border border-transparent hover:border-[#D1D1CF] rounded transition-all text-[#888] disabled:opacity-20"
                        title="Deshacer"
                      >
                        <Undo2 size={14} />
                      </button>
                      <button
                        onClick={redo}
                        disabled={historyIndex >= history.length - 1}
                        className="p-1.5 hover:bg-white hover:shadow-sm border border-transparent hover:border-[#D1D1CF] rounded transition-all text-[#888] disabled:opacity-20"
                        title="Rehacer"
                      >
                        <Redo2 size={14} />
                      </button>
                    </div>
                    <div className="flex items-center gap-0.5">
                      <button
                        onClick={() => setZoom(Math.max(0.3, zoom - 0.1))}
                        className="p-1 text-[#888] hover:text-black transition-colors"
                        title="Zoom Out"
                      >
                        <Minus size={14} />
                      </button>
                      <span
                        className="text-[9px] font-mono text-[#888] tabular-nums min-w-[35px] text-center cursor-pointer hover:text-black"
                        onClick={() => setZoom(1)}
                        title="Reset Zoom"
                      >
                        {Math.round(zoom * 100)}%
                      </span>
                      <button
                        onClick={() => setZoom(Math.min(2.5, zoom + 0.1))}
                        className="p-1 text-[#888] hover:text-black transition-colors"
                        title="Zoom In"
                      >
                        <Plus size={14} />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Workspace */}
        <div className="flex-1 flex flex-col overflow-hidden bg-[#F4F4F2]/30">
          <main className="flex-1 p-12 overflow-auto flex justify-center relative custom-scrollbar">
            <div
              className="relative h-fit"
              style={{
                transform: `scale(${zoom})`,
                transformOrigin: "top center",
              }}
            >
            {/* Paper Mockup */}
            <div className="flex-1 flex flex-col items-center">
              {sortedSheetItems.length === 0 ? (
                <div 
                  id="printable-sheet"
                  lang="es"
                  className="bg-white border border-zinc-200 p-20 flex flex-col gap-12 transition-all duration-500 origin-top w-[210mm] min-h-[297mm]"
                >
                  <div className="h-64 flex flex-col items-center justify-center border-2 border-dashed border-[#F4F4F2] text-[#D1D1CF] uppercase tracking-widest text-[11px] mb-8">
                    Hoja de trabajo vacía
                  </div>
                </div>
              ) : (
                <div id="printable-sheet" lang="es" className="flex flex-col gap-8 pb-32 font-arial h-fit select-none">
                    <div
                    className="bg-white border border-zinc-200 pt-[72px] px-[72px] pb-[96px] flex flex-col transition-all duration-500 origin-top relative shrink-0 w-[794px]"
                      style={{ minHeight: "1123px" }}
                    >
                      {/* Header */}
                      <div className="flex justify-between items-start border-none w-full pb-2 mb-5 opacity-50">
                        <div className="flex items-center grayscale">
                          <img src={ELEMENTAL_LOGO_BASE64} alt="ELEMENTAL" style={{ height: '14.3281px', width: '146.594px' }} />
                        </div>
                        <div className="text-right">
                           {isRenamingProject ? (
                             <input
                               autoFocus
                               type="text"
                               value={tempProjectTitle}
                               onChange={(e) => setTempProjectTitle(e.target.value)}
                               onBlur={handleRenameProject}
                               onKeyDown={(e) => {
                                 if (e.key === "Enter") handleRenameProject();
                                 if (e.key === "Escape") setIsRenamingProject(false);
                               }}
                               className="text-[13.33px] font-bold uppercase tracking-tight text-right text-black border-b border-black outline-none bg-transparent min-w-[150px]"
                             />
                           ) : (
                             <h1 
                               onClick={() => {
                                 setTempProjectTitle(project?.title || "");
                                 setIsRenamingProject(true);
                               }}
                               className="text-[13.33px] font-bold uppercase tracking-tight text-[#1A1A1A] font-arial cursor-pointer hover:bg-zinc-50 px-1 -mx-1 rounded transition-colors"
                             >
                               {project?.title}
                             </h1>
                           )}
                          <p className="text-[10px] text-[#666] mt-0.5 whitespace-pre-line">
                            {`Especificaciones Técnicas\nEstándar NCh 1156`}
                          </p>
                        </div>
                      </div>

                      <div className="flex-1 flex flex-col w-full">
                        {(() => {
                          const idFrequency = (sheetItems || []).reduce(
                            (acc, item) => {
                              acc[item.partidaId] = (acc[item.partidaId] || 0) + 1;
                              return acc;
                            },
                            {} as Record<string, number>,
                          );

                          const itemsToShow = sortedSheetItems.filter(item => 
                            item.data.code !== '0' && 
                            item.data.code !== '00' && 
                            !item.data.code.startsWith('0 ') && 
                            !item.data.code.startsWith('00 ')
                          );

                          return itemsToShow.map((item, itemIdx) => {
                          const isDuplicate = idFrequency[item.partidaId] > 1;
                          const isTituloStructural =
                            item.data.level === 1 ||
                            (item.data as any).tipo === "TITULO" ||
                            (item.data as any).columnK === "TITULO" ||
                            (item.data as any).presupuesto === "TITULO";

                          const getBgColor = (level: number) => {
                            if (level === 1) return "bg-black";
                            if (level === 2) return "bg-[#9A9A9A]";
                            if (level === 3) return "bg-white";
                            return "bg-transparent";
                          };

                          const getTextColor = (level: number) => {
                            if (level === 1) return "text-white";
                            return "text-black";
                          };

                          const isBold = item.data.level <= 3;
                          const isNormal = item.data.level >= 4;

                          if (isTituloStructural) {
                            return (
                              <motion.div
                                key={item.instanceId}
                                data-instance-id={item.instanceId}
                                ref={(el) => {
                                  previewRefs.current[item.instanceId] = el;
                                  itemRefs.current[item.instanceId] = el;
                                }}
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                className={cn(
                                  "transition-colors w-[654px] px-0 min-h-[25px] flex items-center mb-1 last:mb-0",
                                  getBgColor(item.data.level),
                                )}
                              >
                                <div className="flex gap-6 items-baseline w-full">
                                  <span
                                    className={cn(
                                      "text-[13.33px] w-[100px] shrink-0 text-left pl-1 ml-0 font-arial",
                                      isBold ? "font-bold" : "font-normal",
                                      getTextColor(item.data.level),
                                    )}
                                  >
                                    {item.data.code}
                                  </span>
                                  <h4
                                    className={cn(
                                      "text-[13.33px] uppercase tracking-tight flex-1 break-words whitespace-pre-wrap py-1 font-arial flex items-center",
                                      isBold ? "font-bold" : "font-normal",
                                      getTextColor(item.data.level),
                                    )}
                                  >
                                    <span className="flex-1">{item.data.name}</span>
                                  </h4>
                                </div>
                              </motion.div>
                            );
                          }

                          const lock = locks[item.instanceId];
                          const isLockedByOther = lock && lock.userId !== user.uid;

                          return (
                            <motion.div
                              key={item.instanceId}
                              data-instance-id={item.instanceId}
                              ref={(el) => {
                                previewRefs.current[item.instanceId] = el;
                                itemRefs.current[item.instanceId] = el;
                              }}
                              initial={{ opacity: 0, x: -10 }}
                              animate={{ opacity: 1, x: 0 }}
                              className={cn(
                                "group relative w-[654px] transition-all p-0 rounded-[0px] mb-1 last:mb-0 min-h-[25px] cursor-text",
                                getBgColor(item.data.level),
                                isLockedByOther && "opacity-100 transition-all"
                              )}
                              onClick={() => {
                                if (!isLockedByOther) {
                                  // Removed setFocusedInstanceId(item.instanceId) to avoid self-highlight
                                }
                              }}
                              style={isLockedByOther ? { 
                                outline: `2px solid ${getUserColor(lock.userId)}`,
                                outlineOffset: '-0px',
                                transition: 'all 0.2s ease-in-out',
                                boxShadow: focusedInstanceId === item.instanceId ? `0 0 0 4px ${getUserColor(lock.userId)}20` : 'none',
                                zIndex: focusedInstanceId === item.instanceId ? 40 : 10
                              } : (focusedInstanceId === item.instanceId && (!lock || lock.userId !== user.uid)) ? {
                                outline: `2px dashed ${getUserColor(lock?.userId || user.uid)}`,
                                outlineOffset: '2px',
                                backgroundColor: `${getUserColor(lock?.userId || user.uid)}05`,
                                zIndex: 40
                              } : {}}
                            >
                              {isLockedByOther && (
                                <div className="absolute -left-[2px] -top-5 flex items-center animate-in fade-in slide-in-from-bottom-2 z-30 pointer-events-none">
                                  <div 
                                    className="h-5 w-5 rounded-sm flex items-center justify-center shadow-sm border border-white"
                                    style={{ backgroundColor: getUserColor(lock.userId) }}
                                  >
                                    <span className="text-[9px] font-bold text-white uppercase">
                                      {getInitials(lock.email)}
                                    </span>
                                  </div>
                                </div>
                              )}

                              <div className="flex gap-6 items-start">
                                <div className="flex flex-col shrink-0 w-[100px]">
                                  <span
                                    className={cn(
                                      "text-[13.33px] shrink-0 transition-colors py-1 rounded-[1px] text-left min-h-[25px] flex items-center pl-1 ml-0 font-arial",
                                      isBold ? "font-bold" : "font-normal",
                                      isDuplicate
                                        ? "text-[#198e00]"
                                        : getTextColor(item.data.level),
                                    )}
                                  >
                                    {item.data.code}
                                  </span>
                                </div>

                                <div className="flex-1 break-words min-w-0 pr-0">
                                  <div className="flex justify-between items-start gap-4">
                                    <h4
                                      className={cn(
                                        "text-[13.33px] uppercase tracking-tight break-words whitespace-pre-wrap mt-0 mb-[5px] pt-1 w-full text-left min-h-[26px] flex items-center font-arial",
                                        isBold ? "font-bold" : "font-normal",
                                        getTextColor(item.data.level),
                                      )}
                                    >
                                      <span className="flex-1">{item.data.name}</span>
                                    </h4>

                                    <AnimatePresence>
                                        <motion.div
                                          initial={{ opacity: 0, y: -10 }}
                                          animate={{ opacity: 1, y: 0 }}
                                          className="flex items-center gap-4 ml-auto shrink-0 mt-0"
                                        >
                                          <div
                                            className={cn(
                                              "w-12 text-right text-[10px]",
                                              item.data.level === 1
                                                ? "text-white/70"
                                                : "text-[#666]",
                                            )}
                                          >
                                            {!item.unit || item.unit === "" ? (
                                              <span>-</span>
                                            ) : item.unit.toLowerCase() === "x" ? (
                                              <input
                                                type="text"
                                                placeholder="..."
                                                value={item.customUM || ""}
                                                onChange={(e) =>
                                                  updateItemUM(
                                                    item.instanceId,
                                                    e.target.value,
                                                  )
                                                }
                                                className={cn(
                                                  "w-10 border-b text-right bg-transparent outline-none focus:border-black",
                                                  item.data.level === 1
                                                    ? "border-white/30"
                                                    : "border-[#D1D1CF]",
                                                )}
                                              />
                                            ) : (
                                              <span>{formatUnit(item.unit)}</span>
                                            )}
                                          </div>

                                            <div className="flex items-center gap-2 ml-auto shrink-0 mt-0">
                                              <button
                                                onClick={() =>
                                                  toggleIndustrializado(item.instanceId)
                                                }
                                                className="flex items-center gap-2 group"
                                              >
                                                <div className={cn(
                                                  "w-7 h-3.5 rounded-full relative transition-colors duration-200 border",
                                                  item.isIndustrializado ? "bg-[#1A1A1A] border-[#1A1A1A]" : "bg-zinc-100 border-zinc-200"
                                                )}>
                                                  <motion.div 
                                                    animate={{ x: item.isIndustrializado ? 14 : 2 }}
                                                    initial={false}
                                                    className={cn(
                                                      "absolute top-0.5 w-2 h-2 rounded-full",
                                                      item.isIndustrializado ? "bg-white" : "bg-zinc-400"
                                                    )}
                                                  />
                                                </div>
                                                <span className={cn(
                                                  "text-[9px] font-bold uppercase tracking-widest transition-colors",
                                                  item.isIndustrializado ? "text-[#1A1A1A]" : "text-[#888]"
                                                )}>
                                                  {item.isIndustrializado ? "OFF-SITE" : "ON-SITE"}
                                                </span>
                                              </button>
                                            </div>
                                        </motion.div>
                                    </AnimatePresence>
                                  </div>

                                    <AnimatePresence>
                                      <motion.div
                                        initial={{ opacity: 0, height: 0 }}
                                        animate={{ opacity: 1, height: "auto" }}
                                        className="mt-0 flex flex-col relative overflow-visible"
                                      >
                                        <div className="group/ai relative">
                                          <AutoResizeTextarea
                                            placeholder="escribir indicación..."
                                            value={item.customText}
                                            spellCheck={editingTextId === item.instanceId + "-text"}
                                            lang="es-CL"
                                            readOnly={!canEditPartida(item.partidaId) || (locks[item.instanceId] && locks[item.instanceId].userId !== user.uid)}
                                            onChange={(val) => {
                                              updateSheetItemText(
                                                item.instanceId,
                                                val,
                                              );
                                            }}
                                            onFocus={() => {
                                              if (canEditPartida(item.partidaId)) {
                                                setEditingTextId(item.instanceId + "-text");
                                                // Removed setFocusedInstanceId to avoid self-highlight
                                              }
                                            }}
                                            onBlur={() => {
                                              setEditingTextId(null);
                                              // Removed setFocusedInstanceId
                                            }}
                                            className={cn(
                                              "w-full text-[13.33px] leading-[18px] h-[18px] font-bold bg-transparent border-none focus:outline-none transition-all mt-0 mb-[5px] break-words whitespace-pre-wrap rounded-sm px-0 -ml-0 font-arial resize-none overflow-hidden",
                                              (!canEditPartida(item.partidaId) || (locks[item.instanceId] && locks[item.instanceId].userId !== user.uid)) && "cursor-default opacity-60",
                                              editingTextId === item.instanceId + "-text"
                                                ? "text-black"
                                                : item.customText.trim() !== ""
                                                  ? "text-[#323232]"
                                                  : "text-red-500",
                                              item.data.level === 1
                                                ? "placeholder:text-white/30"
                                                : "placeholder:text-red-500/60",
                                            )}
                                            style={{ minHeight: "18px" }}
                                          />

                                          {/* Normative Action Button */}
                                          {editingTextId === item.instanceId + "-text" && !isAnalyzingNormative && (
                                            <div className="absolute -right-10 top-0 flex gap-1 z-30">
                                              <button
                                                onMouseDown={(e) => {
                                                  e.preventDefault();
                                                  handleNormativeCheck(item.instanceId, item.customText, 'text', item.data.name);
                                                }}
                                                className={cn(
                                                  "p-1.5 rounded-full bg-white border border-zinc-200 text-[#1A1A1A] shadow-sm hover:border-[#1A1A1A] hover:bg-zinc-50 transition-all scale-90 hover:scale-100",
                                                  documentosNormativos.length === 0 && "opacity-50 grayscale cursor-not-allowed"
                                                )}
                                                title={documentosNormativos.length > 0 ? "Validar contra Normativa" : "Cargue una normativa para validar"}
                                              >
                                                <Scale size={12} />
                                              </button>
                                            </div>
                                          )}

                                          {isAnalyzingNormative === item.instanceId + '-text' && (
                                            <div className="absolute -right-8 top-1 p-1">
                                              <RefreshCcw size={12} className="animate-spin text-zinc-400" />
                                            </div>
                                          )}
                                        </div>
                                        {editingTextId === item.instanceId + "-spec" ? (
                                          <div className="group/ai relative">
                                            <AutoResizeTextarea
                                              placeholder="redactar especificación técnica..."
                                              autoFocus
                                              value={item.specification || ""}
                                              spellCheck={editingTextId === item.instanceId + "-spec"}
                                              lang="es-CL"
                                              readOnly={!canEditPartida(item.partidaId) || (locks[item.instanceId] && locks[item.instanceId].userId !== user.uid)}
                                              onChange={(val) => {
                                                updateSheetItemSpecification(
                                                  item.instanceId,
                                                  val,
                                                );
                                              }}
                                              onFocus={() => {
                                                if (canEditPartida(item.partidaId)) {
                                                  setEditingTextId(item.instanceId + "-spec");
                                                  // Removed setFocusedInstanceId
                                                }
                                              }}
                                              onBlur={() => {
                                                setEditingTextId(null);
                                                // Removed setFocusedInstanceId
                                              }}
                                              className={cn(
                                                "w-full text-[13.33px] leading-[16px] text-justify bg-transparent border-none focus:outline-none transition-all mt-0 mb-[25px] break-words whitespace-pre-wrap rounded-sm px-0 ml-0 font-arial text-black",
                                                (locks[item.instanceId] && locks[item.instanceId].userId !== user.uid) && "opacity-60"
                                              )}
                                              style={{ minHeight: "40px" }}
                                            />
                                              
                                              {/* Normative Action Button */}
                                              {!isAnalyzingNormative && (
                                                <div className="absolute -right-10 top-0 flex gap-1 z-30">
                                                  <button
                                                    onMouseDown={(e) => {
                                                      e.preventDefault();
                                                      handleNormativeCheck(item.instanceId, item.specification || "", 'spec', item.data.name);
                                                    }}
                                                    className={cn(
                                                      "p-1.5 rounded-full bg-white border border-zinc-200 text-[#1A1A1A] shadow-sm hover:border-[#1A1A1A] hover:bg-zinc-50 transition-all scale-90 hover:scale-100",
                                                      documentosNormativos.length === 0 && "opacity-50 grayscale cursor-not-allowed"
                                                    )}
                                                    title={documentosNormativos.length > 0 ? "Validar contra Normativa" : "Cargue una normativa para validar"}
                                                  >
                                                    <Scale size={12} />
                                                  </button>
                                              </div>
                                            )}

                                              {isAnalyzingNormative === item.instanceId + '-spec' && (
                                                <div className="absolute -right-8 top-1 p-1">
                                                  <RefreshCcw size={12} className="animate-spin text-zinc-400" />
                                                </div>
                                              )}
                                          </div>
                                        ) : (
                                          <div className="group/ai relative">
                                            <div 
                                              onClick={() => {
                                                if (canEditPartida(item.partidaId)) {
                                                  setEditingTextId(item.instanceId + "-spec");
                                                }
                                              }}
                                              className={cn(
                                                "w-full text-[13.33px] leading-[16px] text-justify bg-transparent border-none transition-all mt-0 mb-[25px] break-words whitespace-pre-wrap rounded-sm px-0 ml-0 font-arial cursor-text min-h-[40px]",
                                                !canEditPartida(item.partidaId) && "cursor-default",
                                                (item.specification || "").trim() !== ""
                                                  ? "text-[#323232]"
                                                  : "text-red-500/60 font-light italic",
                                              )}
                                            >
                                              {(item.specification || "").trim() === "" ? (
                                                "redactar especificación técnica..."
                                              ) : (
                                                (item.specification || "").split('\n').map((p, pIdx) => (
                                                  <div key={pIdx} className={cn(p.trim() === "" ? "h-2" : "mb-2 last:mb-0")}>
                                                    {p}
                                                  </div>
                                                ))
                                              )}
                                            </div>
                                          </div>
                                        )}
                                      </motion.div>
                                    </AnimatePresence>
                                  </div>

                                  {canEditPartida(item.partidaId) && (
                                    <div 
                                      data-html2canvas-ignore="true"
                                      className="flex flex-col gap-1 absolute -left-12 opacity-0 group-hover:opacity-100 transition-all print:hidden"
                                    >
                                    <button
                                      onClick={(e) => {
                                        e.preventDefault();
                                        e.stopPropagation();
                                        duplicateOnSheet(item.instanceId);
                                      }}
                                      className="p-1.5 text-[#888] hover:text-[#1A1A1A] transition-colors"
                                      title="Duplicar en hoja"
                                    >
                                      <Copy size={14} />
                                    </button>
                                    <button
                                      onClick={() => removeFromSheet(item.instanceId)}
                                      className="p-1.5 text-[#888] hover:text-rose-500 transition-colors"
                                      title="Quitar de la hoja"
                                    >
                                      <Trash2 size={14} />
                                    </button>
                                  </div>
                                  )}
                                </div>
                              </motion.div>
                            );
                          });
                        })()
                      }
                    </div>

                      <div className="mt-auto pt-6 border-none flex justify-end items-center text-[13.33px] font-arial text-[#888] tracking-widest">
                        <span>1 de 1</span>
                      </div>
                    </div>
                </div>
              )}
            </div>
          </div>
        </main>

        {/* Normative Analysis Panel - TABLE VERSION */}
        <AnimatePresence>
          {normativeAnalysisResult && (
            <motion.div
              initial={{ width: 0, opacity: 0 }}
              animate={{ width: 550, opacity: 1 }}
              exit={{ width: 0, opacity: 0 }}
              transition={{ type: "spring", damping: 25, stiffness: 200 }}
              className="border-l border-[#D1D1CF] bg-white flex flex-col overflow-hidden shrink-0 z-20"
            >
              <div className="p-6 border-b border-[#F4F4F2] flex justify-between items-center bg-zinc-50/50">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-white rounded-full shadow-sm border border-zinc-100">
                    <Scale className="text-zinc-500" size={16} />
                  </div>
                  <div>
                    <h2 className="text-[12px] font-bold tracking-tight text-[#1A1A1A] uppercase">
                      Auditoría Normativa
                    </h2>
                    <p className="text-[9px] text-zinc-400 font-mono uppercase tracking-widest mt-0.5 max-w-[300px] truncate">
                      {normativeAnalysisResult.title}
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setNormativeAnalysisResult(null)}
                  className="p-2 hover:bg-zinc-100 rounded-full transition-colors text-zinc-400 hover:text-zinc-900"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="flex-1 overflow-auto custom-scrollbar p-6">
                {/* Cumple Section */}
                <div className="mb-10">
                  <div className="flex items-center gap-2 mb-4">
                    <div className="px-2 py-1 bg-green-100 rounded-[2px]">
                      <span className="text-[9px] font-bold text-green-700 uppercase tracking-widest">Lo que cumple</span>
                    </div>
                    <div className="flex-1 h-px bg-green-100"></div>
                  </div>
                  
                  {normativeAnalysisResult.cumple.length === 0 ? (
                    <p className="text-[11px] text-zinc-400 italic px-3">No se detectaron cumplimientos específicos.</p>
                  ) : (
                    <div className="border border-zinc-100 rounded-[2px] overflow-hidden shadow-sm">
                      <table className="w-full text-left border-collapse">
                        <thead className="bg-zinc-50 border-b border-zinc-100">
                          <tr>
                            <th className="px-3 py-2 text-[9px] font-bold uppercase text-zinc-400 tracking-wider">Descripción</th>
                            <th className="px-3 py-2 text-[9px] font-bold uppercase text-zinc-400 tracking-wider w-16">Pág.</th>
                            <th className="px-3 py-2 text-[9px] font-bold uppercase text-zinc-400 tracking-wider w-12 text-center">Det.</th>
                          </tr>
                        </thead>
                        <tbody>
                          {normativeAnalysisResult.cumple.map((item, idx) => (
                            <React.Fragment key={`cumple-${idx}`}>
                              <tr className="border-b border-zinc-50 last:border-0 group hover:bg-zinc-50/50 transition-colors">
                                <td className="px-3 py-3 text-[11px] text-zinc-600 leading-relaxed font-arial">{item.descripcion}</td>
                                <td className="px-3 py-3 text-[10px] font-mono text-zinc-400">{item.pagina}</td>
                                <td className="px-3 py-3 text-center">
                                  <button
                                    onClick={() => setExpandedCitas(prev => ({ ...prev, [`cumple-${idx}`]: !prev[`cumple-${idx}`] }))}
                                    className={cn(
                                      "p-1.5 rounded-full transition-all",
                                      expandedCitas[`cumple-${idx}`] ? "bg-green-100 text-green-700" : "text-zinc-300 hover:text-zinc-900"
                                    )}
                                  >
                                    <Eye size={12} />
                                  </button>
                                </td>
                              </tr>
                              <AnimatePresence>
                                {expandedCitas[`cumple-${idx}`] && (
                                  <tr>
                                    <td colSpan={3} className="px-3 pb-3">
                                      <motion.div
                                        initial={{ height: 0, opacity: 0 }}
                                        animate={{ height: "auto", opacity: 1 }}
                                        exit={{ height: 0, opacity: 0 }}
                                        className="overflow-hidden"
                                      >
                                        <div className="bg-green-50/50 p-4 rounded-[2px] border border-green-100/50 italic text-[11px] text-green-800 font-arial leading-relaxed shadow-inner">
                                          "{item.cita_textual}"
                                          <div className="mt-2 text-[9px] font-bold text-green-600/60 uppercase tracking-widest not-italic">
                                            Origen: {item.documento}
                                          </div>
                                        </div>
                                      </motion.div>
                                    </td>
                                  </tr>
                                )}
                              </AnimatePresence>
                            </React.Fragment>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {/* Falta Section */}
                <div>
                  <div className="flex items-center gap-2 mb-4">
                    <div className="px-2 py-1 bg-rose-100 rounded-[2px]">
                      <span className="text-[9px] font-bold text-rose-700 uppercase tracking-widest">Lo que falta</span>
                    </div>
                    <div className="flex-1 h-px bg-rose-100"></div>
                  </div>
                  
                  {normativeAnalysisResult.falta.length === 0 ? (
                    <p className="text-[11px] text-zinc-400 italic px-3">No se detectaron omisiones normativas.</p>
                  ) : (
                    <div className="border border-zinc-100 rounded-[2px] overflow-hidden shadow-sm">
                      <table className="w-full text-left border-collapse">
                        <thead className="bg-zinc-50 border-b border-zinc-100">
                          <tr>
                            <th className="px-3 py-2 text-[9px] font-bold uppercase text-zinc-400 tracking-wider">Descripción</th>
                            <th className="px-3 py-2 text-[9px] font-bold uppercase text-zinc-400 tracking-wider w-16">Pág.</th>
                            <th className="px-3 py-2 text-[9px] font-bold uppercase text-zinc-400 tracking-wider w-12 text-center">Det.</th>
                          </tr>
                        </thead>
                        <tbody>
                          {normativeAnalysisResult.falta.map((item, idx) => (
                            <React.Fragment key={`falta-${idx}`}>
                              <tr className="border-b border-zinc-50 last:border-0 group hover:bg-zinc-50/50 transition-colors">
                                <td className="px-3 py-3 text-[11px] text-rose-900 leading-relaxed font-arial bg-rose-50/20">{item.descripcion}</td>
                                <td className="px-3 py-3 text-[10px] font-mono text-rose-400 bg-rose-50/20">{item.pagina}</td>
                                <td className="px-3 py-3 text-center bg-rose-50/20">
                                  <button
                                    onClick={() => setExpandedCitas(prev => ({ ...prev, [`falta-${idx}`]: !prev[`falta-${idx}`] }))}
                                    className={cn(
                                      "p-1.5 rounded-full transition-all",
                                      expandedCitas[`falta-${idx}`] ? "bg-rose-200 text-rose-700" : "text-rose-300 hover:text-rose-900"
                                    )}
                                  >
                                    <Eye size={12} />
                                  </button>
                                </td>
                              </tr>
                              <AnimatePresence>
                                {expandedCitas[`falta-${idx}`] && (
                                  <tr>
                                    <td colSpan={3} className="px-3 pb-3 bg-rose-50/20">
                                      <motion.div
                                        initial={{ height: 0, opacity: 0 }}
                                        animate={{ height: "auto", opacity: 1 }}
                                        exit={{ height: 0, opacity: 0 }}
                                        className="overflow-hidden"
                                      >
                                        <div className="bg-white p-4 rounded-[2px] border border-rose-200 italic text-[11px] text-rose-900 font-arial leading-relaxed shadow-sm">
                                          "{item.cita_textual}"
                                          <div className="mt-2 text-[9px] font-bold text-rose-600/60 uppercase tracking-widest not-italic">
                                            Origen: {item.documento}
                                          </div>
                                        </div>
                                      </motion.div>
                                    </td>
                                  </tr>
                                )}
                              </AnimatePresence>
                            </React.Fragment>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>

              <div className="p-6 bg-zinc-50 border-t border-[#F4F4F2] flex justify-between items-center shrink-0">
                <p className="text-[9px] text-zinc-400 font-mono uppercase tracking-widest leading-none">
                  Auditoría Finalizada
                </p>
                <button 
                  onClick={() => setNormativeAnalysisResult(null)}
                  className="text-[10px] font-bold uppercase tracking-widest text-[#1A1A1A] hover:opacity-70 transition-colors"
                >
                  Cerrar Auditoría
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>

      {/* Modal de Confirmación de Eliminación Proyectos (Editor) */}
      <AnimatePresence>
        {isDeletingProject && (
          <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="w-full max-w-[320px] bg-white rounded-2xl p-6 shadow-2xl border border-zinc-200"
            >
              <div className="flex flex-col items-center text-center">
                <div className="w-12 h-12 rounded-full bg-rose-100 flex items-center justify-center mb-4">
                  <Trash2 className="text-rose-500" size={24} />
                </div>
                
                <h2 className="text-lg font-bold text-zinc-900 mb-2">
                  ¿Eliminar Proyecto?
                </h2>
                <p className="text-sm text-zinc-500 mb-8 leading-relaxed">
                  ¿Estás seguro de que quieres eliminar este proyecto? Esta acción es permanente y no se podrá recuperar.
                </p>

                <div className="flex flex-col w-full gap-2">
                  <button
                    onClick={async () => {
                      await ProjectService.deleteProject(projectId);
                      onBack();
                    }}
                    className="w-full py-2.5 bg-rose-500 hover:bg-rose-600 text-white font-medium rounded-xl transition-colors"
                  >
                    Eliminar
                  </button>
                  <button
                    onClick={() => setIsDeletingProject(false)}
                    className="w-full py-2.5 bg-zinc-100 hover:bg-zinc-200 text-zinc-900 font-medium rounded-xl transition-colors"
                  >
                    Cancelar
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <style>{`
        @page {
          size: A4;
          margin: 0;
        }
        @media print {
          /* Reset and Hide all non-printable parts */
          html, body {
            margin: 0 !important;
            padding: 0 !important;
            height: auto !important;
            overflow: visible !important;
            background: white !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          
          /* Hide EVERYTHING by default */
          body > * {
            display: none !important;
          }
          
          /* Show ONLY the app container and the printable sheet */
          #root, #root > div, main, #printable-sheet {
            display: block !important;
            visibility: visible !important;
            position: relative !important;
            width: 100% !important;
            margin: 0 !important;
            padding: 0 !important;
            box-shadow: none !important;
            border: none !important;
            overflow: visible !important;
          }

          /* Reset layout for print */
          main {
            padding: 0 !important;
            background: white !important;
          }

          /* Ensure nested elements are visible */
          #printable-sheet * {
            visibility: visible !important;
          }

          /* Hide specific UI elements inside printable area if any */
          header, aside, nav, button, .no-print, [role="button"], .print\\:hidden {
            display: none !important;
          }
          
          /* Force page breaks */
          .break-before-page {
            display: block !important;
            break-before: page !important;
            page-break-before: always !important;
          }

          /* Fix for paper mockup padding which should be margins in print */
          #printable-sheet {
            padding: 15mm !important;
          }
        }
        .btn-editar, .btn-eliminar { cursor: pointer; position: relative; z-index: 50; }
        .custom-scrollbar::-webkit-scrollbar { width: 4px; }
        .custom-scrollbar::-webkit-scrollbar-track { background: transparent; }
        .custom-scrollbar::-webkit-scrollbar-thumb { background: #D1D1CF; }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover { background: #1A1A1A; }
      `}</style>

      {/* Creation Modal */}
      <AnimatePresence>
        {showCreateModal && (
          <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="w-full max-w-[440px] bg-white rounded-2xl p-8 shadow-2xl border border-zinc-200 relative"
            >
              <button
                onClick={() => {
                  setShowCreateModal(false);
                  setEditingId(null);
                }}
                className="absolute top-6 right-6 text-zinc-400 hover:text-zinc-600 transition-colors"
              >
                <X size={20} />
              </button>
              
              <div className="mb-8 font-sans">
                <h2 className="text-xl font-bold text-zinc-900 mb-1">
                  {editingId ? "Editar Código" : "Crear código nuevo"}
                </h2>
                <p className="text-sm text-zinc-500">Agrega partidas personalizadas (Rango 81+)</p>
              </div>

              <div className="space-y-5">
                <div className="space-y-4">
                  <div>
                    <label className="text-[10px] font-bold uppercase text-zinc-400 tracking-widest block mb-1.5 ml-1">
                      Sección Principal
                    </label>
                    <select
                      value={parentL1}
                      onChange={(e) => {
                        setParentL1(e.target.value);
                        setParentL2("");
                        setParentL3("");
                      }}
                      className="w-full bg-zinc-50 border border-zinc-200 px-4 py-2.5 text-[13px] rounded-xl focus:outline-none focus:ring-2 focus:ring-zinc-900/5 transition-all"
                    >
                      <option value="">Seleccione Sección...</option>
                      {partidas
                        .filter((p) => p.level === 1)
                        .map((p) => (
                          <option key={(p as any).id || p.code} value={p.code}>
                            {p.code} - {p.name}
                          </option>
                        ))}
                    </select>
                  </div>

                  {parentL1 && (
                    <div>
                      <label className="text-[10px] font-bold uppercase text-zinc-400 tracking-widest block mb-1.5 ml-1">
                        Elemento (Opcional)
                      </label>
                      <select
                        value={parentL2}
                        onChange={(e) => {
                          setParentL2(e.target.value);
                          setParentL3("");
                        }}
                        className="w-full bg-zinc-50 border border-zinc-200 px-4 py-2.5 text-[13px] rounded-xl focus:outline-none focus:ring-2 focus:ring-zinc-900/5 transition-all"
                      >
                        <option value="">Ninguno</option>
                        {partidas
                          .filter((p) => p.parentCode === parentL1)
                          .map((p) => (
                            <option
                              key={(p as any).id || p.code}
                              value={p.code}
                            >
                              {p.code} - {p.name}
                            </option>
                          ))}
                      </select>
                    </div>
                  )}

                  {parentL2 && (
                    <div>
                      <label className="text-[10px] font-bold uppercase text-zinc-400 tracking-widest block mb-1.5 ml-1">
                        Sub-título (Opcional)
                      </label>
                      <select
                        value={parentL3}
                        onChange={(e) => setParentL3(e.target.value)}
                        className="w-full bg-zinc-50 border border-zinc-200 px-4 py-2.5 text-[13px] rounded-xl focus:outline-none focus:ring-2 focus:ring-zinc-900/5 transition-all"
                      >
                        <option value="">Ninguno</option>
                        {partidas
                          .filter((p) => p.parentCode === parentL2)
                          .map((p) => (
                            <option
                              key={(p as any).id || p.code}
                              value={p.code}
                            >
                              {p.code} - {p.name}
                            </option>
                          ))}
                      </select>
                    </div>
                  )}

                  <div className="flex gap-4">
                    <div className="w-24">
                      <label className="text-[10px] font-bold uppercase text-zinc-400 tracking-widest block mb-1.5 ml-1">
                        Folio
                      </label>
                      <input
                        type="number"
                        min="81"
                        value={newNum}
                        onChange={(e) => setNewNum(e.target.value)}
                        className={cn(
                          "w-full bg-zinc-50 border px-4 py-2.5 text-[13px] rounded-xl focus:outline-none transition-all",
                          codeError
                            ? "border-rose-500 focus:ring-2 focus:ring-rose-500/10"
                            : "border-zinc-200 focus:ring-2 focus:ring-zinc-900/5",
                        )}
                      />
                    </div>
                    <div className="flex-1">
                      <label className="text-[10px] font-bold uppercase text-zinc-400 tracking-widest block mb-1.5 ml-1">
                        Nombre de Partida
                      </label>
                      <Input
                        placeholder="Ej. Terminación Especial"
                        value={newName}
                        onChange={(e) => setNewName(e.target.value)}
                        className="rounded-xl border-zinc-200 bg-zinc-50/50 focus:bg-white focus:ring-2 focus:ring-zinc-900/5 transition-all"
                      />
                    </div>
                  </div>
                  {codeError && (
                    <p className="text-rose-500 text-[10px] uppercase font-bold tracking-tight mt-1 ml-1">
                      {codeError}
                    </p>
                  )}
                </div>

                <button
                  disabled={
                    !newName ||
                    !parentL1 ||
                    !newNum ||
                    isCreating ||
                    !!codeError
                  }
                  onClick={createNewCode}
                  className={cn(
                    "w-full py-3 font-medium rounded-xl transition-all shadow-sm active:scale-[0.98]",
                    (!newName || !parentL1 || !newNum || isCreating || !!codeError)
                      ? "bg-zinc-100 text-zinc-400 cursor-not-allowed"
                      : "bg-black text-white hover:bg-zinc-800"
                  )}
                >
                  {isCreating
                    ? "Guardando..."
                    : editingId
                      ? "Guardar Cambios"
                      : "Generar Código"}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Modal de Confirmación de Eliminación */}
      <AnimatePresence>
        {deletingCode && (
          <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="w-full max-w-[320px] bg-white rounded-2xl p-6 shadow-2xl border border-zinc-200"
            >
              <div className="flex flex-col items-center text-center">
                <div className="w-12 h-12 rounded-full bg-rose-100 flex items-center justify-center mb-4">
                  <Trash2 className="text-rose-500" size={24} />
                </div>
                
                <h2 className="text-lg font-bold text-zinc-900 mb-2">
                  ¿Eliminar Partida?
                </h2>
                <p className="text-sm text-zinc-500 mb-8 leading-relaxed">
                  ¿Estás seguro de que quieres eliminar esta partida? Esta acción no se puede deshacer.
                </p>

                <div className="flex flex-col w-full gap-2">
                  <button
                    onClick={executeDelete}
                    className="w-full py-2.5 bg-rose-500 hover:bg-rose-600 text-white font-medium rounded-xl transition-colors"
                  >
                    Eliminar
                  </button>
                  <button
                    onClick={() => setDeletingCode(null)}
                    className="w-full py-2.5 bg-zinc-100 hover:bg-zinc-200 text-zinc-900 font-medium rounded-xl transition-colors"
                  >
                    Cancelar
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
