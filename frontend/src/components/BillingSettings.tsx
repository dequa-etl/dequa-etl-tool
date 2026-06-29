import React, { useState, useEffect, useCallback } from 'react';
import { 
  Check, CreditCard, Sparkles, Download, 
  ArrowRight, ShieldCheck, HelpCircle, RefreshCw,
  Lock, KeyRound, AlertTriangle
} from 'lucide-react';
import { apiService } from '../services/api';
import { toast } from '../utils/toast';

interface UsageMetric {
  name: string;
  current: int;
  limit: int;
  percent: number;
}

interface BillingStatus {
  subscription_tier: string;
  status: string;
  billing_cycle: string;
  next_payment_at: string | null;
  metrics: UsageMetric[];
}

interface Invoice {
  id: string;
  date: string;
  amount: number;
  status: string;
  tier: string;
}

export const BillingSettings: React.FC<{ currentUser: any }> = ({ currentUser }) => {
  const [loading, setLoading] = useState(true);
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'annual'>('monthly');
  const [statusData, setStatusData] = useState<BillingStatus | null>(null);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [checkoutModalOpen, setCheckoutModalOpen] = useState(false);
  const [targetTier, setTargetTier] = useState<string | null>(null);
  
  // Card input states
  const [cardName, setCardName] = useState('');
  const [cardNumber, setCardNumber] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardCvv, setCardCvv] = useState('');
  const [paying, setPaying] = useState(false);

  const fetchBillingData = useCallback(async () => {
    try {
      setLoading(true);
      const [status, invs] = await Promise.all([
        apiService.get('/billing/status'),
        apiService.get('/billing/invoices')
      ]);
      setStatusData(status);
      setInvoices(invs);
      if (status) {
        setBillingCycle(status.billing_cycle as 'monthly' | 'annual');
      }
    } catch (e) {
      console.error(e);
      toast.error('Failed to load billing configuration', 'Please refresh or try again later.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchBillingData();
  }, [fetchBillingData]);

  const handleCheckoutSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetTier) return;
    
    // Simple mock validations
    if (cardNumber.replace(/\s/g, '').length < 16) {
      toast.error('Invalid Card Number', 'Please enter a valid 16-digit credit card number.');
      return;
    }
    if (!cardExpiry || !/^\d{2}\/\d{2}$/.test(cardExpiry)) {
      toast.error('Invalid Expiry Date', 'Please use MM/YY format.');
      return;
    }
    if (cardCvv.length < 3) {
      toast.error('Invalid CVV', 'Please enter a 3-digit security code.');
      return;
    }

    try {
      setPaying(true);
      
      // Submit checkout details to backend to simulate updating tenant subscription
      const res = await apiService.post('/billing/checkout', {
        tier: targetTier,
        billing_cycle: billingCycle
      });

      if (res.success) {
        // Sync local storage user state to force role/tier updates in React shell
        const localUser = JSON.parse(localStorage.getItem('aegis_user') || '{}');
        if (localUser.tenant) {
          localUser.tenant.subscription_tier = targetTier;
          localStorage.setItem('aegis_user', JSON.stringify(localUser));
        }

        toast.success(
          'Subscription Active!',
          `Successfully upgraded workspace to the ${targetTier.toUpperCase()} tier.`
        );
        
        setCheckoutModalOpen(false);
        setCardNumber('');
        setCardExpiry('');
        setCardCvv('');
        setCardName('');
        
        // Refresh billing limits UI
        fetchBillingData();
      }
    } catch (err: any) {
      toast.error('Checkout failed', err?.message || 'Transaction could not be processed.');
    } finally {
      setPaying(false);
    }
  };

  const downloadMockInvoice = (invoiceId: string) => {
    toast.success('Downloading Invoice', `Invoice ${invoiceId} statement generated successfully.`);
    // Simulate direct file download
    const dummyContent = `Aegis ETL SaaS Invoice\nInvoice ID: ${invoiceId}\nStatus: Paid\nThank you for your business!`;
    const blob = new Blob([dummyContent], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `aegis_invoice_${invoiceId}.txt`;
    link.click();
    URL.revokeObjectURL(url);
  };

  if (loading && !statusData) {
    return (
      <div className="flex flex-col items-center justify-center py-24 gap-4">
        <RefreshCw className="animate-spin text-blue-600" size={28} />
        <p className="text-sm text-slate-500 font-medium">Loading billing and usage details...</p>
      </div>
    );
  }

  const currentTier = statusData?.subscription_tier || 'free';

  // Plans config
  const plans = [
    {
      id: 'free',
      name: 'Free Starter',
      description: 'Ideal for prototyping and staging verification.',
      priceMonthly: 0,
      priceAnnual: 0,
      features: [
        'Up to 3 pipelines',
        'Up to 3 connections',
        'Up to 4 team users',
        '10 daily runs/day limit',
        'Ollama local AI integration'
      ]
    },
    {
      id: 'starter',
      name: 'Starter Scale',
      description: 'Built for small teams managing active workloads.',
      priceMonthly: 299,
      priceAnnual: 239,
      features: [
        'Up to 10 pipelines',
        'Up to 10 connections',
        'Up to 15 team users',
        '50 daily runs/day limit',
        'Standard GPT-3.5/Gemini Basic AI',
        'Email customer support (48h)'
      ]
    },
    {
      id: 'pro',
      name: 'Professional',
      description: 'For growing enterprises requiring serious observability.',
      priceMonthly: 999,
      priceAnnual: 799,
      features: [
        'Up to 50 pipelines',
        'Up to 50 connections',
        'Up to 50 team users',
        '500 daily runs/day limit',
        'Advanced Gemini Pro / GPT-4 access',
        'AI Drift + RCA + Copilot features',
        'Shared Slack channel support (8h)'
      ],
      popular: true
    },
    {
      id: 'enterprise',
      name: 'Enterprise Plus',
      description: 'Unlimited compute pipelines for global infrastructure.',
      priceMonthly: 4999,
      priceAnnual: 3999,
      features: [
        'Unlimited pipelines',
        'Unlimited connections',
        'Unlimited team users',
        'Unlimited daily runs',
        'Dedicated high-throughput LLM quotas',
        'Spark execution clustering',
        'Dedicated customer success manager'
      ]
    }
  ];

  return (
    <div className="space-y-8 font-sans">
      
      {/* ── SECTION 1: LIVE UTILIATION METERS ── */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm">
        <h3 className="text-base font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2 mb-1.5">
          <ShieldCheck className="text-blue-500" size={18} />
          Active Workspace Utilization
        </h3>
        <p className="text-xs text-slate-500 dark:text-slate-400 mb-6">
          Aegis enforces plan caps at API entry points. Below is the consumption status of your current plan 
          <strong className="text-blue-600 uppercase ml-1">({currentTier})</strong>.
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {statusData?.metrics.map(metric => {
            const isNearLimit = metric.percent >= 90.0;
            const isUnlimited = metric.limit === -1;
            return (
              <div key={metric.name} className="border border-slate-150 dark:border-slate-800/80 rounded-xl p-4 bg-slate-50/50 dark:bg-slate-950/20">
                <div className="flex items-center justify-between text-xs mb-2">
                  <span className="font-semibold text-slate-600 dark:text-slate-400">{metric.name}</span>
                  <span className={`font-bold ${isNearLimit ? 'text-rose-500' : 'text-slate-800 dark:text-slate-200'}`}>
                    {metric.current} / {isUnlimited ? '∞' : metric.limit}
                  </span>
                </div>
                <div className="h-2 w-full bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                  <div 
                    className={`h-full rounded-full transition-all duration-500 ${
                      isNearLimit 
                        ? 'bg-rose-500 shadow-pulse-red' 
                        : metric.percent >= 75.0 
                          ? 'bg-amber-500' 
                          : 'bg-blue-600'
                    }`}
                    style={{ width: `${isUnlimited ? 100 : metric.percent}%` }}
                  />
                </div>
                <div className="flex justify-between items-center mt-2.5">
                  <span className="text-[10px] text-slate-400 dark:text-slate-500">
                    {isUnlimited ? 'Unlimited availability' : `${metric.percent.toFixed(0)}% consumed`}
                  </span>
                  {isNearLimit && !isUnlimited && (
                    <span className="text-[9px] bg-red-50 dark:bg-red-950/20 text-red-600 dark:text-red-400 border border-red-100 dark:border-red-900/50 px-1.5 py-0.5 rounded font-bold uppercase tracking-wide">Limit warning</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* ── SECTION 2: SUBSCRIPTION PLANS GRID ── */}
      <div>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Sparkles className="text-amber-500 animate-pulse" size={17} />
              Upgrade Plan Tier
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Scale up validation connections and execute pipelines concurrently.</p>
          </div>

          {/* Pricing Cycle Toggle */}
          <div className="inline-flex items-center gap-2 bg-slate-100 dark:bg-slate-800/80 p-1 rounded-xl self-start sm:self-auto border border-slate-200 dark:border-slate-700">
            <button
              onClick={() => setBillingCycle('monthly')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                billingCycle === 'monthly'
                  ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              Monthly
            </button>
            <button
              onClick={() => setBillingCycle('annual')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                billingCycle === 'annual'
                  ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              Annual
              <span className="bg-green-100 dark:bg-green-950 text-green-700 dark:text-green-400 text-[9px] font-bold px-1.5 py-0.5 rounded-full border border-green-200 dark:border-green-900/50">
                -20%
              </span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {plans.map(plan => {
            const isCurrent = currentTier === plan.id;
            const price = billingCycle === 'monthly' ? plan.priceMonthly : plan.priceAnnual;
            return (
              <div 
                key={plan.id}
                className={`relative flex flex-col justify-between rounded-2xl p-6 bg-white dark:bg-slate-900 border transition-all ${
                  isCurrent 
                    ? 'border-blue-600 shadow-md ring-1 ring-blue-500/20 dark:bg-slate-900' 
                    : plan.popular
                      ? 'border-indigo-400 dark:border-indigo-850 shadow-sm shadow-indigo-100 dark:shadow-none'
                      : 'border-slate-200 dark:border-slate-800 hover:border-slate-350 dark:hover:border-slate-700'
                }`}
              >
                {/* Visual Badges */}
                {plan.popular && (
                  <span className="absolute -top-3 left-6 bg-gradient-to-r from-indigo-600 to-blue-600 text-white text-[9px] font-bold px-2.5 py-1 rounded-full uppercase tracking-wider shadow-sm">
                    Most Popular
                  </span>
                )}
                {isCurrent && (
                  <span className="absolute -top-3 right-6 bg-blue-100 dark:bg-blue-950 border border-blue-200 dark:border-blue-900 text-blue-700 dark:text-blue-400 text-[9px] font-bold px-2.5 py-1 rounded-full uppercase tracking-wider shadow-sm">
                    Active Plan
                  </span>
                )}

                <div>
                  <h4 className="text-sm font-bold text-slate-800 dark:text-slate-100">{plan.name}</h4>
                  <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-0.5 leading-normal">{plan.description}</p>
                  
                  {/* Price */}
                  <div className="mt-4 flex items-baseline">
                    <span className="text-2xl font-black text-slate-900 dark:text-slate-100">${price}</span>
                    <span className="text-[10px] text-slate-400 dark:text-slate-500 ml-1 font-semibold">
                      / {billingCycle === 'monthly' ? 'mo' : 'mo (billed annually)'}
                    </span>
                  </div>

                  {/* Feature list */}
                  <ul className="mt-6 space-y-2.5">
                    {plan.features.map((feat, idx) => (
                      <li key={idx} className="flex items-start gap-2 text-[11px] text-slate-655 dark:text-slate-400">
                        <Check size={13} className="text-emerald-500 mt-0.5 shrink-0" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-8 pt-4 border-t border-slate-100 dark:border-slate-800/80">
                  {isCurrent ? (
                    <button
                      disabled
                      className="w-full bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 text-xs font-bold py-2.5 rounded-xl cursor-default"
                    >
                      Current Subscription
                    </button>
                  ) : plan.id === 'free' ? (
                    <button
                      onClick={() => {
                        setTargetTier('free');
                        setCheckoutModalOpen(true);
                      }}
                      className="w-full bg-white dark:bg-slate-950 hover:bg-slate-50 dark:hover:bg-slate-900 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-800 text-xs font-bold py-2.5 rounded-xl transition-all"
                    >
                      Downgrade Tier
                    </button>
                  ) : (
                    <button
                      onClick={() => {
                        setTargetTier(plan.id);
                        setCheckoutModalOpen(true);
                      }}
                      className={`w-full text-xs font-bold py-2.5 rounded-xl transition-all flex items-center justify-center gap-1.5 ${
                        plan.popular
                          ? 'bg-blue-600 hover:bg-blue-700 text-white shadow-sm hover:shadow shadow-blue-200 dark:shadow-none'
                          : 'bg-white dark:bg-slate-950 hover:bg-slate-50 dark:hover:bg-slate-900 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-900'
                      }`}
                    >
                      Upgrade Workspace
                      <ArrowRight size={12} />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* ── SECTION 3: INVOICES HISTORY ── */}
      {currentTier !== 'free' && invoices.length > 0 && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm">
          <h3 className="text-base font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2 mb-4">
            <Download className="text-slate-500" size={17} />
            Billing Statements & Invoices
          </h3>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-850 text-slate-400 dark:text-slate-500 text-[10px] font-bold uppercase tracking-wider">
                  <th className="py-2.5">Invoice ID</th>
                  <th className="py-2.5">Billing Date</th>
                  <th className="py-2.5">Plan Tier</th>
                  <th className="py-2.5">Amount</th>
                  <th className="py-2.5">Status</th>
                  <th className="py-2.5 text-right">Download</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-850/50 text-xs">
                {invoices.map(invoice => (
                  <tr key={invoice.id} className="text-slate-655 dark:text-slate-300">
                    <td className="py-3 font-mono text-[11px] text-slate-500">{invoice.id}</td>
                    <td className="py-3">{new Date(invoice.date).toLocaleDateString()}</td>
                    <td className="py-3 uppercase font-semibold text-[10px] text-blue-600 dark:text-blue-400">{invoice.tier}</td>
                    <td className="py-3 font-bold">${invoice.amount.toFixed(2)}</td>
                    <td className="py-3">
                      <span className="bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-400 border border-emerald-100 dark:border-emerald-900/50 px-2 py-0.5 rounded text-[10px] font-bold capitalize">
                        {invoice.status}
                      </span>
                    </td>
                    <td className="py-3 text-right">
                      <button 
                        onClick={() => downloadMockInvoice(invoice.id)}
                        className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors"
                        title="Download Statement"
                      >
                        <Download size={15} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── CHECKOUT DIALOG / MODAL (Simulated Stripe payment overlay) ── */}
      {checkoutModalOpen && targetTier && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[9999] flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-dropdown max-w-md w-full p-6 animate-fade-in space-y-6">
            
            {/* Header */}
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="h-8 w-8 rounded-lg bg-blue-50 dark:bg-blue-950/40 text-blue-600 flex items-center justify-center">
                  <CreditCard size={16} />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">Checkout Session</h3>
                  <p className="text-[10px] text-slate-400">Complete plan upgrade via Stripe Secure Sandbox</p>
                </div>
              </div>
              <button 
                onClick={() => setCheckoutModalOpen(false)}
                className="text-slate-400 hover:text-slate-655 dark:hover:text-slate-350 text-xs font-semibold"
              >
                Cancel
              </button>
            </div>

            {/* MOCK CREDIT CARD INTERFACE */}
            <div className="relative h-40 w-full rounded-xl bg-gradient-to-br from-slate-900 via-indigo-950 to-blue-950 p-5 text-white shadow-lg overflow-hidden flex flex-col justify-between">
              {/* Background Glow */}
              <div className="absolute -top-10 -right-10 w-40 h-40 bg-indigo-500/20 rounded-full blur-2xl pointer-events-none" />
              
              <div className="flex justify-between items-start">
                <span className="text-[10px] font-bold uppercase tracking-wider">Aegis Secure Payment</span>
                <span className="text-xs font-bold text-slate-400">VISA / MASTERCARD</span>
              </div>

              <div className="font-mono text-base tracking-widest text-slate-100 py-1.5">
                {cardNumber.padEnd(19, '•').replace(/(.{4})/g, '$1 ')}
              </div>

              <div className="flex justify-between items-end">
                <div>
                  <p className="text-[7px] text-slate-400 uppercase tracking-wide">Card Holder</p>
                  <p className="text-[10px] font-semibold tracking-wide uppercase truncate max-w-[180px]">
                    {cardName || 'YOUR FULL NAME'}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[7px] text-slate-400 uppercase tracking-wide">Expires</p>
                  <p className="text-[10px] font-semibold tracking-wide font-mono">
                    {cardExpiry || 'MM/YY'}
                  </p>
                </div>
              </div>
            </div>

            {/* Form Fields */}
            <form onSubmit={handleCheckoutSubmit} className="space-y-4">
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wide">Cardholder Name</label>
                <input 
                  type="text"
                  required
                  placeholder="e.g. John Doe"
                  value={cardName}
                  onChange={e => setCardName(e.target.value)}
                  className="w-full text-xs border border-slate-200 dark:border-slate-800 rounded-lg p-2.5 bg-slate-50 dark:bg-slate-950/40 text-slate-800 dark:text-slate-100 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wide">Card Number</label>
                <input 
                  type="text"
                  required
                  placeholder="0000 0000 0000 0000"
                  maxLength={19}
                  value={cardNumber}
                  onChange={e => {
                    // Auto-format spacing every 4 characters
                    const clean = e.target.value.replace(/\D/g, '');
                    const chunks = clean.match(/.{1,4}/g) || [];
                    setCardNumber(chunks.join(' '));
                  }}
                  className="w-full text-xs border border-slate-200 dark:border-slate-800 rounded-lg p-2.5 bg-slate-50 dark:bg-slate-950/40 text-slate-800 dark:text-slate-100 focus:outline-none focus:border-blue-500 font-mono"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wide">Expiration</label>
                  <input 
                    type="text"
                    required
                    placeholder="MM/YY"
                    maxLength={5}
                    value={cardExpiry}
                    onChange={e => {
                      let clean = e.target.value.replace(/\D/g, '');
                      if (clean.length > 2) {
                        clean = clean.substring(0, 2) + '/' + clean.substring(2, 4);
                      }
                      setCardExpiry(clean);
                    }}
                    className="w-full text-xs border border-slate-200 dark:border-slate-800 rounded-lg p-2.5 bg-slate-50 dark:bg-slate-950/40 text-slate-800 dark:text-slate-100 focus:outline-none focus:border-blue-500 font-mono"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wide">CVV / Code</label>
                  <input 
                    type="password"
                    required
                    placeholder="***"
                    maxLength={3}
                    value={cardCvv}
                    onChange={e => setCardCvv(e.target.value.replace(/\D/g, ''))}
                    className="w-full text-xs border border-slate-200 dark:border-slate-800 rounded-lg p-2.5 bg-slate-50 dark:bg-slate-950/40 text-slate-800 dark:text-slate-100 focus:outline-none focus:border-blue-500 font-mono"
                  />
                </div>
              </div>

              <div className="bg-slate-50 dark:bg-slate-950/40 border border-slate-150 dark:border-slate-800 rounded-xl p-3 flex items-start gap-2.5 text-[10px] text-slate-500">
                <Lock size={14} className="text-emerald-500 mt-0.5 shrink-0" />
                <div>
                  <p className="font-semibold text-slate-700 dark:text-slate-400">Sandbox Encryption Active</p>
                  <p className="mt-0.5 leading-normal">Card data is simulated inside checkout loops. Transaction values are strictly mock.</p>
                </div>
              </div>

              <button
                type="submit"
                disabled={paying}
                className="w-full bg-blue-600 hover:bg-blue-700 text-white rounded-lg py-3 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
              >
                {paying ? (
                  <>
                    <RefreshCw className="animate-spin" size={13} />
                    Processing Payment...
                  </>
                ) : (
                  <>
                    <Lock size={12} />
                    Subscribe to {targetTier.toUpperCase()}
                  </>
                )}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
