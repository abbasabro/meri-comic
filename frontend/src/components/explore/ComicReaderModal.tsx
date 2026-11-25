/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import {
  X,
  ChevronLeft,
  ChevronRight,
  BookOpen,
  Layers,
  ArrowLeft
} from 'lucide-react';
import { ComicProject } from '../../types/comic';
import { SpeechBubbleOverlay } from '../editor/SpeechBubbleOverlay';
import { InkButton } from '../common/InkButton';

const PanelArtwork: React.FC<{ panel: ComicProject['pages'][number]['panels'][number] }> = ({ panel }) => panel.imageUrl ? (
  <img src={panel.imageUrl} alt="" className="w-full h-full object-cover" />
) : (
  <div className="w-full h-full flex items-center justify-center bg-[#F3EFE4] text-[10px] font-black uppercase text-[#5F5B70]">Artwork pending</div>
);

interface ComicReaderModalProps {
  comic: ComicProject;
  onClose: () => void;
}

export const ComicReaderModal: React.FC<ComicReaderModalProps> = ({
  comic,
  onClose,
}) => {
  const [currentPageIndex, setCurrentPageIndex] = useState<number>(0);
  const isRtl = comic.readingDirection === 'rtl';

  const totalPages = comic.pages.length;
  const currentPage = comic.pages[currentPageIndex] || comic.pages[0];

  const handleNextPage = () => {
    if (currentPageIndex < totalPages - 1) {
      setCurrentPageIndex(currentPageIndex + 1);
    }
  };

  const handlePrevPage = () => {
    if (currentPageIndex > 0) {
      setCurrentPageIndex(currentPageIndex - 1);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex flex-col bg-[#252238]/90 backdrop-blur-[2px] select-none"
    >
      {/* Top Reader Navigation Bar */}
      <div className="px-6 py-4 bg-[#FFFFFF] border-b-2 border-[#252238] flex items-center justify-between shrink-0">
        <div className="flex items-center gap-4">
          <InkButton
            size="sm"
            variant="outline"
            icon={<ArrowLeft className="w-3.5 h-3.5" />}
            onClick={onClose}
          >
            Back to Explore
          </InkButton>

          <div className="h-6 w-0.5 bg-[#252238]/20" />

          <div>
            <h2 className="text-base font-black text-[#252238] truncate max-w-sm sm:max-w-md">
              {comic.title}
            </h2>
            <div className="text-xs text-[#5F5B70] font-semibold">
              By <strong>{comic.ownerName || 'Creator'}</strong> • {comic.genre} ({comic.readingDirection.toUpperCase()})
            </div>
          </div>
        </div>

        {/* Page navigation controls */}
        <div className="flex items-center gap-3">
          <span className="text-xs font-black text-[#252238]">
            Page {currentPageIndex + 1} of {totalPages}
          </span>

          <div className="flex items-center gap-1.5">
            <button
              onClick={isRtl ? handleNextPage : handlePrevPage}
              disabled={isRtl ? currentPageIndex >= totalPages - 1 : currentPageIndex === 0}
              aria-label="Previous Page"
              className="p-1.5 border-2 border-[#252238] rounded bg-[#FFFDF7] disabled:opacity-40 hover:bg-[#F3EFE4]"
            >
              <ChevronLeft className="w-4 h-4 text-[#252238]" />
            </button>

            <button
              onClick={isRtl ? handlePrevPage : handleNextPage}
              disabled={isRtl ? currentPageIndex === 0 : currentPageIndex >= totalPages - 1}
              aria-label="Next Page"
              className="p-1.5 border-2 border-[#252238] rounded bg-[#FFFDF7] disabled:opacity-40 hover:bg-[#F3EFE4]"
            >
              <ChevronRight className="w-4 h-4 text-[#252238]" />
            </button>
          </div>

          <button
            onClick={onClose}
            aria-label="Close Reader"
            className="p-1.5 border-2 border-[#252238] rounded bg-[#FFFDF7] hover:bg-[#FFD447]"
          >
            <X className="w-4 h-4 text-[#252238]" />
          </button>
        </div>
      </div>

      {/* Reader Main Stage */}
      <div className="flex-1 overflow-auto p-4 sm:p-8 flex items-center justify-center">
        {currentPage ? (
          <div
            className="w-full max-w-3xl bg-[#FFFDF7] border-2 border-[#252238] shadow-[8px_8px_0px_#000000] rounded-xs p-6 aspect-[1/1.414] flex flex-col gap-4"
            dir={comic.readingDirection}
          >
            {/* Panels inside the page */}
            <div className="flex-1 flex flex-col gap-3">
              {currentPage.panels.length === 2 && (
                <div className="flex-1 flex flex-col gap-3">
                  {currentPage.panels.map((pan) => (
                    <div
                      key={pan.id}
                      className="flex-1 relative border-2 border-[#252238] rounded-xs bg-[#FFFFFF] overflow-hidden"
                    >
                      <PanelArtwork panel={pan} />
                      <SpeechBubbleOverlay
                        dialogue={pan.dialogue}
                        captions={pan.captions}
                        isRtl={isRtl}
                      />
                    </div>
                  ))}
                </div>
              )}

              {currentPage.panels.length === 3 && (
                <div className="flex-1 flex flex-col gap-3">
                  <div className="h-[48%] relative border-2 border-[#252238] rounded-xs bg-[#FFFFFF] overflow-hidden">
                    <PanelArtwork panel={currentPage.panels[0]} />
                    <SpeechBubbleOverlay
                      dialogue={currentPage.panels[0].dialogue}
                      captions={currentPage.panels[0].captions}
                      isRtl={isRtl}
                    />
                  </div>
                  <div className="h-[52%] flex gap-3">
                    {currentPage.panels.slice(1, 3).map((pan) => (
                      <div
                        key={pan.id}
                        className="flex-1 relative border-2 border-[#252238] rounded-xs bg-[#FFFFFF] overflow-hidden"
                      >
                        <PanelArtwork panel={pan} />
                        <SpeechBubbleOverlay
                          dialogue={pan.dialogue}
                          captions={pan.captions}
                          isRtl={isRtl}
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {currentPage.panels.length === 4 && (
                <div className="flex-1 grid grid-cols-2 grid-rows-2 gap-3">
                  {currentPage.panels.map((pan) => (
                    <div
                      key={pan.id}
                      className="relative border-2 border-[#252238] rounded-xs bg-[#FFFFFF] overflow-hidden"
                    >
                      <PanelArtwork panel={pan} />
                      <SpeechBubbleOverlay
                        dialogue={pan.dialogue}
                        captions={pan.captions}
                        isRtl={isRtl}
                      />
                    </div>
                  ))}
                </div>
              )}

              {currentPage.panels.length >= 5 && (
                <div className="flex-1 flex flex-col gap-3">
                  <div className="h-2/5 flex gap-3">
                    {currentPage.panels.slice(0, 2).map((pan) => (
                      <div
                        key={pan.id}
                        className="flex-1 relative border-2 border-[#252238] rounded-xs bg-[#FFFFFF] overflow-hidden"
                      >
                        <PanelArtwork panel={pan} />
                        <SpeechBubbleOverlay
                          dialogue={pan.dialogue}
                          captions={pan.captions}
                          isRtl={isRtl}
                        />
                      </div>
                    ))}
                  </div>
                  <div className="h-3/5 grid grid-cols-3 gap-3">
                    {currentPage.panels.slice(2).map((pan) => (
                      <div
                        key={pan.id}
                        className="relative border-2 border-[#252238] rounded-xs bg-[#FFFFFF] overflow-hidden"
                      >
                        <PanelArtwork panel={pan} />
                        <SpeechBubbleOverlay
                          dialogue={pan.dialogue}
                          captions={pan.captions}
                          isRtl={isRtl}
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Page Footer */}
            <div className="pt-2 border-t-2 border-[#252238] flex items-center justify-between text-[10px] font-black uppercase text-[#5F5B70]">
              <span>{comic.title}</span>
              <span>Page {currentPage.pageNumber}</span>
            </div>
          </div>
        ) : (
          <div className="p-8 bg-[#FFFDF7] border-2 border-[#252238] rounded text-center">
            <p className="text-sm font-bold text-[#252238]">Page unavailable</p>
          </div>
        )}
      </div>
    </div>
  );
};
