/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import {
  CheckCircle2,
  Clock,
  AlertTriangle,
  Lock,
  Globe,
  FileEdit,
  Loader2,
  XCircle
} from 'lucide-react';
import { GenerationStatus, ProjectVisibility } from '../../types/comic';

interface BadgeProps {
  status?: GenerationStatus | ProjectVisibility | 'pending' | 'saving' | 'saved' | 'save_failed';
  customLabel?: string;
  customIcon?: React.ReactNode;
  variant?: 'outline' | 'filled' | 'recessed';
  className?: string;
}

export const Badge: React.FC<BadgeProps> = ({
  status,
  customLabel,
  customIcon,
  variant = 'outline',
  className = '',
}) => {
  let label = customLabel || '';
  let icon = customIcon;

  switch (status) {
    case 'pending':
      label = label || 'Not generated';
      icon = icon || <Clock className="w-3.5 h-3.5" />;
      break;
    case 'completed':
      label = label || 'Completed';
      icon = icon || <CheckCircle2 className="w-3.5 h-3.5" />;
      break;
    case 'processing':
      label = label || 'Processing';
      icon = icon || <Loader2 className="w-3.5 h-3.5 animate-spin" />;
      break;
    case 'queued':
      label = label || 'Queued';
      icon = icon || <Clock className="w-3.5 h-3.5" />;
      break;
    case 'draft':
      label = label || 'Draft';
      icon = icon || <FileEdit className="w-3.5 h-3.5" />;
      break;
    case 'failed':
      label = label || 'Generation Failed';
      icon = icon || <XCircle className="w-3.5 h-3.5" />;
      break;
    case 'public':
      label = label || 'Published';
      icon = icon || <Globe className="w-3.5 h-3.5" />;
      break;
    case 'private':
      label = label || 'Private';
      icon = icon || <Lock className="w-3.5 h-3.5" />;
      break;
    case 'saving':
      label = label || 'Saving…';
      icon = icon || <Loader2 className="w-3.5 h-3.5 animate-spin" />;
      break;
    case 'saved':
      label = label || 'Saved';
      icon = icon || <CheckCircle2 className="w-3.5 h-3.5" />;
      break;
    case 'save_failed':
      label = label || 'Save Failed';
      icon = icon || <AlertTriangle className="w-3.5 h-3.5" />;
      break;
    default:
      break;
  }

  const bgStyles = {
    outline: 'bg-[#FFFFFF] border-2 border-[#252238] text-[#252238]',
    filled: 'bg-[#FFD447] border-2 border-[#252238] text-[#252238] font-bold',
    recessed: 'bg-[#F3EFE4] border border-[#252238] text-[#252238]',
  }[variant];

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded ${bgStyles} ${className}`}
    >
      {icon && <span className="shrink-0">{icon}</span>}
      <span>{label}</span>
    </span>
  );
};
