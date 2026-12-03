import React, { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Lock, Eye, EyeOff, Check, AlertCircle, ArrowRight } from 'lucide-react';
import { authService } from '../../services/authService';
import CuentaloLogo from '../../components/CuentaloLogo';

const ResetPasswordPage: React.FC = () => {
  const { token } = useParams<{ token: string }>();
  const navigate = useNavigate();

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    document.documentElement.classList.add('dark');
    document.title = 'Cuéntalo | Nueva contraseña';
    return () => {
      if (localStorage.getItem('cuentalo_theme') === 'light') {
        document.documentElement.classList.remove('dark');
      }
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (password !== confirmPassword) {
      setError('Las contraseñas no coinciden.');
      return;
    }

    if (password.length < 6) {
      setError('La contraseña debe tener al menos 6 caracteres.');
      return;
    }

    setLoading(true);
    try {
      await authService.resetPassword(token!, password);
      setSuccess(true);
    } catch (err: any) {
      setError(err.message || 'El enlace ha expirado o es inválido.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#0C0C0E] text-white px-5 py-10 font-sans selection:bg-white selection:text-neutral-950">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className="w-full max-w-[400px]"
      >
        <div className="flex flex-col items-center text-center mb-7">
          <CuentaloLogo className="w-8 h-8 text-white mb-4" />
          <h1 className="font-display text-2xl font-bold tracking-tight text-white">
            Nueva contraseña
          </h1>
          <p className="text-sm text-neutral-400 mt-1">
            Elige una clave nueva para entrar a tu cuenta.
          </p>
        </div>

        <div className="rounded-[28px] bg-[#141417] border border-white/[0.08] p-6 sm:p-7">
          {success ? (
            <div className="text-center py-2 space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 border border-emerald-500/25 text-emerald-400 flex items-center justify-center mx-auto">
                <Check size={22} strokeWidth={2.5} />
              </div>
              <div>
                <h2 className="font-display text-lg font-bold text-white">
                  Contraseña actualizada
                </h2>
                <p className="text-sm text-neutral-400 mt-1.5 leading-relaxed">
                  Tu clave se cambió con éxito. Ya puedes iniciar sesión normalmente.
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate('/auth')}
                className="w-full py-3.5 rounded-2xl bg-white hover:bg-neutral-200 text-neutral-950 text-sm font-semibold transition-colors"
              >
                Ir a iniciar sesión
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {error && (
                <div
                  role="alert"
                  className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/25 flex items-start gap-2.5"
                >
                  <AlertCircle size={17} className="text-rose-400 shrink-0 mt-0.5" />
                  <p className="text-xs text-rose-300 leading-snug">{error}</p>
                </div>
              )}

              <div>
                <label
                  htmlFor="reset-password"
                  className="block text-[11px] font-semibold uppercase tracking-wider text-neutral-400 mb-1.5 px-0.5"
                >
                  Nueva contraseña
                </label>
                <div className="relative">
                  <Lock
                    size={16}
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400 pointer-events-none"
                  />
                  <input
                    id="reset-password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="new-password"
                    placeholder="••••••••"
                    required
                    minLength={6}
                    className="w-full h-12 pl-10 pr-11 rounded-2xl bg-[#1A1A1E] border border-white/[0.1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 focus-visible:border-white/40 text-sm text-white caret-white placeholder:text-neutral-400 transition-colors"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-neutral-400 hover:text-white transition-colors"
                  >
                    {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </div>
              </div>

              <div>
                <label
                  htmlFor="reset-confirm"
                  className="block text-[11px] font-semibold uppercase tracking-wider text-neutral-400 mb-1.5 px-0.5"
                >
                  Confirmar contraseña
                </label>
                <div className="relative">
                  <Lock
                    size={16}
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400 pointer-events-none"
                  />
                  <input
                    id="reset-confirm"
                    type={showPassword ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    autoComplete="new-password"
                    placeholder="••••••••"
                    required
                    minLength={6}
                    className="w-full h-12 pl-10 pr-4 rounded-2xl bg-[#1A1A1E] border border-white/[0.1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 focus-visible:border-white/40 text-sm text-white caret-white placeholder:text-neutral-400 transition-colors"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3.5 rounded-2xl bg-white hover:bg-neutral-200 text-neutral-950 font-semibold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-50 mt-2"
              >
                <span>{loading ? 'Actualizando...' : 'Cambiar contraseña'}</span>
                {!loading && <ArrowRight size={16} />}
              </button>
            </form>
          )}
        </div>
      </motion.div>
    </div>
  );
};

export default ResetPasswordPage;
