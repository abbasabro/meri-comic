import { creditLabel } from '../../services/creditService';
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { Menu, Coins, Sparkles, BookOpen } from 'lucide-react';
import { User } from '../../types/comic';

interface HeaderProps {
  title: string;
  subtitle?: string;
  user: User | null;
  onOpenMobileMenu: () => void;
  onOpenCredits: () => void;
  onQuickExploreSeed?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  title,
  subtitle,
  user,
  onOpenMobileMenu,
  onOpenCredits,
  onQuickExploreSeed,
}) => {
  return (
    <header className="sticky top-0 z-30 flex items-center justify-between px-4 lg:px-8 py-3.5 bg-[#FFFDF7] border-b-2 border-[#252238]">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="lg:hidden p-2 border-2 border-[#252238] rounded bg-[#FFFFFF] text-[#252238] shadow-[2px_2px_0px_#252238] active:translate-x-0.5 active:translate-y-0.5"
          aria-label="Open Navigation Menu"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div>
          <h1 className="text-lg lg:text-xl font-extrabold text-[#252238] leading-tight">
            {title}
          </h1>
          {subtitle && (
            <p className="text-xs text-[#5F5B70] hidden sm:block max-w-[65ch]">
              {subtitle}
            </p>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2.5">
        {onQuickExploreSeed && (
          <button
            type="button"
            onClick={onQuickExploreSeed}
            className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold border-2 border-[#252238] bg-[#F3EFE4] text-[#252238] rounded hover:bg-[#FFFFFF] transition-transform duration-150"
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Seed: The Cursed Book</span>
          </button>
        )}

        <button
          type="button"
          onClick={onOpenCredits}
          className="flex items-center gap-2 px-3 py-1.5 border-2 border-[#252238] bg-[#FFFFFF] rounded shadow-[2px_2px_0px_#252238] hover:bg-[#F3EFE4] transition-transform duration-150 active:translate-x-0.5 active:translate-y-0.5"
        >
          <Coins className="w-4 h-4 text-[#252238]" />
          <span className="text-xs font-black text-[#252238]">
            {creditLabel(user)}
          </span>
          <span className="text-[10px] text-[#5F5B70] uppercase font-bold hidden sm:inline">
            Credits
          </span>
        </button>
      </div>
    </header>
  );
};
