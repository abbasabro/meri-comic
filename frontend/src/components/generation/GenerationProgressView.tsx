/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState, useRef } from 'react';
import {
  CheckCircle,
  Clock,
  Loader2,
  AlertCircle,
  RotateCcw,
  Layers,
  ArrowRight,
  XCircle,
  Sparkles
} from 'lucide-react';
import { ComicProject, GenerationJob } from '../../types/comic';
import { comicService } from '../../services/comicService';
import { InkButton } from '../common/InkButton';
import { Badge } from '../common/Badge';
import { watchGeneration } from '../../services/watchGeneration';
import { creditService } from '../../services/creditService';
import { hasCompleteArtwork, pageState, panelPlaceholder } from '../../services/generationState';

interface GenerationProgressViewProps {
  jobId: string;
  projectId: string;
  onOpenEditor: (projectId: string, project?: ComicProject) => void;
  onCancel: () => void;
}

export const GenerationProgressView: React.FC<GenerationProgressViewProps> = ({
  jobId,
  projectId,
  onOpenEditor,
  onCancel,
}) => {
  const [job, setJob] = useState<GenerationJob | null>(null);
  const [project, setProject] = useState<ComicProject | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [watchJobId, setWatchJobId] = useState(jobId);
  const [retrying, setRetrying] = useState(false);
  const [reload, setReload] = useState(0);
  const openEditor = useRef(onOpenEditor);
  const hydrated = useRef<ComicProject | null>(null);
  const latestJob = useRef<GenerationJob | null>(null);
  const retryLock = useRef(false);
  openEditor.current = onOpenEditor;

  useEffect(() => { setWatchJobId(jobId); }, [jobId]);
  // Independent, non-overlapping read loops, cancelled on navigation/job changes.
  useEffect(() => {
    setError(null); setJob(null); setProject(null); hydrated.current = null; latestJob.current = null;
    let lastStatus = '';
    return watchGeneration({ jobId: watchJobId, projectId,
      status: id => comicService.getJobStatus(id), hydrate: id => comicService.getProjectById(id),
      onStatus: next => { setJob(next); latestJob.current = next;
        if (next.panelStatuses?.length) {
          const states = new Map(next.panelStatuses.map(p => [p.id, p.status]));
          setProject(previous => previous && previous.pages.some(pg => pg.panels.some(p => states.has(p.id)))
            ? { ...previous, pages: previous.pages.map(pg => ({ ...pg, panels: pg.panels.map(p => ({ ...p, generationStatus: states.get(p.id) || p.generationStatus })) })) } : null);
        }
        if (lastStatus !== next.status) { lastStatus = next.status; void creditService.refresh(); } },
      onProject: value => {
        const states = new Map(latestJob.current?.panelStatuses?.map(p => [p.id, p.status]));
        const shown = { ...value, pages: value.pages.map(pg => ({ ...pg, panels: pg.panels.map(p => ({ ...p, generationStatus: states.get(p.id) || p.generationStatus })) })) };
        hydrated.current = shown; setProject(shown);
      }, onError: setError,
      onComplete: () => openEditor.current(projectId, hydrated.current || undefined),
    });
  }, [watchJobId, projectId, reload]);

  const handleRetryPanel = async (pageNumber: number, panelNumber: number) => {
    if (!job || retryLock.current) return;
    retryLock.current = true;
    setRetrying(true);
    try {
      const next = await comicService.retryFailedPanel(job.jobId, pageNumber, panelNumber);
      setJob(next); setWatchJobId(next.jobId);
    } catch (err: any) {
      setError(err.message || 'Retry failed');
    } finally {
      setRetrying(false);
      retryLock.current = false;
    }
  };


  const isCompleted = job?.status === 'completed';
  const isFailed = job?.status === 'failed';
  const comicReady = isCompleted && project?.generationStatus === 'completed' && hasCompleteArtwork(project);

  return (
    <div className="max-w-6xl mx-auto p-4 lg:p-8 space-y-8">
      {error && <div role="alert" className="p-4 border-2 border-[#252238] bg-[#FFFDF7]">
        <p>{error}</p><InkButton onClick={() => setReload(n => n + 1)}>Reload saved comic / status</InkButton>
      </div>}
      {/* Title & Stage Status Banner */}
      <div className="bg-[#FFFFFF] border-2 border-[#252238] shadow-[4px_4px_0px_#252238] rounded p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="text-xs font-black uppercase tracking-wider text-[#5F5B70]">
                Generation Pipeline • Job ID: {watchJobId.slice(0, 14)}
              </span>
              <Badge status={job?.status || 'processing'} variant="filled" />
            </div>
            <h2 className="text-2xl font-black text-[#252238] tracking-tight">
              {project?.title || 'Generating Comic Project…'}
            </h2>
          </div>

          <div className="flex items-center gap-3">
            {!isCompleted && !isFailed && (
              <InkButton variant="secondary" size="sm" onClick={onCancel}>
                Back to Studio (continues)
              </InkButton>
            )}

            {(isCompleted || isFailed) && (
              <InkButton
                variant="primary"
                size="md"
                icon={<ArrowRight className="w-4 h-4" />}
                onClick={() => onOpenEditor(projectId)}
              >
                Open Comic Editor
              </InkButton>
            )}
          </div>
        </div>

        {/* Stage-Based Progress Stepper (Never invented percentages!) */}
        <div className="space-y-3 pt-2">
          <div className="text-xs font-black uppercase tracking-wider text-[#252238]">
            Pipeline Stages (Stage-Based Verification)
          </div>

          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2">
            {job?.stages.map((stage, idx) => {
              const isCurrent = stage.status === 'in_progress';
              const isDone = stage.status === 'completed';

              return (
                <div
                  key={stage.id}
                  className={`p-3 rounded border-2 border-[#252238] text-xs space-y-1 transition-colors ${
                    isCurrent
                      ? 'bg-[#FFD447] shadow-[2px_2px_0px_#252238]'
                      : isDone
                      ? 'bg-[#FFFFFF]'
                      : 'bg-[#F3EFE4] text-[#5F5B70] opacity-75'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-black uppercase text-[#252238]">
                      Stage {idx + 1}
                    </span>
                    {isDone ? (
                      <CheckCircle className="w-3.5 h-3.5 text-[#252238]" />
                    ) : isCurrent ? (
                      <Loader2 className="w-3.5 h-3.5 text-[#252238] animate-spin" />
                    ) : (
                      <Clock className="w-3.5 h-3.5 text-[#5F5B70]" />
                    )}
                  </div>
                  <div className="font-extrabold text-[#252238] leading-tight">
                    {stage.label}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <progress className="w-full" aria-label="Generation progress" max={100} value={job?.progress ?? 0} />
      {job?.error && <p role="alert">{job.error}</p>}
      {/* Per-Page Cards with Per-Panel Status & Progressive Page Reveal: Focal Point */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <span className="text-xs font-black uppercase tracking-wider text-[#5F5B70]">
            Focal Point • Progressive Canvas Drawing
          </span>
          <span className="text-xs font-bold text-[#5F5B70]">
            Panels Drawn: {job?.completedPanels ?? 0} of {job?.totalPanels ?? 0}
            {job?.panelStatuses?.filter(p => p.status === 'processing').map(p =>
              <span key={p.id} className="block">Current: Page {p.pageNumber}, Panel {p.panelNumber}</span>)}
          </span>
        </div>

        <div className="space-y-8">
          {project?.pages.map((page) => (
            <div
              key={page.id}
              className="bg-[#FFFFFF] border-2 border-[#252238] shadow-[2px_2px_0px_#252238] rounded p-6 space-y-4"
            >
              <div className="flex items-center justify-between border-b-2 border-[#F3EFE4] pb-3">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-black uppercase tracking-wider text-[#252238]">
                    Page {page.pageNumber} of {project.pageCount}
                  </span>
                  <span className="text-xs text-[#5F5B70]">
                    ({page.panels.length} Panels)
                  </span>
                </div>

                <Badge
                  status={pageState(page.panels, job?.status === 'queued' || job?.status === 'processing')}
                  customLabel={pageState(page.panels, job?.status === 'queued' || job?.status === 'processing') === 'failed' ? 'Incomplete' : undefined}
                  variant="outline"
                />
              </div>

              {/* Panel Grid */}
              <div
                className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"
                dir={project.readingDirection}
              >
                {page.panels.map((panel) => {
                  const missing = !panel.imageUrl;
                  const recoverable = missing && (isFailed || isCompleted);
                  const isPanelFailed = missing && panel.generationStatus === 'failed';

                  const isPanelDone = panel.imageUrl && panel.generationStatus === 'completed';

                  return (
                    <div
                      key={panel.id}
                      className="border-2 border-[#252238] rounded-xs bg-[#FFFDF7] p-2 space-y-2 flex flex-col justify-between"
                    >
                      <div className="flex items-center justify-between text-xs font-bold text-[#252238]">
                        <span>Panel {panel.panelNumber}</span>
                        {isPanelFailed ? (
                          <Badge status="failed" variant="outline" />
                        ) : isPanelDone ? (
                          <Badge status="completed" variant="filled" />
                        ) : recoverable ? (
                          <Badge status="pending" variant="outline" />
                        ) : (
                          <span className="text-[11px] text-[#5F5B70] flex items-center gap-1 font-semibold">
                            {panel.generationStatus === 'processing' ? <><Loader2 className="w-3 h-3 animate-spin" /> Rendering...</> : <><Clock className="w-3 h-3" /> {panel.generationStatus === 'queued' ? 'Queued' : 'Not generated'}</>}
                          </span>
                        )}
                      </div>

                      {/* Panel Canvas Area */}
                      <div className="aspect-[16/10] bg-[#F3EFE4] border-2 border-[#252238] rounded-xs overflow-hidden relative flex items-center justify-center">
                        {recoverable ? (
                          <div className="p-4 text-center space-y-2 bg-[#FFFDF7] w-full h-full flex flex-col items-center justify-center">
                            <AlertCircle className="w-6 h-6 text-[#252238]" />
                            <p className="text-[11px] text-[#252238] font-bold">
                              {panel.generationStatus === 'failed' ? 'Panel artwork generation failed' : 'Panel artwork was not generated'}
                            </p>
                            <InkButton
                              size="sm"
                              variant="primary"
                              icon={<RotateCcw className="w-3.5 h-3.5" />}
                              onClick={() => handleRetryPanel(page.pageNumber, panel.panelNumber)}
                              disabled={retrying || job?.status === 'processing' || job?.status === 'queued'}
                            >
                              {isPanelFailed ? 'Retry Panel' : 'Generate Missing Panel'} (2 Cr)
                            </InkButton>
                          </div>
                        ) : isPanelDone ? (
                          <img
                            src={panel.imageUrl}
                            alt={`Panel ${panel.panelNumber}`}
                            className="w-full h-full object-contain"
                          />
                        ) : (
                          // Honest skeleton shimmer using opacity only
                          <div className="w-full h-full flex flex-col items-center justify-center p-4 bg-[#F3EFE4] ">
                            <div className="w-10 h-10 border-2 border-[#252238] bg-[#FFFDF7] rounded-xs flex items-center justify-center mb-2">
                              <Sparkles className="w-5 h-5 text-[#252238]" />
                            </div>
                            <span className="text-[11px] font-bold text-[#5F5B70]">
                              {panelPlaceholder(panel.generationStatus)}
                            </span>
                          </div>
                        )}
                      </div>

                      <p className="text-[11px] text-[#5F5B70] line-clamp-2 leading-relaxed">
                        {panel.sceneDescription}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Completion Banner */}
      {isCompleted && !comicReady && <p>Panel generation completed. This comic still has missing artwork; open the editor to recover the remaining panels.</p>}
      {comicReady && (
        <div className="p-6 bg-[#FFD447] border-2 border-[#252238] shadow-[4px_4px_0px_#252238] rounded flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="text-lg font-black text-[#252238]">
              All Pages & Panels Assembled Successfully!
            </h3>
            <p className="text-xs text-[#252238] font-medium max-w-[65ch]">
              Your comic is ready for final lettering, balloon placement, scene tweaks, and publication.
            </p>
          </div>

          <InkButton
            variant="secondary"
            size="lg"
            icon={<ArrowRight className="w-5 h-5" />}
            onClick={() => onOpenEditor(projectId)}
          >
            Launch Studio Editor
          </InkButton>
        </div>
      )}
    </div>
  );
};
