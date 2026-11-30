import { creditLabel } from '../../services/creditService';
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import {
  Coins,
  AlertTriangle,
  Layers,
  ArrowLeft,
  Sparkles,
  BookOpen,
  Users,
  CheckCircle,
  Loader2
} from 'lucide-react';
import {
  ComicProject,
  CreditBreakdown,
  User
} from '../../types/comic';
import { comicService } from '../../services/comicService';
import { InkButton } from '../common/InkButton';
import { Badge } from '../common/Badge';

interface StepReviewProps {
  projectDraft: Partial<ComicProject>;
  user: User | null;
  onGenerate: () => void;
  onSaveDraft: () => void;
  onPrev: () => void;
  isGenerating: boolean;
  onOpenCredits: () => void;
}

export const StepReview: React.FC<StepReviewProps> = ({
  projectDraft,
  user,
  onGenerate,
  onSaveDraft,
  onPrev,
  isGenerating,
  onOpenCredits,
}) => {
  const [estimate, setEstimate] = useState<CreditBreakdown | null>(null);
  const [loadingCost, setLoadingCost] = useState(true);
  const [costError, setCostError] = useState<string | null>(null);

  useEffect(() => {
    const fetchCost = async () => {
      setLoadingCost(true);
      const panelsPerPage = projectDraft.panelsPerPage || [2, 4, 3];
      const pageCount = projectDraft.pageCount || panelsPerPage.length;
      const characterCount = projectDraft.characters?.length || 0;

      try {
      const est = await comicService.getCreditBreakdown({
        pageCount,
        panelsPerPage,
        characterCount,
      });
      setEstimate(est);
      setCostError(null);
      } catch (error: any) { setCostError(error.message || 'Credit balance could not be loaded'); }
      finally { setLoadingCost(false); }
    };
    fetchCost();
  }, [projectDraft]);

  // Backend recomputes and reserves credits; this estimate is informational.
  const hasSufficient = Boolean(!loadingCost && !costError && user?.availableCredits != null && user.availableCredits >= (estimate?.totalEstimated ?? Infinity));
  const totalPanels = (projectDraft.panelsPerPage || []).reduce((a, b) => a + b, 0);

  return (
    <div className="space-y-8 max-w-4xl mx-auto">
      {costError && <p role="alert" className="p-3 border-2 border-[#252238]">{costError} You can still save a draft.</p>}
      {/* Top Overview Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-[#FFFFFF] border-2 border-[#252238] rounded p-4 space-y-1">
          <span className="text-[11px] font-black uppercase text-[#5F5B70] tracking-wider">
            Format & Pages
          </span>
          <div className="text-lg font-extrabold text-[#252238]">
            {projectDraft.pageCount} Pages • {totalPanels} Panels
          </div>
          <p className="text-xs text-[#5F5B70]">
            Panels: {(projectDraft.panelsPerPage || []).join('/')}
          </p>
        </div>

        <div className="bg-[#FFFFFF] border-2 border-[#252238] rounded p-4 space-y-1">
          <span className="text-[11px] font-black uppercase text-[#5F5B70] tracking-wider">
            Style & Genre
          </span>
          <div className="text-lg font-extrabold text-[#252238]">
            {projectDraft.genre}
          </div>
          <p className="text-xs text-[#5F5B70]">
            {projectDraft.artStyle} • {projectDraft.readingDirection?.toUpperCase()}
          </p>
        </div>

        <div className="bg-[#FFFFFF] border-2 border-[#252238] rounded p-4 space-y-1">
          <span className="text-[11px] font-black uppercase text-[#5F5B70] tracking-wider">
            Cast & Dialogue
          </span>
          <div className="text-lg font-extrabold text-[#252238]">
            {projectDraft.characters?.length || 0} Characters
          </div>
          <p className="text-xs text-[#5F5B70]">
            Dialogue: {projectDraft.dialogueLanguage}
          </p>
        </div>
      </div>

      {/* Narrative Outline Summary */}
      <div className="bg-[#FFFFFF] border-2 border-[#252238] rounded p-6 space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-black uppercase tracking-wider text-[#252238]">
            Approved Script Storyline
          </h4>
          <span className="text-xs font-bold text-[#5F5B70]">
            {projectDraft.refinedStory ? 'Refined Version' : 'Original Outline'}
          </span>
        </div>
        <p className="text-xs text-[#252238] leading-relaxed max-w-[65ch] bg-[#FFFDF7] p-4 border-2 border-[#252238] rounded">
          {projectDraft.refinedStory || projectDraft.originalStory}
        </p>
      </div>

      {/* Characters summary */}
      {projectDraft.characters && projectDraft.characters.length > 0 && (
        <div className="bg-[#FFFFFF] border-2 border-[#252238] rounded p-6 space-y-3">
          <h4 className="text-xs font-black uppercase tracking-wider text-[#252238]">
            Cast Identities ({projectDraft.characters.length})
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
            {projectDraft.characters.map((c) => (
              <div key={c.id} className="p-3 bg-[#FFFDF7] border-2 border-[#252238] rounded text-xs space-y-1">
                <div className="font-extrabold text-[#252238]">{c.name}</div>
                <div className="text-[10px] uppercase font-bold text-[#5F5B70]">{c.role}</div>
                <p className="text-[11px] text-[#5F5B70] line-clamp-2">{c.appearance}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* FOCAL POINT: Cost Breakdown & Generate Comic Button */}
      <div className="bg-[#FFFFFF] border-2 border-[#252238] shadow-[4px_4px_0px_#252238] rounded p-6 sm:p-8 space-y-6">
        <div className="flex items-center justify-between">
          <span className="text-xs font-black uppercase tracking-wider text-[#5F5B70]">
            Focal Point • Draft Review
          </span>
          <span className="text-xs font-bold text-[#5F5B70]">
            Generation reserves credits on the backend
          </span>
        </div>

        {/* Detailed cost breakdown table */}
        <div className="border-2 border-[#252238] rounded overflow-hidden">
          <div className="p-4 bg-[#F3EFE4] border-b-2 border-[#252238] flex items-center justify-between">
            <span className="text-xs font-black uppercase text-[#252238]">Quota Estimate Item</span>
            <span className="text-xs font-black uppercase text-[#252238]">Credits</span>
          </div>
          <div className="divide-y-2 divide-[#F3EFE4] text-xs">
            <div className="p-3.5 flex justify-between bg-[#FFFFFF]">
              <span className="font-medium text-[#252238]">Story Planning & Layout Breakdown</span>
              <span className="font-bold text-[#252238]">{estimate?.storyPlanning ?? 1}</span>
            </div>
            <div className="p-3.5 flex justify-between bg-[#FFFFFF]">
              <span className="font-medium text-[#252238]">Character Token Pre-processing</span>
              <span className="font-bold text-[#252238]">{estimate?.characterRef ?? 1}</span>
            </div>
            <div className="p-3.5 flex justify-between bg-[#FFFFFF]">
              <span className="font-medium text-[#252238]">
                Panel Artwork Inking ({totalPanels} panels × 2 credits)
              </span>
              <span className="font-bold text-[#252238]">{estimate?.artworkPanels ?? totalPanels * 2}</span>
            </div>
            <div className="p-4 flex items-center justify-between bg-[#FFFDF7] font-black text-sm text-[#252238] border-t-2 border-[#252238]">
              <span>Total Estimated Cost</span>
              <span>{loadingCost ? '…' : `${estimate?.totalEstimated} Credits`}</span>
            </div>
          </div>
        </div>

        {/* Balance status */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 bg-[#FFFDF7] border-2 border-[#252238] rounded">
          <div className="flex items-center gap-3">
            <Coins className="w-5 h-5 text-[#252238]" />
            <div>
              <div className="text-xs font-bold text-[#5F5B70]">Your Studio Balance</div>
                <div className="text-lg font-black text-[#252238]">
                {loadingCost ? 'Loading...' : costError ? 'Unavailable' : creditLabel(user)} Credits
              </div>
            </div>
          </div>

          {!hasSufficient ? (
            <div className="flex items-center gap-3">
              <span className="text-xs font-bold text-[#252238] flex items-center gap-1">
                <AlertTriangle className="w-4 h-4 text-[#252238]" /> {loadingCost || user?.creditStatus === 'loading' ? 'Checking balance...' : costError || user?.availableCredits == null ? 'Balance unavailable' : 'Insufficient credits'}
              </span>
              <InkButton size="sm" variant="secondary" onClick={onOpenCredits}>
                View credits
              </InkButton>
            </div>
          ) : (
            <div className="text-xs font-bold text-[#252238] flex items-center gap-1.5">
              <CheckCircle className="w-4 h-4 text-[#252238]" /> Sufficient balance to execute job
            </div>
          )}
        </div>

        {/* Generate Action Button */}
        <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-4">
          <p className="text-xs text-[#5F5B70] max-w-[45ch]">
            Save a private draft, or start AI generation. Completed artwork and editable dialogue are stored with your comic.
          </p>

          <InkButton variant="secondary" onClick={onSaveDraft} disabled={isGenerating}>Save Draft</InkButton>
          <InkButton
            variant="primary"
            size="lg"
            className="w-full sm:w-auto min-w-[220px]"
            icon={isGenerating ? <Loader2 className="w-5 h-5 animate-spin" /> : <Sparkles className="w-5 h-5" />}
            onClick={onGenerate}
            disabled={isGenerating || !hasSufficient || loadingCost}
          >
            {isGenerating ? 'Starting…' : 'Generate Comic'}
          </InkButton>
        </div>
      </div>

      {/* Nav */}
      <div className="flex items-center justify-between pt-4 border-t-2 border-[#252238]">
        <InkButton variant="secondary" size="md" icon={<ArrowLeft className="w-4 h-4" />} onClick={onPrev}>
          Back to Characters
        </InkButton>
      </div>
    </div>
  );
};
