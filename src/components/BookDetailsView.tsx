import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Compass,
  Headphones,
  Layers,
  Palette,
  Pause,
  Play,
  Sparkles,
  Trash2,
  Upload,
  Volume2,
  Wand2,
} from 'lucide-react';
import type { BookRecord, BookStatus, SeriesDetailRecord, SpineAcquisitionData } from '../types.ts';

interface BookDetailsViewProps {
  book: BookRecord;
  cachedSeries?: SeriesDetailRecord;
  activeAudioId: string | null;
  onBack: () => void;
  onUpdateBook: (bookId: string, updates: Partial<BookRecord>) => void;
  onToggleFavourite: (bookId: string) => void;
  onTrashBook: (bookId: string) => void;
  onToggleAudio: (bookId: string) => void;
  onOpenSeriesDetails: (series: SeriesDetailRecord | { seriesName?: string; bookTitle: string; author: string }) => void;
  onFindSimilar: (book: BookRecord) => void;
  onRunR02Spine: (
    book: BookRecord,
    method: 'auto' | 'photo' | 'upload' | 'designed',
    file?: File
  ) => Promise<SpineAcquisitionData>;
}

const MODE_LIST = ['PDF', 'EPUB', 'Audiobook', 'Standard TTS', 'AI Multi-Voice'] as const;

export const BookDetailsView: React.FC<BookDetailsViewProps> = ({
  book,
  cachedSeries,
  activeAudioId,
  onBack,
  onUpdateBook,
  onToggleFavourite,
  onTrashBook,
  onToggleAudio,
  onOpenSeriesDetails,
  onFindSimilar,
  onRunR02Spine,
}) => {
  const [notesDraft, setNotesDraft] = useState(book.notes || '');
  const [reviewDraft, setReviewDraft] = useState(book.userReview || '');
  const [readerOpen, setReaderOpen] = useState<'PDF' | 'EPUB' | null>(null);
  const [ttsSpeaking, setTtsSpeaking] = useState(false);
  const [ttsRate, setTtsRate] = useState(1.0);
  const [multiVoiceOpen, setMultiVoiceOpen] = useState(false);
  const [spineBusy, setSpineBusy] = useState(false);
  const [recognizingSeries, setRecognizingSeries] = useState(false);

  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setNotesDraft(book.notes || '');
    setReviewDraft(book.userReview || '');
  }, [book.id, book.notes, book.userReview]);

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const pct = Math.min(100, Math.round((book.currentPage / Math.max(1, book.pages)) * 100));
  const isAudioPlaying = activeAudioId === book.id;

  const handleToggleTts = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    if (ttsSpeaking) {
      window.speechSynthesis.cancel();
      setTtsSpeaking(false);
      return;
    }
    window.speechSynthesis.cancel();
    const textToRead = `${book.title}, by ${book.author}. ${
      book.backCoverText || book.notes || 'Reading in your Booklynn sanctuary.'
    }`;
    const utter = new SpeechSynthesisUtterance(textToRead);
    utter.rate = ttsRate;
    utter.onend = () => setTtsSpeaking(false);
    utter.onerror = () => setTtsSpeaking(false);
    setTtsSpeaking(true);
    window.speechSynthesis.speak(utter);
  };

  const handleSpineMethod = async (method: 'auto' | 'photo' | 'upload' | 'designed', file?: File) => {
    setSpineBusy(true);
    try {
      await onRunR02Spine(book, method, file);
    } finally {
      setSpineBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header Controls */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="clay-press px-3.5 py-2 rounded-2xl text-xs font-semibold inline-flex items-center gap-1.5"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back</span>
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onFindSimilar(book)}
            className="clay-press px-3.5 py-2 rounded-2xl text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Compass className="w-3.5 h-3.5 text-[var(--accent-walnut)]" />
            <span>Find Similar</span>
          </button>
          <button
            type="button"
            onClick={() => onToggleFavourite(book.id)}
            className={`clay-press px-3 py-2 rounded-2xl text-sm ${
              book.favourite ? 'text-[#6B2D25]' : 'text-[var(--text-muted)]'
            }`}
            aria-label="Toggle favourite"
          >
            {book.favourite ? '♥' : '♡'}
          </button>
          <button
            type="button"
            onClick={() => {
              onTrashBook(book.id);
              onBack();
            }}
            className="clay-press px-3 py-2 rounded-2xl text-xs text-[var(--accent-oxblood)] inline-flex items-center gap-1"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Trash</span>
          </button>
        </div>
      </div>

      {/* Main Volume Hero Card */}
      <div className="clay-surface p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row gap-5">
          <div
            className="book-25d relative w-36 h-52 mx-auto sm:mx-0 shrink-0 flex flex-col justify-end p-3 text-[#FBF8F3]"
            style={{ background: book.spineData?.spineColor || book.color }}
          >
            {book.coverUrl ? (
              <img
                src={book.coverUrl}
                alt={book.title}
                referrerPolicy="no-referrer"
                className="absolute inset-0 w-full h-full object-cover"
              />
            ) : (
              <span className="font-editorial font-bold text-sm leading-snug">{book.title}</span>
            )}
          </div>

          <div className="flex-1 min-w-0 space-y-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="clay-sand px-2.5 py-0.5 rounded-lg text-[11px] font-medium">{book.genre}</span>
                {book.verificationStatus && (
                  <span
                    className={`font-mono-stat text-[10px] uppercase px-2 py-0.5 rounded-full ${
                      book.verificationStatus === 'verified'
                        ? 'bg-[#384F3E] text-[#FBF8F3]'
                        : 'clay-recess text-[var(--text-muted)]'
                    }`}
                  >
                    {book.verificationStatus}
                  </span>
                )}
              </div>
              <h1 className="font-editorial text-2xl sm:text-3xl font-bold text-[var(--text-heading)] leading-tight">
                {book.title}
              </h1>
              <p className="text-sm font-medium text-[var(--text-muted)]">{book.author}</p>
            </div>

            {/* Series Link or Automatic Series Recognition Trigger */}
            <div className="flex flex-wrap items-center gap-2">
              {book.series ? (
                <button
                  type="button"
                  onClick={() =>
                    onOpenSeriesDetails(
                      cachedSeries || {
                        seriesName: book.series!,
                        bookTitle: book.title,
                        author: book.author,
                      }
                    )
                  }
                  className="clay-honey px-3.5 py-2 rounded-xl text-xs font-semibold text-[var(--accent-walnut)] inline-flex items-center gap-1.5"
                >
                  <Layers className="w-4 h-4" />
                  <span>
                    {book.series}
                    {book.seriesPosition ? ` · Book ${book.seriesPosition}` : ''} · View Complete Series →
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={recognizingSeries}
                  onClick={async () => {
                    setRecognizingSeries(true);
                    try {
                      onOpenSeriesDetails({ bookTitle: book.title, author: book.author });
                    } finally {
                      setRecognizingSeries(false);
                    }
                  }}
                  className="clay-press px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[var(--accent-brass)]" />
                  <span>{recognizingSeries ? 'Checking Series...' : 'Identify & View Series'}</span>
                </button>
              )}
            </div>

            {/* Verified Catalogue Metadata Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 font-mono-stat text-[10.5px]">
              <div className="clay-recess rounded-xl p-2">ISBN: {book.isbn || 'Unavailable'}</div>
              <div className="clay-recess rounded-xl p-2">Publisher: {book.publisher || 'Unavailable'}</div>
              <div className="clay-recess rounded-xl p-2">Published: {book.publicationDate || 'Unavailable'}</div>
              <div className="clay-recess rounded-xl p-2">Edition: {book.edition || 'Standard'}</div>
              <div className="clay-recess rounded-xl p-2">Language: {book.language || 'EN'}</div>
              <div className="clay-recess rounded-xl p-2">
                Audiobook: {book.audiobookAvailable ? 'Available' : 'E-book / Print'}
              </div>
            </div>

            {book.tropes && book.tropes.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {book.tropes.map((t) => (
                  <span key={t} className="clay-lavender px-2.5 py-1 rounded-xl text-[11px] font-medium">
                    {t}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* 5 Synchronized Reading / Listening Modes */}
        <div className="space-y-2 pt-2 border-t border-[var(--warm-border)]">
          <p className="text-xs font-semibold text-[var(--text-heading)]">Synchronized Reading &amp; Audio Modes</p>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            {MODE_LIST.map((m) => {
              const active =
                (m === 'Audiobook' && isAudioPlaying) ||
                (m === 'Standard TTS' && ttsSpeaking) ||
                (m === 'AI Multi-Voice' && multiVoiceOpen);
              return (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    if (m === 'PDF' || m === 'EPUB') setReaderOpen(m);
                    if (m === 'Audiobook') onToggleAudio(book.id);
                    if (m === 'Standard TTS') handleToggleTts();
                    if (m === 'AI Multi-Voice') setMultiVoiceOpen((v) => !v);
                  }}
                  className={`py-2.5 px-3 rounded-2xl text-xs font-semibold flex items-center justify-center gap-1.5 min-h-[42px] ${
                    active ? 'clay-walnut-press' : 'clay-press'
                  }`}
                >
                  {m === 'PDF' || m === 'EPUB' ? <BookOpen className="w-3.5 h-3.5" /> : null}
                  {m === 'Audiobook' ? <Headphones className="w-3.5 h-3.5" /> : null}
                  {m === 'Standard TTS' ? (ttsSpeaking ? <Pause className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />) : null}
                  {m === 'AI Multi-Voice' ? <Wand2 className="w-3.5 h-3.5" /> : null}
                  <span>{m}</span>
                </button>
              );
            })}
          </div>

          {ttsSpeaking && (
            <div className="clay-sage rounded-2xl p-3 flex items-center justify-between text-xs">
              <span className="font-medium">Standard TTS Reading Aloud ({ttsRate}x)</span>
              <div className="flex items-center gap-2">
                {[0.85, 1.0, 1.25, 1.5].map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setTtsRate(r)}
                    className={`px-2 py-1 rounded-lg font-mono-stat text-[10px] ${
                      ttsRate === r ? 'clay-walnut-press' : 'clay-press'
                    }`}
                  >
                    {r}x
                  </button>
                ))}
              </div>
            </div>
          )}

          {multiVoiceOpen && (
            <div className="clay-lavender rounded-2xl p-3.5 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <p className="font-semibold text-[var(--text-heading)]">AI Multi-Voice Cast Profile</p>
                <span className="font-mono-stat text-[10px]">Synced at page {book.currentPage}</span>
              </div>
              <p className="text-[var(--text-muted)]">
                Narrator Voice: Warm British Baritone · Dialogue Voices: 3 Character Profiles Assigned.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Progress, Status & Personalization */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="clay-surface p-5 space-y-4">
          <h2 className="font-editorial text-lg font-semibold text-[var(--text-heading)]">Reading Progress</h2>

          <div className="flex flex-wrap gap-1.5">
            {(['reading', 'tbr', 'completed', 'listening', 'onhold', 'dnf'] as BookStatus[]).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() =>
                  onUpdateBook(book.id, {
                    status: st,
                    currentPage: st === 'completed' ? book.pages : book.currentPage,
                  })
                }
                className={`px-3 py-1.5 rounded-xl text-xs uppercase font-semibold ${
                  book.status === st ? 'clay-walnut-press' : 'clay-press'
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-mono-stat text-[var(--text-muted)]">
                Page {book.currentPage} of {book.pages}
              </span>
              <span className="font-mono-stat font-bold text-[#384F3E] dark:text-[#6D8C74]">{pct}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={Math.max(1, book.pages)}
              value={book.currentPage}
              onChange={(e) => {
                const val = Number(e.target.value);
                onUpdateBook(book.id, {
                  currentPage: val,
                  status: val >= book.pages ? 'completed' : book.status === 'tbr' && val > 0 ? 'reading' : book.status,
                });
              }}
              className="w-full accent-[#7A4E2E]"
            />
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-[var(--warm-border)] text-xs">
            <span className="font-semibold">Rating</span>
            <div className="flex gap-1">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => onUpdateBook(book.id, { rating: star })}
                  className={`text-lg px-1 ${
                    star <= Math.round(book.rating) ? 'text-[#C29B47]' : 'text-[var(--text-muted)] opacity-40'
                  }`}
                >
                  ★
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold">Marked as Reread</span>
            <button
              type="button"
              onClick={() => onUpdateBook(book.id, { reread: !book.reread })}
              className={`px-3 py-1 rounded-xl font-semibold ${book.reread ? 'clay-sage' : 'clay-recess'}`}
            >
              {book.reread ? 'Yes · Rereading' : 'No'}
            </button>
          </div>
        </div>

        {/* R02 Spine Acquisition Pipeline Card */}
        <div className="clay-surface p-5 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-editorial text-lg font-semibold text-[var(--text-heading)] flex items-center gap-2">
              <Palette className="w-4 h-4 text-[var(--accent-walnut)]" />
              <span>R02 Spine &amp; Physical Model</span>
            </h2>
            <span
              className={`font-mono-stat text-[10px] px-2.5 py-0.5 rounded-full ${
                book.spineData?.verifiedAuthentic ? 'bg-[#384F3E] text-[#FBF8F3]' : 'clay-honey text-[var(--accent-walnut)]'
              }`}
            >
              {book.spineData?.method || 'Method D (Designed Spine)'}
            </span>
          </div>

          <div className="clay-recess rounded-2xl p-3 flex items-center gap-3.5">
            <div
              className="w-8 h-24 rounded-md shadow-md flex items-center justify-center shrink-0"
              style={{
                background: book.spineData?.spineColor || book.color,
                borderLeft: `3px solid ${book.spineData?.accentColor || '#C29B47'}`,
              }}
            >
              <span
                className="text-[7px] font-bold uppercase tracking-wider"
                style={{ writingMode: 'vertical-rl', color: book.spineData?.textColor || '#FBF8F3' }}
              >
                {book.title.slice(0, 18)}
              </span>
            </div>
            <div className="text-[11px] space-y-1 font-mono-stat">
              <p className="font-sans font-semibold text-xs text-[var(--text-heading)]">
                {book.spineData?.editionLabel || book.edition || 'Standard Edition'}
              </p>
              <p className="text-[var(--text-muted)]">
                Dimensions:{' '}
                {book.spineData
                  ? `${book.spineData.physicalDimensions.heightMm} × ${book.spineData.physicalDimensions.widthMm} × ${book.spineData.physicalDimensions.depthMm} mm`
                  : `224 × 148 × ${Math.max(18, Math.round(book.pages / 14 + 6))} mm`}
                {book.spineData?.physicalDimensions.estimated ? ' (est.)' : ''}
              </p>
              <p className="text-[var(--text-muted)]">
                Authentic Artwork: {book.spineData?.verifiedAuthentic ? 'Verified' : 'Designed Fallback (Labeled)'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 text-[11px]">
            <button
              type="button"
              disabled={spineBusy}
              onClick={() => void handleSpineMethod('auto')}
              className="clay-press py-2 px-2.5 rounded-xl font-semibold"
            >
              Auto Edition (A)
            </button>
            <button
              type="button"
              disabled={spineBusy}
              onClick={() => photoInputRef.current?.click()}
              className="clay-press py-2 px-2.5 rounded-xl font-semibold inline-flex items-center justify-center gap-1"
            >
              <Upload className="w-3 h-3" />
              <span>Spine Photo (B)</span>
            </button>
            <button
              type="button"
              disabled={spineBusy}
              onClick={() => uploadInputRef.current?.click()}
              className="clay-press py-2 px-2.5 rounded-xl font-semibold inline-flex items-center justify-center gap-1"
            >
              <Upload className="w-3 h-3" />
              <span>Image Upload (C)</span>
            </button>
            <button
              type="button"
              disabled={spineBusy}
              onClick={() => void handleSpineMethod('designed')}
              className="clay-press py-2 px-2.5 rounded-xl font-semibold"
            >
              Designed Spine (D)
            </button>
          </div>
          <input
            ref={photoInputRef}
            type="file"
            accept="image/*"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void handleSpineMethod('photo', file);
              e.target.value = '';
            }}
            className="hidden"
          />
          <input
            ref={uploadInputRef}
            type="file"
            accept="image/*"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void handleSpineMethod('upload', file);
              e.target.value = '';
            }}
            className="hidden"
          />
        </div>
      </div>

      {/* Synopsis, Notes & Review */}
      <div className="clay-surface p-5 space-y-3 text-xs">
        <h2 className="font-editorial text-lg font-semibold text-[var(--text-heading)]">Synopsis, Notes &amp; Review</h2>
        {book.backCoverText && (
          <p className="clay-recess rounded-2xl p-3.5 leading-relaxed text-[var(--text-body)]">{book.backCoverText}</p>
        )}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label className="font-semibold">Personal Notes</label>
            <textarea
              rows={3}
              value={notesDraft}
              onChange={(e) => setNotesDraft(e.target.value)}
              onBlur={() => onUpdateBook(book.id, { notes: notesDraft })}
              className="clay-recess w-full rounded-2xl p-3 outline-none"
            />
          </div>
          <div className="space-y-1.5">
            <label className="font-semibold">Reader Review</label>
            <textarea
              rows={3}
              value={reviewDraft}
              onChange={(e) => setReviewDraft(e.target.value)}
              onBlur={() => onUpdateBook(book.id, { userReview: reviewDraft })}
              placeholder="Write your thoughts..."
              className="clay-recess w-full rounded-2xl p-3 outline-none"
            />
          </div>
        </div>
      </div>

      {/* 2D Reader Modal (PDF / EPUB Synced Mode) */}
      {readerOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="clay-surface w-full max-w-[600px] max-h-[88vh] flex flex-col p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <span className="font-mono-stat text-[10px] uppercase text-[var(--accent-walnut)] font-bold">
                  {readerOpen} Synchronized Reader
                </span>
                <h3 className="font-editorial text-lg font-bold text-[var(--text-heading)]">{book.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setReaderOpen(null)}
                className="clay-press w-8 h-8 rounded-xl font-bold"
              >
                ✕
              </button>
            </div>
            <div className="clay-recess rounded-2xl p-5 flex-1 overflow-y-auto font-editorial text-base leading-relaxed space-y-3">
              <p className="font-mono-stat text-[11px] text-[var(--text-muted)]">
                Chapter Sync · Page {book.currentPage} of {book.pages}
              </p>
              <p>
                {book.backCoverText ||
                  book.notes ||
                  `Opened ${book.title} in Warm Academia ${readerOpen} reader view. Page position is synchronized across reading and audio formats.`}
              </p>
            </div>
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => onUpdateBook(book.id, { currentPage: Math.max(0, book.currentPage - 10) })}
                className="clay-press px-4 py-2 rounded-xl text-xs font-semibold"
              >
                ← Prev 10 Pages
              </button>
              <button
                type="button"
                onClick={() =>
                  onUpdateBook(book.id, {
                    currentPage: Math.min(book.pages, book.currentPage + 10),
                    status: book.status === 'tbr' ? 'reading' : book.status,
                  })
                }
                className="clay-walnut-press px-4 py-2 rounded-xl text-xs font-semibold"
              >
                Next 10 Pages →
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
