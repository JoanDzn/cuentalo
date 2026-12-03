import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Mail, ArrowLeft, ArrowRight, AlertCircle, Check } from 'lucide-react';
import { authService } from '../../services/authService';
import CuentaloLogo from '../../components/CuentaloLogo';

const ForgotPasswordPage: React.FC = () => {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    document.documentElement.classList.add('dark');
    document.title = 'Cuéntalo | Recuperar contraseña';
    return () => {
      if (localStorage.getItem('cuentalo_theme') === 'light') {
        document.documentElement.classList.remove('dark');
      }
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      await authService.requestPasswordReset(email.trim());
      setSuccess(true);
    } catch (err: any) {
      setError(err.message || 'No pudimos enviar el enlace de recuperación.');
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
            Recuperar contraseña
          </h1>
          <p className="text-sm text-neutral-400 mt-1">
            Te enviaremos un enlace seguro a tu correo.
          </p>
        </div>

        <div className="rounded-[28px] bg-[#141417] border border-white/[0.08] p-6 sm:p-7">
          {success ? (
            <div className="text-center py-2 space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 border border-emerald-500/25 text-emerald-400 flex items-center justify-center mx-auto">
                <Check size={22} strokeWidth={2.5} />
              </div>
              <div>
                <h2 className="font-display text-lg font-bold text-white">Enlace enviado</h2>
                <p className="text-sm text-neutral-400 mt-1.5 leading-relaxed">
                  Si <span className="text-white font-medium">{email}</span> está registrado,
                  recibirás instrucciones para restablecer tu clave en unos minutos.
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate('/auth')}
                className="w-full py-3.5 rounded-2xl bg-white hover:bg-neutral-200 text-neutral-950 text-sm font-semibold transition-colors"
              >
                Volver a iniciar sesión
              </button>
            </div>
          ) : (
            <>
              {error && (
                <div
                  role="alert"
                  className="mb-5 p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/25 flex items-start gap-2.5"
                >
                  <AlertCircle size={17} className="text-rose-400 shrink-0 mt-0.5" />
                  <p className="text-xs text-rose-300 leading-snug">{error}</p>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label
                    htmlFor="forgot-email"
                    className="block text-[11px] font-semibold uppercase tracking-wider text-neutral-400 mb-1.5 px-0.5"
                  >
                    Correo electrónico
                  </label>
                  <div className="relative">
                    <Mail
                      size={16}
                      className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400 pointer-events-none"
                    />
                    <input
                      id="forgot-email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      autoComplete="email"
                      placeholder="tu@correo.com"
                      required
                      className="w-full h-12 pl-10 pr-4 rounded-2xl bg-[#1A1A1E] border border-white/[0.1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 focus-visible:border-white/40 text-sm text-white caret-white placeholder:text-neutral-400 transition-colors"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3.5 rounded-2xl bg-white hover:bg-neutral-200 text-neutral-950 font-semibold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
                >
                  <span>{loading ? 'Enviando...' : 'Enviar enlace'}</span>
                  {!loading && <ArrowRight size={16} />}
                </button>
              </form>
            </>
          )}
        </div>

        <div className="mt-6 text-center">
          <button
            type="button"
            onClick={() => navigate('/auth')}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-neutral-400 hover:text-white transition-colors"
          >
            <ArrowLeft size={14} />
            <span>Volver al inicio de sesión</span>
          </button>
        </div>
      </motion.div>
    </div>
  );
};

export default ForgotPasswordPage;
