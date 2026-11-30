import { creditLabel } from '../../services/creditService';
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import {
  User as UserIcon,
  Mail,
  Shield,
  Coins,
  Languages,
  RotateCcw,
  LogOut,
  Save,
  CheckCircle,
  HelpCircle,
  Zap
} from 'lucide-react';
import { User } from '../../types/comic';
import { comicService } from '../../services/comicService';
import { InkButton } from '../common/InkButton';

interface ProfileViewProps {
  user: User | null;
  onUserUpdated: (u: User) => void;
  onLogout: () => void;
  onOpenCredits: () => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  user,
  onUserUpdated,
  onLogout,
  onOpenCredits,
}) => {
  const [displayName, setDisplayName] = useState(user?.displayName || '');
  const [email, setEmail] = useState(user?.email || '');
  const [interfaceLanguage, setInterfaceLanguage] = useState<'en' | 'ur'>(user?.interfaceLanguage || 'en');
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [isFastDevMode, setIsFastDevMode] = useState<boolean>(() => {
    return localStorage.getItem('meri_comic_dev_mode_v1') === 'true';
  });

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const updated = await comicService.updateUser({
      displayName,
      email,
      interfaceLanguage,
    });
    onUserUpdated(updated);
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 2500);
  };

  const handleToggleFastDevMode = (enabled: boolean) => {
    setIsFastDevMode(enabled);
    localStorage.setItem('meri_comic_dev_mode_v1', String(enabled));
  };

  const handleResetSeedData = () => {
    if (confirm('Reset entire comic database back to the FYP seed comics? All custom drafts will be restored to initial state.')) {
      comicService.resetToSeedData();
    }
  };

  return (
    <div className="max-w-4xl mx-auto p-4 lg:p-8 space-y-8 select-none">
      <div>
        <h2 className="text-2xl font-black text-[#252238] tracking-tight">
          Profile & Studio Settings
        </h2>
        <p className="text-xs text-[#5F5B70] mt-0.5">
          Manage your author credentials, interface dialect and quota preferences.
        </p>
      </div>

      {savedSuccess && (
        <div className="p-3 bg-[#FFD447]/30 border-2 border-[#252238] rounded text-xs font-bold text-[#252238] flex items-center gap-2">
          <CheckCircle className="w-4 h-4 text-[#252238]" /> Account settings updated successfully.
        </div>
      )}

      {/* Account Settings Form */}
      <form onSubmit={handleSaveProfile} className="bg-[#FFFFFF] border-2 border-[#252238] rounded p-6 shadow-[2px_2px_0px_#252238] space-y-6">
        <h3 className="text-sm font-black uppercase tracking-wider text-[#252238] border-b-2 border-[#F3EFE4] pb-3">
          Author Account Credentials
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-black uppercase tracking-wider text-[#252238] mb-1.5">
              Display Name
            </label>
            <div className="relative">
              <UserIcon className="w-4 h-4 text-[#5F5B70] absolute left-3 top-3" />
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                required
                className="w-full pl-9 pr-3 py-2 bg-[#FFFDF7] border-2 border-[#252238] rounded text-xs font-bold text-[#252238]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-black uppercase tracking-wider text-[#252238] mb-1.5">
              Academic / Contact Email
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-[#5F5B70] absolute left-3 top-3" />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="w-full pl-9 pr-3 py-2 bg-[#FFFDF7] border-2 border-[#252238] rounded text-xs font-bold text-[#252238]"
              />
            </div>
          </div>
        </div>

        {/* Interface Language */}
        <div className="pt-2">
          <label className="block text-xs font-black uppercase tracking-wider text-[#252238] mb-1.5">
            Interface Language
          </label>
          <div className="grid grid-cols-2 gap-3 max-w-sm">
            <button
              type="button"
              onClick={() => setInterfaceLanguage('en')}
              className={`py-2 text-xs font-bold border-2 border-[#252238] rounded ${
                interfaceLanguage === 'en' ? 'bg-[#FFD447]' : 'bg-[#FFFDF7] hover:bg-[#F3EFE4]'
              }`}
            >
              English (UK / US)
            </button>
            <button
              type="button"
              onClick={() => setInterfaceLanguage('ur')}
              className={`py-2 text-xs font-bold border-2 border-[#252238] rounded ${
                interfaceLanguage === 'ur' ? 'bg-[#FFD447]' : 'bg-[#FFFDF7] hover:bg-[#F3EFE4]'
              }`}
            >
              اردو (Urdu UI)
            </button>
          </div>
        </div>

        <div className="flex justify-end pt-4 border-t-2 border-[#F3EFE4]">
          <InkButton
            type="submit"
            variant="primary"
            size="md"
            icon={<Save className="w-4 h-4" />}
          >
            Save Changes
          </InkButton>
        </div>
      </form>

      {/* Credit & Quota summary */}
      <div className="bg-[#FFFFFF] border-2 border-[#252238] rounded p-6 shadow-[2px_2px_0px_#252238] space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-black uppercase tracking-wider text-[#252238]">
            Studio Quota & Grants
          </h3>
          <InkButton size="sm" variant="secondary" onClick={onOpenCredits}>
            View Transaction Log
          </InkButton>
        </div>

        <div className="flex items-baseline gap-3">
          <span className="text-3xl font-black text-[#252238]">
            {creditLabel(user)}
          </span>
          <span className="text-xs font-bold text-[#5F5B70]">credits in balance</span>
        </div>
        <p className="text-xs text-[#5F5B70] max-w-[65ch]">
          Credits are an application-level abstraction managing story planning, character concept locks, and SVG inking passes.
        </p>
      </div>

      {/* FYP Exhibition & Dev Controls (Section 10) */}
      <div className="bg-[#FFFFFF] border-2 border-[#252238] rounded p-6 shadow-[2px_2px_0px_#252238] space-y-4">
        <h3 className="text-sm font-black uppercase tracking-wider text-[#252238] flex items-center gap-2">
          <Zap className="w-4 h-4 text-[#252238]" /> Final Year Project Exhibition Controls
        </h3>

        <p className="text-xs text-[#5F5B70] max-w-[65ch] leading-relaxed">
          These toggles enable faculty and examiners to evaluate the application end-to-end with zero latency or reset to initial demonstration state.
        </p>

        <div className="flex flex-wrap gap-3 pt-2">
          <InkButton
            type="button"
            variant="secondary"
            size="sm"
            icon={<RotateCcw className="w-3.5 h-3.5" />}
            onClick={handleResetSeedData}
          >
            Reset Seed Data ("The Cursed Book", etc.)
          </InkButton>

          <InkButton
            type="button"
            variant="outline"
            size="sm"
            icon={<LogOut className="w-3.5 h-3.5" />}
            onClick={onLogout}
          >
            Sign Out of Account
          </InkButton>
        </div>
      </div>
    </div>
  );
};
