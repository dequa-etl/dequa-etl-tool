import React, { useState } from 'react';
import { Mail, Lock, Loader2, KeyRound, RotateCcw, Smartphone, Eye, EyeOff } from 'lucide-react';
import { apiService, apiOrigin } from '../services/api';
import AegisLogo from './AegisLogo';

const _API_BASE = `${apiOrigin}/api/v1`;

interface LoginProps {
  onLoginSuccess: (user: any) => void;
}

type LoginStep = 'credentials' | 'signup' | '2fa' | 'forgot' | 'reset_sent';

export const Login: React.FC<LoginProps> = ({ onLoginSuccess }) => {
  const [step, setStep] = useState<LoginStep>('credentials');

  // Credentials step
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [partialToken, setPartialToken] = useState('');

  // Signup step
  const [companyName, setCompanyName] = useState('');

  // 2FA step
  const [totpCode, setTotpCode] = useState('');

  // Forgot password step
  const [resetEmail, setResetEmail] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>(() => {
    const oauthErr = sessionStorage.getItem('aegis_oauth_error') || '';
    if (oauthErr) sessionStorage.removeItem('aegis_oauth_error');
    return oauthErr;
  });

  const handleOAuth = (provider: 'google' | 'microsoft') => {
    window.location.href = `${_API_BASE}/auth/${provider}/login`;
  };

  const handleSignupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password || !companyName || loading) return;
    setLoading(true);
    setError('');
    try {
      const data = await apiService.signup({
        email,
        password_plain: password,
        company_name: companyName
      });
      onLoginSuccess(data.user);
    } catch (err: any) {
      setError(err.message || 'Signup failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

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
  // Render
  // ---------------------------------------------------------------------------
  return (
    <div className="h-full w-full flex items-center justify-center relative p-6 font-sans overflow-hidden">
      {/* Animated background orbs */}
      <div className="absolute top-[10%] left-[15%] w-[50%] h-[50%] rounded-full pointer-events-none animate-pulse bg-[radial-gradient(circle,rgba(99,102,241,0.15)_0%,transparent_70%)] blur-[60px] duration-[6000ms]" />
      <div className="absolute bottom-[10%] right-[15%] w-[45%] h-[45%] rounded-full pointer-events-none animate-pulse bg-[radial-gradient(circle,rgba(139,92,246,0.1)_0%,transparent_70%)] blur-[80px] duration-[9000ms]" />
      <div className="absolute top-[40%] right-[30%] w-[30%] h-[30%] rounded-full pointer-events-none animate-pulse bg-[radial-gradient(circle,rgba(59,130,246,0.08)_0%,transparent_70%)] blur-[60px] duration-[12000ms]" />

      {/* Login card — always dark glass */}
      <div className="w-full max-w-md relative overflow-hidden bg-gradient-to-br from-slate-900/90 to-slate-950/95 backdrop-blur-xl border border-white/10 rounded-[24px] shadow-[0_32px_64px_rgba(0,0,0,0.5)] p-8">

        {/* Top gradient accent line */}
        <div className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-transparent via-indigo-500/60 via-purple-500/40 to-transparent" />

        {/* Subtle inner glow */}
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-3/4 h-px bg-white/5" />

        {/* Header */}
        <div className="text-center mb-8">
          <div className="inline-flex h-16 w-16 rounded-2xl items-center justify-center mb-4 relative">
            {step === '2fa'
              ? (
                <div className="bg-gradient-to-br from-indigo-500/20 to-purple-500/15 border border-indigo-500/30 shadow-[0_0_24px_rgba(99,102,241,0.2)] h-16 w-16 rounded-2xl flex items-center justify-center">
                  <Smartphone size={28} className="text-indigo-300" />
                </div>
              )
              : <AegisLogo size={64} />
            }
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-50 -tracking-[0.02em]">
            {step === '2fa'
              ? 'Two-Factor Auth'
              : step === 'forgot' || step === 'reset_sent'
                ? 'Reset Password'
                : 'Aegis ETL Platform'}
          </h1>
          <p className="text-xs mt-1.5 font-medium text-slate-400/90">
            {step === '2fa'
              ? 'Enter the 6-digit code from your authenticator app'
              : step === 'forgot'
                ? 'Enter your email to receive a reset link'
                : step === 'reset_sent'
                  ? 'Check your inbox for the reset link'
                  : 'AI-Powered Data Reconciliation & Quality'}
          </p>
        </div>

        {/* Error message */}
        {error && (
          <div className="mb-5 p-3.5 rounded-xl text-xs font-semibold leading-relaxed flex items-start gap-2 bg-red-500/10 border border-red-500/25 text-red-300">
            <span className="shrink-0 mt-0.5">⚠</span>
            {error}
          </div>
        )}

        {/* ---------------------------------------------------------------- */}
        {/* Step: credentials                                                 */}
        {/* ---------------------------------------------------------------- */}
        {step === 'credentials' && (
          <div>


          <form onSubmit={handleCredentials} className="space-y-4">
            {/* Email field */}
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-widest mb-1.5 ml-0.5 text-slate-400/80">
                Email Address
              </label>
              <div className="relative flex items-center">
                <Mail className="absolute left-3.5 pointer-events-none text-slate-500/80" size={14} />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@company.com"
                  required
                  className="w-full bg-white/5 border border-white/10 rounded-xl pl-11 pr-4 py-3 text-sm text-slate-200 placeholder-slate-500 outline-none transition-all duration-200 focus:border-indigo-500/50 focus:bg-indigo-500/5 focus:ring-4 focus:ring-indigo-500/10"
                />
              </div>
            </div>

            {/* Password field */}
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-widest mb-1.5 ml-0.5 text-slate-400/80">
                Password
              </label>
              <div className="relative flex items-center">
                <Lock className="absolute left-3.5 pointer-events-none text-slate-500/80" size={14} />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  required
                  className="w-full bg-white/5 border border-white/10 rounded-xl pl-11 pr-12 py-3 text-sm text-slate-200 placeholder-slate-500 outline-none transition-all duration-200 focus:border-indigo-500/50 focus:bg-indigo-500/5 focus:ring-4 focus:ring-indigo-500/10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3.5 text-slate-500 hover:text-slate-300 transition-colors"
                >
                  {showPassword ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>
              </div>
            </div>

            {/* Remember me + Forgot password */}
            <div className="flex items-center justify-between pt-1">
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="w-3.5 h-3.5 rounded accent-indigo-500"
                />
                <span className="text-[11px] font-medium text-slate-400/80">Remember me for 30 days</span>
              </label>
              <button
                type="button"
                onClick={() => { setResetEmail(email); setError(''); setStep('forgot'); }}
                className="text-[11px] font-semibold text-indigo-400 hover:text-indigo-300 transition-colors"
              >
                Forgot password?
              </button>
            </div>

            {/* Sign in button */}
            <button
              type="submit"
              disabled={loading}
              className="w-full h-12 mt-2 rounded-xl font-bold text-xs uppercase tracking-widest transition-all flex items-center justify-center gap-2 relative overflow-hidden disabled:opacity-60 bg-gradient-to-r from-indigo-500 to-purple-500 hover:from-indigo-600 hover:to-purple-600 text-white shadow-lg shadow-indigo-500/20 hover:shadow-indigo-500/40 tracking-[0.08em]"
            >
              {loading
                ? <><Loader2 size={14} className="animate-spin" />Validating credentials…</>
                : <><KeyRound size={14} />Sign In Securely</>
              }
            </button>

            <div className="text-center pt-3 border-t border-white/5 mt-4">
              <span className="text-[11px] text-slate-500">Don't have an account? </span>
              <button
                type="button"
                onClick={() => { setStep('signup'); setError(''); }}
                className="text-[11px] font-semibold text-indigo-400 hover:text-indigo-300 transition-colors"
              >
                Sign up free
              </button>
            </div>
          </form>
          </div>
        )}

        {/* ---------------------------------------------------------------- */}
        {/* Step: signup                                                      */}
        {/* ---------------------------------------------------------------- */}
        {step === 'signup' && (
          <form onSubmit={handleSignupSubmit} className="space-y-4">
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-widest mb-1.5 ml-0.5 text-slate-400/80">
                Company / Tenant Name
              </label>
              <input
                type="text"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                placeholder="Acme Corp"
                required
                className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-sm text-slate-200 placeholder-slate-550 outline-none transition-all duration-200 focus:border-indigo-500/50 focus:bg-indigo-500/5 focus:ring-4 focus:ring-indigo-500/10"
              />
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase tracking-widest mb-1.5 ml-0.5 text-slate-400/80">
                Email Address
              </label>
              <div className="relative flex items-center">
                <Mail className="absolute left-3.5 pointer-events-none text-slate-500/80" size={14} />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@company.com"
                  required
                  className="w-full bg-white/5 border border-white/10 rounded-xl pl-11 pr-4 py-3 text-sm text-slate-200 placeholder-slate-550 outline-none transition-all duration-200 focus:border-indigo-500/50 focus:bg-indigo-500/5 focus:ring-4 focus:ring-indigo-500/10"
                />
              </div>
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase tracking-widest mb-1.5 ml-0.5 text-slate-400/80">
                Password
              </label>
              <div className="relative flex items-center">
                <Lock className="absolute left-3.5 pointer-events-none text-slate-500/80" size={14} />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  required
                  className="w-full bg-white/5 border border-white/10 rounded-xl pl-11 pr-12 py-3 text-sm text-slate-200 placeholder-slate-550 outline-none transition-all duration-200 focus:border-indigo-500/50 focus:bg-indigo-500/5 focus:ring-4 focus:ring-indigo-500/10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3.5 text-slate-500 hover:text-slate-300"
                >
                  {showPassword ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full h-12 rounded-xl font-bold text-xs uppercase tracking-widest transition-all flex items-center justify-center gap-2 bg-gradient-to-r from-indigo-500 to-purple-500 hover:from-indigo-600 hover:to-purple-600 text-white shadow-lg shadow-indigo-500/20 hover:shadow-indigo-500/40 tracking-[0.08em]"
            >
              {loading
                ? <><Loader2 size={14} className="animate-spin" />Creating Account…</>
                : <><KeyRound size={14} />Register & Provision Workspace</>
              }
            </button>

            <button
              type="button"
              onClick={() => { setStep('credentials'); setError(''); }}
              className="w-full text-center text-[11px] transition-colors pt-1 text-slate-500 hover:text-slate-300"
            >
              ← Back to sign in
            </button>
          </form>
        )}

        {/* ---------------------------------------------------------------- */}
        {/* Step: TOTP 2FA                                                    */}
        {/* ---------------------------------------------------------------- */}
        {step === '2fa' && (
          <form onSubmit={handle2FA} className="space-y-4">
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-widest mb-1.5 ml-0.5 text-slate-400/80">
                Authenticator Code
              </label>
              <input
                type="text"
                value={totpCode}
                onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="000000"
                required
                maxLength={6}
                inputMode="numeric"
                className="w-full bg-white/5 border border-white/10 rounded-xl py-3.5 text-3xl text-slate-200 text-center tracking-[0.4em] outline-none font-mono transition-all duration-200 focus:border-indigo-500/50 focus:ring-4 focus:ring-indigo-500/10"
              />
            </div>

            <button
              type="submit"
              disabled={loading || totpCode.length !== 6}
              className="w-full h-12 rounded-xl font-bold text-xs uppercase tracking-widest transition-all flex items-center justify-center gap-2 disabled:opacity-50 bg-gradient-to-r from-indigo-500 to-purple-500 hover:from-indigo-600 hover:to-purple-600 text-white shadow-lg shadow-indigo-500/20 hover:shadow-indigo-500/40 tracking-[0.08em]"
            >
              {loading
                ? <><Loader2 size={14} className="animate-spin" />Verifying…</>
                : <><Smartphone size={14} />Verify Code</>
              }
            </button>

            <button
              type="button"
              onClick={() => { setStep('credentials'); setTotpCode(''); setError(''); }}
              className="w-full text-center text-[11px] transition-colors pt-1 text-slate-500 hover:text-slate-300"
            >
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
              <label className="block text-[10px] font-bold uppercase tracking-widest mb-1.5 ml-0.5 text-slate-400/80">
                Email Address
              </label>
              <div className="relative flex items-center">
                <Mail className="absolute left-3.5 pointer-events-none text-slate-500/80" size={14} />
                <input
                  type="email"
                  value={resetEmail}
                  onChange={(e) => setResetEmail(e.target.value)}
                  placeholder="you@company.com"
                  required
                  className="w-full bg-white/5 border border-white/10 rounded-xl pl-11 pr-4 py-3 text-sm text-slate-200 placeholder-slate-500 outline-none transition-all duration-200 focus:border-indigo-500/50 focus:bg-indigo-500/5 focus:ring-4 focus:ring-indigo-500/10"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full h-12 rounded-xl font-bold text-xs uppercase tracking-widest transition-all flex items-center justify-center gap-2 bg-gradient-to-r from-indigo-500 to-purple-500 hover:from-indigo-600 hover:to-purple-600 text-white shadow-lg shadow-indigo-500/20 hover:shadow-indigo-500/40 tracking-[0.08em]"
            >
              {loading
                ? <><Loader2 size={14} className="animate-spin" />Sending…</>
                : <><RotateCcw size={14} />Send Reset Link</>
              }
            </button>

            <button
              type="button"
              onClick={() => { setStep('credentials'); setError(''); }}
              className="w-full text-center text-[11px] transition-colors pt-1 text-slate-500 hover:text-slate-300"
            >
              ← Back to sign in
            </button>
          </form>
        )}

        {/* ---------------------------------------------------------------- */}
        {/* Step: reset link sent                                             */}
        {/* ---------------------------------------------------------------- */}
        {step === 'reset_sent' && (
          <div className="text-center space-y-4">
            <div className="p-4 rounded-xl text-sm font-medium bg-emerald-500/10 border border-emerald-500/25 text-emerald-300">
              If <span className="font-bold">{resetEmail}</span> is registered, a reset link has been sent. Check your inbox.
            </div>
            <button
              onClick={() => { setStep('credentials'); setError(''); }}
              className="w-full h-12 rounded-xl font-bold text-xs uppercase tracking-widest transition-all bg-white/5 border border-white/10 hover:bg-white/10 text-slate-200 tracking-[0.08em]"
            >
              ← Back to Sign In
            </button>
          </div>
        )}


      </div>
    </div>
  );
};
