/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { Plus } from 'lucide-react';
import { InkButton } from './InkButton';

interface EmptyStateProps {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  icon?: React.ReactNode;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  title,
  description,
  actionLabel = 'Create Comic',
  onAction,
}) => {
  return (
    <div className="flex flex-col items-center justify-center py-16 px-6 text-center bg-[#FFFFFF] border-2 border-[#252238] rounded">
      {/* Cartoonist empty desk illustration with halftone graphic inside */}
      <div className="relative w-40 h-32 mb-6 border-2 border-[#252238] bg-[#F3EFE4] flex items-center justify-center overflow-hidden">
        {/* Halftone texture inside artwork placeholder only */}
        <div className="absolute inset-2 halftone-pattern opacity-15" />
        {/* Inked drawing pad and dip pen */}
        <div className="relative z-10 flex flex-col items-center">
          <div className="w-20 h-16 bg-[#FFFDF7] border-2 border-[#252238] shadow-[2px_2px_0px_#252238] rotate-[-4deg] flex flex-col p-1.5 gap-1">
            <div className="w-full h-1.5 bg-[#252238]/30 rounded-xs" />
            <div className="w-3/4 h-1.5 bg-[#252238]/30 rounded-xs" />
            <div className="w-1/2 h-1.5 bg-[#FFD447] border border-[#252238] rounded-xs mt-auto" />
          </div>
          {/* Dip pen nib */}
          <div className="w-1 h-8 bg-[#252238] rotate-[35deg] translate-x-8 -translate-y-4 shadow-sm" />
        </div>
      </div>

      <h3 className="text-xl font-extrabold text-[#252238] mb-2">{title}</h3>
      <p className="text-sm text-[#5F5B70] max-w-[50ch] mb-6 leading-relaxed">
        {description}
      </p>

      {onAction && (
        <InkButton variant="primary" size="md" icon={<Plus className="w-4 h-4" />} onClick={onAction}>
          {actionLabel}
        </InkButton>
      )}
    </div>
  );
};
