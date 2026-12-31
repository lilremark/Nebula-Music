import { fetchAndRead, readLimitedBlob } from './httpRequest';

export interface MediaArtworkEntry {
  src: string;
  sizes: string;
  type: string;
}

const readBlobAsDataUrl = (blob: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Unable to read artwork.'));
    reader.onload = () =>
      typeof reader.result === 'string'
        ? resolve(reader.result)
        : reject(new Error('Artwork did not produce a data URL.'));
    reader.readAsDataURL(blob);
  });

const fetchImageBlob = async (url: string): Promise<Blob | null> => {
  try {
    const blob = await fetchAndRead(url, async response => {
      if (!response.ok) {
        await response.body?.cancel();
        return null;
      }
      return readLimitedBlob(response, 8 * 1024 * 1024);
    });
    if (!blob || !blob.type.startsWith('image/')) return null;
    return blob;
  } catch {
    return null;
  }
};

export const toDataUrlArtwork = async (
  entries: MediaArtworkEntry[],
  proxyUrl?: (url: string) => string,
): Promise<MediaArtworkEntry[]> => {
  const results = await Promise.all(
    entries.map(async (entry) => {
      if (!entry.src) return null;
      try {
        let blob = await fetchImageBlob(entry.src);
        if (!blob && proxyUrl && /^https?:\/\//i.test(entry.src)) {
          const proxied = proxyUrl(entry.src);
          if (proxied && proxied !== entry.src) {
            blob = await fetchImageBlob(proxied);
          }
        }
        if (!blob) return null;
        const dataUrl = await readBlobAsDataUrl(blob);
        return { src: dataUrl, sizes: entry.sizes, type: blob.type };
      } catch {
        return null;
      }
    }),
  );
  return results.filter((entry): entry is MediaArtworkEntry => entry !== null);
};
