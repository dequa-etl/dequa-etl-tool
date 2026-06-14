import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { observabilityApi, apiService } from '../services/api';
import { Settings, BarChart2, TrendingDown, Clock, Activity, Plus, Trash2, Mail, Database, Search, Check, X } from 'lucide-react';
import { List } from 'react-window';

interface ObservabilityConfig {
  id: number;
  connection_id: number;
  table_name: string;
  enabled: boolean;
  trend_type: string;
  lookback_days: number;
  max_drop_percent: number;
  max_increase_percent?: number | null;
  email_recipients?: string[] | null;
}

export default function TrendValidation() {
  const [configs, setConfigs] = useState<ObservabilityConfig[]>([]);
  const [connections, setConnections] = useState<any[]>([]);
  const [showCreate, setShowCreate] = useState(false);
  const [selectedLogs, setSelectedLogs] = useState<any[]>([]);
  const [activeConfigId, setActiveConfigId] = useState<number | null>(null);
  const [configSearchQuery, setConfigSearchQuery] = useState('');

  const [availableTables, setAvailableTables] = useState<string[]>([]);
  const [selectedTables, setSelectedTables] = useState<Set<string>>(new Set());
  const [availableSearch, setAvailableSearch] = useState('');
  const [selectedSearch, setSelectedSearch] = useState('');

  const [newConfig, setNewConfig] = useState({
    connection_id: 0,
    enabled: true,
    trend_type: 'daily',
    lookback_days: 7,
    max_drop_percent: 20.0,
    max_increase_percent: null as number | null,
    email_recipients: ''
  });

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    if (newConfig.connection_id > 0) {
      apiService.getConnectionTables(newConfig.connection_id).then(tables => {
        setAvailableTables(tables);
        setSelectedTables(new Set());
      }).catch(err => {
        console.error(err);
        setAvailableTables([]);
        setSelectedTables(new Set());
      });
    } else {
      setAvailableTables([]);
      setSelectedTables(new Set());
    }
  }, [newConfig.connection_id]);

  const loadData = async () => {
    try {
      const [confData, connData] = await Promise.all([
        observabilityApi.getConfigs(),
        apiService.getConnections()
      ]);
      setConfigs(confData);
      setConnections(connData);
    } catch (e) {
      console.error(e);
    }
  };

  const handleCreate = async () => {
    if (!newConfig.connection_id || selectedTables.size === 0) return;
    try {
      const emailRecipients = newConfig.email_recipients ? newConfig.email_recipients.split(',').map(e => e.trim()) : null;
      
      const promises = Array.from(selectedTables).map(table => {
        const payload = {
          ...newConfig,
          table_name: table,
          email_recipients: emailRecipients
        };
        return observabilityApi.createConfig(payload);
      });
      
      await Promise.all(promises);
      setShowCreate(false);
      setNewConfig(prev => ({...prev, connection_id: 0}));
      loadData();
    } catch (e) {
      console.error(e);
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await observabilityApi.deleteConfig(id);
      loadData();
      if (activeConfigId === id) {
        setActiveConfigId(null);
        setSelectedLogs([]);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const viewLogs = async (id: number) => {
    setActiveConfigId(id);
    try {
      const logs = await observabilityApi.getLogs(id);
      setSelectedLogs(logs.reverse()); // Chronological
    } catch (e) {
      console.error(e);
    }
  };

  const toggleEnabled = async (config: ObservabilityConfig) => {
    try {
      await observabilityApi.updateConfig(config.id, { enabled: !config.enabled });
      loadData();
    } catch (e) {
      console.error(e);
    }
  };

  const maxLogValue = selectedLogs.length > 0 ? Math.max(...selectedLogs.map(l => l.row_count)) : 1;

  const filteredAvailable = useMemo(() => {
    return availableTables
      .filter(t => !selectedTables.has(t))
      .filter(t => t.toLowerCase().includes(availableSearch.toLowerCase()));
  }, [availableTables, selectedTables, availableSearch]);

  const filteredSelected = useMemo(() => {
    return Array.from(selectedTables)
      .filter(t => t.toLowerCase().includes(selectedSearch.toLowerCase()));
  }, [selectedTables, selectedSearch]);

  const moveAllToSelected = () => {
    const newSet = new Set(selectedTables);
    filteredAvailable.forEach(t => newSet.add(t));
    setSelectedTables(newSet);
  };

  const moveAllToAvailable = () => {
    const newSet = new Set(selectedTables);
    filteredSelected.forEach(t => newSet.delete(t));
    setSelectedTables(newSet);
  };

  const toggleTable = (table: string, toSelected: boolean) => {
    const newSet = new Set(selectedTables);
    if (toSelected) newSet.add(table);
    else newSet.delete(table);
    setSelectedTables(newSet);
  };

  const AvailableRow = ({ index, style }: any) => {
    const table = filteredAvailable[index];
    return (
      <div style={style} className="pr-2 py-0.5">
        <div 
          onClick={() => toggleTable(table, true)}
          className="flex items-center justify-between px-3 py-1.5 h-full text-[13px] font-medium text-slate-700 dark:text-slate-300 hover:bg-blue-50 dark:hover:bg-blue-900/20 hover:text-blue-600 dark:hover:text-blue-400 rounded-md cursor-pointer group transition-colors border border-transparent hover:border-blue-100 dark:hover:border-blue-800/50"
        >
          <span className="truncate">{table}</span>
          <Plus size={14} className="opacity-0 group-hover:opacity-100 transition-opacity" />
        </div>
      </div>
    );
  };

  const SelectedRow = ({ index, style }: any) => {
    const table = filteredSelected[index];
    return (
      <div style={style} className="pr-2 py-0.5">
        <div 
          onClick={() => toggleTable(table, false)}
          className="flex items-center justify-between px-3 py-1.5 h-full text-[13px] font-medium text-slate-700 dark:text-slate-300 hover:bg-rose-50 dark:hover:bg-rose-900/20 hover:text-rose-600 dark:hover:text-rose-400 rounded-md cursor-pointer group transition-colors border border-transparent hover:border-rose-100 dark:hover:border-rose-800/50"
        >
          <span className="truncate">{table}</span>
          <X size={14} className="opacity-0 group-hover:opacity-100 transition-opacity" />
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-lg bg-blue-100 dark:bg-blue-900/50 flex items-center justify-center shrink-0">
              <Activity size={20} className="text-blue-600 dark:text-blue-400" />
            </div>
            Trend & Volume Validation
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1.5 ml-[42px]">
            Automatically monitor row counts and alert on unusual drops or spikes.
          </p>
        </div>
        <button 
          onClick={() => setShowCreate(true)}
          className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-semibold hover:bg-blue-700 shadow-sm shadow-blue-500/20 flex items-center gap-2 transition-all active:scale-95"
        >
          <Plus size={16} /> New Trend Check
        </button>
      </div>

      {/* Slide-over Drawer for Form */}
      {showCreate && createPortal(
        <div className="fixed inset-0 z-[100] flex justify-end pointer-events-auto">
          <div className="absolute inset-0 bg-slate-900/20 backdrop-blur-sm transition-opacity" onClick={() => setShowCreate(false)}></div>
          <div className="relative w-full max-w-2xl bg-white dark:bg-slate-900 h-full shadow-2xl flex flex-col animate-in slide-in-from-right duration-300 border-l border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between p-6 border-b border-slate-100 dark:border-slate-800">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2.5">
                <div className="h-8 w-8 rounded bg-blue-50 dark:bg-blue-900/30 flex items-center justify-center text-blue-600 dark:text-blue-400">
                  <Activity size={18} />
                </div>
                Configure Trend Check
              </h2>
              <button onClick={() => setShowCreate(false)} className="p-2 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full transition-colors">
                <X size={20} />
              </button>
            </div>
            
            <div className="flex-1 overflow-y-auto p-6 space-y-8">
              {/* Form Section 1 */}
              <div className="space-y-4">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white border-b border-slate-100 dark:border-slate-800 pb-2">1. Data Source Selection</h3>
                
                <div>
                  <label className="block text-[13px] font-medium text-slate-700 dark:text-slate-300 mb-1.5">Data Connection</label>
                  <div className="relative">
                    <Database size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <select 
                      className="w-full pl-9 pr-4 py-2.5 bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-700 rounded-lg text-sm text-slate-700 dark:text-slate-300 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all appearance-none"
                      value={newConfig.connection_id}
                      onChange={(e) => setNewConfig({...newConfig, connection_id: parseInt(e.target.value)})}
                    >
                      <option value={0}>Select a connection...</option>
                      {connections.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                  </div>
                </div>

                {/* Dual Listbox for Table Selection */}
                <div>
                  <label className="block text-[13px] font-medium text-slate-700 dark:text-slate-300 mb-1.5">Tables to Monitor</label>
                  {newConfig.connection_id === 0 ? (
                    <div className="p-8 text-center text-sm text-slate-500 bg-slate-50 dark:bg-slate-900/50 border border-dashed border-slate-300 dark:border-slate-700 rounded-xl">
                      Please select a data connection above to load available tables.
                    </div>
                  ) : (
                    <div className="flex flex-col sm:flex-row gap-4 h-[350px]">
                      {/* Available List */}
                      <div className="flex-1 flex flex-col border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden bg-white dark:bg-slate-900 shadow-sm">
                        <div className="p-3 border-b border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 flex items-center justify-between">
                          <span className="text-xs font-bold text-slate-700 dark:text-slate-200 uppercase tracking-wider">Available ({filteredAvailable.length})</span>
                          <button onClick={moveAllToSelected} disabled={filteredAvailable.length === 0} className="text-xs font-medium text-blue-600 hover:text-blue-700 disabled:opacity-50 transition-colors">Select All</button>
                        </div>
                        <div className="p-2 border-b border-slate-100 dark:border-slate-800">
                          <div className="relative">
                            <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                            <input type="text" placeholder="Search tables..." className="w-full pl-7 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded focus:ring-1 focus:ring-blue-500 outline-none" value={availableSearch} onChange={(e) => setAvailableSearch(e.target.value)} />
                          </div>
                        </div>
                        <div className="flex-1 p-1">
                          {filteredAvailable.length > 0 ? (
                            <List style={{ height: 240, width: '100%' }} rowCount={filteredAvailable.length} rowHeight={36} rowComponent={AvailableRow} rowProps={{}} />
                          ) : (
                            <div className="h-full flex items-center justify-center text-xs text-slate-400">No tables found</div>
                          )}
                        </div>
                      </div>
                      
                      {/* Selected List */}
                      <div className="flex-1 flex flex-col border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden bg-white dark:bg-slate-900 shadow-sm">
                        <div className="p-3 border-b border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 flex items-center justify-between">
                          <span className="text-xs font-bold text-slate-700 dark:text-slate-200 uppercase tracking-wider">Selected ({filteredSelected.length})</span>
                          <button onClick={moveAllToAvailable} disabled={filteredSelected.length === 0} className="text-xs font-medium text-rose-600 hover:text-rose-700 disabled:opacity-50 transition-colors">Clear All</button>
                        </div>
                        <div className="p-2 border-b border-slate-100 dark:border-slate-800">
                          <div className="relative">
                            <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                            <input type="text" placeholder="Search selected..." className="w-full pl-7 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded focus:ring-1 focus:ring-blue-500 outline-none" value={selectedSearch} onChange={(e) => setSelectedSearch(e.target.value)} />
                          </div>
                        </div>
                        <div className="flex-1 p-1">
                          {filteredSelected.length > 0 ? (
                            <List style={{ height: 240, width: '100%' }} rowCount={filteredSelected.length} rowHeight={36} rowComponent={SelectedRow} rowProps={{}} />
                          ) : (
                            <div className="h-full flex items-center justify-center text-xs text-slate-400 text-center px-4">Click tables from the left to select them</div>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Form Section 2 */}
              <div className="space-y-4">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white border-b border-slate-100 dark:border-slate-800 pb-2">2. Anomaly Criteria</h3>
                
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[13px] font-medium text-slate-700 dark:text-slate-300 mb-1.5">Trend Type</label>
                    <div className="relative">
                      <Clock size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                      <select 
                        className="w-full pl-9 pr-4 py-2 bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-700 rounded-lg text-sm text-slate-700 dark:text-slate-300 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all appearance-none"
                        value={newConfig.trend_type}
                        onChange={(e) => setNewConfig({...newConfig, trend_type: e.target.value})}
                      >
                        <option value="daily">Daily Comparison</option>
                        <option value="weekly">Weekly Comparison</option>
                        <option value="monthly">Monthly Comparison</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="block text-[13px] font-medium text-slate-700 dark:text-slate-300 mb-1.5" title="Average across X days">Lookback Window (Days)</label>
                    <input 
                      type="number" 
                      min="1"
                      className="w-full px-4 py-2 bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-700 rounded-lg text-sm text-slate-700 dark:text-slate-300 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
                      value={newConfig.lookback_days}
                      onChange={(e) => setNewConfig({...newConfig, lookback_days: parseInt(e.target.value)})}
                    />
                  </div>
                </div>
                
                <div className="bg-blue-50 dark:bg-blue-900/10 border border-blue-100 dark:border-blue-800/50 rounded-xl p-4 flex items-start gap-3">
                  <TrendingDown className="text-blue-500 shrink-0 mt-0.5" size={16} />
                  <div>
                    <label className="block text-[13px] font-bold text-slate-800 dark:text-slate-200 mb-1">Max Acceptable Drop (%)</label>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">Alert when the row count drops below the historical average by this percentage.</p>
                    <div className="relative w-1/2">
                      <input 
                        type="number"
                        min="0"
                        step="0.1"
                        className="w-full pl-4 pr-8 py-2 bg-white dark:bg-slate-950 border border-blue-200 dark:border-blue-800/50 rounded-lg text-sm text-slate-700 dark:text-slate-300 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all font-mono font-medium"
                        value={newConfig.max_drop_percent}
                        onChange={(e) => setNewConfig({...newConfig, max_drop_percent: parseFloat(e.target.value)})}
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm">%</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Form Section 3 */}
              <div className="space-y-4">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white border-b border-slate-100 dark:border-slate-800 pb-2">3. Notifications</h3>
                
                <div>
                  <label className="block text-[13px] font-medium text-slate-700 dark:text-slate-300 mb-1.5">Alert Emails (comma-separated)</label>
                  <div className="relative">
                    <Mail size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input 
                      type="text" 
                      className="w-full pl-9 pr-4 py-2 bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-700 rounded-lg text-sm text-slate-700 dark:text-slate-300 placeholder-slate-400 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
                      placeholder="alerts@company.com"
                      value={newConfig.email_recipients}
                      onChange={(e) => setNewConfig({...newConfig, email_recipients: e.target.value})}
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="p-6 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 flex justify-end gap-3 shrink-0">
              <button onClick={() => setShowCreate(false)} className="px-5 py-2.5 text-sm font-bold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors">Cancel</button>
              <button 
                onClick={handleCreate} 
                disabled={selectedTables.size === 0} 
                className="px-6 py-2.5 bg-blue-600 text-white rounded-lg text-sm font-bold hover:bg-blue-700 disabled:opacity-50 transition-all shadow-sm shadow-blue-500/20 active:scale-95 flex items-center gap-2"
              >
                Create Check {selectedTables.size > 0 && <span className="bg-white/20 px-2 py-0.5 rounded-full text-xs">{selectedTables.size}</span>}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="col-span-1 flex flex-col h-[calc(100vh-140px)]">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider text-[11px] flex items-center gap-2 shrink-0">
              <span className="h-1.5 w-1.5 rounded-full bg-blue-500"></span> Active Checks
            </h2>
            <div className="relative w-40">
              <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input 
                type="text" 
                placeholder="Search tables..." 
                className="w-full pl-7 pr-3 py-1.5 text-[11px] bg-white/50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 rounded-md focus:ring-1 focus:ring-blue-500 outline-none placeholder-slate-400"
                value={configSearchQuery}
                onChange={(e) => setConfigSearchQuery(e.target.value)}
              />
            </div>
          </div>
          
          <div className="flex-1 overflow-y-auto space-y-3 pr-1 pb-4">
            {configs.length === 0 ? (
              <div className="bg-white dark:bg-slate-900/80 p-8 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 text-center flex flex-col items-center gap-3">
                <div className="h-10 w-10 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center">
                  <Activity className="text-slate-400" size={18} />
                </div>
                <p className="text-sm text-slate-500 dark:text-slate-400 font-medium">No trend checks configured yet.</p>
              </div>
            ) : (() => {
              const filteredConfigs = configs.filter(c => c.table_name.toLowerCase().includes(configSearchQuery.toLowerCase()));
              if (filteredConfigs.length === 0) {
                return (
                  <div className="text-center py-8">
                    <p className="text-sm text-slate-500 dark:text-slate-400">No tables match your search.</p>
                  </div>
                );
              }
              return filteredConfigs.map(c => (
              <div 
                key={c.id} 
                onClick={() => viewLogs(c.id)}
                className={`group relative bg-white/80 dark:bg-slate-900/80 backdrop-blur-sm p-4 rounded-xl cursor-pointer transition-all duration-300 border ${
                  activeConfigId === c.id 
                    ? 'border-blue-500 shadow-md shadow-blue-500/10 ring-1 ring-blue-500/20' 
                    : 'border-slate-200 dark:border-slate-800/80 hover:border-blue-300 dark:hover:border-blue-700/50 hover:shadow-sm'
                }`}
              >
                <div className="flex justify-between items-start mb-3">
                  <div className="flex-1 overflow-hidden pr-3">
                    <h3 className="font-bold text-slate-900 dark:text-slate-100 text-sm truncate" title={c.table_name}>{c.table_name}</h3>
                    <p className="text-[11px] text-slate-500 uppercase tracking-wider mt-1">{c.trend_type}</p>
                  </div>
                  <button 
                    onClick={(e) => { e.stopPropagation(); toggleEnabled(c); }}
                    className={`w-10 h-5 rounded-full relative transition-all duration-300 shrink-0 border ${c.enabled ? 'bg-blue-500 border-blue-600' : 'bg-slate-200 dark:bg-slate-800 border-slate-300 dark:border-slate-700'}`}
                  >
                    <span className={`absolute top-[1px] left-[1px] bg-white w-4 h-4 rounded-full shadow-sm transition-transform duration-300 ${c.enabled ? 'translate-x-[18px]' : 'translate-x-0'}`}></span>
                  </button>
                </div>
                
                <div className="flex flex-wrap gap-2 mt-3">
                  <span className="inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[11px] font-medium border border-slate-200 dark:border-slate-700">
                    <Clock size={10} /> {c.lookback_days}d avg
                  </span>
                  <span className="inline-flex items-center gap-1 px-2 py-1 rounded bg-rose-50 dark:bg-rose-900/20 text-rose-600 dark:text-rose-400 text-[11px] font-medium border border-rose-100 dark:border-rose-800/30">
                    <TrendingDown size={10} /> drop &gt; {c.max_drop_percent}%
                  </span>
                </div>
                
                <div className="absolute top-3 right-14 opacity-0 group-hover:opacity-100 transition-opacity">
                  <button 
                    onClick={(e) => { e.stopPropagation(); handleDelete(c.id); }} 
                    className="text-slate-400 hover:text-red-500 dark:hover:text-red-400 transition-colors p-1.5 rounded-lg hover:bg-red-50 dark:hover:bg-red-900/20"
                    title="Delete check"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            ))})()}
          </div>
        </div>

        <div className="col-span-1 lg:col-span-2 flex flex-col h-[calc(100vh-140px)]">
          <h2 className="font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider text-[11px] mb-4 flex items-center gap-2 shrink-0">
            <span className="h-1.5 w-1.5 rounded-full bg-purple-500"></span> Volume History
          </h2>
          <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-sm p-6 md:p-8 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 flex-1 flex flex-col relative overflow-hidden">
            {/* Background decorative gradient */}
            <div className="absolute top-0 right-0 w-64 h-64 bg-blue-500/5 rounded-full blur-3xl pointer-events-none"></div>

            {!activeConfigId ? (
              <div className="flex-1 flex flex-col items-center justify-center text-slate-400 dark:text-slate-500 gap-4 relative z-10">
                <div className="h-20 w-20 rounded-full bg-slate-50 dark:bg-slate-800/50 flex items-center justify-center border border-slate-100 dark:border-slate-800">
                  <BarChart2 size={32} className="opacity-40" />
                </div>
                <p className="text-sm font-medium">Select a trend check from the list to view its history</p>
              </div>
            ) : selectedLogs.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center text-slate-500 dark:text-slate-400 gap-3 text-center px-4 relative z-10">
                <div className="h-16 w-16 rounded-full bg-amber-50 dark:bg-amber-900/20 flex items-center justify-center text-amber-500 border border-amber-100 dark:border-amber-900/30">
                  <Clock size={28} />
                </div>
                <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">No historical data collected yet.</p>
                <p className="text-xs text-slate-500">Wait for the daily schedule to run to begin tracking volumes for this table.</p>
              </div>
            ) : (
              <div className="flex-1 flex flex-col relative z-10">
                {/* Top Stats */}
                <div className="flex items-center gap-10 mb-8 pb-5 border-b border-slate-100 dark:border-slate-800">
                  <div>
                    <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                      <TrendingDown size={12} className="text-blue-500" /> Peak Volume
                    </p>
                    <p className="text-3xl font-extrabold text-slate-900 dark:text-white font-mono tracking-tight">{maxLogValue.toLocaleString()}</p>
                  </div>
                  <div className="w-px h-10 bg-slate-200 dark:bg-slate-800"></div>
                  <div>
                    <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                      <Activity size={12} className="text-purple-500" /> Measurements
                    </p>
                    <p className="text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">{selectedLogs.length}</p>
                  </div>
                </div>

                {/* Bar Chart */}
                <div className="flex-1 flex items-end gap-2 sm:gap-4 min-h-[200px] pt-4 pb-8 border-b border-slate-100 dark:border-slate-800/50">
                  {selectedLogs.map((log, idx) => {
                    const heightPct = Math.max((log.row_count / maxLogValue) * 100, 2);
                    const date = new Date(log.measured_at + 'Z');
                    
                    return (
                      <div key={idx} className="flex-1 flex flex-col items-center h-full justify-end group relative">
                        {/* Tooltip */}
                        <div className="absolute bottom-full mb-3 bg-slate-900/95 backdrop-blur text-white text-xs px-3 py-2.5 rounded-lg opacity-0 group-hover:opacity-100 transition-all duration-200 whitespace-nowrap z-20 pointer-events-none shadow-xl transform -translate-x-1/2 left-1/2 translate-y-2 group-hover:translate-y-0 border border-slate-700">
                          <div className="font-bold text-blue-400 text-sm">{log.row_count.toLocaleString()} rows</div>
                          <div className="text-slate-400 text-[10px] mt-1.5 flex items-center gap-1.5 border-t border-slate-700/50 pt-1.5">
                            <Clock size={10} /> {date.toLocaleDateString()} {date.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
                          </div>
                          {/* Tooltip arrow */}
                          <div className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-slate-900/95"></div>
                        </div>
                        
                        {/* Bar */}
                        <div 
                          className="w-full bg-gradient-to-t from-blue-600 to-blue-400 hover:from-blue-500 hover:to-blue-300 rounded-sm transition-all duration-500 ease-out shadow-sm"
                          style={{ height: `${heightPct}%` }}
                        ></div>
                        
                        {/* X-Axis Label */}
                        <div className="mt-4 text-[10px] text-slate-400 dark:text-slate-500 font-medium rotate-[-45deg] origin-top-right translate-y-2 whitespace-nowrap group-hover:text-blue-500 transition-colors">
                          {date.toLocaleDateString(undefined, {month: 'numeric', day: 'numeric'})}
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
