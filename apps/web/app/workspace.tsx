"use client";

import {
  ArrowDownToLine, ArrowUpRight, Check, Copy, FileImage, FileText, ImagePlus,
  LoaderCircle, ScanLine, ScanText, SquareDashed, Upload,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { DragEvent } from "react";

const SAMPLE_NAME = "sample-receipt.jpg";
const SAMPLE_URL = `/${SAMPLE_NAME}`;
const MAX_FILE_SIZE = 10 * 1024 * 1024;
const IMAGE_EXTENSION = /\.(jpe?g|png|webp)$/i;
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

type OcrLine = { text: string; score: number; box: [number, number][] };
type OcrResult = { width: number; height: number; elapsed_ms: number; lines: OcrLine[] };

export default function OcrWorkspace() {
  const fileInput = useRef<HTMLInputElement>(null);
  const requestRef = useRef<AbortController | null>(null);
  const [file, setFile] = useState<File>();
  const [preview, setPreview] = useState<string>();
  const [result, setResult] = useState<OcrResult>();
  const [activeLine, setActiveLine] = useState<number>();
  const [showBoxes, setShowBoxes] = useState(true);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const text = result?.lines.map((line) => line.text).join("\n") || "";

  useEffect(() => {
    return () => {
      if (preview?.startsWith("blob:")) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  useEffect(() => () => requestRef.current?.abort(), []);

  function selectFile(selected?: File) {
    if (selected) {
      if (!IMAGE_TYPES.includes(selected.type) && !IMAGE_EXTENSION.test(selected.name)) {
        setError("Choose a JPG, PNG, or WebP image.");
        return;
      }
      if (selected.size > MAX_FILE_SIZE) {
        setError("The image exceeds the 10 MB limit.");
        return;
      }
    }

    requestRef.current?.abort();
    requestRef.current = null;
    setBusy(false);
    setError("");
    setFile(selected);
    setPreview(selected ? URL.createObjectURL(selected) : SAMPLE_URL);
    setResult(undefined);
    setActiveLine(undefined);
    setCopied(false);
  }

  function dropFile(event: DragEvent<HTMLElement>) {
    event.preventDefault();
    setDragging(false);
    if (event.dataTransfer.files.length > 1) {
      setError("Choose one image at a time.");
      return;
    }
    if (event.dataTransfer.files[0]) selectFile(event.dataTransfer.files[0]);
  }

  async function recognize() {
    if (!preview || requestRef.current) return;
    const controller = new AbortController();
    requestRef.current = controller;
    setBusy(true);
    setError("");
    setResult(undefined);
    setActiveLine(undefined);
    setCopied(false);

    try {
      const form = new FormData();
      if (file) {
        form.append("file", file);
      } else {
        const sample = await fetch(SAMPLE_URL, { signal: controller.signal });
        if (!sample.ok) throw new Error("Could not load the sample image.");
        form.append("file", await sample.blob(), SAMPLE_NAME);
      }

      const response = await fetch("/api/ocr", {
        method: "POST",
        body: form,
        signal: controller.signal,
      });
      const payload = await response.json();
      if (!response.ok) {
        throw new Error(typeof payload.detail === "string" ? payload.detail : "Could not read the image.");
      }
      if (!controller.signal.aborted) setResult(payload);
    } catch (cause) {
      if (!controller.signal.aborted) {
        setError(cause instanceof Error ? cause.message : "Could not read the image.");
      }
    } finally {
      if (requestRef.current === controller) {
        requestRef.current = null;
        setBusy(false);
      }
    }
  }

  async function copyText() {
    try {
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(text);
      } else {
        const field = document.createElement("textarea");
        field.value = text;
        field.style.position = "fixed";
        field.style.opacity = "0";
        document.body.append(field);
        field.select();
        try {
          if (!document.execCommand("copy")) throw new Error("Copy unavailable");
        } finally {
          field.remove();
        }
      }
      setCopied(true);
    } catch {
      setError("Could not copy the text. You can download it instead.");
    }
  }

  function downloadText() {
    const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `${(file?.name || SAMPLE_NAME).replace(/\.[^.]+$/, "")}.txt`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <>
      <header className="site-header">
        <div className="header-inner">
          <a className="brand" href="/" aria-label="OCR Lab home">
            <span className="brand-mark"><ScanLine size={19} strokeWidth={1.9} /></span>
            OCR<span>Lab</span>
          </a>
          <a className="source-link" href="https://github.com/RapidAI/RapidOCR" target="_blank" rel="noreferrer">
            RapidOCR <ArrowUpRight size={15} />
          </a>
        </div>
      </header>

      <main className="app-shell">
        <section className="intro">
          <h1>Extract text from images</h1>
          <p>Extract English text from an image and compare each line with the original.</p>
        </section>

        <input
          ref={fileInput}
          type="file"
          accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
          aria-label="Choose an image for OCR"
          hidden
          onChange={(event) => {
            if (event.currentTarget.files?.[0]) selectFile(event.currentTarget.files[0]);
            event.currentTarget.value = "";
          }}
        />

        <div className="workspace">
          <section
            className={`panel image-panel${dragging ? " dragging" : ""}`}
            aria-labelledby="image-title"
            onDragOver={(event) => {
              event.preventDefault();
              event.dataTransfer.dropEffect = "copy";
              setDragging(true);
            }}
            onDragLeave={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false);
            }}
            onDrop={dropFile}
          >
            <div className="panel-header">
              <h2 id="image-title"><FileImage size={19} /> Input image</h2>
              <button className="button secondary small" type="button" onClick={() => fileInput.current?.click()}>
                <Upload size={15} /> Choose image
              </button>
            </div>

            <div className="preview">
              {preview ? (
                <div className="image-frame">
                  {/* Local previews can point to browser-owned blob URLs. */}
                  <img src={preview} alt={file ? `Preview of ${file.name}` : "Sample Maple Coffee receipt"} draggable={false} />
                  {showBoxes && result && result.lines.length > 0 && (
                    <svg className="boxes" viewBox={`0 0 ${result.width} ${result.height}`} aria-hidden="true">
                      {result.lines.map((line, index) => (
                        <polygon
                          key={index}
                          points={line.box.map(([x, y]) => `${x},${y}`).join(" ")}
                          className={index === activeLine ? "active" : ""}
                          vectorEffect="non-scaling-stroke"
                        />
                      ))}
                    </svg>
                  )}
                </div>
              ) : (
                <div className="preview-empty">
                  <span className="empty-icon"><ImagePlus size={27} strokeWidth={1.6} /></span>
                  <h3>No image selected</h3>
                  <p>Choose an image or drag it here.</p>
                </div>
              )}
              {dragging && <div className="drop-overlay"><ImagePlus size={30} /> Drop your image here</div>}
            </div>

            <div className="panel-footer image-footer">
              <div className="file-details">
                <FileImage size={16} />
                <span title={file?.name}>{preview ? file?.name || SAMPLE_NAME : "JPG, PNG, WebP · Up to 10 MB"}</span>
              </div>
              {preview !== SAMPLE_URL ? (
                <button className="text-button" onClick={() => selectFile()} type="button">Use sample image</button>
              ) : <span className="format-note">JPG, PNG, WebP · Up to 10 MB</span>}
            </div>
          </section>

          <section className="panel result-panel" aria-labelledby="result-title" aria-busy={busy}>
            <div className="panel-header">
              <h2 id="result-title"><FileText size={19} /> Extracted text</h2>
              <div className="result-actions">
                <button type="button" className="button secondary small" disabled={!text} onClick={copyText}>
                  {copied ? <Check size={15} /> : <Copy size={15} />}
                  <span>{copied ? "Copied" : "Copy text"}</span>
                </button>
                <button type="button" className="button secondary icon-button" disabled={!text} onClick={downloadText} title="Download text" aria-label="Download text">
                  <ArrowDownToLine size={16} />
                </button>
              </div>
            </div>

            {result?.lines.length ? (
              <div className="results">
                <ol className="line-list">
                  {result.lines.map((line, index) => (
                    <li key={index}>
                      <button className="line" type="button" aria-pressed={activeLine === index} onClick={() => { setActiveLine(index); setShowBoxes(true); }}>
                        <span className="line-index">{String(index + 1).padStart(2, "0")}</span>
                        <span className="line-text">{line.text}</span>
                        <span className="line-score" title="Confidence score">{Math.round(line.score * 100)}%</span>
                      </button>
                    </li>
                  ))}
                </ol>
              </div>
            ) : (
              <div className="result-empty" role="status">
                <span className="empty-icon">
                  {busy ? <LoaderCircle className="spin" size={27} /> : <ScanText size={27} strokeWidth={1.6} />}
                </span>
                <h3>{busy ? "Reading image…" : result ? "No text found" : "No text yet"}</h3>
                <p>{busy ? "Your results will appear here." : result ? "Try a clearer image or one with larger text." : preview ? "Select Extract text to read the image." : "Select an image to get started."}</p>
              </div>
            )}

            <div className="panel-footer result-footer">
              <span className="result-count" aria-live="polite">
                {result ? `${result.lines.length} ${result.lines.length === 1 ? "line" : "lines"} · ${result.elapsed_ms} ms` : "OCR results"}
              </span>
              <button
                className="text-button box-toggle"
                aria-pressed={showBoxes}
                type="button"
                disabled={!result?.lines.length}
                onClick={() => setShowBoxes(!showBoxes)}
              >
                <SquareDashed size={16} /> Text boxes
                <span className={`switch${showBoxes ? " on" : ""}`} aria-hidden="true" />
              </button>
            </div>
          </section>
        </div>

        {error && <p className="error-message" role="alert">{error}</p>}
        <div className="workspace-actions">
          <span className="upload-hint"><ImagePlus size={17} /> Drag and drop an image into the preview.</span>
          <button className="button primary" type="button" onClick={recognize} disabled={!preview || busy}>
            {busy ? <LoaderCircle className="spin" size={18} /> : <ScanLine size={18} />}
            {busy ? "Extracting…" : "Extract text"}
          </button>
        </div>
      </main>
    </>
  );
}
