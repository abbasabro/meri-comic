import React, { useEffect, useRef, useState } from 'react';
import { ComicPage, ReadingDirection } from '../../types/comic';
import { ComicPageArtwork } from './ComicPageArtwork';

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


export const PageLayoutCanvas: React.FC<PageLayoutCanvasProps> = ({ page, readingDirection, selectedPanelNumber, onSelectPanel, isZoomToFit, onToggleZoom, isReadingPreview, onToggleReadingPreview }) => {
  const [fullScreen, setFullScreen] = useState(false);
  const [fitWidth, setFitWidth] = useState<number>();
  const viewport = useRef<HTMLDivElement>(null);
  const surface = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') setFullScreen(false); };
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  }, []);
  useEffect(() => { if (viewport.current) viewport.current.scrollTop = 0; }, [page.id, fullScreen]);
  useEffect(() => {
    const measure = () => {
      const view = viewport.current, pageElement = surface.current;
      if (!view || !pageElement || !pageElement.offsetWidth) return;
      const availableWidth = Math.max(1, view.clientWidth - 32);
      const availableHeight = Math.max(1, view.clientHeight - 32);
      const ratio = pageElement.scrollHeight / pageElement.offsetWidth;
      const next = Math.floor(Math.min(availableWidth, availableHeight / Math.max(ratio, .1)));
      setFitWidth(previous => previous === next ? previous : next);
    };
    const observer = new ResizeObserver(measure);
    if (viewport.current) observer.observe(viewport.current);
    if (surface.current) observer.observe(surface.current);
    measure();
    return () => observer.disconnect();
  }, [fullScreen, page.id]);
  const fit = isZoomToFit;
  return <div className={`${fullScreen ? 'fixed inset-0 z-50' : 'flex-1 min-w-0 h-full'} flex flex-col bg-[#F3EFE4] min-h-0`}>
    <div className="flex flex-wrap items-center gap-2 px-3 py-2 border-b-2 border-[#252238] bg-white shrink-0">
      <span className="font-bold">Page {page.pageNumber} Canvas</span>
      <button className="min-h-11 border-2 border-[#252238] px-2" onClick={onToggleReadingPreview}>{isReadingPreview ? 'Exit Preview' : 'Reading Preview'}</button>
      <button className="min-h-11 border-2 border-[#252238] px-2" onClick={onToggleZoom}>{fit ? 'Actual width' : 'Fit page'}</button>
      <button className="min-h-11 border-2 border-[#252238] px-2" onClick={() => { setFullScreen(value => !value); if (!fullScreen && !isZoomToFit) onToggleZoom(); }}>{fullScreen ? 'Exit full screen' : 'Full screen'}</button>
    </div>
    <div ref={viewport} className="flex-1 min-h-0 overflow-auto p-4">
      <div ref={surface} className="mx-auto w-full max-w-3xl" style={fit && fitWidth ? { width: fitWidth, maxWidth: '100%' } : undefined}>
        <ComicPageArtwork page={page} readingDirection={readingDirection} selectedPanelNumber={selectedPanelNumber}
          onSelectPanel={onSelectPanel} preview={isReadingPreview || fullScreen} />
      </div>
    </div>
  </div>;
};
