import React, { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { ComicProject } from '../../types/comic';
import { comicApi } from '../../services/comicApi';
import { ComicReaderModal } from './ComicReaderModal';

export const PublicComicReaderPage: React.FC<{ comicId: string }> = ({ comicId }) => {
  const [comic, setComic] = useState<ComicProject | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { comicApi.getPublic(comicId).then(setComic).catch((err: any) => setError(err?.message || 'Comic not found')); }, [comicId]);
  if (error) return <div className="min-h-screen bg-[#FFFDF7] flex items-center justify-center text-sm font-bold text-[#252238]">{error}</div>;
  if (!comic) return <div className="min-h-screen bg-[#FFFDF7] flex items-center justify-center"><Loader2 className="w-8 h-8 animate-spin text-[#252238]" /></div>;
  return <ComicReaderModal comic={comic} onClose={() => window.history.back()} />;
};
