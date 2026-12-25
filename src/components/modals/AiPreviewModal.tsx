import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Download,
  KeyRound,
  Loader2,
  RefreshCw,
  Sparkles,
  X,
} from 'lucide-react';
import { Modal } from '../Modal';
import {
  AiPreviewError,
  aiErrorMessage,
  buildAiPrompt,
  generatePhotorealPreview,
} from '../../lib/ai';
import type { AiErrorKind, AiPreviewResult } from '../../lib/ai';
import { safeFilename } from '../../lib/share';
import { useAiStore } from '../../store/useAiStore';
import { useCatalogStore } from '../../store/useCatalogStore';
import { useDesignStore } from '../../store/useDesignStore';
import { useUiStore } from '../../store/useUiStore';
import { sceneBridge } from '../scene/sceneBridge';

type Status = 'capturing' | 'mock' | 'loading' | 'success' | 'error' | 'cancelled';

/** A clear placeholder illustration. It is never presented as an AI result. */
function MockPreview() {
  return (
    <div className="mock-wrap">
      <svg viewBox="0 0 800 600" role="img" aria-label="Placeholder illustration of a planted aquarium. No AI image was generated.">
        <defs>
          <linearGradient id="mock-bg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#0d3138" />
            <stop offset="1" stopColor="#05191d" />
          </linearGradient>
          <linearGradient id="mock-water" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#4fb8c7" stopOpacity="0.72" />
            <stop offset="0.5" stopColor="#1d7282" stopOpacity="0.82" />
            <stop offset="1" stopColor="#0c3844" stopOpacity="0.95" />
          </linearGradient>
          <linearGradient id="mock-sand" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#e2cda3" />
            <stop offset="1" stopColor="#a98b62" />
          </linearGradient>
          <linearGradient id="mock-leaf" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#8bd36f" />
            <stop offset="1" stopColor="#2f7a4c" />
          </linearGradient>
          <linearGradient id="mock-red" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#e48f63" />
            <stop offset="1" stopColor="#8e3e35" />
          </linearGradient>
          <radialGradient id="mock-glow" cx="50%" cy="0%" r="80%">
            <stop offset="0" stopColor="#d8fbff" stopOpacity="0.55" />
            <stop offset="1" stopColor="#d8fbff" stopOpacity="0" />
          </radialGradient>
        </defs>

        <rect width="800" height="600" fill="url(#mock-bg)" />
        <ellipse cx="400" cy="70" rx="360" ry="190" fill="url(#mock-glow)" opacity="0.5" />

        {/* Tank */}
        <rect x="96" y="64" width="608" height="454" rx="10" fill="#0a1d22" />
        <clipPath id="mock-tank-clip">
          <rect x="110" y="78" width="580" height="426" rx="5" />
        </clipPath>
        <g clipPath="url(#mock-tank-clip)">
          <rect x="110" y="78" width="580" height="426" fill="url(#mock-water)" />
          {/* Light beams */}
          <polygon points="300,78 430,78 520,504 200,504" fill="#e9fdff" opacity="0.09" />
          <polygon points="480,78 560,78 640,504 500,504" fill="#e9fdff" opacity="0.06" />

          {/* Background plants */}
          <g opacity="0.85">
            {[
              [174, 430, -6, 250],
              [204, 440, 4, 200],
              [596, 432, 8, 240],
              [632, 440, -4, 190],
              [566, 442, -10, 170],
            ].map(([x, y, curve, height], index) => (
              <path
                key={index}
                d={`M ${x} ${y} C ${x + curve * 2} ${y - height * 0.4}, ${x - curve * 3} ${y - height * 0.7}, ${x + curve} ${y - height}`}
                fill="none"
                stroke="#2f8b62"
                strokeWidth="7"
                strokeLinecap="round"
              />
            ))}
            {Array.from({ length: 16 }, (_, index) => {
              const side = index % 2 === 0 ? -1 : 1;
              const x = 170 + (index % 5) * 115 + (index % 3) * 12;
              const y = 250 + ((index * 37) % 150);
              return (
                <ellipse
                  key={index}
                  cx={x + side * 20}
                  cy={y}
                  rx="27"
                  ry="10"
                  fill="url(#mock-leaf)"
                  transform={`rotate(${side * 32} ${x} ${y})`}
                />
              );
            })}
          </g>

          {/* Rock mountains */}
          <polygon points="250,470 316,286 364,356 402,300 462,470" fill="#52646a" />
          <polygon points="316,286 342,356 364,356 350,330" fill="#8fa4a7" opacity="0.7" />
          <polygon points="402,300 430,382 462,470 432,470 406,372" fill="#35474d" />
          <polygon points="470,478 522,378 566,432 600,404 630,478" fill="#4b5f66" />
          <polygon points="522,378 540,426 566,432 548,398" fill="#8ba1a4" opacity="0.65" />

          {/* Driftwood */}
          <path d="M 276 466 C 322 404, 356 378, 418 308 C 442 280, 470 268, 500 228" fill="none" stroke="#6a452d" strokeWidth="22" strokeLinecap="round" />
          <path d="M 384 350 C 430 340, 468 322, 526 318" fill="none" stroke="#80563a" strokeWidth="13" strokeLinecap="round" />
          <path d="M 422 306 C 406 266, 392 244, 372 222" fill="none" stroke="#7b5237" strokeWidth="10" strokeLinecap="round" />
          <path d="M 470 276 C 494 292, 516 288, 546 268" fill="none" stroke="#69452e" strokeWidth="9" strokeLinecap="round" />

          {/* Sand and pebbles */}
          <path d="M 110 466 C 230 442, 322 474, 440 458 C 542 444, 612 460, 690 450 L 690 504 L 110 504 Z" fill="url(#mock-sand)" />
          {([
            [180, 480, 13, 7, '#8d7c66'],
            [250, 492, 10, 6, '#d5c5a6'],
            [340, 478, 15, 8, '#736d64'],
            [438, 488, 11, 6, '#e0d2b4'],
            [520, 474, 14, 7, '#8d7962'],
            [612, 486, 12, 6, '#6e7a7c'],
          ] as [number, number, number, number, string][]).map(([cx, cy, rx, ry, fill], index) => (
            <ellipse key={index} cx={cx} cy={cy} rx={rx} ry={ry} fill={fill} />
          ))}

          {/* Foreground plants */}
          <g>
            <path d="M 154 486 C 160 440, 142 428, 150 390" fill="none" stroke="#3b9052" strokeWidth="6" strokeLinecap="round" />
            {[0, 1, 2, 3, 4].map((index) => (
              <ellipse key={index} cx={148 + (index % 2) * 20 - 8} cy={450 - index * 16} rx="17" ry="7" fill="url(#mock-leaf)" transform={`rotate(${index % 2 ? -28 : 28} ${148 + (index % 2) * 20 - 8} ${450 - index * 16})`} />
            ))}
            <path d="M 528 488 C 540 462, 522 452, 536 416 C 548 396, 540 380, 556 360" fill="none" stroke="url(#mock-red)" strokeWidth="6" strokeLinecap="round" />
            {[0, 1, 2, 3, 4, 5].map((index) => (
              <ellipse key={index} cx={534 + (index % 2) * 20 - 6} cy={462 - index * 17} rx="16" ry="7" fill="url(#mock-red)" transform={`rotate(${index % 2 ? -32 : 30} ${534 + (index % 2) * 20 - 6} ${462 - index * 17})`} />
            ))}
            <ellipse cx="410" cy="482" rx="54" ry="18" fill="#3e8d55" />
            <ellipse cx="390" cy="476" rx="26" ry="10" fill="#6ac072" opacity="0.8" />
            <ellipse cx="438" cy="478" rx="22" ry="9" fill="#57aa66" opacity="0.8" />
          </g>

          {/* Fish */}
          <g>
            <ellipse cx="382" cy="204" rx="20" ry="8" fill="#3ad0ea" />
            <polygon points="364,204 344,192 348,204 344,216" fill="#ffd36a" />
            <ellipse cx="404" cy="200" rx="10" ry="5" fill="#ef5a50" />
            <ellipse cx="470" cy="250" rx="17" ry="7" fill="#f3974a" />
            <polygon points="488,250 506,240 502,250 506,260" fill="#ffd36a" />
            <ellipse cx="300" cy="266" rx="15" ry="6" fill="#f3974a" />
            <polygon points="286,266 270,257 274,266 270,275" fill="#ffd36a" />
            <ellipse cx="558" cy="336" rx="22" ry="11" fill="#e9d68c" />
            <polygon points="540,336 520,322 524,336 520,350" fill="#f7efd2" />
            <circle cx="570" cy="333" r="2.4" fill="#1b2a2e" />
            <ellipse cx="452" cy="166" rx="12" ry="5" fill="#3ad0ea" />
            <polygon points="462,166 476,158 473,166 476,174" fill="#ffd36a" />
          </g>

          {/* Floating leaves */}
          <g opacity="0.9">
            <ellipse cx="244" cy="88" rx="26" ry="8" fill="#7fc46a" />
            <ellipse cx="292" cy="96" rx="18" ry="6" fill="#9bd27a" />
            <ellipse cx="566" cy="90" rx="24" ry="7" fill="#7fc46a" />
            <ellipse cx="612" cy="98" rx="16" ry="5" fill="#9bd27a" />
          </g>

          {/* Glass reflection */}
          <polygon points="130,82 236,82 150,500 110,500 110,180" fill="#ffffff" opacity="0.07" />
          <polygon points="640,82 664,82 600,500 566,500" fill="#ffffff" opacity="0.045" />
        </g>
        <rect x="110" y="78" width="580" height="426" rx="5" fill="none" stroke="#c6f3fa" strokeOpacity="0.55" strokeWidth="2.5" />
        <rect x="82" y="62" width="636" height="26" rx="10" fill="#101b1e" />
        <rect x="88" y="508" width="624" height="20" rx="7" fill="#0b1417" />
        <rect x="250" y="40" width="300" height="15" rx="6" fill="#162427" />
        <rect x="272" y="52" width="256" height="5" rx="2.5" fill="#fff4d7" opacity="0.85" />

        {/* Studio floor shadow */}
        <ellipse cx="400" cy="560" rx="300" ry="24" fill="#031014" opacity="0.65" />
      </svg>
      <div className="mock-ribbon">
        <Sparkles size={14} aria-hidden />
        Mock placeholder · no AI image generated
      </div>
    </div>
  );
}

export function AiPreviewModal({ onClose }: { onClose: () => void }) {
  const settings = useAiStore((state) => state.settings);
  const design = useDesignStore((state) => state.design);
  const catalog = useCatalogStore((state) => state.catalog);
  const openModal = useUiStore((state) => state.openModal);
  const showToast = useUiStore((state) => state.showToast);

  const [status, setStatus] = useState<Status>('capturing');
  const [snapshot, setSnapshot] = useState<string | null>(null);
  const [result, setResult] = useState<AiPreviewResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [errorKind, setErrorKind] = useState<AiErrorKind | 'other' | null>(null);
  const [usedReference, setUsedReference] = useState(settings.mode !== 'generations');

  const aliveRef = useRef(true);
  const abortRef = useRef<AbortController | null>(null);
  const snapshotRef = useRef<string | null>(null);
  const startRef = useRef<(snap: string) => Promise<void>>(async () => undefined);

  startRef.current = async (snap: string) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setError(null);
    setErrorKind(null);
    setResult(null);
    setUsedReference(useAiStore.getState().settings.mode !== 'generations');
    setStatus('loading');
    try {
      const res = await generatePhotorealPreview({
        settings: useAiStore.getState().settings,
        design: useDesignStore.getState().design,
        catalog: useCatalogStore.getState().catalog,
        snapshotDataUrl: snap,
        signal: controller.signal,
      });
      if (!aliveRef.current || controller.signal.aborted) return;
      setResult(res);
      setUsedReference(res.endpointUsed !== 'generations');
      setStatus('success');
    } catch (caught) {
      if (!aliveRef.current || controller.signal.aborted) return;
      if (caught instanceof AiPreviewError && caught.kind === 'cancelled') {
        setStatus('cancelled');
        return;
      }
      setError(aiErrorMessage(caught));
      setErrorKind(caught instanceof AiPreviewError ? caught.kind : 'other');
      setStatus('error');
    }
  };

  useEffect(() => {
    aliveRef.current = true;
    const timer = window.setTimeout(() => {
      const snap = sceneBridge.snapshot?.() ?? null;
      if (!aliveRef.current) return;
      snapshotRef.current = snap;
      setSnapshot(snap);
      const current = useAiStore.getState().settings;
      if (!current.apiKey.trim()) {
        setStatus('mock');
        return;
      }
      if (!snap) {
        setError('Could not capture the 3D scene. WebGL may be turned off in this browser.');
        setErrorKind('other');
        setStatus('error');
        return;
      }
      void startRef.current(snap);
    }, 70);

    return () => {
      aliveRef.current = false;
      window.clearTimeout(timer);
      abortRef.current?.abort();
    };
  }, []);

  const prompt = useMemo(
    () => buildAiPrompt(design, catalog, usedReference),
    [design, catalog, usedReference],
  );

  const handleRetry = () => {
    let snap = snapshotRef.current;
    if (!snap) {
      snap = sceneBridge.snapshot?.() ?? null;
      snapshotRef.current = snap;
      setSnapshot(snap);
    }
    if (!snap) {
      setError('Could not capture the 3D scene. WebGL may be turned off in this browser.');
      setErrorKind('other');
      setStatus('error');
      return;
    }
    if (!useAiStore.getState().settings.apiKey.trim()) {
      setStatus('mock');
      return;
    }
    void startRef.current(snap);
  };

  const handleCancel = () => {
    abortRef.current?.abort();
    setStatus('cancelled');
  };

  const downloadImage = async () => {
    if (!result) return;
    const filename = `${safeFilename(design.name)}-make-it-real.png`;
    const saveBlobUrl = (href: string, revoke: boolean) => {
      const link = document.createElement('a');
      link.href = href;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      if (revoke) window.setTimeout(() => URL.revokeObjectURL(href), 1500);
    };
    if (result.imageUrl.startsWith('data:')) {
      saveBlobUrl(result.imageUrl, false);
      return;
    }
    try {
      const response = await fetch(result.imageUrl);
      if (!response.ok) throw new Error('Download failed');
      const blob = await response.blob();
      saveBlobUrl(URL.createObjectURL(blob), true);
    } catch {
      window.open(result.imageUrl, '_blank', 'noopener,noreferrer');
      showToast('Opened the image in a new tab. Right-click it and choose “Save image”.', 'info');
    }
  };

  return (
    <Modal
      title="Make it real"
      subtitle="Send a snapshot of this scene and a scene brief to your image model for a photo-real preview."
      onClose={onClose}
      size="xl"
      className="ai-modal"
    >
      {status === 'mock' && (
        <div className="ai-notice ai-notice-info">
          <KeyRound size={20} aria-hidden />
          <div>
            <strong>No image model API key is set. This is a mock placeholder, not an AI photo.</strong>
            <p>
              Press the AI button, or open Settings → AI, and add your provider key. After that, this button sends
              your 3D snapshot and the prompt below to your chosen provider and shows the result here.
            </p>
          </div>
        </div>
      )}

      {status === 'capturing' && (
        <div className="ai-notice">
          <Loader2 size={20} className="spin" aria-hidden />
          <div>
            <strong>Capturing your 3D scene…</strong>
          </div>
        </div>
      )}

      <div className="ai-grid">
        <div className="ai-panel">
          <div className="ai-panel-head">
            <span className="eyebrow">Your 3D scene</span>
            <span className="ai-panel-tag">Snapshot</span>
          </div>
          {snapshot ? (
            <img className="ai-image" src={snapshot} alt={`3D snapshot of ${design.name || 'the aquarium'}`} />
          ) : (
            <div className="ai-image ai-image-empty">
              {status === 'capturing' ? 'Capturing…' : 'No snapshot available'}
            </div>
          )}
        </div>

        <div className="ai-panel">
          <div className="ai-panel-head">
            <span className="eyebrow">Photo-real preview</span>
            <span className="ai-panel-tag">
              {status === 'success' ? 'AI result' : status === 'mock' ? 'Mock placeholder' : 'Result'}
            </span>
          </div>

          {status === 'mock' && <MockPreview />}

          {status === 'capturing' && (
            <div className="ai-state">
              <Loader2 size={26} className="spin" aria-hidden />
              <span>Preparing the preview panel…</span>
            </div>
          )}

          {status === 'loading' && (
            <div className="ai-state ai-state-loading">
              <div className="ai-loader" aria-hidden="true">
                <span />
                <span />
                <span />
              </div>
              <strong>Developing your photo-real aquarium…</strong>
              <p>
                The model is redrawing your layout with real glass, water, plants and light. This usually takes 20 to
                60 seconds.
              </p>
              <button type="button" className="btn btn-ghost btn-sm" onClick={handleCancel}>
                Cancel request
              </button>
            </div>
          )}

          {status === 'success' && result && (
            <>
              <img
                className="ai-image ai-result"
                src={result.imageUrl}
                alt={`AI generated photo-real impression of ${design.name || 'the aquarium'}`}
              />
              <p className="ai-caption">
                {result.endpointUsed === 'generations'
                  ? 'Created from the scene brief with /images/generations.'
                  : result.endpointUsed === 'chat-completions'
                    ? 'Created with your provider’s chat image model (/chat/completions).'
                    : 'Created by editing your 3D snapshot.'}{' '}
                This is an artist’s impression, so small details may differ from the final tank.
              </p>
            </>
          )}

          {(status === 'error' || status === 'cancelled') && (
            <div className="ai-state ai-state-error" role="alert">
              <AlertTriangle size={26} aria-hidden />
              {status === 'cancelled' ? (
                <>
                  <strong>Preview cancelled.</strong>
                  <p>No image was returned. You can try again whenever you are ready.</p>
                </>
              ) : (
                <>
                  <strong>Could not create the preview.</strong>
                  <p>{error}</p>
                  {errorKind === 'network' ? (
                    <p className="ai-error-tip">
                      The request stopped before any response came back. Check that the local TankCraft server is
                      running and that your internet connection works, then press Try again.
                    </p>
                  ) : errorKind !== 'other' ? (
                    <p className="ai-error-tip">
                      Fix the cause shown above in Settings → AI, then press Try again. A 401 or 403 means the API
                      key was rejected. A 404 means the model name or base URL is wrong. If the provider says it
                      has no image models, pick OpenAI or OpenRouter.
                    </p>
                  ) : null}
                </>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="ai-actions">
        {status === 'mock' && (
          <>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => openModal('settings', 'ai')}
            >
              <KeyRound size={16} aria-hidden />
              Open AI settings
            </button>
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              <X size={16} aria-hidden />
              Close
            </button>
          </>
        )}
        {status === 'loading' && (
          <button type="button" className="btn btn-soft" onClick={handleCancel}>
            Cancel
          </button>
        )}
        {status === 'success' && (
          <>
            <button type="button" className="btn btn-primary" onClick={() => void downloadImage()}>
              <Download size={16} aria-hidden />
              Download image
            </button>
            <button type="button" className="btn btn-soft" onClick={handleRetry}>
              <RefreshCw size={16} aria-hidden />
              Make another
            </button>
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              Close
            </button>
          </>
        )}
        {(status === 'error' || status === 'cancelled') && (
          <>
            <button type="button" className="btn btn-primary" onClick={handleRetry}>
              <RefreshCw size={16} aria-hidden />
              Try again
            </button>
            <button type="button" className="btn btn-soft" onClick={() => openModal('settings', 'ai')}>
              <KeyRound size={16} aria-hidden />
              Open AI settings
            </button>
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              Close
            </button>
          </>
        )}
      </div>

      <details className="ai-prompt">
        <summary>See the prompt that goes with your snapshot</summary>
        <pre>{prompt}</pre>
      </details>

      <p className="ai-footnote">
        Your key is stored only in this browser. Each request sends it to the local TankCraft server, which
        forwards it to your provider without storing or logging it. Nothing is sent while no key is set. The
        preview is an artist’s impression and does not change your design or price.
      </p>
    </Modal>
  );
}
