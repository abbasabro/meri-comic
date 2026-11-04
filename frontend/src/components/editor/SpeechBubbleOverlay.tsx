/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { DialogueBubble, NarrationCaption } from '../../types/comic';

interface SpeechBubbleOverlayProps {
  dialogue: DialogueBubble[];
  captions: NarrationCaption[];
  isRtl?: boolean;
  onSelectBubble?: (bubbleId: string) => void;
  selectedBubbleId?: string | null;
}

export const SpeechBubbleOverlay: React.FC<SpeechBubbleOverlayProps> = ({
  dialogue,
  captions,
  isRtl = false,
  onSelectBubble,
  selectedBubbleId,
}) => {
  return (
    <div className="absolute inset-0 pointer-events-none overflow-hidden select-none">
      {/* Narration Captions */}
      {captions.map((cap) => {
        const posClass = {
          'top-left': 'top-2 left-2',
          'top-right': 'top-2 right-2',
          'bottom-left': 'bottom-2 left-2',
          'bottom-right': 'bottom-2 right-2',
        }[cap.position] || 'top-2 left-2';

        return (
          <div
            key={cap.id}
            className={`absolute ${posClass} pointer-events-auto max-w-[80%] z-10`}
          >
            <div className="narration-box px-2.5 py-1 text-[11px] font-bold text-[#252238] shadow-sm leading-tight">
              {cap.text}
            </div>
          </div>
        );
      })}

      {/* Speech & Thought Bubbles */}
      {dialogue.map((bubble) => {
        const isSelected = selectedBubbleId === bubble.id;
        const isUrdu = isRtl || /[\u0600-\u06FF]/.test(bubble.text);

        return (
          <div
            key={bubble.id}
            style={{
              left: `${bubble.x}%`,
              top: `${bubble.y}%`,
            }}
            onClick={(e) => {
              e.stopPropagation();
              if (onSelectBubble) onSelectBubble(bubble.id);
            }}
            className={`absolute pointer-events-auto transform -translate-x-1/2 -translate-y-1/2 cursor-pointer z-20 max-w-[75%] sm:max-w-[65%]`}
          >
            <div
              className={`speech-bubble speech-bubble-bottom-pointer p-2.5 transition-transform ${
                isSelected
                  ? 'ring-2 ring-[#FFD447] ring-offset-2 scale-105'
                  : 'hover:scale-[1.02]'
              } ${bubble.type === 'thought' ? 'rounded-xl border-dashed' : ''} ${
                bubble.type === 'shout' ? 'border-[3px] bg-[#FFFDF7]' : ''
              }`}
            >
              {/* Speaker Name Tag */}
              {bubble.speakerName && (
                <div className="text-[9px] uppercase font-black tracking-wider text-[#5F5B70] mb-0.5 leading-none">
                  {bubble.speakerName}
                </div>
              )}

              {/* Bubble Text */}
              <div
                dir={isUrdu ? 'rtl' : 'ltr'}
                className={`text-xs text-[#252238] font-bold leading-snug break-words ${
                  isUrdu ? 'font-urdu text-sm' : ''
                } ${bubble.type === 'shout' ? 'font-black uppercase tracking-wide' : ''} ${
                  bubble.type === 'whisper' ? 'font-medium text-[#5F5B70]' : ''
                }`}
              >
                {bubble.text}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
};
