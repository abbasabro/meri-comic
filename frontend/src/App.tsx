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
import { authService, AuthState } from './services/authService';
import { Sidebar, NavTab } from './components/layout/Sidebar';
import { Header } from './components/layout/Header';
import { DashboardView } from './components/dashboard/DashboardView';
import { CreateWizard } from './components/wizard/CreateWizard';
import { GenerationProgressView } from './components/generation/GenerationProgressView';
import { ComicEditorView } from './components/editor/ComicEditorView';
import { MyComicsView } from './components/library/MyComicsView';
import { ExploreView } from './components/explore/ExploreView';
import { ProfileView } from './components/profile/ProfileView';
import { AuthView } from './components/auth/AuthView';
import { CreditSummaryModal } from './components/credits/CreditSummaryModal';

export default function App() {
  const [authState, setAuthState] = useState<AuthState>({
    isAuthenticated: true,
    user: null,
    isMockAuth: true,
  });

  const [currentTab, setCurrentTab] = useState<NavTab>('dashboard');
  const [activeEditorProjectId, setActiveEditorProjectId] = useState<string | null>(null);
  const [activeGenerationJob, setActiveGenerationJob] = useState<{ jobId: string; projectId: string } | null>(null);

  const [projects, setProjects] = useState<ComicProject[]>([]);
  const [transactions, setTransactions] = useState<CreditTransaction[]>([]);
  const [isCreditModalOpen, setIsCreditModalOpen] = useState(false);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [isLoadingInitial, setIsLoadingInitial] = useState(true);

  // Initialize Auth & App Data
  const refreshData = async () => {
    try {
      const u = await comicService.getCurrentUser();
      const p = await comicService.getProjects();
      const tx = await comicService.getCreditHistory();
      setAuthState(prev => ({ ...prev, user: u }));
      setProjects(p);
      setTransactions(tx);
    } catch (err) {
      console.error('Failed to load studio data:', err);
    }
  };

  useEffect(() => {
    const init = async () => {
      const session = await authService.getSession();
      setAuthState(session);
      await refreshData();
      setIsLoadingInitial(false);
    };

    init();

    const unsub = authService.subscribe((state) => {
      setAuthState(state);
      refreshData();
    });

    return () => unsub();
  }, []);

  const handleCreateComic = () => {
    setActiveEditorProjectId(null);
    setActiveGenerationJob(null);
    setCurrentTab('create');
  };

  const handleOpenProject = (projectId: string) => {
    setActiveEditorProjectId(projectId);
  };

  const handleDuplicateProject = async (projectId: string) => {
    try {
      await comicService.duplicateProject(projectId);
      await refreshData();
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

  const handleGenerationStarted = (jobId: string, projectId: string) => {
    setActiveGenerationJob({ jobId, projectId });
    refreshData();
  };

  const handleOpenEditorFromGeneration = (projectId: string) => {
    setActiveGenerationJob(null);
    setActiveEditorProjectId(projectId);
    refreshData();
  };

  // If user is not authenticated, show Auth View
  if (!authState.isAuthenticated) {
    return <AuthView onSuccess={() => authService.getSession().then(setAuthState)} />;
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
        onLogout={() => authService.logout()}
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
              onGenerationStarted={handleGenerationStarted}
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
              onUserUpdated={(u) => setAuthState(prev => ({ ...prev, user: u }))}
              onLogout={() => authService.logout()}
              onOpenCredits={() => setIsCreditModalOpen(true)}
            />
          )}
        </main>
      </div>

      {/* Reusable Credit Summary Modal */}
      <CreditSummaryModal
        isOpen={isCreditModalOpen}
        onClose={() => setIsCreditModalOpen(false)}
        onCreditUpdated={(newUser) => {
          setAuthState(prev => ({ ...prev, user: newUser }));
          refreshData();
        }}
      />
    </div>
  );
}
