import React, { useLayoutEffect, useRef, useState } from 'react';
import { DialogueBubble, NarrationCaption } from '../../types/comic';

/** Percent coordinates remain persisted as-is; clamping is display-only. */
export function normalizedCoordinate(value: unknown, fallback = 50): number {
  if (value == null || value === '') return fallback;
  const number = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(number) ? Math.max(0, Math.min(100, number)) : fallback;
}
export function boundedCenter(value: number, extent: number, parent: number): number {
  const half = parent > 0 ? Math.min(50, 50 * extent / parent + 2) : 25;
  return Math.max(half, Math.min(100 - half, normalizedCoordinate(value)));
}
function PositionedBubble({ bubble, onSelect, selected }: { bubble: DialogueBubble; onSelect?: (id: string) => void; selected: boolean }) {
  const element = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState({ x: boundedCenter(bubble.x, 0, 0), y: boundedCenter(bubble.y, 0, 0) });
  useLayoutEffect(() => {
    const node = element.current, parent = node?.parentElement;
    if (!node || !parent) return;
    const measure = () => {
      const next = { x: boundedCenter(bubble.x, node.offsetWidth, parent.clientWidth), y: boundedCenter(bubble.y, node.offsetHeight, parent.clientHeight) };
      setPosition(previous => previous.x === next.x && previous.y === next.y ? previous : next);
    };
    const observer = new ResizeObserver(measure); observer.observe(node); observer.observe(parent); measure();
    return () => observer.disconnect();
  }, [bubble.x, bubble.y, bubble.text]);
  const urdu = /[\u0600-\u06FF]/.test(bubble.text);
  return <div ref={element} tabIndex={0} style={{ left: `${position.x}%`, top: `${position.y}%`, maxHeight: '96%', fontSize: 'clamp(1px, 2.5cqw, 16px)', padding: '1.5cqw' }}
    className={`absolute w-max max-w-[70%] overflow-auto -translate-x-1/2 -translate-y-1/2 pointer-events-auto z-20 border-2 border-[#252238] bg-white rounded-xl break-words ${selected ? 'ring-2 ring-[#FFD447]' : ''} ${bubble.type === 'thought' ? 'border-dashed' : ''}`}
    onClick={event => { event.stopPropagation(); onSelect?.(bubble.id); }} dir="auto">
    {bubble.speakerName && <div dir="auto" className="font-black" style={{ fontSize: '.75em' }}><bdi>{bubble.speakerName}</bdi></div>}
    <div dir="auto" className={`comic-lettering font-bold whitespace-pre-wrap ${urdu ? 'font-urdu' : 'leading-snug'} ${bubble.type === 'shout' ? 'uppercase font-black' : ''}`}>{bubble.text}</div>
  </div>;
}
export const SpeechBubbleOverlay: React.FC<{ dialogue: DialogueBubble[]; captions: NarrationCaption[]; isRtl?: boolean; onSelectBubble?: (id: string) => void; selectedBubbleId?: string | null }> = ({ dialogue, captions, isRtl, onSelectBubble, selectedBubbleId }) =>
  <div className="absolute inset-0 pointer-events-none" dir={isRtl ? 'rtl' : 'ltr'}>
    {captions.map(cap => <div key={cap.id} tabIndex={0} dir="auto"
      className={`comic-lettering absolute pointer-events-auto max-w-[80%] max-h-[45%] overflow-auto border-2 border-[#252238] bg-[#FFD447] font-bold break-words whitespace-pre-wrap z-10 ${/[\u0600-\u06FF]/.test(cap.text) ? 'font-urdu' : ''}`}
      style={{ fontSize: 'clamp(1px, 2.3cqw, 15px)', padding: '1cqw',
        [cap.position.startsWith('bottom') ? 'bottom' : 'top']: '2%', [cap.position.endsWith('right') ? 'right' : 'left']: '2%' }}>{cap.text}</div>)}
    {dialogue.map(bubble => <PositionedBubble key={bubble.id} bubble={bubble} onSelect={onSelectBubble} selected={selectedBubbleId === bubble.id} />)}
  </div>;
