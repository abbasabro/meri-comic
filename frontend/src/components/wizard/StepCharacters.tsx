/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import {
  Plus,
  Trash2,
  Upload,
  UserCheck,
  Sparkles,
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  ImageIcon
} from 'lucide-react';
import { Character, CharacterRole } from '../../types/comic';
import { InkButton } from '../common/InkButton';
import { comicService } from '../../services/comicService';

interface StepCharactersProps {
  characters: Character[];
  onChangeCharacters: (chars: Character[]) => void;
  onNext: () => void;
  onPrev: () => void;
}

export const StepCharacters: React.FC<StepCharactersProps> = ({
  characters,
  onChangeCharacters,
  onNext,
  onPrev,
}) => {
  const [activeCharIndex, setActiveCharIndex] = useState<number>(0);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);

  const activeChar = characters[activeCharIndex] || null;

  const handleAddCharacter = () => {
    if (characters.length >= 6) return;
    const newChar: Character = {
      id: `char_${Date.now()}`,
      name: `Character ${characters.length + 1}`,
      role: characters.length === 0 ? 'protagonist' : 'supporting',
      appearance: 'Tall silhouette, expressive facial features',
      hair: 'Dark straight hair',
      eyes: 'Brown',
      clothing: 'Everyday casual wear',
      distinctiveFeatures: '',
      personality: 'Determined and observant',
      abilities: '',
      referenceImageIds: [],
    };
    const nextList = [...characters, newChar];
    onChangeCharacters(nextList);
    setActiveCharIndex(nextList.length - 1);
  };

  const handleRemoveCharacter = (idx: number) => {
    const nextList = characters.filter((_, i) => i !== idx);
    onChangeCharacters(nextList);
    setActiveCharIndex(Math.max(0, idx - 1));
  };

  const handleUpdateActiveField = (field: keyof Character, value: any) => {
    if (activeCharIndex < 0 || activeCharIndex >= characters.length) return;
    const updated = [...characters];
    updated[activeCharIndex] = {
      ...updated[activeCharIndex],
      [field]: value,
    };
    onChangeCharacters(updated);
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadError(null);
    setIsUploading(true);
    try {
      const res = await comicService.uploadReferenceImage(file);
      handleUpdateActiveField('referenceImageIds', [res.previewUrl]);
    } catch (err: any) {
      setUploadError(err.message || 'Reference preview failed. Use PNG < 4MB; it uploads when the draft is saved.');
    } finally {
      setIsUploading(false);
    }
  };

  const handleProposeDesign = () => {
    if (!activeChar) return;
    // Suggest rich visual comic details
    const proposed = {
      hair: 'Messy raven curls with a streak of silver',
      eyes: 'Intense hazel with dark rings',
      clothing: 'Weathered trenchcoat over brass-buttoned vest',
      distinctiveFeatures: 'Faint claw scar across the left jaw',
      personality: 'Cautious scholar prone to impulsive curiosity',
      abilities: 'Translates forgotten glyphs; fast reflexes in tight spaces',
    };
    const updated = [...characters];
    updated[activeCharIndex] = {
      ...updated[activeCharIndex],
      ...proposed,
    };
    onChangeCharacters(updated);
  };

  return (
    <div className="space-y-8 max-w-5xl mx-auto">
      {/* Top Banner */}
      <div className="bg-[#FFFFFF] border-2 border-[#252238] rounded p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="text-base font-extrabold text-[#252238]">
            Character Profiles ({characters.length}/6)
          </h3>
          <p className="text-xs text-[#5F5B70] mt-0.5 max-w-[65ch]">
            Define appearance, wardrobe and visual anchors. Reference images are optional; AI builds consistency from text prompts.
          </p>
        </div>

        <InkButton
          variant="primary"
          size="sm"
          icon={<Plus className="w-4 h-4" />}
          onClick={handleAddCharacter}
          disabled={characters.length >= 6}
        >
          Add Character
        </InkButton>
      </div>

      {characters.length === 0 ? (
        <div className="p-12 text-center bg-[#FFFFFF] border-2 border-[#252238] rounded">
          <p className="text-sm font-bold text-[#252238] mb-3">No characters added yet</p>
          <p className="text-xs text-[#5F5B70] max-w-[50ch] mx-auto mb-6">
            You can generate a comic without named characters, or add up to six for visual consistency.
          </p>
          <InkButton variant="primary" size="md" onClick={handleAddCharacter}>
            Add Protagonist
          </InkButton>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Character Selector Pills (4 cols) */}
          <div className="lg:col-span-4 space-y-2">
            <span className="text-xs font-black uppercase tracking-wider text-[#5F5B70]">
              Cast List
            </span>
            <div className="space-y-2">
              {characters.map((char, idx) => {
                const isSelected = activeCharIndex === idx;
                return (
                  <div
                    key={char.id}
                    onClick={() => setActiveCharIndex(idx)}
                    className={`p-3 border-2 border-[#252238] rounded flex items-center justify-between cursor-pointer transition-transform ${
                      isSelected
                        ? 'bg-[#FFD447] shadow-[2px_2px_0px_#252238]'
                        : 'bg-[#FFFFFF] hover:bg-[#F3EFE4]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded bg-[#252238] text-[#FFFDF7] font-black text-xs flex items-center justify-center shrink-0 border border-[#252238]">
                        {char.name ? char.name.slice(0, 2).toUpperCase() : 'C'}
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-black text-[#252238] truncate">
                          {char.name || 'Unnamed'}
                        </div>
                        <div className="text-[10px] uppercase font-bold text-[#5F5B70]">
                          {char.role}
                        </div>
                      </div>
                    </div>

                    {characters.length > 1 && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleRemoveCharacter(idx);
                        }}
                        aria-label="Remove character"
                        className="p-1.5 text-[#5F5B70] hover:text-[#252238] border border-transparent hover:border-[#252238] rounded"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Active Character Form (8 cols) */}
          {activeChar && (
            <div className="lg:col-span-8 bg-[#FFFFFF] border-2 border-[#252238] shadow-[4px_4px_0px_#252238] rounded p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b-2 border-[#F3EFE4]">
                <div>
                  <h4 className="text-sm font-black uppercase tracking-wider text-[#252238]">
                    Editing {activeChar.name}
                  </h4>
                  <span className="text-[11px] text-[#5F5B70]">
                    Visual Token Consistency Model
                  </span>
                </div>

                <InkButton
                  variant="secondary"
                  size="sm"
                  icon={<Sparkles className="w-3.5 h-3.5" />}
                  onClick={handleProposeDesign}
                >
                  Propose Character Design (MOCK)
                </InkButton>
              </div>

              {/* Name & Role */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-black uppercase tracking-wider text-[#252238] mb-1">
                    Name
                  </label>
                  <input
                    type="text"
                    value={activeChar.name}
                    onChange={(e) => handleUpdateActiveField('name', e.target.value)}
                    className="w-full px-3 py-2 bg-[#FFFDF7] border-2 border-[#252238] rounded text-xs font-bold text-[#252238]"
                    placeholder="e.g. Zain Malik"
                  />
                </div>

                <div>
                  <label className="block text-xs font-black uppercase tracking-wider text-[#252238] mb-1">
                    Dramatic Role
                  </label>
                  <select
                    value={activeChar.role}
                    onChange={(e) => handleUpdateActiveField('role', e.target.value as CharacterRole)}
                    className="w-full px-3 py-2 bg-[#FFFDF7] border-2 border-[#252238] rounded text-xs font-bold text-[#252238]"
                  >
                    <option value="protagonist">Protagonist (Hero / Lead)</option>
                    <option value="antagonist">Antagonist (Villain / Rival)</option>
                    <option value="supporting">Supporting / Companion</option>
                  </select>
                </div>
              </div>

              {/* Core Appearance */}
              <div>
                <label className="block text-xs font-black uppercase tracking-wider text-[#252238] mb-1">
                  Overall Appearance & Build
                </label>
                <textarea
                  rows={2}
                  value={activeChar.appearance}
                  onChange={(e) => handleUpdateActiveField('appearance', e.target.value)}
                  className="w-full px-3 py-2 bg-[#FFFDF7] border-2 border-[#252238] rounded text-xs leading-relaxed text-[#252238]"
                  placeholder="e.g. Tall, lean build, sharp jawline, intense focused gaze"
                />
              </div>

              {/* Detail Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-black uppercase tracking-wider text-[#252238] mb-1">
                    Hair Style & Color
                  </label>
                  <input
                    type="text"
                    value={activeChar.hair || ''}
                    onChange={(e) => handleUpdateActiveField('hair', e.target.value)}
                    className="w-full px-3 py-1.5 bg-[#FFFDF7] border-2 border-[#252238] rounded text-xs text-[#252238]"
                    placeholder="e.g. Disheveled jet black hair"
                  />
                </div>

                <div>
                  <label className="block text-xs font-black uppercase tracking-wider text-[#252238] mb-1">
                    Eyes
                  </label>
                  <input
                    type="text"
                    value={activeChar.eyes || ''}
                    onChange={(e) => handleUpdateActiveField('eyes', e.target.value)}
                    className="w-full px-3 py-1.5 bg-[#FFFDF7] border-2 border-[#252238] rounded text-xs text-[#252238]"
                    placeholder="e.g. Dark brown, alert"
                  />
                </div>

                <div>
                  <label className="block text-xs font-black uppercase tracking-wider text-[#252238] mb-1">
                    Wardrobe / Clothing
                  </label>
                  <input
                    type="text"
                    value={activeChar.clothing || ''}
                    onChange={(e) => handleUpdateActiveField('clothing', e.target.value)}
                    className="w-full px-3 py-1.5 bg-[#FFFDF7] border-2 border-[#252238] rounded text-xs text-[#252238]"
                    placeholder="e.g. Field khaki jacket over dark hoodie"
                  />
                </div>

                <div>
                  <label className="block text-xs font-black uppercase tracking-wider text-[#252238] mb-1">
                    Distinctive Features
                  </label>
                  <input
                    type="text"
                    value={activeChar.distinctiveFeatures || ''}
                    onChange={(e) => handleUpdateActiveField('distinctiveFeatures', e.target.value)}
                    className="w-full px-3 py-1.5 bg-[#FFFDF7] border-2 border-[#252238] rounded text-xs text-[#252238]"
                    placeholder="e.g. Antique wrist compass, cracked ring"
                  />
                </div>
              </div>

              {/* Reference Image Upload (Optional) */}
              <div className="pt-2 border-t-2 border-[#F3EFE4]">
                <label className="block text-xs font-black uppercase tracking-wider text-[#252238] mb-1.5">
                  Optional Reference Image
                </label>
                <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
                  <div className="w-20 h-20 bg-[#F3EFE4] border-2 border-[#252238] rounded flex items-center justify-center shrink-0 overflow-hidden relative">
                    {activeChar.referenceImageIds?.[0] ? (
                      <img
                        src={activeChar.referenceImageIds[0]}
                        alt="Reference"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <ImageIcon className="w-8 h-8 text-[#5F5B70]" />
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <label className="cursor-pointer inline-flex items-center gap-2 px-3 py-1.5 text-xs font-bold border-2 border-[#252238] bg-[#FFFDF7] hover:bg-[#F3EFE4] rounded">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{isUploading ? 'Reading image…' : 'Choose PNG (<4MB; uploads on save)'}</span>
                      <input
                        type="file"
                        accept="image/png"
                        className="hidden"
                        onChange={handleImageUpload}
                        disabled={isUploading}
                      />
                    </label>
                    <p className="text-[11px] text-[#5F5B70]">
                      Continuing without images works seamlessly.
                    </p>
                  </div>
                </div>

                {uploadError && (
                  <div className="mt-2 text-xs font-bold text-[#252238] flex items-center gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5" />
                    <span>{uploadError}</span>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Nav */}
      <div className="flex items-center justify-between pt-6 border-t-2 border-[#252238]">
        <InkButton variant="secondary" size="md" icon={<ArrowLeft className="w-4 h-4" />} onClick={onPrev}>
          Back to Settings
        </InkButton>
        <InkButton variant="primary" size="md" icon={<ArrowRight className="w-4 h-4" />} onClick={onNext}>
          Continue to Review
        </InkButton>
      </div>
    </div>
  );
};
