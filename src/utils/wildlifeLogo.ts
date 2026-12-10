export const WILDLIFE_LOGO_PATH =
  '/assets/aistudio/Logo_WHMS_dengan_Siluet_Satwa_liar-dikompresi_98931e87.jpg';

let cachedDataUrl: string | null = null;
let inflightPromise: Promise<string | null> | null = null;

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Failed to read logo blob'));
    };
    reader.onerror = () => reject(reader.error || new Error('FileReader error'));
    reader.readAsDataURL(blob);
  });
}

export async function preloadWildlifeLogoDataUrl(): Promise<string | null> {
  if (cachedDataUrl) return cachedDataUrl;
  if (typeof window === 'undefined' || typeof fetch === 'undefined') return null;
  if (inflightPromise) return inflightPromise;

  inflightPromise = (async () => {
    try {
      const origin = window.location?.origin || '';
      const url = `${origin}${WILDLIFE_LOGO_PATH}`;
      const res = await fetch(url, { cache: 'force-cache' });
      if (!res.ok) return null;
      const blob = await res.blob();
      const dataUrl = await blobToDataUrl(blob);
      if (dataUrl.startsWith('data:image/')) {
        cachedDataUrl = dataUrl;
        return cachedDataUrl;
      }
      return null;
    } catch {
      return null;
    } finally {
      inflightPromise = null;
    }
  })();

  return inflightPromise;
}

export function getWildlifeLogoUrl(): string {
  if (cachedDataUrl) return cachedDataUrl;
  if (typeof window !== 'undefined' && window.location?.origin) {
    return `${window.location.origin}${WILDLIFE_LOGO_PATH}`;
  }
  return WILDLIFE_LOGO_PATH;
}

if (typeof window !== 'undefined') {
  void preloadWildlifeLogoDataUrl();
}

export function waitForIframeImagesAndPrint(
  iframe: HTMLIFrameElement,
  onFallbackPrint?: () => void,
  minDelayMs: number = 250
): void {
  let printed = false;

  const triggerPrint = () => {
    if (printed) return;
    printed = true;
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } catch (err) {
      console.warn('Iframe print trigger error:', err);
      onFallbackPrint?.();
    }
  };

  const waitImagesThenPrint = () => {
    const doc = iframe.contentWindow?.document;
    const imgs = doc ? Array.from(doc.images || []) : [];
    const pending = imgs.filter((img) => !img.complete);

    if (pending.length === 0) {
      setTimeout(triggerPrint, minDelayMs);
      return;
    }

    let remaining = pending.length;
    const doneOne = () => {
      remaining -= 1;
      if (remaining <= 0) {
        setTimeout(triggerPrint, Math.min(180, minDelayMs));
      }
    };

    for (const img of pending) {
      img.addEventListener('load', doneOne, { once: true });
      img.addEventListener('error', doneOne, { once: true });
    }

    // Hard cap so print dialog never stalls even if an external image hangs
    setTimeout(triggerPrint, 2000);
  };

  const doc = iframe.contentWindow?.document;
  if (doc && doc.readyState === 'complete') {
    waitImagesThenPrint();
  } else {
    iframe.addEventListener('load', waitImagesThenPrint, { once: true });
    setTimeout(waitImagesThenPrint, 1200);
  }
}
