import React, { useState } from 'react';
import { Edit3, Globe2, Play, Plus, Radio, Save, Trash2, X } from 'lucide-react';
import { useStore } from '../context/Store';
import { usePlatform } from '../platform/PlatformContext';
import { ArtworkImage } from '../components/ArtworkImage';
import { IRadioStation } from '../types';
import { ContentModal } from '../components/ContentModal';

const emptyForm = {
    name: '',
    streamUrl: '',
    homepageUrl: '',
    genre: '',
    imageUrl: '',
};

export const InternetRadioView: React.FC = () => {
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
    const [form, setForm] = useState(emptyForm);
    const [editingId, setEditingId] = useState<string | null>(null);
    const [isStationModalOpen, setIsStationModalOpen] = useState(false);

    const resetForm = () => {
        setForm(emptyForm);
        setEditingId(null);
        setIsStationModalOpen(false);
    };

    const openNewStationModal = () => {
        setForm(emptyForm);
        setEditingId(null);
        setIsStationModalOpen(true);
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
            const existing = radioStations.find(station => station.id === editingId);
            if (existing) updateRadioStation({ ...existing, ...payload });
        } else {
            addRadioStation(payload);
        }

        resetForm();
    };

    const editStation = (station: IRadioStation) => {
        setEditingId(station.id);
        setForm({
            name: station.name,
            streamUrl: station.streamUrl,
            homepageUrl: station.homepageUrl || '',
            genre: station.genre || '',
            imageUrl: station.imageUrl || '',
        });
        setIsStationModalOpen(true);
    };

    return (
        <div data-nebula-view="radio" className="nebula-page pb-32">
            <div data-nebula-view-header className="nebula-page-header">
                <h1 className="nebula-page-title">Internet Radio</h1>
                {/* The empty state carries its own centred action; never show two. */}
                {radioStations.length > 0 && (
                    <div className="nebula-page-actions">
                        <button type="button" onClick={openNewStationModal} className="nebula-header-action">
                            <Plus className="h-4 w-4" aria-hidden="true" />
                            New Station
                        </button>
                    </div>
                )}
            </div>

            {radioStations.length === 0 ? (
                <div data-nebula-empty-state className="rounded-lg border border-dashed border-neutral-300 p-12 text-center dark:border-white/15">
                    <Radio className="mx-auto mb-4 h-12 w-12 text-neutral-400 dark:text-white/30" />
                    <h2 className="text-lg font-bold text-neutral-900 dark:text-white">No stations yet</h2>
                    <p className="mt-2 text-sm text-neutral-600 dark:text-white/60">Add a station stream URL to start listening.</p>
                    <button type="button" onClick={openNewStationModal} className="nebula-header-action mt-6">
                        <Plus className="h-4 w-4" aria-hidden="true" />
                        New Station
                    </button>
                </div>
            ) : (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                    {radioStations.map((station) => {
                        const isCurrent = currentRadioStation?.id === station.id;
                        return (
                            <div
                                key={station.id}
                                data-nebula-radio-card
                                className={`rounded-lg border bg-neutral-100 p-4 transition dark:bg-neutral-900/70 ${isCurrent
                                    ? 'border-primary/60 shadow-[0_0_24px_rgba(var(--primary-rgb),0.18)]'
                                    : 'border-neutral-200 hover:border-neutral-300 dark:border-white/10 dark:hover:border-white/20'
                                    }`}
                            >
                                <div className="flex items-start gap-4">
                                    <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-neutral-200 dark:bg-white/10">
                                        {station.imageUrl ? (
                                            <ArtworkImage src={platform?.resolveMediaUrl(station.imageUrl) ?? station.imageUrl} alt="" fallbackIcon="radio" className="h-full w-full object-cover" />
                                        ) : (
                                            <Radio className="h-7 w-7 text-primary" />
                                        )}
                                    </div>
                                    <div className="min-w-0 flex-1">
                                        <h3 className="truncate text-base font-bold text-neutral-900 dark:text-white">{station.name}</h3>
                                        <p className="mt-1 truncate text-xs text-neutral-600 dark:text-white/60">{station.genre || 'Internet radio'}</p>
                                        <p className="mt-2 truncate text-[11px] font-mono text-neutral-500 dark:text-white/40">{station.streamUrl}</p>
                                    </div>
                                </div>
                                <div className="mt-4 flex items-center justify-between gap-2">
                                    <div className="flex gap-2">
                                        <button
                                            onClick={() => isCurrent ? toggleRadioPlay() : playRadioStation(station)}
                                            className="inline-flex items-center gap-2 rounded-lg bg-primary px-3 py-2 text-xs font-bold text-black transition hover:brightness-110"
                                        >
                                            <Play className="h-3.5 w-3.5 fill-current" />
                                            {isCurrent && isRadioPlaying ? 'Pause' : 'Play'}
                                        </button>
                                        {station.homepageUrl && (
                                            <a
                                                href={station.homepageUrl}
                                                target="_blank"
                                                rel="noreferrer"
                                                className="inline-flex items-center gap-2 rounded-lg bg-neutral-200 px-3 py-2 text-xs font-bold text-neutral-900 transition hover:bg-neutral-300 dark:bg-white/10 dark:text-white dark:hover:bg-white/20"
                                            >
                                                <Globe2 className="h-3.5 w-3.5" />
                                                Site
                                            </a>
                                        )}
                                    </div>
                                    <div className="flex gap-1">
                                        <button
                                            onClick={() => editStation(station)}
                                            className="rounded-lg p-2 text-neutral-600 transition hover:bg-neutral-200 hover:text-neutral-900 dark:text-white/60 dark:hover:bg-white/10 dark:hover:text-white"
                                            aria-label="Edit station"
                                        >
                                            <Edit3 className="h-4 w-4" />
                                        </button>
                                        <button
                                            onClick={() => deleteRadioStation(station.id)}
                                            className="rounded-lg p-2 text-red-500 transition hover:bg-red-500/10"
                                            aria-label="Delete station"
                                        >
                                            <Trash2 className="h-4 w-4" />
                                        </button>
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}

            {isStationModalOpen && (
                <ContentModal kind="radio" onDismiss={resetForm}>
                    <form
                        data-nebula-radio-modal
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="nebula-station-modal-title"
                        onSubmit={submitStation}
                        className="nebula-modal relative w-full max-w-2xl max-h-full animate-scale-in"
                    >
                        <div className="nebula-modal-header">
                            <div className="nebula-modal-heading">
                                <h2 id="nebula-station-modal-title" className="nebula-modal-title">{editingId ? 'Edit Station' : 'New Station'}</h2>
                            </div>
                            <button
                                type="button"
                                onClick={resetForm}
                                className="nebula-modal-close"
                                aria-label="Close station modal"
                            >
                                <X aria-hidden="true" />
                            </button>
                        </div>

                        <div className="nebula-modal-body custom-scrollbar grid gap-4 p-5 md:grid-cols-2">
                            <label className="block">
                                <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[var(--next-muted)]">Station Name</span>
                                <input
                                    autoFocus
                                    value={form.name}
                                    onChange={(e) => setForm(prev => ({ ...prev, name: e.target.value }))}
                                    placeholder="Station name"
                                    className="nebula-control-input w-full"
                                />
                            </label>
                            <label className="block">
                                <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[var(--next-muted)]">Genre</span>
                                <input
                                    value={form.genre}
                                    onChange={(e) => setForm(prev => ({ ...prev, genre: e.target.value }))}
                                    placeholder="Genre"
                                    className="nebula-control-input w-full"
                                />
                            </label>
                            <label className="block md:col-span-2">
                                <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[var(--next-muted)]">Stream URL</span>
                                <input
                                    value={form.streamUrl}
                                    onChange={(e) => setForm(prev => ({ ...prev, streamUrl: e.target.value }))}
                                    placeholder="https://example.com/stream.mp3"
                                    className="nebula-control-input w-full"
                                />
                            </label>
                            <label className="block">
                                <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[var(--next-muted)]">Logo URL</span>
                                <input
                                    value={form.imageUrl}
                                    onChange={(e) => setForm(prev => ({ ...prev, imageUrl: e.target.value }))}
                                    placeholder="https://example.com/logo.jpg"
                                    className="nebula-control-input w-full"
                                />
                            </label>
                            <label className="block">
                                <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[var(--next-muted)]">Homepage URL</span>
                                <input
                                    value={form.homepageUrl}
                                    onChange={(e) => setForm(prev => ({ ...prev, homepageUrl: e.target.value }))}
                                    placeholder="https://example.com"
                                    className="nebula-control-input w-full"
                                />
                            </label>
                        </div>

                        <div className="nebula-modal-footer">
                            <button
                                type="button"
                                onClick={resetForm}
                                className="nebula-control-button"
                                data-variant="quiet"
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                className="nebula-control-button"
                                data-variant="primary"
                            >
                                {editingId ? <Save aria-hidden="true" /> : <Plus aria-hidden="true" />}
                                {editingId ? 'Save Station' : 'Add Station'}
                            </button>
                        </div>
                    </form>
                </ContentModal>
            )}
        </div>
    );
};
