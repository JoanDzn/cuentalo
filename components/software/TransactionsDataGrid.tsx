import React, { useState, useMemo } from 'react';
import { Transaction } from '../../types';
import { Trash2, Search, ArrowUp, ArrowDown, FilterX } from 'lucide-react';

interface Props {
  transactions: Transaction[];
  onDeleteTransactions: (ids: string[]) => void;
}

type SortField = 'date' | 'amount' | 'description' | 'category';
type SortDir = 'asc' | 'desc';

const SoftwareTransactionsDataGrid: React.FC<Props> = ({ transactions, onDeleteTransactions }) => {
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  
  // Filtering
  const [searchTerm, setSearchTerm] = useState('');
  const [filterType, setFilterType] = useState<string>('all');
  const [minAmount, setMinAmount] = useState<string>('');
  
  // Sorting
  const [sortField, setSortField] = useState<SortField>('date');
  const [sortDir, setSortDir] = useState<SortDir>('desc');

  // Computed data
  const processedTransactions = useMemo(() => {
    let result = [...transactions];
    
    // Default filtering
    if (searchTerm) {
      const lowerSearch = searchTerm.toLowerCase();
      result = result.filter(t => 
        t.description.toLowerCase().includes(lowerSearch) || 
        t.category.toLowerCase().includes(lowerSearch) ||
        (t.tags && t.tags.some(tag => tag.toLowerCase().includes(lowerSearch)))
      );
    }
    
    if (filterType !== 'all') {
      result = result.filter(t => t.type === filterType);
    }
    
    if (minAmount) {
      const min = parseFloat(minAmount);
      if (!isNaN(min)) {
        result = result.filter(t => t.amount >= min);
      }
    }
    
    // Sorting
    result.sort((a, b) => {
      let comparison = 0;
      if (sortField === 'date') {
        const dateA = new Date(a.date).getTime();
        const dateB = new Date(b.date).getTime();
        comparison = dateA - dateB;
      } else if (sortField === 'amount') {
        comparison = a.amount - b.amount;
      } else if (sortField === 'description') {
        comparison = a.description.localeCompare(b.description);
      } else if (sortField === 'category') {
        comparison = a.category.localeCompare(b.category);
      }
      
      return sortDir === 'asc' ? comparison : -comparison;
    });
    
    return result;
  }, [transactions, searchTerm, filterType, minAmount, sortField, sortDir]);

  const handleSelectAll = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.checked) {
      const newSelected = new Set(processedTransactions.map(t => t.id));
      setSelectedIds(newSelected);
    } else {
      setSelectedIds(new Set());
    }
  };

  const handleSelectRow = (id: string, checked: boolean) => {
    const newSelected = new Set(selectedIds);
    if (checked) newSelected.add(id);
    else newSelected.delete(id);
    setSelectedIds(newSelected);
  };

  const handleDeleteSelected = () => {
    if (window.confirm(`¿Estás seguro que deseas eliminar ${selectedIds.size} transacciones?`)) {
        onDeleteTransactions(Array.from(selectedIds));
        setSelectedIds(new Set());
    }
  };

  const handleSort = (field: SortField) => {
    if (sortField === field) {
        setSortDir(sortDir === 'asc' ? 'desc' : 'asc');
    } else {
        setSortField(field);
        setSortDir('asc');
    }
  };

  const clearFilters = () => {
      setSearchTerm('');
      setFilterType('all');
      setMinAmount('');
  };

  const renderSortIcon = (field: SortField) => {
      if (sortField !== field) return null;
      return sortDir === 'asc' ? <ArrowUp size={14} className="ml-1 inline" /> : <ArrowDown size={14} className="ml-1 inline" />;
  };

  const isAllSelected = processedTransactions.length > 0 && selectedIds.size === processedTransactions.length;

  return (
    <div className="flex flex-col h-full w-full bg-white dark:bg-[#1A1A1A] rounded-xl border border-gray-200 dark:border-[#2C2C2C] shadow-sm overflow-hidden">
      {/* Header & Toolbars */}
      <div className="p-5 border-b border-gray-200 dark:border-[#2C2C2C] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
            <h2 className="text-xl font-bold text-gray-900 dark:text-white">DataGrid Transacciones</h2>
            
            {selectedIds.size > 0 && (
                <button
                    onClick={handleDeleteSelected}
                    className="flex items-center gap-2 px-4 py-2 bg-red-100 hover:bg-red-200 dark:bg-red-900/40 dark:hover:bg-red-900/60 text-red-700 dark:text-red-400 font-semibold rounded-lg transition-colors border border-red-200 dark:border-red-900/50"
                >
                    <Trash2 size={16} />
                    Borrar {selectedIds.size} seleccionados
                </button>
            )}
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[200px]">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                    <Search size={16} className="text-gray-400" />
                </div>
                <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Buscar descripción, categoría o tag..."
                    className="w-full pl-9 pr-3 py-2 bg-gray-50 dark:bg-[#252525] border border-gray-200 dark:border-[#333] rounded-lg text-sm text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 transition-all"
                />
            </div>
            
            <select
                value={filterType}
                onChange={(e) => setFilterType(e.target.value)}
                className="py-2 px-3 bg-gray-50 dark:bg-[#252525] border border-gray-200 dark:border-[#333] rounded-lg text-sm focus:outline-none text-gray-900 dark:text-gray-100"
            >
                <option value="all">Todos los tipos</option>
                <option value="income">Solo Ingresos</option>
                <option value="expense">Solo Gastos</option>
            </select>

            <div className="flex items-center gap-2">
                <span className="text-sm text-gray-500 font-medium">Min $:</span>
                <input
                    type="number"
                    value={minAmount}
                    onChange={(e) => setMinAmount(e.target.value)}
                    placeholder="0.00"
                    className="w-24 py-2 px-3 bg-gray-50 dark:bg-[#252525] border border-gray-200 dark:border-[#333] rounded-lg text-sm text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 transition-all"
                />
            </div>

            {(searchTerm || filterType !== 'all' || minAmount) && (
                <button 
                  onClick={clearFilters}
                  className="p-2 text-gray-400 hover:text-red-500 bg-gray-50 dark:bg-[#252525] hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg transition-colors border border-gray-200 dark:border-[#333] hover:border-red-200 dark:hover:border-red-900/50"
                  title="Limpiar filtros"
                >
                    <FilterX size={16} />
                </button>
            )}
        </div>
      </div>

      {/* Table */}
      <div className="flex-1 overflow-auto">
        <table className="w-full text-left text-sm whitespace-nowrap">
            <thead className="sticky top-0 bg-gray-100 dark:bg-[#202020] text-gray-500 dark:text-gray-400 font-bold tracking-wider z-10 border-b border-gray-200 dark:border-[#333]">
                <tr>
                    <th className="p-3 w-12 text-center border-r border-gray-200 dark:border-[#333]">
                        <input 
                          type="checkbox" 
                          checked={isAllSelected}
                          onChange={handleSelectAll}
                          className="w-4 h-4 rounded ring-offset-white dark:ring-offset-[#202020] text-indigo-600 focus:ring-indigo-500 bg-white dark:bg-[#333] border-gray-300 dark:border-[#444] cursor-pointer"
                        />
                    </th>
                    <th className="p-3 cursor-pointer hover:bg-gray-200 dark:hover:bg-[#2A2A2A] transition-colors w-32" onClick={() => handleSort('date')}>
                        FECHA {renderSortIcon('date')}
                    </th>
                    <th className="p-3 cursor-pointer hover:bg-gray-200 dark:hover:bg-[#2A2A2A] transition-colors" onClick={() => handleSort('description')}>
                        DESCRIPCIÓN {renderSortIcon('description')}
                    </th>
                    <th className="p-3 cursor-pointer hover:bg-gray-200 dark:hover:bg-[#2A2A2A] transition-colors" onClick={() => handleSort('category')}>
                        CATEGORÍA {renderSortIcon('category')}
                    </th>
                    <th className="p-3">ETIQUETAS / PAGO</th>
                    <th className="p-3 cursor-pointer hover:bg-gray-200 dark:hover:bg-[#2A2A2A] transition-colors text-right" onClick={() => handleSort('amount')}>
                        MONTO {renderSortIcon('amount')}
                    </th>
                </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-[#2C2C2C]">
                {processedTransactions.length > 0 ? processedTransactions.map(t => (
                    <tr 
                      key={t.id} 
                      className={`hover:bg-gray-50 dark:hover:bg-[#222222] transition-colors ${selectedIds.has(t.id) ? 'bg-indigo-50/50 dark:bg-indigo-900/10' : ''}`}
                      onClick={() => handleSelectRow(t.id, !selectedIds.has(t.id))}
                    >
                        <td className="p-3 text-center border-r border-gray-100 dark:border-[#333]" onClick={(e) => e.stopPropagation()}>
                            <input 
                                type="checkbox" 
                                checked={selectedIds.has(t.id)}
                                onChange={(e) => handleSelectRow(t.id, e.target.checked)}
                                className="w-4 h-4 rounded ring-offset-white dark:ring-offset-[#1A1A1A] text-indigo-600 focus:ring-indigo-500 bg-white dark:bg-[#333] border-gray-300 dark:border-[#444] cursor-pointer"
                            />
                        </td>
                        <td className="p-3 text-gray-500 dark:text-gray-400 font-medium">
                            {new Date(t.date).toLocaleDateString('es-ES', { day: '2-digit', month: 'short', year: 'numeric' })}
                        </td>
                        <td className="p-3 font-bold text-gray-900 dark:text-gray-100">
                            {t.description}
                        </td>
                        <td className="p-3">
                            <span className="px-2 py-1 rounded bg-gray-100 dark:bg-[#333] text-gray-600 dark:text-gray-300 text-xs font-semibold">
                                {t.category}
                            </span>
                        </td>
                        <td className="p-3 min-w-[150px]">
                            <div className="flex flex-wrap gap-1">
                                {t.paymentMethod && (
                                    <span className="px-2 py-0.5 rounded border border-blue-200 dark:border-blue-900/50 text-blue-600 dark:text-blue-400 text-[10px] font-bold uppercase tracking-wider bg-blue-50 dark:bg-blue-900/10">
                                        {t.paymentMethod}
                                    </span>
                                )}
                                {t.tags && t.tags.length > 0 && t.tags.map(tag => (
                                    <span key={tag} className="px-2 py-0.5 rounded border border-gray-200 dark:border-[#444] text-gray-500 dark:text-gray-400 text-[10px] font-bold uppercase tracking-wider bg-gray-50 dark:bg-[#2A2A2A]">
                                        {tag}
                                    </span>
                                ))}
                            </div>
                        </td>
                        <td className={`p-3 text-right font-black ${t.type === 'income' ? 'text-emerald-500' : 'text-gray-900 dark:text-white'}`}>
                            {t.type === 'income' ? '+' : '-'}${t.amount.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                        </td>
                    </tr>
                )) : (
                    <tr>
                        <td colSpan={6} className="p-8 text-center text-gray-500">
                            No se encontraron transacciones. Activa o desactiva filtros si no ves datos.
                        </td>
                    </tr>
                )}
            </tbody>
        </table>
      </div>
      
      {/* Footer */}
      <div className="p-3 bg-gray-50 dark:bg-[#1E1E1E] border-t border-gray-200 dark:border-[#2C2C2C] flex items-center justify-between text-xs text-gray-500 font-medium">
        <span>Mostrando {processedTransactions.length} de {transactions.length} registros</span>
        {selectedIds.size > 0 && <span>{selectedIds.size} seleccionados</span>}
      </div>
    </div>
  );
};

export default SoftwareTransactionsDataGrid;
