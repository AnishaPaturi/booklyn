import React, { useState } from 'react';
import { Headphones, Moon, RotateCcw, Sparkles, Sun, Trash2, UserCheck } from 'lucide-react';
import type { BookRecord, FollowedItem, UserProfile } from '../types.ts';

interface AudioViewProps {
  books: BookRecord[];
  activeAudioId: string | null;
  onToggleAudio: (bookId: string) => void;
  onOpenBookDetails: (bookId: string) => void;
  onOpenDiscover: () => void;
}

export const AudioView: React.FC<AudioViewProps> = ({
  books,
  activeAudioId,
  onToggleAudio,
  onOpenBookDetails,
  onOpenDiscover,
}) => {
  const audioBooks = books.filter(
    (b) => !b.deletedAt && (b.status === 'listening' || b.audiobookAvailable || b.formats.some((f) => ['M4B', 'M4A', 'MP3'].includes(f)))
  );
  const current = audioBooks.find((b) => b.id === activeAudioId) || audioBooks[0];

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-editorial text-2xl font-semibold text-[var(--text-heading)]">Audio Sanctuary</h2>
          <p className="text-xs text-[var(--text-muted)]">
            Audiobooks, Standard TTS &amp; AI Multi-Voice narration synced to page position
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenDiscover}
          className="clay-press px-3.5 py-2 rounded-2xl text-xs font-semibold"
        >
          Discover Audio
        </button>
      </div>

      {current && (
        <div className="clay-surface clay-lavender p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <div
              className="book-25d relative w-16 h-22 shrink-0 flex items-center justify-center text-xl text-[#FBF8F3]"
              style={{ background: current.color }}
            >
              {current.coverUrl ? (
                <img
                  src={current.coverUrl}
                  alt={current.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                '🎧'
              )}
            </div>
            <div className="min-w-0 space-y-1">
              <span className="font-mono-stat text-[10px] uppercase text-[var(--accent-plum)] font-bold">
                {activeAudioId === current.id ? 'Now Playing' : 'Queued Audiobook'}
              </span>
              <h3 className="font-editorial text-xl font-bold text-[var(--text-heading)] truncate">
                {current.title}
              </h3>
              <p className="text-xs text-[var(--text-muted)] truncate">
                {current.author} · {current.durationLeft || `Synced at p. ${current.currentPage}/${current.pages}`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onOpenBookDetails(current.id)}
              className="clay-press px-3.5 py-2.5 rounded-2xl text-xs font-semibold"
            >
              Open Details
            </button>
            <button
              type="button"
              onClick={() => onToggleAudio(current.id)}
              className="clay-walnut-press px-5 py-2.5 rounded-2xl text-xs font-semibold"
            >
              {activeAudioId === current.id ? '⏸ Pause' : '▶ Play'}
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {audioBooks.map((a) => {
          const playing = activeAudioId === a.id;
          return (
            <div
              key={a.id}
              onClick={() => onOpenBookDetails(a.id)}
              className="clay-surface p-4 flex items-center justify-between gap-3 cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="clay-lavender w-11 h-11 rounded-2xl flex items-center justify-center shrink-0">
                  <Headphones className="w-5 h-5 text-[var(--accent-plum)]" />
                </div>
                <div className="min-w-0">
                  <p className="font-editorial font-semibold text-sm text-[var(--text-heading)] truncate">{a.title}</p>
                  <p className="text-[11px] text-[var(--text-muted)] truncate">
                    {a.author} · {a.durationLeft || 'Audiobook Ready'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleAudio(a.id);
                }}
                className="clay-press w-10 h-10 rounded-2xl font-bold text-xs shrink-0"
              >
                {playing ? '⏸' : '▶'}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};

interface ProfileAndUtilityProps {
  user: UserProfile;
  accountId: string;
  books: BookRecord[];
  followed: FollowedItem[];
  annualGoal: number;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onSwitchAccount: (newAccountId: string) => void;
  onUpdateUser: (updates: Partial<UserProfile>) => void;
  onRestoreBook: (bookId: string) => void;
  onPermanentDeleteBook: (bookId: string) => void;
  onOpenBookDetails: (bookId: string) => void;
}

const AVATARS = ['✨', '🦉', '📚', '🕯️', '🦊', '🌿'];

export const ProfileView: React.FC<ProfileAndUtilityProps> = ({
  user,
  accountId,
  books,
  followed,
  annualGoal,
  darkMode,
  onToggleDarkMode,
  onSwitchAccount,
  onUpdateUser,
  onOpenBookDetails,
}) => {
  const [accountDraft, setAccountDraft] = useState(accountId);
  const activeBooks = books.filter((b) => !b.deletedAt);
  const completedBooks = activeBooks.filter((b) => b.status === 'completed');
  const favBooks = activeBooks.filter((b) => b.favourite);

  return (
    <div className="space-y-5">
      <div className="clay-surface p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="clay-honey w-16 h-16 rounded-3xl flex items-center justify-center text-3xl shrink-0">
            {user.avatar}
          </div>
          <div>
            <h2 className="font-editorial text-2xl font-bold text-[var(--text-heading)]">{user.name}</h2>
            <p className="font-mono-stat text-xs text-[var(--text-muted)]">{accountId}</p>
            <p className="text-xs text-[var(--text-body)] pt-0.5">{user.bio}</p>
          </div>
        </div>

        <button
          type="button"
          onClick={onToggleDarkMode}
          className="clay-press px-4 py-2.5 rounded-2xl text-xs font-semibold inline-flex items-center gap-2 self-start sm:self-auto"
        >
          {darkMode ? <Sun className="w-4 h-4 text-[#C29B47]" /> : <Moon className="w-4 h-4 text-[var(--accent-walnut)]" />}
          <span>{darkMode ? 'Light Sanctuary' : 'Night Library'}</span>
        </button>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: 'Total Volumes', val: activeBooks.length },
          { label: 'Completed', val: `${completedBooks.length} / ${annualGoal}` },
          { label: 'Favourites', val: favBooks.length },
          { label: 'Followed Alerts', val: followed.length },
        ].map((s) => (
          <div key={s.label} className="clay-surface p-4 text-center space-y-1">
            <p className="font-mono-stat text-2xl font-bold text-[var(--text-heading)]">{s.val}</p>
            <p className="text-xs text-[var(--text-muted)]">{s.label}</p>
          </div>
        ))}
      </div>

      {/* Avatar & Account Sync Isolation */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="clay-surface p-5 space-y-3 text-xs">
          <h3 className="font-editorial text-lg font-semibold text-[var(--text-heading)]">Reader Persona</h3>
          <div className="flex gap-2">
            {AVATARS.map((av) => (
              <button
                key={av}
                type="button"
                onClick={() => onUpdateUser({ avatar: av })}
                className={`w-10 h-10 rounded-2xl text-lg flex items-center justify-center ${
                  user.avatar === av ? 'clay-walnut-press' : 'clay-press'
                }`}
              >
                {av}
              </button>
            ))}
          </div>
          <div className="space-y-1">
            <label className="font-semibold">Display Name</label>
            <input
              type="text"
              value={user.name}
              onChange={(e) => onUpdateUser({ name: e.target.value })}
              className="clay-recess w-full rounded-xl px-3 py-2 outline-none"
            />
          </div>
        </div>

        <div className="clay-surface p-5 space-y-3 text-xs">
          <h3 className="font-editorial text-lg font-semibold text-[var(--text-heading)] flex items-center gap-2">
            <UserCheck className="w-4 h-4 text-[var(--accent-walnut)]" />
            <span>Cross-Device Account Sync</span>
          </h3>
          <p className="text-[var(--text-muted)]">
            Every account isolates its own library, bookshelves, reading orders, followed series, and discovery history.
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (accountDraft.trim()) onSwitchAccount(accountDraft.trim().toLowerCase());
            }}
            className="flex gap-2"
          >
            <input
              type="email"
              value={accountDraft}
              onChange={(e) => setAccountDraft(e.target.value)}
              className="clay-recess flex-1 rounded-xl px-3 py-2 font-mono-stat outline-none"
            />
            <button type="submit" className="clay-walnut-press px-4 py-2 rounded-xl font-semibold">
              Switch
            </button>
          </form>
        </div>
      </div>

      {/* Favourites Shortcut */}
      {favBooks.length > 0 && (
        <div className="clay-surface p-5 space-y-3">
          <h3 className="font-editorial text-lg font-semibold text-[var(--text-heading)] flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[var(--accent-brass)]" />
            <span>Treasured Favourites</span>
          </h3>
          <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1">
            {favBooks.map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => onOpenBookDetails(b.id)}
                className="clay-sand rounded-2xl p-3 min-w-[150px] text-left space-y-1 shrink-0"
              >
                <p className="font-editorial font-bold text-sm text-[var(--text-heading)] truncate">{b.title}</p>
                <p className="text-[11px] text-[var(--text-muted)] truncate">{b.author}</p>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export const TrashView: React.FC<{
  books: BookRecord[];
  onRestore: (bookId: string) => void;
  onPermanentDelete: (bookId: string) => void;
  onBack: () => void;
}> = ({ books, onRestore, onPermanentDelete, onBack }) => {
  const trashed = books.filter((b) => Boolean(b.deletedAt));
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-editorial text-2xl font-semibold text-[var(--text-heading)]">Trash &amp; Recovery</h2>
          <p className="text-xs text-[var(--text-muted)]">Restore removed volumes or permanently erase them</p>
        </div>
        <button type="button" onClick={onBack} className="clay-press px-4 py-2 rounded-2xl text-xs font-semibold">
          Back to Library
        </button>
      </div>

      {trashed.length === 0 ? (
        <div className="clay-surface p-8 text-center text-xs text-[var(--text-muted)]">
          Your trash is empty.
        </div>
      ) : (
        <div className="space-y-2.5">
          {trashed.map((b) => (
            <div key={b.id} className="clay-surface p-4 flex items-center justify-between gap-3 text-xs">
              <div>
                <p className="font-editorial font-bold text-sm text-[var(--text-heading)]">{b.title}</p>
                <p className="text-[var(--text-muted)]">{b.author}</p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => onRestore(b.id)}
                  className="clay-sage px-3 py-1.5 rounded-xl font-semibold inline-flex items-center gap-1"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Restore</span>
                </button>
                <button
                  type="button"
                  onClick={() => onPermanentDelete(b.id)}
                  className="clay-oxblood-press px-3 py-1.5 rounded-xl font-semibold inline-flex items-center gap-1"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Erase</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export const FavouritesView: React.FC<{
  books: BookRecord[];
  onOpenBookDetails: (bookId: string) => void;
  onToggleFavourite: (bookId: string) => void;
}> = ({ books, onOpenBookDetails, onToggleFavourite }) => {
  const favs = books.filter((b) => !b.deletedAt && b.favourite);
  return (
    <div className="space-y-4">
      <h2 className="font-editorial text-2xl font-semibold text-[var(--text-heading)]">Favourites</h2>
      {favs.length === 0 ? (
        <div className="clay-surface p-8 text-center text-xs text-[var(--text-muted)]">
          Tap the heart on any volume to add it to Favourites.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {favs.map((b) => (
            <div
              key={b.id}
              onClick={() => onOpenBookDetails(b.id)}
              className="clay-surface p-4 flex items-center justify-between gap-3 cursor-pointer"
            >
              <div className="min-w-0">
                <p className="font-editorial font-bold text-sm text-[var(--text-heading)] truncate">{b.title}</p>
                <p className="text-[11px] text-[var(--text-muted)] truncate">{b.author}</p>
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleFavourite(b.id);
                }}
                className="text-base text-[#6B2D25] px-2"
              >
                ♥
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
