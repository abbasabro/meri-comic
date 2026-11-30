/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import {
  RotateCcw,
  Plus,
  Trash2,
  MessageSquare,
  FileText,
  Sparkles,
  Users,
  AlertCircle,
  Loader2,
  Save,
  Check
} from 'lucide-react';
import {
  Character,
  ComicPanel,
  DialogueBubble,
  NarrationCaption
} from '../../types/comic';
import { InkButton } from '../common/InkButton';
import { Badge } from '../common/Badge';

interface PanelInspectorProps {
  panel: ComicPanel;
  characters: Character[];
  availableCredits: number | null;
  onUpdateSceneDescription: (desc: string) => void;
  onAddDialogue: (dialogue: DialogueBubble) => void;
  onUpdateDialogue: (dialogueId: string, updates: Partial<DialogueBubble>) => void;
  onDeleteDialogue: (dialogueId: string) => void;
  onAddCaption: (caption: NarrationCaption) => void;
  onUpdateCaption: (captionId: string, text: string) => void;
  onDeleteCaption: (captionId: string) => void;
  onRegeneratePanel: (promptOverride?: string) => Promise<void>;
  isRegenerating: boolean;
}

export const PanelInspector: React.FC<PanelInspectorProps> = ({
  panel,
  characters,
  availableCredits,
  onUpdateSceneDescription,
  onAddDialogue,
  onUpdateDialogue,
  onDeleteDialogue,
  onAddCaption,
  onUpdateCaption,
  onDeleteCaption,
  onRegeneratePanel,
  isRegenerating,
}) => {
  const [isEditingPrompt, setIsEditingPrompt] = useState(false);
  const [scenePromptInput, setScenePromptInput] = useState(panel.sceneDescription);
  const [showRegenConfirm, setShowRegenConfirm] = useState(false);
  const [regenPromptOverride, setRegenPromptOverride] = useState('');

  const REGEN_COST = 2;
  const actionLabel = panel.imageUrl ? 'Regenerate Panel' : panel.generationStatus === 'failed' ? 'Retry Panel' : 'Generate Missing Panel';
  const hasCreditsForRegen = availableCredits != null && availableCredits >= REGEN_COST;

  const handleSaveSceneDesc = () => {
    onUpdateSceneDescription(scenePromptInput);
    setIsEditingPrompt(false);
  };

  const handleAddNewDialogue = () => {
    const speaker = characters[0]?.name || 'Character';
    const newBubble: DialogueBubble = {
      id: `dial_${Date.now()}`,
      characterId: characters[0]?.id,
      speakerName: speaker,
      text: 'New speech bubble text...',
      type: 'speech',
      x: 35,
      y: 30,
      tailDirection: 'bottom-left',
    };
    onAddDialogue(newBubble);
  };

  const handleAddNewCaption = () => {
    const newCap: NarrationCaption = {
      id: `cap_${Date.now()}`,
      text: 'Meanwhile in the corridors...',
      position: 'top-left',
    };
    onAddCaption(newCap);
  };

  const handleExecuteRegenerate = async () => {
    setShowRegenConfirm(false);
    await onRegeneratePanel(regenPromptOverride.trim() || undefined);
    setRegenPromptOverride('');
  };

  return (
    <div className="w-80 lg:w-96 bg-[#FFFFFF] border-l-2 border-[#252238] flex flex-col h-full overflow-y-auto select-none shrink-0">
      {/* Header */}
      <div className="p-4 border-b-2 border-[#252238] bg-[#F3EFE4] flex items-center justify-between">
        <div>
          <span className="text-[10px] font-black uppercase tracking-wider text-[#5F5B70]">
            Panel Inspector
          </span>
          <h3 className="text-base font-black text-[#252238]">
            Panel #{panel.panelNumber} Properties
          </h3>
        </div>
        <Badge status={panel.generationStatus} variant="outline" />
      </div>

      <div className="p-4 space-y-6 flex-1">
        {/* Scene Description Block */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="text-xs font-black uppercase tracking-wider text-[#252238] flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5" /> Scene Description
            </label>
            {!isEditingPrompt && (
              <button
                onClick={() => {
                  setScenePromptInput(panel.sceneDescription);
                  setIsEditingPrompt(true);
                }}
                className="text-[11px] font-bold text-[#252238] hover:underline"
              >
                Edit
              </button>
            )}
          </div>

          {isEditingPrompt ? (
            <div className="space-y-2">
              <textarea
                value={scenePromptInput}
                onChange={(e) => setScenePromptInput(e.target.value)}
                rows={3}
                className="w-full p-2 bg-[#FFFDF7] border-2 border-[#252238] rounded text-xs leading-relaxed text-[#252238]"
              />
              <div className="flex justify-end gap-2">
                <InkButton size="sm" variant="outline" onClick={() => setIsEditingPrompt(false)}>
                  Cancel
                </InkButton>
                <InkButton size="sm" variant="secondary" onClick={handleSaveSceneDesc}>
                  Save Scene
                </InkButton>
              </div>
            </div>
          ) : (
            <p className="p-3 bg-[#FFFDF7] border-2 border-[#252238] rounded text-xs text-[#252238] leading-relaxed">
              {panel.sceneDescription}
            </p>
          )}
        </div>

        {/* Characters In Scene */}
        <div className="space-y-2">
          <span className="text-xs font-black uppercase tracking-wider text-[#252238] flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5" /> Characters Present
          </span>
          <div className="flex flex-wrap gap-1.5">
            {characters.length === 0 ? (
              <span className="text-xs text-[#5F5B70]">No characters mapped</span>
            ) : (
              characters.map((char) => {
                const isPresent = panel.characterIds?.includes(char.id) || true;
                return (
                  <span
                    key={char.id}
                    className={`px-2 py-0.5 text-xs font-bold border border-[#252238] rounded ${
                      isPresent ? 'bg-[#FFD447] text-[#252238]' : 'bg-[#F3EFE4] text-[#5F5B70]'
                    }`}
                  >
                    {char.name} ({char.role})
                  </span>
                );
              })
            )}
          </div>
        </div>

        {/* Dialogue & Speech Bubbles */}
        <div className="space-y-3 pt-2 border-t-2 border-[#F3EFE4]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black uppercase tracking-wider text-[#252238] flex items-center gap-1.5">
              <MessageSquare className="w-3.5 h-3.5" /> Dialogue Overlays ({panel.dialogue.length})
            </span>
            <button
              onClick={handleAddNewDialogue}
              className="text-xs font-bold text-[#252238] hover:underline flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" /> Add Bubble
            </button>
          </div>

          <div className="space-y-2.5">
            {panel.dialogue.length === 0 ? (
              <p className="text-xs text-[#5F5B70] italic">No speech bubbles in this panel.</p>
            ) : (
              panel.dialogue.map((bubble) => (
                <div
                  key={bubble.id}
                  className="p-3 bg-[#FFFDF7] border-2 border-[#252238] rounded space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <input
                      type="text"
                      value={bubble.speakerName}
                      onChange={(e) => onUpdateDialogue(bubble.id, { speakerName: e.target.value })}
                      placeholder="Speaker"
                      className="px-2 py-0.5 bg-[#FFFFFF] border border-[#252238] rounded text-xs font-bold text-[#252238] w-28"
                    />

                    <select
                      value={bubble.type}
                      onChange={(e) => onUpdateDialogue(bubble.id, { type: e.target.value as any })}
                      className="px-1.5 py-0.5 bg-[#FFFFFF] border border-[#252238] rounded text-[11px] font-bold text-[#252238]"
                    >
                      <option value="speech">Speech</option>
                      <option value="thought">Thought</option>
                      <option value="shout">Shout</option>
                      <option value="whisper">Whisper</option>
                    </select>

                    <button
                      onClick={() => onDeleteDialogue(bubble.id)}
                      className="p-1 text-[#5F5B70] hover:text-[#252238]"
                      aria-label="Delete speech bubble"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <textarea
                    rows={2}
                    value={bubble.text}
                    dir="auto"
                    onChange={(e) => onUpdateDialogue(bubble.id, { text: e.target.value })}
                    className={`comic-lettering w-full p-2 bg-[#FFFFFF] border border-[#252238] rounded text-xs text-[#252238] font-bold ${/[\u0600-\u06FF]/.test(bubble.text) ? 'font-urdu' : ''}`}
                  />

                  {/* Position coordinates sliders */}
                  <div className="grid grid-cols-2 gap-2 text-[10px] text-[#5F5B70]">
                    <div>
                      <span>X Pos: {bubble.x}%</span>
                      <input
                        type="range"
                        min="10"
                        max="90"
                        value={bubble.x}
                        onChange={(e) => onUpdateDialogue(bubble.id, { x: Number(e.target.value) })}
                        className="w-full accent-[#252238]"
                      />
                    </div>
                    <div>
                      <span>Y Pos: {bubble.y}%</span>
                      <input
                        type="range"
                        min="10"
                        max="90"
                        value={bubble.y}
                        onChange={(e) => onUpdateDialogue(bubble.id, { y: Number(e.target.value) })}
                        className="w-full accent-[#252238]"
                      />
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Narration Captions */}
        <div className="space-y-3 pt-2 border-t-2 border-[#F3EFE4]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black uppercase tracking-wider text-[#252238]">
              Narration Captions ({panel.captions.length})
            </span>
            <button
              onClick={handleAddNewCaption}
              className="text-xs font-bold text-[#252238] hover:underline flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" /> Add Caption
            </button>
          </div>

          <div className="space-y-2">
            {panel.captions.map((cap) => (
              <div
                key={cap.id}
                className="p-2.5 bg-[#FFFDF7] border-2 border-[#252238] rounded flex items-center gap-2"
              >
                <input
                  type="text"
                  value={cap.text}
                  dir="auto"
                  onChange={(e) => onUpdateCaption(cap.id, e.target.value)}
                  className={`comic-lettering min-w-0 flex-1 px-2 py-1 bg-[#FFFFFF] border border-[#252238] rounded text-xs font-medium text-[#252238] ${/[\u0600-\u06FF]/.test(cap.text) ? 'font-urdu' : ''}`}
                />
                <button
                  onClick={() => onDeleteCaption(cap.id)}
                  className="p-1 text-[#5F5B70] hover:text-[#252238]"
                  aria-label="Delete caption"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Single Panel Regenerate Button (Shows credit cost first, never whole comic!) */}
        <div className="pt-4 border-t-2 border-[#252238] space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black uppercase tracking-wider text-[#252238]">
              Panel Inking Engine
            </span>
            <span className="text-[11px] font-bold text-[#5F5B70]">
              Cost: {REGEN_COST} Credits
            </span>
          </div>

          <p className="text-[11px] text-[#5F5B70] leading-relaxed">
            Regenerating only this single panel reuses story context, character descriptions, and art style.
          </p>

          {showRegenConfirm ? (
            <div className="p-3 bg-[#FFFDF7] border-2 border-[#252238] rounded space-y-3">
              <div className="text-xs font-bold text-[#252238]">
                Confirm {actionLabel} ({REGEN_COST} Credits)
              </div>
              <input
                type="text"
                value={regenPromptOverride}
                onChange={(e) => setRegenPromptOverride(e.target.value)}
                placeholder="Optional director notes (e.g. dramatic low-angle)"
                className="w-full px-2 py-1 bg-[#FFFFFF] border border-[#252238] rounded text-xs text-[#252238]"
              />
              <div className="flex gap-2">
                <InkButton
                  size="sm"
                  variant="outline"
                  className="flex-1"
                  onClick={() => setShowRegenConfirm(false)}
                >
                  Cancel
                </InkButton>
                <InkButton
                  size="sm"
                  variant="primary"
                  className="flex-1"
                  icon={isRegenerating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                  onClick={handleExecuteRegenerate}
                  disabled={isRegenerating || !hasCreditsForRegen}
                >
                  Confirm (-2cr)
                </InkButton>
              </div>
            </div>
          ) : (
            <InkButton
              variant="secondary"
              size="sm"
              className="w-full"
              icon={isRegenerating ? <Loader2 className="w-4 h-4 animate-spin" /> : <RotateCcw className="w-4 h-4" />}
              onClick={() => setShowRegenConfirm(true)}
              disabled={isRegenerating || !hasCreditsForRegen}
            >
              {isRegenerating ? 'Inking Panel…' : `${actionLabel} (${REGEN_COST} Cr)`}
            </InkButton>
          )}

          {!hasCreditsForRegen && (
            <div className="text-[11px] font-bold text-[#252238] flex items-center gap-1">
              <AlertCircle className="w-3.5 h-3.5" /> Credit balance unavailable or insufficient to regenerate.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
