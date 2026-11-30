import { creditLabel } from '../../services/creditService';
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import {
  BookOpen,
  Plus,
  MoreVertical,
  Copy,
  Trash2,
  Globe,
  Lock,
  Edit3,
  Calendar,
  Layers,
  Sparkles,
  ArrowRight,
  Coins
} from 'lucide-react';
import { ComicProject, CreditTransaction, ProjectVisibility, User } from '../../types/comic';
import { InkButton } from '../common/InkButton';
import { Badge } from '../common/Badge';
import { EmptyState } from '../common/EmptyState';
import { ConfirmDialog } from '../common/ConfirmDialog';

interface DashboardViewProps {
  projects: ComicProject[];
  user: User | null;
  transactions: CreditTransaction[];
  onCreateComic: () => void;
  onOpenProject: (projectId: string) => void;
  onDuplicateProject: (projectId: string) => void;
  onDeleteProject: (projectId: string) => void;
  onToggleVisibility: (projectId: string, nextVisibility: ProjectVisibility) => void;
  onRenameProject: (projectId: string, newTitle: string) => void;
  onOpenCredits: () => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  projects,
  user,
  transactions,
  onCreateComic,
  onOpenProject,
  onDuplicateProject,
  onDeleteProject,
  onToggleVisibility,
  onRenameProject,
  onOpenCredits,
}) => {
  const [activeMenuProjectId, setActiveMenuProjectId] = useState<string | null>(null);
  const [projectToDelete, setProjectToDelete] = useState<ComicProject | null>(null);
  const [editingTitleProjectId, setEditingTitleProjectId] = useState<string | null>(null);
  const [renameInputValue, setRenameInputValue] = useState('');
  const [filterVisibility, setFilterVisibility] = useState<'all' | 'draft' | 'private' | 'public'>('all');

  const mostRecentProject = projects.length > 0
    ? [...projects].sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())[0]
    : null;

  const otherProjects = projects.filter(p => !mostRecentProject || p.id !== mostRecentProject.id);

  const filteredOtherProjects = otherProjects.filter(p => {
    if (filterVisibility === 'all') return true;
    if (filterVisibility === 'draft') return p.generationStatus === 'draft';
    return p.visibility === filterVisibility;
  });

  const handleStartRename = (project: ComicProject) => {
    setEditingTitleProjectId(project.id);
    setRenameInputValue(project.title);
    setActiveMenuProjectId(null);
  };

  const handleSaveRename = (projectId: string) => {
    if (renameInputValue.trim()) {
      onRenameProject(projectId, renameInputValue.trim());
    }
    setEditingTitleProjectId(null);
  };

  if (projects.length === 0) {
    return (
      <div className="max-w-4xl mx-auto p-6 lg:p-10">
        <EmptyState
          title="No Comics in Your Studio"
          description="Your creative desk is clear. Start your first multi-page comic by entering a narrative outline in the Creation Wizard."
          actionLabel="Create First Comic"
          onAction={onCreateComic}
        />
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto p-4 lg:p-8 space-y-10">
      {/* Top Banner Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl lg:text-3xl font-extrabold text-[#252238] tracking-tight">
            Creator Workspace
          </h2>
          <p className="text-sm text-[#5F5B70] mt-1 max-w-[65ch]">
            Welcome back, <strong>{user?.displayName || 'Author'}</strong>. Manage your scripts, panel drawings and publications.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <InkButton
            variant="primary"
            size="md"
            icon={<Plus className="w-4 h-4" />}
            onClick={onCreateComic}
          >
            Create Comic
          </InkButton>
        </div>
      </div>

      {/* Main Grid: Left Primary Focal Point (Continue your comic), Right Quiet Sidebar */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left Column (8 cols): Focal Point */}
        <div className="lg:col-span-8 space-y-8">
          {/* Focal point: "Continue your comic" */}
          {mostRecentProject && (
            <section aria-labelledby="focal-continue-title" className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black uppercase tracking-wider text-[#5F5B70]">
                  Focal Point • Continue Your Comic
                </span>
                <span className="text-xs text-[#5F5B70]">
                  Last modified {new Date(mostRecentProject.updatedAt).toLocaleDateString()}
                </span>
              </div>

              {/* Large Cover Hero Card */}
              <div className="bg-[#FFFFFF] border-2 border-[#252238] shadow-[4px_4px_0px_#252238] rounded p-6 sm:p-8 flex flex-col sm:flex-row gap-6 items-start">
                {/* Comic Cover Preview */}
                <div className="w-full sm:w-56 aspect-[3/4] bg-[#F3EFE4] border-2 border-[#252238] rounded-xs shrink-0 overflow-hidden relative shadow-[2px_2px_0px_#252238]">
                  {mostRecentProject.coverImageUrl ? (
                    <img
                      src={mostRecentProject.coverImageUrl}
                      alt={mostRecentProject.title}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center">
                      <div className="w-12 h-12 bg-[#FFFDF7] border-2 border-[#252238] flex items-center justify-center mb-2">
                        <BookOpen className="w-6 h-6 text-[#252238]" />
                      </div>
                      <span className="text-xs font-bold text-[#252238] line-clamp-2">
                        {mostRecentProject.title}
                      </span>
                    </div>
                  )}
                  {/* Subtle corner badge */}
                  <div className="absolute top-2 left-2">
                    <Badge status={mostRecentProject.generationStatus} variant="filled" />
                  </div>
                </div>

                {/* Project Details */}
                <div className="flex-1 flex flex-col justify-between self-stretch min-w-0">
                  <div>
                    <div className="flex items-center gap-2 mb-2">
                      <Badge status={mostRecentProject.visibility} variant="outline" />
                      <span className="text-xs font-bold text-[#5F5B70]">
                        {mostRecentProject.genre} • {mostRecentProject.artStyle}
                      </span>
                    </div>

                    <h3 className="text-xl sm:text-2xl font-black text-[#252238] tracking-tight mb-2 truncate">
                      {mostRecentProject.title}
                    </h3>

                    <p className="text-xs text-[#5F5B70] line-clamp-3 leading-relaxed mb-4 max-w-[65ch]">
                      {mostRecentProject.refinedStory || mostRecentProject.originalStory}
                    </p>

                    <div className="flex flex-wrap items-center gap-4 text-xs font-semibold text-[#5F5B70] mb-6">
                      <span className="inline-flex items-center gap-1.5">
                        <Layers className="w-4 h-4 text-[#252238]" />
                        <strong>{mostRecentProject.pageCount}</strong> {mostRecentProject.pageCount === 1 ? 'Page' : 'Pages'}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <BookOpen className="w-4 h-4 text-[#252238]" />
                        <strong>{mostRecentProject.panelsPerPage.reduce((a, b) => a + b, 0)}</strong> Panels
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        Direction: <strong>{mostRecentProject.readingDirection.toUpperCase()}</strong>
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 pt-4 border-t-2 border-[#F3EFE4]">
                    <InkButton
                      variant="primary"
                      size="md"
                      icon={<ArrowRight className="w-4 h-4" />}
                      onClick={() => onOpenProject(mostRecentProject.id)}
                    >
                      Open in Studio Editor
                    </InkButton>
                    <InkButton
                      variant="secondary"
                      size="md"
                      onClick={() => onDuplicateProject(mostRecentProject.id)}
                    >
                      Duplicate
                    </InkButton>
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* Section: Other Projects Table */}
          <section className="space-y-4 pt-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h3 className="text-lg font-black text-[#252238] tracking-tight">
                Comic Library ({projects.length})
              </h3>

              {/* Status Filter Tabs */}
              <div className="flex items-center gap-1 p-1 bg-[#F3EFE4] border border-[#252238] rounded text-xs">
                {(['all', 'draft', 'private', 'public'] as const).map(tab => (
                  <button
                    key={tab}
                    onClick={() => setFilterVisibility(tab)}
                    className={`px-3 py-1 font-bold rounded transition-colors ${
                      filterVisibility === tab
                        ? 'bg-[#252238] text-[#FFFDF7]'
                        : 'text-[#5F5B70] hover:text-[#252238]'
                    }`}
                  >
                    {tab.toUpperCase()}
                  </button>
                ))}
              </div>
            </div>

            {/* List Table */}
            <div className="border-2 border-[#252238] bg-[#FFFFFF] rounded overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b-2 border-[#252238] bg-[#F3EFE4] font-black uppercase tracking-wider text-[#252238]">
                      <th className="py-3 px-4">Comic Title</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4">Pages / Panels</th>
                      <th className="py-3 px-4">Last Updated</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y-2 divide-[#F3EFE4]">
                    {filteredOtherProjects.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-[#5F5B70]">
                          No additional comics under "{filterVisibility}".
                        </td>
                      </tr>
                    ) : (
                      filteredOtherProjects.map((p) => {
                        const totalPanels = p.panelsPerPage.reduce((a, b) => a + b, 0);
                        const isEditingThis = editingTitleProjectId === p.id;

                        return (
                          <tr key={p.id} className="hover:bg-[#FFFDF7] transition-colors">
                            {/* Title & Cover thumbnail */}
                            <td className="py-3 px-4">
                              <div className="flex items-center gap-3">
                                <div className="w-10 h-14 bg-[#F3EFE4] border border-[#252238] rounded-xs shrink-0 overflow-hidden">
                                  {p.coverImageUrl ? (
                                    <img src={p.coverImageUrl} alt="" className="w-full h-full object-cover" />
                                  ) : (
                                    <div className="w-full h-full flex items-center justify-center text-[9px] font-bold">
                                      MC
                                    </div>
                                  )}
                                </div>
                                <div className="min-w-0">
                                  {isEditingThis ? (
                                    <div className="flex items-center gap-2">
                                      <input
                                        type="text"
                                        value={renameInputValue}
                                        onChange={(e) => setRenameInputValue(e.target.value)}
                                        onKeyDown={(e) => e.key === 'Enter' && handleSaveRename(p.id)}
                                        className="px-2 py-1 border-2 border-[#252238] rounded text-xs bg-[#FFFFFF] text-[#252238] font-bold"
                                        autoFocus
                                      />
                                      <button
                                        onClick={() => handleSaveRename(p.id)}
                                        className="px-2 py-1 bg-[#FFD447] border border-[#252238] rounded text-[11px] font-bold"
                                      >
                                        Save
                                      </button>
                                    </div>
                                  ) : (
                                    <button
                                      onClick={() => onOpenProject(p.id)}
                                      className="font-extrabold text-sm text-[#252238] hover:underline text-left truncate block max-w-xs"
                                    >
                                      {p.title}
                                    </button>
                                  )}
                                  <div className="text-[11px] text-[#5F5B70] mt-0.5">
                                    {p.genre} • {p.artStyle}
                                  </div>
                                </div>
                              </div>
                            </td>

                            {/* Status */}
                            <td className="py-3 px-4">
                              <div className="flex flex-col items-start gap-1">
                                <Badge status={p.generationStatus} variant="outline" />
                                <Badge status={p.visibility} variant="recessed" />
                              </div>
                            </td>

                            {/* Pages / Panels */}
                            <td className="py-3 px-4">
                              <span className="font-bold text-[#252238]">{p.pageCount}p</span>
                              <span className="text-[#5F5B70] ml-1">({totalPanels} panels)</span>
                            </td>

                            {/* Updated */}
                            <td className="py-3 px-4 text-[#5F5B70]">
                              {new Date(p.updatedAt).toLocaleDateString()}
                            </td>

                            {/* Action Menu */}
                            <td className="py-3 px-4 text-right relative">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  onClick={() => onOpenProject(p.id)}
                                  className="px-2.5 py-1.5 border border-[#252238] rounded bg-[#FFFDF7] font-bold hover:bg-[#FFD447] transition-colors"
                                >
                                  Open
                                </button>

                                <div className="relative">
                                  <button
                                    onClick={() => setActiveMenuProjectId(activeMenuProjectId === p.id ? null : p.id)}
                                    aria-label="More actions"
                                    className="p-1.5 border border-[#252238] rounded hover:bg-[#F3EFE4]"
                                  >
                                    <MoreVertical className="w-4 h-4 text-[#252238]" />
                                  </button>

                                  {activeMenuProjectId === p.id && (
                                    <div className="absolute right-0 top-8 z-30 w-44 bg-[#FFFDF7] border-2 border-[#252238] shadow-[4px_4px_0px_#252238] rounded py-1 text-left">
                                      <button
                                        onClick={() => handleStartRename(p)}
                                        className="w-full px-3 py-1.5 text-xs font-semibold hover:bg-[#F3EFE4] flex items-center gap-2"
                                      >
                                        <Edit3 className="w-3.5 h-3.5" /> Rename
                                      </button>
                                      <button
                                        onClick={() => {
                                          onDuplicateProject(p.id);
                                          setActiveMenuProjectId(null);
                                        }}
                                        className="w-full px-3 py-1.5 text-xs font-semibold hover:bg-[#F3EFE4] flex items-center gap-2"
                                      >
                                        <Copy className="w-3.5 h-3.5" /> Duplicate
                                      </button>
                                      <button
                                        onClick={() => {
                                          onToggleVisibility(p.id, p.visibility === 'public' ? 'private' : 'public');
                                          setActiveMenuProjectId(null);
                                        }}
                                        className="w-full px-3 py-1.5 text-xs font-semibold hover:bg-[#F3EFE4] flex items-center gap-2"
                                      >
                                        {p.visibility === 'public' ? (
                                          <>
                                            <Lock className="w-3.5 h-3.5" /> Make Private
                                          </>
                                        ) : (
                                          <>
                                            <Globe className="w-3.5 h-3.5" /> Publish Comic
                                          </>
                                        )}
                                      </button>
                                      <div className="my-1 border-t border-[#252238]" />
                                      <button
                                        onClick={() => {
                                          setProjectToDelete(p);
                                          setActiveMenuProjectId(null);
                                        }}
                                        className="w-full px-3 py-1.5 text-xs font-bold text-[#252238] hover:bg-[#F3EFE4] flex items-center gap-2"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" /> Delete Project
                                      </button>
                                    </div>
                                  )}
                                </div>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        </div>

        {/* Right Column (4 cols): Quiet Secondary Column */}
        <div className="lg:col-span-4 space-y-6">
          {/* Credit balance card */}
          <div className="bg-[#FFFFFF] border-2 border-[#252238] rounded p-5 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black uppercase tracking-wider text-[#5F5B70]">
                Creation Quota
              </span>
              <button
                onClick={onOpenCredits}
                className="text-xs font-bold text-[#252238] hover:underline"
              >
                Top up
              </button>
            </div>

            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-black text-[#252238]">
                {creditLabel(user)}
              </span>
              <span className="text-xs font-bold text-[#5F5B70]">available credits</span>
            </div>

            <div className="p-3 bg-[#F3EFE4] border border-[#252238] rounded text-xs space-y-1">
              <div className="font-bold text-[#252238]">Cost Rule of Thumb</div>
              <p className="text-[#5F5B70] text-[11px] leading-relaxed">
                ~6 credits for a 1-page comic (2 panels), ~18 credits for a full 3-page comic.
              </p>
            </div>

            <InkButton
              variant="secondary"
              size="sm"
              className="w-full"
              icon={<Coins className="w-4 h-4" />}
              onClick={onOpenCredits}
            >
              View Quota & Transaction Logs
            </InkButton>
          </div>

          {/* Recent Generation Activity */}
          <div className="bg-[#FFFFFF] border-2 border-[#252238] rounded p-5 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black uppercase tracking-wider text-[#5F5B70]">
                Recent Studio Activity
              </span>
              <span className="text-[11px] text-[#5F5B70]">Live Log</span>
            </div>

            <div className="divide-y-2 divide-[#F3EFE4] text-xs">
              {transactions.slice(0, 4).map((tx) => (
                <div key={tx.id} className="py-2.5 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-bold text-[#252238] truncate">{tx.description}</p>
                    <span className="text-[10px] text-[#5F5B70]">
                      {new Date(tx.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                  <span
                    className={`font-black shrink-0 ${
                      tx.amount > 0 ? 'text-[#252238]' : 'text-[#252238]'
                    }`}
                  >
                    {tx.amount > 0 ? `+${tx.amount}` : tx.amount}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Demonstration Notice */}
          <div className="p-4 bg-[#FFFDF7] border-2 border-[#252238] rounded text-xs space-y-2">
            <h4 className="font-black text-[#252238] uppercase tracking-wide">
              FYP Evaluation Notes
            </h4>
            <p className="text-[#5F5B70] leading-relaxed">
              This frontend showcases the full pipeline: story formulation, multi-page panel grid calculation, character identity consistency, stage-by-stage progression, and panel regeneration.
            </p>
          </div>
        </div>
      </div>

      {/* Delete Confirmation Dialog */}
      <ConfirmDialog
        isOpen={Boolean(projectToDelete)}
        title="Delete Comic Project?"
        message={`Are you sure you want to permanently delete "${projectToDelete?.title}"? All page layouts, character bindings, and panel illustrations will be lost.`}
        confirmLabel="Yes, Delete Project"
        cancelLabel="Keep Project"
        onConfirm={() => {
          if (projectToDelete) {
            onDeleteProject(projectToDelete.id);
            setProjectToDelete(null);
          }
        }}
        onCancel={() => setProjectToDelete(null)}
      />
    </div>
  );
};
