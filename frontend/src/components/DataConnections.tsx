import React, { useState, useEffect } from 'react';
import { Database, Plus, Trash2, ShieldAlert, Key, Loader2, Search, X, Check, Activity, Edit3, ArrowLeft, ArrowRight, Copy, Clock, Terminal, Play, LayoutGrid, List } from 'lucide-react';
import { apiService } from '../services/api';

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
  };
  tenant_id: number;
}

interface DataConnectionsProps {
  currentUser: any;
}

const renderDbBrandIcon = (dbType: string) => {
  const type = dbType.toLowerCase();
  if (type === 'postgresql' || type === 'postgres') {
    return (
      <svg className="w-4 h-4 text-blue-400 drop-shadow-[0_0_4px_rgba(59,130,246,0.5)] animate-pulse" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 22c5.523 0 10-2.239 10-5V7c0-2.761-4.477-5-10-5S2 4.239 2 7v10c0 2.761 4.477 5 10 5z" fill="url(#pgGrad)" stroke="none" />
        <path d="M22 7c0 2.76-4.48 5-10 5S2 9.76 2 7" />
        <path d="M22 12c0 2.76-4.48 5-10 5S2 14.76 2 12" />
        <defs>
          <linearGradient id="pgGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#2563eb" stopOpacity="0.4" />
            <stop offset="100%" stopColor="#3b82f6" stopOpacity="0.8" />
          </linearGradient>
        </defs>
      </svg>
    );
  }
  if (type === 'mysql') {
    return (
      <svg className="w-4 h-4 text-sky-400 drop-shadow-[0_0_4px_rgba(56,189,248,0.5)] animate-pulse" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 22c5.523 0 10-2.239 10-5V7c0-2.761-4.477-5-10-5S2 4.239 2 7v10c0 2.761 4.477 5 10 5z" fill="url(#mysqlGrad)" stroke="none" />
        <path d="M22 7c0 2.76-4.48 5-10 5S2 9.76 2 7" />
        <path d="M22 12c0 2.76-4.48 5-10 5S2 14.76 2 12" />
        <defs>
          <linearGradient id="mysqlGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#0284c7" stopOpacity="0.4" />
            <stop offset="100%" stopColor="#f97316" stopOpacity="0.8" />
          </linearGradient>
        </defs>
      </svg>
    );
  }
  if (type === 'sqlite') {
    return (
      <svg className="w-4 h-4 text-emerald-400 drop-shadow-[0_0_4px_rgba(16,185,129,0.5)] animate-pulse" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 22c5.523 0 10-2.239 10-5V7c0-2.761-4.477-5-10-5S2 4.239 2 7v10c0 2.761 4.477 5 10 5z" fill="url(#sqliteGrad)" stroke="none" />
        <path d="M22 7c0 2.76-4.48 5-10 5S2 9.76 2 7" />
        <path d="M22 12c0 2.76-4.48 5-10 5S2 14.76 2 12" />
        <defs>
          <linearGradient id="sqliteGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#059669" stopOpacity="0.4" />
            <stop offset="100%" stopColor="#10b981" stopOpacity="0.8" />
          </linearGradient>
        </defs>
      </svg>
    );
  }
  if (type === 'snowflake') {
    return (
      <svg className="w-4 h-4 text-cyan-400 drop-shadow-[0_0_4px_rgba(6,182,212,0.5)] animate-pulse" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 2v20M17 5L7 19M19 8L5 16M22 12H2M19 16L5 8M17 19L7 5" />
        <circle cx="12" cy="12" r="3" fill="url(#snowflakeGrad)" stroke="none" />
        <defs>
          <linearGradient id="snowflakeGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#0891b2" stopOpacity="0.4" />
            <stop offset="100%" stopColor="#06b6d4" stopOpacity="0.8" />
          </linearGradient>
        </defs>
      </svg>
    );
  }
  if (type === 'oracle') {
    return (
      <svg className="w-4 h-4 text-rose-400 drop-shadow-[0_0_4px_rgba(244,63,94,0.5)] animate-pulse" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 22c5.523 0 10-2.239 10-5V7c0-2.761-4.477-5-10-5S2 4.239 2 7v10c0 2.761 4.477 5 10 5z" fill="url(#oracleGrad)" stroke="none" />
        <path d="M22 7c0 2.76-4.48 5-10 5S2 9.76 2 7" />
        <path d="M22 12c0 2.76-4.48 5-10 5S2 14.76 2 12" />
        <defs>
          <linearGradient id="oracleGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#e11d48" stopOpacity="0.4" />
            <stop offset="100%" stopColor="#f43f5e" stopOpacity="0.8" />
          </linearGradient>
        </defs>
      </svg>
    );
  }
  if (type === 'bigquery') {
    return (
      <svg className="w-4 h-4 text-purple-400 drop-shadow-[0_0_4px_rgba(168,85,247,0.5)] animate-pulse" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 22c5.523 0 10-2.239 10-5V7c0-2.761-4.477-5-10-5S2 4.239 2 7v10c0 2.761 4.477 5 10 5z" fill="url(#bqGrad)" stroke="none" />
        <path d="M22 7c0 2.76-4.48 5-10 5S2 9.76 2 7" />
        <path d="M22 12c0 2.76-4.48 5-10 5S2 14.76 2 12" />
        <defs>
          <linearGradient id="bqGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#9333ea" stopOpacity="0.4" />
            <stop offset="100%" stopColor="#a855f7" stopOpacity="0.8" />
          </linearGradient>
        </defs>
      </svg>
    );
  }
  if (type === 'databricks') {
    return (
      <svg className="w-4 h-4 text-amber-400 drop-shadow-[0_0_4px_rgba(245,158,11,0.5)] animate-pulse" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" fill="url(#dbGrad)" stroke="none" />
        <path d="M12 2L2 7l10 5 10-5-10-5z" />
        <path d="M2 17l10 5 10-5" />
        <path d="M2 12l10 5 10-5" />
        <defs>
          <linearGradient id="dbGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#d97706" stopOpacity="0.4" />
            <stop offset="100%" stopColor="#f59e0b" stopOpacity="0.8" />
          </linearGradient>
        </defs>
      </svg>
    );
  }
  if (type === 'mssql') {
    return (
      <svg className="w-4 h-4 text-indigo-400 drop-shadow-[0_0_4px_rgba(99,102,241,0.5)] animate-pulse" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 22c5.523 0 10-2.239 10-5V7c0-2.761-4.477-5-10-5S2 4.239 2 7v10c0 2.761 4.477 5 10 5z" fill="url(#msGrad)" stroke="none" />
        <path d="M22 7c0 2.76-4.48 5-10 5S2 9.76 2 7" />
        <path d="M22 12c0 2.76-4.48 5-10 5S2 14.76 2 12" />
        <defs>
          <linearGradient id="msGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#4f46e5" stopOpacity="0.4" />
            <stop offset="100%" stopColor="#6366f1" stopOpacity="0.8" />
          </linearGradient>
        </defs>
      </svg>
    );
  }
  if (type === 'azure_synapse') {
    return (
      <svg className="w-4 h-4 text-indigo-400 drop-shadow-[0_0_4px_rgba(129,140,248,0.5)] animate-pulse" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 22c5.523 0 10-2.239 10-5V7c0-2.761-4.477-5-10-5S2 4.239 2 7v10c0 2.761 4.477 5 10 5z" fill="url(#synapseGrad)" stroke="none" />
        <path d="M12 6v12M6 12h12M12 12a3 3 0 100-6 3 3 0 000 6z" />
        <defs>
          <linearGradient id="synapseGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#4f46e5" stopOpacity="0.4" />
            <stop offset="100%" stopColor="#a855f7" stopOpacity="0.8" />
          </linearGradient>
        </defs>
      </svg>
    );
  }
  if (type === 'dbt') {
    return (
      <svg className="w-4 h-4 text-orange-500 drop-shadow-[0_0_4px_rgba(249,115,22,0.5)] animate-pulse" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 2L2 7v10l10 5 10-5V7L12 2z" fill="url(#dbtGrad)" stroke="none" />
        <path d="M12 2L2 7v10l10 5 10-5V7L12 2z" />
        <circle cx="12" cy="12" r="4" fill="#ffffff" stroke="none" />
        <defs>
          <linearGradient id="dbtGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#f97316" stopOpacity="0.4" />
            <stop offset="100%" stopColor="#ea580c" stopOpacity="0.8" />
          </linearGradient>
        </defs>
      </svg>
    );
  }
  if (type === 'sftp') {
    return (
      <svg className="w-4 h-4 text-teal-400 drop-shadow-[0_0_4px_rgba(20,184,166,0.5)] animate-pulse" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" fill="url(#sftpGrad)" stroke="none" />
        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
        <path d="M9 11l2 2 4-4" />
        <defs>
          <linearGradient id="sftpGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#0d9488" stopOpacity="0.4" />
            <stop offset="100%" stopColor="#20b8a6" stopOpacity="0.8" />
          </linearGradient>
        </defs>
      </svg>
    );
  }
  return <Database size={16} className="glow-indigo-text animate-pulse" />;
};

export const DataConnections: React.FC<DataConnectionsProps> = ({ currentUser }) => {
  const [connections, setConnections] = useState<Connection[]>([]);
  const [loading, setLoading] = useState(false);
  const [testingId, setTestingId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  
  // Dynamic UI feedbacks
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [testResults, setTestResults] = useState<Record<number, { status: 'success' | 'error'; message: string }>>({});
  
  const [searchTerm, setSearchTerm] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [viewMode, setViewMode] = useState<'card' | 'table'>('table');
  const [modalOpen, setModalOpen] = useState(false);
  const [isEditingId, setIsEditingId] = useState<number | null>(null);
  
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

  const [showPasswordMap, setShowPasswordMap] = useState<Record<number, boolean>>({});
  const [lastTestedMap, setLastTestedMap] = useState<Record<number, { at: string; status: 'success' | 'error' }>>({});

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
  const [queryResult, setQueryResult] = useState<{ columns: string[]; rows: any[]; execution_time_ms: number } | null>(null);
  const [connectionTables, setConnectionTables] = useState<string[]>([]);
  const [tablesLoading, setTablesLoading] = useState(false);

  const handleOpenQueryRunner = async (conn: Connection) => {
    setQueryConnection(conn);
    setSqlQuery(conn.db_type === 'sqlite' 
      ? 'SELECT * FROM sqlite_master LIMIT 5;' 
      : 'SELECT * FROM BRONZE_SALES LIMIT 5;'
    );
    setQueryError('');
    setQuerySuccess('');
    setQueryResult(null);
    setQueryRunnerOpen(true);
    
    // Fetch tables for query insertion helpers
    setTablesLoading(true);
    try {
      const tables = await apiService.getConnectionTables(conn.id);
      setConnectionTables(tables);
    } catch (e: any) {
      console.warn("Failed to load tables for helper pills: ", e);
      setConnectionTables([]);
    } finally {
      setTablesLoading(false);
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
      setQuerySuccess(`Query executed successfully in ${res.execution_time_ms}ms.`);
    } catch (err: any) {
      setQueryError(err.message || "Failed to execute query.");
    } finally {
      setQueryLoading(false);
    }
  };

  const handlePillClick = (tableName: string) => {
    if (sqlQuery.includes("BRONZE_SALES")) {
      setSqlQuery(sqlQuery.replace("BRONZE_SALES", tableName));
    } else if (sqlQuery.includes("sqlite_master")) {
      setSqlQuery(sqlQuery.replace("sqlite_master", tableName));
    } else {
      setSqlQuery(prev => prev + `\n-- Table referenced: ${tableName}`);
    }
  };

  useEffect(() => {
    loadConnections();
  }, []);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm]);

  const loadConnections = async () => {
    setLoading(true);
    setError('');
    try {
      const data = await apiService.getConnections(currentUser?.tenant_id ?? 1);
      setConnections(data);
    } catch (err: any) {
      setError(err.message || 'Failed to retrieve database connections.');
    } finally {
      setLoading(false);
    }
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
        setSuccess(`Successfully bulk-imported ${imported.length} database connections!`);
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
      setTestResults(prev => ({ ...prev, [connectionId]: { status: 'error', message: err.message || 'Connection test failed.' } }));
      setLastTestedMap(prev => ({ ...prev, [connectionId]: { at: new Date().toISOString(), status: 'error' } }));
      setError(`Connection test failed: ${err.message || 'Check connection details.'}`);
    } finally {
      setTestingId(null);
    }
  };

  const handleDeleteConnection = async (connectionId: number) => {
    if (!window.confirm("Are you sure you want to permanently remove this database connection?")) return;
    
    setDeletingId(connectionId);
    setError('');
    setSuccess('');
    try {
      await apiService.deleteConnection(connectionId);
      setSuccess("Connection successfully deleted!");
      setTimeout(() => setSuccess(''), 3000);
      loadConnections();
    } catch (err: any) {
      setError(err.message || "Failed to delete database connection.");
    } finally {
      setDeletingId(null);
    }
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
    setSshEnabled(false);
    setSshHost('');
    setSshPort('22');
    setSshUsername('');
    setSshAuthMode('password');
    setSshPassword('');
    setSshPkey('');
    setSshAccordionOpen(false);
    setError('');
    setSuccess('');
    setModalOpen(true);
  };

  const handleEditConnectionClick = (conn: Connection) => {
    setIsEditingId(conn.id);
    setFormName(conn.name);
    setFormType(conn.db_type);
    setFormHost(conn.connection_details?.host || '');
    setFormPort(conn.connection_details?.port?.toString() || '');
    setFormDatabase(conn.connection_details?.database || '');
    setFormUsername(conn.connection_details?.username || '');
    setFormPassword(conn.connection_details?.password || '');
    setFormServiceName(conn.connection_details?.service_name || '');
    setFormDriver(conn.connection_details?.driver || 'ODBC Driver 17 for SQL Server');
    setSshEnabled(conn.connection_details?.ssh_enabled || false);
    setSshHost(conn.connection_details?.ssh_host || '');
    setSshPort(conn.connection_details?.ssh_port?.toString() || '22');
    setSshUsername(conn.connection_details?.ssh_username || '');
    setSshAuthMode(conn.connection_details?.ssh_pkey ? 'key' : 'password');
    setSshPassword(conn.connection_details?.ssh_password || '');
    setSshPkey(conn.connection_details?.ssh_pkey || '');
    setSshAccordionOpen(conn.connection_details?.ssh_enabled || false);
    setError('');
    setSuccess('');
    setModalOpen(true);
  };

  const handleCloneConnection = (conn: Connection) => {
    setIsEditingId(null);
    setFormName(`Copy of ${conn.name}`);
    setFormType(conn.db_type);
    setFormHost(conn.connection_details?.host || '');
    setFormPort(conn.connection_details?.port?.toString() || '');
    setFormDatabase(conn.connection_details?.database || conn.connection_details?.service_name || '');
    setFormUsername(conn.connection_details?.username || '');
    setFormPassword(conn.connection_details?.password || '');
    setFormServiceName(conn.connection_details?.service_name || '');
    setFormDriver(conn.connection_details?.driver || 'ODBC Driver 17 for SQL Server');
    setSshEnabled(conn.connection_details?.ssh_enabled || false);
    setSshHost(conn.connection_details?.ssh_host || '');
    setSshPort(conn.connection_details?.ssh_port?.toString() || '22');
    setSshUsername(conn.connection_details?.ssh_username || '');
    setSshAuthMode(conn.connection_details?.ssh_pkey ? 'key' : 'password');
    setSshPassword(conn.connection_details?.ssh_password || '');
    setSshPkey(conn.connection_details?.ssh_pkey || '');
    setSshAccordionOpen(conn.connection_details?.ssh_enabled || false);
    setError('');
    setSuccess('');
    setModalOpen(true);
  };

  const validateConnectionForm = (): string | null => {
    if (!formName.trim()) return 'Connection name is required.';
    if (formType !== 'sqlite' && formType !== 'dbt' && formType !== 'snowflake' && formType !== 'bigquery') {
      if (!formHost.trim()) return 'Hostname is required.';
      if (/\s/.test(formHost)) return 'Hostname must not contain spaces.';
      if (formPort) {
        const portNum = parseInt(formPort, 10);
        if (isNaN(portNum) || portNum < 1 || portNum > 65535) return 'Port must be a number between 1 and 65535.';
      }
    }
    if (!formDatabase.trim() && formType !== 'sftp') return 'Database name is required.';
    return null;
  };

  const handleTypeChange = (newType: string) => {
    setFormType(newType);
    
    // Auto-populate default ports
    if (newType === 'postgresql') {
      setFormPort('5432');
      if (formHost === '') setFormHost('localhost');
    } else if (newType === 'mysql') {
      setFormPort('3306');
      if (formHost === '') setFormHost('localhost');
    } else if (newType === 'oracle') {
      setFormPort('1521');
      if (formHost === '') setFormHost('localhost');
    } else if (newType === 'mssql' || newType === 'azure_synapse') {
      setFormPort('1433');
      if (formHost === '') setFormHost('localhost');
    } else if (newType === 'sftp') {
      setFormPort('22');
      if (formHost === '') setFormHost('localhost');
    } else if (newType === 'sqlite' || newType === 'dbt' || newType === 'bigquery') {
      setFormPort('');
      setFormHost('');
    } else {
      setFormPort('');
    }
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
    const connection_details: Record<string, any> = {};
    if (formType === 'sqlite' || formType === 'dbt') {
      connection_details.host = 'localhost';
      connection_details.database = formDatabase || (formType === 'sqlite' ? 'etl_saas.db' : 'dbt_project.db');
    } else {
      if (formHost) connection_details.host = formHost;
      if (formPort) connection_details.port = parseInt(formPort);
      if (formDatabase) connection_details.database = formDatabase;
      if (formUsername) connection_details.username = formUsername;
      if (formPassword) connection_details.password = formPassword;
      if (formType === 'oracle' && formServiceName) connection_details.service_name = formServiceName;
      if ((formType === 'mssql' || formType === 'azure_synapse') && formDriver) connection_details.driver = formDriver;
      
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

    try {
      if (isEditingId !== null) {
        await apiService.updateConnection(isEditingId, {
          name: formName,
          db_type: formType,
          connection_details
        });
        setSuccess(`Database connection '${formName}' updated successfully!`);
      } else {
        await apiService.createConnection({
          name: formName,
          db_type: formType,
          connection_details,
          tenant_id: currentUser.tenant_id || 1
        });
        setSuccess(`Database connection '${formName}' created successfully!`);
      }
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
      setSshEnabled(false);
      setSshHost('');
      setSshPort('22');
      setSshUsername('');
      setSshAuthMode('password');
      setSshPassword('');
      setSshPkey('');
      setSshAccordionOpen(false);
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
        return 'bg-blue-500/10 text-blue-400 border-blue-500/20';
      case 'mysql':
        return 'bg-sky-500/10 text-sky-400 border-sky-500/20';
      case 'sqlite':
        return 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20';
      case 'snowflake':
        return 'bg-cyan-500/10 text-cyan-400 border-cyan-500/20';
      case 'oracle':
        return 'bg-rose-500/10 text-rose-400 border-rose-500/20';
      case 'bigquery':
        return 'bg-purple-500/10 text-purple-400 border-purple-500/20';
      case 'databricks':
        return 'bg-amber-500/10 text-amber-400 border-amber-500/20';
      case 'mssql':
        return 'bg-indigo-500/10 text-indigo-400 border-indigo-500/20';
      case 'azure_synapse':
        return 'bg-indigo-600/10 text-indigo-400 border-indigo-600/20';
      case 'dbt':
        return 'bg-orange-500/10 text-orange-400 border-orange-500/20';
      case 'sftp':
        return 'bg-teal-500/10 text-teal-400 border-teal-500/20';
      default:
        return 'bg-white/5 text-slate-400 border-white/10';
    }
  };

  const togglePasswordVisibility = (id: number) => {
    setShowPasswordMap(prev => ({
      ...prev,
      [id]: !prev[id]
    }));
  };

  const canModify = currentUser.role !== 'viewer';

  const filteredConnections = connections.filter(c =>
    c.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    c.db_type.toLowerCase().includes(searchTerm.toLowerCase()) ||
    (c.connection_details?.host && c.connection_details.host.toLowerCase().includes(searchTerm.toLowerCase()))
  );

  return (
    <div className="space-y-6 overflow-y-auto flex-1 min-h-0 pr-1">
      {/* 1. Header Area */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-white tracking-tight font-sans">Database Connections</h1>
          <p className="text-xs text-slate-400 mt-1">
            Register and manage heterogeneous source and target data endpoints for schema structures & row reconciliation.
          </p>
        </div>
        {canModify && (
          <div className="flex items-center gap-2 self-start sm:self-auto">
            <label className="flex items-center gap-2 px-4 py-2.5 text-xs rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 font-semibold border border-white/10 hover:border-white/20 transition-all cursor-pointer active:scale-[0.98]">
              <svg className="w-3.5 h-3.5 text-indigo-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12"/>
              </svg>
              Import Config JSON
              <input
                type="file"
                accept=".json"
                onChange={handleImportConfigJson}
                className="hidden"
              />
            </label>
            <button
              onClick={handleOpenCreateModal}
              className="flex items-center gap-2 px-4 py-2.5 text-xs rounded-xl bg-indigo-500 hover:bg-indigo-600 text-white font-semibold transition-all shadow-lg shadow-indigo-500/20 active:scale-[0.98]"
            >
              <Plus size={15} />
              Register Connection
            </button>
          </div>
        )}
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-brand-rose/10 border border-brand-rose/25 text-brand-rose text-xs font-semibold">
          {error}
        </div>
      )}

      {success && (
        <div className="p-4 rounded-xl bg-brand-emerald/10 border border-brand-emerald/25 text-brand-emerald text-xs font-semibold flex items-center gap-2">
          <Check size={14} />
          {success}
        </div>
      )}

      {/* 2. Operations Panel */}
      <div className="glass-panel p-5 rounded-2xl border border-white/5 bg-brand-dark/20 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="h-9 w-9 rounded-xl bg-indigo-500/10 flex items-center justify-center border border-indigo-500/20 text-indigo-400">
            <Database size={18} />
          </div>
          <div>
            <h2 className="text-sm font-bold text-white uppercase tracking-wider">Endpoints Catalog</h2>
            <p className="text-[10px] text-slate-400 mt-0.5">List of configured database networks</p>
          </div>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          {/* Search */}
          <div className="relative w-full sm:w-64">
            <Search size={14} className="absolute left-3.5 text-slate-500 pointer-events-none top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search data source..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full bg-white/5 border border-white/10 focus:border-indigo-500 focus:bg-indigo-500/5 rounded-xl pl-10 pr-4 py-2 text-xs text-white placeholder-slate-500 focus:outline-none transition-all"
            />
          </div>
          {/* View toggle */}
          <div className="flex items-center gap-0.5 p-1 rounded-xl bg-white/5 border border-white/5 shrink-0">
            <button type="button" onClick={() => setViewMode('card')} title="Card view"
              className={`p-1.5 rounded-lg transition-all ${viewMode === 'card' ? 'bg-white/10 text-white' : 'text-slate-500 hover:text-slate-300'}`}>
              <LayoutGrid size={13} />
            </button>
            <button type="button" onClick={() => setViewMode('table')} title="Table view"
              className={`p-1.5 rounded-lg transition-all ${viewMode === 'table' ? 'bg-white/10 text-white' : 'text-slate-500 hover:text-slate-300'}`}>
              <List size={13} />
            </button>
          </div>
        </div>
      </div>

      {/* 3. Connection Grid */}
      {loading && connections.length === 0 ? (
        <div className="p-16 text-center text-slate-500 flex flex-col items-center justify-center space-y-3">
          <Loader2 size={30} className="animate-spin text-indigo-500" />
          <p className="text-xs font-semibold">Loading data connections catalog...</p>
        </div>
      ) : filteredConnections.length === 0 ? (
        <div className="glass-panel p-12 rounded-3xl border border-white/5 bg-brand-dark/20 text-center text-slate-400">
          <Database size={36} className="mx-auto text-slate-600 mb-3" />
          <h3 className="text-sm font-bold text-white uppercase tracking-wide">No Connections Found</h3>
          <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
            {searchTerm ? "No connection names or hosts match your current filter search." : "No heterogeneous databases have been registered yet. Add source and target connections to setup reconciliation."}
          </p>
          {!searchTerm && canModify && (
            <button
              onClick={handleOpenCreateModal}
              className="mt-4 inline-flex items-center gap-2 px-4 py-2 text-xs rounded-xl bg-white/5 hover:bg-white/10 text-white font-semibold transition-all border border-white/5"
            >
              <Plus size={14} />
              Add First Connection
            </button>
          )}
        </div>
      ) : (
        (() => {
          const ITEMS_PER_PAGE = 9;
          const totalPages = Math.ceil(filteredConnections.length / ITEMS_PER_PAGE);
          const paginatedConnections = filteredConnections.slice(
            (currentPage - 1) * ITEMS_PER_PAGE,
            currentPage * ITEMS_PER_PAGE
          );

          return (
            <>
              {viewMode === 'card' ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {paginatedConnections.map((conn) => {
                  const isTesting = testingId === conn.id;
                  const isDeleting = deletingId === conn.id;
                  const testResult = testResults[conn.id];
                  const showPass = showPasswordMap[conn.id] || false;
                  const lastTested = lastTestedMap[conn.id];

                  return (
                    <div
                      key={conn.id}
                      className="glass-panel rounded-3xl border border-white/10 bg-brand-dark/40 overflow-hidden shadow-xl hover:border-white/20 transition-all flex flex-col justify-between"
                    >
                      {/* Connection Card Header */}
                      <div className="p-5 border-b border-white/5 bg-brand-deep/30 flex items-center justify-between">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="h-9 w-9 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-indigo-400 shrink-0">
                            {renderDbBrandIcon(conn.db_type)}
                          </div>
                          <div className="min-w-0">
                            <h3 className="text-xs font-bold text-white truncate">{conn.name}</h3>
                            <span className="text-[9px] font-mono text-slate-500">ID: {conn.id}</span>
                          </div>
                        </div>

                        <span className={`px-2.5 py-0.5 rounded-full text-[9px] font-bold font-mono border uppercase tracking-wider ${getDbBadgeStyles(conn.db_type)}`}>
                          {conn.db_type}
                        </span>
                      </div>

                      {/* Connection Card Body details */}
                      <div className="p-5 space-y-3.5 flex-1">
                        <div className="grid grid-cols-2 gap-x-2 gap-y-3 text-[11px] font-mono">
                          <div>
                            <span className="text-[9px] text-slate-500 uppercase font-sans font-bold block mb-0.5">Host / Network</span>
                            <span className="text-slate-300 truncate block">{conn.connection_details?.host || 'localhost'}</span>
                          </div>
                          {conn.db_type !== 'sqlite' && (
                            <div>
                              <span className="text-[9px] text-slate-500 uppercase font-sans font-bold block mb-0.5">Port</span>
                              <span className="text-slate-300">{conn.connection_details?.port || '-'}</span>
                            </div>
                          )}
                          <div>
                            <span className="text-[9px] text-slate-500 uppercase font-sans font-bold block mb-0.5">
                              {conn.db_type === 'sqlite' ? 'Database Path' : conn.db_type === 'oracle' ? 'Service Name' : 'Database / Schema'}
                            </span>
                            <span className="text-slate-300 truncate block">
                              {conn.db_type === 'oracle' ? conn.connection_details?.service_name : conn.connection_details?.database || '-'}
                            </span>
                          </div>
                          {conn.db_type !== 'sqlite' && (
                            <div>
                              <span className="text-[9px] text-slate-500 uppercase font-sans font-bold block mb-0.5">Username</span>
                              <span className="text-slate-300 truncate block">{conn.connection_details?.username || '-'}</span>
                            </div>
                          )}
                        </div>

                        {/* Password masking with toggle */}
                        {conn.db_type !== 'sqlite' && conn.connection_details?.password && (
                          <div className="pt-2 border-t border-white/5 flex items-center justify-between text-[11px]">
                            <div className="flex items-center gap-1.5 text-slate-400">
                              <Key size={12} className="text-slate-500 shrink-0" />
                              <span className="font-mono tracking-wider">
                                {showPass ? conn.connection_details.password : '••••••••••••'}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => togglePasswordVisibility(conn.id)}
                              className="text-[9px] text-indigo-400 hover:text-indigo-300 font-bold uppercase transition-colors"
                            >
                              {showPass ? 'Hide' : 'Reveal'}
                            </button>
                          </div>
                        )}

                        {/* Last-tested timestamp badge */}
                        {lastTested && (
                          <div className={`flex items-center gap-1.5 text-[9px] font-mono px-2 py-1 rounded-lg border ${
                            lastTested.status === 'success'
                              ? 'bg-emerald-500/5 border-emerald-500/15 text-emerald-400'
                              : 'bg-rose-500/5 border-rose-500/15 text-rose-400'
                          }`}>
                            <Clock size={9} />
                            <span>Last tested: {new Date(lastTested.at).toLocaleTimeString()}</span>
                            <span className={`ml-auto font-bold uppercase ${lastTested.status === 'success' ? 'text-emerald-400' : 'text-rose-400'}`}>
                              {lastTested.status}
                            </span>
                          </div>
                        )}

                        {/* Test Result diagnostic display block */}
                        {testResult && (
                          <div className={`p-2.5 rounded-xl text-[10px] leading-tight border transition-all mt-2 ${
                            testResult.status === 'success'
                              ? 'bg-emerald-500/5 border-emerald-500/25 text-emerald-400'
                              : 'bg-rose-500/5 border-rose-500/25 text-rose-400 font-mono overflow-x-auto whitespace-pre-wrap'
                          }`}>
                            <div className="flex items-center gap-1.5 font-bold uppercase mb-0.5 text-[9px] tracking-wider">
                              {testResult.status === 'success' ? <Check size={11} /> : <ShieldAlert size={11} />}
                              {testResult.status === 'success' ? 'Liveness Valid' : 'Diagnostic Error'}
                            </div>
                            {testResult.message}
                          </div>
                        )}
                      </div>

                      {/* Connection Card Footer Actions */}
                      <div className="p-4 border-t border-white/5 bg-brand-deep/20 flex items-center gap-2">
                        <button
                          onClick={() => handleTestConnection(conn.id)}
                          disabled={isTesting}
                          className="flex-1 flex items-center justify-center gap-2 px-3 py-2 text-[10px] font-bold rounded-xl bg-white/5 hover:bg-white/10 text-slate-200 border border-white/5 hover:border-white/10 transition-all disabled:opacity-50"
                        >
                          {isTesting ? (
                            <>
                              <Loader2 size={12} className="animate-spin" />
                              Testing...
                            </>
                          ) : (
                            <>
                              <Activity size={12} className="text-indigo-400" />
                              Test Connection
                            </>
                          )}
                        </button>
                        {canModify && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleOpenQueryRunner(conn)}
                              disabled={isTesting || isDeleting}
                              title="Interactive Query Runner"
                              className="p-2 rounded-xl bg-white/5 hover:bg-emerald-500/10 text-slate-500 hover:text-emerald-400 border border-white/5 hover:border-emerald-500/25 transition-all disabled:opacity-50 shrink-0"
                            >
                              <Terminal size={13} />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleCloneConnection(conn)}
                              disabled={isTesting || isDeleting}
                              title="Duplicate Connection"
                              className="p-2 rounded-xl bg-white/5 hover:bg-violet-500/10 text-slate-500 hover:text-violet-400 border border-white/5 hover:border-violet-500/25 transition-all disabled:opacity-50 shrink-0"
                            >
                              <Copy size={13} />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleEditConnectionClick(conn)}
                              disabled={isTesting || isDeleting}
                              title="Edit Database Connection"
                              className="p-2 rounded-xl bg-white/5 hover:bg-indigo-500/10 text-slate-500 hover:text-indigo-400 border border-white/5 hover:border-indigo-500/25 transition-all disabled:opacity-50 shrink-0"
                            >
                              <Edit3 size={13} />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteConnection(conn.id)}
                              disabled={isDeleting}
                              title="Remove Database Connection"
                              className="p-2 rounded-xl bg-white/5 hover:bg-rose-500/10 text-slate-500 hover:text-brand-rose border border-white/5 hover:border-brand-rose/25 transition-all disabled:opacity-50 shrink-0"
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
              <div className="glass-panel rounded-3xl border border-white/10 overflow-hidden bg-brand-dark/40">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-white/5 text-[9px] uppercase tracking-widest text-slate-500 font-bold bg-white/[0.02]">
                        <th className="px-5 py-3.5">Connection</th>
                        <th className="px-5 py-3.5">Type</th>
                        <th className="px-5 py-3.5">Host / Database</th>
                        <th className="px-5 py-3.5">User</th>
                        <th className="px-5 py-3.5">Last Test</th>
                        <th className="px-5 py-3.5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5 text-slate-300 text-xs">
                      {paginatedConnections.map((conn) => {
                        const isTesting = testingId === conn.id;
                        const isDeleting = deletingId === conn.id;
                        const lastTested = lastTestedMap[conn.id];
                        return (
                          <tr key={conn.id} className="hover:bg-white/[0.02] transition-colors">
                            <td className="px-5 py-3.5">
                              <div className="flex items-center gap-2.5">
                                <div className="h-7 w-7 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center shrink-0">
                                  {renderDbBrandIcon(conn.db_type)}
                                </div>
                                <span className="font-bold text-white">{conn.name}</span>
                              </div>
                            </td>
                            <td className="px-5 py-3.5">
                              <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold font-mono border uppercase tracking-wider ${getDbBadgeStyles(conn.db_type)}`}>
                                {conn.db_type}
                              </span>
                            </td>
                            <td className="px-5 py-3.5 font-mono text-[10px] text-slate-400">
                              {conn.connection_details?.host ? `${conn.connection_details.host}:${conn.connection_details.port || '—'}` : '—'}
                              <span className="block text-slate-600">{conn.connection_details?.database || conn.connection_details?.service_name || '—'}</span>
                            </td>
                            <td className="px-5 py-3.5 font-mono text-[10px] text-slate-500">
                              {conn.connection_details?.username || '—'}
                            </td>
                            <td className="px-5 py-3.5">
                              {lastTested ? (
                                <span className={`text-[10px] font-bold ${lastTested.status === 'success' ? 'text-emerald-400' : 'text-rose-400'}`}>
                                  {lastTested.status === 'success' ? '✓ Pass' : '✗ Fail'}
                                </span>
                              ) : (
                                <span className="text-[10px] text-slate-600">Not tested</span>
                              )}
                            </td>
                            <td className="px-5 py-3.5">
                              <div className="flex items-center gap-1.5 justify-end">
                                <button onClick={() => handleTestConnection(conn.id)} disabled={isTesting} title="Test"
                                  className="p-1.5 rounded-lg bg-white/5 hover:bg-indigo-500/10 text-slate-400 hover:text-indigo-400 border border-white/5 transition-all disabled:opacity-50">
                                  {isTesting ? <Loader2 size={11} className="animate-spin" /> : <Activity size={11} />}
                                </button>
                                {canModify && (<>
                                  <button type="button" onClick={() => handleOpenQueryRunner(conn)} disabled={isTesting || isDeleting} title="Query runner"
                                    className="p-1.5 rounded-lg bg-white/5 hover:bg-emerald-500/10 text-slate-400 hover:text-emerald-400 border border-white/5 transition-all disabled:opacity-50">
                                    <Terminal size={11} />
                                  </button>
                                  <button type="button" onClick={() => handleCloneConnection(conn)} disabled={isTesting || isDeleting} title="Clone"
                                    className="p-1.5 rounded-lg bg-white/5 hover:bg-violet-500/10 text-slate-400 hover:text-violet-400 border border-white/5 transition-all disabled:opacity-50">
                                    <Copy size={11} />
                                  </button>
                                  <button type="button" onClick={() => handleEditConnectionClick(conn)} disabled={isTesting || isDeleting} title="Edit"
                                    className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white border border-white/5 transition-all disabled:opacity-50">
                                    <Edit3 size={11} />
                                  </button>
                                  <button type="button" onClick={() => handleDeleteConnection(conn.id)} disabled={isDeleting} title="Delete"
                                    className="p-1.5 rounded-lg bg-white/5 hover:bg-rose-500/10 text-slate-400 hover:text-rose-400 border border-white/5 transition-all disabled:opacity-50">
                                    {isDeleting ? <Loader2 size={11} className="animate-spin" /> : <Trash2 size={11} />}
                                  </button>
                                </>)}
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

              {/* Pagination controls */}
              {totalPages > 1 && (
                <div className="flex items-center justify-between pt-4 border-t border-white/5 mt-6 px-1">
                  <button
                    type="button"
                    onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                    disabled={currentPage === 1}
                    className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-bold uppercase tracking-wider text-slate-300 disabled:opacity-30 disabled:hover:bg-white/5 transition-all flex items-center gap-1.5"
                  >
                    <ArrowLeft size={13} /> Prev
                  </button>
                  
                  <span className="text-[10px] text-slate-500 font-mono tracking-wider">
                    Page <span className="text-white font-bold">{currentPage}</span> of <span className="text-white font-bold">{totalPages}</span>
                  </span>
                  
                  <button
                    type="button"
                    onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                    disabled={currentPage === totalPages}
                    className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-bold uppercase tracking-wider text-slate-300 disabled:opacity-30 disabled:hover:bg-white/5 transition-all flex items-center gap-1.5"
                  >
                    Next <ArrowRight size={13} />
                  </button>
                </div>
              )}
            </>
          );
        })()
      )}

      {/* 4. Connection Provisioning Modal Overlay */}
      {modalOpen && (
        <div className="fixed inset-0 bg-brand-deep/80 backdrop-blur-md flex items-center justify-center z-50 p-4">
          <div className="glass-panel max-w-md w-full p-8 rounded-3xl border border-white/10 shadow-2xl relative overflow-hidden bg-gradient-to-br from-brand-dark to-brand-deep flex flex-col max-h-[90vh]">
            {/* Header */}
            <div className="flex items-center justify-between pb-4 border-b border-white/5 shrink-0">
              <div className="flex items-center gap-2">
                <Database size={18} className="text-indigo-400" />
                <h3 className="text-md font-extrabold text-white">
                  {isEditingId !== null ? "Edit Data Connection" : "Register Database Connection"}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close modal"
                className="p-1 rounded-lg bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white transition-colors"
              >
                <X size={15} />
              </button>
            </div>

            {/* Form scroll container */}
            <form onSubmit={handleCreateConnectionSubmit} className="space-y-4 pt-4 overflow-y-auto flex-1 pr-1">
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">Connection Display Name *</label>
                <input 
                  type="text" 
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="e.g. Sales Production PostgreSQL"
                  className="w-full bg-white/5 border border-white/10 rounded-xl p-3 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-indigo-500 transition-colors"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">Database Type *</label>
                  <select
                    value={formType}
                    onChange={(e) => handleTypeChange(e.target.value)}
                    className="w-full bg-brand-dark border border-white/10 rounded-xl p-3 text-xs text-slate-200 focus:outline-none focus:border-indigo-500 transition-colors"
                    required
                  >
                    <option value="postgresql">PostgreSQL</option>
                    <option value="mysql">MySQL</option>
                    <option value="sqlite">SQLite</option>
                    <option value="snowflake">Snowflake</option>
                    <option value="oracle">Oracle Database</option>
                    <option value="bigquery">Google BigQuery</option>
                    <option value="databricks">Databricks</option>
                    <option value="mssql">MS SQL Server</option>
                    <option value="azure_synapse">Azure Synapse</option>
                    <option value="dbt">dbt Core</option>
                    <option value="sftp">SFTP Endpoint</option>
                  </select>
                </div>

                {formType !== 'sqlite' && (
                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">Port *</label>
                    <input 
                      type="text" 
                      value={formPort}
                      onChange={(e) => setFormPort(e.target.value)}
                      placeholder="e.g. 5432"
                      className="w-full bg-white/5 border border-white/10 rounded-xl p-3 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-indigo-500 transition-colors font-mono"
                      required
                    />
                  </div>
                )}
              </div>

              {formType !== 'sqlite' && (
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">Hostname / Address *</label>
                  <input 
                    type="text" 
                    value={formHost}
                    onChange={(e) => setFormHost(e.target.value)}
                    placeholder="e.g. db.internal.net or localhost"
                    className="w-full bg-white/5 border border-white/10 rounded-xl p-3 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-indigo-500 transition-colors font-mono"
                    required
                  />
                </div>
              )}

              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                  {formType === 'sqlite' ? 'SQLite Database Filepath *' : formType === 'oracle' ? 'Service Name *' : 'Database Name *'}
                </label>
                <input 
                  type="text" 
                  value={formDatabase}
                  onChange={(e) => setFormDatabase(e.target.value)}
                  placeholder={formType === 'sqlite' ? 'e.g. backend/etl_saas.db' : formType === 'oracle' ? 'e.g. ORCL' : 'e.g. production_db'}
                  className="w-full bg-white/5 border border-white/10 rounded-xl p-3 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-indigo-500 transition-colors font-mono"
                  required
                />
              </div>

              {formType !== 'sqlite' && (
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">Username</label>
                    <input 
                      type="text" 
                      value={formUsername}
                      onChange={(e) => setFormUsername(e.target.value)}
                      placeholder="e.g. postgres"
                      className="w-full bg-white/5 border border-white/10 rounded-xl p-3 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-indigo-500 transition-colors font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">Password</label>
                    <input 
                      type="password" 
                      value={formPassword}
                      onChange={(e) => setFormPassword(e.target.value)}
                      placeholder="••••••••••••"
                      className="w-full bg-white/5 border border-white/10 rounded-xl p-3 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-indigo-500 transition-colors font-mono"
                    />
                  </div>
                </div>
              )}

              {formType === 'mssql' && (
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">SQL Server ODBC Driver</label>
                  <input 
                    type="text" 
                    value={formDriver}
                    onChange={(e) => setFormDriver(e.target.value)}
                    placeholder="ODBC Driver 17 for SQL Server"
                    className="w-full bg-white/5 border border-white/10 rounded-xl p-3 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-indigo-500 transition-colors font-mono"
                  />
                </div>
              )}

              {formType === 'oracle' && (
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">Oracle Service Name Extension</label>
                  <input 
                    type="text" 
                    value={formServiceName}
                    onChange={(e) => setFormServiceName(e.target.value)}
                    placeholder="e.g. ORCL"
                    className="w-full bg-white/5 border border-white/10 rounded-xl p-3 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-indigo-500 transition-colors font-mono"
                  />
                </div>
              )}

              {formType === 'azure_synapse' && (
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">Synapse ODBC Driver</label>
                  <input 
                    type="text" 
                    value={formDriver}
                    onChange={(e) => setFormDriver(e.target.value)}
                    placeholder="ODBC Driver 17 for SQL Server"
                    className="w-full bg-white/5 border border-white/10 rounded-xl p-3 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-indigo-500 transition-colors font-mono"
                  />
                </div>
              )}

              {/* SSH Tunnel Collapsible Accordion */}
              {formType !== 'sqlite' && formType !== 'dbt' && (
                <div className="border border-white/10 rounded-2xl bg-white/5 overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setSshAccordionOpen(!sshAccordionOpen)}
                    className="w-full flex items-center justify-between p-3.5 text-left text-xs font-bold text-slate-300 hover:bg-white/5 transition-all"
                  >
                    <span className="flex items-center gap-2">
                      <svg className={`w-3.5 h-3.5 text-indigo-400 ${sshEnabled ? 'animate-pulse' : ''}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                        <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                        <path d="M7 11V7a5 5 0 0110 0v4" />
                      </svg>
                      SSH Tunnel Settings {sshEnabled && <span className="text-[9px] bg-emerald-500/20 text-emerald-400 px-2 py-0.5 rounded-full font-sans font-bold">ENABLED</span>}
                    </span>
                    <span className="text-slate-500 text-[10px]">{sshAccordionOpen ? 'Hide' : 'Show'}</span>
                  </button>
                  
                  {sshAccordionOpen && (
                    <div className="p-4 border-t border-white/10 bg-brand-deep/30 space-y-3.5">
                      <div className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          id="sshEnabled"
                          checked={sshEnabled}
                          onChange={(e) => setSshEnabled(e.target.checked)}
                          className="rounded border-white/10 bg-white/5 text-indigo-500 focus:ring-indigo-500/30"
                        />
                        <label htmlFor="sshEnabled" className="text-[10px] font-bold uppercase tracking-wider text-slate-300 cursor-pointer">
                          Enable SSH Tunnel for this database
                        </label>
                      </div>
                      
                      {sshEnabled && (
                        <div className="space-y-3 pt-2">
                          <div className="grid grid-cols-3 gap-3">
                            <div className="col-span-2">
                              <label className="block text-[9px] font-bold uppercase tracking-wider text-slate-400 mb-1">SSH Tunnel Host</label>
                              <input
                                type="text"
                                value={sshHost}
                                onChange={(e) => setSshHost(e.target.value)}
                                placeholder="e.g. jump.internal.net"
                                className="w-full bg-white/5 border border-white/10 rounded-xl p-2.5 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-indigo-500 transition-colors font-mono"
                                required={sshEnabled}
                              />
                            </div>
                            <div>
                              <label className="block text-[9px] font-bold uppercase tracking-wider text-slate-400 mb-1">SSH Port</label>
                              <input
                                type="text"
                                value={sshPort}
                                onChange={(e) => setSshPort(e.target.value)}
                                placeholder="22"
                                className="w-full bg-white/5 border border-white/10 rounded-xl p-2.5 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-indigo-500 transition-colors font-mono"
                                required={sshEnabled}
                              />
                            </div>
                          </div>
                          
                          <div>
                            <label className="block text-[9px] font-bold uppercase tracking-wider text-slate-400 mb-1">SSH Username</label>
                            <input
                              type="text"
                              value={sshUsername}
                              onChange={(e) => setSshUsername(e.target.value)}
                              placeholder="e.g. ubuntu"
                              className="w-full bg-white/5 border border-white/10 rounded-xl p-2.5 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-indigo-500 transition-colors font-mono"
                              required={sshEnabled}
                            />
                          </div>
                          
                          <div>
                            <label className="block text-[9px] font-bold uppercase tracking-wider text-slate-400 mb-1">SSH Authentication Mode</label>
                            <div className="grid grid-cols-2 gap-2 mt-1">
                              <button
                                type="button"
                                onClick={() => setSshAuthMode('password')}
                                className={`px-3 py-1.5 rounded-lg text-[10px] font-bold transition-all border ${
                                  sshAuthMode === 'password'
                                    ? 'bg-indigo-500/20 border-indigo-500/30 text-indigo-400'
                                    : 'bg-white/5 border-white/5 text-slate-400 hover:bg-white/10'
                                }`}
                              >
                                Password
                              </button>
                              <button
                                type="button"
                                onClick={() => setSshAuthMode('key')}
                                className={`px-3 py-1.5 rounded-lg text-[10px] font-bold transition-all border ${
                                  sshAuthMode === 'key'
                                    ? 'bg-indigo-500/20 border-indigo-500/30 text-indigo-400'
                                    : 'bg-white/5 border-white/5 text-slate-400 hover:bg-white/10'
                                }`}
                              >
                                Private Key (PKEY)
                              </button>
                            </div>
                          </div>
                          
                          {sshAuthMode === 'password' ? (
                            <div>
                              <label className="block text-[9px] font-bold uppercase tracking-wider text-slate-400 mb-1">SSH Password</label>
                              <input
                                type="password"
                                value={sshPassword}
                                onChange={(e) => setSshPassword(e.target.value)}
                                placeholder="••••••••••••"
                                className="w-full bg-white/5 border border-white/10 rounded-xl p-2.5 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-indigo-500 transition-colors font-mono"
                                required={sshEnabled && sshAuthMode === 'password'}
                              />
                            </div>
                          ) : (
                            <div>
                              <label className="block text-[9px] font-bold uppercase tracking-wider text-slate-400 mb-1">SSH Private Key PEM</label>
                              <textarea
                                value={sshPkey}
                                onChange={(e) => setSshPkey(e.target.value)}
                                rows={3}
                                placeholder="-----BEGIN RSA PRIVATE KEY-----\n..."
                                className="w-full bg-white/5 border border-white/10 rounded-xl p-2.5 text-xs text-emerald-400 placeholder-slate-600 focus:outline-none focus:border-indigo-500 transition-colors font-mono resize-none leading-relaxed"
                                required={sshEnabled && sshAuthMode === 'key'}
                              />
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Action Buttons */}
              <div className="flex items-center justify-end gap-3 pt-5 border-t border-white/5 mt-6 shrink-0">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2.5 text-xs font-semibold rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold rounded-xl bg-indigo-500 hover:bg-indigo-600 text-white transition-all glow-indigo disabled:opacity-50"
                >
                  {loading ? (
                    <>
                      <Loader2 size={13} className="animate-spin" />
                      {isEditingId !== null ? "Saving Changes..." : "Saving Connection..."}
                    </>
                  ) : (
                    <>
                      <Check size={13} />
                      {isEditingId !== null ? "Save Changes" : "Register Connection"}
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 5. SQL Query Runner Side Drawer/Modal */}
      {queryRunnerOpen && queryConnection && (
        <div className="fixed inset-0 bg-brand-deep/80 backdrop-blur-md flex items-center justify-end z-50 p-0">
          <div className="glass-panel w-full max-w-2xl h-full p-8 border-l border-white/10 shadow-2xl relative overflow-hidden bg-gradient-to-b from-brand-dark to-brand-deep flex flex-col animate-slide-in">
            {/* Header */}
            <div className="flex items-center justify-between pb-4 border-b border-white/5 shrink-0">
              <div className="flex items-center gap-3">
                <div className="h-9 w-9 rounded-xl bg-indigo-500/10 flex items-center justify-center border border-indigo-500/20 text-indigo-400">
                  <Terminal size={18} />
                </div>
                <div>
                  <h3 className="text-md font-extrabold text-white flex items-center gap-2">
                    SQL Query Runner
                    <span className="text-[10px] bg-indigo-500/20 border border-indigo-500/30 text-indigo-400 px-2 py-0.5 rounded-full font-mono uppercase font-bold">
                      {queryConnection.db_type}
                    </span>
                  </h3>
                  <p className="text-[10px] text-slate-400 font-sans mt-0.5">Testing connection: {queryConnection.name}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setQueryRunnerOpen(false)}
                className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white transition-colors"
              >
                <X size={15} />
              </button>
            </div>

            {/* Content Body */}
            <div className="flex-1 overflow-y-auto space-y-5 pt-5 pr-1 flex flex-col min-h-0">
              {/* Table Helpers / Pills */}
              <div className="space-y-2">
                <h4 className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5 font-sans">
                  <Database size={11} className="text-indigo-400" />
                  Available Schema Tables Helper
                </h4>
                {tablesLoading ? (
                  <div className="flex items-center gap-2 text-[10px] text-slate-500 font-sans">
                    <Loader2 size={12} className="animate-spin" />
                    Introspecting connection tables...
                  </div>
                ) : connectionTables.length === 0 ? (
                  <p className="text-[10px] text-slate-500 italic font-sans">No tables introspected yet. Run connection test first.</p>
                ) : (
                  <div className="flex flex-wrap gap-2 max-h-20 overflow-y-auto pr-1">
                    {connectionTables.map(t => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => handlePillClick(t)}
                        title="Click to insert table name into SQL query"
                        className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-indigo-500/10 text-[9px] font-mono font-bold text-indigo-400 border border-white/5 hover:border-indigo-500/25 transition-all active:scale-[0.97]"
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Editor Console */}
              <form onSubmit={handleRunQuery} className="space-y-3 flex flex-col shrink-0">
                <div className="relative rounded-2xl border border-white/15 bg-brand-deep/60 p-4 font-mono overflow-hidden focus-within:border-indigo-500 transition-all shadow-inner">
                  <div className="absolute right-3 top-3 text-[9px] uppercase tracking-wider font-bold text-slate-600 font-sans pointer-events-none select-none">
                    SQL SHELL
                  </div>
                  
                  <textarea
                    value={sqlQuery}
                    onChange={(e) => setSqlQuery(e.target.value)}
                    rows={4}
                    placeholder="SELECT * FROM table_name LIMIT 5;"
                    className="w-full bg-transparent border-0 resize-none text-xs text-emerald-400 font-mono focus:outline-none focus:ring-0 leading-relaxed placeholder-slate-600"
                  />
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-[10px] text-slate-500 flex items-center gap-1 font-sans">
                    <ShieldAlert size={11} className="text-amber-400 shrink-0" />
                    Read-only SELECT / WITH queries permitted.
                  </span>
                  
                  <button
                    type="submit"
                    disabled={queryLoading}
                    className="flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-xl bg-indigo-500 hover:bg-indigo-600 text-white transition-all shadow-md shadow-indigo-500/20 disabled:opacity-50 active:scale-[0.98] font-sans"
                  >
                    {queryLoading ? (
                      <>
                        <Loader2 size={13} className="animate-spin" />
                        Running Query...
                      </>
                    ) : (
                      <>
                        <Play size={13} />
                        Execute SQL
                      </>
                    )}
                  </button>
                </div>
              </form>

              {/* Message Feedbacks */}
              {queryError && (
                <div className="p-3.5 rounded-xl bg-brand-rose/10 border border-brand-rose/20 text-brand-rose text-xs font-semibold leading-relaxed shrink-0 font-sans font-bold">
                  {queryError}
                </div>
              )}

              {querySuccess && !queryError && (
                <div className="p-3 rounded-xl bg-brand-emerald/10 border border-brand-emerald/20 text-brand-emerald text-xs font-semibold shrink-0 font-sans">
                  {querySuccess}
                </div>
              )}

              {/* Query Result Grid Table */}
              <div className="flex-1 flex flex-col min-h-0">
                <div className="flex items-center justify-between mb-2">
                  <h4 className="text-[10px] font-bold uppercase tracking-wider text-slate-400 font-sans">
                    Results Preview
                  </h4>
                  {queryResult && (
                    <span className="text-[9px] font-mono text-slate-500">
                      Elapsed Time: {queryResult.execution_time_ms}ms · Rows: {queryResult.rows.length}/10
                    </span>
                  )}
                </div>

                <div className="flex-1 border border-white/5 bg-brand-deep/30 rounded-2xl overflow-hidden flex flex-col min-h-0 relative shadow-inner">
                  {!queryResult ? (
                    <div className="flex-1 flex flex-col items-center justify-center text-center p-8 text-slate-500 space-y-2">
                      <Terminal size={24} className="text-slate-700 animate-pulse" />
                      <p className="text-xs font-sans">Console Idle. Enter a SELECT query and click Execute SQL to inspect live datastore tables.</p>
                    </div>
                  ) : queryResult.columns.length === 0 ? (
                    <div className="flex-1 flex items-center justify-center p-8 text-slate-500 text-xs italic font-sans">
                      Query executed successfully but returned no columns or keys.
                    </div>
                  ) : (
                    <div className="flex-1 overflow-auto max-h-full">
                      <table className="w-full text-left border-collapse text-[10px] font-mono">
                        <thead className="bg-white/5 sticky top-0 backdrop-blur border-b border-white/5 select-none z-10">
                          <tr>
                            {queryResult.columns.map(col => (
                              <th key={col} className="p-3 text-slate-400 font-bold uppercase tracking-wider border-r border-white/5 last:border-0">
                                {col}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/5">
                          {queryResult.rows.map((row, index) => (
                            <tr key={index} className="hover:bg-white/5 transition-colors duration-150">
                              {queryResult.columns.map(col => (
                                <td key={col} className="p-3 text-slate-300 border-r border-white/5 last:border-0 truncate max-w-[150px]" title={String(row[col] ?? '')}>
                                  {row[col] === null || row[col] === undefined ? <span className="text-slate-600 italic">NULL</span> : String(row[col])}
                                </td>
                              ))}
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
        </div>
      )}
    </div>
  );
};
