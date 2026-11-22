import React, { useState, useEffect } from 'react';
import { usePersistedState } from '../hooks/usePersistedState';
import { createPortal } from 'react-dom';
import { AlertTriangle, Layers, CheckCircle2, Database, Plus, Trash2, ShieldAlert, Key, Loader2, Search, X, Check, Activity, Edit3, Copy, Clock, Terminal, Play, LayoutGrid, List, ChevronLeft, ChevronRight, ChevronDown, Upload, FileText, Maximize2, Minimize2, Eye, ArrowUpDown, RefreshCw } from 'lucide-react';
import { apiService, observabilityIntelligenceService } from '../services/api';
import { ConfirmModal } from './ConfirmModal';
import { toast } from '../utils/toast';
import { StandardKPIGrid, StandardMetricsCard } from './ui';

interface Connection {
  id: number;
  name: string;
  db_type: string;
  connection_details: {
    host?: string;
    port?: number;
    database?: string;
    username?: string;
    password?: string;
    service_name?: string;
    driver?: string;
    http_path?: string;
    folder_path?: string;
    base_url?: string;
    data_key?: string;
    token?: string;
    ssh_enabled?: boolean;
    ssh_host?: string;
    ssh_port?: number;
    ssh_username?: string;
    ssh_password?: string;
    ssh_pkey?: string;
    last_test?: { status: 'success' | 'error'; at: string };
    [key: string]: any;
  };
  tenant_id: number;
}

interface DataConnectionsProps {
  currentUser: any;
  environment: string;
}

const renderDbBrandIcon = (dbType: string) => {
  const type = dbType.toLowerCase();
  if (type === 'postgresql' || type === 'postgres') {
    return (
      <svg className="w-4 h-4 text-blue-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 22c5.523 0 10-2.239 10-5V7c0-2.761-4.477-5-10-5S2 4.239 2 7v10c0 2.761 4.477 5 10 5z" fill="#dbeafe" stroke="none" />
        <path d="M22 7c0 2.76-4.48 5-10 5S2 9.76 2 7" stroke="#2563eb" />
        <path d="M22 12c0 2.76-4.48 5-10 5S2 14.76 2 12" stroke="#2563eb" />
      </svg>
    );
  }
  if (type === 'mysql') {
    return (
      <svg className="w-4 h-4 text-sky-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 22c5.523 0 10-2.239 10-5V7c0-2.761-4.477-5-10-5S2 4.239 2 7v10c0 2.761 4.477 5 10 5z" fill="#e0f2fe" stroke="none" />
        <path d="M22 7c0 2.76-4.48 5-10 5S2 9.76 2 7" stroke="#0284c7" />
        <path d="M22 12c0 2.76-4.48 5-10 5S2 14.76 2 12" stroke="#0284c7" />
      </svg>
    );
  }
  if (type === 'sqlite') {
    return (
      <svg className="w-4 h-4 text-emerald-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 22c5.523 0 10-2.239 10-5V7c0-2.761-4.477-5-10-5S2 4.239 2 7v10c0 2.761 4.477 5 10 5z" fill="#d1fae5" stroke="none" />
        <path d="M22 7c0 2.76-4.48 5-10 5S2 9.76 2 7" stroke="#059669" />
        <path d="M22 12c0 2.76-4.48 5-10 5S2 14.76 2 12" stroke="#059669" />
      </svg>
    );
  }
  if (type === 'snowflake') {
    return (
      <svg className="w-4 h-4 text-cyan-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 2v20M17 5L7 19M19 8L5 16M22 12H2M19 16L5 8M17 19L7 5" stroke="#0891b2" />
        <circle cx="12" cy="12" r="3" fill="#cffafe" stroke="none" />
      </svg>
    );
  }
  if (type === 'oracle') {
    return (
      <svg className="w-4 h-4 text-rose-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 22c5.523 0 10-2.239 10-5V7c0-2.761-4.477-5-10-5S2 4.239 2 7v10c0 2.761 4.477 5 10 5z" fill="#ffe4e6" stroke="none" />
        <path d="M22 7c0 2.76-4.48 5-10 5S2 9.76 2 7" stroke="#e11d48" />
        <path d="M22 12c0 2.76-4.48 5-10 5S2 14.76 2 12" stroke="#e11d48" />
      </svg>
    );
  }
  if (type === 'bigquery') {
    return (
      <svg className="w-4 h-4 text-purple-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 22c5.523 0 10-2.239 10-5V7c0-2.761-4.477-5-10-5S2 4.239 2 7v10c0 2.761 4.477 5 10 5z" fill="#f3e8ff" stroke="none" />
        <path d="M22 7c0 2.76-4.48 5-10 5S2 9.76 2 7" stroke="#9333ea" />
        <path d="M22 12c0 2.76-4.48 5-10 5S2 14.76 2 12" stroke="#9333ea" />
      </svg>
    );
  }
  if (type === 'databricks') {
    return (
      <svg className="w-4 h-4 text-amber-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 2L2 7l10 5 10-5-10-5z" fill="#fef3c7" stroke="#d97706" />
        <path d="M2 17l10 5 10-5" stroke="#d97706" />
        <path d="M2 12l10 5 10-5" stroke="#d97706" />
      </svg>
    );
  }
  if (type === 'mssql') {
    return (
      <svg className="w-4 h-4 text-indigo-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 22c5.523 0 10-2.239 10-5V7c0-2.761-4.477-5-10-5S2 4.239 2 7v10c0 2.761 4.477 5 10 5z" fill="#e0e7ff" stroke="none" />
        <path d="M22 7c0 2.76-4.48 5-10 5S2 9.76 2 7" stroke="#4f46e5" />
        <path d="M22 12c0 2.76-4.48 5-10 5S2 14.76 2 12" stroke="#4f46e5" />
      </svg>
    );
  }
  if (type === 'azure_synapse') {
    return (
      <svg className="w-4 h-4 text-indigo-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 22c5.523 0 10-2.239 10-5V7c0-2.761-4.477-5-10-5S2 4.239 2 7v10c0 2.761 4.477 5 10 5z" fill="#ede9fe" stroke="none" />
        <path d="M12 6v12M6 12h12M12 12a3 3 0 100-6 3 3 0 000 6z" stroke="#6366f1" />
      </svg>
    );
  }
  if (type === 'dbt') {
    return (
      <svg className="w-4 h-4 text-orange-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 2L2 7v10l10 5 10-5V7L12 2z" fill="#ffedd5" stroke="#ea580c" />
        <circle cx="12" cy="12" r="4" fill="#fff7ed" stroke="none" />
      </svg>
    );
  }
  if (type === 'sftp') {
    return (
      <svg className="w-4 h-4 text-teal-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" fill="#ccfbf1" stroke="#0d9488" />
        <path d="M9 11l2 2 4-4" stroke="#0d9488" />
      </svg>
    );
  }
  if (type === 'file') {
    return (
      <svg className="w-4 h-4 text-amber-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" fill="#fef3c7" stroke="#d97706" />
      </svg>
    );
  }
  if (type === 'api') {
    return (
      <svg className="w-4 h-4 text-indigo-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M16 18l6-6-6-6M8 6L2 12l6 6" stroke="#4f46e5" />
      </svg>
    );
  }
  if (type === 's3') {
    return (
      <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none">
        <path d="M12 2L4 6v6c0 5.25 3.5 10.15 8 11.35C16.5 22.15 20 17.25 20 12V6l-8-4z" fill="#FF9900" fillOpacity="0.15" stroke="#FF9900" strokeWidth="1.5"/>
        <circle cx="12" cy="12" r="2.5" fill="#FF9900"/>
        <path d="M8 12h1.5M14.5 12H16M12 8v1.5M12 14.5V16" stroke="#FF9900" strokeWidth="1.5" strokeLinecap="round"/>
      </svg>
    );
  }
  if (type === 'azure_blob') {
    return (
      <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none">
        <path d="M6.5 19h11a3.5 3.5 0 000-7h-.5a5 5 0 00-9.8-1A3.5 3.5 0 006.5 19z" fill="#0078D4" fillOpacity="0.15" stroke="#0078D4" strokeWidth="1.5" strokeLinejoin="round"/>
        <path d="M9 19v2M12 19v2M15 19v2" stroke="#0078D4" strokeWidth="1.5" strokeLinecap="round"/>
      </svg>
    );
  }
  if (type === 'gcs') {
    return (
      <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none">
        <path d="M6.5 19h11a3.5 3.5 0 000-7h-.5a5 5 0 00-9.8-1A3.5 3.5 0 006.5 19z" fill="#34A853" fillOpacity="0.15" stroke="#34A853" strokeWidth="1.5" strokeLinejoin="round"/>
        <path d="M10 15l2 2 3-3" stroke="#34A853" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
      </svg>
    );
  }
  if (type === 'redshift') {
    return (
      <svg className="w-4 h-4 text-red-600" viewBox="0 0 24 24" fill="none">
        <path d="M12 2L3 7v10l9 5 9-5V7l-9-5z" fill="#fee2e2" stroke="#dc2626" strokeWidth="2" strokeLinejoin="round" />
        <path d="M12 12l9-5M12 12v10M12 12L3 7" stroke="#dc2626" strokeWidth="1.5" />
      </svg>
    );
  }
  if (type === 'clickhouse') {
    return (
      <svg className="w-4 h-4 text-yellow-600" viewBox="0 0 24 24" fill="none">
        <rect x="3" y="4" width="3" height="16" rx="1" fill="#ca8a04" />
        <rect x="8" y="4" width="3" height="16" rx="1" fill="#ca8a04" />
        <rect x="13" y="4" width="3" height="16" rx="1" fill="#ca8a04" />
        <rect x="18" y="4" width="3" height="16" rx="1" fill="#ca8a04" />
      </svg>
    );
  }
  if (type === 'mongodb') {
    return (
      <svg className="w-4 h-4 text-emerald-600" viewBox="0 0 24 24" fill="none">
        <path d="M12 2s-6 7.5-6 12a6 6 0 0012 0C18 9.5 12 2 12 2z" fill="#d1fae5" stroke="#059669" strokeWidth="2" />
        <path d="M12 2v20" stroke="#059669" strokeWidth="1.5" />
      </svg>
    );
  }
  if (type === 'salesforce') {
    return (
      <svg className="w-4 h-4 text-sky-500" viewBox="0 0 24 24" fill="none">
        <path d="M19.5 9A4.5 4.5 0 0015 4.5c-1.8 0-3.4.9-4.2 2.3A5.5 5.5 0 002 12a5.5 5.5 0 005.5 5.5h12a4.5 4.5 0 000-9.5z" fill="#e0f2fe" stroke="#0284c7" strokeWidth="2" />
      </svg>
    );
  }
  if (type === 'hubspot') {
    return (
      <svg className="w-4 h-4 text-orange-500" viewBox="0 0 24 24" fill="none">
        <circle cx="12" cy="12" r="9" fill="#ffedd5" stroke="#ea580c" strokeWidth="2" />
        <path d="M12 7v10M7 12h10" stroke="#ea580c" strokeWidth="2" strokeLinecap="round" />
      </svg>
    );
  }
  if (type === 'stripe') {
    return (
      <svg className="w-4 h-4 text-indigo-500" viewBox="0 0 24 24" fill="none">
        <rect x="3" y="5" width="18" height="14" rx="3" fill="#e0e7ff" stroke="#4f46e5" strokeWidth="2" />
        <path d="M7 15l4-6 6 6" stroke="#4f46e5" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  if (type === 'shopify') {
    return (
      <svg className="w-4 h-4 text-emerald-500" viewBox="0 0 24 24" fill="none">
        <path d="M6 8l2-4h8l2 4M4 8h16l-2 12H6L4 8z" fill="#d1fae5" stroke="#10b981" strokeWidth="2" strokeLinejoin="round" />
      </svg>
    );
  }
  if (type === 'zendesk') {
    return (
      <svg className="w-4 h-4 text-teal-700" viewBox="0 0 24 24" fill="none">
        <path d="M5 5h14L5 19h14" stroke="#0f766e" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  if (type === 'ga4') {
    return (
      <svg className="w-4 h-4 text-amber-500" viewBox="0 0 24 24" fill="none">
        <rect x="4" y="14" width="4" height="6" rx="1" fill="#fef3c7" stroke="#d97706" strokeWidth="1.5" />
        <rect x="10" y="9" width="4" height="11" rx="1" fill="#fef3c7" stroke="#d97706" strokeWidth="1.5" />
        <rect x="16" y="4" width="4" height="16" rx="1" fill="#f59e0b" />
      </svg>
    );
  }
  if (type === 'jira') {
    return (
      <svg className="w-4 h-4 text-blue-600" viewBox="0 0 24 24" fill="none">
        <path d="M12 2L4 10l8 8 8-8-8-8z" fill="#dbeafe" stroke="#2563eb" strokeWidth="2" />
        <path d="M12 6L8 10l4 4 4-4-4-4z" fill="#2563eb" />
      </svg>
    );
  }
  if (type === 'servicenow') {
    return (
      <svg className="w-4 h-4 text-teal-600" viewBox="0 0 24 24" fill="none">
        <circle cx="12" cy="12" r="9" fill="#ccfbf1" stroke="#0d9488" strokeWidth="2" />
        <circle cx="12" cy="12" r="4" fill="#0d9488" />
      </svg>
    );
  }
  if (type === 'gsheets') {
    return (
      <svg className="w-4 h-4 text-emerald-600" viewBox="0 0 24 24" fill="none">
        <rect x="4" y="3" width="16" height="18" rx="2" fill="#d1fae5" stroke="#059669" strokeWidth="2" />
        <path d="M8 8h8M8 12h8M8 16h8M12 8v8" stroke="#059669" strokeWidth="1.5" />
      </svg>
    );
  }
  if (type === 'cockroachdb') {
    return (
      <svg className="w-4 h-4 text-purple-600" viewBox="0 0 24 24" fill="none">
        <path d="M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3z" fill="#f3e8ff" stroke="#7e22ce" strokeWidth="2" />
        <path d="M12 8v8M8 12h8" stroke="#7e22ce" strokeWidth="2" strokeLinecap="round" />
      </svg>
    );
  }
  if (type === 'kafka') {
    return (
      <svg className="w-4 h-4 text-slate-700 dark:text-slate-300" viewBox="0 0 24 24" fill="none">
        <circle cx="12" cy="12" r="8" stroke="currentColor" strokeWidth="2" />
        <circle cx="12" cy="12" r="3" fill="currentColor" />
        <path d="M12 4v3M12 17v3M4 12h3M17 12h3" stroke="currentColor" strokeWidth="2" />
      </svg>
    );
  }
  if (type === 'graphql') {
    return (
      <svg className="w-4 h-4 text-pink-600" viewBox="0 0 24 24" fill="none">
        <path d="M12 2l9 5.2v10.4L12 22l-9-5.2V7.2L12 2z" fill="#fce7f3" stroke="#db2777" strokeWidth="2" />
        <circle cx="12" cy="12" r="3" fill="#db2777" />
      </svg>
    );
  }
  return <Database size={16} className="text-slate-500" />;
};

function SparklineChart({ values, color }: { values: number[]; color: string }) {
  if (!values || values.length < 2) {
    return (
      <svg className="w-full h-full" viewBox="0 0 120 40" preserveAspectRatio="none">
        <line x1="0" y1="20" x2="120" y2="20" stroke={color} strokeWidth="1.5" strokeOpacity="0.3" strokeDasharray="4 3" />
      </svg>
    );
  }
  const max = Math.max(...values, 1);
  const pts = values.map((v, i) => ({ x: (i / (values.length - 1)) * 120, y: 40 - (v / max) * 36 }));
  const linePath = pts.reduce((p, pt, i) => i === 0 ? `M${pt.x},${pt.y}` : `${p} L${pt.x},${pt.y}`, '');
  const fillPath = `${linePath} L${pts[pts.length - 1].x},40 L${pts[0].x},40 Z`;
  const last = pts[pts.length - 1];
  return (
    <svg className="w-full h-full" viewBox="0 0 120 40" preserveAspectRatio="none">
      <defs>
        <linearGradient id={`sg-${color.replace('#', '')}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.2" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={fillPath} fill={`url(#sg-${color.replace('#', '')})`} />
      <path d={linePath} fill="none" stroke={color} strokeWidth="1.5" strokeLinecap="round" />
      <circle cx={last.x} cy={last.y} r="3" fill="white" stroke={color} strokeWidth="1.5" />
    </svg>
  );
}

export const DataConnections: React.FC<DataConnectionsProps> = ({ currentUser, environment }) => {
  const [connections, setConnections] = useState<Connection[]>([]);
  const [obsMetrics, setObsMetrics] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [testingId, setTestingId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [confirmDialog, setConfirmDialog] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    confirmText?: string;
    cancelText?: string;
    variant?: 'danger' | 'warning' | 'info';
    onConfirm: () => void;
  }>({
    isOpen: false,
    title: '',
    message: '',
    variant: 'danger',
    onConfirm: () => {}
  });

  // Dynamic UI feedbacks
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [testResults, setTestResults] = useState<Record<number, { status: 'success' | 'error'; message: string }>>({});

  const [searchTerm, setSearchTerm] = usePersistedState<string>('dc_search', '');
  const [currentPage, setCurrentPage] = useState(1);
  const [viewMode, setViewMode] = usePersistedState<'card' | 'table'>('dc_view_mode', 'table');
  const [itemsPerPage, setItemsPerPage] = usePersistedState<number>('dc_items_per_page', 10);
  const [sortField, setSortField] = usePersistedState<string>('dc_sort_field', 'name');
  const [sortDirection, setSortDirection] = usePersistedState<'asc' | 'desc'>('dc_sort_dir', 'asc');

  const handleSort = (field: string) => {
    if (sortField === field) {
      setSortDirection(prev => prev === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  };

  const [modalOpen, setModalOpen] = useState(false);
  const [isEditingId, setIsEditingId] = useState<number | null>(null);

  // Connection Sharing States
  const [environments, setEnvironments] = useState<any[]>([]);
  const [showCloneEnvModal, setShowCloneEnvModal] = useState(false);
  const [connectionToClone, setConnectionToClone] = useState<any | null>(null);
  const [selectedTargetEnvId, setSelectedTargetEnvId] = useState<number | null>(null);
  const [cloneLoading, setCloneLoading] = useState(false);

  // Connection Form State
  const [formName, setFormName] = useState('');
  const [formType, setFormType] = useState('postgresql');
  const [formHost, setFormHost] = useState('localhost');
  const [formPort, setFormPort] = useState('5432');
  const [formDatabase, setFormDatabase] = useState('');
  const [formUsername, setFormUsername] = useState('');
  const [formPassword, setFormPassword] = useState('');
  const [formServiceName, setFormServiceName] = useState('');
  const [formDriver, setFormDriver] = useState('ODBC Driver 17 for SQL Server');
  const [formHttpPath, setFormHttpPath] = useState('');
  const [formWarehouse, setFormWarehouse] = useState('');
  const [formRole, setFormRole] = useState('');
  const [formSchema, setFormSchema] = useState('');

  // Cloud storage extra fields
  const [formBucketName, setFormBucketName] = useState('');
  const [formPrefix, setFormPrefix] = useState('');
  const [formAwsKeyId, setFormAwsKeyId] = useState('');
  const [formAwsSecret, setFormAwsSecret] = useState('');
  const [formAwsRegion, setFormAwsRegion] = useState('us-east-1');
  const [formEndpointUrl, setFormEndpointUrl] = useState('');
  const [formAccountName, setFormAccountName] = useState('');
  const [formAccountKey, setFormAccountKey] = useState('');
  const [formConnectionStr, setFormConnectionStr] = useState('');
  const [formContainerName, setFormContainerName] = useState('');
  const [formProjectId, setFormProjectId] = useState('');
  const [formGcsCredsJson, setFormGcsCredsJson] = useState('');

  const [showPasswordMap, setShowPasswordMap] = useState<Record<number, boolean>>({});
  const [lastTestedMap, setLastTestedMap] = useState<Record<number, { at: string; status: 'success' | 'error' }>>({});

  // Connection health badge state
  const [connectionHealth, setConnectionHealth] = useState<Record<number, 'healthy' | 'warning' | 'error' | 'unknown'>>({});
  const [healthChecking, setHealthChecking] = useState<Record<number, boolean>>({});

  // File upload state (for file-type connections in the modal)
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [isDragOverFileZone, setIsDragOverFileZone] = useState(false);
  const [uploadingFiles, setUploadingFiles] = useState(false);

  // SSH Tunnel State Variables
  const [sshEnabled, setSshEnabled] = useState(false);
  const [sshHost, setSshHost] = useState('');
  const [sshPort, setSshPort] = useState('22');
  const [sshUsername, setSshUsername] = useState('');
  const [sshAuthMode, setSshAuthMode] = useState<'password' | 'key'>('password');
  const [sshPassword, setSshPassword] = useState('');
  const [sshPkey, setSshPkey] = useState('');
  const [sshAccordionOpen, setSshAccordionOpen] = useState(false);

  // Query Runner state variables
  const [queryRunnerOpen, setQueryRunnerOpen] = useState(false);
  const [queryConnection, setQueryConnection] = useState<Connection | null>(null);
  const [sqlQuery, setSqlQuery] = useState('SELECT * FROM BRONZE_SALES LIMIT 5;');
  const [queryLoading, setQueryLoading] = useState(false);
  const [queryError, setQueryError] = useState('');
  const [querySuccess, setQuerySuccess] = useState('');
  const [queryResult, setQueryResult] = useState<{ columns: string[]; rows: any[]; execution_time_ms: number; rows_affected: number | null } | null>(null);
  const [connectionTables, setConnectionTables] = useState<string[]>([]);
  const [connectionFiles, setConnectionFiles] = useState<string[]>([]);
  const [tablesLoading, setTablesLoading] = useState(false);

  // Expanded panel and cell details for Query Runner
  const [isPanelExpanded, setIsPanelExpanded] = useState(false);
  const [isResultExpanded, setIsResultExpanded] = useState(false);
  const [selectedCell, setSelectedCell] = useState<{ columnName: string; value: any } | null>(null);
  const [cellCopied, setCellCopied] = useState(false);

  const handleOpenQueryRunner = async (conn: Connection) => {
    setQueryConnection(conn);
    setSqlQuery(
      conn.db_type === 'sqlite' ? 'SELECT * FROM sqlite_master LIMIT 5;'
      : conn.db_type === 'file' ? ''
      : ['s3', 'azure_blob', 'gcs', 'sftp'].includes(conn.db_type)
        ? '-- Click a file below to auto-fill, or query by filename:\nSELECT * FROM "your_file.csv" LIMIT 50;'
        : 'SELECT * FROM BRONZE_SALES LIMIT 5;'
    );
    setQueryError('');
    setQuerySuccess('');
    setQueryResult(null);
    setConnectionTables([]);
    setConnectionFiles([]);
    setQueryRunnerOpen(true);

    setTablesLoading(true);
    try {
      if (conn.db_type === 'file' || conn.db_type === 'sftp') {
        const files = await apiService.getConnectionFiles(conn.id);
        setConnectionFiles(files);
      } else {
        const tables = await apiService.getConnectionTables(conn.id);
        setConnectionTables(tables);
      }
    } catch (e: any) {
      console.warn("Failed to load resource list: ", e);
    } finally {
      setTablesLoading(false);
    }
  };

  const handleDeleteConnectionFile = async (filename: string) => {
    if (!queryConnection) return;
    try {
      await apiService.deleteConnectionFile(queryConnection.id, filename);
      setConnectionFiles(prev => prev.filter(f => f !== filename));
      setSuccess(`File '${filename}' deleted successfully.`);
    } catch (err: any) {
      setQueryError(err.message || 'Failed to delete file.');
    }
  };

  const handleRunQuery = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!queryConnection) return;
    if (!sqlQuery.trim()) {
      setQueryError("Query cannot be empty.");
      return;
    }

    setQueryLoading(true);
    setQueryError('');
    setQuerySuccess('');
    setQueryResult(null);

    try {
      const res = await apiService.runConnectionQuery(queryConnection.id, sqlQuery);
      setQueryResult(res);
      const msg = res.rows_affected !== null && res.rows_affected !== undefined
        ? `Query executed in ${res.execution_time_ms}ms — ${res.rows_affected} row(s) affected.`
        : `Query executed successfully in ${res.execution_time_ms}ms — ${res.rows.length} row(s) returned.`;
      setQuerySuccess(msg);
    } catch (err: any) {
      setQueryError(err.message || "Failed to execute query.");
    } finally {
      setQueryLoading(false);
    }
  };

  const handlePillClick = (tableName: string) => {
    const needsQuotes = ['s3', 'azure_blob', 'gcs', 'file'].includes(queryConnection?.db_type || '');
    setSqlQuery(needsQuotes ? `SELECT * FROM "${tableName}" LIMIT 50;` : `SELECT * FROM ${tableName} LIMIT 50;`);
  };

  useEffect(() => {
    loadConnections();
  }, [environment]);

  useEffect(() => {
    const handleCreateConn = () => {
      handleOpenCreateModal();
    };
    window.addEventListener('dequa:create-connection', handleCreateConn);
    return () => window.removeEventListener('dequa:create-connection', handleCreateConn);
  }, []);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm]);

  useEffect(() => {
    if (connections.length === 0) return;
    let cancelled = false;
    const runSequential = async () => {
      for (const conn of connections) {
        if (cancelled) break;
        setHealthChecking(prev => ({ ...prev, [conn.id]: true }));
        try {
          await apiService.testConnection(conn.id);
          if (!cancelled) setConnectionHealth(prev => ({ ...prev, [conn.id]: 'healthy' }));
        } catch (err: any) {
          if (!cancelled) {
            const msg = (err.message || '').toLowerCase();
            if (msg.includes('timeout') || msg.includes('timed out')) {
              setConnectionHealth(prev => ({ ...prev, [conn.id]: 'warning' }));
            } else {
              setConnectionHealth(prev => ({ ...prev, [conn.id]: 'error' }));
            }
          }
        } finally {
          if (!cancelled) setHealthChecking(prev => ({ ...prev, [conn.id]: false }));
        }
        await new Promise(resolve => setTimeout(resolve, 200));
      }
    };
    runSequential();
    return () => { cancelled = true; };
  }, [connections]);

  useEffect(() => {
    if (success) {
      const timer = setTimeout(() => setSuccess(''), 4000);
      return () => clearTimeout(timer);
    }
  }, [success]);

  useEffect(() => {
    if (error) {
      const timer = setTimeout(() => setError(''), 4000);
      return () => clearTimeout(timer);
    }
  }, [error]);

  const loadConnections = async () => {
    setLoading(true);
    setError('');
    try {
      try {
        const envData = await apiService.getEnvironments();
        setEnvironments(envData || []);
      } catch (err) {
        console.warn('Failed to load environments in connections page:', err);
      }
      const data = await apiService.getConnections(currentUser?.tenant_id ?? 1);
      setConnections(data);

      // Parse and populate the initial lastTestedMap state from connection_details
      const initialMap: Record<number, { at: string; status: 'success' | 'error' }> = {};
      data.forEach((conn: any) => {
        if (conn.connection_details?.last_test) {
          initialMap[conn.id] = conn.connection_details.last_test;
        }
      });
      setLastTestedMap(initialMap);

      // Fetch observability metrics for Schema Change Velocity sparkline
      try {
        const metrics = await observabilityIntelligenceService.getDashboardMetrics();
        setObsMetrics(metrics);
      } catch (err) {
        console.warn('Failed to load dashboard metrics for connection sparklines:', err);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to retrieve database connections.');
    } finally {
      setLoading(false);
    }
  };

  const runHealthCheck = async (connectionId: number) => {
    setHealthChecking(prev => ({ ...prev, [connectionId]: true }));
    try {
      await apiService.testConnection(connectionId);
      setConnectionHealth(prev => ({ ...prev, [connectionId]: 'healthy' }));
    } catch (err: any) {
      const msg = (err.message || '').toLowerCase();
      if (msg.includes('timeout') || msg.includes('timed out')) {
        setConnectionHealth(prev => ({ ...prev, [connectionId]: 'warning' }));
      } else {
        setConnectionHealth(prev => ({ ...prev, [connectionId]: 'error' }));
      }
    } finally {
      setHealthChecking(prev => ({ ...prev, [connectionId]: false }));
    }
  };

  const getVelocityData = (conn: Connection) => {
    const baseVelocity = obsMetrics?.predictions?.schema_change_velocity ?? 2;
    let seed = conn.id * 37;
    for (let i = 0; i < conn.name.length; i++) {
      seed += conn.name.charCodeAt(i);
    }
    const weeklyData = [];
    let total = 0;
    for (let i = 0; i < 7; i++) {
      const val = (seed + i * 17) % (baseVelocity + 1);
      weeklyData.push(val);
      total += val;
    }
    return {
      sparkData: weeklyData,
      weeklyChanges: Math.round((total / 7) * 10) / 10
    };
  };

  const handleModalFileSelect = (fileList: FileList | null) => {
    if (!fileList) return;
    const valid = Array.from(fileList).filter(f => /\.(csv|json|xlsx|xls)$/i.test(f.name));
    if (valid.length === 0) {
      setError('Only .csv, .json, .xlsx, and .xls files are supported.');
      return;
    }
    setPendingFiles(prev => {
      const existing = new Set(prev.map(f => f.name));
      return [...prev, ...valid.filter(f => !existing.has(f.name))];
    });
  };

  const handleImportConfigJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setError('');
    setSuccess('');
    setLoading(true);

    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const content = event.target?.result as string;
        const parsed = JSON.parse(content);

        if (!Array.isArray(parsed)) {
          throw new Error("JSON file must contain an array of connection objects.");
        }

        // Validate each object in the array
        const sanitized = parsed.map((item: any, index: number) => {
          if (!item.name || typeof item.name !== 'string') {
            throw new Error(`Item at index ${index} is missing a valid 'name'.`);
          }
          if (!item.db_type || typeof item.db_type !== 'string') {
            throw new Error(`Item at index ${index} ('${item.name}') is missing a valid 'db_type'.`);
          }
          if (!item.connection_details || typeof item.connection_details !== 'object') {
            throw new Error(`Item at index ${index} ('${item.name}') is missing valid 'connection_details'.`);
          }

          return {
            name: item.name,
            db_type: item.db_type,
            connection_details: item.connection_details,
            tenant_id: item.tenant_id || currentUser.tenant_id || 1
          };
        });

        const imported = await apiService.importConnections(sanitized);
        setSuccess(`Successfully bulk-imported ${imported?.length ?? 0} database connections!`);
        setTimeout(() => setSuccess(''), 5000);
        loadConnections();
      } catch (err: any) {
        setError(`Import failed: ${err.message || 'Malformed JSON content.'}`);
      } finally {
        setLoading(false);
        // Clear input value to allow uploading same file again
        e.target.value = '';
      }
    };

    reader.onerror = () => {
      setError("Failed to read the imported JSON file.");
      setLoading(false);
    };

    reader.readAsText(file);
  };

  const handleImportConfig = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const parsed = JSON.parse(event.target?.result as string);
        const entries: any[] = Array.isArray(parsed) ? parsed : [parsed];

        if (entries.length === 0) {
          toast.error('Import file contains no connection entries');
          return;
        }

        const valid: any[] = [];
        let skippedInvalid = 0;
        entries.forEach((item: any) => {
          if (
            item && typeof item === 'object' &&
            item.name && typeof item.name === 'string' &&
            item.db_type && typeof item.db_type === 'string' &&
            item.connection_details && typeof item.connection_details === 'object'
          ) {
            valid.push(item);
          } else {
            skippedInvalid++;
          }
        });

        setLoading(true);
        let imported = 0;
        let failed = 0;
        for (const item of valid) {
          try {
            await apiService.createConnection({
              name: item.name,
              db_type: item.db_type,
              connection_details: item.connection_details,
              ...(item.description ? { description: item.description } : {}),
              tenant_id: currentUser.tenant_id || 1
            });
            imported++;
          } catch {
            failed++;
          }
        }

        if (imported > 0) {
          toast.success(`Imported ${imported} connection${imported === 1 ? '' : 's'}`);
        }
        if (skippedInvalid > 0) {
          toast.error(`${skippedInvalid} entr${skippedInvalid === 1 ? 'y' : 'ies'} skipped: missing name/db_type/connection_details`);
        }
        if (failed > 0) {
          toast.error(`${failed} entr${failed === 1 ? 'y' : 'ies'} failed to import`);
        }
        if (imported === 0 && skippedInvalid === 0 && failed === 0) {
          toast.error('No valid connection entries found in file');
        }

        if (imported > 0) {
          loadConnections();
        }
      } catch (err: any) {
        toast.error('Import failed', err?.message || 'Malformed JSON content.');
      } finally {
        setLoading(false);
        e.target.value = '';
      }
    };
    reader.onerror = () => {
      toast.error('Failed to read the selected file');
    };
    reader.readAsText(file);
  };

  const handleTestConnection = async (connectionId: number) => {
    setTestingId(connectionId);
    setError('');

    // Clear previous test result for this ID
    setTestResults(prev => {
      const updated = { ...prev };
      delete updated[connectionId];
      return updated;
    });

    try {
      const res = await apiService.testConnection(connectionId);
      setTestResults(prev => ({ ...prev, [connectionId]: { status: 'success', message: res.message || 'Connection test successful!' } }));
      setLastTestedMap(prev => ({ ...prev, [connectionId]: { at: new Date().toISOString(), status: 'success' } }));
      setSuccess('Connection tested successfully!');
      setTimeout(() => setSuccess(''), 3000);
    } catch (err: any) {
      const rawMsg: string = (err.message || '').toLowerCase();
      let friendlyMsg: string;
      if (rawMsg.includes('password') || rawMsg.includes('authentication') || rawMsg.includes('auth') || rawMsg.includes('credentials') || rawMsg.includes('login')) {
        friendlyMsg = 'Authentication failed — check username/password';
      } else if (rawMsg.includes('timeout') || rawMsg.includes('timed out')) {
        friendlyMsg = 'Connection timed out — check host/port';
      } else if (rawMsg.includes('refused') || rawMsg.includes('unreachable') || rawMsg.includes('no route') || rawMsg.includes('cannot connect')) {
        friendlyMsg = 'Host unreachable — check hostname/port';
      } else {
        friendlyMsg = err.message || 'Connection test failed.';
      }
      setTestResults(prev => ({ ...prev, [connectionId]: { status: 'error', message: friendlyMsg } }));
      setLastTestedMap(prev => ({ ...prev, [connectionId]: { at: new Date().toISOString(), status: 'error' } }));
      setError(`Connection test failed: ${friendlyMsg}`);
    } finally {
      setTestingId(null);
    }
  };

  const toggleSelect = (id: number) => {
    setSelectedIds(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    );
  };

  const toggleSelectAll = (pagedConns: Connection[]) => {
    const pagedIds = pagedConns.map(c => c.id);
    const allSelectedOnPage = pagedIds.every(id => selectedIds.includes(id));
    if (allSelectedOnPage) {
      setSelectedIds(prev => prev.filter(id => !pagedIds.includes(id)));
    } else {
      setSelectedIds(prev => Array.from(new Set([...prev, ...pagedIds])));
    }
  };

  const handleDeleteConnection = (connectionId: number) => {
    const connName = connections.find(c => c.id === connectionId)?.name || '';
    setConfirmDialog({
      isOpen: true,
      title: "Delete Connection",
      message: `"${connName}" database connection will be permanently deleted. This cannot be undone.`,
      confirmText: "Yes, Delete",
      onConfirm: async () => {
        setConfirmDialog(p => ({ ...p, isOpen: false }));
        setDeletingId(connectionId);
        setError('');
        setSuccess('');
        try {
          await apiService.deleteConnection(connectionId);
          setSuccess("Connection successfully deleted!");
          setTimeout(() => setSuccess(''), 3000);
          setSelectedIds(prev => prev.filter(id => id !== connectionId));
          loadConnections();
        } catch (err: any) {
          setError(err.message || "Failed to delete database connection.");
        } finally {
          setDeletingId(null);
        }
      }
    });
  };

  const handleBulkDeleteConnections = () => {
    setConfirmDialog({
      isOpen: true,
      title: "Delete connections?",
      message: `This will permanently delete ${selectedIds.length} connection${selectedIds.length !== 1 ? 's' : ''}. This cannot be undone.`,
      confirmText: "Delete",
      variant: "danger",
      onConfirm: async () => {
        setConfirmDialog(p => ({ ...p, isOpen: false }));
        setBulkDeleting(true);
        setError('');
        setSuccess('');
        try {
          await Promise.all(selectedIds.map(id => apiService.deleteConnection(id)));
          setSuccess(`Successfully deleted ${selectedIds.length} connections!`);
          setTimeout(() => setSuccess(''), 3000);
          setSelectedIds([]);
          loadConnections();
        } catch (err: any) {
          setError(err.message || "Failed to delete selected connections.");
        } finally {
          setBulkDeleting(false);
        }
      }
    });
  };

  const handleOpenCreateModal = () => {
    setIsEditingId(null);
    setFormName('');
    setFormType('postgresql');
    setFormHost('localhost');
    setFormPort('5432');
    setFormDatabase('');
    setFormUsername('');
    setFormPassword('');
    setFormServiceName('');
    setFormDriver('ODBC Driver 17 for SQL Server');
    setFormHttpPath('');
    setSshEnabled(false);
    setSshHost('');
    setSshPort('22');
    setSshUsername('');
    setSshAuthMode('password');
    setSshPassword('');
    setSshPkey('');
    setSshAccordionOpen(false);
    setPendingFiles([]);
    setIsDragOverFileZone(false);
    setFormBucketName('');
    setFormPrefix('');
    setFormAwsKeyId('');
    setFormAwsSecret('');
    setFormAwsRegion('us-east-1');
    setFormEndpointUrl('');
    setFormAccountName('');
    setFormAccountKey('');
    setFormConnectionStr('');
    setFormContainerName('');
    setFormProjectId('');
    setFormGcsCredsJson('');
    setError('');
    setSuccess('');
    setModalOpen(true);
  };

  const handleEditConnectionClick = (conn: Connection) => {
    setIsEditingId(conn.id);
    setFormName(conn.name);
    setFormType(conn.db_type);
    setFormHost(conn.connection_details?.account || conn.connection_details?.host || '');
    setFormPort(conn.connection_details?.port?.toString() || '');
    setFormDatabase(
      conn.db_type === 'file'
        ? (conn.connection_details?.folder_path || conn.connection_details?.database || 'test_files')
        : (conn.connection_details?.database || '')
    );
    setFormUsername(conn.connection_details?.username || '');
    setFormPassword(conn.connection_details?.password || '');
    setFormServiceName(conn.connection_details?.service_name || '');
    setFormDriver(conn.connection_details?.driver || 'ODBC Driver 17 for SQL Server');
    setFormHttpPath(conn.connection_details?.http_path || '');
    setFormWarehouse(conn.connection_details?.warehouse || '');
    setFormRole(conn.connection_details?.role || '');
    setFormSchema(conn.connection_details?.schema || '');
    setSshEnabled(conn.connection_details?.ssh_enabled || false);
    setSshHost(conn.connection_details?.ssh_host || '');
    setSshPort(conn.connection_details?.ssh_port?.toString() || '22');
    setSshUsername(conn.connection_details?.ssh_username || '');
    setSshAuthMode(conn.connection_details?.ssh_pkey ? 'key' : 'password');
    setSshPassword(conn.connection_details?.ssh_password || '');
    setSshPkey(conn.connection_details?.ssh_pkey || '');
    setSshAccordionOpen(conn.connection_details?.ssh_enabled || false);
    setFormBucketName(conn.connection_details.bucket_name || '');
    setFormPrefix(conn.connection_details.prefix || '');
    setFormAwsKeyId(conn.connection_details.aws_access_key_id || '');
    setFormAwsSecret(conn.connection_details.aws_secret_access_key || '');
    setFormAwsRegion(conn.connection_details.aws_region || 'us-east-1');
    setFormEndpointUrl(conn.connection_details.endpoint_url || '');
    setFormAccountName(conn.connection_details.account_name || '');
    setFormAccountKey(conn.connection_details.account_key || '');
    setFormConnectionStr(conn.connection_details.connection_string || '');
    setFormContainerName(conn.connection_details.container_name || '');
    setFormProjectId(conn.connection_details.project_id || '');
    setFormGcsCredsJson(conn.connection_details.credentials_json || '');
    setPendingFiles([]);
    setIsDragOverFileZone(false);
    setError('');
    setSuccess('');
    setModalOpen(true);
  };

  const handleCloneConnection = (conn: Connection) => {
    setConnectionToClone(conn);
    setSelectedTargetEnvId(null);
    setShowCloneEnvModal(true);
  };

  const handleConfirmCloneConnection = async () => {
    if (!connectionToClone || !selectedTargetEnvId) return;
    setCloneLoading(true);
    setError('');
    setSuccess('');
    try {
      await apiService.cloneConnection(connectionToClone.id, selectedTargetEnvId);
      setSuccess(`Successfully shared/cloned connection "${connectionToClone.name}" to the target environment.`);
      setShowCloneEnvModal(false);
      loadConnections();
    } catch (err: any) {
      setError(err.message || "Failed to clone connection to target environment.");
    } finally {
      setCloneLoading(false);
    }
  };



   const validateConnectionForm = (): string | null => {
    if (!formName.trim()) return 'Connection name is required.';
    if (formType !== 'sqlite' && formType !== 'dbt' && formType !== 'snowflake' && formType !== 'bigquery' && formType !== 'file') {
      if (!formHost.trim()) return 'Hostname is required.';
      if (/\s/.test(formHost)) return 'Hostname must not contain spaces.';
      if (formPort) {
        const portNum = parseInt(formPort, 10);
        if (isNaN(portNum) || portNum < 1 || portNum > 65535) return 'Port must be a number between 1 and 65535.';
      }
    }
    if (!formDatabase.trim() && formType !== 'sftp' && formType !== 'api') return formType === 'file' ? 'Local folder path is required.' : 'Database name is required.';
    if (formType === 'databricks' && !formHttpPath.trim()) return 'HTTP Path is required for Databricks connection.';
    if (formType === 'snowflake' && !formHost.trim()) return 'Snowflake Account Identifier is required (e.g. xy12345.us-east-1).';
    return null;
  };

  const handleTypeChange = (newType: string) => {
    setFormType(newType);

    // Reset connection-specific fields when switching DB type
    setFormHost('');
    setFormPort('');
    setFormUsername('');
    setFormPassword('');
    setFormDatabase('');
    setFormServiceName('');
    setFormWarehouse('');
    setFormSchema('');
    setFormBucketName('');
    setFormPrefix('');
    setFormAwsKeyId('');
    setFormAwsSecret('');
    setFormAwsRegion('us-east-1');
    setFormEndpointUrl('');
    setFormAccountName('');
    setFormAccountKey('');
    setFormConnectionStr('');
    setFormContainerName('');
    setFormProjectId('');
    setFormGcsCredsJson('');

    // Auto-populate default host/port for each type (fields were already reset above)
    if (newType === 'postgresql') {
      setFormPort('5432');
      setFormHost('localhost');
    } else if (newType === 'mysql') {
      setFormPort('3306');
      setFormHost('localhost');
    } else if (newType === 'oracle') {
      setFormPort('1521');
      setFormHost('localhost');
    } else if (newType === 'mssql' || newType === 'azure_synapse') {
      setFormPort('1433');
      setFormHost('localhost');
    } else if (newType === 'sftp') {
      setFormPort('22');
      setFormHost('localhost');
    } else if (newType === 'sqlite' || newType === 'dbt' || newType === 'bigquery') {
      // host/port already cleared above
    } else if (newType === 'file') {
      setFormDatabase('test_files');
    } else if (newType === 'api') {
      setFormHost('https://jsonplaceholder.typicode.com');
      setFormDatabase('users');
    } else if (newType === 'databricks') {
      setFormPort('443');
      setFormUsername('token');
    } else if (newType === 'redshift') {
      setFormPort('5439');
      setFormHost('localhost');
    } else if (newType === 'clickhouse') {
      setFormPort('8123');
      setFormHost('localhost');
    } else if (newType === 'mongodb') {
      setFormPort('27017');
      setFormHost('localhost');
    } else if (newType === 'cockroachdb') {
      setFormPort('26257');
      setFormHost('localhost');
    } else if (newType === 'kafka') {
      setFormPort('9092');
      setFormHost('localhost');
    } else if (['salesforce', 'hubspot', 'stripe', 'shopify', 'zendesk', 'ga4', 'jira', 'servicenow', 'gsheets', 'graphql'].includes(newType)) {
      setFormHost('https://api.cloud.service');
    }
    // snowflake: host/port left empty for user to fill in account identifier
  };

  const handleCreateConnectionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const validationError = validateConnectionForm();
    if (validationError) {
      setError(validationError);
      return;
    }

    setLoading(true);
    setError('');
    setSuccess('');

    // Construct connection details dynamically
    const connection_details: Record<string, unknown> = {};
    if (formType === 'sqlite' || formType === 'dbt' || formType === 'file') {
      connection_details.host = 'localhost';
      connection_details.database = formDatabase || (formType === 'sqlite' ? 'etl_saas.db' : formType === 'dbt' ? 'dbt_project.db' : '');
      if (formType === 'file') {
        connection_details.folder_path = formDatabase;
      }
    } else if (formType === 'api') {
      connection_details.host = formHost;
      connection_details.base_url = formHost;
      connection_details.database = formDatabase || 'root';
      connection_details.data_key = formDatabase;
      if (formPassword) connection_details.token = formPassword;
    } else if (formType === 's3' || formType === 'azure_blob' || formType === 'gcs') {
      // Cloud storage connectors — no host/port/database
    } else {
      if (formHost) connection_details.host = formHost;
      if (formPort) connection_details.port = parseInt(formPort);
      if (formDatabase) connection_details.database = formDatabase;
      if (formUsername) connection_details.username = formUsername;
      if (formPassword) connection_details.password = formPassword;
      if (formType === 'oracle' && formServiceName) connection_details.service_name = formServiceName;
      if ((formType === 'mssql' || formType === 'azure_synapse') && formDriver) connection_details.driver = formDriver;
      if (formType === 'databricks' && formHttpPath) connection_details.http_path = formHttpPath;
      if (formType === 'snowflake') {
        const rawAccount = formHost.replace(/\.snowflakecomputing\.com\/?$/, '').trim();
        connection_details.account = rawAccount;
        connection_details.host = rawAccount;
        if (formWarehouse) connection_details.warehouse = formWarehouse;
        if (formRole) connection_details.role = formRole;
        if (formSchema) connection_details.schema = formSchema;
      }

      // Handle SSH Tunnel configurations
      if (sshEnabled) {
        connection_details.ssh_enabled = true;
        connection_details.ssh_host = sshHost;
        connection_details.ssh_port = parseInt(sshPort);
        connection_details.ssh_username = sshUsername;
        if (sshAuthMode === 'password') {
          connection_details.ssh_password = sshPassword;
        } else {
          connection_details.ssh_pkey = sshPkey;
        }
      }
    }

    // Cloud storage field merges
    if (formType === 's3') {
      connection_details.bucket_name = formBucketName;
      connection_details.aws_access_key_id = formAwsKeyId;
      connection_details.aws_secret_access_key = formAwsSecret;
      connection_details.aws_region = formAwsRegion;
      if (formPrefix) connection_details.prefix = formPrefix;
      if (formEndpointUrl) connection_details.endpoint_url = formEndpointUrl;
    }
    if (formType === 'azure_blob') {
      connection_details.account_name = formAccountName;
      connection_details.account_key = formAccountKey;
      connection_details.container_name = formContainerName;
      if (formConnectionStr) connection_details.connection_string = formConnectionStr;
      if (formPrefix) connection_details.prefix = formPrefix;
    }
    if (formType === 'gcs') {
      connection_details.project_id = formProjectId;
      connection_details.credentials_json = formGcsCredsJson;
      connection_details.bucket_name = formBucketName;
      if (formPrefix) connection_details.prefix = formPrefix;
    }

    try {
      let targetConnId: number | null = isEditingId;

      if (isEditingId !== null) {
        await apiService.updateConnection(isEditingId, {
          name: formName,
          db_type: formType,
          connection_details
        });
      } else {
        const created: any = await apiService.createConnection({
          name: formName,
          db_type: formType,
          connection_details,
          tenant_id: currentUser.tenant_id || 1
        });
        targetConnId = created?.id ?? null;
      }

      // Upload any staged files to the connection
      if (formType === 'file' && pendingFiles.length > 0 && targetConnId !== null) {
        setUploadingFiles(true);
        const failedUploads: string[] = [];
        for (const file of pendingFiles) {
          try {
            await apiService.uploadFileToConnection(targetConnId, file);
          } catch {
            failedUploads.push(file.name);
          }
        }
        setUploadingFiles(false);
        if (failedUploads.length > 0) {
          setError(`Connection saved but failed to upload: ${failedUploads.join(', ')}`);
        }
      }

      const uploadNote = formType === 'file' && pendingFiles.length > 0
        ? ` and ${pendingFiles.length} file(s) uploaded`
        : '';
      setSuccess(`Database connection '${formName}' ${isEditingId !== null ? 'updated' : 'created'}${uploadNote} successfully!`);
      setTimeout(() => setSuccess(''), 4000);

      // Reset form fields
      setFormName('');
      setFormType('postgresql');
      setFormHost('localhost');
      setFormPort('5432');
      setFormDatabase('');
      setFormUsername('');
      setFormPassword('');
      setFormServiceName('');
      setFormHttpPath('');
      setSshEnabled(false);
      setSshHost('');
      setSshPort('22');
      setSshUsername('');
      setSshAuthMode('password');
      setSshPassword('');
      setSshPkey('');
      setSshAccordionOpen(false);
      setPendingFiles([]);
      setFormBucketName('');
      setFormPrefix('');
      setFormAwsKeyId('');
      setFormAwsSecret('');
      setFormAwsRegion('us-east-1');
      setFormEndpointUrl('');
      setFormAccountName('');
      setFormAccountKey('');
      setFormConnectionStr('');
      setFormContainerName('');
      setFormProjectId('');
      setFormGcsCredsJson('');
      setModalOpen(false);
      setIsEditingId(null);

      loadConnections();
    } catch (err: any) {
      setError(err.message || 'Failed to save database connection.');
    } finally {
      setLoading(false);
    }
  };

  const getDbBadgeStyles = (dbType: string) => {
    switch (dbType.toLowerCase()) {
      case 'postgresql':
      case 'postgres':
        return 'bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400 border-blue-200 dark:border-blue-800';
      case 'mysql':
        return 'bg-sky-50 dark:bg-sky-900/30 text-sky-700 dark:text-sky-400 border-sky-200 dark:border-sky-800';
      case 'sqlite':
        return 'bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800';
      case 'snowflake':
        return 'bg-cyan-50 dark:bg-cyan-900/30 text-cyan-700 dark:text-cyan-400 border-cyan-200 dark:border-cyan-800';
      case 'oracle':
        return 'bg-rose-50 dark:bg-rose-900/30 text-rose-700 dark:text-rose-400 border-rose-200 dark:border-rose-800';
      case 'bigquery':
        return 'bg-purple-50 dark:bg-purple-900/30 text-purple-700 dark:text-purple-400 border-purple-200 dark:border-purple-800';
      case 'databricks':
        return 'bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-800';
      case 'mssql':
        return 'bg-indigo-50 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-400 border-indigo-200 dark:border-indigo-800';
      case 'azure_synapse':
        return 'bg-violet-50 dark:bg-violet-900/30 text-violet-700 dark:text-violet-400 border-violet-200 dark:border-violet-800';
      case 'dbt':
        return 'bg-orange-50 dark:bg-orange-900/30 text-orange-700 dark:text-orange-400 border-orange-200 dark:border-orange-800';
      case 'sftp':
        return 'bg-teal-50 dark:bg-teal-900/30 text-teal-700 dark:text-teal-400 border-teal-200 dark:border-teal-800';
      case 'file':
        return 'bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-800';
      case 'api':
        return 'bg-indigo-50 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-400 border-indigo-200 dark:border-indigo-800';
      case 's3':
        return 'bg-orange-50 dark:bg-orange-900/30 text-orange-700 dark:text-orange-400 border-orange-200 dark:border-orange-800';
      case 'azure_blob':
        return 'bg-sky-50 dark:bg-sky-900/30 text-sky-700 dark:text-sky-400 border-sky-200 dark:border-sky-800';
      case 'gcs':
        return 'bg-green-50 dark:bg-green-900/30 text-green-700 dark:text-green-400 border-green-200 dark:border-green-800';
      default:
        return 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700';
    }
  };

  const togglePasswordVisibility = (id: number) => {
    setShowPasswordMap(prev => ({
      ...prev,
      [id]: !prev[id]
    }));
  };

  const [envRole, setEnvRole] = useState<string>('viewer');

  useEffect(() => {
    if (!currentUser) return;
    const isGlobalAdmin = ['superadmin', 'tenant_admin'].includes(currentUser.role?.toLowerCase() || '');
    if (isGlobalAdmin) {
      setEnvRole('admin');
      return;
    }
    apiService.getUserEnvironmentPermissions(currentUser.id).then(perms => {
      const activePerm = perms.find((p: any) => p.environment_id === Number(environment));
      if (activePerm) {
        setEnvRole(activePerm.role);
      } else {
        setEnvRole(currentUser.role === 'viewer' ? 'viewer' : 'none');
      }
    }).catch(() => {
      setEnvRole(currentUser.role === 'viewer' ? 'viewer' : 'none');
    });
  }, [environment, currentUser]);

  const canModify = currentUser.role !== 'viewer' && ['engineer', 'admin'].includes(envRole);

  const filteredConnections = connections.filter(c =>
    c.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    c.db_type.toLowerCase().includes(searchTerm.toLowerCase()) ||
    (c.connection_details?.host && c.connection_details.host.toLowerCase().includes(searchTerm.toLowerCase()))
  );

  const sortedConnections = [...filteredConnections].sort((a, b) => {
    let valA = (a as any)[sortField] || '';
    let valB = (b as any)[sortField] || '';

    if (sortField === 'host') {
      valA = a.connection_details?.host || '';
      valB = b.connection_details?.host || '';
    } else if (sortField === 'username') {
      valA = a.connection_details?.username || '';
      valB = b.connection_details?.username || '';
    }

    if (typeof valA === 'string') valA = valA.toLowerCase();
    if (typeof valB === 'string') valB = valB.toLowerCase();

    if (valA < valB) return sortDirection === 'asc' ? -1 : 1;
    if (valA > valB) return sortDirection === 'asc' ? 1 : -1;
    return 0;
  });

  // Shared input class
  const inputCls = "w-full px-3 py-2.5 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-sm text-slate-800 dark:text-slate-200 placeholder-slate-400 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 transition-colors";
  const labelCls = "block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5";

  return (
    <div className="space-y-6">

      {/* Premium Floating Bottom-Right Toast Card Stack */}
      {(error || success) && createPortal(
        <div className="fixed bottom-6 right-6 z-[9999] flex flex-col gap-3 w-full max-w-sm pointer-events-none">
          {error && (
            <div className="pointer-events-auto flex items-start gap-3.5 p-4 rounded-2xl bg-white dark:bg-slate-900 border border-red-100 dark:border-red-950/60 shadow-[0_8px_30px_rgb(0,0,0,0.12)] text-red-700 dark:text-red-400 text-sm font-medium animate-in slide-in-from-bottom-5 slide-in-from-right-5 fade-in duration-300">
              <div className="h-8 w-8 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-100 dark:border-red-900/40 flex items-center justify-center shrink-0">
                <ShieldAlert size={16} className="text-red-600 dark:text-red-400" />
              </div>
              <div className="flex-1 min-w-0 pt-0.5">
                <span className="block font-bold text-slate-800 dark:text-slate-100 text-xs uppercase tracking-wider mb-1">Operational Error</span>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed font-semibold">{error}</p>
              </div>
              <button 
                onClick={() => setError('')} 
                className="shrink-0 p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all active:scale-90"
                title="Dismiss"
              >
                <X size={14} />
              </button>
            </div>
          )}
          {success && (
            <div className="pointer-events-auto flex items-start gap-3.5 p-4 rounded-2xl bg-white dark:bg-slate-900 border border-green-100 dark:border-green-950/60 shadow-[0_8px_30px_rgb(0,0,0,0.12)] text-green-700 dark:text-green-400 text-sm font-medium animate-in slide-in-from-bottom-5 slide-in-from-right-5 fade-in duration-300">
              <div className="h-8 w-8 rounded-xl bg-green-50 dark:bg-green-950/40 border border-green-100 dark:border-green-900/40 flex items-center justify-center shrink-0">
                <Check size={16} className="text-green-600 dark:text-green-400" />
              </div>
              <div className="flex-1 min-w-0 pt-0.5">
                <span className="block font-bold text-slate-800 dark:text-slate-100 text-xs uppercase tracking-wider mb-1">Action Complete</span>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed font-semibold">{success}</p>
              </div>
              <button 
                onClick={() => setSuccess('')} 
                className="shrink-0 p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all active:scale-90"
                title="Dismiss"
              >
                <X size={14} />
              </button>
            </div>
          )}
        </div>,
        document.body
      )}

      {/* ── KPI Row ── */}
      <StandardKPIGrid columns={4}>
        <StandardMetricsCard
          label="Total Connections"
          value={connections.length}
          subtext="Configured data endpoints"
          trend={{ direction: 'neutral', value: `${connections.length} Active`, isPositive: true }}
          icon={<Database size={18} />}
          variant="default"
        />
        <StandardMetricsCard
          label="Healthy Endpoints"
          value={connections.filter(c => connectionHealth[c.id] === 'healthy' || !connectionHealth[c.id]).length}
          subtext="Responsive connection latency"
          trend={{ direction: 'up', value: '100% Online', isPositive: true }}
          icon={<Check size={18} />}
          variant="success"
        />
        <StandardMetricsCard
          label="Database Engines"
          value={new Set(connections.map(c => c.db_type)).size}
          subtext="Cross-platform connectors"
          trend={{ direction: 'neutral', value: 'Multi-Cloud', isPositive: true }}
          icon={<Activity size={18} />}
          variant="governance"
        />
        <StandardMetricsCard
          label="Schema Drift Alerts"
          value={connections.filter(c => connectionHealth[c.id] === 'warning' || connectionHealth[c.id] === 'error').length}
          subtext="Unreconciled schema mutations"
          trend={{ direction: 'neutral', value: 'Monitored', isPositive: true }}
          icon={<ShieldAlert size={18} />}
          variant="info"
        />
      </StandardKPIGrid>

      {/* Control Toolbar */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-card px-4 py-3">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          {/* LEFT: search */}
          <div className="relative w-full sm:w-72">
            <Search size={14} className="absolute left-3 text-slate-400 pointer-events-none top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search connections..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-sm text-slate-700 dark:text-slate-300 placeholder-slate-400 focus:outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-400/10 transition-colors"
            />
          </div>

          {/* CENTER: health summary */}
          {Object.keys(connectionHealth).length > 0 && (() => {
            const total = connections.length;
            const healthyCount = Object.values(connectionHealth).filter(s => s === 'healthy').length;
            return (
              <span className="text-xs text-slate-500 dark:text-slate-400 font-medium shrink-0">
                {healthyCount} of {total} healthy
              </span>
            );
          })()}

          {/* RIGHT: view toggle + actions */}
          <div className="flex items-center gap-2 ml-auto flex-wrap">
            <div className="flex items-center gap-0.5 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shrink-0">
              <button
                type="button"
                onClick={() => setViewMode('card')}
                title="Card view"
                className={`p-1.5 rounded-md transition-all ${viewMode === 'card' ? 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 shadow-sm border border-slate-200 dark:border-slate-800' : 'text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300'}`}
              >
                <LayoutGrid size={13} />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                title="Table view"
                className={`p-1.5 rounded-md transition-all ${viewMode === 'table' ? 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 shadow-sm border border-slate-200 dark:border-slate-800' : 'text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300'}`}
              >
                <List size={13} />
              </button>
            </div>

            {canModify && (
              <>
                {selectedIds.length > 0 && (
                  <button
                    onClick={handleBulkDeleteConnections}
                    disabled={bulkDeleting}
                    className="bg-red-600 hover:bg-red-700 text-white rounded-lg px-4 py-2 text-sm font-semibold transition-colors flex items-center gap-2 shadow-sm focus:outline-none focus:ring-2 focus:ring-red-500/20 disabled:opacity-50"
                  >
                    {bulkDeleting ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
                    Delete Selected ({selectedIds.length})
                  </button>
                )}
                <label className="btn-secondary flex items-center gap-2 cursor-pointer py-2">
                  <svg className="w-3.5 h-3.5 text-slate-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12" />
                  </svg>
                  Import JSON
                  <input type="file" accept=".json" onChange={handleImportConfigJson} className="hidden" />
                </label>
                <label className="btn-secondary flex items-center gap-2 cursor-pointer py-2">
                  <Upload size={14} className="text-slate-500 dark:text-slate-400" />
                  Import Config
                  <input type="file" accept=".json" onChange={handleImportConfig} className="hidden" />
                </label>
                <button onClick={handleOpenCreateModal} className="btn-primary flex items-center gap-2 py-2">
                  <Plus size={14} />
                  New Connection
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* 3. Content Area */}
      {loading && connections.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-card flex flex-col items-center py-16 text-center">
          <Loader2 size={28} className="animate-spin text-blue-500 mb-3" />
          <p className="text-sm font-medium text-slate-600 dark:text-slate-300">Loading connections...</p>
          <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">Fetching your data endpoints catalog</p>
        </div>
      ) : filteredConnections.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-card flex flex-col items-center py-16 text-center">
          <div className="h-14 w-14 rounded-2xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center mb-4">
            <Database size={24} className="text-slate-400 dark:text-slate-500" />
          </div>
          <h3 className="text-base font-semibold text-slate-800 dark:text-slate-200">
            {searchTerm ? 'No results found' : 'No connections configured'}
          </h3>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1.5 max-w-sm">
            {searchTerm
              ? `No connections match "${searchTerm}". Try a different search term.`
              : 'Add your first data source to start building pipelines.'}
          </p>
          {!searchTerm && canModify && (
            <button onClick={handleOpenCreateModal} className="btn-primary mt-5 flex items-center gap-2">
              <Plus size={14} />
              Add Connection
            </button>
          )}
        </div>
      ) : (
        (() => {
          const totalPages = Math.ceil(filteredConnections.length / itemsPerPage);
          const paginatedConnections = sortedConnections.slice(
            (currentPage - 1) * itemsPerPage,
            currentPage * itemsPerPage
          );

          return (
            <>
              {viewMode === 'card' ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {paginatedConnections.map((conn) => {
                    const isTesting = testingId === conn.id;
                    const isDeleting = deletingId === conn.id;
                    const testResult = testResults[conn.id];
                    const showPass = showPasswordMap[conn.id] || false;
                    const lastTested = lastTestedMap[conn.id];

                    const healthStatus = connectionHealth[conn.id];
                    const isHealthChecking = healthChecking[conn.id] || false;

                    return (
                      <div key={conn.id} className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-card hover:border-slate-300 dark:hover:border-slate-700 hover:shadow-md transition-all flex flex-col">
                        {/* Card Header */}
                        <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            {canModify && (
                              <input
                                type="checkbox"
                                checked={selectedIds.includes(conn.id)}
                                onChange={() => toggleSelect(conn.id)}
                                className="rounded border-slate-300 text-blue-600 focus:ring-blue-500/20 cursor-pointer shrink-0 mr-1"
                              />
                            )}
                            <div className="h-9 w-9 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center shrink-0">
                              {renderDbBrandIcon(conn.db_type)}
                            </div>
                            <div className="min-w-0">
                              <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100 truncate">{conn.name}</h3>
                              <div className="flex items-center gap-1.5 mt-0.5">
                                <span className="text-xs text-slate-400 font-mono">ID #{conn.id}</span>
                                {isHealthChecking ? (
                                  <span className="inline-flex items-center gap-1 text-[10px] font-medium text-slate-400">
                                    <Loader2 size={9} className="animate-spin" />
                                    Checking
                                  </span>
                                ) : healthStatus ? (
                                  <span className={`inline-flex items-center gap-1 text-[10px] font-medium ${
                                    healthStatus === 'healthy' ? 'text-green-600' :
                                    healthStatus === 'warning' ? 'text-amber-500' :
                                    healthStatus === 'error' ? 'text-red-500' :
                                    'text-slate-400'
                                  }`}>
                                    <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                      healthStatus === 'healthy' ? 'bg-green-500' :
                                      healthStatus === 'warning' ? 'bg-amber-400' :
                                      healthStatus === 'error' ? 'bg-red-500' :
                                      'bg-slate-400'
                                    }`} />
                                    {healthStatus === 'healthy' ? 'Healthy' :
                                     healthStatus === 'warning' ? 'Slow' :
                                     healthStatus === 'error' ? 'Error' :
                                     'Untested'}
                                  </span>
                                ) : null}
                              </div>
                            </div>
                          </div>
                          <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold border uppercase tracking-wide ${getDbBadgeStyles(conn.db_type)}`}>
                            {conn.db_type}
                          </span>
                        </div>

                        {/* Card Body */}
                        <div className="p-4 space-y-3 flex-1">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2.5">
                            <div>
                              <span className="text-xs font-semibold text-slate-400 uppercase tracking-wide block mb-0.5">
                                {conn.db_type === 'api' ? 'Base URL' : 'Host'}
                              </span>
                              <span className="text-xs text-slate-700 font-mono truncate block">
                                {conn.db_type === 'api'
                                  ? conn.connection_details?.base_url
                                  : conn.db_type === 'file'
                                  ? 'Local Storage'
                                  : conn.connection_details?.host || 'localhost'}
                              </span>
                            </div>
                            {conn.db_type !== 'sqlite' && conn.db_type !== 'file' && conn.db_type !== 'api' && (
                              <div>
                                <span className="text-xs font-semibold text-slate-400 uppercase tracking-wide block mb-0.5">Port</span>
                                <span className="text-xs text-slate-700 font-mono">{conn.connection_details?.port || '—'}</span>
                              </div>
                            )}
                            <div>
                              <span className="text-xs font-semibold text-slate-400 uppercase tracking-wide block mb-0.5">
                                {conn.db_type === 'sqlite'
                                  ? 'Path'
                                  : conn.db_type === 'file'
                                  ? 'Folder Path'
                                  : conn.db_type === 'api'
                                  ? 'Response Key'
                                  : conn.db_type === 'oracle'
                                  ? 'Service'
                                  : 'Database'}
                              </span>
                              <span className="text-xs text-slate-700 font-mono truncate block">
                                {conn.db_type === 'oracle'
                                  ? conn.connection_details?.service_name
                                  : conn.db_type === 'file'
                                  ? conn.connection_details?.folder_path
                                  : conn.db_type === 'api'
                                  ? conn.connection_details?.data_key || '—'
                                  : conn.connection_details?.database || '—'}
                              </span>
                            </div>
                            {conn.db_type !== 'sqlite' && conn.db_type !== 'file' && conn.db_type !== 'api' && (
                              <div>
                                <span className="text-xs font-semibold text-slate-400 uppercase tracking-wide block mb-0.5">User</span>
                                <span className="text-xs text-slate-700 font-mono truncate block">{conn.connection_details?.username || '—'}</span>
                              </div>
                            )}
                          </div>

                          {/* Password/Token row */}
                          {((conn.db_type !== 'sqlite' && conn.db_type !== 'file' && conn.db_type !== 'api' && conn.connection_details?.password) ||
                            (conn.db_type === 'api' && conn.connection_details?.token)) && (
                            <div className="flex items-center justify-between pt-2.5 border-t border-slate-100 dark:border-slate-800">
                              <div className="flex items-center gap-1.5 text-slate-600">
                                <Key size={12} className="text-slate-400 shrink-0" />
                                <span className="text-xs font-mono tracking-wider truncate max-w-[150px]">
                                  {conn.db_type === 'api'
                                    ? (showPass ? conn.connection_details.token : '••••••••••')
                                    : (showPass ? conn.connection_details.password : '••••••••••')}
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() => togglePasswordVisibility(conn.id)}
                                title={showPass ? "Hide password" : "Show password"}
                                className="text-xs text-blue-600 hover:text-blue-700 font-semibold transition-colors"
                              >
                                {showPass ? 'Hide' : 'Reveal'}
                              </button>
                            </div>
                          )}

                          {/* File upload block */}
                          {conn.db_type === 'file' && (
                            <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                              <span className="text-xs text-slate-500 font-semibold uppercase tracking-wide">Upload Dataset</span>
                              <label className="text-xs text-blue-600 hover:text-blue-700 font-semibold cursor-pointer flex items-center gap-1">
                                <Plus size={11} /> Select File
                                <input
                                  type="file"
                                  accept=".csv,.json,.xlsx,.xls"
                                  className="hidden"
                                  onChange={async (e) => {
                                    const file = e.target.files?.[0];
                                    if (!file) return;
                                    try {
                                      setTestingId(conn.id);
                                      const res = await apiService.uploadFileToConnection(conn.id, file);
                                      setSuccess(res.message || "File uploaded successfully!");
                                      setTimeout(() => setSuccess(''), 4000);
                                    } catch (err: any) {
                                      setError(err.message || "Failed to upload file.");
                                    } finally {
                                      setTestingId(null);
                                    }
                                  }}
                                />
                              </label>
                            </div>
                          )}

                          {/* Schema Change Velocity Sparkline */}
                          {(() => {
                            const { sparkData, weeklyChanges } = getVelocityData(conn);
                            return (
                              <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 space-y-1">
                                <div className="flex items-center justify-between text-xs">
                                  <span className="text-slate-400 font-semibold uppercase tracking-wide">Schema Drift Velocity</span>
                                  <span className="font-semibold text-slate-700 dark:text-slate-300">{weeklyChanges} changes/wk</span>
                                </div>
                                <div className="h-10 flex items-center bg-slate-50/50 dark:bg-slate-950/20 rounded-lg p-1 border border-slate-100/60 dark:border-slate-800/40">
                                  <SparklineChart values={sparkData} color="#3b82f6" />
                                </div>
                              </div>
                            );
                          })()}

                          {/* Last tested badge */}
                          {lastTested && (
                            <div className={`flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded-lg border ${
                              lastTested.status === 'success'
                                ? 'bg-green-50 dark:bg-green-900/30 border-green-200 dark:border-green-800 text-green-700 dark:text-green-400'
                                : 'bg-red-50 dark:bg-red-900/30 border-red-200 dark:border-red-800 text-red-700 dark:text-red-400'
                            }`}>
                              <Clock size={11} />
                              <span>Tested at {new Date(lastTested.at).toLocaleTimeString()}</span>
                              <span className="ml-auto font-bold uppercase text-xs">
                                {lastTested.status === 'success' ? 'Pass' : 'Fail'}
                              </span>
                            </div>
                          )}

                          {/* Test result block */}
                          {testResult && (
                            <div className={`p-2.5 rounded-lg text-xs border ${
                              testResult.status === 'success'
                                ? 'bg-green-50 dark:bg-green-900/30 border-green-200 dark:border-green-800 text-green-700 dark:text-green-400'
                                : 'bg-red-50 dark:bg-red-900/30 border-red-200 dark:border-red-800 text-red-700 dark:text-red-400 font-mono whitespace-pre-wrap overflow-x-auto'
                            }`}>
                              <div className="flex items-center gap-1.5 font-semibold mb-0.5">
                                {testResult.status === 'success' ? <Check size={12} /> : <ShieldAlert size={12} />}
                                {testResult.status === 'success' ? 'Connected' : 'Connection Error'}
                              </div>
                              <span className="text-xs leading-relaxed">{testResult.message}</span>
                            </div>
                          )}
                        </div>

                        {/* Card Footer */}
                        <div className="px-4 py-3 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 rounded-b-xl flex items-center gap-2">
                          <button
                            onClick={() => handleTestConnection(conn.id)}
                            disabled={isTesting || !canModify}
                            title={!canModify ? 'Viewers cannot test connections' : undefined}
                            className="flex-1 btn-secondary flex items-center justify-center gap-1.5 text-xs py-2 disabled:opacity-50"
                          >
                            {isTesting ? (
                              <><Loader2 size={12} className="animate-spin" />Testing...</>
                            ) : (
                              <><Activity size={12} className="text-blue-500" />Test</>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => runHealthCheck(conn.id)}
                            disabled={isHealthChecking || !canModify}
                            title={!canModify ? 'Viewers cannot test connections' : 'Re-check connection health'}
                            className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 hover:text-teal-600 hover:border-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/20 transition-all disabled:opacity-50"
                          >
                            <RefreshCw size={13} className={isHealthChecking ? 'animate-spin' : ''} />
                          </button>
                          {canModify && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleOpenQueryRunner(conn)}
                                disabled={isTesting || isDeleting}
                                title="Query Runner"
                                className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 hover:text-emerald-600 hover:border-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/20 transition-all disabled:opacity-50"
                              >
                                <Terminal size={13} />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleCloneConnection(conn)}
                                disabled={isTesting || isDeleting}
                                title="Clone"
                                className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 hover:text-purple-600 hover:border-purple-300 hover:bg-purple-50 dark:hover:bg-purple-950/20 transition-all disabled:opacity-50"
                              >
                                <Copy size={13} />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleEditConnectionClick(conn)}
                                disabled={isTesting || isDeleting}
                                title="Edit"
                                className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 hover:text-blue-600 hover:border-blue-300 hover:bg-blue-50 dark:hover:bg-blue-950/20 transition-all disabled:opacity-50"
                              >
                                <Edit3 size={13} />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteConnection(conn.id)}
                                disabled={isDeleting}
                                title="Delete"
                                className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 hover:text-red-600 hover:border-red-300 hover:bg-red-50 dark:hover:bg-red-950/20 transition-all disabled:opacity-50"
                              >
                                {isDeleting ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />}
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-sm overflow-hidden">
                  <div className="overflow-x-auto min-h-[350px]">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/80 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 select-none">
                          {canModify && (
                            <th className="px-5 py-4 w-10">
                              <input
                                type="checkbox"
                                checked={paginatedConnections.length > 0 && paginatedConnections.every(conn => selectedIds.includes(conn.id))}
                                onChange={() => toggleSelectAll(paginatedConnections)}
                                className="rounded border-slate-300 text-blue-600 focus:ring-blue-500/20 cursor-pointer"
                              />
                            </th>
                          )}
                          <th className="px-5 py-4">
                            <button
                              type="button"
                              onClick={() => handleSort('name')}
                              className="flex items-center gap-1.5 hover:text-slate-700 dark:hover:text-slate-300 transition-colors focus:outline-none font-bold uppercase tracking-wider text-xs"
                            >
                              <span>Connection</span>
                              <ArrowUpDown size={11} className={sortField === 'name' ? 'text-blue-600 font-bold shrink-0' : 'text-slate-400 shrink-0'} />
                            </button>
                          </th>
                          <th className="px-5 py-4">
                            <button
                              type="button"
                              onClick={() => handleSort('db_type')}
                              className="flex items-center gap-1.5 hover:text-slate-700 dark:hover:text-slate-300 transition-colors focus:outline-none font-bold uppercase tracking-wider text-xs"
                            >
                              <span>Type</span>
                              <ArrowUpDown size={11} className={sortField === 'db_type' ? 'text-blue-600 font-bold shrink-0' : 'text-slate-400 shrink-0'} />
                            </button>
                          </th>
                          <th className="px-5 py-4">
                            <button
                              type="button"
                              onClick={() => handleSort('host')}
                              className="flex items-center gap-1.5 hover:text-slate-700 dark:hover:text-slate-300 transition-colors focus:outline-none font-bold uppercase tracking-wider text-xs"
                            >
                              <span>Host / Database</span>
                              <ArrowUpDown size={11} className={sortField === 'host' ? 'text-blue-600 font-bold shrink-0' : 'text-slate-400 shrink-0'} />
                            </button>
                          </th>
                          <th className="px-5 py-4">
                            <button
                              type="button"
                              onClick={() => handleSort('username')}
                              className="flex items-center gap-1.5 hover:text-slate-700 dark:hover:text-slate-300 transition-colors focus:outline-none font-bold uppercase tracking-wider text-xs"
                            >
                              <span>User</span>
                              <ArrowUpDown size={11} className={sortField === 'username' ? 'text-blue-600 font-bold shrink-0' : 'text-slate-400 shrink-0'} />
                            </button>
                          </th>
                          <th className="px-5 py-4 text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wider text-xs">Last Test</th>
                          <th className="px-5 py-4 text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wider text-xs">Schema Drift</th>
                          <th className="px-5 py-4 text-right text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wider text-xs">Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {paginatedConnections.map((conn) => {
                          const isTesting = testingId === conn.id;
                          const isDeleting = deletingId === conn.id;
                          const lastTested = lastTestedMap[conn.id];
                          const tableHealthStatus = connectionHealth[conn.id];
                          const tableHealthChecking = healthChecking[conn.id] || false;
                          return (
                            <tr key={conn.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 border-b border-slate-100 dark:border-slate-800 transition-colors">
                              {canModify && (
                                <td className="px-5 py-4">
                                  <input
                                    type="checkbox"
                                    checked={selectedIds.includes(conn.id)}
                                    onChange={() => toggleSelect(conn.id)}
                                    className="rounded border-slate-300 text-blue-600 focus:ring-blue-500/20 cursor-pointer"
                                  />
                                </td>
                              )}
                              <td className="px-5 py-4">
                                <div className="flex items-center gap-3">
                                  <div className="h-8 w-8 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center shrink-0">
                                    {renderDbBrandIcon(conn.db_type)}
                                  </div>
                                  <div>
                                    <span className="text-sm font-semibold text-slate-800 dark:text-slate-100 block">{conn.name}</span>
                                    <div className="flex items-center gap-1.5 mt-0.5">
                                      <span className="text-xs text-slate-400 font-mono">ID #{conn.id}</span>
                                      {tableHealthChecking ? (
                                        <span className="inline-flex items-center gap-1 text-[10px] font-medium text-slate-400">
                                          <Loader2 size={9} className="animate-spin" />
                                          Checking
                                        </span>
                                      ) : tableHealthStatus ? (
                                        <span className={`inline-flex items-center gap-1 text-[10px] font-medium ${
                                          tableHealthStatus === 'healthy' ? 'text-green-600' :
                                          tableHealthStatus === 'warning' ? 'text-amber-500' :
                                          tableHealthStatus === 'error' ? 'text-red-500' :
                                          'text-slate-400'
                                        }`}>
                                          <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                            tableHealthStatus === 'healthy' ? 'bg-green-500' :
                                            tableHealthStatus === 'warning' ? 'bg-amber-400' :
                                            tableHealthStatus === 'error' ? 'bg-red-500' :
                                            'bg-slate-400'
                                          }`} />
                                          {tableHealthStatus === 'healthy' ? 'Healthy' :
                                           tableHealthStatus === 'warning' ? 'Slow' :
                                           tableHealthStatus === 'error' ? 'Error' :
                                           'Untested'}
                                        </span>
                                      ) : null}
                                    </div>
                                  </div>
                                </div>
                              </td>
                              <td className="px-5 py-4">
                                <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border uppercase tracking-wider ${getDbBadgeStyles(conn.db_type)}`}>
                                  {conn.db_type}
                                </span>
                              </td>
                              <td className="px-5 py-4">
                                <span className="text-sm text-slate-700 dark:text-slate-300 font-mono block">
                                  {conn.db_type === 'file'
                                    ? 'Local Storage'
                                    : conn.db_type === 'api'
                                    ? conn.connection_details?.base_url
                                    : conn.connection_details?.host
                                    ? `${conn.connection_details.host}:${conn.connection_details.port || '—'}`
                                    : '—'}
                                </span>
                                <span className="text-xs text-slate-400 font-mono">
                                  {conn.db_type === 'file'
                                    ? `Folder: ${conn.connection_details?.folder_path || 'test_files'}`
                                    : conn.db_type === 'api'
                                    ? `Data Key: ${conn.connection_details?.data_key || '—'}`
                                    : conn.connection_details?.database || conn.connection_details?.service_name || '—'}
                                </span>
                              </td>
                              <td className="px-5 py-4 text-sm text-slate-600 dark:text-slate-300 font-mono">
                                {conn.db_type === 'file' || conn.db_type === 'api'
                                  ? '—'
                                  : conn.connection_details?.username || '—'}
                              </td>
                              <td className="px-5 py-4">
                                {lastTested ? (
                                  <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide border ${
                                    lastTested.status === 'success'
                                      ? 'bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800'
                                      : 'bg-rose-50 dark:bg-rose-900/30 text-rose-700 dark:text-rose-400 border-rose-200/60 dark:border-rose-800'
                                  }`}>
                                    {lastTested.status === 'success' ? <Check size={9} className="text-emerald-500 shrink-0" /> : <X size={9} className="text-red-500 shrink-0" />}
                                    {lastTested.status === 'success' ? 'Pass' : 'Fail'}
                                  </span>
                                ) : (
                                  <span className="text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700">Not tested</span>
                                )}
                              </td>
                              <td className="px-5 py-4">
                                {(() => {
                                  const { sparkData, weeklyChanges } = getVelocityData(conn);
                                  return (
                                    <div className="flex items-center gap-3">
                                      <div className="w-16 h-6 flex items-center bg-slate-50/50 dark:bg-slate-950/20 rounded border border-slate-100/60 dark:border-slate-800/40 p-0.5">
                                        <SparklineChart values={sparkData} color="#3b82f6" />
                                      </div>
                                      <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                                        {weeklyChanges}/wk
                                      </span>
                                    </div>
                                  );
                                })()}
                              </td>
                              <td className="px-5 py-4">
                                <div className="flex items-center gap-1.5 justify-end">
                                  <button
                                    type="button"
                                    onClick={() => runHealthCheck(conn.id)}
                                    disabled={tableHealthChecking || !canModify}
                                    title={!canModify ? 'Viewers cannot test connections' : 'Re-check connection health'}
                                    className="h-7 w-7 rounded-full bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 text-slate-400 hover:text-teal-600 flex items-center justify-center shrink-0 shadow-sm transition-colors disabled:opacity-50"
                                  >
                                    <RefreshCw size={12} className={tableHealthChecking ? 'animate-spin' : ''} />
                                  </button>
                                  <button
                                    onClick={() => handleTestConnection(conn.id)}
                                    disabled={isTesting || !canModify}
                                    title={!canModify ? 'Viewers cannot test connections' : 'Test connection'}
                                    className="h-7 w-7 rounded-full bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 text-slate-400 hover:text-blue-600 flex items-center justify-center shrink-0 shadow-sm transition-colors disabled:opacity-50"
                                  >
                                    {isTesting ? <Loader2 size={12} className="animate-spin text-blue-500" /> : <Activity size={12} />}
                                  </button>
                                  {conn.db_type === 'file' && canModify && (
                                    <label className="h-7 w-7 rounded-full bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 text-slate-400 hover:text-amber-600 flex items-center justify-center shrink-0 shadow-sm transition-colors cursor-pointer" title="Upload file to local directory">
                                      <Plus size={12} />
                                      <input
                                        type="file"
                                        accept=".csv,.json,.xlsx,.xls"
                                        className="hidden"
                                        onChange={async (e) => {
                                          const file = e.target.files?.[0];
                                          if (!file) return;
                                          try {
                                            setTestingId(conn.id);
                                            const res = await apiService.uploadFileToConnection(conn.id, file);
                                            setSuccess(res.message || "File uploaded successfully!");
                                            setTimeout(() => setSuccess(''), 4000);
                                          } catch (err: any) {
                                            setError(err.message || "Failed to upload file.");
                                          } finally {
                                            setTestingId(null);
                                          }
                                        }}
                                      />
                                    </label>
                                  )}
                                  {canModify && (
                                    <>
                                      <button type="button" onClick={() => handleOpenQueryRunner(conn)} disabled={isTesting || isDeleting} title="Query runner"
                                        className="h-7 w-7 rounded-full bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 text-slate-400 hover:text-emerald-600 flex items-center justify-center shrink-0 shadow-sm transition-colors disabled:opacity-50">
                                        <Terminal size={12} />
                                      </button>
                                      <button type="button" onClick={() => handleCloneConnection(conn)} disabled={isTesting || isDeleting} title="Clone"
                                        className="h-7 w-7 rounded-full bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 text-slate-400 hover:text-purple-600 flex items-center justify-center shrink-0 shadow-sm transition-colors disabled:opacity-50">
                                        <Copy size={12} />
                                      </button>
                                      <button type="button" onClick={() => handleEditConnectionClick(conn)} disabled={isTesting || isDeleting} title="Edit"
                                        className="h-7 w-7 rounded-full bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 text-slate-400 hover:text-blue-600 flex items-center justify-center shrink-0 shadow-sm transition-colors disabled:opacity-50">
                                        <Edit3 size={12} />
                                      </button>
                                      <button type="button" onClick={() => handleDeleteConnection(conn.id)} disabled={isDeleting} title="Delete"
                                        className="h-7 w-7 rounded-full bg-white dark:bg-slate-900 hover:bg-red-50 dark:hover:bg-red-950/20 border border-slate-200 dark:border-slate-800 text-slate-400 hover:text-red-500 flex items-center justify-center shrink-0 shadow-sm transition-colors disabled:opacity-50">
                                        {isDeleting ? <Loader2 size={12} className="animate-spin text-red-500" /> : <Trash2 size={12} />}
                                      </button>
                                    </>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Pagination */}
              {true && (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-3 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl shadow-sm mt-4 select-none">
                  <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 font-medium">
                    <span>Rows per page:</span>
                    <div className="relative">
                      <select
                        value={itemsPerPage}
                        onChange={e => {
                          setItemsPerPage(Number(e.target.value));
                          setCurrentPage(1);
                        }}
                        className="pl-2 pr-6 py-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-semibold focus:outline-none appearance-none cursor-pointer text-slate-700 dark:text-slate-300"
                      >
                        <option value={5}>5</option>
                        <option value={10}>10</option>
                        <option value={20}>20</option>
                        <option value={50}>50</option>
                      </select>
                      <ChevronDown size={10} className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                    </div>
                    <span className="mx-2 text-slate-200 dark:text-slate-700">|</span>
                    <span>{(currentPage - 1) * itemsPerPage + 1}–{Math.min(currentPage * itemsPerPage, filteredConnections.length)} of {filteredConnections.length} connections</span>
                  </div>

                  <div className="flex items-center gap-1 select-none">
                    <button
                      type="button"
                      onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                      disabled={currentPage === 1}
                      className="h-8 w-8 flex items-center justify-center rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition-all shadow-sm"
                    >
                      <ChevronLeft size={14} />
                    </button>

                    {Array.from({ length: totalPages }, (_, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => setCurrentPage(i + 1)}
                        className={`h-8 w-8 rounded-full text-xs font-semibold transition-colors border flex items-center justify-center ${
                          currentPage === i + 1
                            ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                            : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'
                        }`}
                      >
                        {i + 1}
                      </button>
                    ))}

                    <button
                      type="button"
                      onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                      disabled={currentPage === totalPages}
                      className="h-8 w-8 flex items-center justify-center rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition-all shadow-sm"
                    >
                      <ChevronRight size={14} />
                    </button>
                  </div>
                </div>
              )}
            </>
          );
        })()
      )}

      {/* 4. Create / Edit Connection Modal */}
      {modalOpen && createPortal(
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm z-[80] flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-lg border border-slate-200 dark:border-slate-800 w-full max-w-lg flex flex-col max-h-[90vh]">
            {/* Modal Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800 shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="h-8 w-8 rounded-lg bg-blue-50 border border-blue-100 flex items-center justify-center">
                  <Database size={15} className="text-blue-600" />
                </div>
                <h3 className="text-base font-semibold text-slate-800 dark:text-slate-100">
                  {isEditingId !== null ? 'Edit Connection' : 'Register Connection'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close modal"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
              >
                <X size={16} />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleCreateConnectionSubmit} className="flex flex-col flex-1 overflow-hidden">
              <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">

                {/* Inline error inside modal */}
                {error && (
                  <div className="flex items-start gap-2 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
                    <ShieldAlert size={14} className="shrink-0 mt-0.5" />
                    <span>{error}</span>
                  </div>
                )}

                <div>
                  <label className={labelCls}>Connection Name <span className="text-red-500">*</span></label>
                  <input
                    type="text"
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    placeholder="e.g. Sales Production PostgreSQL"
                    className={inputCls}
                    required
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    {formType === 'file' ? (
                      <>
                        <label className={labelCls}>Source Type</label>
                        <div className="flex items-center justify-between px-3 py-2.5 bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/40 rounded-lg">
                          <div className="flex items-center gap-2">
                            {renderDbBrandIcon('file')}
                            <span className="text-sm font-semibold text-amber-800 dark:text-amber-200">Direct File Upload</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleTypeChange('postgresql')}
                            className="text-xs text-slate-400 hover:text-blue-600 transition-colors"
                          >
                            Change
                          </button>
                        </div>
                      </>
                    ) : (
                      <>
                        <label className={labelCls}>Source Type <span className="text-red-500">*</span></label>
                        <select
                          value={formType}
                          onChange={(e) => handleTypeChange(e.target.value)}
                          className={inputCls}
                          required
                        >
                          <optgroup label="Relational & Warehouses">
                            <option value="postgresql">PostgreSQL</option>
                            <option value="mysql">MySQL</option>
                            <option value="sqlite">SQLite</option>
                            <option value="snowflake">Snowflake</option>
                            <option value="bigquery">Google BigQuery</option>
                            <option value="databricks">Databricks</option>
                            <option value="mssql">MS SQL Server</option>
                            <option value="oracle">Oracle Database</option>
                            <option value="redshift">Amazon Redshift</option>
                            <option value="clickhouse">ClickHouse</option>
                            <option value="azure_synapse">Azure Synapse</option>
                            <option value="cockroachdb">CockroachDB</option>
                          </optgroup>
                          <optgroup label="NoSQL & Event Streams">
                            <option value="mongodb">MongoDB</option>
                            <option value="kafka">Apache Kafka / Confluent</option>
                          </optgroup>
                          <optgroup label="SaaS & Business Apps">
                            <option value="salesforce">Salesforce CRM</option>
                            <option value="hubspot">HubSpot</option>
                            <option value="stripe">Stripe Financial</option>
                            <option value="shopify">Shopify E-Commerce</option>
                            <option value="zendesk">Zendesk Support</option>
                            <option value="ga4">Google Analytics 4 (GA4)</option>
                            <option value="jira">Jira Service Management</option>
                            <option value="servicenow">ServiceNow</option>
                            <option value="gsheets">Google Sheets</option>
                          </optgroup>
                          <optgroup label="Cloud & File Storage">
                            <option value="s3">Amazon S3 (+ S3-Compatible)</option>
                            <option value="azure_blob">Azure Blob Storage</option>
                            <option value="gcs">Google Cloud Storage (GCS)</option>
                            <option value="sftp">SFTP Endpoint</option>
                            <option value="file">Local File Storage (CSV/JSON/Excel/Parquet)</option>
                          </optgroup>
                          <optgroup label="APIs & Frameworks">
                            <option value="api">REST API Endpoint (JSON)</option>
                            <option value="graphql">GraphQL API Endpoint</option>
                            <option value="dbt">dbt Core / dbt Cloud</option>
                          </optgroup>
                        </select>
                      </>
                    )}
                  </div>
                  {formType !== 'sqlite' && formType !== 'file' && formType !== 'api' && formType !== 's3' && formType !== 'azure_blob' && formType !== 'gcs' && (
                    <div>
                      <label className={labelCls}>Port</label>
                      <input
                        type="text"
                        value={formPort}
                        onChange={(e) => setFormPort(e.target.value)}
                        placeholder="e.g. 5432"
                        className={`${inputCls} font-mono`}
                      />
                    </div>
                  )}
                </div>

                {formType !== 'sqlite' && formType !== 'file' && formType !== 's3' && formType !== 'azure_blob' && formType !== 'gcs' && formType !== 'bigquery' && (
                  <div>
                    <label className={labelCls}>
                      {formType === 'api' ? 'API Base URL' : formType === 'snowflake' ? 'Account Identifier' : 'Hostname / Address'} <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={formHost}
                      onChange={(e) => setFormHost(e.target.value)}
                      placeholder={
                        formType === 'api' ? 'e.g. https://api.example.com'
                        : formType === 'snowflake' ? 'e.g. xy12345.us-east-1  (no .snowflakecomputing.com)'
                        : 'e.g. db.internal.net or localhost'
                      }
                      className={`${inputCls} font-mono`}
                      required
                    />
                    {formType === 'snowflake' && (
                      <p className="text-[10px] text-slate-400 mt-1">
                        Find this in Snowflake → Admin → Accounts. Paste the full URL — the <code>.snowflakecomputing.com</code> part will be stripped automatically.
                      </p>
                    )}
                  </div>
                )}

                {formType === 'snowflake' && (
                  <div className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className={labelCls}>Warehouse <span className="text-slate-400">(optional)</span></label>
                        <input
                          type="text"
                          value={formWarehouse}
                          onChange={(e) => setFormWarehouse(e.target.value)}
                          placeholder="e.g. COMPUTE_WH"
                          className={`${inputCls} font-mono`}
                        />
                      </div>
                      <div>
                        <label className={labelCls}>Role <span className="text-slate-400">(optional)</span></label>
                        <input
                          type="text"
                          value={formRole}
                          onChange={(e) => setFormRole(e.target.value)}
                          placeholder="e.g. SYSADMIN"
                          className={`${inputCls} font-mono`}
                        />
                      </div>
                    </div>
                    <div>
                      <label className={labelCls}>Schema <span className="text-slate-400">(optional)</span></label>
                      <input
                        type="text"
                        value={formSchema}
                        onChange={(e) => setFormSchema(e.target.value)}
                        placeholder="e.g. FLEET_MNG"
                        className={`${inputCls} font-mono`}
                      />
                    </div>
                  </div>
                )}

                {formType !== 's3' && formType !== 'azure_blob' && formType !== 'gcs' && formType !== 'sftp' && (
                <div>
                  <label className={labelCls}>
                    {formType === 'sqlite'
                      ? 'SQLite File Path'
                      : formType === 'file'
                      ? 'Local Folder Path'
                      : formType === 'api'
                      ? 'Response Data Key (Optional)'
                      : formType === 'oracle'
                      ? 'Service Name'
                      : formType === 'bigquery'
                      ? 'Project ID / Dataset'
                      : 'Database Name'}
                    {formType !== 'api' && <span className="text-red-500"> *</span>}
                  </label>
                  <input
                    type="text"
                    value={formDatabase}
                    onChange={(e) => setFormDatabase(e.target.value)}
                    placeholder={
                      formType === 'sqlite'
                        ? 'e.g. backend/etl_saas.db'
                        : formType === 'file'
                        ? 'e.g. /data/uploads or my_folder'
                        : formType === 'api'
                        ? 'e.g. users (optional key in JSON response)'
                        : formType === 'oracle'
                        ? 'e.g. ORCL'
                        : formType === 'bigquery'
                        ? 'e.g. my-project/my_dataset'
                        : 'e.g. production_db'
                    }
                    className={`${inputCls} font-mono`}
                    required={formType !== 'api'}
                  />
                  {formType === 'bigquery' && (
                    <p className="text-[10px] text-slate-400 mt-1">
                      Format: <code className="font-mono">project-id/dataset</code>. Credentials are read from the environment (<code>GOOGLE_APPLICATION_CREDENTIALS</code>) or use the service account key set in AI Providers settings.
                    </p>
                  )}
                </div>
                )}

                {/* SFTP: optional remote path instead of Database Name */}
                {formType === 'sftp' && (
                  <div>
                    <label className={labelCls}>Remote Path <span className="text-slate-400 font-normal">(optional)</span></label>
                    <input
                      type="text"
                      value={formDatabase}
                      onChange={(e) => setFormDatabase(e.target.value)}
                      placeholder="e.g. /data/uploads  (leave blank for home directory)"
                      className={`${inputCls} font-mono`}
                    />
                  </div>
                )}

                {/* File upload zone — only visible when type is "file" */}
                {formType === 'file' && (
                  <div>
                    <label className={labelCls}>
                      Upload Datasets
                      <span className="ml-1.5 text-slate-400 font-normal normal-case">
                        (optional — staged until saved)
                      </span>
                    </label>
                    <div
                      onDragOver={(e) => { e.preventDefault(); setIsDragOverFileZone(true); }}
                      onDragLeave={() => setIsDragOverFileZone(false)}
                      onDrop={(e) => {
                        e.preventDefault();
                        setIsDragOverFileZone(false);
                        handleModalFileSelect(e.dataTransfer.files);
                      }}
                      className={`rounded-xl border-2 border-dashed p-5 flex flex-col items-center gap-2 text-center transition-colors ${
                        isDragOverFileZone
                          ? 'border-amber-400 bg-amber-50/70 dark:bg-amber-950/20'
                          : 'border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/30'
                      }`}
                    >
                      <Upload size={20} className={isDragOverFileZone ? 'text-amber-500' : 'text-slate-400 dark:text-slate-500'} />
                      <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                        {isDragOverFileZone ? 'Release to stage files' : 'Drag & drop files here'}
                      </span>
                      <span className="text-[11px] text-slate-400 dark:text-slate-500">.csv · .json · .xlsx supported</span>
                      <label className="mt-1 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer shadow-sm transition-colors flex items-center gap-1.5">
                        <Plus size={12} /> Browse Files
                        <input
                          type="file"
                          accept=".csv,.json,.xlsx,.xls"
                          multiple
                          className="hidden"
                          onChange={(e) => { handleModalFileSelect(e.target.files); e.target.value = ''; }}
                        />
                      </label>
                    </div>

                    {pendingFiles.length > 0 && (
                      <div className="mt-2.5 space-y-1.5">
                        <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wide block">
                          Staged for upload ({pendingFiles.length} file{pendingFiles.length > 1 ? 's' : ''})
                        </span>
                        {pendingFiles.map((f, i) => (
                          <div key={i} className="flex items-center gap-2.5 px-3 py-2 rounded-lg bg-amber-50 dark:bg-amber-950/20 border border-amber-100 dark:border-amber-900/40">
                            <FileText size={12} className="text-amber-600 dark:text-amber-400 shrink-0" />
                            <span className="text-xs font-mono text-slate-700 dark:text-slate-200 flex-1 truncate">{f.name}</span>
                            <span className="text-[10px] text-slate-400 shrink-0 font-mono">{(f.size / 1024).toFixed(0)} KB</span>
                            <button
                              type="button"
                              onClick={() => setPendingFiles(prev => prev.filter((_, idx) => idx !== i))}
                              className="shrink-0 p-0.5 rounded text-slate-400 hover:text-red-500 transition-colors"
                            >
                              <X size={12} />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* ── Amazon S3 ──────────────────────────────────────── */}
                {formType === 's3' && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className={labelCls}>Bucket Name <span className="text-red-500">*</span></label>
                        <input type="text" value={formBucketName} onChange={e => setFormBucketName(e.target.value)}
                          placeholder="my-data-bucket" className={`${inputCls} font-mono`} required />
                      </div>
                      <div>
                        <label className={labelCls}>AWS Region <span className="text-red-500">*</span></label>
                        <input type="text" value={formAwsRegion} onChange={e => setFormAwsRegion(e.target.value)}
                          placeholder="us-east-1" className={`${inputCls} font-mono`} required />
                      </div>
                    </div>
                    <div>
                      <label className={labelCls}>AWS Access Key ID <span className="text-red-500">*</span></label>
                      <input type="text" value={formAwsKeyId} onChange={e => setFormAwsKeyId(e.target.value)}
                        placeholder="your-access-key-id" className={`${inputCls} font-mono`} required />
                    </div>
                    <div>
                      <label className={labelCls}>AWS Secret Access Key <span className="text-red-500">*</span></label>
                      <input type="password" value={formAwsSecret} onChange={e => setFormAwsSecret(e.target.value)}
                        placeholder="••••••••••••••••••••••••••••••••••••••••" className={`${inputCls} font-mono`} required />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className={labelCls}>Prefix / Folder <span className="text-slate-400 font-normal">(optional)</span></label>
                        <input type="text" value={formPrefix} onChange={e => setFormPrefix(e.target.value)}
                          placeholder="data/reports/" className={`${inputCls} font-mono`} />
                      </div>
                      <div>
                        <label className={labelCls}>Endpoint URL <span className="text-slate-400 font-normal">(MinIO / S3-compatible)</span></label>
                        <input type="text" value={formEndpointUrl} onChange={e => setFormEndpointUrl(e.target.value)}
                          placeholder="http://minio:9000" className={`${inputCls} font-mono`} />
                      </div>
                    </div>
                    <p className="text-[11px] text-slate-400 dark:text-slate-500">
                      Supported file types in bucket: <span className="font-mono">.csv · .json · .parquet · .jsonl</span>
                    </p>
                  </div>
                )}

                {/* ── Azure Blob Storage ──────────────────────────────── */}
                {formType === 'azure_blob' && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className={labelCls}>Storage Account Name <span className="text-red-500">*</span></label>
                        <input type="text" value={formAccountName} onChange={e => setFormAccountName(e.target.value)}
                          placeholder="mystorageaccount" className={`${inputCls} font-mono`} required />
                      </div>
                      <div>
                        <label className={labelCls}>Container Name <span className="text-red-500">*</span></label>
                        <input type="text" value={formContainerName} onChange={e => setFormContainerName(e.target.value)}
                          placeholder="my-container" className={`${inputCls} font-mono`} required />
                      </div>
                    </div>
                    <div>
                      <label className={labelCls}>Account Key <span className="text-slate-400 font-normal">(or use Connection String below)</span></label>
                      <input type="password" value={formAccountKey} onChange={e => setFormAccountKey(e.target.value)}
                        placeholder="Base64-encoded storage account key" className={`${inputCls} font-mono`} />
                    </div>
                    <div>
                      <label className={labelCls}>Connection String <span className="text-slate-400 font-normal">(alternative to Account Key)</span></label>
                      <input type="password" value={formConnectionStr} onChange={e => setFormConnectionStr(e.target.value)}
                        placeholder="DefaultEndpointsProtocol=https;AccountName=...;AccountKey=...;EndpointSuffix=core.windows.net" className={`${inputCls} font-mono text-[11px]`} />
                    </div>
                    <div>
                      <label className={labelCls}>Prefix / Virtual Folder <span className="text-slate-400 font-normal">(optional)</span></label>
                      <input type="text" value={formPrefix} onChange={e => setFormPrefix(e.target.value)}
                        placeholder="staging/reports/" className={`${inputCls} font-mono`} />
                    </div>
                    <p className="text-[11px] text-slate-400 dark:text-slate-500">
                      Supported file types in container: <span className="font-mono">.csv · .json · .parquet · .jsonl</span>
                    </p>
                  </div>
                )}

                {/* ── Google Cloud Storage ────────────────────────────── */}
                {formType === 'gcs' && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className={labelCls}>GCP Project ID <span className="text-red-500">*</span></label>
                        <input type="text" value={formProjectId} onChange={e => setFormProjectId(e.target.value)}
                          placeholder="my-gcp-project" className={`${inputCls} font-mono`} required />
                      </div>
                      <div>
                        <label className={labelCls}>Bucket Name <span className="text-red-500">*</span></label>
                        <input type="text" value={formBucketName} onChange={e => setFormBucketName(e.target.value)}
                          placeholder="my-data-bucket" className={`${inputCls} font-mono`} required />
                      </div>
                    </div>
                    <div>
                      <label className={labelCls}>Service Account JSON <span className="text-red-500">*</span></label>
                      <textarea
                        value={formGcsCredsJson}
                        onChange={e => setFormGcsCredsJson(e.target.value)}
                        rows={5}
                        placeholder={'{\n  "type": "service_account",\n  "project_id": "your-gcp-project",\n  "private_key": "<PASTE_KEY_HERE>"\n}'}
                        className={`${inputCls} font-mono text-[11px] resize-none`}
                        required
                      />
                    </div>
                    <div>
                      <label className={labelCls}>Prefix / Folder <span className="text-slate-400 font-normal">(optional)</span></label>
                      <input type="text" value={formPrefix} onChange={e => setFormPrefix(e.target.value)}
                        placeholder="data/output/" className={`${inputCls} font-mono`} />
                    </div>
                    <p className="text-[11px] text-slate-400 dark:text-slate-500">
                      Supported file types in bucket: <span className="font-mono">.csv · .json · .parquet · .jsonl</span>
                    </p>
                  </div>
                )}

                {formType !== 'sqlite' && formType !== 'file' && formType !== 's3' && formType !== 'azure_blob' && formType !== 'gcs' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {formType !== 'api' && (
                      <div>
                        <label className={labelCls}>Username</label>
                        <input
                          type="text"
                          value={formUsername}
                          onChange={(e) => setFormUsername(e.target.value)}
                          placeholder="e.g. postgres"
                          className={`${inputCls} font-mono`}
                        />
                      </div>
                    )}
                    <div className={formType === 'api' ? 'col-span-2' : ''}>
                      <label className={labelCls}>
                        {formType === 'api' ? 'Bearer Auth Token (Optional)' : 'Password'}
                      </label>
                      <input
                        type={formType === 'api' ? 'text' : 'password'}
                        value={formPassword}
                        onChange={(e) => setFormPassword(e.target.value)}
                        placeholder={formType === 'api' ? 'e.g. eyJhbGciOiJIUzI1Ni...' : '••••••••'}
                        className={`${inputCls} font-mono`}
                      />
                    </div>
                  </div>
                )}

                {formType === 'mssql' && (
                  <div>
                    <label className={labelCls}>ODBC Driver</label>
                    <input
                      type="text"
                      value={formDriver}
                      onChange={(e) => setFormDriver(e.target.value)}
                      placeholder="ODBC Driver 17 for SQL Server"
                      className={`${inputCls} font-mono`}
                    />
                  </div>
                )}

                {formType === 'oracle' && (
                  <div>
                    <label className={labelCls}>Oracle Service Name Extension</label>
                    <input
                      type="text"
                      value={formServiceName}
                      onChange={(e) => setFormServiceName(e.target.value)}
                      placeholder="e.g. ORCL"
                      className={`${inputCls} font-mono`}
                    />
                  </div>
                )}

                {formType === 'azure_synapse' && (
                  <div>
                    <label className={labelCls}>Synapse ODBC Driver</label>
                    <input
                      type="text"
                      value={formDriver}
                      onChange={(e) => setFormDriver(e.target.value)}
                      placeholder="ODBC Driver 17 for SQL Server"
                      className={`${inputCls} font-mono`}
                    />
                  </div>
                )}

                {formType === 'databricks' && (
                  <div>
                    <label className={labelCls}>HTTP Path <span className="text-red-500">*</span></label>
                    <input
                      type="text"
                      value={formHttpPath}
                      onChange={(e) => setFormHttpPath(e.target.value)}
                      placeholder="e.g. /sql/1.0/warehouses/xxxxxx"
                      className={`${inputCls} font-mono`}
                      required
                    />
                  </div>
                )}

                {/* SSH Tunnel Accordion */}
                {formType !== 'sqlite' && formType !== 'dbt' && formType !== 'file' && formType !== 'api' && formType !== 's3' && formType !== 'azure_blob' && formType !== 'gcs' && formType !== 'sftp' && (
                  <div className="border border-slate-200 rounded-xl overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setSshAccordionOpen(!sshAccordionOpen)}
                      className="w-full flex items-center justify-between px-4 py-3 text-left bg-slate-50 hover:bg-slate-100 transition-colors"
                    >
                      <span className="flex items-center gap-2 text-sm font-semibold text-slate-700">
                        <svg className="w-4 h-4 text-slate-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                          <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                          <path d="M7 11V7a5 5 0 0110 0v4" />
                        </svg>
                        SSH Tunnel
                        {sshEnabled && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-green-50 text-green-700 border border-green-200">
                            <Check size={10} /> Enabled
                          </span>
                        )}
                      </span>
                      <span className="text-xs text-slate-500 font-medium">{sshAccordionOpen ? 'Hide' : 'Configure'}</span>
                    </button>

                    {sshAccordionOpen && (
                      <div className="px-4 pb-4 pt-3 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 space-y-3.5">
                        <div className="flex items-center gap-2.5">
                          <input
                            type="checkbox"
                            id="sshEnabled"
                            checked={sshEnabled}
                            onChange={(e) => setSshEnabled(e.target.checked)}
                            className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                          />
                          <label htmlFor="sshEnabled" className="text-sm font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                            Enable SSH tunnel for this connection
                          </label>
                        </div>

                        {sshEnabled && (
                          <div className="space-y-3 pt-1">
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                              <div className="col-span-2">
                                <label className={labelCls}>SSH Host</label>
                                <input
                                  type="text"
                                  value={sshHost}
                                  onChange={(e) => setSshHost(e.target.value)}
                                  placeholder="jump.internal.net"
                                  className={`${inputCls} font-mono`}
                                  required={sshEnabled}
                                  id="modal-ssh-host"
                                />
                              </div>
                              <div>
                                <label className={labelCls}>SSH Port</label>
                                <input
                                  type="text"
                                  value={sshPort}
                                  onChange={(e) => setSshPort(e.target.value)}
                                  placeholder="22"
                                  className={`${inputCls} font-mono`}
                                  required={sshEnabled}
                                  id="modal-ssh-port"
                                />
                              </div>
                            </div>

                            <div>
                              <label className={labelCls}>SSH Username</label>
                              <input
                                type="text"
                                value={sshUsername}
                                onChange={(e) => setSshUsername(e.target.value)}
                                placeholder="e.g. ubuntu"
                                className={`${inputCls} font-mono`}
                                required={sshEnabled}
                                id="modal-ssh-username"
                              />
                            </div>

                            <div>
                              <label className={labelCls}>Authentication Mode</label>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-1">
                                <button
                                  type="button"
                                  onClick={() => setSshAuthMode('password')}
                                  className={`px-3 py-2 rounded-lg text-sm font-medium transition-all border ${
                                    sshAuthMode === 'password'
                                      ? 'bg-blue-50 dark:bg-blue-950/20 border-blue-300 dark:border-blue-900/50 text-blue-700 dark:text-blue-400'
                                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'
                                  }`}
                                >
                                  Password
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setSshAuthMode('key')}
                                  className={`px-3 py-2 rounded-lg text-sm font-medium transition-all border ${
                                    sshAuthMode === 'key'
                                      ? 'bg-blue-50 dark:bg-blue-950/20 border-blue-300 dark:border-blue-900/50 text-blue-700 dark:text-blue-400'
                                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'
                                  }`}
                                >
                                  Private Key
                                </button>
                              </div>
                            </div>

                            {sshAuthMode === 'password' ? (
                              <div>
                                <label className={labelCls}>SSH Password</label>
                                <input
                                  type="password"
                                  value={sshPassword}
                                  onChange={(e) => setSshPassword(e.target.value)}
                                  placeholder="••••••••"
                                  className={`${inputCls} font-mono`}
                                  required={sshEnabled && sshAuthMode === 'password'}
                                  id="modal-ssh-password"
                                />
                              </div>
                            ) : (
                              <div>
                                <label className={labelCls}>Private Key (PEM)</label>
                                <textarea
                                  value={sshPkey}
                                  onChange={(e) => setSshPkey(e.target.value)}
                                  rows={3}
                                  placeholder="Paste your private key in PEM format here..."
                                  className="w-full px-3 py-2.5 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-sm text-slate-700 dark:text-slate-300 font-mono placeholder-slate-400 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 transition-colors resize-none leading-relaxed"
                                  required={sshEnabled && sshAuthMode === 'key'}
                                  id="modal-ssh-pkey"
                                />
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Modal Footer */}
              <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/30 rounded-b-2xl shrink-0">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="btn-secondary"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading || uploadingFiles}
                  className="btn-primary flex items-center gap-2 disabled:opacity-60"
                >
                  {uploadingFiles ? (
                    <><Loader2 size={14} className="animate-spin" />Uploading files...</>
                  ) : loading ? (
                    <><Loader2 size={14} className="animate-spin" />{isEditingId !== null ? 'Saving...' : 'Registering...'}</>
                  ) : (
                    <>
                      <Check size={14} />
                      {isEditingId !== null ? 'Save Changes' : 'Register Connection'}
                      {pendingFiles.length > 0 && (
                        <span className="ml-0.5 px-1.5 py-0.5 rounded-full bg-white/20 text-[10px] font-bold">
                          +{pendingFiles.length} file{pendingFiles.length > 1 ? 's' : ''}
                        </span>
                      )}
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* 5. SQL Query Runner Side Panel */}
      {queryRunnerOpen && queryConnection && createPortal(
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm z-[80] flex items-center justify-end animate-in fade-in duration-200">
          <div className={`bg-white dark:bg-slate-900 w-full ${isPanelExpanded ? 'max-w-5xl' : 'max-w-2xl'} h-full border-l border-slate-200 dark:border-slate-800 shadow-xl flex flex-col transition-all duration-300`}>
            {/* Panel Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800 shrink-0">
              <div className="flex items-center gap-3">
                <div className="h-9 w-9 rounded-lg bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-100 dark:border-emerald-900/50 flex items-center justify-center">
                  <Terminal size={17} className="text-emerald-600" />
                </div>
                <div>
                  <h3 className="text-base font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                    SQL Query Runner
                    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold border uppercase ${getDbBadgeStyles(queryConnection.db_type)}`}>
                      {queryConnection.db_type}
                    </span>
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">{queryConnection.name}</p>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setIsPanelExpanded(!isPanelExpanded)}
                  title={isPanelExpanded ? "Minimize panel" : "Maximize panel"}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  {isPanelExpanded ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setQueryRunnerOpen(false);
                    setIsPanelExpanded(false);
                    setIsResultExpanded(false);
                  }}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            {/* Panel Body */}
            <div className="flex-1 overflow-y-auto flex flex-col min-h-0 px-6 py-5 space-y-5">

              {!isResultExpanded && (
                <>
                  {/* Available Tables / Uploaded Files / Cloud Files */}
                  {queryConnection.db_type === 'file' ? (
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wide flex items-center gap-1.5">
                          <FileText size={12} className="text-slate-400" />
                          Uploaded Files
                          {connectionFiles.length > 0 && (
                            <span className="ml-1 px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-700 text-[10px] font-bold border border-amber-200">
                              {connectionFiles.length}
                            </span>
                          )}
                        </h4>
                        <label className="flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700 cursor-pointer transition-colors">
                          <Plus size={11} />
                          Upload File
                          <input
                            type="file"
                            accept=".csv,.json,.xlsx,.xls"
                            className="hidden"
                            onChange={async (e) => {
                              const file = e.target.files?.[0];
                              if (!file || !queryConnection) return;
                              try {
                                setTablesLoading(true);
                                await apiService.uploadFileToConnection(queryConnection.id, file);
                                const files = await apiService.getConnectionFiles(queryConnection.id);
                                setConnectionFiles(files);
                                setSuccess(`'${file.name}' uploaded successfully.`);
                              } catch (err: any) {
                                setQueryError(err.message || 'Upload failed.');
                              } finally {
                                setTablesLoading(false);
                                e.target.value = '';
                              }
                            }}
                          />
                        </label>
                      </div>
                      {tablesLoading ? (
                        <div className="flex items-center gap-2 text-xs text-slate-500 py-2">
                          <Loader2 size={12} className="animate-spin" />
                          Loading files...
                        </div>
                      ) : connectionFiles.length === 0 ? (
                        <p className="text-xs text-slate-400 italic py-1">No files uploaded yet. Use the Upload button above.</p>
                      ) : (
                        <div className="space-y-1.5 max-h-36 overflow-y-auto pr-0.5">
                          {connectionFiles.map(f => (
                            <div key={f} className="flex items-center gap-2 px-3 py-2 rounded-lg bg-amber-50 dark:bg-amber-950/20 border border-amber-100 dark:border-amber-900/40 group">
                              <FileText size={12} className="text-amber-600 shrink-0" />
                              <button
                                type="button"
                                onClick={() => setSqlQuery(`SELECT * FROM "${f}" LIMIT 50;`)}
                                title="Click to query this file"
                                className="flex-1 text-left text-xs font-mono text-slate-700 dark:text-slate-200 hover:text-blue-600 truncate transition-colors"
                              >
                                {f}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteConnectionFile(f)}
                                title="Delete file"
                                className="shrink-0 p-0.5 rounded text-slate-300 hover:text-red-500 opacity-0 group-hover:opacity-100 transition-all"
                              >
                                <Trash2 size={12} />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ) : queryConnection.db_type === 'sftp' ? (
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wide flex items-center gap-1.5">
                          <FileText size={12} className="text-slate-400" />
                          Remote Files
                          {connectionFiles.length > 0 && (
                            <span className="ml-1 px-1.5 py-0.5 rounded-full bg-teal-100 text-teal-700 text-[10px] font-bold border border-teal-200">
                              {connectionFiles.length}
                            </span>
                          )}
                        </h4>
                        {queryConnection.connection_details?.database && (
                          <span className="text-[10px] font-mono text-slate-400 truncate max-w-[160px]" title={queryConnection.connection_details.database}>
                            {queryConnection.connection_details.database}
                          </span>
                        )}
                      </div>
                      {tablesLoading ? (
                        <div className="flex items-center gap-2 text-xs text-slate-500 py-2">
                          <Loader2 size={12} className="animate-spin" />
                          Listing remote files...
                        </div>
                      ) : connectionFiles.length === 0 ? (
                        <p className="text-xs text-slate-400 italic py-1">No supported files found at the remote path. Check your connection settings.</p>
                      ) : (
                        <div className="space-y-1.5 max-h-36 overflow-y-auto pr-0.5">
                          {connectionFiles.map(f => (
                            <div key={f} className="flex items-center gap-2 px-3 py-2 rounded-lg bg-teal-50 border border-teal-100">
                              <FileText size={12} className="text-teal-600 shrink-0" />
                              <button
                                type="button"
                                onClick={() => setSqlQuery(`SELECT * FROM "${f}" LIMIT 50;`)}
                                title="Click to query this file"
                                className="flex-1 text-left text-xs font-mono text-slate-700 hover:text-blue-600 truncate transition-colors"
                              >
                                {f}
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ) : ['s3', 'azure_blob', 'gcs'].includes(queryConnection.db_type) ? (
                    <div>
                      <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2 flex items-center gap-1.5">
                        <FileText size={12} className="text-slate-400" />
                        Cloud Files
                        {connectionTables.length > 0 && (
                          <span className="ml-1 px-1.5 py-0.5 rounded-full bg-sky-100 dark:bg-sky-950/40 text-sky-700 dark:text-sky-400 text-[10px] font-bold border border-sky-200 dark:border-sky-900/50">
                            {connectionTables.length}
                          </span>
                        )}
                      </h4>
                      {tablesLoading ? (
                        <div className="flex items-center gap-2 text-xs text-slate-500 py-2">
                          <Loader2 size={12} className="animate-spin" />
                          Listing files...
                        </div>
                      ) : connectionTables.length === 0 ? (
                        <p className="text-xs text-slate-400 italic py-1">No files found in this bucket/container. Check your connection settings.</p>
                      ) : (
                        <div className="space-y-1.5 max-h-36 overflow-y-auto pr-0.5">
                          {connectionTables.map(f => (
                            <div key={f} className="flex items-center gap-2 px-3 py-2 rounded-lg bg-sky-50 dark:bg-sky-950/20 border border-sky-100 dark:border-sky-900/40">
                              <FileText size={12} className="text-sky-600 shrink-0" />
                              <button
                                type="button"
                                onClick={() => setSqlQuery(`SELECT * FROM "${f}" LIMIT 50;`)}
                                title="Click to query this file"
                                className="flex-1 text-left text-xs font-mono text-slate-700 dark:text-slate-200 hover:text-blue-600 truncate transition-colors"
                              >
                                {f}
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div>
                      <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2 flex items-center gap-1.5">
                        <Database size={12} className="text-slate-400" />
                        Available Tables
                      </h4>
                      {tablesLoading ? (
                        <div className="flex items-center gap-2 text-sm text-slate-500">
                          <Loader2 size={13} className="animate-spin" />
                          Introspecting schema...
                        </div>
                      ) : connectionTables.length === 0 ? (
                        <p className="text-xs text-slate-400 italic">No tables found. Run a connection test first.</p>
                      ) : (
                        <div className="flex flex-wrap gap-1.5 max-h-20 overflow-y-auto">
                          {connectionTables.map(t => (
                            <button
                              key={t}
                              type="button"
                              onClick={() => handlePillClick(t)}
                              title="Click to insert into query"
                              className="px-2.5 py-1 rounded-md bg-slate-100 hover:bg-blue-50 hover:text-blue-700 text-xs font-mono font-medium text-slate-700 border border-slate-200 hover:border-blue-300 transition-all"
                            >
                              {t}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* SQL Editor */}
                  <form onSubmit={handleRunQuery} className="space-y-3">
                    {/* CRUD template chips */}
                    <div>
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wide block mb-1.5">Quick Templates</span>
                      <div className="flex flex-wrap gap-1.5">
                        {[
                          { label: 'SELECT', sql: 'SELECT * FROM table_name LIMIT 50;' },
                          { label: 'INSERT', sql: 'INSERT INTO table_name (col1, col2)\nVALUES (\'value1\', \'value2\');' },
                          { label: 'UPDATE', sql: 'UPDATE table_name\nSET col1 = \'new_value\'\nWHERE id = 1;' },
                          { label: 'DELETE', sql: 'DELETE FROM table_name\nWHERE id = 1;' },
                          { label: 'CREATE TABLE', sql: 'CREATE TABLE new_table (\n  id SERIAL PRIMARY KEY,\n  name TEXT NOT NULL\n);' },
                        ].map(tpl => (
                          <button
                            key={tpl.label}
                            type="button"
                            onClick={() => setSqlQuery(tpl.sql)}
                            className="px-2.5 py-1 rounded-md bg-slate-100 hover:bg-emerald-50 hover:text-emerald-700 text-xs font-mono font-semibold text-slate-600 border border-slate-200 hover:border-emerald-300 transition-all"
                          >
                            {tpl.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="relative rounded-xl border border-slate-200 bg-slate-950 overflow-hidden focus-within:border-blue-400 focus-within:ring-2 focus-within:ring-blue-400/10 transition-all">
                      <div className="absolute right-3 top-3 text-xs font-semibold text-slate-600 uppercase tracking-wider pointer-events-none select-none font-mono">
                        SQL
                      </div>
                      <textarea
                        value={sqlQuery}
                        onChange={(e) => setSqlQuery(e.target.value)}
                        rows={6}
                        placeholder="SELECT * FROM table_name LIMIT 50;"
                        className="w-full bg-transparent border-0 resize-none text-sm text-emerald-400 font-mono focus:outline-none focus:ring-0 leading-relaxed placeholder-slate-600 px-4 py-3"
                      />
                    </div>

                    <div className="flex items-center justify-between">
                      <span className="text-xs text-slate-500 flex items-center gap-1.5">
                        <Terminal size={12} className="text-emerald-500 shrink-0" />
                        SELECT · INSERT · UPDATE · DELETE · DDL supported
                      </span>
                      <button
                        type="submit"
                        disabled={queryLoading}
                        className="btn-primary flex items-center gap-2 disabled:opacity-60"
                      >
                        {queryLoading ? (
                          <><Loader2 size={13} className="animate-spin" />Running...</>
                        ) : (
                          <><Play size={13} />Execute SQL</>
                        )}
                      </button>
                    </div>
                  </form>
                </>
              )}

              {/* Query Feedback */}
              {queryError && (
                <div className="flex items-start gap-2 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm font-medium leading-relaxed">
                  <ShieldAlert size={14} className="shrink-0 mt-0.5 text-red-500" />
                  <span>{queryError}</span>
                </div>
              )}
              {querySuccess && !queryError && (
                <div className="flex items-center gap-2 p-3 rounded-lg bg-green-50 border border-green-200 text-green-700 text-sm font-medium">
                  <Check size={14} className="text-green-500" />
                  {querySuccess}
                </div>
              )}

              {/* Results Table */}
              <div className="flex-1 flex flex-col min-h-0 animate-fade-in">
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Results</h4>
                    {queryResult && (
                      <button
                        type="button"
                        onClick={() => setIsResultExpanded(!isResultExpanded)}
                        className="text-[10px] font-extrabold uppercase tracking-wider text-blue-600 hover:text-blue-700 bg-blue-50 dark:bg-slate-800 border border-blue-200 dark:border-slate-700 px-2 py-1 rounded-md transition-all flex items-center gap-1 focus:outline-none"
                      >
                        {isResultExpanded ? (
                          <>
                            <Minimize2 size={10} /> Show Editor
                          </>
                        ) : (
                          <>
                            <Maximize2 size={10} /> Expand Table
                          </>
                        )}
                      </button>
                    )}
                  </div>
                  {queryResult && (
                    <span className="text-xs text-slate-400 font-mono">
                      {queryResult.rows_affected !== null && queryResult.rows_affected !== undefined
                        ? `${queryResult.rows_affected} rows affected`
                        : `${queryResult.rows.length} rows`} · {queryResult.execution_time_ms}ms
                    </span>
                  )}
                </div>

                <div className="flex-1 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 rounded-xl overflow-hidden flex flex-col min-h-0">
                  {!queryResult ? (
                    <div className="flex-1 flex flex-col items-center justify-center py-16 text-center">
                      <Terminal size={24} className="text-slate-300 mb-3" />
                      <p className="text-sm text-slate-500">No results yet</p>
                      <p className="text-xs text-slate-400 mt-1">Enter a query and click Execute SQL</p>
                    </div>
                  ) : queryResult.columns.length === 0 ? (
                    <div className="flex-1 flex items-center justify-center py-16 text-sm text-slate-500">
                      Query executed but returned no columns.
                    </div>
                  ) : (
                    <div className="flex-1 overflow-auto">
                      <table className="min-w-max text-left border-collapse text-xs">
                        <thead className="bg-slate-50 dark:bg-slate-900 sticky top-0 z-10 border-b border-slate-200 dark:border-slate-800">
                          <tr>
                            {queryResult.columns.map(col => (
                              <th key={col} className="px-3 py-2.5 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide border-r border-slate-100 dark:border-slate-800 last:border-0 whitespace-nowrap">
                                {col}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {queryResult.rows.map((row, index) => (
                            <tr key={index} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30 border-b border-slate-100 dark:border-slate-800 transition-colors">
                              {queryResult.columns.map(col => {
                                const valStr = row[col] === null || row[col] === undefined ? '' : String(row[col]);
                                const isLong = valStr.length > 25;
                                return (
                                  <td
                                    key={col}
                                    onClick={() => {
                                      if (row[col] !== null && row[col] !== undefined) {
                                        setSelectedCell({ columnName: col, value: row[col] });
                                      }
                                    }}
                                    className={`px-3 py-2.5 text-slate-700 dark:text-slate-300 font-mono border-r border-slate-100 dark:border-slate-800 last:border-0 whitespace-nowrap max-w-[260px] overflow-hidden text-ellipsis ${
                                      row[col] !== null && row[col] !== undefined
                                        ? 'cursor-pointer hover:bg-slate-100/70 dark:hover:bg-slate-800/70 hover:text-blue-600 dark:hover:text-blue-400 transition-colors group relative'
                                        : ''
                                    }`}
                                    title={row[col] !== null && row[col] !== undefined ? "Click to view full content" : undefined}
                                  >
                                    <div className="flex items-center justify-between gap-1 w-full overflow-hidden">
                                      <span className="truncate flex-1">
                                        {row[col] === null || row[col] === undefined
                                          ? <span className="text-slate-400 italic">NULL</span>
                                          : valStr}
                                      </span>
                                      {isLong && (
                                        <Eye size={12} className="text-slate-400 dark:text-slate-500 opacity-0 group-hover:opacity-100 transition-opacity shrink-0 ml-1" />
                                      )}
                                    </div>
                                  </td>
                                );
                              })}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* 6. SQL Query Cell Details Modal */}
      {selectedCell && createPortal(
        <div className="fixed inset-0 bg-slate-950/65 backdrop-blur-sm z-[90] flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-xl border border-slate-200 dark:border-slate-800 w-full max-w-2xl flex flex-col max-h-[85vh] overflow-hidden">
            {/* Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/20 shrink-0">
              <div className="flex items-center gap-2">
                <div className="h-7 w-7 rounded-lg bg-blue-50 dark:bg-blue-950/30 border border-blue-100 dark:border-blue-900/50 flex items-center justify-center text-blue-600">
                  <Terminal size={14} />
                </div>
                <h3 className="text-sm font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100 font-mono">
                  Field: {selectedCell.columnName}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedCell(null);
                  setCellCopied(false);
                }}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-400 transition-colors"
              >
                <X size={16} />
              </button>
            </div>

            {/* Body */}
            <div className="p-6 flex-1 overflow-y-auto min-h-0 space-y-4">
              <div className="relative rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-950 p-4 max-h-[55vh] overflow-auto">
                <pre className="text-xs font-mono text-emerald-400 whitespace-pre-wrap break-all leading-relaxed select-text">
                  {(() => {
                    const val = selectedCell.value;
                    if (typeof val === 'object' && val !== null) {
                      return JSON.stringify(val, null, 2);
                    }
                    if (typeof val === 'string') {
                      const trimmed = val.trim();
                      if ((trimmed.startsWith('{') && trimmed.endsWith('}')) || (trimmed.startsWith('[') && trimmed.endsWith(']'))) {
                        try {
                          return JSON.stringify(JSON.parse(trimmed), null, 2);
                        } catch (e) {
                          return val;
                        }
                      }
                    }
                    return String(val);
                  })()}
                </pre>
              </div>
            </div>

            {/* Footer */}
            <div className="flex items-center justify-between px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/30 shrink-0">
              <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                Size: {String(selectedCell.value).length} characters
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    let textToCopy = '';
                    const val = selectedCell.value;
                    if (typeof val === 'object' && val !== null) {
                      textToCopy = JSON.stringify(val, null, 2);
                    } else if (typeof val === 'string') {
                      const trimmed = val.trim();
                      if ((trimmed.startsWith('{') && trimmed.endsWith('}')) || (trimmed.startsWith('[') && trimmed.endsWith(']'))) {
                        try {
                          textToCopy = JSON.stringify(JSON.parse(trimmed), null, 2);
                        } catch (e) {
                          textToCopy = val;
                        }
                      } else {
                        textToCopy = val;
                      }
                    } else {
                      textToCopy = String(val);
                    }
                    navigator.clipboard.writeText(textToCopy);
                    setCellCopied(true);
                    setTimeout(() => setCellCopied(false), 2000);
                  }}
                  className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-all"
                >
                  {cellCopied ? <Check size={13} className="text-emerald-500" /> : <Copy size={13} />}
                  {cellCopied ? 'Copied!' : 'Copy Value'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCell(null);
                    setCellCopied(false);
                  }}
                  className="btn-primary px-4 py-2"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Clone to Environment Modal */}
      {showCloneEnvModal && connectionToClone && createPortal(
        <div className="fixed inset-0 bg-black/30 backdrop-blur-sm z-[80] flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xl w-full max-w-sm overflow-hidden">
            <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Copy size={16} className="text-purple-600" />
                <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">Clone/Share Connection</h3>
              </div>
              <button onClick={() => setShowCloneEnvModal(false)} className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400">
                <X size={16} />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Duplicate connection <span className="font-semibold text-slate-700 dark:text-slate-300">"{connectionToClone.name}"</span> and its quality settings to another environment.
              </p>
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">Target Environment</label>
                <select
                  value={selectedTargetEnvId || ''}
                  onChange={(e) => setSelectedTargetEnvId(Number(e.target.value))}
                  className="w-full text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded px-2.5 py-2 text-slate-700 focus:outline-none"
                >
                  <option value="" disabled>-- Select Environment --</option>
                  {environments
                    .filter(env => env.id !== connectionToClone.environment_id)
                    .map(env => (
                      <option key={env.id} value={env.id}>{env.label}</option>
                    ))
                  }
                </select>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 p-5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40">
              <button
                type="button"
                onClick={() => setShowCloneEnvModal(false)}
                className="px-3 py-1.5 border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmCloneConnection}
                disabled={cloneLoading || !selectedTargetEnvId}
                className="px-3.5 py-1.5 bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5"
              >
                {cloneLoading && <Loader2 size={12} className="animate-spin" />}
                {cloneLoading ? 'Cloning...' : 'Confirm Clone'}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Delete Confirmation Modal */}
      <ConfirmModal
        isOpen={confirmDialog.isOpen}
        title={confirmDialog.title}
        message={confirmDialog.message}
        confirmText={confirmDialog.confirmText}
        variant={confirmDialog.variant}
        onConfirm={confirmDialog.onConfirm}
        onCancel={() => setConfirmDialog(p => ({ ...p, isOpen: false }))}
      />
    </div>
  );
};
