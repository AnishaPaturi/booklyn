import React from 'react';
import { Sparkles, Compass, BookOpen, Headphones, Bell, ArrowRight, Layers } from 'lucide-react';
import type {
  BookRecord,
  DiscoveredBookResult,
  FollowedItem,
  SeriesDetailRecord,
  UserProfile,
} from '../types.ts';
import { computeSeriesProgress } from '../utils/libraryHelpers.ts';

interface HomeViewProps {
  user: UserProfile;
  weekDays: Array<{ day: string; date: number; opened: boolean }>;
  books: BookRecord[];
  followed: FollowedItem[];
  cachedSeries: SeriesDetailRecord[];
  recommendations: DiscoveredBookResult[];
  recsLoading: boolean;
  activeAudioId: string | null;
  onToggleStreakDay: (index: number) => void;
  onLogPages: (bookId: string, delta: number) => void;
  onToggleAudio: (bookId: string) => void;
  onOpenBookDetails: (bookId: string) => void;
  onOpenDiscover: (initialTab?: 'search' | 'forYou' | 'upcoming', presetQuery?: string) => void;
  onOpenSeriesDetails: (series: SeriesDetailRecord | { seriesName: string; bookTitle?: string; author?: string }) => void;
  onRefreshRecommendations: () => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  user,
  weekDays,
  books,
  followed,
  cachedSeries,
  recommendations,
  recsLoading,
  activeAudioId,
  onToggleStreakDay,
  onLogPages,
  onToggleAudio,
  onOpenBookDetails,
  onOpenDiscover,
  onOpenSeriesDetails,
  onRefreshRecommendations,
}) => {
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good Morning' : hour < 17 ? 'Good Afternoon' : 'Good Evening';
  const openedCount = weekDays.filter((d) => d.opened).length;

  const activeBooks = books.filter((b) => !b.deletedAt);
  const readingBooks = activeBooks.filter((b) => b.status === 'reading');
  const listeningBooks = activeBooks.filter((b) => b.status === 'listening');

  // Identify unfinished series from the user's library
  const seriesInLibrary = Array.from(
    new Set(activeBooks.filter((b) => b.series && b.series.trim()).map((b) => b.series!.trim()))
  );

  const todayFormatted = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });

  return (
    <div className="space-y-5">
      {/* Welcome Back Banner + Discover Launch */}
      <div className="clay-surface clay-honey p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="space-y-1.5">
          <p className="font-editorial text-[22px] sm:text-[26px] leading-snug font-semibold text-[var(--text-heading)]">
            Welcome back, {greeting}, {user.name}
          </p>
          <p className="font-mono-stat text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
            {todayFormatted}
          </p>
          <p className="text-[13.5px] font-medium text-[var(--accent-walnut)] pt-0.5">
            Let&apos;s read some books and uncover your next series
          </p>
        </div>

        <button
          type="button"
          onClick={() => onOpenDiscover('search')}
          className="clay-walnut-press px-4 py-3 rounded-2xl text-xs font-semibold flex items-center justify-center gap-2 shrink-0 whitespace-nowrap min-h-[44px]"
        >
          <Compass className="w-4 h-4" />
          <span>Discover Books &amp; Series</span>
        </button>
      </div>

      {/* Desktop 2-column grid for Streak + Active Reading/Listening */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
        {/* Left Column: Streak & Currently Reading */}
        <div className="space-y-5">
          <div className="clay-surface p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-2.5">
                  <h2 className="font-editorial text-lg font-semibold text-[var(--text-heading)]">
                    Reading Streak
                  </h2>
                  <span className="font-mono-stat text-xs font-semibold text-[#384F3E] dark:text-[#6D8C74]">
                    · {openedCount} Days
                  </span>
                </div>
                <p className="text-xs text-[var(--text-muted)]">Tap any day tag to toggle check-in</p>
              </div>
            </div>

            <div className="grid grid-cols-7 gap-1.5">
              {weekDays.map((item, idx) => (
                <button
                  key={item.day}
                  type="button"
                  onClick={() => onToggleStreakDay(idx)}
                  className={`rounded-2xl py-2.5 px-1 flex flex-col items-center gap-1 transition-transform active:scale-95 min-h-[54px] ${
                    item.opened
                      ? 'bg-[#384F3E] text-[#FBF8F3] shadow-sm'
                      : 'bg-[#6B2D25]/90 text-[#FBF8F3] opacity-90'
                  }`}
                >
                  <span className="text-[10px] font-semibold uppercase">{item.day}</span>
                  <span className="font-mono-stat text-xs font-bold">{item.date}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="clay-surface p-5 space-y-3.5">
            <div className="flex items-center justify-between">
              <h2 className="font-editorial text-lg font-semibold text-[var(--text-heading)] flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-[var(--accent-walnut)]" />
                <span>Currently Reading</span>
              </h2>
              <span className="font-mono-stat text-xs text-[var(--text-muted)]">
                {readingBooks.length} {readingBooks.length === 1 ? 'Book' : 'Books'}
              </span>
            </div>

            {readingBooks.length === 0 ? (
              <div className="clay-recess rounded-2xl p-4 text-center space-y-2">
                <p className="text-xs text-[var(--text-muted)]">No active reading volumes right now.</p>
                <button
                  type="button"
                  onClick={() => onOpenDiscover('forYou')}
                  className="clay-press px-3.5 py-2 rounded-xl text-xs font-semibold"
                >
                  Find Next Read
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {readingBooks.map((b) => {
                  const pct = Math.min(100, Math.round((b.currentPage / Math.max(1, b.pages)) * 100));
                  return (
                    <div
                      key={b.id}
                      onClick={() => onOpenBookDetails(b.id)}
                      className="clay-sand rounded-2xl p-3 flex items-center gap-3 cursor-pointer hover:brightness-[0.99] transition"
                    >
                      <div
                        className="book-25d w-12 h-16 shrink-0 flex items-end p-1.5 text-[8px] font-bold text-[#FBF8F3]"
                        style={{ background: b.color }}
                      >
                        {b.coverUrl ? (
                          <img
                            src={b.coverUrl}
                            alt={b.title}
                            referrerPolicy="no-referrer"
                            className="absolute inset-0 w-full h-full object-cover"
                          />
                        ) : (
                          <span className="line-clamp-2 leading-tight">{b.title}</span>
                        )}
                      </div>

                      <div className="flex-1 min-w-0 space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-editorial font-semibold text-sm text-[var(--text-heading)] truncate">
                              {b.title}
                            </p>
                            <p className="text-[11px] text-[var(--text-muted)] truncate">
                              {b.author}
                              {b.series ? ` · ${b.series}${b.seriesPosition ? ` #${b.seriesPosition}` : ''}` : ''}
                            </p>
                          </div>
                          <span className="font-mono-stat text-[11px] font-semibold text-[#384F3E] dark:text-[#6D8C74]">
                            {pct}%
                          </span>
                        </div>
                        <div className="w-full h-2 rounded-full clay-recess overflow-hidden">
                          <div className="h-full bg-[#384F3E] rounded-full transition-all" style={{ width: `${pct}%` }} />
                        </div>
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-mono-stat text-[var(--text-muted)]">
                            p. {b.currentPage}/{b.pages}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onLogPages(b.id, 15);
                            }}
                            className="clay-press px-2.5 py-1 rounded-xl font-semibold text-[10px]"
                          >
                            +15 pages
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Currently Listening + Continue Series & Upcoming */}
        <div className="space-y-5">
          <div className="clay-surface p-5 space-y-3.5">
            <div className="flex items-center justify-between">
              <h2 className="font-editorial text-lg font-semibold text-[var(--text-heading)] flex items-center gap-2">
                <Headphones className="w-4 h-4 text-[var(--accent-plum)]" />
                <span>Currently Listening</span>
              </h2>
              <span className="font-mono-stat text-xs text-[var(--text-muted)]">
                {listeningBooks.length} {listeningBooks.length === 1 ? 'Audiobook' : 'Audiobooks'}
              </span>
            </div>

            <div className="space-y-3">
              {listeningBooks.map((a) => {
                const isPlaying = activeAudioId === a.id;
                return (
                  <div
                    key={a.id}
                    onClick={() => onOpenBookDetails(a.id)}
                    className="clay-lavender rounded-2xl p-3 flex items-center gap-3 cursor-pointer"
                  >
                    <div
                      className="book-25d w-12 h-12 shrink-0 flex items-center justify-center text-base text-[#FBF8F3]"
                      style={{ background: a.color }}
                    >
                      {a.coverUrl ? (
                        <img
                          src={a.coverUrl}
                          alt={a.title}
                          referrerPolicy="no-referrer"
                          className="absolute inset-0 w-full h-full object-cover"
                        />
                      ) : (
                        '🎧'
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-editorial font-semibold text-sm text-[var(--text-heading)] truncate">
                        {a.title}
                      </p>
                      <p className="text-[11px] text-[var(--text-muted)] truncate">
                        {a.author} · {a.durationLeft || 'In Progress'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleAudio(a.id);
                      }}
                      className="clay-walnut-press w-10 h-10 rounded-2xl flex items-center justify-center text-xs shrink-0"
                    >
                      {isPlaying ? '⏸' : '▶'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Series Progress & Continue Series Card */}
          <div className="clay-surface p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-editorial text-lg font-semibold text-[var(--text-heading)] flex items-center gap-2">
                <Layers className="w-4 h-4 text-[var(--accent-walnut)]" />
                <span>Your Series Journeys</span>
              </h2>
              <button
                type="button"
                onClick={() => onOpenDiscover('search', 'Find all books in the Empyrean series')}
                className="text-xs font-semibold text-[var(--accent-walnut)] hover:underline whitespace-nowrap"
              >
                Explore Series →
              </button>
            </div>

            <div className="space-y-2.5">
              {seriesInLibrary.map((sName) => {
                const cached = cachedSeries.find((c) => c.name.toLowerCase() === sName.toLowerCase());
                const firstBook = activeBooks.find((b) => b.series?.toLowerCase() === sName.toLowerCase());
                const summary = cached ? computeSeriesProgress(cached, books) : null;
                return (
                  <button
                    key={sName}
                    type="button"
                    onClick={() =>
                      onOpenSeriesDetails(
                        cached || {
                          seriesName: sName,
                          bookTitle: firstBook?.title,
                          author: firstBook?.author,
                        }
                      )
                    }
                    className="clay-sand w-full rounded-2xl p-3.5 text-left flex items-center justify-between gap-3 active:scale-[0.99] transition-transform"
                  >
                    <div className="min-w-0 space-y-1">
                      <p className="font-editorial font-bold text-sm text-[var(--text-heading)] truncate">{sName}</p>
                      <p className="text-[11px] text-[var(--text-muted)]">
                        {summary
                          ? `${summary.completedCount}/${summary.totalKnown} read · Next: ${summary.recommendedNextBook?.title || 'Complete'}`
                          : `Started with ${firstBook?.title} · Tap to discover full series`}
                      </p>
                    </div>
                    <ArrowRight className="w-4 h-4 text-[var(--accent-walnut)] shrink-0" />
                  </button>
                );
              })}
            </div>

            {followed.length > 0 && (
              <div className="pt-2 border-t border-[var(--warm-border)] flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs text-[var(--text-muted)] min-w-0">
                  <Bell className="w-3.5 h-3.5 text-[var(--accent-brass)] shrink-0" />
                  <span className="truncate">
                    Following {followed.length} series &amp; authors for release alerts
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenDiscover('upcoming')}
                  className="clay-press px-3 py-1.5 rounded-xl text-[11px] font-semibold shrink-0"
                >
                  Upcoming
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Personalized AI Recommendations Strip */}
      <div className="clay-surface p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-editorial text-lg font-semibold text-[var(--text-heading)] flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[var(--accent-brass)]" />
              <span>Recommended From Your Library</span>
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Curated from your favourite authors, tropes, genres, and unfinished series
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onRefreshRecommendations}
              disabled={recsLoading}
              className="clay-press px-3 py-2 rounded-xl text-xs font-semibold min-h-[40px]"
            >
              {recsLoading ? 'Curating...' : 'Refresh Picks'}
            </button>
            <button
              type="button"
              onClick={() => onOpenDiscover('forYou')}
              className="clay-walnut-press px-3.5 py-2 rounded-xl text-xs font-semibold min-h-[40px]"
            >
              See All in Discover
            </button>
          </div>
        </div>

        {recommendations.length === 0 ? (
          <div className="clay-recess rounded-2xl p-4 flex flex-col sm:flex-row items-center justify-between gap-3">
            <p className="text-xs text-[var(--text-muted)]">
              {recsLoading
                ? 'Analyzing your reading history and verifying catalogue titles...'
                : 'Tap Refresh Picks to generate verified recommendations tailored to your books.'}
            </p>
            <button
              type="button"
              onClick={() => onOpenDiscover('search', 'Find books similar to Fourth Wing')}
              className="clay-press px-3.5 py-2 rounded-xl text-xs font-semibold shrink-0"
            >
              Try &ldquo;Similar to Fourth Wing&rdquo;
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {recommendations.slice(0, 3).map((rec) => (
              <div
                key={rec.id}
                onClick={() => onOpenDiscover('forYou')}
                className="clay-sand rounded-2xl p-3.5 flex gap-3 cursor-pointer hover:brightness-[0.98] transition"
              >
                <div
                  className="book-25d w-14 h-20 shrink-0 flex items-end p-1.5 text-[8px] font-bold text-[#FBF8F3]"
                  style={{ background: rec.spineColor }}
                >
                  {rec.coverUrl ? (
                    <img
                      src={rec.coverUrl}
                      alt={rec.title}
                      referrerPolicy="no-referrer"
                      className="absolute inset-0 w-full h-full object-cover"
                    />
                  ) : (
                    <span className="line-clamp-3 leading-tight">{rec.title}</span>
                  )}
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="font-editorial font-bold text-sm text-[var(--text-heading)] truncate">
                    {rec.title}
                  </p>
                  <p className="text-[11px] text-[var(--text-muted)] truncate">
                    {rec.author} · {rec.genre}
                  </p>
                  {rec.recommendationReason && (
                    <p className="text-[11px] leading-snug text-[var(--text-body)] line-clamp-2">
                      {rec.recommendationReason}
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
