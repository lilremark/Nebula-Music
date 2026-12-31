import React, { useEffect, useState } from 'react';
import { ExternalLink, Gauge, Sparkles, Wrench, X, type LucideIcon } from 'lucide-react';
import { APP_VERSION } from '../constants';
import { releaseUrlForVersion } from '../electron/releaseUrl';
import type { ReleaseChangeType, ReleaseNotes } from '../utils/releaseNotes';
import { loadReleaseNotes } from '../utils/releaseNotesLoader';
import logo from '../logo.svg';

const SEEN_VERSION_KEY = 'nebula_version';

const SECTION_ICONS: Record<ReleaseChangeType, LucideIcon> = {
  feature: Sparkles,
  performance: Gauge,
  fix: Wrench,
};

const readSeenVersion = (): string | null => {
  try {
    return localStorage.getItem(SEEN_VERSION_KEY);
  } catch {
    return null;
  }
};

const formatDisplayVersion = (version: string): string => {
  const betaMatch = /^(\d+\.\d+\.\d+)-beta(?:\.\d+)?$/i.exec(version);
  if (betaMatch) return `Beta ${betaMatch[1]}`;
  return `Version ${version}`;
};

/**
 * Shows the running version's release notes (docs/release/v<version>.md) once
 * per version, grouped as Features, Performance and Bug fixes, matching the
 * GitHub release.
 */
export const WhatsNewModal: React.FC = () => {
  const [notes, setNotes] = useState<ReleaseNotes | null>(null);

  useEffect(() => {
    if (readSeenVersion() === APP_VERSION) return;
    let cancelled = false;
    loadReleaseNotes(APP_VERSION)
      .then((loaded) => {
        if (!cancelled) setNotes(loaded);
      })
      .catch((error) => console.warn('Could not load release notes', error));
    return () => {
      cancelled = true;
    };
  }, []);

  const handleClose = () => {
    try {
      localStorage.setItem(SEEN_VERSION_KEY, APP_VERSION);
    } catch {
      /* storage unavailable */
    }
    setNotes(null);
  };

  useEffect(() => {
    if (!notes) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [notes]);

  if (!notes) return null;

  const releaseUrl = releaseUrlForVersion(APP_VERSION);
  const displayBadge = formatDisplayVersion(APP_VERSION);

  return (
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center bg-black/55 p-4 backdrop-blur-md animate-fade-in"
      onClick={handleClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="whats-new-title"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[82vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-[var(--hf-border-strong)] bg-[var(--hf-popover-bg)] text-[var(--hf-text)] shadow-[0_28px_72px_rgba(0,0,0,0.52)] animate-scale-in"
      >
        {/* Header */}
        <div className="relative shrink-0 overflow-hidden border-b border-[var(--hf-border)] px-6 py-5">
          <div
            className="pointer-events-none absolute inset-0 opacity-65"
            aria-hidden="true"
            style={{
              background:
                'radial-gradient(ellipse 85% 95% at 15% 0%, var(--hf-accent-soft) 0%, transparent 72%)',
            }}
          />

          <div className="relative z-10 flex items-start justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--hf-border-strong)] bg-[var(--hf-well)] shadow-sm">
                <img src={logo} alt="" className="h-6 w-6" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2
                    id="whats-new-title"
                    className="hifi-font-display text-[19px] font-bold leading-tight text-[var(--hf-text)]"
                  >
                    What&apos;s New
                  </h2>
                  <span
                    className="hifi-font-mono rounded-full border px-2.5 py-0.5 text-[10.5px] font-semibold"
                    style={{
                      background: 'var(--hf-accent-soft)',
                      borderColor: 'var(--hf-accent-border)',
                      color: 'var(--hf-accent)',
                    }}
                  >
                    {displayBadge}
                  </span>
                </div>
                <p className="mt-0.5 text-[12px] text-[var(--hf-text-muted)]">
                  {notes.title} · {notes.date}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleClose}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--hf-text-muted)] transition-colors hover:bg-[var(--hf-hover)] hover:text-[var(--hf-text)]"
              aria-label="Close what's new"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-5 [scrollbar-width:thin]">
          {notes.summary && (
            <p className="text-[13.5px] leading-relaxed text-[var(--hf-text-muted)]">
              {notes.summary}
            </p>
          )}

          <div className="space-y-4">
            {notes.sections.map((section) => {
              const Icon = SECTION_ICONS[section.type];
              return (
                <section
                  key={section.type}
                  aria-labelledby={`whats-new-${section.type}`}
                  className="hifi-well rounded-xl p-4"
                >
                  <h4
                    id={`whats-new-${section.type}`}
                    className="mb-3 flex items-center gap-2 text-[12px] font-bold tracking-wide text-[var(--hf-text)]"
                  >
                    <span
                      className="flex h-6 w-6 items-center justify-center rounded-md border"
                      style={{
                        background: 'var(--hf-accent-soft)',
                        borderColor: 'var(--hf-accent-border)',
                        color: 'var(--hf-accent)',
                      }}
                    >
                      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                    {section.heading}
                  </h4>

                  <ul className="space-y-2.5">
                    {section.items.map((item) => (
                      <li
                        key={item}
                        className="flex items-start gap-2.5 text-[13px] leading-relaxed text-[var(--hf-text)]"
                      >
                        <span
                          className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full"
                          style={{ background: 'var(--hf-accent)' }}
                          aria-hidden="true"
                        />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })}
          </div>
        </div>

        {/* Footer */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-t border-[var(--hf-border)] px-6 py-4">
          {releaseUrl ? (
            <a
              href={releaseUrl}
              target="_blank"
              rel="noreferrer"
              className="hifi-cta-secondary h-9 px-4 text-[12.5px]"
            >
              <span>Release notes</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          ) : (
            <span />
          )}

          <button
            type="button"
            onClick={handleClose}
            className="hifi-cta-primary h-9 px-6 text-[13px]"
          >
            Got it
          </button>
        </div>
      </div>
    </div>
  );
};
