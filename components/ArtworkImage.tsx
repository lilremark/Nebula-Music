import React, { useEffect, useMemo, useState } from 'react';
import { Disc3, ListMusic, Mic2, Music2, Radio } from 'lucide-react';
import { usePlatform } from '../platform/PlatformContext';

export type ArtworkFallbackIcon = 'disc' | 'music' | 'artist' | 'playlist' | 'radio' | 'none';

export interface ArtworkImageProps extends Omit<React.ImgHTMLAttributes<HTMLImageElement>, 'src' | 'onError'> {
  src?: string | null;
  fallbackSrc?: string | Array<string | null | undefined>;
  alt?: string;
  className?: string;
  fallbackClassName?: string;
  iconClassName?: string;
  fallbackIcon?: ArtworkFallbackIcon;
  onFinalError?: () => void;
}

const buildCandidates = (
  src: string | null | undefined,
  fallbackSrc: string | Array<string | null | undefined> | undefined,
  proxyImageUrl?: (url: string) => string,
): string[] => {
  const rawList: Array<string | null | undefined> = [
    src,
    ...(Array.isArray(fallbackSrc) ? fallbackSrc : [fallbackSrc]),
  ];
  const seen = new Set<string>();
  const out: string[] = [];

  const push = (url: string) => {
    if (url && !seen.has(url)) {
      seen.add(url);
      out.push(url);
    }
  };

  for (const item of rawList) {
    const candidate = typeof item === 'string' ? item.trim() : '';
    if (!candidate) continue;
    push(candidate);
    if (proxyImageUrl && /^https?:\/\//i.test(candidate)) {
      const proxied = proxyImageUrl(candidate);
      if (proxied && proxied !== candidate) {
        push(proxied);
      }
    }
  }
  return out;
};

const renderFallbackIcon = (icon: ArtworkFallbackIcon, className: string) => {
  switch (icon) {
    case 'artist':
      return <Mic2 className={className} aria-hidden="true" />;
    case 'playlist':
      return <ListMusic className={className} aria-hidden="true" />;
    case 'radio':
      return <Radio className={className} aria-hidden="true" />;
    case 'music':
      return <Music2 className={className} aria-hidden="true" />;
    case 'disc':
      return <Disc3 className={className} aria-hidden="true" />;
    case 'none':
    default:
      return null;
  }
};

/**
 * Resilient artwork renderer used across desktop and web.
 *
 * - Sends `referrerPolicy="no-referrer"` so external CDNs and Subsonic servers
 *   do not reject the custom `app://nebula/` origin.
 * - On desktop, automatically retries a failed `https://` image once through
 *   the Electron main-process proxy (handles servers with `Cross-Origin-Resource-Policy: same-origin`
 *   or broken MIME headers).
 * - Walks any supplied `fallbackSrc` chain before falling back to a clean icon.
 * - Renders a direct `<img>` element when loaded so existing CSS selectors
 *   (e.g. `.nebula-rail-playlist img`) continue to match.
 */
export const ArtworkImage: React.FC<ArtworkImageProps> = ({
  src,
  fallbackSrc,
  alt = '',
  className = '',
  fallbackClassName,
  iconClassName = 'w-1/3 h-1/3 max-w-12 max-h-12 opacity-40',
  fallbackIcon = 'disc',
  loading,
  draggable,
  style,
  onFinalError,
  ...rest
}) => {
  const platform = usePlatform();
  const proxyFn = platform?.proxyImageUrl;

  const fallbackKey = Array.isArray(fallbackSrc)
    ? fallbackSrc.filter(Boolean).join('\0')
    : (fallbackSrc || '');

  const candidates = useMemo(
    () => buildCandidates(src, fallbackSrc, proxyFn),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [src, fallbackKey, proxyFn],
  );

  const [index, setIndex] = useState(0);

  useEffect(() => {
    setIndex(0);
  }, [src, fallbackKey, proxyFn]);

  const activeSrc = candidates[index];

  if (!activeSrc) {
    if (fallbackIcon === 'none') return null;
    return (
      <span
        data-nebula-artwork-fallback
        className={
          fallbackClassName
          ?? `flex items-center justify-center shrink-0 overflow-hidden bg-neutral-200/80 dark:bg-white/[0.06] text-neutral-500 dark:text-white/50 ${className}`
        }
        style={style}
        aria-hidden="true"
      >
        {renderFallbackIcon(fallbackIcon, iconClassName)}
      </span>
    );
  }

  return (
    <img
      {...rest}
      src={activeSrc}
      alt={alt}
      className={className}
      loading={loading}
      draggable={draggable}
      style={style}
      referrerPolicy="no-referrer"
      onError={() => {
        if (index + 1 < candidates.length) {
          setIndex(index + 1);
        } else {
          setIndex(candidates.length);
          onFinalError?.();
        }
      }}
    />
  );
};
