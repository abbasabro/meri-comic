/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { ComicProject, User } from '../../types/comic';
import { StepStory } from './StepStory';
import { StepSettings } from './StepSettings';
import { StepCharacters } from './StepCharacters';
import { StepReview } from './StepReview';
import { comicService } from '../../services/comicService';

interface CreateWizardProps {
  user: User | null;
  onOpenCredits: () => void;
  onCancel: () => void;
  onComicCreated: (projectId: string) => void;
}

const WIZARD_DRAFT_KEY = 'meri_comic_wizard_draft_v1';

export const CreateWizard: React.FC<CreateWizardProps> = ({
  user,
  onOpenCredits,
  onCancel,
  onComicCreated,
}) => {
  const [currentStep, setCurrentStep] = useState<1 | 2 | 3 | 4>(1);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Initialize draft from localStorage if available, or default
  const [draft, setDraft] = useState<Partial<ComicProject>>(() => {
    const saved = localStorage.getItem(WIZARD_DRAFT_KEY);
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch {}
    }
    return {
      title: '',
      originalStory: '',
      refinedStory: '',
      inputLanguage: 'english',
      dialogueLanguage: 'english',
      genre: 'Horror',
      artStyle: 'Western comic',
      readingDirection: 'ltr',
      pageCount: 3,
      panelsPerPage: [2, 4, 3],
      characters: [
        {
          id: `char_lead_${Date.now()}`,
          name: 'Zain',
          role: 'protagonist',
          appearance: 'Lean scholar, dark rumpled jacket',
          personality: 'Cautious and observant',
          referenceImageIds: [],
        }
      ],
    };
  });

  // Autosave draft
  useEffect(() => {
    localStorage.setItem(WIZARD_DRAFT_KEY, JSON.stringify(draft));
  }, [draft]);

  const updateDraft = (updates: Partial<ComicProject>) => {
    setDraft((prev) => ({ ...prev, ...updates }));
  };

  const steps = [
    { num: 1, label: 'Story Outline' },
    { num: 2, label: 'Page & Grid Settings' },
    { num: 3, label: 'Characters' },
    { num: 4, label: 'Review & Quota' },
  ];

  const handleCreateDraft = async () => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    try {
      const originalStory = draft.originalStory?.trim() || '';
      if (!originalStory) {
        throw new Error('Please provide a story outline before saving the comic draft.');
      }
      const fullProject: Pick<ComicProject, 'title' | 'originalStory' | 'refinedStory' | 'inputLanguage' | 'dialogueLanguage' | 'genre' | 'artStyle' | 'readingDirection' | 'pageCount' | 'panelsPerPage'> = {
        title: draft.title?.trim() || 'Untitled Comic Project',
        originalStory,
        refinedStory: draft.refinedStory?.trim() || originalStory,
        inputLanguage: draft.inputLanguage || 'english',
        dialogueLanguage: draft.dialogueLanguage || 'english',
        genre: draft.genre || 'Horror',
        artStyle: draft.artStyle || 'Western comic',
        readingDirection: draft.readingDirection || 'ltr',
        pageCount: draft.pageCount || 3,
        panelsPerPage: draft.panelsPerPage || [2, 4, 3],
      };

      const created = await comicService.createProject(fullProject);
      await comicService.persistDraftContent(created.id, draft.characters || [], fullProject.pageCount, fullProject.panelsPerPage);
      // Clear draft on successful submission
      localStorage.removeItem(WIZARD_DRAFT_KEY);
      onComicCreated(created.id);
    } catch (err: any) {
      alert(`Comic could not be saved: ${err.message || 'Failed to save comic draft'}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto p-4 lg:p-8 space-y-8">
      {/* Numbered Stepper with text labels */}
      <div className="bg-[#FFFFFF] border-2 border-[#252238] shadow-[2px_2px_0px_#252238] rounded p-4 sm:p-6">
        <div className="flex items-center justify-between">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 w-full">
            {steps.map((s) => {
              const isCurrent = currentStep === s.num;
              const isPast = currentStep > s.num;

              return (
                <button
                  key={s.num}
                  type="button"
                  onClick={() => {
                    // Allow navigating back to completed steps
                    if (isPast) setCurrentStep(s.num as any);
                  }}
                  disabled={!isPast && !isCurrent}
                  className={`flex items-center gap-2.5 p-2 rounded text-left transition-colors ${
                    isCurrent
                      ? 'bg-[#FFD447] border-2 border-[#252238] font-black'
                      : isPast
                      ? 'bg-[#F3EFE4] border-2 border-[#252238] font-bold text-[#252238] cursor-pointer'
                      : 'border-2 border-transparent font-medium text-[#5F5B70] cursor-not-allowed opacity-60'
                  }`}
                >
                  <div
                    className={`w-6 h-6 rounded-xs flex items-center justify-center text-xs font-black shrink-0 ${
                      isCurrent
                        ? 'bg-[#252238] text-[#FFFDF7]'
                        : isPast
                        ? 'bg-[#252238] text-[#FFFDF7]'
                        : 'bg-[#5F5B70]/20 text-[#252238]'
                    }`}
                  >
                    {isPast ? '✓' : s.num}
                  </div>
                  <div className="min-w-0">
                    <div className="text-[10px] uppercase font-bold text-[#5F5B70]">
                      Step {s.num}
                    </div>
                    <div className="text-xs truncate">{s.label}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Current Step Content */}
      {currentStep === 1 && (
        <StepStory
          title={draft.title || ''}
          onChangeTitle={(title) => updateDraft({ title })}
          originalStory={draft.originalStory || ''}
          onChangeOriginalStory={(originalStory) => updateDraft({ originalStory })}
          refinedStory={draft.refinedStory || ''}
          onChangeRefinedStory={(refinedStory) => updateDraft({ refinedStory })}
          inputLanguage={draft.inputLanguage || 'english'}
          onChangeInputLanguage={(inputLanguage) => updateDraft({ inputLanguage })}
          genre={draft.genre || 'Horror'}
          onNext={() => setCurrentStep(2)}
          onCancel={onCancel}
        />
      )}

      {currentStep === 2 && (
        <StepSettings
          pageCount={draft.pageCount || 3}
          onChangePageCount={(pageCount) => updateDraft({ pageCount })}
          panelsPerPage={draft.panelsPerPage || [2, 4, 3]}
          onChangePanelsPerPage={(panelsPerPage) => updateDraft({ panelsPerPage })}
          genre={draft.genre || 'Horror'}
          onChangeGenre={(genre) => updateDraft({ genre })}
          artStyle={draft.artStyle || 'Western comic'}
          onChangeArtStyle={(artStyle) => updateDraft({ artStyle })}
          dialogueLanguage={draft.dialogueLanguage || 'english'}
          onChangeDialogueLanguage={(dialogueLanguage) => updateDraft({ dialogueLanguage })}
          readingDirection={draft.readingDirection || 'ltr'}
          onChangeReadingDirection={(readingDirection) => updateDraft({ readingDirection })}
          onNext={() => setCurrentStep(3)}
          onPrev={() => setCurrentStep(1)}
        />
      )}

      {currentStep === 3 && (
        <StepCharacters
          characters={draft.characters || []}
          onChangeCharacters={(characters) => updateDraft({ characters })}
          onNext={() => setCurrentStep(4)}
          onPrev={() => setCurrentStep(2)}
        />
      )}

      {currentStep === 4 && (
        <StepReview
          projectDraft={draft}
          user={user}
          onGenerate={handleCreateDraft}
          onPrev={() => setCurrentStep(3)}
          isGenerating={isSubmitting}
          onOpenCredits={onOpenCredits}
        />
      )}
    </div>
  );
};
