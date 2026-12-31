import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from '@/context/Store';

export interface TimedWord {
  time: number;
  text: string;
}

export interface SyncedLyricLine {
  time: number;
  text: string;
  words?: TimedWord[];
}

const LINE_TAG_RE = /\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\]/g;
const WORD_TAG_RE = /<(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?>([^<]*)/g;

const parseTime = (minStr: string, secStr: string, fracStr?: string): number => {
  const min = parseInt(minStr, 10) || 0;
  const sec = parseInt(secStr, 10) || 0;
  const ms = fracStr ? parseInt(fracStr.padEnd(3, '0').slice(0, 3), 10) : 0;
  return min * 60 + sec + ms / 1000;
};

/**
 * Parses standard LRC, multi-timestamp LRC (`[00:12.00][01:05.00]Chorus`),
 * and enhanced word-timed LRC (`[00:12.00]<00:12.00>Word <00:12.40>two`).
 */
export const parseSyncedLyrics = (raw: string): SyncedLyricLine[] => {
  if (!raw) return [];
  const entries: SyncedLyricLine[] = [];

  for (const rawLine of raw.split(/\r?\n/)) {
    const timestamps: number[] = [];
    let match: RegExpExecArray | null;
    LINE_TAG_RE.lastIndex = 0;
    while ((match = LINE_TAG_RE.exec(rawLine)) !== null) {
      timestamps.push(parseTime(match[1], match[2], match[3]));
    }
    if (timestamps.length === 0) continue;

    const remainder = rawLine.replace(LINE_TAG_RE, '').trim();
    if (!remainder) continue;

    // Optional enhanced word timestamps `<mm:ss.xx>word`
    const words: TimedWord[] = [];
    WORD_TAG_RE.lastIndex = 0;
    let wMatch: RegExpExecArray | null;
    while ((wMatch = WORD_TAG_RE.exec(remainder)) !== null) {
      const piece = wMatch[4].trim();
      if (piece) {
        words.push({
          time: parseTime(wMatch[1], wMatch[2], wMatch[3]),
          text: piece,
        });
      }
    }

    const cleanText =
      words.length > 0
        ? words.map((w) => w.text).join(' ')
        : remainder.replace(/<[^>]+>/g, '').trim();

    if (!cleanText) continue;

    for (const time of timestamps) {
      entries.push({
        time,
        text: cleanText,
        words: words.length > 0 ? words : undefined,
      });
    }
  }

  return entries.sort((a, b) => a.time - b.time);
};

interface UseSyncedLyricsOptions {
  enabled: boolean;
  /** Slight lead in seconds so vocals illuminate right on the attack */
  leadSeconds?: number;
  /** Enable word-level progress tracking (~15Hz) vs line-only updates (only re-renders on line changes) */
  trackWordProgress?: boolean;
}

const findActiveLineIndex = (lines: SyncedLyricLine[], t: number): number => {
  if (lines.length === 0 || t < lines[0].time) return -1;
  let lo = 0;
  let hi = lines.length - 1;
  let ans = 0;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (lines[mid].time <= t) {
      ans = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return ans;
};

export const useSyncedLyrics = ({
  enabled,
  leadSeconds = 0.12,
  trackWordProgress = false,
}: UseSyncedLyricsOptions) => {
  const { queue, currentSongIndex, isPlaying, audioRef, service } = useStore();
  const currentSong = queue[currentSongIndex];

  const [syncedLines, setSyncedLines] = useState<SyncedLyricLine[]>([]);
  const [plainLyrics, setPlainLyrics] = useState('');
  const [loading, setLoading] = useState(false);
  const [liveTime, setLiveTime] = useState(0);
  const [userScrolled, setUserScrolled] = useState(false);
  const userScrollTimerRef = useRef<number | null>(null);

  // Fetch lyrics when the active song changes while enabled
  useEffect(() => {
    let cancelled = false;
    if (!enabled || !currentSong) {
      return () => {
        cancelled = true;
      };
    }

    setLoading(true);
    setSyncedLines([]);
    setPlainLyrics('');
    setUserScrolled(false);

    service
      .getLyrics(
        currentSong.artist,
        currentSong.title,
        currentSong.album,
        currentSong.duration,
        currentSong.id
      )
      .then((text) => {
        if (cancelled) return;
        const parsed = text ? parseSyncedLyrics(text) : [];
        if (parsed.length > 0) {
          setSyncedLines(parsed);
          setPlainLyrics('');
        } else {
          setSyncedLines([]);
          setPlainLyrics(text || '');
        }
        setLoading(false);
      })
      .catch(() => {
        if (!cancelled) {
          setSyncedLines([]);
          setPlainLyrics('');
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [enabled, currentSong?.id, service]);

  // Clock synced directly to audioRef.current.currentTime.
  // Only runs rAF when synced lines actually exist, and skips redundant React updates
  // when only line-level highlighting is needed.
  useEffect(() => {
    if (!enabled || syncedLines.length === 0) return;
    const audio = audioRef.current;
    if (!audio) return;

    let lastLineIdx = -2;
    let lastCommittedTime = -1;

    const readNow = (force = false) => {
      const t = audio.currentTime || 0;
      const lineIdx = findActiveLineIndex(syncedLines, t + leadSeconds);
      if (trackWordProgress) {
        if (force || lineIdx !== lastLineIdx || Math.abs(t - lastCommittedTime) >= 0.065) {
          lastLineIdx = lineIdx;
          lastCommittedTime = t;
          setLiveTime(t);
        }
      } else if (force || lineIdx !== lastLineIdx) {
        lastLineIdx = lineIdx;
        lastCommittedTime = t;
        setLiveTime(t);
      }
    };

    readNow(true);

    let raf = 0;
    const tick = () => {
      if (document.visibilityState !== 'hidden') {
        readNow(false);
      }
      if (isPlaying) {
        raf = window.requestAnimationFrame(tick);
      }
    };

    if (isPlaying) {
      raf = window.requestAnimationFrame(tick);
    }

    const onSeeked = () => readNow(true);
    audio.addEventListener('seeked', onSeeked);
    audio.addEventListener('timeupdate', onSeeked);
    return () => {
      if (raf) window.cancelAnimationFrame(raf);
      audio.removeEventListener('seeked', onSeeked);
      audio.removeEventListener('timeupdate', onSeeked);
    };
  }, [enabled, isPlaying, audioRef, currentSong?.id, syncedLines, leadSeconds, trackWordProgress]);

  // Compute exact active line index via binary search with vocal lead
  const activeIndex = useMemo(
    () => findActiveLineIndex(syncedLines, liveTime + leadSeconds),
    [syncedLines, liveTime, leadSeconds]
  );

  // Smooth word-level progress inside the active line (0..1)
  const activeLineProgress = useMemo(() => {
    if (activeIndex < 0 || activeIndex >= syncedLines.length) return 0;
    const line = syncedLines[activeIndex];
    const t = liveTime + leadSeconds;

    if (line.words && line.words.length > 0) {
      let lit = 0;
      for (const w of line.words) {
        if (t >= w.time) lit++;
      }
      return Math.max(0.08, lit / line.words.length);
    }

    const nextTime = syncedLines[activeIndex + 1]?.time ?? line.time + 3.6;
    const span = Math.max(0.75, Math.min(8, nextTime - line.time));
    return Math.max(0.05, Math.min(1, (t - line.time) / span));
  }, [syncedLines, activeIndex, liveTime, leadSeconds]);

  const markManualScroll = useCallback(() => {
    setUserScrolled(true);
    if (userScrollTimerRef.current) window.clearTimeout(userScrollTimerRef.current);
    userScrollTimerRef.current = window.setTimeout(() => {
      setUserScrolled(false);
    }, 4200);
  }, []);

  const resyncScroll = useCallback(() => {
    if (userScrollTimerRef.current) window.clearTimeout(userScrollTimerRef.current);
    setUserScrolled(false);
  }, []);

  useEffect(() => {
    return () => {
      if (userScrollTimerRef.current) window.clearTimeout(userScrollTimerRef.current);
    };
  }, []);

  return {
    currentSong,
    syncedLines,
    plainLyrics,
    loading,
    liveTime,
    activeIndex,
    activeLineProgress,
    userScrolled,
    markManualScroll,
    resyncScroll,
  };
};
