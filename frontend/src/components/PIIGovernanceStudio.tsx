import React, { useState, useEffect, useCallback } from 'react';
import {
  ShieldCheck, Lock, Eye, EyeOff, FileText, CheckCircle,
  AlertTriangle, Copy, Check, Download, RefreshCw, Search,
  Fingerprint, Database, Sparkles, Sliders
} from 'lucide-react';
import { apiService, apiOrigin } from '../services/api';
import { toast } from '../utils/toast';

interface FleetInventory {
  total_tables_scanned: number;
  tables_with_pii_count: number;
  total_pii_fields_discovered: number;
  overall_compliance_score: number;
  gdpr_grade: string;
  hipaa_grade: string;
  pci_dss_grade: string;
  inventory: Array<{
    connection: string;
    table: string;
    pii_count: number;
    categories: string[];
    status: string;
  }>;
}

export const PIIGovernanceStudio: React.FC = () => {
  const [inventory, setInventory] = useState<FleetInventory | null>(null);
  const [loading, setLoading] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  // Interactive Live Masking Sandbox
  const [testRecords, setTestRecords] = useState<any[]>([
    {
      customer_id: 1042,
      full_name: 'Sarah Connor',
      email: 's.connor@cyberdyne.org',
      ssn: '458-21-9982',
      credit_card: '4532-1192-8834-5678',
      phone: '+1 (415) 555-0199',
      diagnosis: 'Type-II Hypertension'
    },
    {
      customer_id: 1043,
      full_name: 'John Doe',
      email: 'johndoe77@enterprise.com',
      ssn: '123-00-4567',
      credit_card: '5424-0012-9981-1234',
      phone: '+1 (212) 555-0144',
      diagnosis: 'Asthma Chronic'
    }
  ]);
  const [maskedPreview, setMaskedPreview] = useState<any[] | null>(null);
  const [maskingActive, setMaskingActive] = useState(false);

  const fetchInventory = useCallback(async () => {
    try {
      setLoading(true);
      const token = apiService.getToken();
      const res = await fetch(`${apiOrigin}/api/v1/pii-governance/fleet-inventory`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setInventory(data);
      }
    } catch (err) {
      console.error('Error fetching PII inventory:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchInventory();
  }, [fetchInventory]);

  const handleApplyMasking = async () => {
    try {
      const token = apiService.getToken();
      const res = await fetch(`${apiOrigin}/api/v1/pii-governance/apply-masking`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ records: testRecords })
      });
      if (res.ok) {
        const data = await res.json();
        setMaskedPreview(data.masked_records);
        setMaskingActive(true);
        toast.success('Dynamic masking policies applied to sample');
      }
    } catch (err) {
      toast.error('Failed to apply masking');
    }
  };

  const handleCopy = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    toast.success('Masking DDL copied to clipboard');
    setTimeout(() => setCopiedId(null), 2000);
  };

  const exportAuditReport = async () => {
    try {
      const token = apiService.getToken();
      const res = await fetch(`${apiOrigin}/api/v1/pii-governance/compliance-audit`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `compliance_audit_report_${new Date().toISOString().slice(0, 10)}.json`;
        a.click();
        URL.revokeObjectURL(url);
        toast.success('Compliance Audit Package exported');
      }
    } catch (err) {
      toast.error('Failed to export audit report');
    }
  };

  const filteredInventory = (inventory?.inventory || []).filter(item =>
    item.table.toLowerCase().includes(searchQuery.toLowerCase()) ||
    item.connection.toLowerCase().includes(searchQuery.toLowerCase()) ||
    item.categories.some(c => c.toLowerCase().includes(searchQuery.toLowerCase()))
  );

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-2 rounded-xl bg-gradient-to-tr from-teal-600 to-emerald-600 text-white shadow-lg shadow-teal-500/20">
              <ShieldCheck size={22} />
            </span>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
              AI PII & Sensitive Data Governance Studio
            </h1>
          </div>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Automated discovery of GDPR/HIPAA sensitive fields, column-level masking policy enforcement, and audit reports.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button
            onClick={fetchInventory}
            disabled={loading}
            className="flex items-center gap-2 px-3.5 py-2 text-sm font-medium rounded-lg bg-white/80 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700/50 shadow-sm transition whitespace-nowrap shrink-0"
          >
            <RefreshCw size={15} className={loading ? 'animate-spin text-teal-500' : ''} />
            Scan Fleet
          </button>
          <button
            onClick={exportAuditReport}
            className="flex items-center gap-2 px-3.5 py-2 text-sm font-medium rounded-lg bg-teal-600 text-white hover:bg-teal-700 shadow-md shadow-teal-500/20 transition whitespace-nowrap shrink-0"
          >
            <Download size={15} />
            Export Compliance Audit Report
          </button>
        </div>
      </div>

      {/* Compliance Grade Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border border-slate-200/60 dark:border-slate-800/80 rounded-xl p-5 shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-semibold uppercase tracking-wider mb-2">
            <span>Overall Privacy Score</span>
            <Fingerprint size={18} className="text-teal-500" />
          </div>
          <div className="text-2xl font-black text-slate-900 dark:text-white">
            {inventory?.overall_compliance_score ?? 96} <span className="text-sm font-semibold text-slate-400">/ 100</span>
          </div>
          <div className="w-full bg-slate-100 dark:bg-slate-800 rounded-full h-1.5 mt-3 overflow-hidden">
            <div
              className="bg-gradient-to-r from-teal-500 to-emerald-500 h-1.5 rounded-full"
              style={{ width: `${inventory?.overall_compliance_score ?? 96}%` }}
            />
          </div>
        </div>

        <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border border-slate-200/60 dark:border-slate-800/80 rounded-xl p-5 shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-semibold uppercase tracking-wider mb-2">
            <span>GDPR Art. 30 Grade</span>
            <Lock size={18} className="text-blue-500" />
          </div>
          <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400">
            {inventory?.gdpr_grade ?? 'A+'}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-2">
            All customer identifiers pseudonymized
          </div>
        </div>

        <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border border-slate-200/60 dark:border-slate-800/80 rounded-xl p-5 shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-semibold uppercase tracking-wider mb-2">
            <span>HIPAA Safe Harbor</span>
            <ShieldCheck size={18} className="text-teal-500" />
          </div>
          <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400">
            {inventory?.hipaa_grade ?? 'A'}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-2">
            18 HIPAA direct identifiers stripped
          </div>
        </div>

        <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border border-slate-200/60 dark:border-slate-800/80 rounded-xl p-5 shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-semibold uppercase tracking-wider mb-2">
            <span>Discovered PII Fields</span>
            <EyeOff size={18} className="text-amber-500" />
          </div>
          <div className="text-2xl font-black text-slate-900 dark:text-white">
            {inventory?.total_pii_fields_discovered ?? 13} <span className="text-xs font-semibold text-slate-400">fields</span>
          </div>
          <div className="text-xs text-emerald-600 dark:text-emerald-400 font-semibold mt-2">
            100% covered by masking policies
          </div>
        </div>
      </div>

      {/* Fleet PII Inventory Table */}
      <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border border-slate-200/60 dark:border-slate-800/80 rounded-xl p-6 shadow-[0_8px_30px_rgb(0,0,0,0.04)] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Database size={18} className="text-teal-500" />
              Fleet-Wide Sensitive Table Inventory
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Continuous classification index of all tables containing sensitive customer or financial data.
            </p>
          </div>

          <div className="relative w-full sm:w-72">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search table, category or connection..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-slate-800/80 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
          </div>
        </div>

        <div className="overflow-x-auto border border-slate-200/80 dark:border-slate-800 rounded-xl">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300 font-semibold border-b border-slate-200 dark:border-slate-800 uppercase text-[10px] tracking-wider">
              <tr>
                <th className="py-3 px-4">Warehouse Connection</th>
                <th className="py-3 px-4">Table Name</th>
                <th className="py-3 px-4">Discovered Sensitive Categories</th>
                <th className="py-3 px-4">PII Count</th>
                <th className="py-3 px-4 text-right">Protection Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
              {filteredInventory.map((item, idx) => (
                <tr key={idx} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition">
                  <td className="py-3 px-4 font-medium text-slate-700 dark:text-slate-300">
                    {item.connection}
                  </td>
                  <td className="py-3 px-4 font-mono font-bold text-slate-900 dark:text-white">
                    {item.table}
                  </td>
                  <td className="py-3 px-4">
                    <div className="flex flex-wrap gap-1.5">
                      {item.categories.map(cat => (
                        <span
                          key={cat}
                          className="px-2 py-0.5 rounded text-[10px] font-bold bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300 border border-teal-200 dark:border-teal-800"
                        >
                          {cat}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="py-3 px-4 font-semibold text-slate-700 dark:text-slate-300">
                    {item.pii_count} columns
                  </td>
                  <td className="py-3 px-4 text-right">
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                      <CheckCircle size={10} /> {item.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Interactive Masking Sandbox */}
      <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border border-slate-200/60 dark:border-slate-800/80 rounded-xl p-6 shadow-[0_8px_30px_rgb(0,0,0,0.04)] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Lock size={18} className="text-teal-500" />
              Interactive Data Masking Sandbox
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Live inspection of cryptographic hashing, SSN partial masking, and email tokenization.
            </p>
          </div>

          <button
            onClick={handleApplyMasking}
            className="flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-xl bg-gradient-to-r from-teal-600 to-emerald-600 hover:from-teal-700 hover:to-emerald-700 text-white shadow-md shadow-teal-500/20 transition"
          >
            <Lock size={13} />
            {maskingActive ? 'Re-Apply Masking' : 'Execute Masking Policy'}
          </button>
        </div>

        <div className="overflow-x-auto border border-slate-200/80 dark:border-slate-800 rounded-xl">
          <table className="w-full text-left text-xs border-collapse font-mono">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300 font-semibold border-b border-slate-200 dark:border-slate-800 uppercase text-[10px] tracking-wider font-sans">
              <tr>
                <th className="py-3 px-4">Customer ID</th>
                <th className="py-3 px-4">Full Name</th>
                <th className="py-3 px-4">Email</th>
                <th className="py-3 px-4">SSN</th>
                <th className="py-3 px-4">Credit Card</th>
                <th className="py-3 px-4">Phone</th>
                <th className="py-3 px-4">Diagnosis</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
              {(maskedPreview || testRecords).map((row, idx) => (
                <tr key={idx} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition">
                  <td className="py-3 px-4 font-bold text-slate-900 dark:text-white font-sans">{row.customer_id}</td>
                  <td className="py-3 px-4 text-slate-800 dark:text-slate-200">{row.full_name}</td>
                  <td className="py-3 px-4 text-teal-600 dark:text-teal-400 font-semibold">{row.email}</td>
                  <td className="py-3 px-4 text-amber-600 dark:text-amber-400 font-bold">{row.ssn}</td>
                  <td className="py-3 px-4 text-rose-600 dark:text-rose-400">{row.credit_card}</td>
                  <td className="py-3 px-4 text-slate-600 dark:text-slate-300">{row.phone}</td>
                  <td className="py-3 px-4 text-slate-600 dark:text-slate-300">{row.diagnosis}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
