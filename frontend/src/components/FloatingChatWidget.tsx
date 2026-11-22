import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Bot, X, Send, Loader2, Zap, ChevronDown, Minimize2,
  Maximize2, Cpu, RotateCcw, ExternalLink, Sparkles} from 'lucide-react';
import { apiService } from '../services/api';

interface Message {
  role: 'user' | 'assistant';
  text: string;
  ts: number;
}

function getConfiguredProviders() {
  try {
    const raw = localStorage.getItem('dequa_llm_provider_configs');
    if (raw) {
      const configs: Record<string, { enabled: boolean; model: string }> = JSON.parse(raw);
      const labels: Record<string, string> = {
        ollama: 'Ollama', gemini: 'Gemini', openai: 'OpenAI',
        groq: 'Groq', mistral: 'Mistral', custom: 'Custom',
      };
      return Object.entries(configs)
        .filter(([, v]) => v.enabled)
        .map(([key, v]) => ({ key, label: labels[key] || key, model: v.model }));
    }
  } catch { /* ignore */ }
  return [
    { key: 'gemini', label: 'Gemini', model: 'gemini-2.5-flash' },
    { key: 'ollama', label: 'Ollama', model: 'mistral' },
  ];
}

const WELCOME: Message = {
  role: 'assistant',
  text: "Hi! I'm the Dequa AI Assistant. Ask me anything about your ETL pipelines, data quality issues, or validation rules. Enable Live Context to give me real-time visibility into your pipelines.",
  ts: Date.now(),
};

const renderInlineStyles = (inputText: string): React.ReactNode[] => {
  const parts = inputText.split(/\*\*([^*]+)\*\*/g);

  return parts.map((part, partIdx) => {
    const isBold = partIdx % 2 !== 0;
    const codeParts = part.split(/`([^`]+)`/g);

    const renderedCodeParts = codeParts.map((subPart, subIdx) => {
      const isCode = subIdx % 2 !== 0;
      if (isCode) {
        return (
          <code key={subIdx} className="px-1.5 py-0.5 mx-0.5 font-mono text-[10px] font-semibold bg-slate-100 dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 rounded border border-slate-200 dark:border-slate-700 select-all">
            {subPart}
          </code>
        );
      }
      return subPart;
    });

    if (isBold) {
      return (
        <strong key={partIdx} className="font-extrabold text-slate-900 dark:text-slate-100">
          {renderedCodeParts}
        </strong>
      );
    }

    return <span key={partIdx}>{renderedCodeParts}</span>;
  });
};

const MarkdownText: React.FC<{ text: string }> = ({ text }) => {
  if (!text) return null;

  const parts = text.split(/(```[\s\S]*?```)/g);

  return (
    <div className="space-y-2">
      {parts.map((part, index) => {
        if (part.startsWith('```') && part.endsWith('```')) {
          const lines = part.split('\n');
          const firstLine = lines[0].replace('```', '').trim();
          const language = firstLine || 'code';
          const codeContent = lines.slice(1, lines.length - 1).join('\n');
          return (
            <div key={index} className="my-2 rounded-lg overflow-hidden bg-slate-950 dark:bg-slate-900 border border-slate-800 dark:border-slate-700/60 font-mono text-[10px] text-slate-200">
              <div className="flex justify-between items-center px-3 py-1 bg-slate-900 dark:bg-slate-955 text-slate-400 text-[8px] uppercase tracking-wider select-none border-b border-slate-800">
                <span>{language}</span>
              </div>
              <pre className="p-2.5 overflow-x-auto leading-relaxed">
                <code>{codeContent}</code>
              </pre>
            </div>
          );
        } else {
          const lines = part.split('\n');
          const blocks: { type: 'table' | 'lines'; content: string[] }[] = [];
          const isTableLine = (l: string) => {
            const trimmed = l.trim();
            return trimmed.startsWith('|') && trimmed.endsWith('|');
          };

          let i = 0;
          while (i < lines.length) {
            if (isTableLine(lines[i])) {
              const tableLines: string[] = [];
              while (i < lines.length) {
                if (isTableLine(lines[i])) {
                  tableLines.push(lines[i]);
                  i++;
                } else if (lines[i].trim() === '') {
                  let nextTableLineIndex = -1;
                  for (let j = i + 1; j < lines.length; j++) {
                    if (lines[j].trim() !== '') {
                      if (isTableLine(lines[j])) {
                        nextTableLineIndex = j;
                      }
                      break;
                    }
                  }
                  if (nextTableLineIndex !== -1) {
                    i++;
                  } else {
                    break;
                  }
                } else {
                  break;
                }
              }
              blocks.push({ type: 'table', content: tableLines });
            } else {
              blocks.push({ type: 'lines', content: [lines[i]] });
              i++;
            }
          }

          const parseTableCells = (row: string): string[] =>
            row.split('|').slice(1, -1).map(cell => cell.trim());

          const isSeparatorRow = (row: string): boolean => {
            const trimmed = row.trim();
            if (!/^\|/.test(trimmed)) return false;
            const cells = trimmed.split('|').slice(1, -1);
            return cells.length > 0 && cells.every(c => /^[\s\-:|]+$/.test(c));
          };

          const getStatusColor = (cell: string): string => {
            if (cell.includes('❌') || cell.toLowerCase().includes('fail') || cell.toLowerCase().includes('orphan')) return 'text-red-650 dark:text-red-400 font-semibold';
            if (cell.includes('✅') || cell.toLowerCase().includes('pass') || cell.toLowerCase().includes('match')) return 'text-emerald-650 dark:text-emerald-400 font-semibold';
            if (cell.includes('⚠️') || cell.toLowerCase().includes('warn')) return 'text-amber-600 dark:text-amber-400 font-semibold';
            if (cell.includes('(Missing)')) return 'text-slate-400 dark:text-slate-500 italic';
            return '';
          };

          const renderLine = (line: string, key: string | number) => {
            if (line.startsWith('#### ')) {
              return (
                <h5 key={key} className="text-[11px] font-extrabold text-indigo-600 dark:text-indigo-400 uppercase tracking-wider mt-2.5 mb-1 flex items-center gap-1.5">
                  {renderInlineStyles(line.slice(5))}
                </h5>
              );
            }
            if (line.startsWith('### ')) {
              return (
                <h4 key={key} className="text-[11px] font-extrabold text-indigo-600 dark:text-indigo-400 uppercase tracking-wider mt-2.5 mb-1 flex items-center gap-1.5">
                  {renderInlineStyles(line.slice(4))}
                </h4>
              );
            }
            if (line.startsWith('## ')) {
              return (
                <h3 key={key} className="text-xs font-bold text-slate-800 dark:text-slate-200 mt-3 mb-1.5 flex items-center gap-1.5">
                  {renderInlineStyles(line.slice(3))}
                </h3>
              );
            }
            if (line.startsWith('# ')) {
              return (
                <h2 key={key} className="text-sm font-bold text-slate-900 dark:text-slate-100 mt-3 mb-2 flex items-center gap-1.5">
                  {renderInlineStyles(line.slice(2))}
                </h2>
              );
            }

            const numberedListMatch = line.match(/^(\d+)\.\s(.*)/);
            if (numberedListMatch) {
              return (
                <div key={key} className="flex gap-2 pl-1 py-0.5 items-start">
                  <span className="text-indigo-600 dark:text-indigo-400 font-bold shrink-0 text-[11px] mt-0.5">{numberedListMatch[1]}.</span>
                  <span className="text-slate-700 dark:text-slate-300 text-[11px] leading-relaxed flex-1">
                    {renderInlineStyles(numberedListMatch[2])}
                  </span>
                </div>
              );
            }

            const bulletListMatch = line.match(/^([*\-•])\s(.*)/);
            if (bulletListMatch) {
              return (
                <div key={key} className="flex gap-2 pl-2 py-0.5 items-start">
                  <span className="h-1.5 w-1.5 rounded-full bg-indigo-500 shrink-0 mt-1.5" />
                  <span className="text-slate-700 dark:text-slate-300 text-[11px] leading-relaxed flex-1">
                    {renderInlineStyles(bulletListMatch[2])}
                  </span>
                </div>
              );
            }

            if (!line.trim()) {
              return <div key={key} className="h-1.5" />;
            }

            return (
              <p key={key} className="text-slate-700 dark:text-slate-300 text-[11px] leading-relaxed whitespace-pre-wrap">
                {renderInlineStyles(line)}
              </p>
            );
          };

          return (
            <div key={index} className="space-y-1.5">
              {blocks.map((block, blockIdx) => {
                if (block.type === 'table') {
                  const validRows = block.content.filter(r => r.trim().length > 0);
                  if (validRows.length < 2) {
                    return validRows.map((line, li) => renderLine(line, `${blockIdx}-${li}`));
                  }

                  const headers = parseTableCells(validRows[0]);
                  const dataRows = validRows.slice(1).filter(r => !isSeparatorRow(r)).map(parseTableCells);

                  return (
                    <div key={blockIdx} className="overflow-x-auto my-2 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm">
                      <table className="w-full text-left border-collapse text-[10px]">
                        <thead>
                          <tr className="border-b border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60">
                            {headers.map((h, hi) => (
                              <th key={hi} className="px-2 py-2 text-[9px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 whitespace-nowrap">
                                {h || <span className="italic text-slate-400">—</span>}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {dataRows.length === 0 ? (
                            <tr>
                              <td colSpan={headers.length} className="px-2 py-3 text-center text-[10px] text-slate-400 italic">
                                No data available
                              </td>
                            </tr>
                          ) : (
                            dataRows.map((row, ri) => {
                              const paddedRow = headers.map((_, ci) => row[ci] ?? '');
                              return (
                                <tr key={ri} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition-colors">
                                  {paddedRow.map((cell, ci) => {
                                    const statusColor = getStatusColor(cell);
                                    const isEmpty = cell === '' || cell === 'null' || cell === 'NULL' || cell === 'N/A';
                                    return (
                                      <td key={ci} className={`px-2 py-1.5 text-[10px] whitespace-nowrap ${statusColor || 'text-slate-700 dark:text-slate-300'}`}>
                                        {isEmpty
                                          ? <span className="text-slate-400 dark:text-slate-600 italic select-none">—</span>
                                          : renderInlineStyles(cell)
                                        }
                                      </td>
                                    );
                                  })}
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>
                  );
                }

                return renderLine(block.content[0], blockIdx);
              })}
            </div>
          );
        }
      })}
    </div>
  );
};

export const FloatingChatWidget: React.FC<{ 
  onNavigateToStudio?: () => void;
  onHide?: () => void;
  onOpenDrawer?: () => void;
}> = ({ onNavigateToStudio, onHide, onOpenDrawer }) => {
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState(() => localStorage.getItem('dequa_floating_chat_expanded') === 'true');
  useEffect(() => {
    localStorage.setItem('dequa_floating_chat_expanded', String(expanded));
  }, [expanded]);
  const [messages, setMessages] = useState<Message[]>([WELCOME]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [configuredProviders, setConfiguredProviders] = useState(() => getConfiguredProviders());
  const [provider, setProvider] = useState(
    () => localStorage.getItem('dequa_llm_default_provider') || getConfiguredProviders()[0]?.key || 'gemini'
  );
  const [liveContext, setLiveContext] = useState(() => localStorage.getItem('dequa_live_context') === 'true');
  const [ragContext, setRagContext] = useState<any>(null);
  const [ragLoading, setRagLoading] = useState(false);
  const [unread, setUnread] = useState(0);
  const [showProviderPicker, setShowProviderPicker] = useState(false);
  // True while a right-side node/config panel is open in PipelineWizard
  const [rightPanelOpen, setRightPanelOpen] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const [isHovered, setIsHovered] = useState(false);
  const hoverTimeoutRef = useRef<any | null>(null);

  const handleMouseEnter = () => {
    if (hoverTimeoutRef.current) {
      clearTimeout(hoverTimeoutRef.current);
      hoverTimeoutRef.current = null;
    }
    setIsHovered(true);
  };

  const handleMouseLeave = () => {
    if (hoverTimeoutRef.current) {
      clearTimeout(hoverTimeoutRef.current);
    }
    hoverTimeoutRef.current = setTimeout(() => {
      setIsHovered(false);
    }, 250);
  };

  useEffect(() => {
    return () => {
      if (hoverTimeoutRef.current) {
        clearTimeout(hoverTimeoutRef.current);
      }
    };
  }, []);

  // Load AI provider configurations and default provider from database on mount
  useEffect(() => {
    const loadProviders = async () => {
      try {
        const backendConfigs = await apiService.getProviderConfigs();
        const active = backendConfigs
          .filter((c: any) => c.enabled)
          .map((c: any) => {
            const labels: Record<string, string> = {
              ollama: 'Ollama', gemini: 'Gemini', openai: 'OpenAI',
              groq: 'Groq', mistral: 'Mistral', custom: 'Custom',
            };
            return {
              key: c.provider_key,
              label: labels[c.provider_key] || c.provider_key,
              model: c.model || '',
            };
          });
        setConfiguredProviders(active);

        const defaultCfg = backendConfigs.find((c: any) => c.is_default);
        if (defaultCfg) {
          setProvider(defaultCfg.provider_key);
        }
      } catch (err) {
        console.error('Failed to load AI providers for Floating Chat Widget:', err);
      }
    };
    loadProviders();
  }, []);

  // Watch for PipelineWizard node panels (they set data-right-panel on <body>)
  useEffect(() => {
    const sync = () => setRightPanelOpen(!!document.body.dataset.rightPanel);
    const obs = new MutationObserver(sync);
    obs.observe(document.body, { attributes: true, attributeFilter: ['data-right-panel'] });
    return () => obs.disconnect();
  }, []);

  // Close the chat widget when a right panel opens so buttons are never blocked
  useEffect(() => {
    if (rightPanelOpen) setOpen(false);
  }, [rightPanelOpen]);

  // Scroll to bottom on new messages
  useEffect(() => {
    if (open) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, open]);

  // Focus input when panel opens
  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 100);
      setUnread(0);
    }
  }, [open]);

  // Close provider picker on outside click
  useEffect(() => {
    if (!showProviderPicker) return;
    const handler = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        setShowProviderPicker(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [showProviderPicker]);

  const toggleLiveContext = useCallback(async () => {
    const next = !liveContext;
    setLiveContext(next);
    localStorage.setItem('dequa_live_context', String(next));
    if (next && !ragContext) {
      setRagLoading(true);
      try {
        const ctx = await apiService.getRagContext();
        setRagContext(ctx);
      } catch { /* ignore */ } finally {
        setRagLoading(false);
      }
    }
    if (!next) setRagContext(null);
  }, [liveContext, ragContext]);

  const buildEnrichedQuery = useCallback((userText: string): string => {
    if (!liveContext || !ragContext) return userText;
    const s = ragContext.summary ?? {};
    const ctx = ragContext;
    const pipelineLines = (ctx.pipelines ?? []).slice(0, 5)
      .map((p: any) => `  • ${p.name} (${p.status ?? 'unknown'})`)
      .join('\n') || '  (none)';
    const failedLines = (ctx.failed_jobs ?? []).slice(0, 3)
      .map((j: any) => `  • ${j.pipeline_name}: ${j.root_cause ?? 'unknown error'}`)
      .join('\n') || '  (none)';
    const incidentLines = (ctx.incidents ?? []).slice(0, 3)
      .map((i: any) => `  • ${i.title ?? i.message ?? 'incident'}`)
      .join('\n') || '  (none)';
    return `[LIVE SYSTEM CONTEXT — generated ${ctx.generated_at}]\n` +
      `Pipelines (${s.total_pipelines ?? 0} total):\n${pipelineLines}\n` +
      `Failed jobs in last 24h (${s.failed_jobs_24h ?? 0}):\n${failedLines}\n` +
      `Open incidents (${s.open_incidents ?? 0}):\n${incidentLines}\n` +
      `[END CONTEXT]\n\nUser question: ${userText}`;
  }, [liveContext, ragContext]);

  const sendMessage = useCallback(async () => {
    const text = input.trim();
    if (!text || loading) return;

    setInput('');
    const userMsg: Message = { role: 'user', text, ts: Date.now() };
    setMessages(prev => [...prev, userMsg]);
    setLoading(true);

    try {
      const enriched = buildEnrichedQuery(text);
      const res = await apiService.chat(enriched, {}, provider, undefined);
      const assistantMsg: Message = {
        role: 'assistant',
        text: res.text || 'No response received.',
        ts: Date.now(),
      };
      setMessages(prev => [...prev, assistantMsg]);
      if (!open) setUnread(u => u + 1);
    } catch (err: any) {
      setMessages(prev => [...prev, {
        role: 'assistant',
        text: `Error: ${err.message || 'Failed to get a response. Please try again.'}`,
        ts: Date.now(),
      }]);
    } finally {
      setLoading(false);
    }
  }, [input, loading, provider, buildEnrichedQuery, open]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  const clearChat = () => setMessages([WELCOME]);

  const panelWidth = expanded ? 'w-[520px]' : 'w-[360px]';
  const panelHeight = expanded ? 'h-[600px]' : 'h-[480px]';
  const currentProviderLabel = configuredProviders.find(p => p.key === provider)?.label ?? provider;

  return (
    <>
      {/* Floating Chat Panel — hidden when unified with OmniPresentAIDrawer */}
      {open && !onOpenDrawer && (
        <div
          ref={panelRef}
          className={`fixed bottom-24 right-6 z-[9997] ${panelWidth} ${panelHeight} flex flex-col rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl shadow-slate-900/20 dark:shadow-slate-900/60 overflow-hidden transition-all duration-200`}
          style={{ fontFamily: 'inherit' }}
        >
          {/* Header */}
          <div className="flex items-center gap-2.5 px-4 py-3 border-b border-slate-100 dark:border-slate-800 shrink-0"
            style={{ background: 'linear-gradient(135deg, #3b82f6 0%, #6366f1 100%)' }}>
            <div className="flex items-center justify-center h-7 w-7 rounded-lg bg-white/20 shrink-0">
              <Bot size={14} className="text-white" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-bold text-white leading-tight">Dequa AI Assistant</p>
              <p className="text-[10px] text-blue-100/80 truncate">
                {liveContext ? '● Live context active' : 'Ask about pipelines, rules, or data quality'}
              </p>
            </div>

            {/* Toolbar */}
            <div className="flex items-center gap-1 shrink-0">
              {/* Live context toggle */}
              <button
                type="button"
                onClick={toggleLiveContext}
                disabled={ragLoading}
                title={liveContext ? 'Live Context ON' : 'Enable Live Context'}
                className={`flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-bold transition-all ${
                  liveContext
                    ? 'bg-white/20 text-white border border-white/30'
                    : 'bg-white/10 text-blue-100/70 border border-white/10 hover:bg-white/20 hover:text-white'
                }`}
              >
                {ragLoading ? <Loader2 size={10} className="animate-spin" /> : <Zap size={10} />}
                <span className="hidden sm:inline">Live</span>
              </button>

              {/* Provider picker */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowProviderPicker(v => !v)}
                  title="Select LLM provider"
                  className="flex items-center gap-1 px-2 py-1 rounded-lg bg-white/10 text-blue-100/80 border border-white/10 hover:bg-white/20 hover:text-white text-[10px] font-bold transition-all"
                >
                  <Cpu size={10} />
                  <span className="hidden sm:inline">{currentProviderLabel}</span>
                  <ChevronDown size={9} />
                </button>
                {showProviderPicker && (
                  <div className="absolute top-full right-0 mt-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl z-10 py-1 min-w-[110px]">
                    {configuredProviders.map(p => (
                      <button
                        key={p.key}
                        type="button"
                        onClick={() => { setProvider(p.key); setShowProviderPicker(false); }}
                        className={`w-full text-left px-3 py-1.5 text-xs font-semibold transition-colors ${
                          provider === p.key
                            ? 'bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300'
                            : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700'
                        }`}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Expand/collapse */}
              <button
                type="button"
                onClick={() => setExpanded(v => !v)}
                title={expanded ? 'Compact view' : 'Expand'}
                className="p-1 rounded-lg bg-white/10 text-blue-100/80 border border-white/10 hover:bg-white/20 hover:text-white transition-all"
              >
                {expanded ? <Minimize2 size={11} /> : <Maximize2 size={11} />}
              </button>

              {/* Close */}
              <button
                type="button"
                onClick={() => setOpen(false)}
                title="Close"
                className="p-1 rounded-lg bg-white/10 text-blue-100/80 border border-white/10 hover:bg-red-400/30 hover:text-white transition-all"
              >
                <X size={11} />
              </button>
            </div>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3 min-h-0">
            {messages.map((msg, i) => (
              <div key={i} className={`flex gap-2.5 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                {msg.role === 'assistant' && (
                  <div className="h-6 w-6 rounded-lg bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center shrink-0 mt-0.5 shadow-sm">
                    <Bot size={12} className="text-white" />
                  </div>
                )}
                <div className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed shadow-sm border transition-all duration-200 ${
                  msg.role === 'user'
                    ? 'bg-gradient-to-br from-indigo-600 to-blue-600 text-white border-transparent rounded-tr-sm'
                    : 'bg-slate-50/90 dark:bg-slate-800/90 text-slate-900 dark:text-slate-200 border-slate-150 dark:border-slate-750 rounded-tl-sm'
                }`}>
                  <MarkdownText text={msg.text} />
                </div>
                {msg.role === 'user' && (
                  <div className="h-6 w-6 rounded-lg bg-slate-200 dark:bg-slate-700 flex items-center justify-center shrink-0 mt-0.5">
                    <span className="text-[9px] font-bold text-slate-600 dark:text-slate-300">You</span>
                  </div>
                )}
              </div>
            ))}
            {loading && (
              <div className="flex gap-2.5 justify-start">
                <div className="h-6 w-6 rounded-lg bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center shrink-0 mt-0.5 shadow-sm">
                  <Bot size={12} className="text-white" />
                </div>
                <div className="bg-slate-50 dark:bg-slate-800 border border-slate-100 dark:border-slate-700 rounded-2xl rounded-tl-sm px-3 py-2 flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-indigo-400 animate-bounce" style={{ animationDelay: '0ms' }} />
                  <span className="h-1.5 w-1.5 rounded-full bg-indigo-400 animate-bounce" style={{ animationDelay: '150ms' }} />
                  <span className="h-1.5 w-1.5 rounded-full bg-indigo-400 animate-bounce" style={{ animationDelay: '300ms' }} />
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Footer actions */}
          <div className="px-3 py-1.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between shrink-0">
            <button
              type="button"
              onClick={clearChat}
              className="flex items-center gap-1 text-[10px] text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors"
              title="Clear conversation"
            >
              <RotateCcw size={10} /> Clear
            </button>
            {onNavigateToStudio && (
              <button
                type="button"
                onClick={() => { setOpen(false); onNavigateToStudio(); }}
                className="flex items-center gap-1 text-[10px] text-indigo-500 hover:text-indigo-700 dark:text-indigo-400 dark:hover:text-indigo-300 transition-colors font-semibold"
                title="Open full AI Prompt Lab"
              >
                <ExternalLink size={10} /> Open Prompt Lab
              </button>
            )}
          </div>

          {/* Input area */}
          <div className="px-3 pb-3 shrink-0">
            <div className="flex items-end gap-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 focus-within:border-indigo-400 focus-within:ring-2 focus-within:ring-indigo-400/20 transition-all">
              <textarea
                ref={inputRef}
                value={input}
                onChange={e => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Ask about your pipelines… (Enter to send)"
                disabled={loading}
                rows={1}
                className="flex-1 bg-transparent text-xs text-slate-800 dark:text-slate-200 placeholder-slate-400 resize-none focus:outline-none leading-relaxed max-h-24 overflow-y-auto"
                style={{ minHeight: '20px' }}
                onInput={e => {
                  const el = e.currentTarget;
                  el.style.height = 'auto';
                  el.style.height = Math.min(el.scrollHeight, 96) + 'px';
                }}
              />
              <button
                type="button"
                onClick={sendMessage}
                disabled={!input.trim() || loading}
                className="flex items-center justify-center h-7 w-7 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 disabled:cursor-not-allowed text-white transition-all shrink-0 shadow-sm"
              >
                {loading ? <Loader2 size={12} className="animate-spin" /> : <Send size={12} />}
              </button>
            </div>
            <p className="text-[9px] text-slate-400 mt-1 text-center">Shift+Enter for new line · Enter to send</p>
          </div>
        </div>
      )}

      {/* Floating Action Button */}
      <div 
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        className={`fixed bottom-6 right-6 z-[9998] flex items-center gap-2.5 transition-all duration-300 ${
          rightPanelOpen ? 'translate-y-28 opacity-0 pointer-events-none' : 'translate-y-0 opacity-100'
        }`}
      >
        {/* Small "Hide" button to hide the widget shortcut completely */}
        {!open && onHide && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              e.preventDefault();
              onHide();
            }}
            title="Hide chat widget button completely"
            className={`flex items-center justify-center h-8 w-8 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-red-500 dark:hover:text-red-400 hover:bg-slate-50 dark:hover:bg-slate-750 shadow-md hover:scale-110 active:scale-95 cursor-pointer transition-all duration-200 ${
              isHovered 
                ? 'opacity-100 translate-x-0 pointer-events-auto' 
                : 'opacity-0 translate-x-2 pointer-events-none'
            }`}
          >
            <X size={15} />
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            if (onOpenDrawer) {
              onOpenDrawer();
            } else {
              setOpen(v => !v);
            }
          }}
          title={onOpenDrawer ? 'Open Dequa AI Copilot (⌘J)' : (open ? 'Close assistant' : 'Open Dequa AI Assistant')}
          className={`flex items-center justify-center h-14 w-14 rounded-full shadow-xl transition-all duration-300 hover:scale-105 active:scale-95 cursor-pointer ${
            open && !onOpenDrawer
              ? 'bg-slate-600 hover:bg-slate-700 shadow-slate-400/30'
              : 'shadow-indigo-500/40 hover:shadow-indigo-500/60 hover:shadow-2xl'
          }`}
          style={(open && !onOpenDrawer) ? {} : { background: 'linear-gradient(135deg, #3b82f6, #6366f1)' }}
        >
          {(open && !onOpenDrawer) ? (
            <X size={20} className="text-white" />
          ) : (
            <Sparkles size={22} className="text-white" />
          )}

          {/* Unread badge */}
          {!open && unread > 0 && (
            <span className="absolute -top-1 -right-1 h-5 w-5 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center shadow-sm animate-bounce">
              {unread > 9 ? '9+' : unread}
            </span>
          )}

          {/* Pulse ring when idle (no unread, panel closed) */}
          {!open && unread === 0 && (
            <span className="absolute inset-0 rounded-full bg-indigo-400 opacity-0 animate-ping" style={{ animationDuration: '3s' }} />
          )}
        </button>
      </div>
    </>
  );
};
