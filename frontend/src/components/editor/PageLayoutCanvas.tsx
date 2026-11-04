/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { ComicPage, ComicPanel, ReadingDirection } from '../../types/comic';
import { SpeechBubbleOverlay } from './SpeechBubbleOverlay';
import { Maximize2, Minimize2, Eye } from 'lucide-react';

interface PageLayoutCanvasProps {
  page: ComicPage;
  readingDirection: ReadingDirection;
  selectedPanelNumber: number;
  onSelectPanel: (panelNumber: number) => void;
  isZoomToFit: boolean;
  onToggleZoom: () => void;
  isReadingPreview: boolean;
  onToggleReadingPreview: () => void;
}

export const PageLayoutCanvas: React.FC<PageLayoutCanvasProps> = ({
  page,
  readingDirection,
  selectedPanelNumber,
  onSelectPanel,
  isZoomToFit,
  onToggleZoom,
  isReadingPreview,
  onToggleReadingPreview,
}) => {
  const panelCount = page.panels.length;
  const isRtl = readingDirection === 'rtl';

  return (
    <div className="flex-1 flex flex-col h-full bg-[#F3EFE4] relative overflow-hidden select-none">
      {/* Canvas Toolbar */}
      <div className="flex items-center justify-between px-4 py-2.5 bg-[#FFFFFF] border-b-2 border-[#252238] shrink-0">
        <div className="flex items-center gap-2">
          <span className="text-xs font-black uppercase text-[#252238]">
            Page {page.pageNumber} Canvas
          </span>
          <span className="text-[11px] font-bold text-[#5F5B70]">
            ({panelCount} Panels • {readingDirection.toUpperCase()})
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleReadingPreview}
            className={`px-2.5 py-1 text-xs font-bold border-2 border-[#252238] rounded flex items-center gap-1.5 transition-colors ${
              isReadingPreview
                ? 'bg-[#FFD447] text-[#252238]'
                : 'bg-[#FFFDF7] hover:bg-[#F3EFE4]'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>{isReadingPreview ? 'Exit Preview' : 'Reading Preview'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleZoom}
            aria-label="Toggle zoom to fit"
            className="p-1 border-2 border-[#252238] rounded bg-[#FFFDF7] hover:bg-[#F3EFE4]"
          >
            {isZoomToFit ? (
              <Minimize2 className="w-4 h-4 text-[#252238]" />
            ) : (
              <Maximize2 className="w-4 h-4 text-[#252238]" />
            )}
          </button>
        </div>
      </div>

      {/* Comic Page Surface */}
      <div className="flex-1 overflow-auto p-4 sm:p-8 flex items-center justify-center">
        <div
          className={`w-full bg-[#FFFDF7] border-2 border-[#252238] shadow-[6px_6px_0px_#252238] rounded-xs p-4 sm:p-6 transition-all duration-200 ${
            isZoomToFit ? 'max-w-2xl' : 'max-w-3xl'
          } aspect-[1/1.414] flex flex-col gap-3 sm:gap-4`}
          dir={readingDirection}
        >
          {/* Page Grid Layout based on Panel Count */}
          {panelCount === 2 && (
            <div className="flex-1 flex flex-col gap-3 sm:gap-4">
              {page.panels.map((panel) => (
                <PanelCanvasSlot
                  key={panel.id}
                  panel={panel}
                  isSelected={selectedPanelNumber === panel.panelNumber}
                  isRtl={isRtl}
                  isReadingPreview={isReadingPreview}
                  onSelect={() => onSelectPanel(panel.panelNumber)}
                />
              ))}
            </div>
          )}

          {panelCount === 3 && (
            <div className="flex-1 flex flex-col gap-3 sm:gap-4">
              {/* First panel wide across top */}
              {page.panels[0] && (
                <div className="h-[48%]">
                  <PanelCanvasSlot
                    panel={page.panels[0]}
                    isSelected={selectedPanelNumber === page.panels[0].panelNumber}
                    isRtl={isRtl}
                    isReadingPreview={isReadingPreview}
                    onSelect={() => onSelectPanel(page.panels[0].panelNumber)}
                  />
                </div>
              )}
              {/* Bottom 2 panels side-by-side */}
              <div className="h-[52%] flex gap-3 sm:gap-4">
                {page.panels.slice(1, 3).map((panel) => (
                  <div key={panel.id} className="flex-1 h-full">
                    <PanelCanvasSlot
                      panel={panel}
                      isSelected={selectedPanelNumber === panel.panelNumber}
                      isRtl={isRtl}
                      isReadingPreview={isReadingPreview}
                      onSelect={() => onSelectPanel(panel.panelNumber)}
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {panelCount === 4 && (
            <div className="flex-1 grid grid-cols-2 grid-rows-2 gap-3 sm:gap-4">
              {page.panels.map((panel) => (
                <PanelCanvasSlot
                  key={panel.id}
                  panel={panel}
                  isSelected={selectedPanelNumber === panel.panelNumber}
                  isRtl={isRtl}
                  isReadingPreview={isReadingPreview}
                  onSelect={() => onSelectPanel(panel.panelNumber)}
                />
              ))}
            </div>
          )}

          {panelCount >= 5 && (
            <div className="flex-1 flex flex-col gap-3 sm:gap-4">
              <div className="h-[42%] flex gap-3 sm:gap-4">
                {page.panels.slice(0, 2).map((panel) => (
                  <div key={panel.id} className="flex-1 h-full">
                    <PanelCanvasSlot
                      panel={panel}
                      isSelected={selectedPanelNumber === panel.panelNumber}
                      isRtl={isRtl}
                      isReadingPreview={isReadingPreview}
                      onSelect={() => onSelectPanel(panel.panelNumber)}
                    />
                  </div>
                ))}
              </div>
              <div className="h-[58%] grid grid-cols-3 gap-3 sm:gap-4">
                {page.panels.slice(2).map((panel) => (
                  <PanelCanvasSlot
                    key={panel.id}
                    panel={panel}
                    isSelected={selectedPanelNumber === panel.panelNumber}
                    isRtl={isRtl}
                    isReadingPreview={isReadingPreview}
                    onSelect={() => onSelectPanel(panel.panelNumber)}
                  />
                ))}
              </div>
            </div>
          )}

          {/* Comic Page Footer Strip */}
          <div className="pt-2 border-t-2 border-[#252238] flex items-center justify-between text-[10px] font-black uppercase text-[#5F5B70] tracking-wider">
            <span>Meri Comic • Page {page.pageNumber}</span>
            <span>All Rights Reserved</span>
          </div>
        </div>
      </div>
    </div>
  );
};

interface PanelCanvasSlotProps {
  panel: ComicPanel;
  isSelected: boolean;
  isRtl: boolean;
  isReadingPreview: boolean;
  onSelect: () => void;
}

const PanelCanvasSlot: React.FC<PanelCanvasSlotProps> = ({
  panel,
  isSelected,
  isRtl,
  isReadingPreview,
  onSelect,
}) => {
  return (
    <div
      onClick={onSelect}
      className={`w-full h-full relative cursor-pointer overflow-hidden border-2 border-[#252238] rounded-xs bg-[#FFFFFF] transition-all duration-150 ${
        isSelected && !isReadingPreview
          ? 'ring-4 ring-[#FFD447] shadow-[4px_4px_0px_#252238] z-10'
          : 'hover:border-[#252238]'
      }`}
    >
      {/* Panel Artwork */}
      {panel.imageUrl ? (
        <img
          src={panel.imageUrl}
          alt={`Panel ${panel.panelNumber}`}
          className="w-full h-full object-cover"
        />
      ) : (
        <div className="w-full h-full flex flex-col items-center justify-center p-4 bg-[#F3EFE4] text-center">
          <span className="text-xs font-black text-[#252238]">Panel {panel.panelNumber}</span>
          <span className="text-[10px] text-[#5F5B70] mt-1 line-clamp-2">
            {panel.sceneDescription}
          </span>
        </div>
      )}

      {/* Speech & Narration Overlays */}
      <SpeechBubbleOverlay
        dialogue={panel.dialogue}
        captions={panel.captions}
        isRtl={isRtl}
      />

      {/* Panel Number Badge (hidden in reading preview) */}
      {!isReadingPreview && (
        <div className="absolute top-1.5 left-1.5 z-20 pointer-events-none">
          <span
            className={`px-1.5 py-0.5 text-[9px] font-black uppercase border border-[#252238] rounded-xs shadow-xs ${
              isSelected ? 'bg-[#FFD447] text-[#252238]' : 'bg-[#FFFDF7] text-[#252238]'
            }`}
          >
            #{panel.panelNumber}
          </span>
        </div>
      )}
    </div>
  );
};
