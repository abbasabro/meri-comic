/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import {
  Genre,
  ArtStyle,
  DialogueLanguage,
  ReadingDirection
} from '../../types/comic';
import { InkButton } from '../common/InkButton';
import { Layers, ArrowLeft, ArrowRight } from 'lucide-react';

interface StepSettingsProps {
  pageCount: number;
  onChangePageCount: (count: number) => void;
  panelsPerPage: number[];
  onChangePanelsPerPage: (panels: number[]) => void;
  genre: Genre;
  onChangeGenre: (genre: Genre) => void;
  artStyle: ArtStyle;
  onChangeArtStyle: (style: ArtStyle) => void;
  dialogueLanguage: DialogueLanguage;
  onChangeDialogueLanguage: (lang: DialogueLanguage) => void;
  readingDirection: ReadingDirection;
  onChangeReadingDirection: (dir: ReadingDirection) => void;
  onNext: () => void;
  onPrev: () => void;
}

const GENRES: Genre[] = [
  'Horror',
  'Fantasy',
  'Adventure',
  'Comedy',
  'Drama',
  'Educational',
  'Science fiction',
];

const ART_STYLES: ArtStyle[] = [
  'Western comic',
  'Anime/manga',
  'Cartoon',
  'Watercolor',
  'Semi-realistic',
];

export const StepSettings: React.FC<StepSettingsProps> = ({
  pageCount,
  onChangePageCount,
  panelsPerPage,
  onChangePanelsPerPage,
  genre,
  onChangeGenre,
  artStyle,
  onChangeArtStyle,
  dialogueLanguage,
  onChangeDialogueLanguage,
  readingDirection,
  onChangeReadingDirection,
  onNext,
  onPrev,
}) => {
  const totalPanels = panelsPerPage.slice(0, pageCount).reduce((sum, p) => sum + p, 0);

  const handlePageCountChange = (newCount: number) => {
    onChangePageCount(newCount);
    const updated = [...panelsPerPage];
    while (updated.length < newCount) {
      updated.push(3); // default panel count for new pages
    }
    onChangePanelsPerPage(updated.slice(0, newCount));
  };

  const handlePanelChangeForPage = (pageIdx: number, panelCount: number) => {
    const updated = [...panelsPerPage];
    updated[pageIdx] = panelCount;
    onChangePanelsPerPage(updated);
  };

  return (
    <div className="space-y-8 max-w-5xl mx-auto">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left Settings Controls (7 cols) */}
        <div className="lg:col-span-7 space-y-6">
          {/* Page Count */}
          <div className="bg-[#FFFFFF] border-2 border-[#252238] rounded p-5 space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-black uppercase tracking-wider text-[#252238]">
                Page Count (1 to 5 Pages)
              </label>
              <span className="text-xs font-bold text-[#5F5B70]">
                {pageCount} {pageCount === 1 ? 'Page' : 'Pages'} Selected
              </span>
            </div>

            <div className="grid grid-cols-5 gap-2">
              {[1, 2, 3, 4, 5].map((count) => {
                const isSelected = pageCount === count;
                return (
                  <button
                    key={count}
                    type="button"
                    onClick={() => handlePageCountChange(count)}
                    className={`py-3 text-sm font-extrabold border-2 border-[#252238] rounded transition-transform active:translate-x-0.5 active:translate-y-0.5 ${
                      isSelected
                        ? 'bg-[#FFD447] shadow-[2px_2px_0px_#252238]'
                        : 'bg-[#FFFDF7] hover:bg-[#F3EFE4]'
                    }`}
                  >
                    {count} {count === 1 ? 'Page' : 'Pages'}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Panels Per Page (Independent Selectors) */}
          <div className="bg-[#FFFFFF] border-2 border-[#252238] rounded p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <label className="text-xs font-black uppercase tracking-wider text-[#252238] block">
                  Panels Per Page (2 to 6 Panels)
                </label>
                <p className="text-xs text-[#5F5B70] mt-0.5">
                  Configure independent panel grids for each page
                </p>
              </div>
              <div className="text-right">
                <span className="text-sm font-black text-[#252238]">{totalPanels}</span>
                <span className="text-xs text-[#5F5B70] ml-1">Total Panels</span>
              </div>
            </div>

            <div className="space-y-3 pt-2">
              {Array.from({ length: pageCount }).map((_, idx) => {
                const currentPanels = panelsPerPage[idx] || 3;
                return (
                  <div
                    key={idx}
                    className="p-3 bg-[#FFFDF7] border-2 border-[#252238] rounded flex items-center justify-between gap-4"
                  >
                    <span className="text-xs font-black text-[#252238] uppercase">
                      Page {idx + 1}
                    </span>

                    <div className="flex items-center gap-1.5">
                      {[2, 3, 4, 5, 6].map((pCount) => {
                        const isChosen = currentPanels === pCount;
                        return (
                          <button
                            key={pCount}
                            type="button"
                            onClick={() => handlePanelChangeForPage(idx, pCount)}
                            className={`w-8 h-8 text-xs font-extrabold border-2 border-[#252238] rounded flex items-center justify-center transition-colors ${
                              isChosen
                                ? 'bg-[#FFD447]'
                                : 'bg-[#FFFFFF] hover:bg-[#F3EFE4]'
                            }`}
                          >
                            {pCount}
                          </button>
                        );
                      })}
                      <span className="text-xs text-[#5F5B70] ml-1">panels</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Genre & Art Style */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="bg-[#FFFFFF] border-2 border-[#252238] rounded p-4 space-y-2">
              <label htmlFor="genre-select" className="block text-xs font-black uppercase tracking-wider text-[#252238]">
                Genre
              </label>
              <select
                id="genre-select"
                value={genre}
                onChange={(e) => onChangeGenre(e.target.value as Genre)}
                className="w-full px-3 py-2 bg-[#FFFDF7] border-2 border-[#252238] rounded text-xs font-bold text-[#252238]"
              >
                {GENRES.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>

            <div className="bg-[#FFFFFF] border-2 border-[#252238] rounded p-4 space-y-2">
              <label htmlFor="style-select" className="block text-xs font-black uppercase tracking-wider text-[#252238]">
                Art Style
              </label>
              <select
                id="style-select"
                value={artStyle}
                onChange={(e) => onChangeArtStyle(e.target.value as ArtStyle)}
                className="w-full px-3 py-2 bg-[#FFFDF7] border-2 border-[#252238] rounded text-xs font-bold text-[#252238]"
              >
                {ART_STYLES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Dialogue Language & Reading Direction */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="bg-[#FFFFFF] border-2 border-[#252238] rounded p-4 space-y-2">
              <label htmlFor="dialogue-lang" className="block text-xs font-black uppercase tracking-wider text-[#252238]">
                Dialogue Language
              </label>
              <select
                id="dialogue-lang"
                value={dialogueLanguage}
                onChange={(e) => onChangeDialogueLanguage(e.target.value as DialogueLanguage)}
                className="w-full px-3 py-2 bg-[#FFFDF7] border-2 border-[#252238] rounded text-xs font-bold text-[#252238]"
              >
                <option value="english">English (Latin)</option>
                <option value="roman_urdu">Roman Urdu (Latin)</option>
                <option value="urdu_script">Urdu Script (اردو Nastaliq)</option>
              </select>
            </div>

            <div className="bg-[#FFFFFF] border-2 border-[#252238] rounded p-4 space-y-2">
              <label className="block text-xs font-black uppercase tracking-wider text-[#252238]">
                Reading Direction
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onChangeReadingDirection('ltr')}
                  className={`py-2 text-xs font-bold border-2 border-[#252238] rounded ${
                    readingDirection === 'ltr'
                      ? 'bg-[#FFD447]'
                      : 'bg-[#FFFDF7] hover:bg-[#F3EFE4]'
                  }`}
                >
                  LTR (Left to Right)
                </button>
                <button
                  type="button"
                  onClick={() => onChangeReadingDirection('rtl')}
                  className={`py-2 text-xs font-bold border-2 border-[#252238] rounded ${
                    readingDirection === 'rtl'
                      ? 'bg-[#FFD447]'
                      : 'bg-[#FFFDF7] hover:bg-[#F3EFE4]'
                  }`}
                >
                  RTL (Right to Left / اردو)
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Right Live Layout Preview (5 cols) */}
        <div className="lg:col-span-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black uppercase tracking-wider text-[#5F5B70]">
              Live Page Layout Preview
            </span>
            <span className="text-[11px] font-bold text-[#5F5B70]">
              Direction: {readingDirection.toUpperCase()}
            </span>
          </div>

          <div className="bg-[#FFFFFF] border-2 border-[#252238] shadow-[4px_4px_0px_#252238] rounded p-4 space-y-4 max-h-[580px] overflow-y-auto">
            {Array.from({ length: pageCount }).map((_, pageIdx) => {
              const pCount = panelsPerPage[pageIdx] || 3;
              return (
                <div key={pageIdx} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-bold text-[#252238]">
                    <span>Page {pageIdx + 1}</span>
                    <span className="text-[11px] text-[#5F5B70]">{pCount} Panels</span>
                  </div>

                  {/* Render simulated panel layout */}
                  <div
                    className="p-2 bg-[#FFFDF7] border-2 border-[#252238] rounded-xs aspect-[3/4] flex flex-col gap-1.5"
                    dir={readingDirection}
                  >
                    {pCount === 2 && (
                      <div className="flex-1 flex flex-col gap-1.5">
                        <div className="flex-1 bg-[#F3EFE4] border-2 border-[#252238] flex items-center justify-center text-[10px] font-black">
                          Panel 1
                        </div>
                        <div className="flex-1 bg-[#F3EFE4] border-2 border-[#252238] flex items-center justify-center text-[10px] font-black">
                          Panel 2
                        </div>
                      </div>
                    )}

                    {pCount === 3 && (
                      <div className="flex-1 flex flex-col gap-1.5">
                        <div className="h-1/2 bg-[#F3EFE4] border-2 border-[#252238] flex items-center justify-center text-[10px] font-black">
                          Panel 1 (Wide)
                        </div>
                        <div className="h-1/2 flex gap-1.5">
                          <div className="flex-1 bg-[#F3EFE4] border-2 border-[#252238] flex items-center justify-center text-[10px] font-black">
                            Panel 2
                          </div>
                          <div className="flex-1 bg-[#F3EFE4] border-2 border-[#252238] flex items-center justify-center text-[10px] font-black">
                            Panel 3
                          </div>
                        </div>
                      </div>
                    )}

                    {pCount === 4 && (
                      <div className="flex-1 grid grid-cols-2 gap-1.5">
                        <div className="bg-[#F3EFE4] border-2 border-[#252238] flex items-center justify-center text-[10px] font-black">
                          Panel 1
                        </div>
                        <div className="bg-[#F3EFE4] border-2 border-[#252238] flex items-center justify-center text-[10px] font-black">
                          Panel 2
                        </div>
                        <div className="bg-[#F3EFE4] border-2 border-[#252238] flex items-center justify-center text-[10px] font-black">
                          Panel 3
                        </div>
                        <div className="bg-[#F3EFE4] border-2 border-[#252238] flex items-center justify-center text-[10px] font-black">
                          Panel 4
                        </div>
                      </div>
                    )}

                    {pCount >= 5 && (
                      <div className="flex-1 flex flex-col gap-1.5">
                        <div className="h-2/5 flex gap-1.5">
                          <div className="flex-1 bg-[#F3EFE4] border-2 border-[#252238] flex items-center justify-center text-[10px] font-black">
                            Panel 1
                          </div>
                          <div className="flex-1 bg-[#F3EFE4] border-2 border-[#252238] flex items-center justify-center text-[10px] font-black">
                            Panel 2
                          </div>
                        </div>
                        <div className="h-3/5 grid grid-cols-3 gap-1.5">
                          {Array.from({ length: pCount - 2 }).map((_, subIdx) => (
                            <div
                              key={subIdx}
                              className="bg-[#F3EFE4] border-2 border-[#252238] flex items-center justify-center text-[9px] font-black"
                            >
                              Panel {subIdx + 3}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Nav */}
      <div className="flex items-center justify-between pt-6 border-t-2 border-[#252238]">
        <InkButton variant="secondary" size="md" icon={<ArrowLeft className="w-4 h-4" />} onClick={onPrev}>
          Back to Story
        </InkButton>
        <InkButton variant="primary" size="md" icon={<ArrowRight className="w-4 h-4" />} onClick={onNext}>
          Continue to Characters
        </InkButton>
      </div>
    </div>
  );
};
