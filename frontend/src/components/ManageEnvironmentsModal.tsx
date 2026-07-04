import React, { useState } from 'react';
import { X, Plus, Trash2, ShieldAlert, ChevronUp, ChevronDown, Box, MoreVertical } from 'lucide-react';
import { EnvironmentConfig, DEFAULT_ENVIRONMENTS } from '../services/api';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  environments: EnvironmentConfig[];
  onSave: (envs: EnvironmentConfig[]) => void;
  activeEnvironmentId: string;
}

const COLOR_MAP = {
  indigo: {
    badge: 'bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-400 border-indigo-200 dark:border-indigo-800',
    dot: 'bg-indigo-500',
    bg: 'bg-indigo-500',
    iconBg: 'bg-indigo-50 dark:bg-indigo-950/30 text-indigo-650 dark:text-indigo-400',
    border: 'border-indigo-150 dark:border-indigo-950/40'
  },
  emerald: {
    badge: 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800',
    dot: 'bg-emerald-500',
    bg: 'bg-emerald-500',
    iconBg: 'bg-emerald-50 dark:bg-emerald-950/30 text-emerald-650 dark:text-emerald-400',
    border: 'border-emerald-150 dark:border-emerald-950/40'
  },
  amber: {
    badge: 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-800',
    dot: 'bg-amber-500',
    bg: 'bg-amber-500',
    iconBg: 'bg-amber-50 dark:bg-amber-950/30 text-amber-650 dark:text-amber-400',
    border: 'border-amber-150 dark:border-amber-950/40'
  },
  cyan: {
    badge: 'bg-cyan-50 dark:bg-cyan-950/40 text-cyan-700 dark:text-cyan-400 border-cyan-200 dark:border-cyan-800',
    dot: 'bg-cyan-500',
    bg: 'bg-cyan-500',
    iconBg: 'bg-cyan-50 dark:bg-cyan-950/30 text-cyan-650 dark:text-cyan-400',
    border: 'border-cyan-150 dark:border-cyan-950/40'
  },
  fuchsia: {
    badge: 'bg-fuchsia-50 dark:bg-fuchsia-950/40 text-fuchsia-700 dark:text-fuchsia-400 border-fuchsia-200 dark:border-fuchsia-800',
    dot: 'bg-fuchsia-500',
    bg: 'bg-fuchsia-500',
    iconBg: 'bg-fuchsia-50 dark:bg-fuchsia-950/30 text-fuchsia-650 dark:text-fuchsia-400',
    border: 'border-fuchsia-150 dark:border-fuchsia-950/40'
  },
  red: {
    badge: 'bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-400 border-red-200 dark:border-red-800',
    dot: 'bg-red-500',
    bg: 'bg-red-500',
    iconBg: 'bg-red-50 dark:bg-red-950/30 text-red-650 dark:text-red-400',
    border: 'border-red-150 dark:border-red-950/40'
  }
};

export const ManageEnvironmentsModal: React.FC<Props> = ({ isOpen, onClose, environments, onSave, activeEnvironmentId }) => {
  const [localEnvs, setLocalEnvs] = useState<EnvironmentConfig[]>([...environments]);
  const [newEnvLabel, setNewEnvLabel] = useState('');
  const [newEnvId, setNewEnvId] = useState('');
  const [newEnvDesc, setNewEnvDesc] = useState('');
  const [isProd, setIsProd] = useState(false);
  const [colorTheme, setColorTheme] = useState<'indigo' | 'amber' | 'red' | 'emerald' | 'cyan' | 'fuchsia'>('emerald');
  const [editModeId, setEditModeId] = useState<string | null>(null);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);

  // Drag-and-drop state
  const [draggingIndex, setDraggingIndex] = useState<number | null>(null);

  if (!isOpen) return null;

  const handleAddOrUpdate = () => {
    if (!newEnvLabel.trim() || !newEnvId.trim()) return;
    
    // Check ID uniqueness if we are adding a new environment, or if we changed the ID in edit mode
    if (editModeId !== newEnvId.trim().toLowerCase() && localEnvs.some(e => e.id === newEnvId.trim().toLowerCase())) {
      return; 
    }
    
    const { badge, dot } = COLOR_MAP[colorTheme];

    const updatedEnv: EnvironmentConfig = {
      id: newEnvId.trim().toLowerCase(),
      label: newEnvLabel.trim(),
      badge,
      dot,
      isProd,
      description: newEnvDesc.trim()
    };

    if (editModeId) {
      setLocalEnvs(localEnvs.map(e => e.id === editModeId ? updatedEnv : e));
    } else {
      setLocalEnvs([...localEnvs, updatedEnv]);
    }
    
    resetForm();
  };

  const handleEdit = (env: EnvironmentConfig) => {
    setEditModeId(env.id);
    setNewEnvId(env.id);
    setNewEnvLabel(env.label);
    setNewEnvDesc(env.description || '');
    setIsProd(!!env.isProd);
    
    // Reverse lookup color theme from badge class
    const foundTheme = (['indigo', 'amber', 'red', 'emerald', 'cyan', 'fuchsia'] as const)
      .find(c => env.badge.includes(`text-${c}-`)) || 'emerald';
    setColorTheme(foundTheme);
  };

  const resetForm = () => {
    setEditModeId(null);
    setNewEnvLabel('');
    setNewEnvId('');
    setNewEnvDesc('');
    setIsProd(false);
    setColorTheme('emerald');
  };

  const handleDelete = (id: string) => {
    if (id === activeEnvironmentId) return; // Cannot delete active
    setLocalEnvs(localEnvs.filter(e => e.id !== id));
    if (editModeId === id) resetForm();
  };

  const moveEnvironment = (index: number, direction: 'up' | 'down') => {
    const nextIndex = direction === 'up' ? index - 1 : index + 1;
    if (nextIndex < 0 || nextIndex >= localEnvs.length) return;
    
    const updated = [...localEnvs];
    const temp = updated[index];
    updated[index] = updated[nextIndex];
    updated[nextIndex] = temp;
    
    setLocalEnvs(updated);
  };

  const handleReset = () => {
    setLocalEnvs([...DEFAULT_ENVIRONMENTS]);
  };

  const handleSave = () => {
    onSave(localEnvs);
    onClose();
  };

  // Drag and Drop Handlers
  const handleDragStart = (e: React.DragEvent, index: number) => {
    setDraggingIndex(index);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault();
    if (draggingIndex === null || draggingIndex === index) return;
    
    const updated = [...localEnvs];
    const draggedItem = updated[draggingIndex];
    updated.splice(draggingIndex, 1);
    updated.splice(index, 0, draggedItem);
    
    setDraggingIndex(index);
    setLocalEnvs(updated);
  };

  const handleDragEnd = () => {
    setDraggingIndex(null);
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
      <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-4xl max-h-[92vh] md:max-h-[640px] border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-200">
        
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex justify-between items-center bg-slate-50/50 dark:bg-slate-900/55 shrink-0">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 flex items-center justify-center font-semibold text-lg shrink-0 shadow-sm border border-blue-100/30">
              ⚙
            </div>
            <div>
              <h2 className="text-sm font-extrabold text-slate-900 dark:text-slate-100 leading-none">Environment Management</h2>
              <p className="text-[11px] text-slate-550 dark:text-slate-400 mt-1">Manage your environments and configurations</p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 text-slate-400 hover:text-slate-650 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full transition-colors">
            <X size={15} />
          </button>
        </div>

        {/* Content Body */}
        <div className="grid grid-cols-1 md:grid-cols-5 gap-6 p-6 overflow-y-auto flex-1 min-h-0">
          
          {/* Left Column: Active Environments list */}
          <div className="md:col-span-3 md:border-r border-slate-100 dark:border-slate-800 md:pr-6 space-y-4 flex flex-col min-h-0">
            <div className="flex justify-between items-center shrink-0">
              <div>
                <h3 className="text-xs font-extrabold text-slate-800 dark:text-slate-150">Active Environments ({localEnvs.length})</h3>
                <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">These environments are available in your projects.</p>
              </div>
            </div>

            {/* List scroll wrapper */}
            <div className="space-y-2.5 overflow-y-auto pr-1 flex-1 min-h-[200px] max-h-[360px] pb-2">
              {localEnvs.map((env, index) => {
                // Determine theme configurations
                const themeColor = (['indigo', 'amber', 'red', 'emerald', 'cyan', 'fuchsia'] as const)
                  .find(c => env.badge.includes(`text-${c}-`)) || 'emerald';
                const colorThemeConfig = COLOR_MAP[themeColor];

                return (
                  <div
                    key={env.id}
                    draggable
                    onDragStart={(e) => handleDragStart(e, index)}
                    onDragOver={(e) => handleDragOver(e, index)}
                    onDragEnd={handleDragEnd}
                    className={`flex items-center justify-between p-3.5 rounded-xl border transition-all cursor-move select-none ${
                      draggingIndex === index 
                        ? 'opacity-40 border-dashed border-blue-400 bg-blue-50/5 dark:bg-blue-950/5' 
                        : env.id === activeEnvironmentId 
                        ? 'border-blue-200 dark:border-blue-900/50 bg-blue-50/15 dark:bg-blue-950/10 shadow-sm' 
                        : 'border-slate-200 dark:border-slate-850 bg-white dark:bg-slate-900/20 hover:border-slate-300 dark:hover:border-slate-800'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className={`h-2 w-2 rounded-full shrink-0 ${colorThemeConfig.dot}`} />
                      <div className={`h-9 w-9 rounded-lg flex items-center justify-center shrink-0 ${colorThemeConfig.iconBg}`}>
                        <Box size={18} />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-xs text-slate-800 dark:text-slate-100 truncate">{env.label}</span>
                          <span className={`px-2 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider ${colorThemeConfig.badge}`}>
                            {env.id}
                          </span>
                          {env.isProd && <ShieldAlert size={13} className="text-red-500 shrink-0" title="Production Data Warning" />}
                        </div>
                        <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate mt-1 leading-none">{env.description || 'No description provided.'}</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0 ml-3">
                      <button
                        type="button"
                        onClick={() => handleEdit(env)}
                        className="h-8 w-8 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-450 hover:text-blue-600 transition-colors flex items-center justify-center shadow-sm"
                        title="Edit Settings"
                      >
                        <span className="text-sm font-bold block leading-none">✎</span>
                      </button>

                      {/* Dropdown Options Button */}
                      <div className="relative">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setOpenMenuId(openMenuId === env.id ? null : env.id);
                          }}
                          className="h-8 w-8 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-450 hover:text-slate-700 dark:hover:text-slate-200 transition-colors flex items-center justify-center shadow-sm"
                          title="Actions"
                        >
                          <MoreVertical size={14} />
                        </button>
                        
                        {openMenuId === env.id && (
                          <>
                            <div className="fixed inset-0 z-30" onClick={() => setOpenMenuId(null)} />
                            <div className="absolute right-0 mt-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg shadow-dropdown z-40 py-1 min-w-[120px] text-[11px] animate-fade-in">
                              <button
                                type="button"
                                disabled={index === 0}
                                onClick={() => { moveEnvironment(index, 'up'); setOpenMenuId(null); }}
                                className="w-full text-left px-3 py-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-350 disabled:opacity-40 disabled:hover:bg-transparent"
                              >
                                Move Up
                              </button>
                              <button
                                type="button"
                                disabled={index === localEnvs.length - 1}
                                onClick={() => { moveEnvironment(index, 'down'); setOpenMenuId(null); }}
                                className="w-full text-left px-3 py-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-350 disabled:opacity-40 disabled:hover:bg-transparent"
                              >
                                Move Down
                              </button>
                              <div className="border-t border-slate-100 dark:border-slate-800 my-1" />
                              <button
                                type="button"
                                disabled={env.id === activeEnvironmentId}
                                onClick={() => { handleDelete(env.id); setOpenMenuId(null); }}
                                className="w-full text-left px-3 py-1.5 hover:bg-red-50 dark:hover:bg-red-950/20 text-red-650 disabled:opacity-40 disabled:hover:bg-transparent"
                              >
                                Delete
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
              {localEnvs.length === 0 && <p className="text-xs text-slate-400 italic">No environments defined.</p>}
            </div>

            {/* Drag and Drop Info Box */}
            <div className="p-3 rounded-xl border border-blue-100/70 dark:border-blue-900/30 bg-blue-50/10 dark:bg-blue-950/5 flex gap-2 items-center text-blue-600 dark:text-blue-400 shrink-0">
              <span className="text-sm select-none">ℹ️</span>
              <p className="text-[10px] font-medium">You can reorder environments by dragging them.</p>
            </div>
          </div>

          {/* Vertical Divider space reservation replaced by border on left column */}

          {/* Right Column: Creation & Modification Form */}
          <div className="md:col-span-2 space-y-4">
            <div>
              <h3 className="text-xs font-extrabold text-slate-850 dark:text-slate-150">
                {editModeId ? 'Edit Environment' : 'Create New Environment'}
              </h3>
              <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                {editModeId ? 'Modify this environment\'s configurations.' : 'Add a new environment to your workspace.'}
              </p>
            </div>
            
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-750 dark:text-slate-200 mb-0.5">Display Name</label>
                <p className="text-[9px] text-slate-450 dark:text-slate-500 mb-1">A friendly name to identify this environment.</p>
                <input
                  type="text"
                  value={newEnvLabel}
                  onChange={(e) => {
                    setNewEnvLabel(e.target.value);
                    if (!editModeId && !newEnvId) {
                      setNewEnvId(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-'));
                    }
                  }}
                  className="w-full text-xs p-2.5 rounded-lg border border-slate-200 dark:border-slate-850 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500 transition-colors shadow-sm"
                  placeholder="e.g. QA Testing"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-755 dark:text-slate-200 mb-0.5">Internal ID</label>
                <p className="text-[9px] text-slate-455 dark:text-slate-500 mb-1">A unique ID for this environment (used in URLs and APIs).</p>
                <input
                  type="text"
                  value={newEnvId}
                  onChange={(e) => setNewEnvId(e.target.value)}
                  disabled={!!editModeId}
                  className={`w-full text-xs p-2.5 rounded-lg border border-slate-200 dark:border-slate-850 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-mono focus:outline-none focus:border-blue-500 transition-colors shadow-sm ${editModeId ? 'opacity-50 cursor-not-allowed bg-slate-50 dark:bg-slate-900' : ''}`}
                  placeholder="e.g. qa-test"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-750 dark:text-slate-200 mb-0.5">Description</label>
                <p className="text-[9px] text-slate-450 dark:text-slate-500 mb-1">Describe the purpose of this environment.</p>
                <input
                  type="text"
                  value={newEnvDesc}
                  onChange={(e) => setNewEnvDesc(e.target.value)}
                  className="w-full text-xs p-2.5 rounded-lg border border-slate-200 dark:border-slate-850 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500 transition-colors shadow-sm"
                  placeholder="e.g. QA validation testing layer"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-750 dark:text-slate-200 mb-0.5">Color Theme</label>
                <p className="text-[9px] text-slate-450 dark:text-slate-500 mb-1.5">Choose a color to easily identify this environment.</p>
                <div className="flex flex-wrap gap-2.5">
                  {(['indigo', 'emerald', 'amber', 'cyan', 'fuchsia', 'red'] as const).map(c => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setColorTheme(c)}
                      className={`h-7 w-7 rounded-full border-2 flex items-center justify-center transition-all ${colorTheme === c ? 'border-blue-500 scale-110 shadow-sm' : 'border-transparent hover:scale-105'}`}
                      title={c}
                    >
                      <span className={`h-5 w-5 rounded-full flex items-center justify-center text-[9px] font-bold text-white shadow-sm ${COLOR_MAP[c].bg}`}>
                        {colorTheme === c && '✓'}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Warning/Mark Production Card */}
              <div className="flex items-center justify-between p-3.5 rounded-xl border border-slate-150 dark:border-slate-850 bg-slate-50/20 dark:bg-slate-900/10 shrink-0">
                <div className="flex gap-2.5 items-start min-w-0">
                  <ShieldAlert size={16} className="text-red-500 shrink-0 mt-0.5 animate-pulse" />
                  <div className="min-w-0">
                    <span className="block text-xs font-bold text-slate-850 dark:text-slate-100 leading-none">Mark as Production</span>
                    <p className="text-[9px] text-slate-500 dark:text-slate-400 mt-1 leading-normal">This is the live environment.</p>
                  </div>
                </div>
                <input
                  type="checkbox"
                  id="isProdCb"
                  checked={isProd}
                  onChange={(e) => setIsProd(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 dark:border-slate-800 text-blue-600 focus:ring-blue-500 focus:ring-offset-0 cursor-pointer shadow-sm"
                />
              </div>

              {/* Tip Box */}
              <div className="p-3.5 rounded-xl border border-amber-100 dark:border-amber-950/25 bg-amber-50/15 dark:bg-amber-950/5 flex gap-2.5 items-start shrink-0">
                <span className="text-sm select-none">💡</span>
                <div>
                  <span className="block text-xs font-bold text-amber-700 dark:text-amber-400 leading-none">Tip</span>
                  <p className="text-[9px] text-amber-600/80 dark:text-amber-550 leading-normal mt-1">Use clear names and consistent colors to help your team quickly identify environments.</p>
                </div>
              </div>
            </div>

            {/* Actions */}
            <div className="flex gap-2.5 pt-2">
              <button
                onClick={handleAddOrUpdate}
                disabled={!newEnvLabel || !newEnvId}
                className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white rounded-lg disabled:opacity-50 disabled:cursor-not-allowed transition-colors shadow-sm"
              >
                {editModeId ? 'Update' : 'Add Environment'}
              </button>
              {editModeId && (
                <button
                  onClick={resetForm}
                  className="px-3 py-2 text-xs font-semibold border border-slate-200 dark:border-slate-850 text-slate-500 dark:text-slate-400 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-850 transition-colors"
                >
                  Cancel
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-6 py-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/55 flex justify-between items-center shrink-0">
          <button
            onClick={handleReset}
            className="text-xs font-semibold text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200 transition-colors flex items-center gap-1"
          >
            ↺ Reset Defaults
          </button>
          <div className="flex gap-2.5">
            <button
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-650 dark:text-slate-400 bg-white dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 transition-all shadow-sm"
            >
              Cancel
            </button>
            <button
              onClick={handleSave}
              className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg shadow-sm transition-colors"
            >
              Save Changes
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
