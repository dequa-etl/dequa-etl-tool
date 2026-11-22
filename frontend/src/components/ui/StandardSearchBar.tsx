import React, { useRef } from 'react';
import { Search, X, Loader2 } from 'lucide-react';

export interface StandardSearchBarProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  loading?: boolean;
  onClear?: () => void;
  shortcutHint?: string; // e.g. "⌘K" or "/"
  className?: string;
}

export const StandardSearchBar: React.FC<StandardSearchBarProps> = ({
  value,
  onChange,
  placeholder = 'Search…',
  loading = false,
  onClear,
  shortcutHint,
  className = '',
}) => {
  const inputRef = useRef<HTMLInputElement>(null);

  const handleClear = () => {
    onChange('');
    if (onClear) onClear();
    inputRef.current?.focus();
  };

  return (
    <div className={`relative flex items-center ${className}`}>
      <Search className="w-4 h-4 absolute left-3 text-slate-400 dark:text-slate-500 pointer-events-none" />
      <input
        ref={inputRef}
        type="text"
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full pl-9 pr-8 py-2 text-xs rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all shadow-xs"
      />
      
      <div className="absolute right-2.5 flex items-center gap-1">
        {loading ? (
          <Loader2 className="w-3.5 h-3.5 text-blue-500 animate-spin" />
        ) : value ? (
          <button
            type="button"
            onClick={handleClear}
            className="p-0.5 rounded text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors"
            title="Clear search"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        ) : shortcutHint ? (
          <kbd className="hidden sm:inline-block px-1.5 py-0.5 text-[9px] font-mono font-bold text-slate-400 dark:text-slate-500 bg-slate-100 dark:bg-slate-800 rounded border border-slate-200 dark:border-slate-700">
            {shortcutHint}
          </kbd>
        ) : null}
      </div>
    </div>
  );
};
