import React, { useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Edit3, Globe2, Pause, Play, Plus, Radio, Save, Trash2, X } from 'lucide-react';
import { useStore } from '@/context/Store';
import { usePlatform } from '@/platform/PlatformContext';
import { ArtworkImage } from '@/components/ArtworkImage';
import { Input } from '@/components/shadcn/input';
import type { IRadioStation } from '@/types';

const emptyForm = {
  name: '',
  streamUrl: '',
  homepageUrl: '',
  genre: '',
  imageUrl: '',
};

export const HiFiRadioView: React.FC = () => {
  const {
    radioStations,
    currentRadioStation,
    isRadioPlaying,
    playRadioStation,
    toggleRadioPlay,
    addRadioStation,
    updateRadioStation,
    deleteRadioStation,
  } = useStore();
  const platform = usePlatform();
  const reducedMotion = useReducedMotion();

  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  const resetForm = () => {
    setForm(emptyForm);
    setEditingId(null);
    setModalOpen(false);
  };

  const openNewStation = () => {
    setForm(emptyForm);
    setEditingId(null);
    setModalOpen(true);
  };

  const openEditStation = (station: IRadioStation) => {
    setEditingId(station.id);
    setForm({
      name: station.name,
      streamUrl: station.streamUrl,
      homepageUrl: station.homepageUrl || '',
      genre: station.genre || '',
      imageUrl: station.imageUrl || '',
    });
    setModalOpen(true);
  };

  const submitStation = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.streamUrl.trim()) return;

    const payload = {
      name: form.name.trim(),
      streamUrl: form.streamUrl.trim(),
      homepageUrl: form.homepageUrl.trim() || undefined,
      genre: form.genre.trim() || undefined,
      imageUrl: form.imageUrl.trim() || undefined,
    };

    if (editingId) {
      const existing = radioStations.find((s) => s.id === editingId);
      if (existing) updateRadioStation({ ...existing, ...payload });
    } else {
      addRadioStation(payload);
    }
    resetForm();
  };

  return (
    <div className="px-7 pb-36 pt-4">
      {/* Header */}
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4 px-1">
        <div>
          <h1 className="hifi-font-display text-[30px] font-bold leading-tight text-[var(--hf-text)]">
            Internet Radio
          </h1>
          <p className="mt-0.5 text-[13px] text-[var(--hf-text-muted)]">
            {radioStations.length}{' '}
            {radioStations.length === 1 ? 'saved station' : 'saved stations'}
          </p>
        </div>

        {radioStations.length > 0 && (
          <button
            type="button"
            onClick={openNewStation}
            className="hifi-cta-primary !h-9 !px-4 !text-[12.5px]"
          >
            <Plus className="h-4 w-4" />
            <span>New Station</span>
          </button>
        )}
      </div>

      {/* Empty State or Station Cards */}
      {radioStations.length === 0 ? (
        <div className="hifi-well flex flex-col items-center p-14 text-center">
          <div
            className="flex h-14 w-14 items-center justify-center rounded-2xl border border-[var(--hf-accent-border)] bg-[var(--hf-accent-soft)]"
            style={{ color: 'var(--hf-accent)' }}
          >
            <Radio className="h-7 w-7" />
          </div>
          <h2 className="mt-4 text-[17px] font-bold text-[var(--hf-text)]">No stations yet</h2>
          <p className="mt-1 max-w-sm text-[13px] text-[var(--hf-text-muted)]">
            Add any MP3, AAC, or HLS stream URL to listen directly inside Nebula.
          </p>
          <button type="button" onClick={openNewStation} className="hifi-cta-primary mt-5">
            <Plus className="h-4 w-4" />
            <span>New Station</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-3">
          {radioStations.map((station) => {
            const isCurrent = currentRadioStation?.id === station.id;
            const playingThis = isCurrent && isRadioPlaying;
            return (
              <div
                key={station.id}
                className={`hifi-well flex flex-col justify-between p-4 transition-all ${
                  isCurrent
                    ? 'border-[var(--hf-accent-border)] shadow-md'
                    : 'hover:border-[var(--hf-border-strong)]'
                }`}
              >
                <div className="flex items-start gap-3.5">
                  <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl border border-[var(--hf-border)] bg-[var(--hf-stage)]">
                    {station.imageUrl ? (
                      <ArtworkImage
                        src={platform?.resolveMediaUrl(station.imageUrl) ?? station.imageUrl}
                        alt={station.name}
                        fallbackIcon="radio"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div
                        className="flex h-full w-full items-center justify-center"
                        style={{ color: 'var(--hf-accent)' }}
                      >
                        <Radio className="h-6 w-6" />
                      </div>
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <h3 className="truncate text-[14.5px] font-bold text-[var(--hf-text)]">
                        {station.name}
                      </h3>
                      {playingThis && (
                        <span className="hifi-vu shrink-0">
                          <i />
                          <i />
                          <i />
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 truncate text-[12px] text-[var(--hf-text-muted)]">
                      {station.genre || 'Live stream'}
                    </p>
                    <p className="hifi-font-mono mt-1.5 truncate text-[10.5px] text-[var(--hf-text-faint)]">
                      {station.streamUrl}
                    </p>
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between gap-2 pt-3 border-t border-[var(--hf-border)]">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        isCurrent ? toggleRadioPlay() : playRadioStation(station)
                      }
                      className="hifi-cta-primary !h-8 !px-3.5 !text-[12px]"
                    >
                      {playingThis ? (
                        <Pause className="h-3.5 w-3.5 fill-current" />
                      ) : (
                        <Play className="h-3.5 w-3.5 fill-current" />
                      )}
                      <span>{playingThis ? 'Pause' : 'Listen'}</span>
                    </button>

                    {station.homepageUrl && (
                      <a
                        href={station.homepageUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="hifi-cta-secondary !h-8 !px-3 !text-[12px]"
                      >
                        <Globe2 className="h-3.5 w-3.5" />
                        <span>Site</span>
                      </a>
                    )}
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEditStation(station)}
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--hf-text-muted)] hover:bg-[var(--hf-hover)] hover:text-[var(--hf-text)]"
                      aria-label="Edit station"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteRadioStation(station.id)}
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-red-400 hover:bg-red-500/12"
                      aria-label="Delete station"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Redesigned New / Edit Internet Radio Station Pop-up Modal */}
      <AnimatePresence>
        {modalOpen && (
          <motion.div
            key="hifi-radio-modal-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={resetForm}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-md"
          >
            <motion.form
              role="dialog"
              aria-modal="true"
              aria-labelledby="hifi-station-modal-title"
              initial={reducedMotion ? false : { opacity: 0, scale: 0.96, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: 6 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e) => e.stopPropagation()}
              onSubmit={submitStation}
              className="w-full max-w-lg overflow-hidden rounded-2xl border border-[var(--hf-border-strong)] bg-[var(--hf-popover-bg)] text-[var(--hf-text)] shadow-[0_28px_72px_rgba(0,0,0,0.52)]"
            >
              {/* Modal Header */}
              <div className="flex items-center justify-between border-b border-[var(--hf-border)] px-5 py-4">
                <div className="flex items-center gap-2.5">
                  <div
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--hf-accent-border)] bg-[var(--hf-accent-soft)]"
                    style={{ color: 'var(--hf-accent)' }}
                  >
                    <Radio className="h-4 w-4" />
                  </div>
                  <div>
                    <h2
                      id="hifi-station-modal-title"
                      className="text-[15px] font-bold tracking-tight text-[var(--hf-text)]"
                    >
                      {editingId ? 'Edit Radio Station' : 'New Radio Station'}
                    </h2>
                    <p className="text-[11.5px] text-[var(--hf-text-muted)]">
                      Add a direct audio stream or HLS playlist URL
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={resetForm}
                  className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--hf-text-muted)] hover:bg-[var(--hf-hover)] hover:text-[var(--hf-text)]"
                  aria-label="Close modal"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Modal Body */}
              <div className="grid grid-cols-1 gap-4 p-5 sm:grid-cols-2">
                <label className="block space-y-1.5">
                  <span className="text-[12px] font-semibold text-[var(--hf-text-muted)]">
                    Station Name
                  </span>
                  <Input
                    autoFocus
                    required
                    value={form.name}
                    onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                    placeholder="NTS Radio 1"
                    className="h-9 rounded-lg border-[var(--hf-border)] bg-[var(--hf-well)] text-[13px] text-[var(--hf-text)] placeholder:text-[var(--hf-text-faint)]"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-[12px] font-semibold text-[var(--hf-text-muted)]">
                    Genre
                  </span>
                  <Input
                    value={form.genre}
                    onChange={(e) => setForm((p) => ({ ...p, genre: e.target.value }))}
                    placeholder="Electronic, Ambient…"
                    className="h-9 rounded-lg border-[var(--hf-border)] bg-[var(--hf-well)] text-[13px] text-[var(--hf-text)] placeholder:text-[var(--hf-text-faint)]"
                  />
                </label>

                <label className="block space-y-1.5 sm:col-span-2">
                  <span className="text-[12px] font-semibold text-[var(--hf-text-muted)]">
                    Stream URL
                  </span>
                  <Input
                    required
                    value={form.streamUrl}
                    onChange={(e) => setForm((p) => ({ ...p, streamUrl: e.target.value }))}
                    placeholder="https://stream.example.com/live.mp3"
                    className="hifi-font-mono h-9 rounded-lg border-[var(--hf-border)] bg-[var(--hf-well)] text-[12px] text-[var(--hf-text)] placeholder:text-[var(--hf-text-faint)]"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-[12px] font-semibold text-[var(--hf-text-muted)]">
                    Artwork URL
                  </span>
                  <Input
                    value={form.imageUrl}
                    onChange={(e) => setForm((p) => ({ ...p, imageUrl: e.target.value }))}
                    placeholder="https://example.com/logo.png"
                    className="h-9 rounded-lg border-[var(--hf-border)] bg-[var(--hf-well)] text-[12.5px] text-[var(--hf-text)] placeholder:text-[var(--hf-text-faint)]"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-[12px] font-semibold text-[var(--hf-text-muted)]">
                    Homepage URL
                  </span>
                  <Input
                    value={form.homepageUrl}
                    onChange={(e) => setForm((p) => ({ ...p, homepageUrl: e.target.value }))}
                    placeholder="https://example.com"
                    className="h-9 rounded-lg border-[var(--hf-border)] bg-[var(--hf-well)] text-[12.5px] text-[var(--hf-text)] placeholder:text-[var(--hf-text-faint)]"
                  />
                </label>
              </div>

              {/* Modal Footer */}
              <div className="flex items-center justify-end gap-2 border-t border-[var(--hf-border)] px-5 py-3.5">
                <button
                  type="button"
                  onClick={resetForm}
                  className="hifi-cta-secondary !h-9 !px-4 !text-[12.5px]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!form.name.trim() || !form.streamUrl.trim()}
                  className="hifi-cta-primary !h-9 !px-4 !text-[12.5px] disabled:opacity-40"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>{editingId ? 'Save Changes' : 'Add Station'}</span>
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
