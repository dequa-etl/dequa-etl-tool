import React, { useState } from 'react';
import {
  MessageSquare, X, Star, Sparkles, Send,
  ThumbsUp, CheckCircle2, AlertCircle, Laptop
} from 'lucide-react';
import { apiOrigin } from '../services/api';
import { toast } from '../utils/toast';

interface PilotFeedbackDrawerProps {
  currentHub?: string;
  currentPage?: string;
  currentPersona?: string;
}

const CATEGORIES = [
  { id: 'confusing_ui', label: 'Confusing UI / UX', icon: '🧭' },
  { id: 'slow_workflow', label: 'Slow Workflow', icon: '⏳' },
  { id: 'missing_feature', label: 'Missing Feature', icon: '💡' },
  { id: 'bug', label: 'Bug / Failure', icon: '🐛' },
  { id: 'ai_quality', label: 'AI Accuracy & RCA', icon: '🤖' },
  { id: 'performance', label: 'Performance & Lag', icon: '⚡' },
  { id: 'documentation', label: 'Docs / Runbook Gap', icon: '📖' },
  { id: 'suggestion', label: 'General Suggestion', icon: '✨' }
];

export const PilotFeedbackDrawer: React.FC<PilotFeedbackDrawerProps> = ({
  currentHub = 'quality-studio',
  currentPage = 'pipeline-wizard',
  currentPersona = 'Data Engineer'
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [rating, setRating] = useState(5);
  const [hoverRating, setHoverRating] = useState(0);
  const [npsScore, setNpsScore] = useState<number | null>(9);
  const [feedbackType, setFeedbackType] = useState('confusing_ui');
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!comment.trim()) {
      toast.error('Please share a brief comment before submitting.');
      return;
    }

    setSubmitting(true);
    try {
      const browserInfo = {
        userAgent: navigator.userAgent,
        screen: `${window.innerWidth}x${window.innerHeight}`,
        language: navigator.language,
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        appVersion: '3.0.0-enterprise'
      };

      const res = await fetch(`${apiOrigin}/api/v1/feedback`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${localStorage.getItem('dequa_token') || ''}`
        },
        body: JSON.stringify({
          hub: currentHub,
          page: currentPage,
          rating,
          nps_score: npsScore,
          feedback_type: feedbackType,
          comment: comment.trim(),
          user_role: currentPersona.toLowerCase().replace(/\s+/g, '_'),
          environment: localStorage.getItem('dequa_environment_label') || 'Production',
          browser_info: browserInfo
        })
      });

      if (res.ok) {
        setSubmitted(true);
        toast.success('Thank you! Your feedback has been recorded.');
        setTimeout(() => {
          setSubmitted(false);
          setIsOpen(false);
          setComment('');
        }, 1800);
      } else {
        const err = await res.json();
        toast.error(`Error: ${err.detail || 'Submission failed'}`);
      }
    } catch (error) {
      console.error('Feedback submit error:', error);
      toast.error('Failed to submit feedback. Please check connection.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      {/* Floating Trigger Pill — positioned bottom-left to avoid colliding with bottom-right floating chat assistant */}
      <button
        onClick={() => setIsOpen(true)}
        aria-label="Give Pilot Feedback"
        className="fixed bottom-6 left-6 z-40 flex items-center gap-2 px-3.5 py-2.5 rounded-full bg-slate-900/90 hover:bg-slate-900 dark:bg-slate-800 dark:hover:bg-slate-700 text-white text-xs font-semibold shadow-xl transition-all hover:scale-105 active:scale-95 border border-slate-700/80 backdrop-blur-sm group"
      >
        <span className="flex h-2 w-2 relative">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
          <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-400"></span>
        </span>
        <MessageSquare size={14} className="text-amber-400 group-hover:rotate-6 transition-transform" />
        <span className="font-medium tracking-tight">Give Feedback</span>
      </button>

      {/* Backdrop */}
      {isOpen && (
        <div
          className="fixed inset-0 bg-slate-950/40 backdrop-blur-sm z-50 transition-opacity"
          onClick={() => setIsOpen(false)}
        />
      )}

      {/* Slide-over Drawer */}
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Pilot Feedback Drawer"
        data-testid="pilot-feedback-drawer"
        className={`fixed top-0 right-0 h-full w-full max-w-md bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 z-50 shadow-2xl flex flex-col transform transition-transform duration-300 ease-in-out ${
          isOpen ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        {/* Header */}
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-900/50">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-gradient-to-tr from-amber-500/20 to-blue-500/20 text-amber-500 border border-amber-500/30">
              <Sparkles size={16} />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">Pilot Feedback & Friction</h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Directly inform the Dequa engineering roadmap</p>
            </div>
          </div>
          <button
            onClick={() => setIsOpen(false)}
            aria-label="Close feedback drawer"
            title="Close feedback drawer"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X size={16} />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {submitted ? (
            <div className="h-full flex flex-col items-center justify-center text-center p-6 space-y-3">
              <div className="p-3 bg-emerald-100 dark:bg-emerald-950/40 rounded-full text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 size={36} />
              </div>
              <h4 className="text-base font-bold text-slate-900 dark:text-slate-100">Feedback Captured!</h4>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs">
                Your friction point and rating were logged with your active persona context. Thank you for making Dequa better.
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Star Rating */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  How was your experience on this screen?
                </label>
                <div className="flex items-center gap-2">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      aria-label={`Rate ${star} out of 5 stars`}
                      title={`Rate ${star} out of 5 stars`}
                      onClick={() => setRating(star)}
                      onMouseEnter={() => setHoverRating(star)}
                      onMouseLeave={() => setHoverRating(0)}
                      className="p-1 text-slate-300 dark:text-slate-600 hover:scale-110 transition-transform"
                    >
                      <Star
                        size={22}
                        className={`transition-colors ${
                          (hoverRating || rating) >= star
                            ? 'text-amber-400 fill-amber-400'
                            : 'text-slate-300 dark:text-slate-700'
                        }`}
                      />
                    </button>
                  ))}
                  <span className="text-xs font-semibold text-slate-500 ml-2">
                    {rating === 5 ? 'Exceptional' : rating === 4 ? 'Good' : rating === 3 ? 'Neutral' : rating === 2 ? 'Friction' : 'Poor'}
                  </span>
                </div>
              </div>

              {/* Feedback Category */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Feedback Category
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {CATEGORIES.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setFeedbackType(cat.id)}
                      className={`flex items-center gap-1.5 px-2.5 py-2 rounded-lg text-left text-xs transition-all border ${
                        feedbackType === cat.id
                          ? 'bg-blue-50 border-blue-500 text-blue-700 dark:bg-blue-950/40 dark:border-blue-500 dark:text-blue-300 font-semibold shadow-xs'
                          : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span>{cat.icon}</span>
                      <span className="truncate">{cat.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* NPS Question */}
              <div className="space-y-1.5 pt-1">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Likelihood to recommend Dequa? (NPS)
                  </label>
                  <span className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400">
                    {npsScore !== null ? `${npsScore}/10` : 'Not set'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-1">
                  {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((score) => (
                    <button
                      key={score}
                      type="button"
                      onClick={() => setNpsScore(score)}
                      className={`flex-1 py-1.5 rounded text-[11px] font-bold border transition-all ${
                        npsScore === score
                          ? score >= 9
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : score >= 7
                            ? 'bg-amber-500 text-white border-amber-500'
                            : 'bg-red-500 text-white border-red-500'
                          : 'bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-100'
                      }`}
                    >
                      {score}
                    </button>
                  ))}
                </div>
                <div className="flex justify-between text-[9px] text-slate-400 px-0.5">
                  <span>Not likely (0)</span>
                  <span>Extremely likely (10)</span>
                </div>
              </div>

              {/* Comment Textarea */}
              <div className="space-y-1.5">
                <label htmlFor="pilot-feedback-comment" className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  What happened? Where did you get stuck or what did you love?
                </label>
                <textarea
                  id="pilot-feedback-comment"
                  name="feedback_comment"
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="e.g. 'I was validating a table with 200 columns and the 3-tier confidence mapping made review super clear, but I wish I had a shortcut to bulk-approve...'"
                  rows={4}
                  className="w-full text-xs p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all resize-none"
                />
              </div>

              {/* Auto-injected Smart Context */}
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/80 space-y-2">
                <div className="flex items-center gap-1.5 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                  <Laptop size={12} />
                  <span>Auto-Attached Workspace Context</span>
                </div>
                <div className="flex flex-wrap gap-1.5 text-[11px]">
                  <span className="px-2 py-0.5 rounded-md bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300 font-medium">
                    Hub: {currentHub}
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-purple-100 dark:bg-purple-950 text-purple-700 dark:text-purple-300 font-medium">
                    Page: {currentPage}
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 font-medium">
                    Persona: {currentPersona}
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 font-medium">
                    v3.0.0
                  </span>
                </div>
              </div>

              {/* Submit Button */}
              <button
                type="submit"
                disabled={submitting || !comment.trim()}
                className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white text-xs font-semibold shadow-md transition-all disabled:opacity-50 active:scale-98"
              >
                {submitting ? (
                  <>
                    <span className="animate-spin h-3.5 w-3.5 border-2 border-white border-t-transparent rounded-full" />
                    <span>Submitting Feedback...</span>
                  </>
                ) : (
                  <>
                    <Send size={14} />
                    <span>Submit Feedback</span>
                  </>
                )}
              </button>
            </form>
          )}
        </div>
      </div>
    </>
  );
};

export default PilotFeedbackDrawer;
