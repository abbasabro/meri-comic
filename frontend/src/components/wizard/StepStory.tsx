/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect } from 'react';
import { Sparkles, Check, RotateCcw, AlertCircle, Loader2 } from 'lucide-react';
import { InputLanguage } from '../../types/comic';
import { comicService, RefineStoryResponse } from '../../services/comicService';
import { InkButton } from '../common/InkButton';

interface StepStoryProps {
  title: string;
  onChangeTitle: (title: string) => void;
  originalStory: string;
  onChangeOriginalStory: (story: string) => void;
  refinedStory: string;
  onChangeRefinedStory: (refined: string) => void;
  inputLanguage: InputLanguage;
  onChangeInputLanguage: (lang: InputLanguage) => void;
  genre: string;
  onNext: () => void;
  onCancel: () => void;
}

export const StepStory: React.FC<StepStoryProps> = ({
  title,
  onChangeTitle,
  originalStory,
  onChangeOriginalStory,
  refinedStory,
  onChangeRefinedStory,
  inputLanguage,
  onChangeInputLanguage,
  genre,
  onNext,
  onCancel,
}) => {
  const [isRefining, setIsRefining] = useState(false);
  const refining = useRef(false);
  const [refineResult, setRefineResult] = useState<RefineStoryResponse | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [hasAcceptedRefinement, setHasAcceptedRefinement] = useState(Boolean(refinedStory && refinedStory !== originalStory));
  const currentInput = useRef(originalStory);
  currentInput.current = originalStory;
  const previousInput = useRef(originalStory);
  useEffect(() => {
    if (previousInput.current !== originalStory) {
      previousInput.current = originalStory;
      setRefineResult(null); setHasAcceptedRefinement(false);
      onChangeRefinedStory('');
    }
  }, [originalStory]);

  const isUrduScript = inputLanguage === 'urdu_script';

  const handleRefine = async () => {
    if (refining.current) return;
    if (!originalStory.trim() || originalStory.trim().length < 20) {
      setErrorMsg('Please write at least 20 characters before refining.');
      return;
    }
    setErrorMsg(null);
    refining.current = true;
    setIsRefining(true);
    try {
      const response = await comicService.refineStory({
        story: originalStory,
        genre,
        inputLanguage,
      });
      if (currentInput.current !== originalStory) {
        setErrorMsg('The original story changed while refinement was running. Review the new input before refining again.');
        return;
      }
      setRefineResult(response);
      setHasAcceptedRefinement(false);
      // We do NOT overwrite refinedStory immediately without user approval!
    } catch (error: any) {
      setErrorMsg(error.message || 'Could not refine story at this moment.');
    } finally {
      setIsRefining(false);
      refining.current = false;
    }
  };

  const handleAcceptRefinement = () => {
    if (refineResult) {
      onChangeRefinedStory(refineResult.refinedStory);
      setHasAcceptedRefinement(true);
    }
  };

  const handleRestoreOriginal = () => {
    onChangeRefinedStory('');
    setRefineResult(null);
    setHasAcceptedRefinement(false);
  };

  const handleProceed = () => {
    if (!originalStory.trim() || originalStory.trim().length < 20) {
      setErrorMsg('Please provide a story outline (at least 20 characters) to continue.');
      return;
    }
    setErrorMsg(null);
    onNext();
  };

  return (
    <div className="space-y-8 max-w-5xl mx-auto">
      {/* Title & Language Bar */}
      <div className="bg-[#FFFFFF] border-2 border-[#252238] rounded p-6 shadow-[2px_2px_0px_#252238] space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="md:col-span-2">
            <label htmlFor="comic-title" className="block text-xs font-black uppercase tracking-wider text-[#252238] mb-1.5">
              Comic Project Title <span className="font-normal text-[#5F5B70]">(Optional)</span>
            </label>
            <input
              id="comic-title"
              type="text"
              value={title}
              onChange={(e) => onChangeTitle(e.target.value)}
              placeholder="e.g. Shadows over Taxila"
              maxLength={80}
              className="w-full px-3.5 py-2.5 bg-[#FFFDF7] border-2 border-[#252238] rounded text-sm text-[#252238] font-bold placeholder:text-[#5F5B70]/60 focus:bg-[#FFFFFF]"
            />
          </div>

          <div>
            <label htmlFor="input-language" className="block text-xs font-black uppercase tracking-wider text-[#252238] mb-1.5">
              Input Script / Language
            </label>
            <select
              id="input-language"
              value={inputLanguage}
              onChange={(e) => onChangeInputLanguage(e.target.value as InputLanguage)}
              className="w-full px-3.5 py-2.5 bg-[#FFFDF7] border-2 border-[#252238] rounded text-sm font-bold text-[#252238]"
            >
              <option value="english">English (Latin)</option>
              <option value="roman_urdu">Roman Urdu (Latin)</option>
              <option value="urdu_script">Urdu Script (اردو)</option>
            </select>
          </div>
        </div>
      </div>

      {/* Side-by-Side Story Editors: Focal Point */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-black uppercase tracking-wider text-[#5F5B70]">
            Focal Point • Story Narrative Draft
          </span>
          <span className="text-xs text-[#5F5B70] font-semibold">
            {originalStory.length} / 3000 chars
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Left: Original Story Outline */}
          <div className="bg-[#FFFFFF] border-2 border-[#252238] shadow-[4px_4px_0px_#252238] rounded p-5 flex flex-col justify-between">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black uppercase tracking-wider text-[#252238]">
                  Original Story Outline
                </span>
                <span className="text-[11px] font-bold text-[#5F5B70]">Your Raw Writing</span>
              </div>

              <textarea
                value={originalStory}
                onChange={(e) => {
                  onChangeOriginalStory(e.target.value);
                  if (errorMsg) setErrorMsg(null);
                }}
                rows={11}
                placeholder={
                  isUrduScript
                    ? "یہاں اپنی کہانی لکھیں... مثلاً: قدیم حویلی میں زین کو ایک عجیب و غریب کتاب ملتی ہے جس کے صفحات پر پراسرار تحریریں لکھی ہوتی ہیں۔"
                    : "Write your core comic story premise or beats here... e.g.: Zain explores the dilapidated family haveli during a thunderstorm. In the basement library, he discovers an obsidian book with strange seals..."
                }
                dir={isUrduScript ? 'rtl' : 'ltr'}
                className={`w-full p-3.5 bg-[#FFFDF7] border-2 border-[#252238] rounded text-sm text-[#252238] leading-relaxed resize-none focus:bg-[#FFFFFF] ${
                  isUrduScript ? 'font-urdu text-base' : 'font-medium'
                }`}
              />
            </div>

            <div className="pt-4 mt-2 border-t-2 border-[#F3EFE4] flex items-center justify-between">
              <span className="text-xs text-[#5F5B70]">Never overwritten without approval</span>
              <InkButton
                variant="secondary"
                size="sm"
                icon={isRefining ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                onClick={handleRefine}
                disabled={isRefining || originalStory.length < 20}
              >
                {isRefining ? 'Refining Story…' : 'Refine My Story'}
              </InkButton>
            </div>
          </div>

          {/* Right: AI Refined Story Outline */}
          <div className="bg-[#FFFFFF] border-2 border-[#252238] rounded p-5 flex flex-col justify-between">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black uppercase tracking-wider text-[#252238]">
                  Refined Visual Comic Script
                </span>
                <span className="text-[11px] font-bold px-2 py-0.5 bg-[#F3EFE4] border border-[#252238] rounded">
                  Review AI suggestion
                </span>
              </div>

              {refineResult || refinedStory ? (
                <div className="space-y-3">
                  <textarea
                    value={hasAcceptedRefinement ? refinedStory : refineResult?.refinedStory || refinedStory}
                    onChange={(e) => hasAcceptedRefinement ? onChangeRefinedStory(e.target.value) : setRefineResult(prev => prev ? { ...prev, refinedStory: e.target.value } : prev)}
                    rows={11}
                    dir={isUrduScript ? 'rtl' : 'ltr'}
                    className={`w-full p-3.5 bg-[#FFFDF7] border-2 border-[#252238] rounded text-sm text-[#252238] leading-relaxed resize-none focus:bg-[#FFFFFF] ${
                      isUrduScript ? 'font-urdu text-base' : 'font-medium'
                    }`}
                  />
                  {refineResult && !hasAcceptedRefinement && (
                    <div className="p-2.5 bg-[#FFD447]/30 border-2 border-[#252238] rounded text-xs text-[#252238] font-bold flex items-center justify-between">
                      <span>Proposed refinement ready. Click Accept to adopt.</span>
                      <InkButton size="sm" variant="primary" icon={<Check className="w-3.5 h-3.5" />} onClick={handleAcceptRefinement}>
                        Accept
                      </InkButton>
                    </div>
                  )}
                </div>
              ) : (
                <div className="h-[268px] flex flex-col items-center justify-center p-6 text-center border-2 border-dashed border-[#252238]/40 bg-[#FFFDF7] rounded">
                  <p className="text-xs text-[#5F5B70] max-w-[40ch] leading-relaxed">
                    Click <strong>"Refine My Story"</strong> to transform your outline into structured comic acts with visual panel beats.
                  </p>
                </div>
              )}
            </div>

            <div className="pt-4 mt-2 border-t-2 border-[#F3EFE4] flex items-center justify-between">
              {(refinedStory || refineResult) ? (
                <>
                  <button
                    onClick={handleRestoreOriginal}
                    className="text-xs font-bold text-[#5F5B70] hover:text-[#252238] flex items-center gap-1.5"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Restore Original
                  </button>
                  <span className="text-xs font-bold text-[#252238]">
                    {hasAcceptedRefinement ? '✓ Adopted as Active Script' : 'Previewing'}
                  </span>
                </>
              ) : (
                <span className="text-xs text-[#5F5B70]">Original story will be used if unrefined</span>
              )}
            </div>
          </div>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3 bg-[#FFFFFF] border-2 border-[#252238] rounded flex items-center gap-2 text-xs font-bold text-[#252238]">
          <AlertCircle className="w-4 h-4 text-[#252238] shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Wizard Step Actions */}
      <div className="flex items-center justify-between pt-6 border-t-2 border-[#252238]">
        <InkButton variant="secondary" size="md" onClick={onCancel}>
          Cancel
        </InkButton>
        <InkButton variant="primary" size="md" onClick={handleProceed}>
          Continue to Settings
        </InkButton>
      </div>
    </div>
  );
};
