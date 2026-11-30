/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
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
import { comicService, mergePersistedIds, PanelRegenerationError } from '../../services/comicService';
import { generationApi } from '../../services/generationApi';
import { GenerationProgressView } from '../generation/GenerationProgressView';
import { ComicPageArtwork } from './ComicPageArtwork';
import { creditService } from '../../services/creditService';
import { PageLayoutCanvas } from './PageLayoutCanvas';
import { PanelInspector } from './PanelInspector';
import { InkButton } from '../common/InkButton';
import { Badge } from '../common/Badge';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { hasCompleteArtwork, pageState } from '../../services/generationState';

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
  const [isZoomToFit, setIsZoomToFit] = useState(true);
  const [isReadingPreview, setIsReadingPreview] = useState(false);
  const [isRegenerating, setIsRegenerating] = useState(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [showExitConfirm, setShowExitConfirm] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [generationJob, setGenerationJob] = useState<string | null>(null);
  const [generationError, setGenerationError] = useState<string | null>(null);
  const [reloadingPanel, setReloadingPanel] = useState(false);
  const saving = useRef(false);
  const regenerating = useRef(false);
  const latestProject = useRef(project);
  latestProject.current = project;

  // Load project
  useEffect(() => {
    let disposed = false;
    setLoadError(null); setGenerationJob(null);
    const fetch = async () => {
      setLoading(true);
      try {
        const jobs = await generationApi.latest(projectId);
        if (disposed) return;
        const active = jobs.find(j => j.status === 'queued' || j.status === 'processing');
        if (active) { setGenerationJob(active.id); return; }
        const p = await comicService.getProjectById(projectId);
        if (!p) throw new Error('Comic not found');
        if (!disposed) setProject(p);
      } catch (error: any) { if (!disposed) setLoadError(error.message || 'Comic could not be loaded'); }
      finally { if (!disposed) setLoading(false); }
    };
    void fetch();
    return () => { disposed = true; };
  }, [projectId]);

  // Autosave trigger with debounce
  useEffect(() => {
    if (!hasUnsavedChanges || !project || generationJob || isRegenerating) return;
    setSaveStatus('saving');

    const timeout = setTimeout(async () => {
      if (saving.current) return;
      saving.current = true;
      try {
        const saved = await comicService.saveProject(project);
        if (latestProject.current === project) {
          setProject(saved); setSaveStatus('saved'); setHasUnsavedChanges(false);
        } else {
          setProject(current => current ? mergePersistedIds(current, project, saved) : current);
          setSaveStatus('saved');
        }
      } catch {
        setSaveStatus('save_failed');
      } finally {
        saving.current = false;
      }
    }, 1200);

    return () => clearTimeout(timeout);
  }, [project, hasUnsavedChanges, generationJob, isRegenerating, saveStatus]);

  if (generationJob) return <GenerationProgressView jobId={generationJob} projectId={projectId}
    onCancel={onBackToDashboard} onOpenEditor={async (_, hydrated) => {
      try {
        const loaded = hydrated || await comicService.getProjectById(projectId);
        if (!loaded) throw new Error('Comic not found');
        setProject(loaded); setGenerationJob(null);
      } catch { setLoadError('Saved comic could not be loaded. Reopen it from My Comics.'); setGenerationJob(null); }
    }} />;
  if (loadError) return <div className="p-8"><p role="alert">{loadError}</p><InkButton onClick={onBackToDashboard}>Back to studio</InkButton></div>;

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
        generationStatus: 'pending',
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
    if (!activePanel || regenerating.current || saving.current) return;
    regenerating.current = true;
    setGenerationError(null);
    setIsRegenerating(true);
    try {
      if (hasUnsavedChanges) {
        const saved = await comicService.saveProject(project);
        setProject(saved); setHasUnsavedChanges(false);
      }
      const result = await comicService.regeneratePanel(
        project.id,
        activePage.pageNumber,
        activePanel.panelNumber,
        promptOverride,
        !activePanel.imageUrl && ['pending', 'failed'].includes(activePanel.generationStatus)
      );
      setProject(result.project);
    } catch (err: any) {
      if (err instanceof PanelRegenerationError && err.panel) {
        const persisted = err.panel;
        setProject(previous => previous ? { ...previous, pages: previous.pages.map(pg => ({ ...pg,
          panels: pg.panels.map(p => p.id === persisted.id ? persisted : p) })) } : previous);
      }
      setGenerationError(err.message || 'Regeneration could not be verified. Reload saved artwork before another paid request.');
    } finally {
      regenerating.current = false;
      setIsRegenerating(false);
      void creditService.refresh();
    }
  };

  const handleTogglePublish = async () => {
    const nextVis: ProjectVisibility = project.visibility === 'public' ? 'private' : 'public';
    try {
      const updated = await comicService.setProjectVisibility(project.id, nextVis);
      setProject(previous => previous ? { ...previous, ...updated, pages: previous.pages, characters: previous.characters } : previous);
    } catch (error: any) { setGenerationError(error.message || 'Publication could not be updated.'); }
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
      <header className="px-4 py-2.5 bg-[#FFFFFF] border-b-2 border-[#252238] flex flex-wrap gap-2 items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          {!project.pages.some(pg => pg.panels.some(p => p.imageUrl)) && (
            <InkButton disabled={isRegenerating || saving.current} onClick={async () => {
              if (saving.current || isRegenerating) return;
              setIsRegenerating(true);
              try {
                if (hasUnsavedChanges) { setProject(await comicService.saveProject(project)); setHasUnsavedChanges(false); }
                const job = await comicService.startGenerationJob(project); setGenerationJob(job.jobId);
              } catch (error: any) { setGenerationError(error.message || 'Unable to start generation'); }
              finally { setIsRegenerating(false); }
            }}>Generate Comic</InkButton>
          )}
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
              <Badge status={project.generationStatus} variant="outline" />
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
            disabled={isRegenerating || hasUnsavedChanges || (project.visibility !== 'public' && (project.generationStatus !== 'completed' || !hasCompleteArtwork(project)))}
            title={project.visibility !== 'public' && (project.generationStatus !== 'completed' || !hasCompleteArtwork(project)) ? 'Only completed comics can be published' : undefined}
          >
            {project.visibility === 'public' ? 'Make Private' : 'Publish Comic'}
          </InkButton>

          <InkButton
            variant="primary"
            size="sm"
            icon={<Save className="w-3.5 h-3.5" />}
            disabled={isRegenerating}
            onClick={async () => {
              if (saving.current || isRegenerating) return;
              saving.current = true;
              setSaveStatus('saving');
              try {
                const saved = await comicService.saveProject(project);
                if (latestProject.current === project) { setProject(saved); setSaveStatus('saved'); setHasUnsavedChanges(false); }
                else { setProject(current => current ? mergePersistedIds(current, project, saved) : current); setSaveStatus('saved'); }
              } catch { setSaveStatus('save_failed'); }
              finally { saving.current = false; }
            }}
          >
            Save Draft
          </InkButton>
        </div>
      </header>

      {generationError && <div role="alert" className="p-3 border-b-2 border-[#252238] bg-[#FFFDF7] text-sm">
        <p>{generationError}</p>
        <InkButton disabled={reloadingPanel || isRegenerating || hasUnsavedChanges} onClick={async () => {
          setReloadingPanel(true);
          try {
            const saved = await comicService.getProjectById(project.id);
            const persisted = saved?.pages.flatMap(pg => pg.panels).find(p => p.id === activePanel?.id);
            if (!persisted) throw new Error('Saved panel is unavailable.');
            setProject(saved);
            void creditService.refresh();
          } catch { setGenerationError('Saved panel could not be reloaded. Reopen this comic from My Comics; do not generate again for recovery.'); }
          finally { setReloadingPanel(false); }
        }}>Reload saved panel (no generation)</InkButton>
        {hasUnsavedChanges && <p>Save dialogue edits before reloading the saved panel.</p>}
      </div>}
      {/* Main 3-Column Layout */}
      <div className="flex-1 min-h-0 flex overflow-x-auto">
        {/* Left Column: Page Navigator (thumbnails, numbers, status) */}
        <aside
          className="w-28 sm:w-48 lg:w-56 bg-[#FFFFFF] border-r-2 border-[#252238] flex flex-col shrink-0 min-h-0"
          aria-label="Page Navigator"
        >
          <div className="p-3 border-b-2 border-[#252238] bg-[#F3EFE4] flex items-center justify-between">
            <span className="text-[10px] font-black uppercase tracking-wider text-[#252238]">
              Pages ({project.pages.length}/5)
            </span>
            <button
              onClick={handleAddPage}
              disabled={isRegenerating || project.pages.length >= 5}
              className="p-1 border border-[#252238] rounded bg-[#FFFDF7] hover:bg-[#FFD447] disabled:opacity-40"
              title="Add Page"
            >
              <Plus className="w-3.5 h-3.5 text-[#252238]" />
            </button>
          </div>

          <div className="p-3 space-y-3 flex-1 min-h-0 overflow-y-auto">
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
                  <Badge status={pageState(pg.panels, false)} customLabel={pageState(pg.panels, false) === 'failed' ? 'Incomplete' : undefined} variant="outline" />

                  {/* Thumbnail Plate */}
                  <div className="pointer-events-none" aria-hidden="true">
                    <ComicPageArtwork page={pg} readingDirection={project.readingDirection} preview />
                  </div>
                </div>
              );
            })}
          </div>

          {project.pages.length > 1 && (
            <div className="p-3 border-t-2 border-[#252238] bg-[#F3EFE4]">
              <button
                onClick={handleDeleteCurrentPage}
                disabled={isRegenerating}
                className="w-full py-1 text-xs font-bold text-[#252238] hover:underline flex items-center justify-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" /> Delete Page {activePage.pageNumber}
              </button>
            </div>
          )}
        </aside>

        {/* Center Column: Comic Page Canvas (The focal point) */}
        <main className="flex-1 min-w-[260px] min-h-0 flex overflow-hidden">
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
          <fieldset disabled={isRegenerating} className="contents"><PanelInspector key={activePanel.id}
            panel={activePanel}
            characters={project.characters}
            availableCredits={user?.availableCredits ?? null}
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
          /></fieldset>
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
