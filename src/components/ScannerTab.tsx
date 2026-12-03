import { useCallback, useEffect, useRef, useState } from 'react';
import { BrowserMultiFormatReader, type IScannerControls } from '@zxing/browser';
import { BarcodeFormat, DecodeHintType } from '@zxing/library';
import { CameraOff, Flashlight, FlashlightOff, Keyboard, RefreshCw, Search } from 'lucide-react';
import { db } from '../db/database';
import type { Product } from '../types/models';
import { normalizeBarcode } from '../utils/inventory';

interface ScannerTabProps {
  isPaused: boolean;
  onProductFound: (product: Product) => void;
  onProductMissing: (barcode: string) => void;
}

function playScanBeep() {
  try {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate(60);
    }
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 1040;
    gain.gain.value = 0.08;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.09);
    setTimeout(() => {
      void ctx.close();
    }, 150);
  } catch {
    // Ignore audio errors on restricted devices
  }
}

export function ScannerTab({
  isPaused,
  onProductFound,
  onProductMissing,
}: ScannerTabProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const controlsRef = useRef<IScannerControls | null>(null);
  const trackRef = useRef<MediaStreamTrack | null>(null);
  const lastScanRef = useRef<{ code: string; at: number }>({ code: '', at: 0 });

  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraReady, setCameraReady] = useState(false);
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [manualCode, setManualCode] = useState('');
  const [retryKey, setRetryKey] = useState(0);

  const handleBarcodeLookup = useCallback(
    async (rawCode: string) => {
      const code = normalizeBarcode(rawCode);
      if (!code) return;

      const now = Date.now();
      if (lastScanRef.current.code === code && now - lastScanRef.current.at < 1800) {
        return;
      }
      lastScanRef.current = { code, at: now };

      playScanBeep();
      const existing = await db.products.where('barcode').equals(code).first();
      if (existing) {
        onProductFound(existing);
      } else {
        onProductMissing(code);
      }
    },
    [onProductFound, onProductMissing]
  );

  const stopCamera = useCallback(() => {
    try {
      controlsRef.current?.stop();
    } catch {
      // ignore
    }
    controlsRef.current = null;

    if (videoRef.current?.srcObject) {
      const stream = videoRef.current.srcObject as MediaStream;
      stream.getTracks().forEach((t) => t.stop());
      videoRef.current.srcObject = null;
    }
    trackRef.current = null;
    setCameraReady(false);
    setTorchOn(false);
    setTorchSupported(false);
  }, []);

  useEffect(() => {
    if (isPaused) {
      stopCamera();
      return;
    }

    let cancelled = false;

    async function startScanner() {
      setCameraError(null);
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError(
          'Tu navegador no permite acceso a cámara aquí. Asegúrate de abrir la app bajo HTTPS o usa el ingreso manual.'
        );
        return;
      }

      try {
        const hints = new Map();
        hints.set(DecodeHintType.POSSIBLE_FORMATS, [
          BarcodeFormat.EAN_13,
          BarcodeFormat.EAN_8,
          BarcodeFormat.UPC_A,
          BarcodeFormat.CODE_128,
        ]);

        const reader = new BrowserMultiFormatReader(hints, {
          delayBetweenScanAttempts: 180,
          delayBetweenScanSuccess: 1200,
        });

        const stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
        });

        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        const videoEl = videoRef.current;
        if (!videoEl) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        const videoTrack = stream.getVideoTracks()[0] ?? null;
        trackRef.current = videoTrack;
        if (videoTrack && typeof videoTrack.getCapabilities === 'function') {
          const caps = videoTrack.getCapabilities() as MediaTrackCapabilities & {
            torch?: boolean;
          };
          setTorchSupported(Boolean(caps.torch));
        }

        controlsRef.current = await reader.decodeFromStream(stream, videoEl, (result) => {
          if (result && !cancelled) {
            void handleBarcodeLookup(result.getText());
          }
        });

        if (!cancelled) {
          setCameraReady(true);
        }
      } catch (err) {
        if (cancelled) return;
        const msg =
          err instanceof Error && err.name === 'NotAllowedError'
            ? 'Permiso de cámara denegado. Habilita la cámara en Ajustes > Safari o usa el código manual.'
            : 'No se pudo iniciar la cámara trasera. Verifica que no esté en uso por otra app.';
        setCameraError(msg);
      }
    }

    void startScanner();

    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [isPaused, retryKey, handleBarcodeLookup, stopCamera]);

  async function toggleTorch() {
    const track = trackRef.current;
    if (!track) return;
    const next = !torchOn;
    try {
      await track.applyConstraints({
        advanced: [{ torch: next } as MediaTrackConstraintSet],
      });
      setTorchOn(next);
    } catch {
      setTorchSupported(false);
    }
  }

  function handleManualSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!manualCode.trim()) return;
    const code = manualCode;
    setManualCode('');
    lastScanRef.current = { code: '', at: 0 };
    void handleBarcodeLookup(code);
  }

  return (
    <div className="space-y-4">
      {/* Camera Viewport */}
      <div className="relative overflow-hidden rounded-3xl border border-slate-800 bg-black aspect-[4/3]">
        <video
          ref={videoRef}
          playsInline
          muted
          autoPlay
          className="h-full w-full object-cover"
        />

        {/* Aiming Reticle */}
        {!cameraError && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
            <div className="h-36 w-64 rounded-2xl border-2 border-emerald-400/80 shadow-[0_0_0_9999px_rgba(2,6,23,0.45)]">
              <div className="h-0.5 w-full animate-pulse bg-emerald-400/70 mt-[70px]" />
            </div>
            <span className="mt-4 rounded-full bg-slate-950/80 px-3 py-1 text-xs font-medium text-slate-200">
              {cameraReady ? 'Apunta al código EAN-13 / barra' : 'Iniciando cámara trasera...'}
            </span>
          </div>
        )}

        {/* Torch Button */}
        {torchSupported && !cameraError && (
          <button
            type="button"
            onClick={toggleTorch}
            className="absolute right-3 top-3 flex h-11 w-11 items-center justify-center rounded-full bg-slate-950/80 text-white backdrop-blur-sm active:scale-95"
            aria-label={torchOn ? 'Apagar linterna' : 'Encender linterna'}
          >
            {torchOn ? (
              <FlashlightOff className="h-5 w-5 text-amber-400" />
            ) : (
              <Flashlight className="h-5 w-5" />
            )}
          </button>
        )}

        {/* Error Overlay */}
        {cameraError && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/95 p-6 text-center">
            <CameraOff className="mb-3 h-10 w-10 text-rose-400" />
            <p className="text-sm font-medium text-slate-200">{cameraError}</p>
            <button
              type="button"
              onClick={() => setRetryKey((k) => k + 1)}
              className="mt-4 flex items-center gap-1.5 rounded-xl bg-slate-800 px-4 py-2.5 text-xs font-bold text-white"
            >
              <RefreshCw className="h-4 w-4" />
              Reintentar Cámara
            </button>
          </div>
        )}
      </div>

      {/* Manual Barcode Entry Fallback */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
        <div className="mb-2 flex items-center gap-2 text-slate-300">
          <Keyboard className="h-4 w-4 text-emerald-400" />
          <h3 className="text-sm font-bold">Ingreso manual o código dañado</h3>
        </div>
        <form onSubmit={handleManualSubmit} className="flex gap-2">
          <input
            type="text"
            inputMode="numeric"
            value={manualCode}
            onChange={(e) => setManualCode(e.target.value)}
            placeholder="Escribe código de barras..."
            className="h-11 flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3.5 text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
          />
          <button
            type="submit"
            className="flex h-11 items-center gap-1.5 rounded-xl bg-emerald-500 px-4 text-sm font-bold text-slate-950 active:scale-95"
          >
            <Search className="h-4 w-4" />
            Buscar
          </button>
        </form>
        <p className="mt-2 text-[11px] text-slate-400">
          Si ya existe abre salida de bodega; si es nuevo, busca su info en internet para que la
          confirmes o la escribas tú.
        </p>
      </section>
    </div>
  );
}
