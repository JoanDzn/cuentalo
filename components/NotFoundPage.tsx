import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Compass } from 'lucide-react';

const NotFoundPage: React.FC = () => {
  return (
    <main className="min-h-screen bg-[#0a0a0a] text-white flex flex-col items-center justify-center px-6 text-center font-sans">
      <div className="w-16 h-16 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400 mb-6">
        <Compass size={32} />
      </div>
      <p className="text-xs font-bold tracking-[0.2em] uppercase text-indigo-400 mb-2">
        Error 404
      </p>
      <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight mb-4">
        Página no encontrada
      </h1>
      <p className="text-white/50 max-w-md mb-8 leading-relaxed text-sm sm:text-base">
        La ruta que buscas no existe o fue movida. Vuelve al inicio para seguir gestionando tus finanzas en Cuéntalo.
      </p>
      <Link
        to="/"
        className="inline-flex items-center gap-2 px-6 py-3.5 rounded-full bg-white text-black font-semibold text-sm hover:bg-gray-200 transition-all"
      >
        <ArrowLeft size={16} />
        Volver al inicio
      </Link>
    </main>
  );
};

export default NotFoundPage;
