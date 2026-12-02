"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Lock,
  ZoomIn,
  ZoomOut,
} from "lucide-react";

interface ProtectedPdfViewerProps {
  pdfData: ArrayBuffer | null;
  loading?: boolean;
  offlineCached?: boolean;
  watermarkText?: string;
  title?: string;
  readerTheme?: "light" | "sepia" | "dark";
}

export function ProtectedPdfViewer({
  pdfData,
  loading = false,
  offlineCached = false,
  watermarkText = "StudentSpark DRM Protected",
  title = "Protected Document",
  readerTheme = "light",
}: ProtectedPdfViewerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const docRef = useRef<any>(null);
  const renderTaskRef = useRef<any>(null);

  const [numPages, setNumPages] = useState(0);
  const [pageNum, setPageNum] = useState(1);
  const [zoom, setZoom] = useState(1.15);
  const [docLoading, setDocLoading] = useState(false);
  const [pageRendering, setPageRendering] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Block Ctrl/Cmd+S and Ctrl/Cmd+P while viewing DRM PDF
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && ["s", "p"].includes(e.key.toLowerCase())) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, []);

  // Load PDF document from in-memory ArrayBuffer using local worker
  useEffect(() => {
    let cancelled = false;

    const loadDoc = async () => {
      if (docRef.current) {
        try {
          await docRef.current.destroy();
        } catch {
          // ignore
        }
        docRef.current = null;
      }
      if (!pdfData || pdfData.byteLength === 0) {
        setNumPages(0);
        setPageNum(1);
        setErrorMsg(null);
        return;
      }

      setDocLoading(true);
      setErrorMsg(null);
      try {
        const pdfjsLib = await import("pdfjs-dist");
        pdfjsLib.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
        const loadingTask = pdfjsLib.getDocument({
          data: new Uint8Array(pdfData.slice(0)),
        });
        const pdf = await loadingTask.promise;
        if (cancelled) {
          await (pdf as any).destroy?.();
          return;
        }
        docRef.current = pdf;
        setNumPages(pdf.numPages || 1);
        setPageNum(1);
      } catch (err: any) {
        if (!cancelled) {
          setErrorMsg(err?.message || "Unable to render protected PDF inside reader.");
          setNumPages(0);
        }
      } finally {
        if (!cancelled) setDocLoading(false);
      }
    };

    void loadDoc();

    return () => {
      cancelled = true;
      if (renderTaskRef.current) {
        try {
          renderTaskRef.current.cancel();
        } catch {
          // ignore
        }
      }
      if (docRef.current) {
        try {
          void docRef.current.destroy();
        } catch {
          // ignore
        }
        docRef.current = null;
      }
    };
  }, [pdfData]);

  // Render active page onto protected canvas
  useEffect(() => {
    let cancelled = false;

    const renderPage = async () => {
      const pdf = docRef.current;
      const canvas = canvasRef.current;
      if (!pdf || !canvas || !numPages) return;

      setPageRendering(true);
      try {
        if (renderTaskRef.current) {
          try {
            renderTaskRef.current.cancel();
          } catch {
            // ignore
          }
        }
        const safePage = Math.min(Math.max(1, pageNum), numPages);
        const page = await pdf.getPage(safePage);
        if (cancelled) return;

        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const viewport = page.getViewport({ scale: zoom });
        canvas.width = Math.floor(viewport.width * dpr);
        canvas.height = Math.floor(viewport.height * dpr);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;

        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        const task = page.render({ canvasContext: ctx, viewport });
        renderTaskRef.current = task;
        await task.promise;
      } catch (err: any) {
        if (err?.name !== "RenderingCancelledException" && !cancelled) {
          setErrorMsg("Failed to render PDF page.");
        }
      } finally {
        if (!cancelled) setPageRendering(false);
      }
    };

    void renderPage();
    return () => {
      cancelled = true;
    };
  }, [numPages, pageNum, zoom]);

  const shellClass =
    readerTheme === "dark"
      ? "border-slate-700 bg-slate-900 text-slate-100"
      : readerTheme === "sepia"
        ? "border-amber-200 bg-[#f6ecd7] text-[#3f3020]"
        : "border-slate-200 bg-slate-50 text-slate-800";

  return (
    <div
      onContextMenu={(e) => e.preventDefault()}
      onCopy={(e) => e.preventDefault()}
      className={`select-none rounded-2xl border overflow-hidden ${shellClass}`}
    >
      {/* In-App Only Toolbar — no Download, Print, or Open Tab */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-current/15 px-4 py-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 font-bold text-indigo-600 dark:text-indigo-400">
            <Lock className="h-3.5 w-3.5" />
            Protected In-App Reader
          </span>
          {offlineCached && (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="h-3 w-3" />
              Offline Ready
            </span>
          )}
        </div>

        {numPages > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1 rounded-xl border border-current/15 px-2 py-1">
              <button
                type="button"
                disabled={pageNum <= 1}
                onClick={() => setPageNum((p) => Math.max(1, p - 1))}
                className="rounded p-1 hover:bg-current/10 disabled:opacity-40 cursor-pointer"
                aria-label="Previous page"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <span className="px-1.5 font-mono font-bold">
                Page{" "}
                <input
                  type="number"
                  min={1}
                  max={numPages}
                  value={pageNum}
                  onChange={(e) => {
                    const n = Number(e.target.value);
                    if (Number.isFinite(n) && n >= 1 && n <= numPages) {
                      setPageNum(n);
                    }
                  }}
                  aria-label="Page number"
                  className="w-11 rounded border border-current/20 bg-transparent px-1 text-center font-mono"
                />{" "}
                / {numPages}
              </span>
              <button
                type="button"
                disabled={pageNum >= numPages}
                onClick={() => setPageNum((p) => Math.min(numPages, p + 1))}
                className="rounded p-1 hover:bg-current/10 disabled:opacity-40 cursor-pointer"
                aria-label="Next page"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="inline-flex items-center gap-1 rounded-xl border border-current/15 px-2 py-1">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.65, Number((z - 0.15).toFixed(2))))}
                className="rounded p-1 hover:bg-current/10 cursor-pointer"
                aria-label="Zoom out"
              >
                <ZoomOut className="h-3.5 w-3.5" />
              </button>
              <span className="w-11 text-center font-mono font-bold">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(2.2, Number((z + 0.15).toFixed(2))))}
                className="rounded p-1 hover:bg-current/10 cursor-pointer"
                aria-label="Zoom in"
              >
                <ZoomIn className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Canvas Viewport */}
      <div className="relative flex min-h-[60vh] max-h-[72vh] justify-center overflow-auto p-4">
        {loading || docLoading ? (
          <div className="flex flex-col items-center justify-center gap-2 py-16 text-xs opacity-75">
            <Loader2 className="h-6 w-6 animate-spin text-indigo-500" />
            <span>Loading {title}...</span>
          </div>
        ) : errorMsg ? (
          <div className="flex flex-col items-center justify-center gap-2 py-16 text-center text-xs text-rose-500 max-w-sm">
            <p className="font-bold">Could not display PDF offline</p>
            <p className="opacity-80">{errorMsg}</p>
          </div>
        ) : !pdfData ? (
          <div className="flex flex-col items-center justify-center gap-2 py-16 text-center text-xs opacity-75 max-w-sm">
            <Lock className="h-6 w-6 text-indigo-500" />
            <p className="font-bold">PDF unavailable offline</p>
            <p>Connect once and open this book to cache all pages for offline in-app reading.</p>
          </div>
        ) : (
          <div className="relative inline-block shadow-lg rounded-lg overflow-hidden bg-white">
            <canvas
              ref={canvasRef}
              draggable={false}
              onContextMenu={(e) => e.preventDefault()}
              aria-label={title}
              className="block max-w-full"
            />
            {pageRendering && (
              <div className="absolute inset-0 flex items-center justify-center bg-white/40">
                <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
              </div>
            )}
            {/* Diagonal DRM Watermark Overlay */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 flex flex-col items-center justify-around overflow-hidden opacity-15"
            >
              {[0, 1, 2].map((row) => (
                <p
                  key={row}
                  className="-rotate-12 whitespace-nowrap text-xs sm:text-sm font-extrabold uppercase tracking-widest text-slate-700"
                >
                  {watermarkText}
                </p>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
