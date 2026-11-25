/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import {
  Search,
  BookOpen,
  Eye,
  Filter,
  Layers,
  ArrowRight
} from 'lucide-react';
import { ComicProject } from '../../types/comic';
import { ComicReaderModal } from './ComicReaderModal';
import { InkButton } from '../common/InkButton';
import { Badge } from '../common/Badge';
import { comicApi } from '../../services/comicApi';

interface ExploreViewProps {
  comics?: ComicProject[];
  onOpenInEditor?: (id: string) => void;
}

export const ExploreView: React.FC<ExploreViewProps> = ({
  comics = [],
  onOpenInEditor,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedGenre, setSelectedGenre] = useState<string>('all');
  const [selectedLanguage, setSelectedLanguage] = useState<string>('all');
  const [readingComic, setReadingComic] = useState<ComicProject | null>(null);
  const [remoteComics, setRemoteComics] = useState<ComicProject[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    comicApi.explore({ search: searchQuery, genre: selectedGenre }).then((items) => {
      if (active) { setRemoteComics(items); setError(null); }
    }).catch((err: any) => { if (active) setError(err?.message || 'Unable to load public comics'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [searchQuery, selectedGenre]);

  const publicComics = remoteComics.length || loading || error ? remoteComics : comics.filter((c) => c.visibility === 'public' && c.generationStatus === 'completed');
  const openReader = async (comic: ComicProject) => {
    try { setReadingComic(await comicApi.getPublic(comic.id)); }
    catch (err: any) { setError(err?.message || 'Unable to open this public comic'); }
  };

  const filteredComics = publicComics.filter((c) => {
    const matchesSearch =
      c.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (c.ownerName || '').toLowerCase().includes(searchQuery.toLowerCase());

    const matchesGenre = selectedGenre === 'all' || c.genre === selectedGenre;
    const matchesLang =
      selectedLanguage === 'all' || c.dialogueLanguage === selectedLanguage;

    return matchesSearch && matchesGenre && matchesLang;
  });

  const featuredComic = filteredComics.length > 0 ? filteredComics[0] : null;
  const compactComics = filteredComics.slice(1);

  return (
    <div className="max-w-7xl mx-auto p-4 lg:p-8 space-y-8 select-none">
      {/* Header */}
      <div className="space-y-1">
        <h2 className="text-2xl font-black text-[#252238] tracking-tight">
          Explore Public Comics
        </h2>
        <p className="text-xs text-[#5F5B70] max-w-[65ch]">
          Community anthology of university FYP comics. Pure reading experience without comments or metrics.
        </p>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-[#FFFFFF] border-2 border-[#252238] rounded p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-[2px_2px_0px_#252238]">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#5F5B70] absolute left-3 top-3" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by title or author name…"
            className="w-full pl-9 pr-3 py-2 bg-[#FFFDF7] border-2 border-[#252238] rounded text-xs text-[#252238] font-medium"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="text-xs font-black text-[#5F5B70]">Genre:</span>
            <select
              value={selectedGenre}
              onChange={(e) => setSelectedGenre(e.target.value)}
              className="px-2.5 py-1.5 bg-[#FFFDF7] border-2 border-[#252238] rounded text-xs font-bold text-[#252238]"
            >
              <option value="all">All Genres</option>
              <option value="Horror">Horror</option>
              <option value="Fantasy">Fantasy</option>
              <option value="Comedy">Comedy</option>
              <option value="Adventure">Adventure</option>
              <option value="Drama">Drama</option>
            </select>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-black text-[#5F5B70]">Language:</span>
            <select
              value={selectedLanguage}
              onChange={(e) => setSelectedLanguage(e.target.value)}
              className="px-2.5 py-1.5 bg-[#FFFDF7] border-2 border-[#252238] rounded text-xs font-bold text-[#252238]"
            >
              <option value="all">All Languages</option>
              <option value="english">English</option>
              <option value="roman_urdu">Roman Urdu</option>
              <option value="urdu_script">Urdu Script (اردو)</option>
            </select>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="p-12 text-center bg-[#FFFFFF] border-2 border-[#252238] rounded"><p className="text-sm font-bold text-[#252238]">Loading public comics…</p></div>
      ) : error ? (
        <div className="p-12 text-center bg-[#FFFFFF] border-2 border-[#252238] rounded"><p className="text-sm font-bold text-[#252238]">{error}</p></div>
      ) : filteredComics.length === 0 ? (
        <div className="p-12 text-center bg-[#FFFFFF] border-2 border-[#252238] rounded">
          <p className="text-sm font-bold text-[#252238]">No published comics found matching criteria.</p>
        </div>
      ) : (
        <div className="space-y-8">
          {/* Varied cover sizes: One featured cover large! */}
          {featuredComic && (
            <section className="space-y-3">
              <span className="text-xs font-black uppercase tracking-wider text-[#5F5B70]">
                Featured Title • Front Cover
              </span>

              <div className="bg-[#FFFFFF] border-2 border-[#252238] shadow-[4px_4px_0px_#252238] rounded p-6 sm:p-8 flex flex-col md:flex-row gap-8 items-start">
                {/* Large Featured Cover */}
                <div
                  onClick={() => void openReader(featuredComic)}
                  className="w-full md:w-72 aspect-[3/4] bg-[#F3EFE4] border-2 border-[#252238] rounded-xs shrink-0 overflow-hidden relative shadow-[4px_4px_0px_#252238] cursor-pointer group"
                >
                  {featuredComic.coverImageUrl ? (
                    <img
                      src={featuredComic.coverImageUrl}
                      alt={featuredComic.title}
                      className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-105"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center font-black">
                      Cover
                    </div>
                  )}
                  <div className="absolute top-2 left-2">
                    <span className="px-2 py-0.5 bg-[#FFD447] border border-[#252238] text-[10px] font-black uppercase tracking-wider rounded">
                      Featured
                    </span>
                  </div>
                </div>

                {/* Details */}
                <div className="flex-1 flex flex-col justify-between self-stretch">
                  <div>
                    <div className="flex items-center gap-2 mb-2 text-xs font-bold text-[#5F5B70]">
                      <span>{featuredComic.genre}</span>
                      <span>•</span>
                      <span>{featuredComic.artStyle}</span>
                      <span>•</span>
                      <span className="uppercase">{featuredComic.readingDirection}</span>
                    </div>

                    <h3 className="text-2xl sm:text-3xl font-black text-[#252238] tracking-tight mb-2">
                      {featuredComic.title}
                    </h3>

                    <div className="text-xs font-bold text-[#252238] mb-4">
                      Author: <span className="text-[#5F5B70]">{featuredComic.ownerName || 'Hamza Tariq'}</span>
                    </div>

                    <p className="text-xs text-[#5F5B70] leading-relaxed line-clamp-4 max-w-[65ch] mb-6">
                      {featuredComic.refinedStory || featuredComic.originalStory}
                    </p>

                    <div className="flex items-center gap-4 text-xs font-bold text-[#5F5B70] mb-6">
                      <span className="inline-flex items-center gap-1.5">
                        <Layers className="w-4 h-4 text-[#252238]" />
                        <strong>{featuredComic.pageCount}</strong> Pages
                      </span>
                      <span>•</span>
                      <span>Dialogue: <strong>{featuredComic.dialogueLanguage}</strong></span>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 pt-4 border-t-2 border-[#F3EFE4]">
                    <InkButton
                      variant="primary"
                      size="md"
                      icon={<BookOpen className="w-4 h-4" />}
                      onClick={() => void openReader(featuredComic)}
                    >
                      Read Comic Book
                    </InkButton>

                    {onOpenInEditor && (
                      <InkButton
                        variant="secondary"
                        size="md"
                        onClick={() => onOpenInEditor(featuredComic.id)}
                      >
                        Inspect in Editor
                      </InkButton>
                    )}
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* Compact Covers for others */}
          {compactComics.length > 0 && (
            <section className="space-y-4 pt-4">
              <span className="text-xs font-black uppercase tracking-wider text-[#5F5B70]">
                More Published Stories ({compactComics.length})
              </span>

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-6">
                {compactComics.map((comic) => (
                  <div
                    key={comic.id}
                    className="bg-[#FFFFFF] border-2 border-[#252238] rounded shadow-[2px_2px_0px_#252238] overflow-hidden flex flex-col justify-between group"
                  >
                    <div
                      onClick={() => void openReader(comic)}
                      className="aspect-[3/4] bg-[#F3EFE4] border-b-2 border-[#252238] relative cursor-pointer overflow-hidden"
                    >
                      {comic.coverImageUrl ? (
                        <img
                          src={comic.coverImageUrl}
                          alt={comic.title}
                          className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-105"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-xs font-black">
                          {comic.title}
                        </div>
                      )}
                      <div className="absolute bottom-2 right-2">
                        <span className="px-1.5 py-0.5 bg-[#FFFDF7] border border-[#252238] text-[9px] font-black uppercase rounded">
                          {comic.pageCount}P
                        </span>
                      </div>
                    </div>

                    <div className="p-3 space-y-2 flex-1 flex flex-col justify-between">
                      <div>
                        <h4
                          onClick={() => void openReader(comic)}
                          className="font-black text-xs text-[#252238] hover:underline cursor-pointer truncate"
                        >
                          {comic.title}
                        </h4>
                        <div className="text-[10px] text-[#5F5B70] mt-0.5">
                          {comic.genre} • {comic.ownerName || 'Author'}
                        </div>
                      </div>

                      <InkButton
                        size="sm"
                        variant="secondary"
                        className="w-full"
                        onClick={() => void openReader(comic)}
                      >
                        Read
                      </InkButton>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* Reader Modal */}
      {readingComic && (
        <ComicReaderModal
          comic={readingComic}
          onClose={() => setReadingComic(null)}
        />
      )}
    </div>
  );
};
