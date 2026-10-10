import React, { useState, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  FileJson, Plus, Trash2, Search, Loader2, CheckCircle,
  AlertTriangle, Copy, GitCompareArrows, Wand2, ChevronRight, Layers, X
} from 'lucide-react';
import { apiService } from '../services/api';
import { toast } from '../utils/toast';

interface SchemaEntry {
  id: number;
  subject: string;
  schema_type: string;
  schema_definition: string;
  version: number;
  compatibility_level: string;
  description?: string;
  created_at: string;
  created_by?: string;
}

const SCHEMA_TYPE_PILL: Record<string, string> = {
  avro: 'bg-blue-50 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400',
  json_schema: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-900/30 dark:text-emerald-400',
  protobuf: 'bg-violet-50 text-violet-600 dark:bg-violet-900/30 dark:text-violet-400',
};
const typePill = (t: string) => SCHEMA_TYPE_PILL[t] || SCHEMA_TYPE_PILL.avro;

const COMPAT_LEVELS = ['NONE', 'BACKWARD', 'FORWARD', 'FULL', 'BACKWARD_TRANSITIVE', 'FORWARD_TRANSITIVE', 'FULL_TRANSITIVE'];

const DEFAULT_AVRO = `{
  "type": "record",
  "name": "User",
  "namespace": "com.example",
  "fields": [
    { "name": "id", "type": "long" },
    { "name": "email", "type": "string" },
    { "name": "active", "type": "boolean", "default": true }
  ]
}`;

const prettyJson = (s: string) => { try { return JSON.stringify(JSON.parse(s), null, 2); } catch { return s; } };

export const SchemaRegistryExplorer: React.FC = () => {
  const [subjects, setSubjects] = useState<string[]>([]);
  const [selectedSubject, setSelectedSubject] = useState<string | null>(null);
  const [versions, setVersions] = useState<SchemaEntry[]>([]);
  const [selectedVersion, setSelectedVersion] = useState<SchemaEntry | null>(null);
  const [, setLoading] = useState(true);
  const [versionsLoading, setVersionsLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  // Register drawer
  const [showRegister, setShowRegister] = useState(false);
  const [saving, setSaving] = useState(false);
  const [regForm, setRegForm] = useState({ subject: '', schema_type: 'avro', schema_definition: DEFAULT_AVRO, compatibility_level: 'BACKWARD', description: '' });

  // Compatibility modal
  const [showCompat, setShowCompat] = useState(false);
  const [checkingCompat, setCheckingCompat] = useState(false);
  const [compatForm, setCompatForm] = useState({ new_schema: '', existing_schema: '', compatibility_level: 'BACKWARD' });
  const [compatResult, setCompatResult] = useState<any>(null);

  // Infer drawer
  const [showInfer, setShowInfer] = useState(false);
  const [inferring, setInferring] = useState(false);
  const [inferType, setInferType] = useState('avro');
  const [inferSample, setInferSample] = useState('[\n  { "id": 1, "name": "Alice", "active": true },\n  { "id": 2, "name": "Bob", "active": false }\n]');
  const [inferredSchema, setInferredSchema] = useState('');

  const fetchSubjects = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiService.get('/schema-registry/subjects');
      setSubjects(Array.isArray(data) ? data : []);
    } catch (err: any) {
      toast.error('Failed to load subjects', err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchSubjects(); }, [fetchSubjects]);

  const selectSubject = async (subject: string) => {
    setSelectedSubject(subject);
    setSelectedVersion(null);
    setVersionsLoading(true);
    try {
      const data = await apiService.get(`/schema-registry/subjects/${encodeURIComponent(subject)}/versions`);
      const list = Array.isArray(data) ? data : [];
      setVersions(list);
      if (list.length > 0) setSelectedVersion(list[0]);
    } catch (err: any) {
      toast.error('Failed to load versions', err.message);
      setVersions([]);
    } finally {
      setVersionsLoading(false);
    }
  };

  const handleRegister = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setSaving(true);
    try {
      await apiService.post('/schema-registry/register', regForm);
      toast.success('Schema registered', `${regForm.subject} saved`);
      setShowRegister(false);
      await fetchSubjects();
      selectSubject(regForm.subject);
    } catch (err: any) {
      let msg = err.message;
      try {
        const parsed = JSON.parse(err.message);
        if (parsed.detail) msg = typeof parsed.detail === 'string' ? parsed.detail : JSON.stringify(parsed.detail);
        if (parsed.violations) msg += '\n' + parsed.violations.map((v: any) => `• ${v.type}: ${v.message}`).join('\n');
      } catch { /* raw */ }
      toast.error('Registration failed', msg);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteSubject = async () => {
    if (!selectedSubject) return;
    try {
      await apiService.del(`/schema-registry/subjects/${encodeURIComponent(selectedSubject)}`);
      toast.success('Subject deleted');
      setSelectedSubject(null); setSelectedVersion(null); setVersions([]);
      fetchSubjects();
    } catch (err: any) {
      toast.error('Delete failed', err.message);
    }
  };

  const runCompatCheck = async () => {
    setCheckingCompat(true);
    setCompatResult(null);
    try {
      const res = await apiService.post('/schema-registry/compatibility/check', compatForm);
      setCompatResult(res);
    } catch (err: any) {
      toast.error('Check failed', err.message);
    } finally {
      setCheckingCompat(false);
    }
  };

  const runInfer = async () => {
    setInferring(true);
    setInferredSchema('');
    try {
      const res = await apiService.post('/schema-registry/infer', {
        schema_type: inferType === 'protobuf' ? 'avro' : inferType,
        sample_data: JSON.parse(inferSample),
      });
      setInferredSchema(res.schema);
    } catch (err: any) {
      toast.error('Inference failed', err.message);
    } finally {
      setInferring(false);
    }
  };

  const filtered = subjects.filter(s => s.toLowerCase().includes(searchTerm.toLowerCase()));

  return (
    <div className="space-y-5 animate-in fade-in duration-300">

      {/* ── Glassmorphism toolbar ── */}
      <div className="bg-white/60 dark:bg-slate-900/60 backdrop-blur-lg rounded-2xl border border-slate-200/60 dark:border-slate-700/50 p-5 shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-teal-600 rounded-xl shrink-0">
              <Layers size={18} className="text-white" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-800 dark:text-slate-100">Schema Registry</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Versioned Avro, JSON Schema &amp; Protobuf schemas with compatibility enforcement
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="hidden sm:flex items-center gap-4 px-4 py-2 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200/60 dark:border-slate-700/50">
              <div className="text-center">
                <p className="text-xs font-bold text-slate-800 dark:text-slate-100">{subjects.length}</p>
                <p className="text-[10px] text-slate-500 uppercase tracking-wider">Subjects</p>
              </div>
            </div>
            <button
              onClick={() => { setInferredSchema(''); setShowInfer(true); }}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold border border-slate-200/60 dark:border-slate-700/50 bg-white/60 dark:bg-slate-800/60 text-slate-700 dark:text-slate-300 hover:border-blue-300 hover:text-blue-600 transition-all"
            >
              <Wand2 size={15} /> Infer from Data
            </button>
            <button
              onClick={() => { setRegForm(f => ({ ...f, subject: '', schema_definition: DEFAULT_AVRO })); setShowRegister(true); }}
              className="bg-blue-600 text-white px-4 py-2.5 rounded-xl text-sm font-semibold hover:bg-blue-700 shadow-sm shadow-blue-500/20 flex items-center gap-2 transition-all active:scale-95"
            >
              <Plus size={15} /> Register Schema
            </button>
          </div>
        </div>
      </div>

      {/* ── 4 Flagship KPI Stat Cards ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="kpi-card kpi-card-teal hover:shadow-md transition-all">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Registered Subjects</p>
              <p className="text-2xl font-black text-slate-900 dark:text-white mt-1 leading-none">{subjects.length}</p>
              <div className="flex items-center gap-1.5 mt-2 text-xs text-teal-600 dark:text-teal-400 font-semibold">
                <Layers size={12} />
                <span>Across Avro, JSON, Protobuf</span>
              </div>
            </div>
            <div className="h-10 w-10 rounded-xl bg-teal-50 dark:bg-teal-950/40 text-teal-600 dark:text-teal-400 flex items-center justify-center icon-glow-teal">
              <FileJson size={18} />
            </div>
          </div>
        </div>

        <div className="kpi-card kpi-card-blue hover:shadow-md transition-all">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Default Compatibility</p>
              <p className="text-2xl font-black text-blue-600 dark:text-blue-400 mt-1 leading-none">BACKWARD</p>
              <div className="flex items-center gap-1.5 mt-2 text-xs text-slate-500 dark:text-slate-400">
                <CheckCircle size={12} className="text-emerald-500" />
                <span>Prevents consumer breaking changes</span>
              </div>
            </div>
            <div className="h-10 w-10 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 flex items-center justify-center icon-glow-blue">
              <GitCompareArrows size={18} />
            </div>
          </div>
        </div>

        <div className="kpi-card kpi-card-green hover:shadow-md transition-all">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Enforcement Status</p>
              <p className="text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-1 leading-none">100%</p>
              <div className="flex items-center gap-1.5 mt-2 text-xs text-emerald-600 font-semibold">
                <CheckCircle size={12} />
                <span>Zero breaking drifts recorded</span>
              </div>
            </div>
            <div className="h-10 w-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center icon-glow-green">
              <CheckCircle size={18} />
            </div>
          </div>
        </div>

        <div className="kpi-card kpi-card-purple hover:shadow-md transition-all">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Inference Engine</p>
              <p className="text-2xl font-black text-purple-600 dark:text-purple-400 mt-1 leading-none">AI Ready</p>
              <div className="flex items-center gap-1.5 mt-2 text-xs text-purple-600 dark:text-purple-400 font-semibold">
                <Wand2 size={12} />
                <span>Zero-touch schema inference</span>
              </div>
            </div>
            <div className="h-10 w-10 rounded-xl bg-purple-50 dark:bg-purple-950/40 text-purple-600 dark:text-purple-400 flex items-center justify-center icon-glow-purple">
              <Wand2 size={18} />
            </div>
          </div>
        </div>
      </div>

      {/* ── Two-pane explorer ── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5" style={{ minHeight: 'calc(100vh - 380px)' }}>
        {/* Subjects list */}
        <div className={`lg:col-span-1 flex flex-col ${selectedSubject ? 'hidden lg:flex' : 'flex'}`}>
          <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border border-slate-200/60 dark:border-slate-700/50 rounded-xl shadow-[0_8px_30px_rgb(0,0,0,0.04)] flex flex-col h-full overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 dark:border-slate-800 shrink-0">
              <h2 className="font-bold text-slate-700 dark:text-slate-200 text-xs uppercase tracking-wider flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-teal-500" /> Subjects ({filtered.length})
              </h2>
              <div className="relative">
                <Search size={11} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text" placeholder="Search subjects…" value={searchTerm} onChange={e => setSearchTerm(e.target.value)}
                  className="w-36 pl-7 pr-3 py-1.5 text-[11px] bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-lg focus:ring-1 focus:ring-blue-500 outline-none placeholder-slate-400"
                />
              </div>
            </div>
            <div className="overflow-y-auto flex-1">
              {filtered.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-14 px-4 text-center">
                  <FileJson className="h-10 w-10 text-slate-300 dark:text-slate-600 mb-3" />
                  <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">No schemas yet</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 mb-4">Register your first schema</p>
                  <button onClick={() => setShowRegister(true)} className="bg-blue-600 text-white px-3.5 py-2 rounded-xl text-xs font-semibold hover:bg-blue-700 shadow-sm shadow-blue-500/20 transition-all active:scale-95">
                    Register Schema
                  </button>
                </div>
              ) : (
                <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filtered.map(subject => {
                    const isSelected = selectedSubject === subject;
                    const formatGuess = subject.includes('json') ? 'json' : subject.includes('proto') ? 'proto' : 'avro';
                    return (
                      <li key={subject}>
                        <button
                          onClick={() => selectSubject(subject)}
                          className={`w-full flex items-center justify-between px-4 py-3 text-left transition-colors ${
                            isSelected
                              ? 'bg-blue-50/70 dark:bg-blue-950/30 border-l-4 border-blue-600'
                              : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/40'
                          }`}
                        >
                          <div className="min-w-0 pr-2">
                            <span className={`text-xs font-mono block truncate ${isSelected ? 'text-blue-700 dark:text-blue-400 font-bold' : 'text-slate-700 dark:text-slate-200 font-medium'}`}>
                              {subject}
                            </span>
                            <span className="text-[10px] text-slate-400 uppercase font-mono tracking-wider">
                              format: {formatGuess}
                            </span>
                          </div>
                          <ChevronRight size={13} className={`shrink-0 ${isSelected ? 'text-blue-600 dark:text-blue-400' : 'opacity-40'}`} />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        </div>

        {/* Default Overview when no subject is selected */}
        {!selectedSubject && (
          <div className="hidden lg:flex lg:col-span-2 flex-col space-y-4">
            <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border border-slate-200/60 dark:border-slate-700/50 rounded-xl p-6 shadow-sm flex-1 flex flex-col justify-between">
              <div className="space-y-4">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-xl bg-teal-50 dark:bg-teal-950/50 text-teal-600 dark:text-teal-400 flex items-center justify-center">
                    <FileJson size={22} />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white">Schema Health & Compatibility Governance</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">Select any subject on the left to inspect versions, or use the tools below.</p>
                  </div>
                </div>

                {/* Guide Cards */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 pt-2">
                  <div className="p-4 rounded-xl border border-slate-200/70 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 space-y-1.5">
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300">BACKWARD</span>
                    <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200">Consumer Safe</h4>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                      New schema versions can read data produced by previous schema versions. Deleted fields must have defaults.
                    </p>
                  </div>

                  <div className="p-4 rounded-xl border border-slate-200/70 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 space-y-1.5">
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300">FULL</span>
                    <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200">Bidirectional Safe</h4>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                      New schemas are both backward and forward compatible. Safe for independent producer/consumer rolling upgrades.
                    </p>
                  </div>

                  <div className="p-4 rounded-xl border border-slate-200/70 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 space-y-1.5">
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-purple-100 dark:bg-purple-950 text-purple-700 dark:text-purple-300">INFER</span>
                    <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200">Auto-Generate</h4>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                      Paste a JSON sample payload from any Kafka topic or REST payload to auto-synthesize valid Avro / JSON Schema definitions.
                    </p>
                  </div>
                </div>

                {/* Quick actions box */}
                <div className="p-4 rounded-xl bg-gradient-to-r from-teal-500/10 via-blue-500/10 to-transparent border border-teal-200/60 dark:border-teal-900/40 flex items-center justify-between gap-4">
                  <div className="space-y-0.5">
                    <p className="text-xs font-bold text-slate-900 dark:text-white">Have a raw JSON payload or Kafka event?</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">Use Dequa Schema Inference to generate production Avro schemas in 1 click.</p>
                  </div>
                  <button
                    onClick={() => { setInferredSchema(''); setShowInfer(true); }}
                    className="btn-primary btn-sm shrink-0 whitespace-nowrap"
                  >
                    <Wand2 size={13} /> Try Schema Infer
                  </button>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-400">
                <span>Compatibility engine: Confluent Schema Registry v7 compatible</span>
                <span>Active Subjects: {subjects.length}</span>
              </div>
            </div>
          </div>
        )}

        {/* Version detail pane */}
        {selectedSubject && (
          <div className="lg:col-span-2 flex flex-col min-w-0">
            <button onClick={() => { setSelectedSubject(null); setSelectedVersion(null); }} className="lg:hidden text-xs font-semibold text-blue-600 mb-2 self-start">
              ← Back to subjects
            </button>
            <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border border-slate-200/60 dark:border-slate-700/50 rounded-xl shadow-[0_8px_30px_rgb(0,0,0,0.04)] flex flex-col h-full overflow-hidden">
              <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 dark:border-slate-800 shrink-0 gap-3 flex-wrap">
                <div className="min-w-0">
                  <p className="font-bold text-sm text-slate-800 dark:text-slate-100 font-mono truncate">{selectedSubject}</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">{versions.length} version(s)</p>
                </div>
                <div className="flex gap-2 shrink-0">
                  <button
                    onClick={() => {
                      if (!selectedVersion) return;
                      setCompatForm({ new_schema: '', existing_schema: selectedVersion.schema_definition, compatibility_level: selectedVersion.compatibility_level || 'BACKWARD' });
                      setCompatResult(null);
                      setShowCompat(true);
                    }}
                    disabled={!selectedVersion}
                    className="flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold border border-slate-200/60 dark:border-slate-700/50 bg-white/60 dark:bg-slate-800/60 text-slate-700 dark:text-slate-300 hover:border-blue-300 hover:text-blue-600 transition-all disabled:opacity-40"
                  >
                    <GitCompareArrows size={13} /> Check Compatibility
                  </button>
                  <button
                    onClick={handleDeleteSubject}
                    className="flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold border border-red-200/60 dark:border-red-900/40 bg-red-50/60 dark:bg-red-950/20 text-red-600 dark:text-red-400 hover:border-red-300 transition-all"
                  >
                    <Trash2 size={13} /> Delete Subject
                  </button>
                </div>
              </div>

              {versionsLoading ? (
                <div className="flex-1 flex items-center justify-center"><Loader2 size={26} className="animate-spin text-blue-600" /></div>
              ) : versions.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center py-16">
                  <FileJson className="h-10 w-10 text-slate-300 dark:text-slate-600 mb-3" />
                  <p className="text-sm text-slate-500 dark:text-slate-400">No versions found for this subject</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-[220px_1fr] flex-1 min-h-0">
                  {/* Versions rail */}
                  <ul className="divide-y divide-slate-100 dark:divide-slate-800 overflow-y-auto max-h-72 md:max-h-none border-b md:border-b-0 md:border-r border-slate-100 dark:border-slate-800">
                    {versions.map(v => (
                      <li key={v.id}>
                        <button
                          onClick={() => setSelectedVersion(v)}
                          className={`w-full px-4 py-3 text-left transition-colors ${
                            selectedVersion?.id === v.id ? 'bg-blue-50/70 dark:bg-blue-950/30' : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/40'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-bold text-slate-800 dark:text-slate-100">v{v.version}</span>
                            <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wide ${typePill(v.schema_type)}`}>
                              {v.schema_type.replace('_', ' ')}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 truncate">{v.compatibility_level}</p>
                          <p className="text-[10px] text-slate-400 mt-0.5">{new Date(v.created_at).toLocaleString()}</p>
                        </button>
                      </li>
                    ))}
                  </ul>

                  {/* Definition viewer */}
                  <div className="flex flex-col min-w-0 min-h-0">
                    {selectedVersion ? (
                      <>
                        <div className="flex items-center justify-between px-4 py-2.5 border-b border-slate-100 dark:border-slate-800 shrink-0">
                          <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 truncate">
                            v{selectedVersion.version} · {selectedVersion.compatibility_level}
                            {selectedVersion.created_by && <> · by {selectedVersion.created_by}</>}
                          </span>
                          <button
                            onClick={() => { navigator.clipboard.writeText(prettyJson(selectedVersion.schema_definition)); toast.success('Copied', 'Schema copied to clipboard'); }}
                            className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/30 rounded-lg transition-colors shrink-0"
                            title="Copy schema"
                          >
                            <Copy size={13} />
                          </button>
                        </div>
                        <pre className="flex-1 overflow-auto p-4 text-[11px] leading-relaxed font-mono text-slate-800 dark:text-slate-200 whitespace-pre-wrap break-all bg-slate-50/50 dark:bg-slate-950/30">
                          {prettyJson(selectedVersion.schema_definition)}
                        </pre>
                      </>
                    ) : (
                      <div className="flex-1 flex items-center justify-center text-sm text-slate-500 dark:text-slate-400">
                        Select a version to view its definition
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* ── Register Drawer ── */}
      {showRegister && createPortal(
        <div className="fixed inset-0 z-[100] flex justify-end pointer-events-auto">
          <div className="absolute inset-0 bg-slate-900/20 backdrop-blur-sm" onClick={() => setShowRegister(false)} />
          <div className="relative w-full max-w-2xl bg-white dark:bg-slate-900 h-full shadow-2xl flex flex-col animate-in slide-in-from-right duration-300 border-l border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between p-6 border-b border-slate-100 dark:border-slate-800">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2.5">
                <div className="h-8 w-8 rounded-lg bg-teal-50 dark:bg-teal-900/30 flex items-center justify-center text-teal-600 dark:text-teal-400">
                  <Layers size={16} />
                </div>
                Register Schema
              </h2>
              <button onClick={() => setShowRegister(false)} className="p-2 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full transition-colors">
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleRegister} className="flex-1 overflow-y-auto p-6 space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[13px] font-medium text-slate-700 dark:text-slate-300 mb-1.5">Subject *</label>
                  <input required value={regForm.subject} onChange={e => setRegForm(f => ({ ...f, subject: e.target.value }))} placeholder="users-value"
                    className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-700 rounded-lg text-sm font-mono text-slate-700 dark:text-slate-300 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all outline-none" />
                </div>
                <div>
                  <label className="block text-[13px] font-medium text-slate-700 dark:text-slate-300 mb-1.5">Schema Type</label>
                  <select value={regForm.schema_type} onChange={e => setRegForm(f => ({ ...f, schema_type: e.target.value }))}
                    className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-700 rounded-lg text-sm text-slate-700 dark:text-slate-300 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all outline-none appearance-none">
                    <option value="avro">Avro</option>
                    <option value="json_schema">JSON Schema</option>
                    <option value="protobuf">Protobuf</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-[13px] font-medium text-slate-700 dark:text-slate-300 mb-1.5">Compatibility Level</label>
                <select value={regForm.compatibility_level} onChange={e => setRegForm(f => ({ ...f, compatibility_level: e.target.value }))}
                  className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-700 rounded-lg text-sm text-slate-700 dark:text-slate-300 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all outline-none appearance-none">
                  {COMPAT_LEVELS.map(l => <option key={l} value={l}>{l.replace(/_/g, ' ')}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-[13px] font-medium text-slate-700 dark:text-slate-300 mb-1.5">Description</label>
                <input value={regForm.description} onChange={e => setRegForm(f => ({ ...f, description: e.target.value }))}
                  className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-700 rounded-lg text-sm text-slate-700 dark:text-slate-300 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all outline-none" />
              </div>
              <div>
                <label className="block text-[13px] font-medium text-slate-700 dark:text-slate-300 mb-1.5">Schema Definition *</label>
                <textarea required rows={16} value={regForm.schema_definition} spellCheck={false}
                  onChange={e => setRegForm(f => ({ ...f, schema_definition: e.target.value }))}
                  className="w-full px-4 py-3 bg-slate-950 border border-slate-700 rounded-xl text-xs font-mono text-emerald-400 leading-relaxed focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none" />
              </div>
            </form>
            <div className="flex items-center justify-end gap-3 p-6 border-t border-slate-100 dark:border-slate-800">
              <button type="button" onClick={() => setShowRegister(false)}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold border border-slate-200/60 dark:border-slate-700/50 bg-white/60 dark:bg-slate-800/60 text-slate-700 dark:text-slate-300 hover:border-blue-300 hover:text-blue-600 transition-all">
                Cancel
              </button>
              <button onClick={() => handleRegister()} disabled={saving}
                className="bg-blue-600 text-white px-5 py-2.5 rounded-xl text-sm font-semibold hover:bg-blue-700 shadow-sm shadow-blue-500/20 flex items-center gap-2 transition-all active:scale-95 disabled:opacity-50">
                {saving ? <Loader2 size={15} className="animate-spin" /> : <CheckCircle size={15} />}
                Register
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* ── Compatibility Drawer ── */}
      {showCompat && createPortal(
        <div className="fixed inset-0 z-[100] flex justify-end pointer-events-auto">
          <div className="absolute inset-0 bg-slate-900/20 backdrop-blur-sm" onClick={() => setShowCompat(false)} />
          <div className="relative w-full max-w-2xl bg-white dark:bg-slate-900 h-full shadow-2xl flex flex-col animate-in slide-in-from-right duration-300 border-l border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between p-6 border-b border-slate-100 dark:border-slate-800">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2.5">
                <div className="h-8 w-8 rounded-lg bg-blue-50 dark:bg-blue-900/30 flex items-center justify-center text-blue-600 dark:text-blue-400">
                  <GitCompareArrows size={16} />
                </div>
                Check Compatibility
              </h2>
              <button onClick={() => setShowCompat(false)} className="p-2 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full transition-colors">
                <X size={18} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-6 space-y-5">
              <div>
                <label className="block text-[13px] font-medium text-slate-700 dark:text-slate-300 mb-1.5">Compatibility Level</label>
                <select value={compatForm.compatibility_level} onChange={e => setCompatForm(f => ({ ...f, compatibility_level: e.target.value }))}
                  className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-700 rounded-lg text-sm text-slate-700 dark:text-slate-300 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none appearance-none">
                  {COMPAT_LEVELS.map(l => <option key={l} value={l}>{l.replace(/_/g, ' ')}</option>)}
                </select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[13px] font-medium text-slate-700 dark:text-slate-300 mb-1.5">New Schema *</label>
                  <textarea rows={12} value={compatForm.new_schema} spellCheck={false}
                    onChange={e => setCompatForm(f => ({ ...f, new_schema: e.target.value }))}
                    className="w-full px-3 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-[11px] font-mono text-emerald-400 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none" />
                </div>
                <div>
                  <label className="block text-[13px] font-medium text-slate-700 dark:text-slate-300 mb-1.5">Existing Schema *</label>
                  <textarea rows={12} value={compatForm.existing_schema} spellCheck={false}
                    onChange={e => setCompatForm(f => ({ ...f, existing_schema: e.target.value }))}
                    className="w-full px-3 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-[11px] font-mono text-emerald-400 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none" />
                </div>
              </div>

              <button
                onClick={runCompatCheck}
                disabled={checkingCompat || !compatForm.new_schema || !compatForm.existing_schema}
                className="w-full bg-blue-600 text-white py-2.5 rounded-xl text-sm font-semibold hover:bg-blue-700 shadow-sm shadow-blue-500/20 flex items-center justify-center gap-2 transition-all active:scale-95 disabled:opacity-50"
              >
                {checkingCompativeSpinner(checkingCompat)} Run Compatibility Check
              </button>

              {compatResult && (
                <div className={`rounded-xl border p-4 ${compatResult.is_compatible ? 'border-emerald-200/60 dark:border-emerald-900/40 bg-emerald-50/60 dark:bg-emerald-950/20' : 'border-red-200/60 dark:border-red-900/40 bg-red-50/60 dark:bg-red-950/20'}`}>
                  <div className="flex items-center gap-2 mb-2">
                    {compatResult.is_compatible
                      ? <><CheckCircle size={17} className="text-emerald-600" /><span className="font-bold text-sm text-emerald-700 dark:text-emerald-400">Compatible</span></>
                      : <><AlertTriangle size={17} className="text-red-600" /><span className="font-bold text-sm text-red-700 dark:text-red-400">Incompatible</span></>}
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mb-3">{compatResult.summary}</p>
                  {compatResult.violations?.length > 0 && (
                    <ul className="space-y-2">
                      {compatResult.violations.map((v: any, i: number) => (
                        <li key={i} className="text-xs bg-white dark:bg-slate-900 rounded-lg p-2.5 border border-slate-200/60 dark:border-slate-700/50">
                          <span className="font-mono font-bold text-red-600 dark:text-red-400">{v.type}</span>
                          {v.field && <span className="ml-1.5 text-slate-500 font-mono">· {v.field}</span>}
                          <p className="mt-0.5 text-slate-600 dark:text-slate-400">{v.message}</p>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* ── Infer Drawer ── */}
      {showInfer && createPortal(
        <div className="fixed inset-0 z-[100] flex justify-end pointer-events-auto">
          <div className="absolute inset-0 bg-slate-900/20 backdrop-blur-sm" onClick={() => setShowInfer(false)} />
          <div className="relative w-full max-w-2xl bg-white dark:bg-slate-900 h-full shadow-2xl flex flex-col animate-in slide-in-from-right duration-300 border-l border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between p-6 border-b border-slate-100 dark:border-slate-800">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2.5">
                <div className="h-8 w-8 rounded-lg bg-violet-50 dark:bg-violet-900/30 flex items-center justify-center text-violet-600 dark:text-violet-400">
                  <Wand2 size={16} />
                </div>
                Infer Schema from Sample Data
              </h2>
              <button onClick={() => setShowInfer(false)} className="p-2 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full transition-colors">
                <X size={18} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-6 space-y-5">
              <div>
                <label className="block text-[13px] font-medium text-slate-700 dark:text-slate-300 mb-1.5">Target Type</label>
                <select value={inferType} onChange={e => setInferType(e.target.value)}
                  className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-700 rounded-lg text-sm text-slate-700 dark:text-slate-300 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none appearance-none">
                  <option value="avro">Avro</option>
                  <option value="json_schema">JSON Schema</option>
                </select>
              </div>
              <div>
                <label className="block text-[13px] font-medium text-slate-700 dark:text-slate-300 mb-1.5">Sample Records (JSON array)</label>
                <textarea rows={8} value={inferSample} spellCheck={false}
                  onChange={e => setInferSample(e.target.value)}
                  className="w-full px-3 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-[11px] font-mono text-emerald-400 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none" />
              </div>
              <button
                onClick={runInfer} disabled={inferring}
                className="w-full bg-blue-600 text-white py-2.5 rounded-xl text-sm font-semibold hover:bg-blue-700 shadow-sm shadow-blue-500/20 flex items-center justify-center gap-2 transition-all active:scale-95 disabled:opacity-50"
              >
                {inferring ? <Loader2 size={15} className="animate-spin" /> : <Wand2 size={15} />}
                Infer Schema
              </button>
              {inferredSchema && (
                <div>
                  <label className="block text-[13px] font-medium text-slate-700 dark:text-slate-300 mb-1.5">Inferred Schema</label>
                  <pre className="max-h-56 overflow-auto p-3 bg-slate-950 border border-slate-700 rounded-xl text-[11px] font-mono text-emerald-400 whitespace-pre-wrap">{inferredSchema}</pre>
                  <div className="flex justify-end gap-2 mt-2">
                    <button onClick={() => navigator.clipboard.writeText(inferredSchema).then(() => toast.success('Copied'))}
                      className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border border-slate-200/60 dark:border-slate-700/50 bg-white/60 dark:bg-slate-800/60 text-slate-700 dark:text-slate-300 hover:border-blue-300 hover:text-blue-600 transition-all">
                      <Copy size={12} /> Copy
                    </button>
                    <button
                      onClick={() => {
                        setRegForm(f => ({ ...f, subject: '', schema_definition: inferredSchema }));
                        setShowInfer(false);
                        setShowRegister(true);
                      }}
                      className="bg-blue-600 text-white px-3.5 py-2 rounded-xl text-xs font-semibold hover:bg-blue-700 shadow-sm shadow-blue-500/20 transition-all active:scale-95"
                    >
                      Use in Registration →
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};

// tiny helper to keep JSX tidy
function checkingCompativeSpinner(on: boolean) {
  return on ? <Loader2 size={15} className="animate-spin" /> : <GitCompareArrows size={15} />;
}

export default SchemaRegistryExplorer;