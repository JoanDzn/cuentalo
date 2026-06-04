import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { LayoutDashboard, Table, PieChart, LogOut, ArrowLeftRight, Moon, Sun, Monitor } from 'lucide-react';
import { User } from '../services/authService';
import { Transaction, RateData } from '../types';
import SoftwareTransactionsDataGrid from './software/TransactionsDataGrid';
import BudgetPlanner from './software/BudgetPlanner';
import OverviewCharts from './software/OverviewCharts';

interface Props {
  user: User | null;
  transactions: Transaction[];
  rates: RateData;
  isDarkMode: boolean;
  toggleTheme: () => void;
  onLogout: () => void;
  toggleAppMode: () => void;
  onDeleteTransactions: (ids: string[]) => void;
}

const SoftwareDashboard: React.FC<Props> = ({ user, transactions, rates, isDarkMode, toggleTheme, onLogout, toggleAppMode, onDeleteTransactions }) => {
  const [activeTab, setActiveTab] = useState('overview');

  return (
    <div className="flex h-screen bg-gray-50 dark:bg-[#121212] overflow-hidden text-gray-900 dark:text-gray-100 font-sans selection:bg-indigo-100 dark:selection:bg-indigo-900">
      {/* Sidebar */}
      <aside className="w-64 xl:w-72 bg-white dark:bg-[#1A1A1A] border-r border-gray-200 dark:border-[#2C2C2C] flex flex-col relative z-20 shadow-[4px_0_24px_rgba(0,0,0,0.02)] dark:shadow-[4px_0_24px_rgba(0,0,0,0.2)] transition-colors">
        <div className="p-6 border-b border-gray-200 dark:border-[#2C2C2C]">
          <h1 className="text-2xl font-black tracking-tight flex items-center gap-2">
            cuentalo<span className="text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-500/10 px-2 py-0.5 rounded-md text-sm ml-1">PRO</span>
          </h1>
          <p className="text-xs text-gray-500 font-medium mt-1.5 flex items-center gap-1.5">
            <Monitor size={12} /> Entorno de Escritorio
          </p>
        </div>
        
        <nav className="flex-1 p-4 space-y-2 overflow-y-auto">
          <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest px-4 mb-3 mt-2">Principal</p>
          <button onClick={() => setActiveTab('overview')} className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all ${activeTab === 'overview' ? 'bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 font-bold shadow-sm' : 'text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-[#2C2C2C] hover:text-gray-900 dark:hover:text-white font-medium'}`}>
            <LayoutDashboard size={20} /> Vista General
          </button>
          
          <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest px-4 mb-3 mt-6">Herramientas</p>
          <button onClick={() => setActiveTab('transactions')} className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all ${activeTab === 'transactions' ? 'bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 font-bold shadow-sm' : 'text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-[#2C2C2C] hover:text-gray-900 dark:hover:text-white font-medium'}`}>
            <Table size={20} /> Transacciones Pro
          </button>
          <button onClick={() => setActiveTab('budget')} className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all ${activeTab === 'budget' ? 'bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 font-bold shadow-sm' : 'text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-[#2C2C2C] hover:text-gray-900 dark:hover:text-white font-medium'}`}>
            <PieChart size={20} /> Presupuesto Base Cero
          </button>
        </nav>

        <div className="p-4 border-t border-gray-200 dark:border-[#2C2C2C] space-y-2 bg-gray-50/50 dark:bg-transparent">
           <button onClick={toggleAppMode} className="w-full flex items-center justify-center gap-3 px-4 py-3 bg-white dark:bg-[#252525] border border-gray-200 dark:border-[#333] rounded-xl hover:bg-gray-50 dark:hover:bg-[#2A2A2A] hover:border-indigo-200 dark:hover:border-indigo-500/30 text-indigo-600 dark:text-indigo-400 font-bold transition-all shadow-sm">
            <ArrowLeftRight size={18} />
            Volver a Modo App
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col h-screen overflow-hidden bg-gray-50 dark:bg-[#121212]">
        <header className="h-16 border-b border-gray-200 dark:border-[#2C2C2C] bg-white dark:bg-[#1A1A1A] flex items-center justify-between px-8 shrink-0 transition-colors">
          <h2 className="text-xl font-bold capitalize text-gray-900 dark:text-white tracking-tight">
            {activeTab === 'overview' ? 'Vista General' : activeTab === 'transactions' ? 'Transacciones Avanzadas' : 'Planificador Base Cero'}
          </h2>
          <div className="flex items-center gap-6">
            <button onClick={toggleTheme} className="w-10 h-10 rounded-full bg-gray-100 dark:bg-[#2C2C2C] flex items-center justify-center text-gray-600 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-[#333] transition-colors">
               {isDarkMode ? <Sun size={18} /> : <Moon size={18} />}
            </button>
            <div className="flex items-center gap-3 pl-6 border-l border-gray-200 dark:border-[#333]">
              <div className="text-right hidden sm:block">
                <p className="text-sm font-bold text-gray-900 dark:text-white leading-tight">{user?.name}</p>
                <p className="text-[10px] text-gray-500 font-medium">Administrador</p>
              </div>
              <div className="relative">
                {user?.photoURL ? (
                  <img src={user.photoURL} alt="User" className="w-9 h-9 rounded-full object-cover ring-2 ring-gray-100 dark:ring-[#2C2C2C]" />
                ) : (
                  <div className="w-9 h-9 rounded-full bg-gradient-to-tr from-indigo-500 to-purple-500 flex items-center justify-center text-white font-bold text-sm shadow-sm">
                    {user?.name?.charAt(0)}
                  </div>
                )}
                <div className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-green-500 border-2 border-white dark:border-[#1A1A1A] rounded-full"></div>
              </div>
            </div>
            <button onClick={onLogout} className="ml-2 w-10 h-10 rounded-full flex items-center justify-center text-gray-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10 transition-colors" title="Cerrar sesión">
              <LogOut size={18} />
            </button>
          </div>
        </header>
        
        <div className="flex-1 overflow-auto p-4 md:p-8 relative">
            <div className="max-w-[1400px] mx-auto h-full flex flex-col">
              {activeTab === 'overview' ? (
                 <OverviewCharts transactions={transactions} />
              ) : activeTab === 'transactions' ? (
                 <SoftwareTransactionsDataGrid 
                   transactions={transactions} 
                   onDeleteTransactions={onDeleteTransactions} 
                 />
              ) : activeTab === 'budget' ? (
                 <BudgetPlanner />
              ) : (
                <motion.div 
                  key={activeTab}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.3 }}
                  className="w-full bg-white dark:bg-[#1A1A1A] rounded-3xl border border-gray-200 dark:border-[#2C2C2C] p-12 text-center flex-1 flex flex-col items-center justify-center shadow-sm relative overflow-hidden"
                >
                  {/* Decorative background grid */}
                  <div className="absolute inset-0 bg-[linear-gradient(to_right,#80808012_1px,transparent_1px),linear-gradient(to_bottom,#80808012_1px,transparent_1px)] bg-[size:24px_24px] pointer-events-none"></div>
                  
                  <div className="relative z-10 max-w-lg mx-auto">
                    <div className="w-20 h-20 mx-auto rounded-full bg-indigo-50 dark:bg-indigo-500/10 flex items-center justify-center text-indigo-500 mb-6">
                      {activeTab === 'overview' ? <LayoutDashboard size={32} /> : activeTab === 'budget' ? <PieChart size={32} /> : null}
                    </div>
                    <h3 className="text-3xl font-bold mb-4 text-gray-900 dark:text-white tracking-tight">Módulo en Construcción</h3>
                    <p className="text-gray-500 dark:text-gray-400 leading-relaxed text-lg">
                      {activeTab === 'overview' 
                        ? 'Próximamente aquí verás una vista general avanzada con reportes detallados y gráficos interactivos de tus finanzas.' 
                        : 'Próximamente aquí podrás asignar tu dinero disponible categoría por categoría utilizando la metodología de Presupuesto Base Cero.'}
                    </p>
                    
                    <div className="mt-10 px-6 py-4 bg-gray-50 dark:bg-[#222222] rounded-2xl border border-gray-200 dark:border-[#333] inline-block">
                      <p className="text-sm font-semibold text-gray-600 dark:text-gray-300">
                        💡 Fase 1 completada: Enrutamiento Visual y Switch de Modo.
                      </p>
                    </div>
                  </div>
                </motion.div>
              )}
            </div>
        </div>
      </main>
    </div>
  );
};

export default SoftwareDashboard;
