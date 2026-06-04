import React, { useState, useMemo } from 'react';
import { Transaction } from '../../types';
import { PieChart, Pie, Cell, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer, Legend } from 'recharts';
import { Calendar, TrendingDown, TrendingUp, DollarSign } from 'lucide-react';

interface Props {
  transactions: Transaction[];
}

const COLORS = ['#6366f1', '#8b5cf6', '#ec4899', '#f43f5e', '#f97316', '#eab308', '#22c55e', '#14b8a6', '#0ea5e9', '#3b82f6'];

const OverviewCharts: React.FC<Props> = ({ transactions }) => {
  // Por defecto, muestra las transacciones de los últimos 30 días o del mes actual
  const [startDate, setStartDate] = useState(() => {
    const d = new Date();
    d.setDate(1); // Primer día del mes actual
    return d.toISOString().split('T')[0];
  });
  
  const [endDate, setEndDate] = useState(() => {
    const d = new Date();
    return d.toISOString().split('T')[0];
  });

  const filteredTransactions = useMemo(() => {
    if (!startDate || !endDate) return transactions;
    const start = new Date(startDate).getTime();
    const end = new Date(endDate).getTime() + 86400000; // Include the whole end day
    
    return transactions.filter(t => {
      const tTime = new Date(t.date).getTime();
      return tTime >= start && tTime < end;
    });
  }, [transactions, startDate, endDate]);

  const { totalIncome, totalExpense } = useMemo(() => {
    let inc = 0, exp = 0;
    filteredTransactions.forEach(t => {
      if (t.type === 'income') inc += t.amount;
      else if (t.category !== 'Ahorro' && t.category !== 'Savings') exp += t.amount;
    });
    return { totalIncome: inc, totalExpense: exp };
  }, [filteredTransactions]);

  const categoryData = useMemo(() => {
    const expenses = filteredTransactions.filter(t => t.type === 'expense' && t.category !== 'Ahorro' && t.category !== 'Savings');
    const grouped = expenses.reduce((acc, curr) => {
      acc[curr.category] = (acc[curr.category] || 0) + curr.amount;
      return acc;
    }, {} as Record<string, number>);

    return Object.entries(grouped)
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value);
  }, [filteredTransactions]);

  const dailyData = useMemo(() => {
    const groups = filteredTransactions.reduce((acc, t) => {
      const day = t.date.split('T')[0];
      if (!acc[day]) acc[day] = { date: day, income: 0, expense: 0 };
      if (t.type === 'income') acc[day].income += t.amount;
      else if (t.category !== 'Ahorro' && t.category !== 'Savings') acc[day].expense += t.amount;
      return acc;
    }, {} as Record<string, { date: string, income: number, expense: number }>);
    
    return Object.values(groups).sort((a, b) => a.date.localeCompare(b.date)).map(d => ({
        ...d,
        shortDate: d.date.substring(5, 10).replace('-', '/')
    }));
  }, [filteredTransactions]);

  const CustomTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
      return (
        <div className="bg-white dark:bg-[#252525] border border-gray-200 dark:border-[#333] p-4 rounded-xl shadow-xl">
          <p className="font-bold text-gray-900 dark:text-white mb-2">{label}</p>
          {payload.map((entry: any, index: number) => (
            <div key={`item-${index}`} className="flex items-center gap-2 text-sm font-medium" style={{ color: entry.color }}>
              <span className="w-3 h-3 rounded-full" style={{ backgroundColor: entry.color }}></span>
              {entry.name}: ${entry.value.toLocaleString('en-US', { minimumFractionDigits: 2 })}
            </div>
          ))}
        </div>
      );
    }
    return null;
  };

  return (
    <div className="flex flex-col h-full w-full max-w-[1400px] mx-auto gap-6">
      {/* Header & Controls */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 bg-white dark:bg-[#1A1A1A] p-6 rounded-2xl border border-gray-200 dark:border-[#2C2C2C] shadow-sm">
        <div>
          <h2 className="text-2xl font-black text-gray-900 dark:text-white">Informes Financieros</h2>
          <p className="text-sm text-gray-500 font-medium mt-1">Analiza tus ingresos y gastos en cualquier rango de fechas.</p>
        </div>
        
        <div className="flex items-center gap-3">
            <div className="flex items-center bg-gray-50 dark:bg-[#252525] border border-gray-200 dark:border-[#333] rounded-xl px-3 py-2 flex-1 md:flex-none">
                <Calendar size={16} className="text-gray-400 mr-2" />
                <input 
                    type="date" 
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="bg-transparent text-sm font-semibold text-gray-900 dark:text-white outline-none w-full"
                />
            </div>
            <span className="text-gray-400 font-medium">al</span>
            <div className="flex items-center bg-gray-50 dark:bg-[#252525] border border-gray-200 dark:border-[#333] rounded-xl px-3 py-2 flex-1 md:flex-none">
                <Calendar size={16} className="text-gray-400 mr-2" />
                <input 
                    type="date" 
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="bg-transparent text-sm font-semibold text-gray-900 dark:text-white outline-none w-full"
                />
            </div>
        </div>
      </div>

      {/* Overview Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-white dark:bg-[#1A1A1A] p-6 rounded-2xl border border-gray-200 dark:border-[#2C2C2C] shadow-sm flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-emerald-50 dark:bg-emerald-500/10 text-emerald-500 flex items-center justify-center shrink-0">
                <TrendingUp size={24} strokeWidth={2.5} />
            </div>
            <div>
                <p className="text-xs font-bold text-gray-500 uppercase tracking-widest mb-1">Total Ingresos</p>
                <div className="text-3xl font-black text-gray-900 dark:text-white">
                    ${totalIncome.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                </div>
            </div>
        </div>

        <div className="bg-white dark:bg-[#1A1A1A] p-6 rounded-2xl border border-gray-200 dark:border-[#2C2C2C] shadow-sm flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-red-50 dark:bg-red-500/10 text-red-500 flex items-center justify-center shrink-0">
                <TrendingDown size={24} strokeWidth={2.5} />
            </div>
            <div>
                <p className="text-xs font-bold text-gray-500 uppercase tracking-widest mb-1">Total Gastos</p>
                <div className="text-3xl font-black text-gray-900 dark:text-white">
                    ${totalExpense.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                </div>
            </div>
        </div>

        <div className="bg-white dark:bg-[#1A1A1A] p-6 rounded-2xl border border-gray-200 dark:border-[#2C2C2C] shadow-sm flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-indigo-50 dark:bg-indigo-500/10 text-indigo-500 flex items-center justify-center shrink-0">
                <DollarSign size={24} strokeWidth={2.5} />
            </div>
            <div>
                <p className="text-xs font-bold text-gray-500 uppercase tracking-widest mb-1">Flujo Neto</p>
                <div className={`text-3xl font-black ${(totalIncome - totalExpense) >= 0 ? 'text-emerald-500' : 'text-red-500'}`}>
                    ${(totalIncome - totalExpense).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                </div>
            </div>
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 flex-1 min-h-[400px]">
        
        {/* Pie Chart */}
        <div className="bg-white dark:bg-[#1A1A1A] p-6 rounded-2xl border border-gray-200 dark:border-[#2C2C2C] shadow-sm lg:col-span-1 flex flex-col h-full">
            <h3 className="text-lg font-bold text-gray-900 dark:text-white mb-6">Distribución de Gastos</h3>
            <div className="flex-1 w-full relative min-h-[250px]">
                {categoryData.length > 0 ? (
                    <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                            <Pie
                                data={categoryData}
                                cx="50%"
                                cy="50%"
                                innerRadius={60}
                                outerRadius={80}
                                paddingAngle={5}
                                dataKey="value"
                            >
                                {categoryData.map((entry, index) => (
                                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                                ))}
                            </Pie>
                            <RechartsTooltip content={<CustomTooltip />} />
                            <Legend 
                                verticalAlign="bottom" 
                                height={36} 
                                iconType="circle"
                                wrapperStyle={{ fontSize: '12px', paddingTop: '20px' }}
                            />
                        </PieChart>
                    </ResponsiveContainer>
                ) : (
                    <div className="absolute inset-0 flex items-center justify-center text-gray-400 text-sm font-medium">
                        No hay gastos en este período
                    </div>
                )}
            </div>
        </div>

        {/* Bar Chart */}
        <div className="bg-white dark:bg-[#1A1A1A] p-6 rounded-2xl border border-gray-200 dark:border-[#2C2C2C] shadow-sm lg:col-span-2 flex flex-col h-full">
            <h3 className="text-lg font-bold text-gray-900 dark:text-white mb-6">Flujo Diario (Ingresos vs Gastos)</h3>
            <div className="flex-1 w-full relative min-h-[250px]">
                {dailyData.length > 0 ? (
                    <ResponsiveContainer width="100%" height="100%">
                        <BarChart
                            data={dailyData}
                            margin={{ top: 10, right: 10, left: -20, bottom: 0 }}
                        >
                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#333" opacity={0.2} />
                            <XAxis 
                                dataKey="shortDate" 
                                axisLine={false} 
                                tickLine={false} 
                                tick={{ fontSize: 12, fill: '#888' }} 
                                dy={10}
                            />
                            <YAxis 
                                axisLine={false} 
                                tickLine={false} 
                                tick={{ fontSize: 12, fill: '#888' }}
                                tickFormatter={(val) => `$${val}`}
                            />
                            <RechartsTooltip content={<CustomTooltip />} cursor={{ fill: '#888', opacity: 0.1 }} />
                            <Legend verticalAlign="top" height={36} iconType="circle" wrapperStyle={{ fontSize: '12px', paddingBottom: '10px' }} />
                            <Bar dataKey="income" name="Ingresos" fill="#10b981" radius={[4, 4, 0, 0]} maxBarSize={40} />
                            <Bar dataKey="expense" name="Gastos" fill="#ef4444" radius={[4, 4, 0, 0]} maxBarSize={40} />
                        </BarChart>
                    </ResponsiveContainer>
                ) : (
                    <div className="absolute inset-0 flex items-center justify-center text-gray-400 text-sm font-medium">
                        No hay movimientos en este período
                    </div>
                )}
            </div>
        </div>

      </div>
    </div>
  );
};

export default OverviewCharts;
