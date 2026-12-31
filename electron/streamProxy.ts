/**
 * Streaming proxy for the desktop build.
 *
 * https media loads directly from the Subsonic server in the renderer. This
 * proxy handles plain-http targets (which a secure `app://` context would
 * otherwise block as mixed content) and serves as an explicit image fallback
 * when an https media server sends CORP/CORS headers that block direct loads.
 *
 * Media requests are frequently aborted by the renderer (track advance, seek,
 * preloaded next-track teardown). The abort signal must be forwarded to the
 * upstream fetch so the server connection is released promptly; otherwise
 * connections leak until the full stream finishes and the per-host connection
 * pool is exhausted, which stalls playback after a handful of tracks.
 */

import { fetchWithTrustedRedirects, UntrustedTargetError, type TrustedFetch } from './trustedFetch';

export type StreamProxyFetch = TrustedFetch;

export interface StreamProxyOptions {
  fetchImpl: StreamProxyFetch;
  isTrustedTarget(url: string): boolean;
}

const NULL_BODY_STATUSES = new Set([204, 205, 304]);

const FORWARDED_REQUEST_HEADERS = [
  'Range',
  'Accept',
  'If-None-Match',
  'If-Modified-Since',
] as const;

const FORWARDED_RESPONSE_HEADERS = [
  'content-type',
  'content-length',
  'content-range',
  'accept-ranges',
  'cache-control',
  'etag',
  'last-modified',
] as const;

/**
 * Sniff only safe raster image formats from magic bytes. Never sniff HTML, SVG,
 * or any active document type so `x-content-type-options: nosniff` + sandbox
 * CSP remain airtight.
 */
const sniffSafeRasterMime = (bytes: Uint8Array): string | null => {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }
  if (
    bytes.length >= 8
    && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47
    && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a
  ) {
    return 'image/png';
  }
  if (
    bytes.length >= 6
    && bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38
    && (bytes[4] === 0x37 || bytes[4] === 0x39) && bytes[5] === 0x61
  ) {
    return 'image/gif';
  }
  if (
    bytes.length >= 12
    && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46
    && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
  ) {
    return 'image/webp';
  }
  if (bytes.length >= 2 && bytes[0] === 0x42 && bytes[1] === 0x4d) {
    return 'image/bmp';
  }
  if (
    bytes.length >= 12
    && bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70
    && bytes[8] === 0x61 && bytes[9] === 0x76 && bytes[10] === 0x69
    && (bytes[11] === 0x66 || bytes[11] === 0x73)
  ) {
    return 'image/avif';
  }
  return null;
};

const needsRasterSniff = (contentType: string | null): boolean => {
  if (!contentType) return true;
  const normalized = contentType.split(';')[0].trim().toLowerCase();
  return !normalized || normalized === 'application/octet-stream' || normalized === 'binary/octet-stream';
};

const peekBodyForRasterMime = async (
  body: ReadableStream<Uint8Array>,
): Promise<{ body: ReadableStream<Uint8Array>; mime: string | null }> => {
  const reader = body.getReader();
  const initialChunks: Uint8Array[] = [];
  let total = 0;

  try {
    while (total < 16) {
      const { value, done } = await reader.read();
      if (done) break;
      if (value && value.byteLength > 0) {
        initialChunks.push(value);
        total += value.byteLength;
      }
    }
  } catch (err) {
    reader.releaseLock();
    throw err;
  }

  const head = new Uint8Array(Math.min(total, 16));
  let offset = 0;
  for (const chunk of initialChunks) {
    const take = Math.min(chunk.byteLength, head.byteLength - offset);
    if (take > 0) {
      head.set(chunk.subarray(0, take), offset);
      offset += take;
    }
    if (offset >= head.byteLength) break;
  }
  const mime = sniffSafeRasterMime(head);

  let chunkIndex = 0;
  const replayed = new ReadableStream<Uint8Array>({
    async pull(controller) {
      if (chunkIndex < initialChunks.length) {
        controller.enqueue(initialChunks[chunkIndex++]);
        return;
      }
      const { value, done } = await reader.read();
      if (done) {
        controller.close();
        return;
      }
      if (value) controller.enqueue(value);
    },
    cancel(reason) {
      return reader.cancel(reason);
    },
  });

  return { body: replayed, mime };
};

/**
 * Returns a `handle` function suitable for Electron's `protocol.handle`.
 * The upstream fetch inherits the renderer's abort signal so cancelled
 * requests close their connection instead of leaking it.
 */
export const createStreamProxy = ({ fetchImpl, isTrustedTarget }: StreamProxyOptions) => {
  const handle = async (request: Request): Promise<Response> => {
    const url = new URL(request.url);
    const target = url.searchParams.get('u');
    if (!target || !isTrustedTarget(target)) {
      return new Response('Forbidden', { status: 403 });
    }

    const headers = new Headers();
    for (const headerName of FORWARDED_REQUEST_HEADERS) {
      const value = request.headers.get(headerName);
      if (value) headers.set(headerName, value);
    }

    try {
      const upstream = await fetchWithTrustedRedirects(fetchImpl, isTrustedTarget, target, {
        headers,
        signal: request.signal,
      });

      const responseHeaders = new Headers();
      for (const headerName of FORWARDED_RESPONSE_HEADERS) {
        const value = upstream.headers.get(headerName);
        if (value) responseHeaders.set(headerName, value);
      }
      responseHeaders.set('x-content-type-options', 'nosniff');
      // Never let remote HTML/SVG become an active document on our privileged
      // app origin, even if it is reached through a link or an iframe.
      responseHeaders.set('content-security-policy', "default-src 'none'; sandbox; frame-ancestors 'none'");

      if (NULL_BODY_STATUSES.has(upstream.status)) {
        await upstream.body?.cancel().catch(() => {});
        return new Response(null, {
          status: upstream.status,
          statusText: upstream.statusText,
          headers: responseHeaders,
        });
      }

      let responseBody: ReadableStream<Uint8Array> | null = upstream.body;
      if (upstream.ok && responseBody && needsRasterSniff(upstream.headers.get('content-type'))) {
        const sniffed = await peekBodyForRasterMime(responseBody);
        responseBody = sniffed.body;
        if (sniffed.mime) {
          responseHeaders.set('content-type', sniffed.mime);
        }
      }

      return new Response(responseBody, {
        status: upstream.status,
        statusText: upstream.statusText,
        headers: responseHeaders,
      });
    } catch (err) {
      if (err instanceof UntrustedTargetError) return new Response('Forbidden', { status: 403 });
      if (err instanceof Error && err.name === 'AbortError') {
        // The renderer cancelled the request (e.g. it switched tracks). The
        // caller will ignore this response; returning one keeps the handler
        // well-formed without re-throwing into the protocol layer.
        return new Response('Request cancelled', { status: 499 });
      }
      return new Response('Proxy error', { status: 502 });
    }
  };

  return { handle };
};
