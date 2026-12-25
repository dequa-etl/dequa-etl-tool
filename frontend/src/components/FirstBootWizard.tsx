import React, { useState, useEffect } from 'react';
import { Rocket, Building2, KeyRound, Mail, Check, ChevronRight, Loader2, Database, ShieldCheck, SkipForward } from 'lucide-react';
import { apiService, platformService, apiOrigin } from '../services/api';

/* First-boot setup wizard — shown when GET /setup/status reports needs_setup.
   Makes consulting deploys repeatable: org + admin account → license key → SMTP test. */

const BASE = `${apiOrigin}/api/v1`;

type Step = 0 | 1 | 2 | 3;

export const FirstBootWizard: React.FC<{ onComplete: () => void }> = ({ onComplete }) => {
  const [step, setStep] = useState<Step>(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [dbOk, setDbOk] = useState<boolean | null>(null);

  // Step 1 — org & admin
  const [orgName, setOrgName] = useState('');
  const [adminName, setAdminName] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');

  // Step 2 — license
  const [licenseKey, setLicenseKey] = useState('');
  const [licenseResult, setLicenseResult] = useState<string>('');

  // Step 3 — SMTP
  const [testEmail, setTestEmail] = useState('');
  const [smtpResult, setSmtpResult] = useState<string>('');

  useEffect(() => {
    fetch(`${apiOrigin}/health`).then(r => setDbOk(r.ok)).catch(() => setDbOk(false));
  }, []);

  const createAdmin = async () => {
    setError('');
    if (!orgName.trim() || !adminEmail.trim() || !password) { setError('All fields are required.'); return; }
    if (password.length < 8) { setError('Password must be at least 8 characters.'); return; }
    if (password !== confirm) { setError('Passwords do not match.'); return; }
    setBusy(true);
    try {
      const res = await fetch(`${BASE}/setup/initialize`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          org_name: orgName.trim(),
          admin_email: adminEmail.trim(),
          admin_password: password,
          admin_full_name: adminName.trim() || adminEmail.trim(),
        }),
      });
      if (!res.ok) {
        const e = await res.json().catch(() => ({}));
        throw new Error(e.detail || 'Setup failed');
      }
      // Log in as the new admin so the license/SMTP steps are authorized
      await apiService.login(adminEmail.trim(), password);
      setStep(2);
    } catch (e: any) {
      setError(e.message || 'Setup failed');
    } finally {
      setBusy(false);
    }
  };

  const activateLicense = async () => {
    setError('');
    if (!licenseKey.trim()) { setStep(3); return; }
    setBusy(true);
    try {
      const res = await fetch(`${BASE}/license/activate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${localStorage.getItem('dequa_token')}`,
        },
        body: JSON.stringify({ license_key: licenseKey.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || 'License activation failed');
      setLicenseResult(`Activated: ${data.tier} tier, ${data.max_users} seats`);
      setTimeout(() => setStep(3), 800);
    } catch (e: any) {
      setError(e.message || 'License activation failed');
    } finally {
      setBusy(false);
    }
  };

  const runSmtpTest = async () => {
    setError('');
    if (!testEmail.trim()) return;
    setBusy(true);
    try {
      await platformService.sendTestEmail(testEmail.trim());
      setSmtpResult(`Test email sent to ${testEmail.trim()} — check the inbox.`);
    } catch (e: any) {
      setError(e.message || 'SMTP test failed — you can configure SMTP later via environment variables.');
    } finally {
      setBusy(false);
    }
  };

  const steps = ['Welcome', 'Admin account', 'License', 'Email'];

  const inputCls = 'w-full px-3 py-2.5 text-sm bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-xl text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15';

  return (
    <div className="fixed inset-0 z-[200] bg-slate-100 dark:bg-[#0d1117] flex items-center justify-center p-4 font-sans">
      <div className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
        {/* Header */}
        <div className="px-8 pt-8 pb-6 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-3 mb-4">
            <div className="h-11 w-11 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-btn-primary">
              <Rocket size={22} />
            </div>
            <div>
              <h1 className="text-xl font-extrabold text-slate-900 dark:text-slate-100">Welcome to Dequa ETL</h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">First-boot setup — takes about a minute</p>
            </div>
          </div>
          {/* Step indicator */}
          <div className="flex items-center gap-1.5">
            {steps.map((label, i) => (
              <React.Fragment key={label}>
                <div className={`flex items-center gap-1.5 text-[11px] font-bold ${i <= step ? 'text-blue-600 dark:text-blue-400' : 'text-slate-300 dark:text-slate-600'}`}>
                  <span className={`h-5 w-5 rounded-full flex items-center justify-center text-[10px] border ${
                    i < step ? 'bg-blue-600 border-blue-600 text-white'
                    : i === step ? 'border-blue-500 text-blue-600 dark:text-blue-400'
                    : 'border-slate-200 dark:border-slate-700'}`}>
                    {i < step ? <Check size={11} /> : i + 1}
                  </span>
                  {label}
                </div>
                {i < steps.length - 1 && <div className={`flex-1 h-px ${i < step ? 'bg-blue-400' : 'bg-slate-200 dark:bg-slate-700'}`} />}
              </React.Fragment>
            ))}
          </div>
        </div>

        <div className="px-8 py-6 space-y-4">
          {error && (
            <div className="px-3 py-2 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800/50 text-red-700 dark:text-red-400 text-xs font-semibold">
              {error}
            </div>
          )}

          {step === 0 && (
            <>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                This wizard creates your organization and first admin account, activates your
                license, and verifies email delivery. Everything can be changed later in Settings.
              </p>
              <div className="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                <Database size={15} className={dbOk === false ? 'text-red-500' : dbOk ? 'text-emerald-500' : 'text-slate-400'} />
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Database connection: {dbOk === null ? 'checking…' : dbOk ? 'OK' : 'unreachable — check the postgres container'}
                </span>
              </div>
              <button
                onClick={() => setStep(1)}
                disabled={dbOk !== true}
                className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50 transition-colors"
              >
                Get started <ChevronRight size={15} />
              </button>
            </>
          )}

          {step === 1 && (
            <>
              <div className="space-y-3">
                <div>
                  <label className="text-xs font-bold text-slate-500 dark:text-slate-400 flex items-center gap-1 mb-1"><Building2 size={12} /> Organization name</label>
                  <input className={inputCls} value={orgName} onChange={e => setOrgName(e.target.value)} placeholder="Acme Corp" />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-500 dark:text-slate-400 mb-1 block">Admin full name</label>
                  <input className={inputCls} value={adminName} onChange={e => setAdminName(e.target.value)} placeholder="Jane Smith" />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-500 dark:text-slate-400 mb-1 block">Admin email</label>
                  <input className={inputCls} type="email" value={adminEmail} onChange={e => setAdminEmail(e.target.value)} placeholder="admin@acme.com" />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-bold text-slate-500 dark:text-slate-400 mb-1 block">Password (min 8)</label>
                    <input className={inputCls} type="password" value={password} onChange={e => setPassword(e.target.value)} />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-slate-500 dark:text-slate-400 mb-1 block">Confirm</label>
                    <input className={inputCls} type="password" value={confirm} onChange={e => setConfirm(e.target.value)} />
                  </div>
                </div>
              </div>
              <button
                onClick={createAdmin}
                disabled={busy}
                className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50 transition-colors"
              >
                {busy ? <Loader2 size={15} className="animate-spin" /> : <ChevronRight size={15} />}
                Create organization & admin
              </button>
            </>
          )}

          {step === 2 && (
            <>
              <div className="flex items-start gap-2 text-sm text-slate-600 dark:text-slate-300">
                <KeyRound size={16} className="text-blue-500 mt-0.5 shrink-0" />
                <p>Paste your license key if you have one. Skipping starts a <strong>30-day trial</strong> (4 seats) — a key can be activated any time under Settings → License.</p>
              </div>
              <input
                className={`${inputCls} font-mono tracking-wide`}
                value={licenseKey}
                onChange={e => setLicenseKey(e.target.value)}
                placeholder="DEQUA-XXXXX-XXXXX-XXXXX-XXXX"
              />
              {licenseResult && (
                <div className="px-3 py-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/50 text-emerald-700 dark:text-emerald-400 text-xs font-semibold flex items-center gap-1.5">
                  <ShieldCheck size={13} /> {licenseResult}
                </div>
              )}
              <div className="flex gap-2">
                <button
                  onClick={() => setStep(3)}
                  className="flex-1 py-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-sm font-semibold flex items-center justify-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
                >
                  <SkipForward size={14} /> Skip — start trial
                </button>
                <button
                  onClick={activateLicense}
                  disabled={busy || !licenseKey.trim()}
                  className="flex-1 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50 transition-colors"
                >
                  {busy ? <Loader2 size={15} className="animate-spin" /> : <ShieldCheck size={15} />}
                  Activate license
                </button>
              </div>
            </>
          )}

          {step === 3 && (
            <>
              <div className="flex items-start gap-2 text-sm text-slate-600 dark:text-slate-300">
                <Mail size={16} className="text-blue-500 mt-0.5 shrink-0" />
                <p>Verify email delivery so alerts and reports reach your team. SMTP is configured through environment variables (<code className="text-xs bg-slate-100 dark:bg-slate-800 px-1 rounded">SMTP_HOST</code>, <code className="text-xs bg-slate-100 dark:bg-slate-800 px-1 rounded">SMTP_USERNAME</code>…).</p>
              </div>
              <div className="flex gap-2">
                <input className={inputCls} type="email" value={testEmail} onChange={e => setTestEmail(e.target.value)} placeholder="you@acme.com" />
                <button
                  onClick={runSmtpTest}
                  disabled={busy || !testEmail.trim()}
                  className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold shrink-0 disabled:opacity-50 flex items-center gap-1.5 transition-colors"
                >
                  {busy ? <Loader2 size={14} className="animate-spin" /> : <Mail size={14} />}
                  Send test
                </button>
              </div>
              {smtpResult && (
                <div className="px-3 py-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/50 text-emerald-700 dark:text-emerald-400 text-xs font-semibold flex items-center gap-1.5">
                  <Check size={13} /> {smtpResult}
                </div>
              )}
              <button
                onClick={onComplete}
                className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold flex items-center justify-center gap-1.5 transition-colors"
              >
                <Check size={15} /> Finish setup — open dashboard
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default FirstBootWizard;
