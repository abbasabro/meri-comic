/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect } from 'react';
import { AlertCircle, X } from 'lucide-react';
import { InkButton } from './InkButton';

interface ConfirmDialogProps {
  isOpen: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'danger' | 'primary';
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  isOpen,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  variant = 'danger',
  onConfirm,
  onCancel,
}) => {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    if (isOpen) {
      window.addEventListener('keydown', handleKeyDown);
      document.body.style.overflow = 'hidden';
    }
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = '';
    };
  }, [isOpen, onCancel]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#252238]/60 backdrop-blur-[1px]"
    >
      <div className="relative w-full max-w-md bg-[#FFFDF7] border-2 border-[#252238] shadow-[6px_6px_0px_#252238] rounded p-6">
        <div className="flex items-start justify-between gap-4 mb-4">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-[#F3EFE4] border-2 border-[#252238] rounded shrink-0">
              <AlertCircle className="w-5 h-5 text-[#252238]" />
            </div>
            <h2 id="confirm-dialog-title" className="text-lg font-extrabold text-[#252238]">
              {title}
            </h2>
          </div>
          <button
            onClick={onCancel}
            aria-label="Close dialog"
            className="p-1 text-[#5F5B70] hover:text-[#252238] border border-transparent hover:border-[#252238] rounded focus-visible:outline-2 focus-visible:outline-[#252238]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-sm text-[#5F5B70] mb-6 leading-relaxed max-w-[65ch]">
          {message}
        </p>

        <div className="flex items-center justify-end gap-3">
          <InkButton variant="secondary" size="md" onClick={onCancel}>
            {cancelLabel}
          </InkButton>
          <InkButton
            variant={variant === 'danger' ? 'primary' : 'primary'}
            size="md"
            onClick={onConfirm}
          >
            {confirmLabel}
          </InkButton>
        </div>
      </div>
    </div>
  );
};
