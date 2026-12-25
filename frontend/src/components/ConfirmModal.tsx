import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X, Trash2, AlertTriangle, LogOut } from 'lucide-react';

export interface ConfirmModalProps {
  isOpen: boolean;
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  variant?: 'danger' | 'warning' | 'info';
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  isOpen,
  title,
  message,
  confirmText = 'Yes, Delete',
  cancelText = 'Cancel',
  variant = 'danger',
  onConfirm,
  onCancel
}) => {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onCancel]);

  if (!isOpen) return null;
  if (typeof document === 'undefined') return null;

  const getIcon = () => {
    switch (variant) {
      case 'warning':
        return (
          <div className="h-12 w-12 rounded-full bg-amber-50 text-amber-500 border border-amber-100 flex items-center justify-center mx-auto mb-4 animate-bounce">
            <AlertTriangle size={20} />
          </div>
        );
      case 'info':
        return (
          <div className="h-12 w-12 rounded-full bg-blue-50 text-blue-500 border border-blue-100 flex items-center justify-center mx-auto mb-4">
            <LogOut size={20} className="translate-x-0.5" />
          </div>
        );
      case 'danger':
      default:
        return (
          <div className="h-12 w-12 rounded-full bg-red-50 text-red-500 border border-red-100 flex items-center justify-center mx-auto mb-4">
            <Trash2 size={20} />
          </div>
        );
    }
  };

  const getConfirmBtnClass = () => {
    switch (variant) {
      case 'warning':
        return 'flex-1 px-4 py-2.5 bg-amber-500 hover:bg-amber-600 text-white rounded-xl text-xs font-bold transition-all text-center shadow-sm focus:outline-none focus:ring-2 focus:ring-amber-500/20';
      case 'info':
        return 'flex-1 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-all text-center shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-600/20';
      case 'danger':
      default:
        return 'flex-1 px-4 py-2.5 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs font-bold transition-all text-center shadow-sm focus:outline-none focus:ring-2 focus:ring-red-600/20';
    }
  };

  return createPortal(
    <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-[9999] flex items-center justify-center p-4 animate-fade-in">
      {/* Backdrop click close */}
      <div className="absolute inset-0" onClick={onCancel} />
      
      {/* Modal Card */}
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="bg-white dark:bg-slate-900 rounded-2xl p-6 shadow-2xl max-w-sm w-full border border-slate-100 dark:border-slate-800 relative z-10 transform transition-all duration-300 scale-100 flex flex-col justify-center text-center"
      >
        {/* Close absolute button */}
        <button
          onClick={onCancel}
          className="absolute top-4 right-4 p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
          title="Close dialog"
        >
          <X size={15} />
        </button>

        {/* Dynamic Icon */}
        {getIcon()}

        {/* Title */}
        <h3 className="text-sm font-extrabold text-slate-900 dark:text-white uppercase tracking-wider mb-2">
          {title}
        </h3>

        {/* Message */}
        <div className="text-slate-500 dark:text-slate-400 text-xs leading-relaxed px-2 whitespace-pre-wrap">
          {message}
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-3 mt-6">
          <button
            onClick={onCancel}
            className="flex-1 px-4 py-2.5 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 transition-all text-center focus:outline-none"
          >
            {cancelText}
          </button>
          
          <button
            onClick={onConfirm}
            className={getConfirmBtnClass()}
          >
            {confirmText}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
