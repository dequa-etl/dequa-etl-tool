import React, { useState } from 'react';
import { Search, Database, User, Shield, CheckCircle, XCircle, AlertTriangle, ExternalLink, HelpCircle, Layers, ArrowRight, Tag } from 'lucide-react';
import { apiService } from '../services/api';

interface GlossaryTerm {
  id: string;
  term: string;
  category: 'Financial' | 'PII' | 'Customer' | 'Core';
  description: string;
  mappedColumns: {
    connectionId: number;
    connectionName: string;
    dbType: string;
    table: string;
    column: string;
    piiTag: string | null;
    owner: string;
    health: 'healthy' | 'warning' | 'failing';
    lastVerified: string;
  }[];
}

const MOCK_GLOSSARY: GlossaryTerm[] = [
  {
    id: 'term-1',
    term: 'Gross Transaction Amount',
    category: 'Financial',
    description: 'The total value of a sales transaction prior to any discounts, taxes, or adjustments. Must align strictly between source and target tables.',
    mappedColumns: [
      {
        connectionId: 1,
        connectionName: 'Bronze SQLite Connection',
        dbType: 'sqlite',
        table: 'BRONZE_SALES',
        column: 'amount',
        piiTag: null,
        owner: 'Finance Revenue Team',
        health: 'failing',
        lastVerified: '2026-06-10T15:30:00Z',
      },
      {
        connectionId: 2,
        connectionName: 'Gold Snowflake Warehouse',
        dbType: 'snowflake',
        table: 'GOLD_SALES_AGG',
        column: 'total_amount',
        piiTag: null,
        owner: 'Core Analytics BI',
        health: 'failing',
        lastVerified: '2026-06-10T15:30:00Z',
      }
    ]
  },
  {
    id: 'term-2',
    term: 'Customer Email Address',
    category: 'PII',
    description: 'Unique email address linked to customer accounts. Classified as highly sensitive PII. Subject to automatic masking in dev environments.',
    mappedColumns: [
      {
        connectionId: 1,
        connectionName: 'Bronze SQLite Connection',
        dbType: 'sqlite',
        table: 'MOCK_CUSTOMERS',
        column: 'email',
        piiTag: 'EMAIL',
        owner: 'Customer Ops Team',
        health: 'healthy',
        lastVerified: '2026-06-10T16:15:00Z',
      }
    ]
  },
  {
    id: 'term-3',
    term: 'Social Security Number (SSN)',
    category: 'PII',
    description: 'United States government-issued 9-digit tax identifier. Strict compliance regulations (GDPR/HIPAA/CCPA). Restricted access only.',
    mappedColumns: [
      {
        connectionId: 3,
        connectionName: 'Oracle ERP Connection',
        dbType: 'oracle',
        table: 'SECURE_USERS',
        column: 'ssn_raw',
        piiTag: 'SSN',
        owner: 'HR Legal & Compliance',
        health: 'healthy',
        lastVerified: '2026-06-09T08:00:00Z',
      }
    ]
  },
  {
    id: 'term-4',
    term: 'Customer Credit Card Number',
    category: 'PII',
    description: '16-digit primary account number (PAN) for user billing profiles. Must be masked under PCI-DSS specifications.',
    mappedColumns: [
      {
        connectionId: 4,
        connectionName: 'Postgres Production DB',
        dbType: 'postgresql',
        table: 'BILLING_PROFILES',
        column: 'cc_num',
        piiTag: 'CREDIT_CARD',
        owner: 'Payment Operations',
        health: 'warning',
        lastVerified: '2026-06-10T11:45:00Z',
      }
    ]
  },
  {
    id: 'term-5',
    term: 'Account Status Code',
    category: 'Core',
    description: 'State machine enumerations of current client lifecycles (e.g., ACTIVE, INACTIVE, DRFT, DELETED).',
    mappedColumns: [
      {
        connectionId: 1,
        connectionName: 'Bronze SQLite Connection',
        dbType: 'sqlite',
        table: 'MOCK_CUSTOMERS',
        column: 'status',
        piiTag: null,
        owner: 'Data Platform Team',
        health: 'healthy',
        lastVerified: '2026-06-10T16:15:00Z',
      }
    ]
  }
];

export const DataCatalog: React.FC = () => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [selectedTerm, setSelectedTerm] = useState<GlossaryTerm | null>(null);

  const categories = ['All', 'Financial', 'PII', 'Customer', 'Core'];

  const filteredTerms = MOCK_GLOSSARY.filter(t => {
    const matchesCategory = selectedCategory === 'All' || t.category === selectedCategory;
    const searchLower = searchQuery.toLowerCase();
    const matchesSearch =
      t.term.toLowerCase().includes(searchLower) ||
      t.description.toLowerCase().includes(searchLower) ||
      t.mappedColumns.some(col =>
        col.table.toLowerCase().includes(searchLower) ||
        col.column.toLowerCase().includes(searchLower) ||
        col.connectionName.toLowerCase().includes(searchLower) ||
        (col.piiTag && col.piiTag.toLowerCase().includes(searchLower))
      );
    return matchesCategory && matchesSearch;
  });

  const getHealthBadge = (health: 'healthy' | 'warning' | 'failing') => {
    switch (health) {
      case 'healthy':
        return (
          <span className="flex items-center gap-1 text-[10px] font-semibold text-emerald-700 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/40 px-2 py-0.5 rounded-full">
            <CheckCircle size={10} className="text-emerald-550 shrink-0" />
            Healthy
          </span>
        );
      case 'warning':
        return (
          <span className="flex items-center gap-1 text-[10px] font-semibold text-amber-700 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/40 px-2 py-0.5 rounded-full">
            <AlertTriangle size={10} className="text-amber-500 shrink-0" />
            Drift Warn
          </span>
        );
      case 'failing':
        return (
          <span className="flex items-center gap-1 text-[10px] font-semibold text-rose-700 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/40 px-2 py-0.5 rounded-full">
            <XCircle size={10} className="text-rose-550 shrink-0" />
            Failing
          </span>
        );
    }
  };

  const getCategoryColor = (cat: string) => {
    switch (cat) {
      case 'Financial': return 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/30 dark:text-blue-400 dark:border-blue-900/45';
      case 'PII': return 'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/30 dark:text-purple-400 dark:border-purple-900/45';
      case 'Customer': return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/30 dark:text-emerald-400 dark:border-emerald-900/45';
      default: return 'bg-slate-50 text-slate-700 border-slate-200 dark:bg-slate-900 dark:text-slate-400 dark:border-slate-800';
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-200">Global Metadata Glossary</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">Search corporate data definitions, map schema endpoints, and monitor governance tags.</p>
        </div>

        {/* Categories filters */}
        <div className="flex flex-wrap gap-1">
          {categories.map(c => (
            <button
              key={c}
              type="button"
              onClick={() => setSelectedCategory(c)}
              className={`px-3 py-1 text-xs rounded-lg border transition-all ${
                selectedCategory === c
                  ? 'bg-blue-600 border-blue-650 text-white shadow-sm font-bold'
                  : 'bg-slate-50 dark:bg-slate-950 hover:bg-slate-100 dark:hover:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-650 dark:text-slate-350 font-semibold'
              }`}
            >
              {c}
            </button>
          ))}
        </div>
      </div>

      {/* Main layout */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Glossary Terms List */}
        <div className="lg:col-span-2 space-y-4">
          {/* Search bar */}
          <div className="relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Search glossary terms, tables, columns, or PII tags..."
              className="w-full pl-9 pr-4 py-2.5 text-xs rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 placeholder-slate-450 focus:outline-none focus:border-blue-500 shadow-sm transition-all"
            />
          </div>

          {filteredTerms.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-12 text-center">
              <Database size={28} className="text-slate-300 dark:text-slate-700 mx-auto mb-2" />
              <p className="text-xs text-slate-400 dark:text-slate-500">No glossary terms match your search filter.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredTerms.map(item => (
                <div
                  key={item.id}
                  onClick={() => setSelectedTerm(item)}
                  className={`bg-white dark:bg-slate-900 rounded-xl border p-4 hover:shadow-md transition-all cursor-pointer relative overflow-hidden group ${
                    selectedTerm?.id === item.id
                      ? 'border-blue-500 dark:border-blue-600 ring-1 ring-blue-500/30'
                      : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-750'
                  }`}
                >
                  <div className="flex items-start justify-between gap-4 mb-2">
                    <div>
                      <h3 className="text-xs font-bold text-slate-800 dark:text-slate-100 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors flex items-center gap-1.5">
                        {item.term}
                      </h3>
                      <span className={`inline-block text-[9px] font-bold border px-2 py-0.5 rounded-md mt-1.5 ${getCategoryColor(item.category)}`}>
                        {item.category}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="text-[10px] text-slate-450 dark:text-slate-500 font-mono">
                        {item.mappedColumns.length} connection{item.mappedColumns.length > 1 ? 's' : ''}
                      </span>
                    </div>
                  </div>

                  <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 leading-relaxed mb-4">
                    {item.description}
                  </p>

                  {/* Columns pathways summary */}
                  <div className="space-y-1.5 pt-3 border-t border-slate-100 dark:border-slate-800/80">
                    {item.mappedColumns.map((col, idx) => (
                      <div key={idx} className="flex flex-wrap items-center justify-between gap-2 text-[10px]">
                        <div className="flex items-center gap-1.5 font-mono text-slate-605 dark:text-slate-350">
                          <Database size={11} className="text-slate-400" />
                          <span className="font-semibold text-slate-750 dark:text-slate-300">{col.connectionName}</span>
                          <ArrowRight size={9} className="text-slate-300" />
                          <span className="text-slate-500">{col.table}.{col.column}</span>
                        </div>

                        <div className="flex items-center gap-2">
                          {col.piiTag && (
                            <span className="flex items-center gap-0.5 text-[9px] font-bold uppercase tracking-wider text-purple-700 bg-purple-50 dark:bg-purple-950/30 border border-purple-200 dark:border-purple-900/40 px-1.5 py-0.5 rounded">
                              <Shield size={9} />
                              {col.piiTag}
                            </span>
                          )}
                          {getHealthBadge(col.health)}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Selected Term Details / Ownership Sidebar */}
        <div className="space-y-6">
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm p-5 space-y-5">
            {selectedTerm ? (
              <>
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className={`text-[9px] font-bold border px-2 py-0.5 rounded-md ${getCategoryColor(selectedTerm.category)}`}>
                      {selectedTerm.category}
                    </span>
                    <span className="text-[10px] text-slate-400">ID: {selectedTerm.id}</span>
                  </div>
                  <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">{selectedTerm.term}</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">{selectedTerm.description}</p>
                </div>

                {/* Mappings Detail */}
                <div className="space-y-3 pt-4 border-t border-slate-100 dark:border-slate-800">
                  <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Active Schema Endpoints</h4>
                  
                  <div className="space-y-4">
                    {selectedTerm.mappedColumns.map((col, idx) => (
                      <div key={idx} className="bg-slate-50 dark:bg-slate-950 border border-slate-205 dark:border-slate-850 rounded-xl p-3.5 space-y-2.5">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-1.5">
                            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: col.dbType === 'sqlite' ? '#10b981' : '#6366f1' }} />
                            <span className="text-xs font-bold text-slate-750 dark:text-slate-300">{col.connectionName}</span>
                          </div>
                          {getHealthBadge(col.health)}
                        </div>

                        <div className="space-y-1.5 font-mono text-[10px]">
                          <div className="flex justify-between">
                            <span className="text-slate-400">Table:</span>
                            <span className="text-slate-700 dark:text-slate-200 font-semibold">{col.table}</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-slate-400">Column:</span>
                            <span className="text-slate-705 dark:text-slate-200 font-bold">{col.column}</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-slate-400">Data Type:</span>
                            <span className="text-slate-650 dark:text-slate-350">{col.column === 'amount' || col.column === 'total_amount' ? 'INTEGER' : 'VARCHAR'}</span>
                          </div>
                          {col.piiTag && (
                            <div className="flex justify-between items-center">
                              <span className="text-slate-400">Governance:</span>
                              <span className="flex items-center gap-0.5 text-[9px] font-bold uppercase tracking-wider text-purple-700 bg-purple-50 dark:bg-purple-950/30 border border-purple-200 dark:border-purple-900/40 px-1.5 py-0.5 rounded">
                                <Shield size={9} />
                                PII: {col.piiTag}
                              </span>
                            </div>
                          )}
                        </div>

                        <div className="pt-2.5 border-t border-slate-200/50 dark:border-slate-800/60 flex items-center justify-between text-[10px]">
                          <div className="flex items-center gap-1 text-slate-500">
                            <User size={10} className="text-slate-400" />
                            <span>Owner: <strong className="text-slate-600 dark:text-slate-400 font-semibold">{col.owner}</strong></span>
                          </div>
                        </div>

                        <div className="text-[9px] text-slate-400 text-right">
                          Last verified: {new Date(col.lastVerified).toLocaleString()}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            ) : (
              <div className="py-12 text-center text-slate-400 dark:text-slate-550 space-y-2">
                <HelpCircle size={24} className="mx-auto text-slate-300 dark:text-slate-700" />
                <p className="text-xs">Select a term from the catalog glossary to view full metadata mappings, data schema detail, and operational owners.</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
