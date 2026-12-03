import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X,
  LogOut,
  UserCircle,
  Target,
  CreditCard,
  ChevronRight,
  TrendingUp,
  Edit2,
  Check,
  Globe,
  Coins,
  Moon,
  Sun,
  Calculator,
  HelpCircle,
  SlidersHorizontal,
  Camera,
  Image as ImageIcon,
} from 'lucide-react';
import { User as UserType, authService } from '../services/authService';
import { compressAvatarToDataUrl } from '../utils/avatarUtils';

interface ProfileDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  user: UserType | null;
  onLogout: () => void;
  onSubscriptionsClick: () => void;
  onFixedIncomeClick: () => void;
  onRatesClick: () => void;
  onCalculatorClick: () => void;
  isDarkMode: boolean;
  toggleTheme: () => void;
  onHelpClick: () => void;
  onSetupPreviewClick?: () => void;
}

const ProfileDrawer: React.FC<ProfileDrawerProps> = ({
  isOpen,
  onClose,
  user,
  onLogout,
  onSubscriptionsClick,
  onFixedIncomeClick,
  onRatesClick,
  onCalculatorClick,
  isDarkMode,
  toggleTheme,
  onHelpClick,
  onSetupPreviewClick,
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const [editName, setEditName] = useState('');
  const [editPhoto, setEditPhoto] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');

  // Camera & gallery refs
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const mobileCameraInputRef = useRef<HTMLInputElement>(null);
  const [showCameraModal, setShowCameraModal] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const isMountedRef = useRef(true);
  const cameraOpenRef = useRef(false);

  const stopCameraStream = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  };

  useEffect(() => {
    if (user) {
      setEditName(user.name);
      setEditPhoto(user.photoURL || (user as any).picture || '');
    }
  }, [user]);

  useEffect(() => {
    if (!isOpen) {
      setIsEditing(false);
      setSaveError('');
      cameraOpenRef.current = false;
      stopCameraStream();
      setShowCameraModal(false);
    }
  }, [isOpen]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      cameraOpenRef.current = false;
      stopCameraStream();
    };
  }, []);

  const persistProfileUpdates = async (nextName: string, nextPhoto?: string) => {
    if (!user || saving) return;
    const trimmedName = nextName.trim();
    if (!trimmedName) {
      setSaveError('El nombre no puede estar vacío.');
      return;
    }

    setSaving(true);
    setSaveError('');
    try {
      const updates: { name: string; photoURL?: string } = { name: trimmedName };
      if (nextPhoto) updates.photoURL = nextPhoto;
      await authService.updateUserProfile(updates);
      setIsEditing(false);
    } catch (error) {
      console.error('Error updating profile:', error);
      setSaveError('No se pudo actualizar el perfil.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    await persistProfileUpdates(editName, editPhoto || undefined);
  };

  const handleFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setSaveError('Selecciona un archivo de imagen válido.');
      return;
    }

    setSaveError('');
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = async () => {
        try {
          const compressed = compressAvatarToDataUrl(img);
          setEditPhoto(compressed);
          // If user picked photo directly outside edit form, save immediately
          if (!isEditing && user) {
            await persistProfileUpdates(user.name, compressed);
          }
        } catch {
          setSaveError('No se pudo procesar la imagen.');
        }
      };
      img.onerror = () => setSaveError('No se pudo leer la imagen seleccionada.');
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  };

  const handleOpenCamera = () => {
    setSaveError('');
    setCameraError('');
    // Always use the device's native camera picker instead of a custom in-app camera screen
    mobileCameraInputRef.current?.click();
  };

  const handleCaptureCamera = async () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    try {
      const compressed = compressAvatarToDataUrl(video);
      cameraOpenRef.current = false;
      stopCameraStream();
      setShowCameraModal(false);
      setEditPhoto(compressed);
      if (!isEditing && user) {
        await persistProfileUpdates(user.name, compressed);
      }
    } catch {
      setCameraError('No se pudo capturar la foto.');
    }
  };

  const handleCloseCamera = () => {
    cameraOpenRef.current = false;
    stopCameraStream();
    setShowCameraModal(false);
    setCameraError('');
  };

  const financeItems = [
    { label: 'Gastos fijos', sub: 'Suscripciones y pagos', icon: CreditCard, onClick: onSubscriptionsClick },
    { label: 'Ingresos fijos', sub: 'Salarios y entradas', icon: TrendingUp, onClick: onFixedIncomeClick },
  ];

  const toolItems = [
    { label: 'Tasas de cambio', sub: 'BCV, Euro y USDT', icon: Globe, onClick: onRatesClick },
    { label: 'Calculadora', sub: 'Conversor de divisas', icon: Calculator, onClick: onCalculatorClick },
  ];

  const displayedPhoto = editPhoto || user?.photoURL || (user as any)?.picture || '';

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/65 backdrop-blur-md z-[55]"
            onClick={onClose}
          />

          {/* Hidden File Inputs */}
          <input
            ref={galleryInputRef}
            type="file"
            accept="image/*"
            onChange={handleFileSelected}
            className="hidden"
          />
          <input
            ref={mobileCameraInputRef}
            type="file"
            accept="image/*"
            capture="user"
            onChange={handleFileSelected}
            className="hidden"
          />

          {/* Drawer */}
          <motion.div
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 30, stiffness: 320 }}
            className="fixed top-0 right-0 h-full w-full max-w-md bg-[#F5F5F5] dark:bg-[#0C0C0E] border-l border-neutral-200/80 dark:border-white/[0.08] shadow-2xl z-[60]"
          >
            <div className="flex flex-col h-full">
              {/* Header */}
              <div className="flex items-center justify-between px-6 pt-6 pb-4">
                <h2 className="text-xl font-bold tracking-tight text-neutral-950 dark:text-white">
                  Perfil
                </h2>

                <div className="flex items-center gap-2.5">
                  {/* Monochrome Theme Switch */}
                  <button
                    type="button"
                    onClick={toggleTheme}
                    aria-label={isDarkMode ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
                    className="w-14 h-8 px-1 rounded-full bg-neutral-200 dark:bg-[#1E1E22] border border-neutral-300/60 dark:border-white/[0.08] flex items-center transition-colors"
                  >
                    <motion.div
                      layout
                      className="w-6 h-6 rounded-full bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 flex items-center justify-center shadow-sm"
                      initial={false}
                      animate={{ x: isDarkMode ? 24 : 0 }}
                      transition={{ type: 'spring', stiffness: 500, damping: 32 }}
                    >
                      {isDarkMode ? <Moon size={12} /> : <Sun size={12} />}
                    </motion.div>
                  </button>

                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Cerrar perfil"
                    className="w-9 h-9 rounded-full bg-neutral-200/80 dark:bg-white/[0.07] border border-neutral-300/40 dark:border-white/[0.06] flex items-center justify-center text-neutral-700 dark:text-neutral-300 hover:bg-neutral-300/70 dark:hover:bg-white/[0.12] transition-colors"
                  >
                    <X size={18} />
                  </button>
                </div>
              </div>

              {/* Scrollable Content */}
              <div className="flex-1 overflow-y-auto scrollable-list px-6 pb-6 space-y-5">
                {user ? (
                  <>
                    {/* Centered Identity Card */}
                    <div className="rounded-[26px] bg-white dark:bg-[#161619] border border-neutral-200/70 dark:border-white/[0.07] px-5 py-6 text-center">
                      <div className="relative w-24 h-24 mx-auto mb-3.5">
                        <div className="w-24 h-24 rounded-full bg-neutral-200 dark:bg-[#222226] border border-neutral-300/60 dark:border-white/10 flex items-center justify-center overflow-hidden">
                          {displayedPhoto ? (
                            <img
                              src={displayedPhoto}
                              alt={user.name}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <UserCircle size={44} className="text-neutral-500 dark:text-neutral-400" />
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setIsEditing(true);
                            setSaveError('');
                          }}
                          aria-label="Cambiar foto o nombre"
                          className="absolute bottom-0 right-0 w-8 h-8 rounded-full bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 border-2 border-white dark:border-[#161619] flex items-center justify-center shadow-sm hover:opacity-90 transition-opacity"
                        >
                          <Camera size={14} />
                        </button>
                      </div>

                      <div className="inline-flex items-center justify-center gap-1.5 max-w-full">
                        <h3 className="text-lg font-bold text-neutral-950 dark:text-white truncate">
                          {user.name}
                        </h3>
                        <button
                          type="button"
                          onClick={() => {
                            setIsEditing((v) => !v);
                            setSaveError('');
                          }}
                          aria-label="Editar perfil"
                          className="p-1.5 rounded-lg text-neutral-400 hover:text-neutral-950 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-white/[0.07] transition-colors shrink-0"
                        >
                          <Edit2 size={14} />
                        </button>
                      </div>

                      <p className="text-xs text-neutral-500 dark:text-neutral-400 truncate mt-0.5">
                        {user.email}
                      </p>

                      {/* Inline Edit Panel (Name + Camera / Gallery) */}
                      <AnimatePresence>
                        {isEditing && (
                          <motion.form
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: 'auto', opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            onSubmit={handleSaveProfile}
                            className="overflow-hidden text-left"
                          >
                            <div className="space-y-3 pt-4 mt-4 border-t border-neutral-200/60 dark:border-white/[0.06]">
                              <div>
                                <label className="block text-[11px] font-medium text-neutral-500 dark:text-neutral-400 mb-1.5 px-0.5">
                                  Nombre
                                </label>
                                <input
                                  type="text"
                                  value={editName}
                                  onChange={(e) => setEditName(e.target.value)}
                                  placeholder="Tu nombre"
                                  className="w-full bg-neutral-50 dark:bg-[#1E1E22] text-neutral-950 dark:text-white rounded-xl px-3.5 py-2.5 border border-neutral-200/80 dark:border-white/[0.08] focus:border-neutral-400 dark:focus:border-white/25 text-sm outline-none transition-colors"
                                />
                              </div>

                              <div>
                                <label className="block text-[11px] font-medium text-neutral-500 dark:text-neutral-400 mb-1.5 px-0.5">
                                  Foto de perfil
                                </label>
                                <div className="grid grid-cols-2 gap-2">
                                  <button
                                    type="button"
                                    onClick={handleOpenCamera}
                                    className="py-2.5 px-3 rounded-xl bg-neutral-100 hover:bg-neutral-200 dark:bg-[#1E1E22] dark:hover:bg-white/[0.1] border border-neutral-200/70 dark:border-white/[0.08] text-neutral-900 dark:text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                                  >
                                    <Camera size={14} />
                                    <span>Tomar foto</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => galleryInputRef.current?.click()}
                                    className="py-2.5 px-3 rounded-xl bg-neutral-100 hover:bg-neutral-200 dark:bg-[#1E1E22] dark:hover:bg-white/[0.1] border border-neutral-200/70 dark:border-white/[0.08] text-neutral-900 dark:text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                                  >
                                    <ImageIcon size={14} />
                                    <span>Galería</span>
                                  </button>
                                </div>
                              </div>

                              {saveError && (
                                <p className="text-xs text-rose-500 px-0.5">{saveError}</p>
                              )}

                              <div className="grid grid-cols-2 gap-2 pt-0.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setIsEditing(false);
                                    setEditName(user.name);
                                    setEditPhoto(user.photoURL || (user as any).picture || '');
                                    setSaveError('');
                                  }}
                                  className="py-2.5 rounded-xl bg-neutral-100 dark:bg-[#1E1E22] border border-neutral-200/70 dark:border-white/[0.08] text-neutral-700 dark:text-neutral-300 font-semibold text-xs hover:bg-neutral-200 dark:hover:bg-white/[0.1] transition-colors"
                                >
                                  Cancelar
                                </button>
                                <button
                                  type="submit"
                                  disabled={saving}
                                  className="py-2.5 rounded-xl bg-neutral-950 hover:bg-neutral-800 dark:bg-white dark:hover:bg-neutral-200 text-white dark:text-neutral-950 font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
                                >
                                  <Check size={14} strokeWidth={2.5} />
                                  <span>{saving ? 'Guardando...' : 'Guardar'}</span>
                                </button>
                              </div>
                            </div>
                          </motion.form>
                        )}
                      </AnimatePresence>
                    </div>

                    {/* Section: Finanzas */}
                    <div className="space-y-2">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 px-1">
                        Finanzas
                      </p>
                      <div className="rounded-[24px] bg-white dark:bg-[#161619] border border-neutral-200/70 dark:border-white/[0.07] divide-y divide-neutral-200/60 dark:divide-white/[0.06] overflow-hidden">
                        {financeItems.map((item) => {
                          const Icon = item.icon;
                          return (
                            <button
                              key={item.label}
                              type="button"
                              onClick={() => {
                                onClose();
                                item.onClick();
                              }}
                              className="w-full flex items-center gap-3.5 px-4 py-3.5 hover:bg-neutral-50 dark:hover:bg-white/[0.03] transition-colors text-left"
                            >
                              <Icon
                                size={19}
                                className="text-neutral-700 dark:text-neutral-300 shrink-0"
                                strokeWidth={1.9}
                              />
                              <div className="flex-1 min-w-0">
                                <div className="text-sm font-semibold text-neutral-950 dark:text-white">
                                  {item.label}
                                </div>
                                <div className="text-xs text-neutral-500 dark:text-neutral-400">
                                  {item.sub}
                                </div>
                              </div>
                              <ChevronRight size={16} className="text-neutral-400 dark:text-neutral-600 shrink-0" />
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Section: Herramientas */}
                    <div className="space-y-2">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 px-1">
                        Herramientas
                      </p>
                      <div className="rounded-[24px] bg-white dark:bg-[#161619] border border-neutral-200/70 dark:border-white/[0.07] divide-y divide-neutral-200/60 dark:divide-white/[0.06] overflow-hidden">
                        {toolItems.map((item) => {
                          const Icon = item.icon;
                          return (
                            <button
                              key={item.label}
                              type="button"
                              onClick={() => {
                                onClose();
                                item.onClick();
                              }}
                              className="w-full flex items-center gap-3.5 px-4 py-3.5 hover:bg-neutral-50 dark:hover:bg-white/[0.03] transition-colors text-left"
                            >
                              <Icon
                                size={19}
                                className="text-neutral-700 dark:text-neutral-300 shrink-0"
                                strokeWidth={1.9}
                              />
                              <div className="flex-1 min-w-0">
                                <div className="text-sm font-semibold text-neutral-950 dark:text-white">
                                  {item.label}
                                </div>
                                <div className="text-xs text-neutral-500 dark:text-neutral-400">
                                  {item.sub}
                                </div>
                              </div>
                              <ChevronRight size={16} className="text-neutral-400 dark:text-neutral-600 shrink-0" />
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Section: Preferencias */}
                    <div className="space-y-2">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 px-1">
                        Preferencias
                      </p>
                      <div className="rounded-[24px] bg-white dark:bg-[#161619] border border-neutral-200/70 dark:border-white/[0.07] divide-y divide-neutral-200/60 dark:divide-white/[0.06] overflow-hidden">
                        {/* App Guide / Help */}
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onHelpClick();
                          }}
                          className="w-full flex items-center gap-3.5 px-4 py-3.5 hover:bg-neutral-50 dark:hover:bg-white/[0.03] transition-colors text-left"
                        >
                          <HelpCircle
                            size={19}
                            className="text-neutral-700 dark:text-neutral-300 shrink-0"
                            strokeWidth={1.9}
                          />
                          <div className="flex-1 min-w-0">
                            <div className="text-sm font-semibold text-neutral-950 dark:text-white">
                              Guía de la app
                            </div>
                            <div className="text-xs text-neutral-500 dark:text-neutral-400">
                              Recorrido rápido por Cuentalo
                            </div>
                          </div>
                          <ChevronRight size={16} className="text-neutral-400 dark:text-neutral-600 shrink-0" />
                        </button>

                        {onSetupPreviewClick && (
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onSetupPreviewClick();
                            }}
                            className="w-full flex items-center gap-3.5 px-4 py-3.5 hover:bg-neutral-50 dark:hover:bg-white/[0.03] transition-colors text-left"
                          >
                            <SlidersHorizontal
                              size={19}
                              className="text-neutral-700 dark:text-neutral-300 shrink-0"
                              strokeWidth={1.9}
                            />
                            <div className="flex-1 min-w-0">
                              <div className="text-sm font-semibold text-neutral-950 dark:text-white">
                                Configuración inicial
                              </div>
                              <div className="text-xs text-neutral-500 dark:text-neutral-400">
                                Probar el módulo de cuenta nueva
                              </div>
                            </div>
                            <ChevronRight size={16} className="text-neutral-400 dark:text-neutral-600 shrink-0" />
                          </button>
                        )}
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="flex flex-col items-center justify-center h-full text-center py-12">
                    <div className="w-14 h-14 rounded-full bg-neutral-200 dark:bg-[#1E1E22] flex items-center justify-center mb-3">
                      <UserCircle size={28} className="text-neutral-500" />
                    </div>
                    <p className="text-sm text-neutral-500 dark:text-neutral-400">
                      No hay información de usuario
                    </p>
                  </div>
                )}
              </div>

              {/* Footer */}
              <div className="px-6 py-4 border-t border-neutral-200/70 dark:border-white/[0.07]">
                <button
                  type="button"
                  onClick={onLogout}
                  className="w-full flex items-center justify-center gap-2 py-3.5 rounded-2xl bg-white dark:bg-[#161619] border border-neutral-200/80 dark:border-white/[0.08] text-rose-500 hover:bg-rose-500/10 hover:border-rose-500/30 font-semibold text-sm transition-colors"
                >
                  <LogOut size={16} />
                  <span>Cerrar sesión</span>
                </button>
              </div>
            </div>
          </motion.div>

          {/* Live Camera Capture Modal (Desktop / WebRTC) */}
          <AnimatePresence>
            {showCameraModal && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md"
                onClick={handleCloseCamera}
              >
                <motion.div
                  initial={{ scale: 0.95, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0.95, opacity: 0 }}
                  onClick={(e) => e.stopPropagation()}
                  className="w-full max-w-sm rounded-[28px] bg-white dark:bg-[#161619] border border-neutral-200/80 dark:border-white/10 overflow-hidden shadow-2xl p-5"
                >
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="text-base font-bold text-neutral-950 dark:text-white">
                      Tomar foto de perfil
                    </h3>
                    <button
                      type="button"
                      onClick={handleCloseCamera}
                      aria-label="Cerrar cámara"
                      className="p-1.5 rounded-full bg-neutral-100 dark:bg-white/[0.08] text-neutral-600 dark:text-neutral-300"
                    >
                      <X size={16} />
                    </button>
                  </div>

                  <div className="relative aspect-square w-full rounded-2xl overflow-hidden bg-black mb-4">
                    <video
                      ref={videoRef}
                      autoPlay
                      playsInline
                      muted
                      className="w-full h-full object-cover scale-x-[-1]"
                    />
                    {/* Circular framing guide */}
                    <div className="pointer-events-none absolute inset-4 rounded-full border border-white/40" />
                  </div>

                  {cameraError && (
                    <p className="text-xs text-rose-500 text-center mb-3">{cameraError}</p>
                  )}

                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={handleCloseCamera}
                      className="py-3 rounded-2xl bg-neutral-100 dark:bg-[#1E1E22] text-neutral-800 dark:text-neutral-200 text-xs font-semibold"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      onClick={handleCaptureCamera}
                      className="py-3 rounded-2xl bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 text-xs font-semibold flex items-center justify-center gap-1.5"
                    >
                      <Camera size={14} />
                      <span>Capturar</span>
                    </button>
                  </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>
        </>
      )}
    </AnimatePresence>
  );
};

export default ProfileDrawer;
