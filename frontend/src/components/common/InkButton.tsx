/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';

export interface InkButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  icon?: React.ReactNode;
}

export const InkButton: React.FC<InkButtonProps> = ({
  children,
  variant = 'secondary',
  size = 'md',
  icon,
  className = '',
  disabled,
  ...props
}) => {
  const baseStyles = 'inline-flex items-center justify-center gap-2 font-bold select-none cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-[#252238] focus-visible:outline-offset-2 min-h-[44px] transition-transform duration-150 ease-out';

  const sizeStyles = {
    sm: 'text-xs px-3 py-1.5 rounded min-h-[36px]',
    md: 'text-sm px-4 py-2.5 rounded min-h-[44px]',
    lg: 'text-base px-6 py-3 rounded min-h-[48px]',
  }[size];

  const variantStyles = {
    primary: 'bg-[#FFD447] text-[#252238] border-2 border-[#252238] shadow-[4px_4px_0px_#252238] hover:enabled:-translate-x-0.5 hover:enabled:-translate-y-0.5 hover:enabled:shadow-[5px_5px_0px_#252238] active:enabled:translate-x-0.5 active:enabled:translate-y-0.5 active:enabled:shadow-[2px_2px_0px_#252238]',
    secondary: 'bg-[#FFFFFF] text-[#252238] border-2 border-[#252238] shadow-[2px_2px_0px_#252238] hover:enabled:bg-[#F3EFE4] active:enabled:translate-x-0.5 active:enabled:translate-y-0.5',
    outline: 'bg-transparent text-[#252238] border-2 border-[#252238] hover:enabled:bg-[#F3EFE4]',
    danger: 'bg-[#FFFFFF] text-[#252238] border-2 border-[#252238] shadow-[2px_2px_0px_#252238] hover:enabled:bg-[#F3EFE4]',
  }[variant];

  return (
    <button
      className={`${baseStyles} ${sizeStyles} ${variantStyles} ${className}`}
      disabled={disabled}
      {...props}
    >
      {icon && <span className="shrink-0">{icon}</span>}
      <span>{children}</span>
    </button>
  );
};
