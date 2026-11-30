/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Meri Comic — Main Application Controller
 */

import React, { useState, useEffect } from 'react';
import {
  ComicProject,
  CreditTransaction,
  ProjectVisibility,
  User
} from './types/comic';
import { comicService } from './services/comicService';
import { generationApi } from './services/generationApi';
import { useAuth } from './providers/AuthProvider';
import { Sidebar, NavTab } from './components/layout/Sidebar';
import { Header } from './components/layout/Header';
import { DashboardView } from './components/dashboard/DashboardView';
import { CreateWizard } from './components/wizard/CreateWizard';
import { GenerationProgressView } from './components/generation/GenerationProgressView';
import { ComicEditorView } from './components/editor/ComicEditorView';
import { MyComicsView } from './components/library/MyComicsView';
import { ExploreView } from './components/explore/ExploreView';
import { PublicComicReaderPage } from './components/explore/PublicComicReaderPage';
import { ProfileView } from './components/profile/ProfileView';
import { AuthView } from './components/auth/AuthView';
import { CreditSummaryModal } from './components/credits/CreditSummaryModal';
import { SubscriptionView } from './components/subscription/SubscriptionView';

export default function App() {
  const authState = useAuth();
  const publicComicMatch = window.location.pathname.match(/^\/public\/comics\/([^/]+)$/);

  if (publicComicMatch) return <PublicComicReaderPage comicId={decodeURIComponent(publicComicMatch[1])} />;

  const [currentTab, setCurrentTab] = useState<NavTab>('dashboard');
  const [activeEditorProjectId, setActiveEditorProjectId] = useState<string | null>(null);
  const [activeGenerationJob, updateActiveGenerationJob] = useState<{ jobId: string; projectId: string } | null>(null);

  const setActiveGenerationJob = (value: { jobId: string; projectId: string } | null) => {
    updateActiveGenerationJob(value);
    if (authState.user?.id) {
      const key = `meri_active_job_${authState.user.id}`;
      if (value) sessionStorage.setItem(key, JSON.stringify(value)); else sessionStorage.removeItem(key);
    }
  };
  useEffect(() => {
    updateActiveGenerationJob(null);
    setActiveEditorProjectId(null);
    setProjects([]); setTransactions([]);
    if (!authState.isAuthenticated || !authState.user?.id) return;
    try {
      const stored = JSON.parse(sessionStorage.getItem(`meri_active_job_${authState.user.id}`) || 'null');
      if (stored && typeof stored.jobId === 'string' && typeof stored.projectId === 'string') updateActiveGenerationJob(stored);
    } catch { /* Invalid local navigation state is ignored; no job is submitted. */ }
  }, [authState.user?.id, authState.isAuthenticated]);

  const [projects, setProjects] = useState<ComicProject[]>([]);
  const [transactions, setTransactions] = useState<CreditTransaction[]>([]);
  const [isCreditModalOpen, setIsCreditModalOpen] = useState(false);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [isLoadingInitial, setIsLoadingInitial] = useState(true);

  // Initialize Auth & App Data
  const refreshData = async () => {
    try {
      const p = await comicService.getProjects();
      const tx = await comicService.getCreditHistory();
      setProjects(p);
      setTransactions(tx);
    } catch (err) {
      console.error('Failed to load studio data:', err);
    }
  };

  useEffect(() => {
    if (authState.status === 'loading') return;
    if (authState.passwordRecovery) {
      setIsLoadingInitial(false);
      return;
    }
    if (!authState.isAuthenticated) {
      setIsLoadingInitial(false);
      return;
    }
    refreshData().finally(() => setIsLoadingInitial(false));
  }, [authState.status, authState.isAuthenticated, authState.passwordRecovery]);

  const handleCreateComic = () => {
    setActiveEditorProjectId(null);
    setActiveGenerationJob(null);
    setCurrentTab('create');
  };

  const handleOpenProject = async (projectId: string) => {
    try {
      const jobs = await generationApi.latest(projectId);
      const active = jobs.find(j => j.status === 'queued' || j.status === 'processing');
      if (active) { setActiveGenerationJob({ jobId: active.id, projectId }); return; }
      setActiveEditorProjectId(projectId);
    } catch (error: any) { alert(error.message || 'Unable to open comic'); }
  };

  const handleDuplicateProject = async (projectId: string) => {
    try {
      const duplicate = await comicService.duplicateProject(projectId);
      await refreshData();
      setActiveEditorProjectId(duplicate.id);
    } catch (err: any) {
      alert(err.message || 'Failed to duplicate project');
    }
  };

  const handleDeleteProject = async (projectId: string) => {
    try {
      await comicService.deleteProject(projectId);
      await refreshData();
      if (activeEditorProjectId === projectId) {
        setActiveEditorProjectId(null);
      }
    } catch (err: any) {
      alert(err.message || 'Failed to delete project');
    }
  };

  const handleToggleVisibility = async (projectId: string, nextVis: ProjectVisibility) => {
    try {
      await comicService.setProjectVisibility(projectId, nextVis);
      await refreshData();
    } catch (err: any) {
      alert(err.message || 'Failed to change project visibility');
    }
  };

  const handleRenameProject = async (projectId: string, newTitle: string) => {
    const project = await comicService.getProjectById(projectId);
    if (project) {
      project.title = newTitle;
      await comicService.saveProject(project);
      await refreshData();
    }
  };

  const handleComicCreated = (projectId: string) => {
    setActiveGenerationJob(null);
    setActiveEditorProjectId(projectId);
    void refreshData();
  };

  const handleOpenEditorFromGeneration = (projectId: string) => {
    setActiveGenerationJob(null);
    setActiveEditorProjectId(projectId);
    refreshData();
  };

  // If user is not authenticated, show Auth View
  if (authState.passwordRecovery) {
    return <AuthView recoveryMode initialError={authState.error} onSuccess={() => void authState.refreshSession()} />;
  }

  if (authState.status === 'loading' || isLoadingInitial) {
    return <div className="min-h-screen bg-[#FFFDF7] flex items-center justify-center text-sm font-bold text-[#252238]">Loading your secure session…</div>;
  }

  if (!authState.isAuthenticated) {
    return <AuthView initialError={authState.error} onSuccess={() => void authState.refreshSession()} />;
  }

  // Active Editor View (takes full window)
  if (activeEditorProjectId) {
    return (
      <ComicEditorView
        projectId={activeEditorProjectId}
        user={authState.user}
        onBackToDashboard={() => {
          setActiveEditorProjectId(null);
          refreshData();
        }}
        onOpenCredits={() => setIsCreditModalOpen(true)}
      />
    );
  }

  // Active Generation View (takes full window)
  if (activeGenerationJob) {
    return (
      <div className="min-h-screen bg-[#FFFDF7] flex flex-col">
        <Header
          title="Autonomous Pipeline Execution"
          subtitle="Real-time multi-panel line generation and composition assembly"
          user={authState.user}
          onOpenMobileMenu={() => setIsMobileSidebarOpen(true)}
          onOpenCredits={() => setIsCreditModalOpen(true)}
        />
        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          <GenerationProgressView
            jobId={activeGenerationJob.jobId}
            projectId={activeGenerationJob.projectId}
            onOpenEditor={handleOpenEditorFromGeneration}
            onCancel={() => setActiveGenerationJob(null)}
          />
        </main>
      </div>
    );
  }

  // Get current view title & subtitle
  const headerContext = {
    dashboard: {
      title: 'Studio Workspace',
      subtitle: 'Create, edit, render and publish multi-page graphic narratives',
    },
    'my-comics': {
      title: 'My Comic Library',
      subtitle: 'Personal portfolio of drafts and published series',
    },
    create: {
      title: 'Comic Creation Wizard',
      subtitle: 'Configure narrative beats, grid geometry and character anchors',
    },
    explore: {
      title: 'Explore Community Comics',
      subtitle: 'Published university works in authentic inked comic format',
    },
    profile: {
      title: 'Profile & Settings',
      subtitle: 'Author credentials, quota allocation and demo reset controls',
    },
    subscription: {
      title: 'Subscription & Credits',
      subtitle: 'Review sample plans and your backend-controlled credit history',
    },
  }[currentTab];

  return (
    <div className="flex h-screen bg-[#FFFDF7] text-[#252238] overflow-hidden">
      {/* Persistent Left Sidebar on Desktop */}
      <Sidebar
        currentTab={currentTab}
        onSelectTab={(tab) => {
          setCurrentTab(tab);
          setActiveEditorProjectId(null);
          setActiveGenerationJob(null);
        }}
        user={authState.user}
        onOpenCredits={() => setIsCreditModalOpen(true)}
        onLogout={() => void authState.logout()}
        isMobileOpen={isMobileSidebarOpen}
        onCloseMobile={() => setIsMobileSidebarOpen(false)}
      />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 overflow-y-auto">
        <Header
          title={headerContext.title}
          subtitle={headerContext.subtitle}
          user={authState.user}
          onOpenMobileMenu={() => setIsMobileSidebarOpen(true)}
          onOpenCredits={() => setIsCreditModalOpen(true)}
          onQuickExploreSeed={() => {
            const seed = projects.find(p => p.id === 'comic_cursed_book_01');
            if (seed) handleOpenProject(seed.id);
          }}
        />

        <main className="flex-1 pb-16">
          {currentTab === 'dashboard' && (
            <DashboardView
              projects={projects}
              user={authState.user}
              transactions={transactions}
              onCreateComic={handleCreateComic}
              onOpenProject={handleOpenProject}
              onDuplicateProject={handleDuplicateProject}
              onDeleteProject={handleDeleteProject}
              onToggleVisibility={handleToggleVisibility}
              onRenameProject={handleRenameProject}
              onOpenCredits={() => setIsCreditModalOpen(true)}
            />
          )}

          {currentTab === 'create' && (
            <CreateWizard
              user={authState.user}
              onOpenCredits={() => setIsCreditModalOpen(true)}
              onCancel={() => setCurrentTab('dashboard')}
              onComicCreated={handleComicCreated}
              onGenerationStarted={(jobId, projectId) => { setActiveEditorProjectId(null); setActiveGenerationJob({ jobId, projectId }); void refreshData(); }}
            />
          )}

          {currentTab === 'my-comics' && (
            <MyComicsView
              projects={projects}
              user={authState.user}
              onCreateComic={handleCreateComic}
              onOpenProject={handleOpenProject}
              onDuplicateProject={handleDuplicateProject}
              onDeleteProject={handleDeleteProject}
              onToggleVisibility={handleToggleVisibility}
            />
          )}

          {currentTab === 'explore' && (
            <ExploreView
              comics={projects}
              onOpenInEditor={(id) => handleOpenProject(id)}
            />
          )}

          {currentTab === 'profile' && (
            <ProfileView
              user={authState.user}
              onUserUpdated={() => void authState.refreshSession()}
              onLogout={() => void authState.logout()}
              onOpenCredits={() => setIsCreditModalOpen(true)}
            />
          )}

          {currentTab === 'subscription' && <SubscriptionView onBackToStudio={() => setCurrentTab('dashboard')} />}
        </main>
      </div>

      {/* Reusable Credit Summary Modal */}
      <CreditSummaryModal
        isOpen={isCreditModalOpen}
        onClose={() => setIsCreditModalOpen(false)}
        onOpenSubscription={() => { setIsCreditModalOpen(false); setCurrentTab('subscription'); }}
      />
    </div>
  );
}
