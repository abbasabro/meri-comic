import React from 'react';
import { ComicPage, ComicPanel, ReadingDirection } from '../../types/comic';
import { SpeechBubbleOverlay } from './SpeechBubbleOverlay';
import { panelPlaceholder } from '../../services/generationState';

/** One intrinsic artwork geometry for editor, reader, full screen and thumbnails. */
export function ComicPageArtwork({ page, readingDirection, selectedPanelNumber, onSelectPanel, preview = false }:
  { page: ComicPage; readingDirection: ReadingDirection; selectedPanelNumber?: number; onSelectPanel?: (n: number) => void; preview?: boolean }) {
  const panels = [...page.panels].sort((a, b) => a.panelNumber - b.panelNumber);
  const sizes = panels.length === 3 ? [1, 2] : panels.length >= 5 ? [2, panels.length - 2] : panels.length === 4 ? [2, 2] : panels.map(() => 1);
  let offset = 0;
  return <div dir={readingDirection} className="w-full min-w-0 bg-[#FFFDF7] border-2 border-[#252238] p-[2%] space-y-3" data-comic-page={page.pageNumber}>
    {sizes.map((count, row) => {
      const entries = panels.slice(offset, offset += count);
      return <div key={row} className="grid gap-3 items-start" style={{ gridTemplateColumns: `repeat(${count}, minmax(0,1fr))` }}>
        {entries.map(panel => <ArtworkPanel key={panel.id} panel={panel} readingDirection={readingDirection}
          selected={!preview && selectedPanelNumber === panel.panelNumber} onSelect={preview ? undefined : onSelectPanel} />)}
      </div>;
    })}
    <div className="text-center text-[10px] text-[#5F5B70]">Page {page.pageNumber}</div>
  </div>;
}

function ArtworkPanel({ panel, readingDirection, selected, onSelect }:
  { panel: ComicPanel; readingDirection: ReadingDirection; selected: boolean; onSelect?: (n: number) => void }) {
  return <div onClick={onSelect ? () => onSelect(panel.panelNumber) : undefined} className={`relative min-w-0 border-2 border-[#252238] bg-white ${selected ? 'ring-4 ring-[#FFD447]' : ''}`}
    style={{ containerType: 'inline-size' }} data-panel={panel.panelNumber}>
    {panel.imageUrl ? <img src={panel.imageUrl} alt={`Panel ${panel.panelNumber}: ${panel.sceneDescription}`}
      className="block w-full h-auto object-contain" /> : <div className="aspect-square flex items-center justify-center p-3 bg-[#F3EFE4]">{panelPlaceholder(panel.generationStatus)}</div>}
    <SpeechBubbleOverlay dialogue={panel.dialogue} captions={panel.captions} isRtl={readingDirection === 'rtl'} />
    {onSelect && <button aria-label={`Select panel ${panel.panelNumber}`} onClick={event => { event.stopPropagation(); onSelect(panel.panelNumber); }}
      className="absolute top-1 left-1 min-w-11 min-h-11 border border-[#252238] bg-[#FFFDF7] font-bold">#{panel.panelNumber}</button>}
  </div>;
}
