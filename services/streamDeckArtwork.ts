import { STREAM_DECK_MAX_ARTWORK_LENGTH } from './streamDeckProtocol';
import { fetchAndRead, readLimitedBlob } from './httpRequest';

const MAX_ARTWORK_RESPONSE_BYTES = 8 * 1024 * 1024;
const TARGET_SIZE = 256;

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

const loadImage = (url: string): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Unable to decode artwork.'));
    image.src = url;
  });

const fetchArtworkBlob = async (url: string, signal?: AbortSignal): Promise<Blob | null> => {
  try {
    const blob = await fetchAndRead(url, async response => {
      if (!response.ok) {
        await response.body?.cancel();
        return null;
      }
      return readLimitedBlob(response, MAX_ARTWORK_RESPONSE_BYTES);
    }, { signal, cache: 'force-cache' });
    if (!blob || !blob.type.startsWith('image/') || blob.size > MAX_ARTWORK_RESPONSE_BYTES) {
      return null;
    }
    return blob;
  } catch {
    return null;
  }
};

/**
 * Fetches authenticated cover art and returns pixels only. The source URL and
 * Subsonic authentication query parameters never cross the localhost bridge.
 */
export const createSanitizedArtwork = async (
  authenticatedUrl: string,
  signal?: AbortSignal,
  targetSize: number = TARGET_SIZE,
  proxyUrl?: (url: string) => string,
): Promise<string | undefined> => {
  if (!authenticatedUrl) return undefined;
  try {
    let blob = await fetchArtworkBlob(authenticatedUrl, signal);
    if (!blob && !signal?.aborted && proxyUrl && /^https?:\/\//i.test(authenticatedUrl)) {
      const proxied = proxyUrl(authenticatedUrl);
      if (proxied && proxied !== authenticatedUrl) {
        blob = await fetchArtworkBlob(proxied, signal);
      }
    }
    if (!blob) return undefined;

    const sourceDataUrl = await readBlobAsDataUrl(blob);
    const image = await loadImage(sourceDataUrl);
    const canvas = document.createElement('canvas');
    canvas.width = targetSize;
    canvas.height = targetSize;
    const context = canvas.getContext('2d');
    if (!context) return undefined;

    const scale = Math.max(targetSize / image.naturalWidth, targetSize / image.naturalHeight);
    const width = image.naturalWidth * scale;
    const height = image.naturalHeight * scale;
    context.drawImage(
      image,
      (targetSize - width) / 2,
      (targetSize - height) / 2,
      width,
      height,
    );
    const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
    return dataUrl.length <= STREAM_DECK_MAX_ARTWORK_LENGTH ? dataUrl : undefined;
  } catch {
    return undefined;
  }
};
