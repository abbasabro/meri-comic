import { creditLabel } from '../../services/creditService';
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import {
  LayoutDashboard,
  BookOpen,
  Plus,
  Compass,
  User as UserIcon,
  Coins,
  PenTool,
  LogOut,
  ShieldCheck
} from 'lucide-react';
import { User } from '../../types/comic';

export type NavTab = 'dashboard' | 'my-comics' | 'create' | 'explore' | 'profile' | 'subscription';

interface SidebarProps {
  currentTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  user: User | null;
  onOpenCredits: () => void;
  onLogout?: () => void;
  isMobileOpen: boolean;
  onCloseMobile: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentTab,
  onSelectTab,
  user,
  onOpenCredits,
  onLogout,
  isMobileOpen,
  onCloseMobile,
}) => {
  const navItems: { id: NavTab; label: string; icon: React.ReactNode; isAccent?: boolean }[] = [
    { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard className="w-5 h-5" /> },
    { id: 'my-comics', label: 'My Comics', icon: <BookOpen className="w-5 h-5" /> },
    { id: 'create', label: 'Create Comic', icon: <Plus className="w-5 h-5" />, isAccent: true },
    { id: 'explore', label: 'Explore Comics', icon: <Compass className="w-5 h-5" /> },
    { id: 'profile', label: 'Profile & Settings', icon: <UserIcon className="w-5 h-5" /> },
    { id: 'subscription', label: 'Subscription & Credits', icon: <Coins className="w-5 h-5" /> },
  ];

  const handleNavClick = (tab: NavTab) => {
    onSelectTab(tab);
    onCloseMobile();
  };

  const content = (
    <div className="flex flex-col h-full bg-[#FFFDF7] text-[#252238] select-none">
      {/* Brand Header */}
      <div className="p-6 border-b-2 border-[#252238] flex items-center justify-between">
        <div className="flex items-center gap-3 cursor-pointer" onClick={() => handleNavClick('dashboard')}>
          <div className="w-9 h-9 bg-[#FFD447] border-2 border-[#252238] shadow-[2px_2px_0px_#252238] flex items-center justify-center rounded">
            <PenTool className="w-5 h-5 text-[#252238]" />
          </div>
          <div>
            <div className="font-extrabold text-lg leading-tight tracking-tight text-[#252238]">
              Meri Comic
            </div>
            <div className="text-[11px] font-bold text-[#5F5B70] tracking-wide uppercase">
              AI Comic Studio
            </div>
          </div>
        </div>
      </div>

      {/* Navigation List */}
      <nav className="flex-1 py-6 px-4 space-y-2 overflow-y-auto" aria-label="Main Navigation">
        {navItems.map((item) => {
          const isActive = currentTab === item.id;

          if (item.isAccent) {
            // "Create Comic is the single accent-filled item."
            return (
              <div key={item.id} className="pt-2 pb-2">
                <button
                  type="button"
                  onClick={() => handleNavClick(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`w-full flex items-center gap-3 px-4 py-3 rounded border-2 border-[#252238] font-black text-sm text-[#252238] bg-[#FFD447] shadow-[4px_4px_0px_#252238] transition-transform duration-150 active:translate-x-0.5 active:translate-y-0.5 ${
                    isActive ? 'ring-2 ring-[#252238] ring-offset-2' : ''
                  }`}
                >
                  <span className="shrink-0">{item.icon}</span>
                  <span>{item.label}</span>
                </button>
              </div>
            );
          }

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavClick(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded text-sm transition-transform duration-150 relative text-left ${
                isActive
                  ? 'font-extrabold text-[#252238] bg-[#F3EFE4] border-2 border-[#252238]'
                  : 'font-semibold text-[#5F5B70] hover:text-[#252238] hover:bg-[#F3EFE4]/50 border-2 border-transparent'
              }`}
            >
              {/* Active ink indicator bar */}
              {isActive && (
                <span
                  className="absolute left-1 top-2 bottom-2 w-1.5 bg-[#252238] rounded-full"
                  aria-hidden="true"
                />
              )}
              <span className={`shrink-0 ${isActive ? 'text-[#252238]' : 'text-[#5F5B70]'}`}>
                {item.icon}
              </span>
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* FYP Badge */}
      <div className="mx-4 my-2 p-3 bg-[#F3EFE4] border border-[#252238] rounded text-xs flex items-center gap-2">
        <ShieldCheck className="w-4 h-4 text-[#252238] shrink-0" />
        <span className="text-[11px] text-[#5F5B70] leading-tight">
          <strong className="text-[#252238]">FYP Edition:</strong> Backend persistence & AI comic generation.
        </span>
      </div>

      {/* User and Credit Balance at bottom */}
      <div className="p-4 border-t-2 border-[#252238] bg-[#FFFFFF] space-y-3">
        {/* Credit chip */}
        <button
          onClick={onOpenCredits}
          type="button"
          className="w-full flex items-center justify-between p-2.5 bg-[#FFFDF7] border-2 border-[#252238] rounded hover:bg-[#F3EFE4] transition-transform duration-150"
        >
          <div className="flex items-center gap-2">
            <Coins className="w-4 h-4 text-[#252238]" />
            <span className="text-xs font-bold text-[#5F5B70]">Credits</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-sm font-black text-[#252238]">{creditLabel(user)}</span>
            <span className="text-[10px] uppercase font-bold bg-[#FFD447] px-1.5 py-0.5 border border-[#252238] rounded">
              Quota
            </span>
          </div>
        </button>

        {/* User row */}
        <div className="flex items-center justify-between pt-1">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded bg-[#252238] text-[#FFFDF7] font-black text-xs flex items-center justify-center shrink-0 border border-[#252238]">
              {user?.displayName ? user.displayName.slice(0, 2).toUpperCase() : 'MC'}
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-[#252238] truncate">
                {user?.displayName || 'Hamza Tariq'}
              </div>
              <div className="text-[11px] text-[#5F5B70] truncate">
                {user?.email || 'author@meri.comic'}
              </div>
            </div>
          </div>

          {onLogout && (
            <button
              onClick={onLogout}
              title="Sign Out"
              aria-label="Sign Out"
              className="p-1.5 text-[#5F5B70] hover:text-[#252238] hover:bg-[#F3EFE4] rounded border border-transparent hover:border-[#252238]"
            >
              <LogOut className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Persistent Sidebar */}
      <aside className="hidden lg:block w-64 h-screen border-r-2 border-[#252238] shrink-0 sticky top-0">
        {content}
      </aside>

      {/* Mobile Drawer */}
      {isMobileOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="lg:hidden fixed inset-0 z-50 flex bg-[#252238]/60 backdrop-blur-[1px]"
        >
          <div className="w-72 h-full max-w-[85vw] border-r-2 border-[#252238] shadow-[4px_0px_0px_#252238]">
            {content}
          </div>
          <div className="flex-1" onClick={onCloseMobile} />
        </div>
      )}
    </>
  );
};
