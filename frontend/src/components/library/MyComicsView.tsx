/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import {
  Search,
  Grid,
  List,
  Filter,
  Plus,
  BookOpen,
  Calendar,
  Layers,
  MoreVertical,
  Trash2,
  Copy,
  Globe,
  Lock,
  ArrowRight
} from 'lucide-react';
import { ComicProject, ProjectVisibility, User } from '../../types/comic';
import { InkButton } from '../common/InkButton';
import { Badge } from '../common/Badge';
import { EmptyState } from '../common/EmptyState';
import { ConfirmDialog } from '../common/ConfirmDialog';

interface MyComicsViewProps {
  projects: ComicProject[];
  user: User | null;
  onCreateComic: () => void;
  onOpenProject: (projectId: string) => void;
  onDuplicateProject: (projectId: string) => void;
  onDeleteProject: (projectId: string) => void;
  onToggleVisibility: (projectId: string, nextVis: ProjectVisibility) => void;
}

export const MyComicsView: React.FC<MyComicsViewProps> = ({
  projects,
  user,
  onCreateComic,
  onOpenProject,
  onDuplicateProject,
  onDeleteProject,
  onToggleVisibility,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<'all' | 'draft' | 'private' | 'public'>('all');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [projectToDelete, setProjectToDelete] = useState<ComicProject | null>(null);
  const [activeMenuId, setActiveMenuId] = useState<string | null>(null);

  const filteredProjects = projects.filter((p) => {
    const matchesSearch =
      p.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.genre.toLowerCase().includes(searchQuery.toLowerCase());

    if (!matchesSearch) return false;
    if (activeFilter === 'all') return true;
    if (activeFilter === 'draft') return p.generationStatus === 'draft';
    return p.visibility === activeFilter;
  });

  return (
    <div className="max-w-7xl mx-auto p-4 lg:p-8 space-y-8">
      {/* Top Controls Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-black text-[#252238] tracking-tight">
            My Comic Projects
          </h2>
          <p className="text-xs text-[#5F5B70] mt-0.5">
            Manage your personal library of multi-page draft and published works.
          </p>
        </div>

        <InkButton
          variant="primary"
          size="md"
          icon={<Plus className="w-4 h-4" />}
          onClick={onCreateComic}
        >
          Create Comic
        </InkButton>
      </div>

      {/* Filter, Search & View Toggle Toolbar */}
      <div className="bg-[#FFFFFF] border-2 border-[#252238] rounded p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-[2px_2px_0px_#252238]">
        {/* Search */}
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#5F5B70] absolute left-3 top-3" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search comics by title or genre…"
            className="w-full pl-9 pr-3 py-2 bg-[#FFFDF7] border-2 border-[#252238] rounded text-xs font-medium text-[#252238]"
          />
        </div>

        {/* Filter Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0">
          {(['all', 'draft', 'private', 'public'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveFilter(tab)}
              className={`px-3 py-1.5 text-xs font-bold rounded border-2 border-[#252238] transition-colors whitespace-nowrap ${
                activeFilter === tab
                  ? 'bg-[#FFD447] text-[#252238] shadow-[2px_2px_0px_#252238]'
                  : 'bg-[#FFFDF7] text-[#5F5B70] hover:text-[#252238]'
              }`}
            >
              {tab.toUpperCase()}
            </button>
          ))}
        </div>

        {/* Grid / List View Toggle */}
        <div className="flex items-center gap-1 bg-[#F3EFE4] p-1 border border-[#252238] rounded self-end md:self-auto">
          <button
            type="button"
            onClick={() => setViewMode('grid')}
            aria-label="Grid view"
            className={`p-1.5 rounded ${
              viewMode === 'grid' ? 'bg-[#252238] text-[#FFFDF7]' : 'text-[#5F5B70]'
            }`}
          >
            <Grid className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setViewMode('list')}
            aria-label="List view"
            className={`p-1.5 rounded ${
              viewMode === 'list' ? 'bg-[#252238] text-[#FFFDF7]' : 'text-[#5F5B70]'
            }`}
          >
            <List className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Projects Display */}
      {filteredProjects.length === 0 ? (
        <EmptyState
          title="No Comics Found"
          description={
            searchQuery
              ? `No projects matched "${searchQuery}". Try clearing search filters.`
              : 'You have no comics in this filter.'
          }
          actionLabel="Start New Comic"
          onAction={onCreateComic}
        />
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
          {filteredProjects.map((p) => {
            const totalPanels = p.panelsPerPage.reduce((a, b) => a + b, 0);

            return (
              <div
                key={p.id}
                className="bg-[#FFFFFF] border-2 border-[#252238] rounded shadow-[4px_4px_0px_#252238] flex flex-col justify-between overflow-hidden group"
              >
                {/* Cover Plate */}
                <div
                  onClick={() => onOpenProject(p.id)}
                  className="aspect-[3/4] bg-[#F3EFE4] border-b-2 border-[#252238] relative cursor-pointer overflow-hidden"
                >
                  {p.coverImageUrl ? (
                    <img
                      src={p.coverImageUrl}
                      alt={p.title}
                      className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-105"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center">
                      <BookOpen className="w-8 h-8 text-[#252238] mb-2" />
                      <span className="text-xs font-black text-[#252238] line-clamp-2">
                        {p.title}
                      </span>
                    </div>
                  )}

                  <div className="absolute top-2 left-2 flex flex-col gap-1">
                    <Badge status={p.visibility} variant="outline" />
                    <Badge status={p.generationStatus} variant="filled" />
                  </div>
                </div>

                {/* Body Details */}
                <div className="p-4 space-y-3 flex-1 flex flex-col justify-between">
                  <div>
                    <h3
                      onClick={() => onOpenProject(p.id)}
                      className="font-black text-sm text-[#252238] hover:underline cursor-pointer truncate"
                    >
                      {p.title}
                    </h3>
                    <div className="text-[11px] text-[#5F5B70] mt-0.5">
                      {p.genre} • {p.artStyle}
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-xs text-[#5F5B70] pt-2 border-t border-[#F3EFE4]">
                    <span>{p.pageCount} Pages ({totalPanels}p)</span>
                    <span>{new Date(p.updatedAt).toLocaleDateString()}</span>
                  </div>

                  <div className="pt-2 flex items-center justify-between gap-2">
                    <InkButton
                      variant="primary"
                      size="sm"
                      className="flex-1"
                      icon={<ArrowRight className="w-3.5 h-3.5" />}
                      onClick={() => onOpenProject(p.id)}
                    >
                      Open
                    </InkButton>

                    <div className="relative">
                      <button
                        onClick={() => setActiveMenuId(activeMenuId === p.id ? null : p.id)}
                        className="p-1.5 border-2 border-[#252238] rounded bg-[#FFFDF7] hover:bg-[#F3EFE4]"
                      >
                        <MoreVertical className="w-3.5 h-3.5 text-[#252238]" />
                      </button>

                      {activeMenuId === p.id && (
                        <div className="absolute right-0 bottom-8 z-30 w-40 bg-[#FFFDF7] border-2 border-[#252238] shadow-[4px_4px_0px_#252238] rounded py-1 text-left">
                          <button
                            onClick={() => {
                              onDuplicateProject(p.id);
                              setActiveMenuId(null);
                            }}
                            className="w-full px-3 py-1.5 text-xs font-semibold hover:bg-[#F3EFE4] flex items-center gap-2"
                          >
                            <Copy className="w-3.5 h-3.5" /> Duplicate
                          </button>
                          <button
                            onClick={() => {
                              onToggleVisibility(p.id, p.visibility === 'public' ? 'private' : 'public');
                              setActiveMenuId(null);
                            }}
                            className="w-full px-3 py-1.5 text-xs font-semibold hover:bg-[#F3EFE4] flex items-center gap-2"
                          >
                            {p.visibility === 'public' ? <Lock className="w-3.5 h-3.5" /> : <Globe className="w-3.5 h-3.5" />}
                            {p.visibility === 'public' ? 'Make Private' : 'Publish'}
                          </button>
                          <div className="my-1 border-t border-[#252238]" />
                          <button
                            onClick={() => {
                              setProjectToDelete(p);
                              setActiveMenuId(null);
                            }}
                            className="w-full px-3 py-1.5 text-xs font-bold text-[#252238] hover:bg-[#F3EFE4] flex items-center gap-2"
                          >
                            <Trash2 className="w-3.5 h-3.5" /> Delete
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* List View */
        <div className="border-2 border-[#252238] bg-[#FFFFFF] rounded overflow-hidden">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b-2 border-[#252238] bg-[#F3EFE4] font-black uppercase tracking-wider text-[#252238]">
                <th className="py-3 px-4">Title</th>
                <th className="py-3 px-4">Genre / Style</th>
                <th className="py-3 px-4">Pages</th>
                <th className="py-3 px-4">Visibility</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y-2 divide-[#F3EFE4]">
              {filteredProjects.map((p) => (
                <tr key={p.id} className="hover:bg-[#FFFDF7]">
                  <td className="py-3 px-4">
                    <button
                      onClick={() => onOpenProject(p.id)}
                      className="font-extrabold text-sm text-[#252238] hover:underline"
                    >
                      {p.title}
                    </button>
                  </td>
                  <td className="py-3 px-4 text-[#5F5B70]">
                    {p.genre} • {p.artStyle}
                  </td>
                  <td className="py-3 px-4 font-bold text-[#252238]">
                    {p.pageCount} Pages
                  </td>
                  <td className="py-3 px-4">
                    <Badge status={p.visibility} variant="outline" />
                  </td>
                  <td className="py-3 px-4 text-right">
                    <InkButton
                      size="sm"
                      variant="secondary"
                      onClick={() => onOpenProject(p.id)}
                    >
                      Open
                    </InkButton>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Delete Dialog */}
      <ConfirmDialog
        isOpen={Boolean(projectToDelete)}
        title="Delete Comic?"
        message={`Are you sure you want to delete "${projectToDelete?.title}"?`}
        confirmLabel="Delete"
        cancelLabel="Cancel"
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
