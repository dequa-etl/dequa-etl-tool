import React, { useState } from 'react';
import { ShieldCheck, Mail, Lock, Loader2, KeyRound, RotateCcw, Smartphone } from 'lucide-react';
import { apiService } from '../services/api';

interface LoginProps {
  onLoginSuccess: (user: any) => void;
}

type LoginStep = 'credentials' | '2fa' | 'forgot' | 'reset_sent';

export const Login: React.FC<LoginProps> = ({ onLoginSuccess }) => {
  const [step, setStep] = useState<LoginStep>('credentials');

  // Credentials step
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [partialToken, setPartialToken] = useState('');

  // 2FA step
  const [totpCode, setTotpCode] = useState('');

  // Forgot password step
  const [resetEmail, setResetEmail] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // ---------------------------------------------------------------------------
  // Step 1 — credentials
  // ---------------------------------------------------------------------------
  const handleCredentials = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password || loading) return;
    setLoading(true);
    setError('');
    try {
      const data = await apiService.login(email, password, rememberMe);
      if (data.requires_2fa) {
        setPartialToken(data.partial_token);
        setStep('2fa');
      } else {
        onLoginSuccess(data.user);
      }
    } catch (err: any) {
      setError(err.message || 'Incorrect email or password. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  // ---------------------------------------------------------------------------
  // Step 2 — TOTP 2FA verification
  // ---------------------------------------------------------------------------
  const handle2FA = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!totpCode || loading) return;
    setLoading(true);
    setError('');
    try {
      const data = await apiService.complete2FALogin(partialToken, totpCode);
      onLoginSuccess(data.user);
    } catch (err: any) {
      setError(err.message || 'Invalid authenticator code. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  // ---------------------------------------------------------------------------
  // Forgot password
  // ---------------------------------------------------------------------------
  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetEmail || loading) return;
    setLoading(true);
    setError('');
    try {
      await apiService.forgotPassword(resetEmail);
      setStep('reset_sent');
    } catch {
      setStep('reset_sent'); // always show success to prevent email enumeration
    } finally {
      setLoading(false);
    }
  };

  // ---------------------------------------------------------------------------
  // Shared card wrapper
  // ---------------------------------------------------------------------------
  return (
    <div className="h-full w-full flex items-center justify-center relative p-6 font-sans">
      <div className="absolute top-[15%] left-[20%] w-[40%] h-[40%] rounded-full bg-indigo-500/10 blur-[130px] pointer-events-none animate-pulse" style={{ animationDuration: '6s' }} />
      <div className="absolute bottom-[15%] right-[20%] w-[45%] h-[45%] rounded-full bg-purple-500/5 blur-[130px] pointer-events-none animate-pulse" style={{ animationDuration: '8s' }} />

      <div className="w-full max-w-md glass-panel p-8 rounded-3xl border border-white/10 shadow-2xl relative overflow-hidden bg-gradient-to-b from-brand-dark/90 to-brand-deep/95">
        <div className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-indigo-500/0 via-indigo-500/55 to-purple-500/0" />

        {/* Header */}
        <div className="text-center mb-8">
          <div className="inline-flex h-14 w-14 rounded-2xl bg-indigo-500/15 border border-indigo-500/25 items-center justify-center text-indigo-400 mb-4 glow-indigo">
            {step === '2fa' ? <Smartphone size={30} /> : <ShieldCheck size={30} className="glow-text-indigo" />}
          </div>
          <h2 className="text-2xl font-extrabold text-white tracking-tight uppercase">
            {step === '2fa' ? 'Two-Factor Auth' : step === 'forgot' || step === 'reset_sent' ? 'Reset Password' : 'Aegis SaaS Platform'}
          </h2>
          <p className="text-xs text-slate-400 mt-1.5 font-medium">
            {step === '2fa' ? 'Enter the 6-digit code from your authenticator app'
              : step === 'forgot' ? 'Enter your email to receive a reset link'
              : step === 'reset_sent' ? 'Check your inbox for the reset link'
              : 'ETL Reconciliation & Continuous Diagnostics'}
          </p>
        </div>

        {error && (
          <div className="mb-6 p-4 rounded-xl bg-brand-rose/10 border border-brand-rose/25 text-brand-rose text-xs font-semibold leading-relaxed">
            {error}
          </div>
        )}

        {/* ---------------------------------------------------------------- */}
        {/* Step: credentials                                                 */}
        {/* ---------------------------------------------------------------- */}
        {step === 'credentials' && (
          <form onSubmit={handleCredentials} className="space-y-4">
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5 ml-1">Email Address</label>
              <div className="relative flex items-center">
                <Mail className="absolute left-3.5 text-slate-500" size={15} />
                <input
                  type="email" value={email} onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@company.com" required
                  className="w-full bg-white/5 border border-white/10 focus:border-indigo-500/50 focus:bg-indigo-500/5 rounded-xl pl-11 pr-4 py-3 text-sm text-white focus:outline-none transition-all placeholder:text-slate-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5 ml-1">Password</label>
              <div className="relative flex items-center">
                <Lock className="absolute left-3.5 text-slate-500" size={15} />
                <input
                  type="password" value={password} onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••" required
                  className="w-full bg-white/5 border border-white/10 focus:border-indigo-500/50 focus:bg-indigo-500/5 rounded-xl pl-11 pr-4 py-3 text-sm text-white focus:outline-none transition-all placeholder:text-slate-500"
                />
              </div>
            </div>

            {/* Remember me + Forgot password row */}
            <div className="flex items-center justify-between pt-1">
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox" checked={rememberMe} onChange={(e) => setRememberMe(e.target.checked)}
                  className="w-3.5 h-3.5 accent-indigo-500 rounded"
                />
                <span className="text-[11px] text-slate-400 font-medium">Remember me for 30 days</span>
              </label>
              <button
                type="button" onClick={() => { setResetEmail(email); setError(''); setStep('forgot'); }}
                className="text-[11px] text-indigo-400 hover:text-indigo-300 font-semibold transition-colors"
              >
                Forgot password?
              </button>
            </div>

            <button
              type="submit" disabled={loading}
              className="w-full h-12 mt-2 rounded-xl bg-indigo-500 hover:bg-indigo-600 active:scale-[0.98] text-white text-xs font-bold uppercase tracking-wider transition-all flex items-center justify-center gap-2 shadow-lg shadow-indigo-500/20"
            >
              {loading ? <><Loader2 size={14} className="animate-spin" />Validating credentials...</> : <><KeyRound size={14} />Sign In Securely</>}
            </button>
          </form>
        )}

        {/* ---------------------------------------------------------------- */}
        {/* Step: TOTP 2FA                                                    */}
        {/* ---------------------------------------------------------------- */}
        {step === '2fa' && (
          <form onSubmit={handle2FA} className="space-y-4">
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5 ml-1">Authenticator Code</label>
              <input
                type="text" value={totpCode} onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="000000" required maxLength={6} inputMode="numeric"
                className="w-full bg-white/5 border border-white/10 focus:border-indigo-500/50 rounded-xl px-4 py-3 text-2xl text-white text-center tracking-[0.4em] focus:outline-none transition-all placeholder:text-slate-600"
              />
            </div>

            <button
              type="submit" disabled={loading || totpCode.length !== 6}
              className="w-full h-12 rounded-xl bg-indigo-500 hover:bg-indigo-600 disabled:opacity-50 text-white text-xs font-bold uppercase tracking-wider transition-all flex items-center justify-center gap-2"
            >
              {loading ? <><Loader2 size={14} className="animate-spin" />Verifying...</> : <><Smartphone size={14} />Verify Code</>}
            </button>

            <button type="button" onClick={() => { setStep('credentials'); setTotpCode(''); setError(''); }}
              className="w-full text-center text-[11px] text-slate-500 hover:text-slate-300 transition-colors pt-1">
              ← Back to sign in
            </button>
          </form>
        )}

        {/* ---------------------------------------------------------------- */}
        {/* Step: forgot password                                             */}
        {/* ---------------------------------------------------------------- */}
        {step === 'forgot' && (
          <form onSubmit={handleForgotPassword} className="space-y-4">
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5 ml-1">Email Address</label>
              <div className="relative flex items-center">
                <Mail className="absolute left-3.5 text-slate-500" size={15} />
                <input
                  type="email" value={resetEmail} onChange={(e) => setResetEmail(e.target.value)}
                  placeholder="you@company.com" required
                  className="w-full bg-white/5 border border-white/10 focus:border-indigo-500/50 rounded-xl pl-11 pr-4 py-3 text-sm text-white focus:outline-none transition-all placeholder:text-slate-500"
                />
              </div>
            </div>

            <button type="submit" disabled={loading}
              className="w-full h-12 rounded-xl bg-indigo-500 hover:bg-indigo-600 text-white text-xs font-bold uppercase tracking-wider transition-all flex items-center justify-center gap-2">
              {loading ? <><Loader2 size={14} className="animate-spin" />Sending...</> : <><RotateCcw size={14} />Send Reset Link</>}
            </button>

            <button type="button" onClick={() => { setStep('credentials'); setError(''); }}
              className="w-full text-center text-[11px] text-slate-500 hover:text-slate-300 transition-colors pt-1">
              ← Back to sign in
            </button>
          </form>
        )}

        {/* ---------------------------------------------------------------- */}
        {/* Step: reset link sent confirmation                                */}
        {/* ---------------------------------------------------------------- */}
        {step === 'reset_sent' && (
          <div className="text-center space-y-4">
            <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-400 text-sm font-medium">
              If <span className="font-bold">{resetEmail}</span> is registered, a reset link has been sent. Check your inbox.
            </div>
            <button onClick={() => { setStep('credentials'); setError(''); }}
              className="w-full h-12 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white text-xs font-bold uppercase tracking-wider transition-all">
              ← Back to Sign In
            </button>
          </div>
        )}

        {/* Demo accounts hint (no passwords) */}
        {step === 'credentials' && (
          <div className="mt-8 pt-6 border-t border-white/5">
            <span className="block text-[9px] font-bold uppercase tracking-wider text-slate-500 mb-3 text-center">
              Demo Accounts (click to pre-fill email)
            </span>
            <div className="grid grid-cols-2 gap-2">
              {[
                { label: 'Tenant Admin', email: 'admin@aegis.com' },
                { label: 'Data Engineer', email: 'engineer@aegis.com' },
                { label: 'Viewer / Client', email: 'viewer@aegis.com' },
                { label: 'Super Admin', email: 'super@aegis.com' },
              ].map(({ label, email: demoEmail }) => (
                <button key={demoEmail} onClick={() => setEmail(demoEmail)}
                  className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/5 hover:border-indigo-500/30 text-left flex flex-col gap-0.5 transition-all">
                  <span className="text-white text-[9px] font-bold uppercase tracking-wider">{label}</span>
                  <span className="text-[8px] text-slate-400 truncate">{demoEmail}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
