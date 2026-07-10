import React, { useState, useEffect } from 'react';
import { Mail, Lock, Loader2, KeyRound, RotateCcw, Smartphone, Eye, EyeOff, ArrowRight, Database, Cpu, TrendingUp } from 'lucide-react';
import { apiService, apiOrigin } from '../services/api';
import DequaLogo from './DequaLogo';

const _API_BASE = `${apiOrigin}/api/v1`;

interface LoginProps {
  onLoginSuccess: (user: any) => void;
  verificationMessage?: string | null;
  verificationError?: string | null;
}

type LoginStep = 'credentials' | 'signup' | 'request_sent' | '2fa' | 'forgot' | 'reset_sent';

interface NewsItem {
  id: number;
  tag: string;
  tagColor: string;
  title: string;
  description: string;
  date: string;
}

const NEWS_FEED: NewsItem[] = [
  {
    id: 1,
    tag: "RELEASE V2.4",
    tagColor: "bg-indigo-500/10 text-indigo-300 border-indigo-500/30",
    title: "Zero-Latency Schema Drift Detection",
    description: "Dequa V2.4 introduces real-time pipeline monitoring that automatically halts corrupted data formats and warns team nodes instantly.",
    date: "July 2026",
  },
  {
    id: 2,
    tag: "AI & AGENTS",
    tagColor: "bg-purple-500/10 text-purple-300 border-purple-500/30",
    title: "Gemini 1.5 Integration Live",
    description: "Enjoy zero-config data mappings! Leverage our upgraded LLM orchestration to generate pipeline mappings from flat JSON and database schemas.",
    date: "June 2026",
  },
  {
    id: 3,
    tag: "MARKET INSIGHT",
    tagColor: "bg-cyan-500/10 text-cyan-300 border-cyan-500/30",
    title: "The Shift to Agentic Data Pipelines",
    description: "Gartner projects that by 2028, 80% of data integration workflows will utilize autonomous agentic design patterns to self-heal pipeline breaks.",
    date: "May 2026",
  },
];

const ParticleCanvas: React.FC = () => {
  const canvasRef = React.useRef<HTMLCanvasElement>(null);

  React.useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animationFrameId: number;
    let width = (canvas.width = canvas.offsetWidth);
    let height = (canvas.height = canvas.offsetHeight);

    const handleResize = () => {
      if (!canvas) return;
      width = canvas.width = canvas.offsetWidth;
      height = canvas.height = canvas.offsetHeight;
    };

    window.addEventListener('resize', handleResize);

    const particles: Array<{
      x: number;
      y: number;
      vx: number;
      vy: number;
      radius: number;
      baseColor: string;
    }> = [];

    const numParticles = 45;
    const colors = ['#6366f1', '#a855f7', '#3b82f6', '#06b6d4'];

    for (let i = 0; i < numParticles; i++) {
      particles.push({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 0.4,
        vy: (Math.random() - 0.5) * 0.4,
        radius: Math.random() * 2 + 1.5,
        baseColor: colors[Math.floor(Math.random() * colors.length)],
      });
    }

    let mouseX = -1000;
    let mouseY = -1000;

    const handleMouseMove = (e: MouseEvent) => {
      const rect = canvas.getBoundingClientRect();
      mouseX = e.clientX - rect.left;
      mouseY = e.clientY - rect.top;
    };

    const handleMouseLeave = () => {
      mouseX = -1000;
      mouseY = -1000;
    };

    window.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseleave', handleMouseLeave);

    const draw = () => {
      ctx.clearRect(0, 0, width, height);

      particles.forEach((p) => {
        if (mouseX !== -1000 && mouseY !== -1000) {
          const dx = mouseX - p.x;
          const dy = mouseY - p.y;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist < 150) {
            p.x += dx * 0.02;
            p.y += dy * 0.02;
          }
        }

        p.x += p.vx;
        p.y += p.vy;

        if (p.x < 0) p.x = width;
        else if (p.x > width) p.x = 0;
        if (p.y < 0) p.y = height;
        else if (p.y > height) p.y = 0;

        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fillStyle = p.baseColor;
        ctx.globalAlpha = 0.6;
        ctx.fill();
      });

      ctx.globalAlpha = 0.12;
      for (let i = 0; i < particles.length; i++) {
        for (let j = i + 1; j < particles.length; j++) {
          const p1 = particles[i];
          const p2 = particles[j];
          const dx = p1.x - p2.x;
          const dy = p1.y - p2.y;
          const dist = Math.sqrt(dx * dx + dy * dy);

          if (dist < 110) {
            ctx.beginPath();
            ctx.moveTo(p1.x, p1.y);
            ctx.lineTo(p2.x, p2.y);
            ctx.strokeStyle = '#6366f1';
            ctx.globalAlpha = (110 - dist) * 0.0015;
            ctx.lineWidth = 0.6;
            ctx.stroke();
          }
        }
      }
      ctx.globalAlpha = 1.0;

      animationFrameId = requestAnimationFrame(draw);
    };

    draw();

    return () => {
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseleave', handleMouseLeave);
      cancelAnimationFrame(animationFrameId);
    };
  }, []);

  return <canvas ref={canvasRef} className="absolute inset-0 w-full h-full pointer-events-none" />;
};

export const Login: React.FC<LoginProps> = ({ onLoginSuccess, verificationMessage, verificationError }) => {
  const [step, setStep] = useState<LoginStep>('credentials');

  // Credentials step
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [partialToken, setPartialToken] = useState('');

  // Access-request (signup) step
  const [requestMessage, setRequestMessage] = useState('');

  // 2FA step
  const [totpCode, setTotpCode] = useState('');

  // Forgot password step
  const [resetEmail, setResetEmail] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>(() => {
    const oauthErr = sessionStorage.getItem('dequa_oauth_error') || '';
    if (oauthErr) sessionStorage.removeItem('dequa_oauth_error');
    return oauthErr;
  });

  const [newsIndex, setNewsIndex] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => {
      setNewsIndex((prev) => (prev + 1) % NEWS_FEED.length);
    }, 6000);
    return () => clearInterval(timer);
  }, []);

  const handleOAuth = (provider: 'google' | 'microsoft') => {
    window.location.href = `${_API_BASE}/auth/${provider}/login`;
  };

  const handleSignupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password || loading) return;
    setLoading(true);
    setError('');
    try {
      const data = await apiService.signup({
        email,
        password_plain: password,
      });
      setRequestMessage(data.message || 'Access request submitted. An administrator must approve your account before you can sign in.');
      setPassword('');
      setStep('request_sent');
    } catch (err: any) {
      setError(err.message || 'Access request failed. Please try again.');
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
    <div className="min-h-screen w-full flex flex-col lg:flex-row bg-[#05070a] text-slate-100 font-sans overflow-hidden relative">
      {/* ── Full Screen Cohesive Backdrop ── */}
      {/* Dynamic background gradient */}
      <div className="absolute inset-0 bg-gradient-to-br from-[#05070a] via-[#0b101a] to-[#05070a] pointer-events-none z-0" />
      
      {/* Ambient color highlights */}
      <div className="absolute top-[-20%] left-[-10%] w-[50%] h-[50%] rounded-full pointer-events-none bg-[radial-gradient(circle,rgba(99,102,241,0.08)_0%,transparent_70%)] blur-[100px] z-0 animate-pulse duration-[10000ms]" />
      <div className="absolute bottom-[-20%] right-[-10%] w-[55%] h-[55%] rounded-full pointer-events-none bg-[radial-gradient(circle,rgba(168,85,247,0.06)_0%,transparent_70%)] blur-[120px] z-0 animate-pulse duration-[12000ms]" />
      <div className="absolute top-[20%] right-[10%] w-[45%] h-[45%] rounded-full pointer-events-none bg-[radial-gradient(circle,rgba(59,130,246,0.05)_0%,transparent_70%)] blur-[110px] z-0" />

      {/* Grid overlay */}
      <div className="absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.005)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.005)_1px,transparent_1px)] bg-[size:40px_40px] pointer-events-none z-0" />

      {/* Shared Particle Canvas */}
      <div className="absolute inset-0 z-0 pointer-events-none opacity-80">
        <ParticleCanvas />
      </div>

      {/* Left Pane - Form */}
      <div className="flex-1 flex items-center justify-center p-6 lg:p-12 z-10 relative">
        {/* Login card — glassmorphic dark glass */}
        <div className="w-full max-w-md relative overflow-hidden bg-slate-950/35 backdrop-blur-xl border border-white/5 rounded-[24px] shadow-[0_24px_50px_rgba(0,0,0,0.4)] p-8">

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
              : <DequaLogo size={64} />
            }
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-50 -tracking-[0.02em]">
            {step === '2fa'
              ? 'Two-Factor Auth'
              : step === 'forgot' || step === 'reset_sent'
                ? 'Reset Password'
                : step === 'signup' || step === 'request_sent'
                  ? 'Request Access'
                  : 'Dequa ETL Platform'}
          </h1>
          <p className="text-xs mt-1.5 font-medium text-slate-400/90">
            {step === '2fa'
              ? 'Enter the 6-digit code from your authenticator app'
              : step === 'forgot'
                ? 'Enter your email to receive a reset link'
                : step === 'reset_sent'
                  ? 'Check your inbox for the reset link'
                  : step === 'signup'
                    ? 'An administrator must approve new accounts'
                    : step === 'request_sent'
                      ? 'Your request is pending admin review'
                      : 'AI-Powered Data Reconciliation & Quality'}
          </p>
        </div>

        {/* Verification Message */}
        {verificationMessage && (
          <div className="mb-5 p-3.5 rounded-xl text-xs font-semibold leading-relaxed flex items-start gap-2 bg-emerald-500/10 border border-emerald-500/25 text-emerald-300">
            <span className="shrink-0 mt-0.5">✓</span>
            {verificationMessage}
          </div>
        )}

        {/* Verification Error */}
        {verificationError && (
          <div className="mb-5 p-3.5 rounded-xl text-xs font-semibold leading-relaxed flex items-start gap-2 bg-red-500/10 border border-red-500/25 text-red-300">
            <span className="shrink-0 mt-0.5">⚠</span>
            {verificationError}
          </div>
        )}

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
                Request access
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
            <div className="p-3 rounded-xl text-[11px] leading-relaxed bg-indigo-500/10 border border-indigo-500/25 text-indigo-300">
              Submit your details to request access to this workspace. An administrator will review and approve your account before you can sign in.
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
                ? <><Loader2 size={14} className="animate-spin" />Submitting Request…</>
                : <><KeyRound size={14} />Request Access</>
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
        {/* Step: access request submitted                                    */}
        {/* ---------------------------------------------------------------- */}
        {step === 'request_sent' && (
          <div className="text-center space-y-4">
            <div className="p-4 rounded-xl text-sm font-medium bg-emerald-500/10 border border-emerald-500/25 text-emerald-300">
              {requestMessage}
            </div>
            <p className="text-[11px] text-slate-500 leading-relaxed">
              Your request for <span className="font-bold text-slate-400">{email}</span> is pending review. Once an administrator approves it, you can sign in with the password you chose.
            </p>
            <button
              onClick={() => { setStep('credentials'); setError(''); }}
              className="w-full h-12 rounded-xl font-bold text-xs uppercase tracking-widest transition-all bg-white/5 border border-white/10 hover:bg-white/10 text-slate-200 tracking-[0.08em]"
            >
              ← Back to Sign In
            </button>
          </div>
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

      {/* Right Pane - Visuals & News (hidden on mobile, visible on desktop) */}
      <div className="hidden lg:flex w-[48%] xl:w-[45%] flex-col justify-between p-12 border-l border-white/5 relative z-10">

        {/* Logo/Branding in right panel header */}
        <div className="z-10 flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-indigo-500/20 to-purple-500/20 border border-indigo-500/30 flex items-center justify-center shadow-[0_0_15px_rgba(99,102,241,0.15)]">
            <DequaLogo size={28} />
          </div>
          <div>
            <div className="font-bold text-sm text-slate-100 tracking-wide">Dequa AI Engine</div>
            <div className="text-[10px] text-slate-400 font-semibold tracking-wider uppercase">Data Intelligence Hub</div>
          </div>
        </div>

        {/* Center illustration: A abstract glowing dashboard telemetry mockup */}
        <div className="z-10 my-auto py-12 flex flex-col items-center justify-center relative">
          <div className="w-full max-w-sm rounded-2xl bg-slate-900/40 backdrop-blur-md border border-white/5 p-6 shadow-2xl relative overflow-hidden group hover:border-indigo-500/20 transition-all duration-300">
            <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-indigo-500 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500" />
            
            <div className="flex items-center justify-between mb-4">
              <span className="text-[10px] font-bold uppercase tracking-widest text-indigo-400">Live Telemetry Node</span>
              <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
            </div>
            
            <div className="space-y-3.5">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-lg bg-indigo-500/10 text-indigo-300">
                  <Database size={16} />
                </div>
                <div className="flex-1">
                  <div className="h-1.5 w-full rounded bg-slate-800 relative overflow-hidden">
                    <div className="absolute inset-y-0 left-0 bg-gradient-to-r from-indigo-500 to-purple-500 rounded animate-pulse" style={{ width: '70%' }}></div>
                  </div>
                  <div className="text-[9px] text-slate-500 mt-1 font-medium">Reconciliation Accuracy: 99.98%</div>
                </div>
              </div>
              
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-lg bg-purple-500/10 text-purple-300">
                  <Cpu size={16} />
                </div>
                <div className="flex-1">
                  <div className="h-1.5 w-full rounded bg-slate-800 relative overflow-hidden">
                    <div className="absolute inset-y-0 left-0 bg-gradient-to-r from-purple-500 to-cyan-500 rounded animate-pulse" style={{ width: '85%' }}></div>
                  </div>
                  <div className="text-[9px] text-slate-500 mt-1 font-medium">AI Schema Inferences: 42,809 / sec</div>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <div className="p-2 rounded-lg bg-cyan-500/10 text-cyan-300">
                  <TrendingUp size={16} />
                </div>
                <div className="flex-1">
                  <div className="h-1.5 w-full rounded bg-slate-800 relative overflow-hidden">
                    <div className="absolute inset-y-0 left-0 bg-gradient-to-r from-cyan-500 to-emerald-500 rounded animate-pulse" style={{ width: '60%' }}></div>
                  </div>
                  <div className="text-[9px] text-slate-500 mt-1 font-medium">Drift Detect Latency: &lt; 8.4ms</div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Carousel: News & Insights */}
        <div className="z-10 mt-auto">
          <div className="min-h-[140px] flex flex-col justify-between">
            <div className="space-y-3">
              <div className="flex items-center gap-2.5">
                <span className={`px-2.5 py-0.5 rounded-full text-[9px] font-bold tracking-wider border ${NEWS_FEED[newsIndex].tagColor}`}>
                  {NEWS_FEED[newsIndex].tag}
                </span>
                <span className="text-[10px] font-medium text-slate-500">{NEWS_FEED[newsIndex].date}</span>
              </div>
              
              <h2 className="text-lg font-bold text-slate-100 leading-snug tracking-tight">
                {NEWS_FEED[newsIndex].title}
              </h2>
              
              <p className="text-xs text-slate-400 leading-relaxed font-medium">
                {NEWS_FEED[newsIndex].description}
              </p>
            </div>
            
            {/* Carousel navigation and progress indicators */}
            <div className="flex items-center justify-between pt-6 border-t border-white/5">
              <div className="flex items-center gap-1.5">
                {NEWS_FEED.map((_, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setNewsIndex(idx)}
                    className={`h-1.5 rounded-full transition-all duration-300 ${
                      idx === newsIndex ? 'w-6 bg-indigo-500' : 'w-1.5 bg-slate-700 hover:bg-slate-500'
                    }`}
                    aria-label={`Go to slide ${idx + 1}`}
                  />
                ))}
              </div>
              
              <button
                type="button"
                onClick={() => setNewsIndex((prev) => (prev + 1) % NEWS_FEED.length)}
                className="inline-flex items-center gap-1 text-[10px] font-bold text-indigo-400 hover:text-indigo-300 transition-colors uppercase tracking-wider bg-transparent border-0 outline-none cursor-pointer"
              >
                Next update <ArrowRight size={12} />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
