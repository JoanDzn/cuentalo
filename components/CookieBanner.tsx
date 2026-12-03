import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';

const STORAGE_KEY = 'cuentalo_cookie_consent';

const CookieBanner: React.FC = () => {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) {
      setVisible(true);
    }
  }, []);

  const handleConsent = (decision: 'accepted' | 'essential') => {
    localStorage.setItem(STORAGE_KEY, decision);
    setVisible(false);
  };

  if (!visible) return null;

  return (
    <div
      role="region"
      aria-label="Aviso de privacidad y almacenamiento local"
      className="fixed bottom-4 left-4 right-4 z-[90] max-w-2xl mx-auto bg-[#141414]/95 backdrop-blur-xl border border-white/10 rounded-2xl p-4 sm:p-5 text-white shadow-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
    >
      <div className="flex items-start gap-3 text-xs sm:text-sm text-neutral-300 leading-relaxed">
        <ShieldCheck size={20} className="text-neutral-300 shrink-0 mt-0.5" />
        <p>
          Usamos almacenamiento local y cookies esenciales para mantener tu sesión segura y recordar tu preferencia de tema. Consulta nuestra{' '}
          <Link to="/privacidad" className="text-white underline underline-offset-2 hover:text-neutral-200 font-medium">
            Política de Privacidad
          </Link>
          .
        </p>
      </div>
      <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
        <button
          type="button"
          onClick={() => handleConsent('essential')}
          className="px-3.5 py-2 rounded-xl text-xs font-medium text-white/60 hover:text-white hover:bg-white/5 transition-colors"
        >
          Solo esenciales
        </button>
        <button
          type="button"
          onClick={() => handleConsent('accepted')}
          className="px-4 py-2 rounded-xl text-xs font-semibold bg-white text-black hover:bg-gray-200 transition-colors"
        >
          Aceptar
        </button>
      </div>
    </div>
  );
};

export default CookieBanner;
