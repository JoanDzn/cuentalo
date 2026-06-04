import React, { useState, useEffect, useMemo } from 'react';
import { dbService } from '../../services/dbService';
import { Budget, BudgetCategory } from '../../types';
import { Plus, Trash2, PieChart, Save, RefreshCw, AlertCircle, Calendar } from 'lucide-react';

const BudgetPlanner: React.FC = () => {
  const [currentMonth, setCurrentMonth] = useState<string>(
    `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`
  );
  
  const [budget, setBudget] = useState<Budget | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [newCatName, setNewCatName] = useState('');

  useEffect(() => {
    const fetchBudget = async () => {
      setLoading(true);
      try {
        const fetched = await dbService.getBudgetForMonth(currentMonth);
        if (fetched) {
          setBudget(fetched);
        } else {
          // Initialize empty budget structure
          setBudget({
            month: currentMonth,
            expectedIncome: 0,
            categories: [
              { name: 'Vivienda', assignedAmount: 0 },
              { name: 'Alimentos', assignedAmount: 0 },
              { name: 'Transporte', assignedAmount: 0 },
              { name: 'Servicios', assignedAmount: 0 },
              { name: 'Ahorro', assignedAmount: 0 },
            ]
          });
        }
      } catch (err) {
        console.error("Failed to load budget", err);
      } finally {
        setLoading(false);
      }
    };
    fetchBudget();
  }, [currentMonth]);

  const totalAssigned = useMemo(() => {
    return budget?.categories.reduce((acc, cat) => acc + cat.assignedAmount, 0) || 0;
  }, [budget]);

  const moneyAvailable = (budget?.expectedIncome || 0) - totalAssigned;

  const handleUpdateIncome = (val: number) => {
    if (!budget) return;
    setBudget({ ...budget, expectedIncome: val });
  };

  const handleUpdateCategory = (index: number, val: number) => {
    if (!budget) return;
    const newCats = [...budget.categories];
    newCats[index].assignedAmount = val;
    setBudget({ ...budget, categories: newCats });
  };

  const handleDeleteCategory = (index: number) => {
    if (!budget) return;
    const newCats = budget.categories.filter((_, i) => i !== index);
    setBudget({ ...budget, categories: newCats });
  };

  const handleAddCategory = () => {
    if (!budget || !newCatName.trim()) return;
    setBudget({
      ...budget,
      categories: [...budget.categories, { name: newCatName.trim(), assignedAmount: 0 }]
    });
    setNewCatName('');
  };

  const handleSave = async () => {
    if (!budget) return;
    setSaving(true);
    try {
      const saved = await dbService.updateBudgetForMonth(currentMonth, budget.expectedIncome, budget.categories);
      setBudget(saved);
      alert('¡Presupuesto guardado exitosamente!');
    } catch (err) {
      console.error("Error saving budget", err);
      alert('Error al guardar el presupuesto.');
    } finally {
      setSaving(false);
    }
  };

  if (loading || !budget) {
    return (
      <div className="flex flex-col items-center justify-center h-full text-gray-500">
         <RefreshCw className="animate-spin mb-4" size={32} />
         <p>Cargando presupuesto...</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full w-full max-w-4xl mx-auto rounded-xl">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h2 className="text-3xl font-black tracking-tight text-gray-900 dark:text-white">Presupuesto Base Cero</h2>
          <p className="text-gray-500 font-medium">Asigna cada dólar antes de que empiece el mes.</p>
        </div>
        
        <div className="flex items-center bg-white dark:bg-[#1A1A1A] border border-gray-200 dark:border-[#2C2C2C] rounded-xl px-4 py-2 shadow-sm">
          <Calendar size={18} className="text-gray-400 mr-3" />
          <input 
            type="month"
            value={currentMonth}
            onChange={(e) => setCurrentMonth(e.target.value)}
            className="bg-transparent text-gray-900 dark:text-white font-bold focus:outline-none"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
        <div className="bg-white dark:bg-[#1A1A1A] rounded-2xl p-6 border border-gray-200 dark:border-[#2C2C2C] shadow-sm flex flex-col justify-center">
            <span className="text-sm font-bold text-gray-500 uppercase tracking-widest mb-2">Ingreso Esperado</span>
            <div className="flex items-center text-4xl font-black text-gray-900 dark:text-white">
                <span className="text-2xl mr-1 text-gray-400">$</span>
                <input 
                  type="number"
                  value={budget.expectedIncome || ''}
                  onChange={(e) => handleUpdateIncome(parseFloat(e.target.value) || 0)}
                  placeholder="0"
                  className="bg-transparent w-full focus:outline-none"
                />
            </div>
        </div>

        <div className="bg-white dark:bg-[#1A1A1A] rounded-2xl p-6 border border-gray-200 dark:border-[#2C2C2C] shadow-sm flex flex-col justify-center">
            <span className="text-sm font-bold text-gray-500 uppercase tracking-widest mb-2">Total Asignado</span>
            <div className="flex items-center text-4xl font-black text-indigo-500">
                <span className="text-2xl mr-1 text-indigo-400">$</span>
                {totalAssigned.toLocaleString('en-US', { minimumFractionDigits: 2 })}
            </div>
        </div>

        <div className={`rounded-2xl p-6 border shadow-sm flex flex-col justify-center transition-colors ${
          moneyAvailable === 0 
           ? 'bg-emerald-50 border-emerald-200 dark:bg-emerald-900/10 dark:border-emerald-900/30' 
           : moneyAvailable < 0
           ? 'bg-red-50 border-red-200 dark:bg-red-900/10 dark:border-red-900/30'
           : 'bg-yellow-50 border-yellow-200 dark:bg-yellow-900/10 dark:border-yellow-900/30'
        }`}>
            <span className={`text-sm font-bold uppercase tracking-widest mb-2 flex items-center gap-1 ${
              moneyAvailable === 0 ? 'text-emerald-700 dark:text-emerald-400' :
              moneyAvailable < 0 ? 'text-red-700 dark:text-red-400' : 'text-yellow-700 dark:text-yellow-400'
            }`}>
              {moneyAvailable === 0 ? '¡Presupuesto Perfecto!' : 
               moneyAvailable < 0 ? 'Excedido' : 'Dinero por Asignar'}
            </span>
            <div className={`flex items-center text-5xl font-black tracking-tighter ${
              moneyAvailable === 0 ? 'text-emerald-600 dark:text-emerald-500' :
              moneyAvailable < 0 ? 'text-red-600 dark:text-red-500' : 'text-yellow-600 dark:text-yellow-500'
            }`}>
                <span className="text-3xl mr-1 opacity-70">$</span>
                {Math.abs(moneyAvailable).toLocaleString('en-US', { minimumFractionDigits: 2 })}
            </div>
        </div>
      </div>

      <div className="bg-white dark:bg-[#1A1A1A] rounded-2xl border border-gray-200 dark:border-[#2C2C2C] shadow-sm flex-1 flex flex-col min-h-0">
        <div className="p-6 border-b border-gray-200 dark:border-[#2C2C2C] flex justify-between items-center">
            <h3 className="text-lg font-bold text-gray-900 dark:text-white flex items-center gap-2">
                <PieChart className="text-indigo-500" />
                Categorías de Gasto
            </h3>
            <button 
              onClick={handleSave}
              disabled={saving}
              className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-5 py-2.5 rounded-xl font-bold transition-all disabled:opacity-70 shadow-md shadow-indigo-500/30"
            >
              <Save size={18} />
              {saving ? 'Guardando...' : 'Guardar Presupuesto'}
            </button>
        </div>

        <div className="flex-1 overflow-auto p-2">
            <table className="w-full text-left border-collapse">
                <tbody>
                    {budget.categories.map((cat, idx) => (
                        <tr key={idx} className="border-b border-gray-100 dark:border-[#2C2C2C] group hover:bg-gray-50 dark:hover:bg-[#252525] transition-colors">
                            <td className="p-4 w-[50%]">
                                <span className="font-bold text-gray-900 dark:text-white px-3 py-1.5 rounded-lg bg-gray-100 dark:bg-[#333] inline-block shadow-inner">
                                    {cat.name}
                                </span>
                            </td>
                            <td className="p-4 w-[40%]">
                                <div className="flex items-center bg-white dark:bg-[#1E1E1E] border border-gray-200 dark:border-[#333] rounded-xl px-4 py-2 focus-within:ring-2 focus-within:ring-indigo-500/50 shadow-inner">
                                    <span className="text-gray-400 font-bold mr-2">$</span>
                                    <input 
                                        type="number"
                                        value={cat.assignedAmount || ''}
                                        onChange={(e) => handleUpdateCategory(idx, parseFloat(e.target.value) || 0)}
                                        placeholder="0.00"
                                        className="w-full bg-transparent text-gray-900 dark:text-white font-bold outline-none m-0"
                                    />
                                </div>
                            </td>
                            <td className="p-4 w-[10%] text-right">
                                <button 
                                  onClick={() => handleDeleteCategory(idx)}
                                  className="p-2 text-gray-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg transition-colors"
                                >
                                    <Trash2 size={18} />
                                </button>
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>

            <div className="p-4 mt-2">
                <div className="flex items-center gap-3">
                    <input 
                      type="text"
                      value={newCatName}
                      onChange={(e) => setNewCatName(e.target.value)}
                      placeholder="Nueva Categoría (Ej. Suscripciones)"
                      onKeyDown={(e) => e.key === 'Enter' && handleAddCategory()}
                      className="flex-1 max-w-xs bg-gray-50 dark:bg-[#252525] border border-gray-200 dark:border-[#333] rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
                    />
                    <button 
                      onClick={handleAddCategory}
                      className="bg-gray-100 dark:bg-[#333] hover:bg-gray-200 dark:hover:bg-[#444] text-gray-700 dark:text-gray-300 rounded-xl px-4 py-3 font-bold transition-colors flex items-center gap-2"
                    >
                        <Plus size={18} />
                        Agregar
                    </button>
                </div>
            </div>
        </div>
      </div>
    </div>
  );
};

export default BudgetPlanner;
