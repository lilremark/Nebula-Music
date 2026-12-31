import { describe, expect, it, vi } from 'vitest';
import { createStreamProxy, type StreamProxyFetch } from './streamProxy';

const trusted = (url: string): boolean => url.startsWith('https://music.example');

const proxyUrl = (target: string): Request =>
  new Request(`app://nebula/proxy?u=${encodeURIComponent(target)}`);

const upstreamResponse = (
  init: { status?: number; body?: string; headers?: Record<string, string> } = {},
): Response =>
  new Response(init.body ?? 'stream', {
    status: init.status ?? 200,
    headers: init.headers ?? { 'content-type': 'audio/mpeg', 'content-length': '6' },
  });

describe('createStreamProxy', () => {
  it('forwards Range requests upstream', async () => {
    const fetchImpl = vi.fn<StreamProxyFetch>().mockResolvedValue(upstreamResponse());
    const { handle } = createStreamProxy({ fetchImpl, isTrustedTarget: trusted });

    const request = new Request(proxyUrl('https://music.example/rest/stream.view?id=1'), {
      headers: { Range: 'bytes=0-1023' },
    });
    const response = await handle(request);

    expect(response.status).toBe(200);
    expect(fetchImpl).toHaveBeenCalledWith(
      'https://music.example/rest/stream.view?id=1',
      expect.objectContaining({
        headers: expect.any(Headers),
        redirect: 'manual',
        signal: request.signal,
      }),
    );
    const init = fetchImpl.mock.calls[0][1]!;
    expect(init.headers!.get('Range')).toBe('bytes=0-1023');
  });

  it('propagates the renderer abort signal to the upstream fetch', async () => {
    const fetchImpl = vi.fn<StreamProxyFetch>().mockResolvedValue(upstreamResponse());
    const { handle } = createStreamProxy({ fetchImpl, isTrustedTarget: trusted });

    await handle(proxyUrl('https://music.example/rest/stream.view?id=1'));

    const init = fetchImpl.mock.calls[0][1]!;
    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect(init.signal).not.toBeNull();
  });

  it('releases the upstream fetch when the renderer aborts mid-stream', async () => {
    const abortController = new AbortController();
    const fetchImpl = vi
      .fn<StreamProxyFetch>()
      .mockRejectedValue(new DOMException('Aborted', 'AbortError'));

    const { handle } = createStreamProxy({ fetchImpl, isTrustedTarget: trusted });

    const request = new Request(proxyUrl('https://music.example/rest/stream.view?id=1'));
    Object.defineProperty(request, 'signal', { value: abortController.signal });
    abortController.abort();

    const response = await handle(request);
    expect(response.status).toBe(499);
    expect(fetchImpl).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ signal: abortController.signal }),
    );
  });

  it('forwards status, content-type, content-length, content-range and nosniff', async () => {
    const fetchImpl = vi
      .fn<StreamProxyFetch>()
      .mockResolvedValue(
        upstreamResponse({
          status: 206,
          headers: {
            'content-type': 'audio/mpeg',
            'content-length': '1024',
            'content-range': 'bytes 0-1023/100000',
          },
        }),
      );
    const { handle } = createStreamProxy({ fetchImpl, isTrustedTarget: trusted });

    const response = await handle(
      new Request(proxyUrl('https://music.example/rest/stream.view?id=1'), {
        headers: { Range: 'bytes=0-1023' },
      }),
    );

    expect(response.status).toBe(206);
    expect(response.headers.get('content-type')).toBe('audio/mpeg');
    expect(response.headers.get('content-length')).toBe('1024');
    expect(response.headers.get('content-range')).toBe('bytes 0-1023/100000');
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
  });

  it('returns the upstream body bytes', async () => {
    const fetchImpl = vi.fn<StreamProxyFetch>().mockResolvedValue(upstreamResponse({ body: 'abcdef' }));
    const { handle } = createStreamProxy({ fetchImpl, isTrustedTarget: trusted });

    const response = await handle(proxyUrl('https://music.example/rest/stream.view?id=1'));
    expect(await response.text()).toBe('abcdef');
  });

  it('sandboxes remote documents served from the app origin', async () => {
    const fetchImpl = vi.fn<StreamProxyFetch>().mockResolvedValue(upstreamResponse({ body: '<script>stealVault()</script>', headers: { 'content-type': 'text/html' } }));
    const { handle } = createStreamProxy({ fetchImpl, isTrustedTarget: trusted });
    const response = await handle(proxyUrl('https://music.example/remote.html'));
    expect(response.headers.get('content-security-policy')).toContain("default-src 'none'; sandbox");
  });

  it('rejects an untrusted redirect instead of fetching it', async () => {
    const fetchImpl = vi.fn<StreamProxyFetch>().mockResolvedValue(new Response(null, { status: 302, headers: { location: 'http://insecure.example/stream' } }));
    const { handle } = createStreamProxy({ fetchImpl, isTrustedTarget: trusted });
    expect((await handle(proxyUrl('https://music.example/stream'))).status).toBe(403);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('rejects requests without a trusted target', async () => {
    const fetchImpl = vi.fn<StreamProxyFetch>();
    const { handle } = createStreamProxy({ fetchImpl, isTrustedTarget: trusted });

    expect((await handle(proxyUrl('http://insecure.example/stream'))).status).toBe(403);
    expect((await handle(new Request('app://nebula/proxy'))).status).toBe(403);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('returns 502 when the upstream fetch fails', async () => {
    const fetchImpl = vi
      .fn<StreamProxyFetch>()
      .mockRejectedValue(new Error('network down'));
    const { handle } = createStreamProxy({ fetchImpl, isTrustedTarget: trusted });

    const response = await handle(proxyUrl('https://music.example/rest/stream.view?id=1'));
    expect(response.status).toBe(502);
  });

  it('forwards Accept and conditional cache headers and returns null body for 304', async () => {
    const fetchImpl = vi.fn<StreamProxyFetch>().mockResolvedValue(
      new Response(null, {
        status: 304,
        headers: {
          etag: '"abc123"',
          'cache-control': 'public, max-age=3600',
          'last-modified': 'Wed, 21 Oct 2015 07:28:00 GMT',
        },
      }),
    );
    const { handle } = createStreamProxy({ fetchImpl, isTrustedTarget: trusted });

    const request = new Request(proxyUrl('https://music.example/rest/getCoverArt.view?id=al-1'), {
      headers: {
        Accept: 'image/webp,image/*,*/*;q=0.8',
        'If-None-Match': '"abc123"',
      },
    });
    const response = await handle(request);

    expect(response.status).toBe(304);
    expect(response.headers.get('etag')).toBe('"abc123"');
    expect(response.headers.get('cache-control')).toBe('public, max-age=3600');
    expect(fetchImpl.mock.calls[0][1]!.headers!.get('If-None-Match')).toBe('"abc123"');
    expect(fetchImpl.mock.calls[0][1]!.headers!.get('Accept')).toContain('image/webp');
  });

  it('sniffs safe raster image magic bytes when upstream sends application/octet-stream', async () => {
    const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);
    const fetchImpl = vi.fn<StreamProxyFetch>().mockResolvedValue(
      new Response(pngBytes, {
        status: 200,
        headers: { 'content-type': 'application/octet-stream' },
      }),
    );
    const { handle } = createStreamProxy({ fetchImpl, isTrustedTarget: trusted });

    const response = await handle(proxyUrl('https://music.example/rest/getCoverArt.view?id=al-1'));
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('image/png');
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(pngBytes);
  });

  it('never sniffs HTML or SVG from application/octet-stream', async () => {
    const svgBytes = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"></svg>');
    const fetchImpl = vi.fn<StreamProxyFetch>().mockResolvedValue(
      new Response(svgBytes, {
        status: 200,
        headers: { 'content-type': 'application/octet-stream' },
      }),
    );
    const { handle } = createStreamProxy({ fetchImpl, isTrustedTarget: trusted });

    const response = await handle(proxyUrl('https://music.example/rest/getCoverArt.view?id=al-1'));
    expect(response.headers.get('content-type')).toBe('application/octet-stream');
    expect(response.headers.get('content-security-policy')).toContain("default-src 'none'; sandbox");
  });
});
