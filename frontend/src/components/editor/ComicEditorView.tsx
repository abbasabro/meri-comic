/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import {
  ArrowLeft,
  Save,
  Plus,
  Trash2,
  Copy,
  Layers,
  Globe,
  Lock,
  Check,
  AlertTriangle,
  Loader2
} from 'lucide-react';
import {
  ComicProject,
  ComicPage,
  ComicPanel,
  User,
  ProjectVisibility
} from '../../types/comic';
import { comicService } from '../../services/comicService';
import { PageLayoutCanvas } from './PageLayoutCanvas';
import { PanelInspector } from './PanelInspector';
import { InkButton } from '../common/InkButton';
import { Badge } from '../common/Badge';
import { ConfirmDialog } from '../common/ConfirmDialog';

interface ComicEditorViewProps {
  projectId: string;
  user: User | null;
  onBackToDashboard: () => void;
  onOpenCredits: () => void;
}

export const ComicEditorView: React.FC<ComicEditorViewProps> = ({
  projectId,
  user,
  onBackToDashboard,
  onOpenCredits,
}) => {
  const [project, setProject] = useState<ComicProject | null>(null);
  const [loading, setLoading] = useState(true);
  const [activePageIndex, setActivePageIndex] = useState<number>(0);
  const [selectedPanelNumber, setSelectedPanelNumber] = useState<number>(1);
  const [saveStatus, setSaveStatus] = useState<'saving' | 'saved' | 'save_failed'>('saved');
  const [isZoomToFit, setIsZoomToFit] = useState(false);
  const [isReadingPreview, setIsReadingPreview] = useState(false);
  const [isRegenerating, setIsRegenerating] = useState(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [showExitConfirm, setShowExitConfirm] = useState(false);

  // Load project
  useEffect(() => {
    const fetch = async () => {
      setLoading(true);
      const p = await comicService.getProjectById(projectId);
      setProject(p);
      setLoading(false);
    };
    fetch();
  }, [projectId]);

  // Autosave trigger with debounce
  useEffect(() => {
    if (!hasUnsavedChanges || !project) return;
    setSaveStatus('saving');

    const timeout = setTimeout(async () => {
      try {
        await comicService.saveProject(project);
        setSaveStatus('saved');
        setHasUnsavedChanges(false);
      } catch {
        setSaveStatus('save_failed');
      }
    }, 1200);

    return () => clearTimeout(timeout);
  }, [project, hasUnsavedChanges]);

  if (loading || !project) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-12 bg-[#FFFDF7]">
        <Loader2 className="w-8 h-8 text-[#252238] animate-spin mb-3" />
        <span className="text-sm font-bold text-[#252238]">Loading Comic Workspace…</span>
      </div>
    );
  }

  if (project.pages.length === 0) {
    return (
      <div className="min-h-screen bg-[#FFFDF7] flex flex-col items-center justify-center p-8 text-center">
        <AlertTriangle className="w-10 h-10 text-[#252238] mb-4" />
        <h2 className="text-xl font-black text-[#252238]">Comic workspace is empty</h2>
        <p className="text-sm text-[#5F5B70] max-w-md mt-2">This saved comic has no pages yet. Return to the studio and add comic content before editing.</p>
        <InkButton className="mt-6" variant="secondary" onClick={onBackToDashboard}>Back to studio</InkButton>
      </div>
    );
  }

  const activePage = project.pages[activePageIndex] || project.pages[0];
  const activePanel = activePage?.panels.find(p => p.panelNumber === selectedPanelNumber) || activePage?.panels[0];

  // Mutators
  const updateProject = (newProject: ComicProject) => {
    setProject(newProject);
    setHasUnsavedChanges(true);
  };

  const handleUpdatePanel = (updatedPanel: ComicPanel) => {
    const newPages = project.pages.map((pg, pIdx) => {
      if (pIdx !== activePageIndex) return pg;
      return {
        ...pg,
        panels: pg.panels.map(pan => pan.id === updatedPanel.id ? updatedPanel : pan)
      };
    });
    updateProject({ ...project, pages: newPages });
  };

  const handleAddPage = () => {
    if (project.pages.length >= 5) return;
    const newPageNum = project.pages.length + 1;
    const newPage: ComicPage = {
      id: `page_${project.id}_${newPageNum}`,
      pageNumber: newPageNum,
      panels: [1, 2].map((num) => ({
        id: `panel_${project.id}_${newPageNum}_${num}`,
        panelNumber: num,
        sceneDescription: `New scene on page ${newPageNum}, panel ${num}`,
        characterIds: [],
        imageUrl: '',
        dialogue: [],
        captions: [],
        generationStatus: 'queued',
      }))
    };

    updateProject({
      ...project,
      pageCount: project.pages.length + 1,
      panelsPerPage: [...project.panelsPerPage, 2],
      pages: [...project.pages, newPage],
    });
    setActivePageIndex(project.pages.length);
    setSelectedPanelNumber(1);
  };

  const handleDeleteCurrentPage = () => {
    if (project.pages.length <= 1) return;
    const filtered = project.pages.filter((_, i) => i !== activePageIndex);
    // Renumber pages
    const renumbered = filtered.map((pg, i) => ({ ...pg, pageNumber: i + 1 }));
    updateProject({
      ...project,
      pageCount: renumbered.length,
      panelsPerPage: project.panelsPerPage.filter((_, i) => i !== activePageIndex),
      pages: renumbered,
    });
    setActivePageIndex(Math.max(0, activePageIndex - 1));
    setSelectedPanelNumber(1);
  };

  const handleRegeneratePanel = async (promptOverride?: string) => {
    if (!activePanel) return;
    setIsRegenerating(true);
    try {
      const result = await comicService.regeneratePanel(
        project.id,
        activePage.pageNumber,
        activePanel.panelNumber,
        promptOverride
      );
      handleUpdatePanel(result.panel);
    } catch (err: any) {
      alert(err.message || 'Regeneration failed');
    } finally {
      setIsRegenerating(false);
    }
  };

  const handleTogglePublish = async () => {
    const nextVis: ProjectVisibility = project.visibility === 'public' ? 'private' : 'public';
    const updated = await comicService.setProjectVisibility(project.id, nextVis);
    setProject(updated);
  };

  const handleBackAttempt = () => {
    if (hasUnsavedChanges) {
      setShowExitConfirm(true);
    } else {
      onBackToDashboard();
    }
  };

  return (
    <div className="flex flex-col h-screen bg-[#FFFDF7] overflow-hidden select-none">
      {/* Top Studio Bar */}
      <header className="px-4 py-2.5 bg-[#FFFFFF] border-b-2 border-[#252238] flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          <InkButton
            variant="outline"
            size="sm"
            icon={<ArrowLeft className="w-3.5 h-3.5" />}
            onClick={handleBackAttempt}
          >
            Studio
          </InkButton>

          <div className="h-6 w-0.5 bg-[#252238]/20" />

          <div>
            <h2 className="text-sm font-black text-[#252238] truncate max-w-xs sm:max-w-md">
              {project.title}
            </h2>
            <div className="flex items-center gap-2 text-[10px] text-[#5F5B70] font-semibold">
              <span>{project.genre} • {project.artStyle}</span>
              <span>•</span>
              <span>{project.readingDirection.toUpperCase()}</span>
            </div>
          </div>
        </div>

        {/* Center: Autosave Status with icon + text */}
        <div className="flex items-center gap-1.5 px-3 py-1 bg-[#FFFDF7] border border-[#252238] rounded">
          <Badge status={saveStatus} variant="recessed" />
        </div>

        {/* Right Actions */}
        <div className="flex items-center gap-2">
          <InkButton
            variant="secondary"
            size="sm"
            icon={project.visibility === 'public' ? <Lock className="w-3.5 h-3.5" /> : <Globe className="w-3.5 h-3.5" />}
            onClick={handleTogglePublish}
            disabled={project.visibility !== 'public' && project.generationStatus !== 'completed'}
            title={project.visibility !== 'public' && project.generationStatus !== 'completed' ? 'Only completed comics can be published' : undefined}
          >
            {project.visibility === 'public' ? 'Make Private' : 'Publish Comic'}
          </InkButton>

          <InkButton
            variant="primary"
            size="sm"
            icon={<Save className="w-3.5 h-3.5" />}
            onClick={async () => {
              setSaveStatus('saving');
              await comicService.saveProject(project);
              setSaveStatus('saved');
              setHasUnsavedChanges(false);
            }}
          >
            Save Draft
          </InkButton>
        </div>
      </header>

      {/* Main 3-Column Layout */}
      <div className="flex-1 flex overflow-hidden">
        {/* Left Column: Page Navigator (thumbnails, numbers, status) */}
        <aside
          className="w-48 lg:w-56 bg-[#FFFFFF] border-r-2 border-[#252238] flex flex-col shrink-0 overflow-y-auto"
          aria-label="Page Navigator"
        >
          <div className="p-3 border-b-2 border-[#252238] bg-[#F3EFE4] flex items-center justify-between">
            <span className="text-[10px] font-black uppercase tracking-wider text-[#252238]">
              Pages ({project.pages.length}/5)
            </span>
            <button
              onClick={handleAddPage}
              disabled={project.pages.length >= 5}
              className="p-1 border border-[#252238] rounded bg-[#FFFDF7] hover:bg-[#FFD447] disabled:opacity-40"
              title="Add Page"
            >
              <Plus className="w-3.5 h-3.5 text-[#252238]" />
            </button>
          </div>

          <div className="p-3 space-y-3 flex-1 overflow-y-auto">
            {project.pages.map((pg, idx) => {
              const isSelectedPage = activePageIndex === idx;
              return (
                <div
                  key={pg.id}
                  onClick={() => {
                    setActivePageIndex(idx);
                    setSelectedPanelNumber(1);
                  }}
                  className={`p-2.5 border-2 border-[#252238] rounded-xs cursor-pointer transition-transform ${
                    isSelectedPage
                      ? 'bg-[#FFD447] shadow-[2px_2px_0px_#252238]'
                      : 'bg-[#FFFDF7] hover:bg-[#F3EFE4]'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1 text-[11px] font-black text-[#252238]">
                    <span>Page {pg.pageNumber}</span>
                    <span className="text-[10px] text-[#5F5B70]">{pg.panels.length} panels</span>
                  </div>

                  {/* Thumbnail Plate */}
                  <div className="aspect-[3/4] bg-[#F3EFE4] border border-[#252238] rounded-xs overflow-hidden p-1 flex flex-col gap-0.5">
                    {pg.panels.slice(0, 3).map((pan) => (
                      <div
                        key={pan.id}
                        className="flex-1 bg-[#FFFFFF] border border-[#252238]/30 overflow-hidden"
                      >
                        {pan.imageUrl && (
                          <img src={pan.imageUrl} alt="" className="w-full h-full object-cover" />
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>

          {project.pages.length > 1 && (
            <div className="p-3 border-t-2 border-[#252238] bg-[#F3EFE4]">
              <button
                onClick={handleDeleteCurrentPage}
                className="w-full py-1 text-xs font-bold text-[#252238] hover:underline flex items-center justify-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" /> Delete Page {activePage.pageNumber}
              </button>
            </div>
          )}
        </aside>

        {/* Center Column: Comic Page Canvas (The focal point) */}
        <main className="flex-1 flex overflow-hidden">
          <PageLayoutCanvas
            page={activePage}
            readingDirection={project.readingDirection}
            selectedPanelNumber={selectedPanelNumber}
            onSelectPanel={(num) => setSelectedPanelNumber(num)}
            isZoomToFit={isZoomToFit}
            onToggleZoom={() => setIsZoomToFit(!isZoomToFit)}
            isReadingPreview={isReadingPreview}
            onToggleReadingPreview={() => setIsReadingPreview(!isReadingPreview)}
          />
        </main>

        {/* Right Column: Panel Inspector */}
        {!isReadingPreview && activePanel && (
          <PanelInspector
            panel={activePanel}
            characters={project.characters}
            availableCredits={user?.availableCredits || 0}
            onUpdateSceneDescription={(desc) => handleUpdatePanel({ ...activePanel, sceneDescription: desc })}
            onAddDialogue={(bubble) => handleUpdatePanel({ ...activePanel, dialogue: [...activePanel.dialogue, bubble] })}
            onUpdateDialogue={(id, updates) => {
              const updated = activePanel.dialogue.map(d => d.id === id ? { ...d, ...updates } : d);
              handleUpdatePanel({ ...activePanel, dialogue: updated });
            }}
            onDeleteDialogue={(id) => {
              const updated = activePanel.dialogue.filter(d => d.id !== id);
              handleUpdatePanel({ ...activePanel, dialogue: updated });
            }}
            onAddCaption={(cap) => handleUpdatePanel({ ...activePanel, captions: [...activePanel.captions, cap] })}
            onUpdateCaption={(id, text) => {
              const updated = activePanel.captions.map(c => c.id === id ? { ...c, text } : c);
              handleUpdatePanel({ ...activePanel, captions: updated });
            }}
            onDeleteCaption={(id) => {
              const updated = activePanel.captions.filter(c => c.id !== id);
              handleUpdatePanel({ ...activePanel, captions: updated });
            }}
            onRegeneratePanel={handleRegeneratePanel}
            isRegenerating={isRegenerating}
          />
        )}
      </div>

      {/* Discard Changes Warning Dialog */}
      <ConfirmDialog
        isOpen={showExitConfirm}
        title="Discard Unsaved Changes?"
        message="You have unsaved changes in your active comic page. Do you want to return to the dashboard without saving?"
        confirmLabel="Leave Studio"
        cancelLabel="Stay & Save"
        onConfirm={() => {
          setShowExitConfirm(false);
          onBackToDashboard();
        }}
        onCancel={() => setShowExitConfirm(false)}
      />
    </div>
  );
};
