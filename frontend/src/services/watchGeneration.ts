import { ComicProject, GenerationJob } from '../types/comic';

/** Read-only observer. Status reads never wait for nested content/asset reads. */
export function watchGeneration(options: {
  jobId: string; projectId: string;
  status: (id: string) => Promise<GenerationJob>;
  hydrate: (id: string) => Promise<ComicProject | null>;
  onStatus: (job: GenerationJob) => void;
  onProject: (project: ComicProject) => void;
  onComplete: () => void;
  onError: (message: string | null) => void;
}) {
  let stopped = false;
  let latest: GenerationJob | null = null;
  let loaded = '';
  let readFailures = 0;
  let hydrationFailures = 0;
  let attemptedKey = '';
  let statusError: string | null = null;
  let contentError: string | null = null;
  const reportError = () => options.onError(contentError || statusError);
  let pollTimer: ReturnType<typeof setTimeout>;
  let contentTimer: ReturnType<typeof setTimeout>;
  const key = (job: GenerationJob) => `${job.jobId}:${job.currentStage}:${job.completedPanels}:${job.status}:${job.panelStatuses?.map(p => `${p.id}-${p.status}`).join(",")}`;
  const poll = async () => {
    try {
      const job = await options.status(options.jobId);
      if (stopped) return;
      latest = job; readFailures = 0;
      statusError = null; reportError();
      options.onStatus(job);
      if (job.status === 'completed' || job.status === 'failed') return;
    } catch {
      if (stopped) return;
      readFailures++;
      statusError = 'Job status could not be refreshed. Reload status if retries stop; no new generation will start.';
      reportError();
      if (readFailures >= 6) return;
    }
    if (!stopped) pollTimer = setTimeout(poll, Math.min(2500 * 2 ** readFailures, 30000));
  };
  const hydrate = async () => {
    if (stopped) return;
    const snapshot = latest;
    if (snapshot && loaded !== key(snapshot)) {
      if (attemptedKey !== key(snapshot)) { attemptedKey = key(snapshot); hydrationFailures = 0; }
      try {
        const project = await options.hydrate(options.projectId);
        if (stopped) return;
        if (!project) throw new Error('Comic unavailable');
        if (snapshot.status === 'completed' && snapshot.jobType === 'panel_regeneration') {
          const target = project.pages.flatMap(page => page.panels).find(panel => panel.id === snapshot.targetPanelId);
          if (!target?.imageUrl || target.generationStatus !== 'completed') throw new Error('Recovered artwork is not yet available');
        }
        const partialRecovery = snapshot.jobType === 'panel_regeneration' && project.generationStatus === 'failed';
        if (snapshot.status === 'completed' && !partialRecovery && (project.pages.length !== project.pageCount || project.pages.some((page, i) =>
          page.panels.length !== project.panelsPerPage[i] || page.panels.some(p => !p.imageUrl || p.generationStatus !== 'completed')))) {
          throw new Error('Completed artwork is not yet available');
        }
        // An older hydration must not replace a terminal or newer stage snapshot.
        if (latest && key(latest) === key(snapshot)) {
          options.onProject(project); loaded = key(snapshot); hydrationFailures = 0;
          contentError = null; reportError();
          if (snapshot.status === 'completed') { options.onComplete(); return; }
          if (snapshot.status === 'failed') return;
        }
      } catch {
        if (stopped) return;
        if (latest && key(latest) !== key(snapshot)) { contentTimer = setTimeout(hydrate, 0); return; }
        hydrationFailures++;
        contentError = snapshot.status === 'completed'
          ? 'Generation completed, but the saved comic could not be loaded. Reload saved comic; do not generate again.'
          : 'Comic details are temporarily unavailable. Job status continues updating.';
        reportError();
        if ((snapshot.status === 'completed' || snapshot.status === 'failed') && hydrationFailures >= 3) return;
      }
    }
    if (!stopped) contentTimer = setTimeout(hydrate, Math.min(1500 * 2 ** Math.min(hydrationFailures, 4), 15000));
  };
  void poll(); void hydrate();
  return () => { stopped = true; clearTimeout(pollTimer); clearTimeout(contentTimer); };
}
