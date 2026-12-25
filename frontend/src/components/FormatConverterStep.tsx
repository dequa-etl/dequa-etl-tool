/**
 * Phase 8 — Format Converter Step (F1–F14)
 *
 * Renders as Step 5 in PipelineWizard. For every mapped column pair the user
 * can configure per-column normalization rules that the backend applies before
 * comparison so that semantically-identical values in different formats are no
 * longer flagged as mismatches.
 */
import React, { useState } from 'react';
import {
  Calendar, Hash, Type, Regex, ChevronDown, ChevronUp,
  Save, BookOpen, Trash2, Info, Zap} from 'lucide-react';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface ColumnFormatRule {
  // F1 — date format
  date_format_src?: string;
  date_format_tgt?: string;
  // F2 — timezone
  tz_source?: string;
  tz_target?: string;
  // F3 — date-only comparison
  date_only?: boolean;
  // F4 — decimal separator
  decimal_separator?: 'period' | 'comma' | '';
  // F5 — numeric tolerance
  numeric_tolerance?: number | '';
  // F6 — currency strip
  currency_strip?: boolean;
  // F7 — case-insensitive
  case_insensitive?: boolean;
  // F8 — whitespace
  trim_whitespace?: boolean;
  collapse_whitespace?: boolean;
  // F9 — null synonyms
  null_synonyms?: string[];
  // F10 — regex normalization
  regex_find?: string;
  regex_replace?: string;
  // F12 — custom SQL expression (informational label; backend uses it via type_coerce)
  custom_expr?: string;
  // F13 — type coercion
  type_coerce?: boolean;
  // UI override — forces the rule panel to show date/numeric/text sections
  // regardless of what inferColType() infers from the column name.
  forced_type?: 'date' | 'numeric' | 'text';
}

export interface FormatConfig {
  columns: Record<string, ColumnFormatRule>;
  global: { null_synonyms?: string[] };
}

export interface FormatProfile {
  id: number;
  name: string;
  description?: string;
  config: FormatConfig;
}

interface Props {
  mappings: { source: string; target: string; isKey: boolean }[];
  formatConfig: FormatConfig;
  onChange: (cfg: FormatConfig) => void;
  formatProfiles: FormatProfile[];
  onSaveProfile: (name: string, description: string) => void;
  onDeleteProfile: (id: number) => void;
  onApplyProfile: (profile: FormatProfile) => void;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const DATE_PRESETS = [
  { label: 'YYYY-MM-DD', value: '%Y-%m-%d' },
  { label: 'MM/DD/YYYY', value: '%m/%d/%Y' },
  { label: 'DD/MM/YYYY', value: '%d/%m/%Y' },
  { label: 'DD-MM-YYYY', value: '%d-%m-%Y' },
  { label: 'MM-DD-YYYY', value: '%m-%d-%Y' },
  { label: 'YYYY/MM/DD', value: '%Y/%m/%d' },
  { label: 'DD.MM.YYYY', value: '%d.%m.%Y' },
  { label: 'YYYYMMDD',   value: '%Y%m%d' },
  { label: 'ISO 8601 datetime', value: '%Y-%m-%dT%H:%M:%S' },
];

const TZ_PRESETS = [
  'UTC', 'US/Eastern', 'US/Central', 'US/Mountain', 'US/Pacific',
  'Europe/London', 'Europe/Paris', 'Europe/Berlin', 'Europe/Moscow',
  'Asia/Kolkata', 'Asia/Tokyo', 'Asia/Shanghai', 'Australia/Sydney',
];

const labelCls = 'block text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1';
const inputCls = 'w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-1.5 text-xs text-slate-700 dark:text-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500/40';
const selectCls = inputCls + ' cursor-pointer';
const toggleBase = 'relative inline-flex h-5 w-9 items-center rounded-full transition-colors cursor-pointer';

const Toggle: React.FC<{ checked: boolean; onChange: (v: boolean) => void }> = ({ checked, onChange }) => (
  <button
    type="button"
    onClick={() => onChange(!checked)}
    className={`${toggleBase} ${checked ? 'bg-blue-600' : 'bg-slate-300 dark:bg-slate-600'}`}
  >
    <span className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${checked ? 'translate-x-4' : 'translate-x-1'}`} />
  </button>
);

function inferColType(col: string): 'date' | 'numeric' | 'text' {
  const lower = col.toLowerCase();
  if (/date|time|ts|created|updated|_at$|_dt$/.test(lower)) return 'date';
  if (/amount|price|total|qty|quantity|count|sum|avg|rate|percent|balance|cost|revenue|tax|fee/.test(lower)) return 'numeric';
  return 'text';
}

// ---------------------------------------------------------------------------
// Single-column accordion row
// ---------------------------------------------------------------------------

const ColumnRuleRow: React.FC<{
  col: string;
  targetCol: string;
  rule: ColumnFormatRule;
  onChange: (r: ColumnFormatRule) => void;
  onClear: () => void;
}> = ({ col, targetCol, rule, onChange, onClear }) => {
  const [open, setOpen] = useState(false);
  const colType: 'date' | 'numeric' | 'text' = rule.forced_type ?? inferColType(col);
  const hasRules = Object.values(rule).some(v =>
    v !== undefined && v !== '' && v !== false && !(Array.isArray(v) && v.length === 0)
  );

  const set = (key: keyof ColumnFormatRule, value: any) =>
    onChange({ ...rule, [key]: value });

  const nullSynsStr = (rule.null_synonyms || []).join(', ');

  const typeColor = {
    date: 'text-amber-600 bg-amber-50 border-amber-200 dark:bg-amber-950/30 dark:text-amber-400 dark:border-amber-900/50',
    numeric: 'text-indigo-600 bg-indigo-50 border-indigo-200 dark:bg-indigo-950/30 dark:text-indigo-400 dark:border-indigo-900/50',
    text: 'text-slate-600 bg-slate-100 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700',
  }[colType];

  const typeIcon = {
    date: <Calendar size={11} />,
    numeric: <Hash size={11} />,
    text: <Type size={11} />,
  }[colType];

  return (
    <div className={`border rounded-xl overflow-hidden transition-all ${hasRules ? 'border-blue-300 dark:border-blue-700' : 'border-slate-200 dark:border-slate-700'}`}>
      {/* Header row */}
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center justify-between px-4 py-3 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors text-left"
      >
        <div className="flex items-center gap-3">
          <span className={`flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold border uppercase tracking-wider ${typeColor}`}>
            {typeIcon}
            {colType}
          </span>
          <span className="font-mono text-sm font-semibold text-slate-700 dark:text-slate-300">{col}</span>
          {col !== targetCol && (
            <span className="text-xs text-slate-400">→ <span className="font-mono text-slate-500 dark:text-slate-400">{targetCol}</span></span>
          )}
          {hasRules && (
            <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400">
              Rules active
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          {/* F0 — type override: show rules for the chosen type regardless of inferred type */}
          <select
            className="text-[10px] font-semibold px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-500 dark:text-slate-400 cursor-pointer focus:outline-none focus:ring-1 focus:ring-blue-400"
            value={rule.forced_type ?? ''}
            title="Override auto-detected column type to show the right rules"
            onClick={e => e.stopPropagation()}
            onChange={e => {
              e.stopPropagation();
              onChange({ ...rule, forced_type: (e.target.value || undefined) as any });
            }}
          >
            <option value="">Auto-detect ({inferColType(col)})</option>
            <option value="date">Treat as Date</option>
            <option value="numeric">Treat as Numeric</option>
            <option value="text">Treat as Text</option>
          </select>
          {hasRules && (
            <button
              type="button"
              onClick={e => { e.stopPropagation(); onClear(); }}
              className="p-1 text-slate-400 hover:text-red-500 transition-colors"
              title="Clear all rules for this column"
            >
              <Trash2 size={13} />
            </button>
          )}
          {open ? <ChevronUp size={16} className="text-slate-400" /> : <ChevronDown size={16} className="text-slate-400" />}
        </div>
      </button>

      {/* Rule panel */}
      {open && (
        <div className="px-4 py-4 bg-slate-50 dark:bg-slate-900/60 border-t border-slate-100 dark:border-slate-800 space-y-4">
          {/* ── DATE RULES ── */}
          {(colType === 'date' || rule.date_format_src || rule.date_format_tgt || rule.date_only || rule.tz_source) && (
            <div className="space-y-3">
              <p className="text-[11px] font-bold text-amber-600 dark:text-amber-400 uppercase tracking-wider flex items-center gap-1.5">
                <Calendar size={12} /> Date &amp; Time
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className={labelCls}>Source date format (F1)</label>
                  <select
                    className={selectCls}
                    value={rule.date_format_src || ''}
                    onChange={e => set('date_format_src', e.target.value || undefined)}
                  >
                    <option value="">— no conversion —</option>
                    {DATE_PRESETS.map(p => (
                      <option key={p.value} value={p.value}>{p.label} ({p.value})</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={labelCls}>Target date format (F1)</label>
                  <select
                    className={selectCls}
                    value={rule.date_format_tgt || ''}
                    onChange={e => set('date_format_tgt', e.target.value || undefined)}
                  >
                    <option value="">— same as source —</option>
                    {DATE_PRESETS.map(p => (
                      <option key={p.value} value={p.value}>{p.label} ({p.value})</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={labelCls}>Source timezone (F2)</label>
                  <select className={selectCls} value={rule.tz_source || ''} onChange={e => set('tz_source', e.target.value || undefined)}>
                    <option value="">— no conversion —</option>
                    {TZ_PRESETS.map(tz => <option key={tz} value={tz}>{tz}</option>)}
                  </select>
                </div>
                <div>
                  <label className={labelCls}>Target timezone (F2)</label>
                  <select className={selectCls} value={rule.tz_target || 'UTC'} onChange={e => set('tz_target', e.target.value)}>
                    {TZ_PRESETS.map(tz => <option key={tz} value={tz}>{tz}</option>)}
                  </select>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <Toggle checked={!!rule.date_only} onChange={v => set('date_only', v || undefined)} />
                <span className="text-xs text-slate-600 dark:text-slate-400">
                  Date-only comparison — ignore time component (F3)
                </span>
              </div>
            </div>
          )}

          {/* ── NUMERIC RULES ── */}
          {(colType === 'numeric' || rule.decimal_separator || rule.currency_strip || rule.numeric_tolerance !== undefined) && (
            <div className="space-y-3">
              <p className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 uppercase tracking-wider flex items-center gap-1.5">
                <Hash size={12} /> Numeric
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className={labelCls}>Decimal separator (F4)</label>
                  <select
                    className={selectCls}
                    value={rule.decimal_separator || ''}
                    onChange={e => set('decimal_separator', e.target.value as any || undefined)}
                  >
                    <option value="">— auto-detect —</option>
                    <option value="period">Period · US format  1,234.56 → 1234.56</option>
                    <option value="comma">Comma · EU format  1.234,56 → 1234.56</option>
                  </select>
                </div>
                <div>
                  <label className={labelCls}>Tolerance (±) (F5)</label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    placeholder="e.g. 0.01"
                    className={inputCls}
                    value={rule.numeric_tolerance ?? ''}
                    onChange={e => set('numeric_tolerance', e.target.value === '' ? undefined : parseFloat(e.target.value))}
                  />
                  <p className="mt-1 text-[10px] text-slate-400">Values within ±tolerance are treated as equal</p>
                </div>
              </div>
              <div className="flex items-center gap-6">
                <div className="flex items-center gap-3">
                  <Toggle checked={!!rule.currency_strip} onChange={v => set('currency_strip', v || undefined)} />
                  <span className="text-xs text-slate-600 dark:text-slate-400">Strip currency symbols ($, €, £…) (F6)</span>
                </div>
                <div className="flex items-center gap-3">
                  <Toggle checked={!!rule.type_coerce} onChange={v => set('type_coerce', v || undefined)} />
                  <span className="text-xs text-slate-600 dark:text-slate-400">Type coerce  "123" == 123  (F13)</span>
                </div>
              </div>
            </div>
          )}

          {/* ── STRING RULES ── */}
          <div className="space-y-3">
            <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
              <Type size={12} /> String &amp; Value
            </p>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
              <div className="flex items-center gap-3">
                <Toggle checked={!!rule.case_insensitive} onChange={v => set('case_insensitive', v || undefined)} />
                <span className="text-xs text-slate-600 dark:text-slate-400">Case-insensitive  (F7)</span>
              </div>
              <div className="flex items-center gap-3">
                <Toggle checked={!!rule.trim_whitespace} onChange={v => set('trim_whitespace', v || undefined)} />
                <span className="text-xs text-slate-600 dark:text-slate-400">Trim whitespace  (F8)</span>
              </div>
              <div className="flex items-center gap-3">
                <Toggle checked={!!rule.collapse_whitespace} onChange={v => set('collapse_whitespace', v || undefined)} />
                <span className="text-xs text-slate-600 dark:text-slate-400">Collapse internal spaces  (F8)</span>
              </div>
            </div>

            {/* F9 — null synonyms */}
            <div>
              <label className={labelCls}>Null synonyms — comma-separated (F9)</label>
              <input
                type="text"
                placeholder='e.g.  N/A, null, NULL, None, -, n/a'
                className={inputCls}
                value={nullSynsStr}
                onChange={e => set(
                  'null_synonyms',
                  e.target.value ? e.target.value.split(',').map(s => s.trim()) : undefined
                )}
              />
              <p className="mt-1 text-[10px] text-slate-400">These string values will be treated as NULL before comparison</p>
            </div>

            {/* F10 — regex */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>Regex find pattern (F10)</label>
                <div className="relative">
                  <Regex size={12} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                  <input
                    type="text"
                    placeholder="e.g.  \D  (strip non-digits)"
                    className={inputCls + ' pl-7'}
                    value={rule.regex_find || ''}
                    onChange={e => set('regex_find', e.target.value || undefined)}
                  />
                </div>
              </div>
              <div>
                <label className={labelCls}>Replace with</label>
                <input
                  type="text"
                  placeholder="leave blank to delete matches"
                  className={inputCls}
                  value={rule.regex_replace ?? ''}
                  onChange={e => set('regex_replace', e.target.value)}
                />
              </div>
            </div>
          </div>

          {/* F12 — custom SQL expression (informational; stored in format_config) */}
          <div>
            <label className={labelCls}>
              Custom SQL/expression note (F12)
              <span className="ml-1 font-normal normal-case text-slate-400">— stored for reference</span>
            </label>
            <input
              type="text"
              placeholder="e.g.  UPPER(TRIM(customer_name))  or  CAST(src_col AS DECIMAL(10,2))"
              className={inputCls + ' font-mono'}
              value={rule.custom_expr || ''}
              onChange={e => set('custom_expr', e.target.value || undefined)}
            />
          </div>
        </div>
      )}
    </div>
  );
};

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export const FormatConverterStep: React.FC<Props> = ({
  mappings,
  formatConfig,
  onChange,
  formatProfiles,
  onSaveProfile,
  onDeleteProfile,
  onApplyProfile,
}) => {
  const [showProfilePanel, setShowProfilePanel] = useState(false);
  const [newProfileName, setNewProfileName] = useState('');
  const [newProfileDesc, setNewProfileDesc] = useState('');
  const [globalNullStr, setGlobalNullStr] = useState(
    (formatConfig.global?.null_synonyms || []).join(', ')
  );

  const compareColumns = mappings.filter(m => !m.isKey);

  const updateColumn = (col: string, rule: ColumnFormatRule) => {
    onChange({
      ...formatConfig,
      columns: { ...formatConfig.columns, [col]: rule },
    });
  };

  const clearColumn = (col: string) => {
    const cols = { ...formatConfig.columns };
    delete cols[col];
    onChange({ ...formatConfig, columns: cols });
  };

  const handleGlobalNullChange = (val: string) => {
    setGlobalNullStr(val);
    const syns = val ? val.split(',').map(s => s.trim()).filter(Boolean) : [];
    onChange({ ...formatConfig, global: { ...formatConfig.global, null_synonyms: syns.length ? syns : undefined } });
  };

  const activeCount = Object.keys(formatConfig.columns || {}).length;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2">
            <Zap size={16} className="text-blue-500" />
            Format Converter
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Normalize dates, decimals, currencies, strings, and nulls per column before comparison — fixes false mismatches from format differences.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {activeCount > 0 && (
            <span className="px-2.5 py-1 text-xs font-bold rounded-full bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400">
              {activeCount} column{activeCount !== 1 ? 's' : ''} configured
            </span>
          )}
          <button
            type="button"
            onClick={() => setShowProfilePanel(p => !p)}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
          >
            <BookOpen size={13} />
            Profiles ({formatProfiles.length})
          </button>
        </div>
      </div>

      {/* F14 — Profiles panel */}
      {showProfilePanel && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 space-y-4">
          <p className="text-xs font-bold text-slate-700 dark:text-slate-300">Format Preset Profiles (F14)</p>

          {/* Apply existing profile */}
          {formatProfiles.length > 0 ? (
            <div className="space-y-2">
              {formatProfiles.map(p => (
                <div key={p.id} className="flex items-center justify-between px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                  <div>
                    <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">{p.name}</p>
                    {p.description && <p className="text-[11px] text-slate-400">{p.description}</p>}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onApplyProfile(p)}
                      className="px-2.5 py-1 text-[11px] font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700 transition-colors"
                    >
                      Apply
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteProfile(p.id)}
                      className="p-1 text-slate-400 hover:text-red-500 transition-colors"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-400 italic">No saved profiles yet.</p>
          )}

          {/* Save current config as a new profile */}
          <div className="border-t border-slate-200 dark:border-slate-700 pt-3 space-y-2">
            <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Save current rules as profile</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                placeholder="Profile name (e.g. European locale)"
                className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-1.5 text-xs text-slate-700 dark:text-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                value={newProfileName}
                onChange={e => setNewProfileName(e.target.value)}
              />
              <input
                type="text"
                placeholder="Description (optional)"
                className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-1.5 text-xs text-slate-700 dark:text-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                value={newProfileDesc}
                onChange={e => setNewProfileDesc(e.target.value)}
              />
            </div>
            <button
              type="button"
              disabled={!newProfileName.trim()}
              onClick={() => {
                onSaveProfile(newProfileName.trim(), newProfileDesc.trim());
                setNewProfileName('');
                setNewProfileDesc('');
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              <Save size={12} />
              Save Profile
            </button>
          </div>
        </div>
      )}

      {/* Global null synonyms */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4">
        <div className="flex items-center gap-2 mb-2">
          <Info size={13} className="text-slate-400" />
          <p className="text-xs font-semibold text-slate-600 dark:text-slate-400">Global null synonyms (F9) — applied to all columns</p>
        </div>
        <input
          type="text"
          placeholder='e.g.  N/A, null, NULL, None, -, n/a'
          className={inputCls}
          value={globalNullStr}
          onChange={e => handleGlobalNullChange(e.target.value)}
        />
        <p className="mt-1 text-[10px] text-slate-400">
          These strings will be treated as NULL globally. Column-level null_synonyms override this list for that column.
        </p>
      </div>

      {/* Per-column rules */}
      {compareColumns.length === 0 ? (
        <div className="py-12 text-center text-sm text-slate-400 bg-slate-50 dark:bg-slate-900/50 rounded-xl border border-dashed border-slate-200 dark:border-slate-800">
          No compare columns mapped yet. Configure column mappings in Step 4 first.
        </div>
      ) : (
        <div className="space-y-2">
          <div className="flex items-center justify-between mb-1">
            <p className="text-xs font-semibold text-slate-600 dark:text-slate-400">
              Per-column normalization — click a row to expand
            </p>
            {activeCount > 0 && (
              <button
                type="button"
                onClick={() => onChange({ columns: {}, global: formatConfig.global })}
                className="text-[11px] text-red-500 hover:text-red-600 font-semibold transition-colors"
              >
                Clear all column rules
              </button>
            )}
          </div>
          {compareColumns.map(m => (
            <ColumnRuleRow
              key={m.source}
              col={m.source}
              targetCol={m.target}
              rule={formatConfig.columns?.[m.source] || {}}
              onChange={rule => updateColumn(m.source, rule)}
              onClear={() => clearColumn(m.source)}
            />
          ))}
        </div>
      )}
    </div>
  );
};
