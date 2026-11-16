import { useEffect, useRef, useState } from "react";
import { apiJson } from "../api/api-client";
import { careError } from "./care.types";
import { useCareDirty } from "./care-ui";
export function VoiceInput({
  base,
  onInsert,
  disabled = false,
  label = "text",
}: {
  base: string;
  onInsert: (text: string) => void | boolean;
  disabled?: boolean;
  label?: string;
}) {
  const [recording, setRecording] = useState(false),
    [busy, setBusy] = useState(false),
    [text, setText] = useState(""),
    [error, setError] = useState("");
  const recorder = useRef<MediaRecorder | null>(null),
    stream = useRef<MediaStream | null>(null),
    alive = useRef(true),
    abort = useRef<AbortController | null>(null),
    timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useCareDirty(recording || busy || !!text);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      abort.current?.abort();
      if (timer.current) clearTimeout(timer.current);
      if (recorder.current?.state === "recording") recorder.current.stop();
      stream.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);
  async function start() {
    setError("");
    setBusy(true);
    try {
      if (
        !navigator.mediaDevices?.getUserMedia ||
        typeof MediaRecorder === "undefined"
      )
        throw new Error(
          "Voice recording requires a supported browser and HTTPS or localhost.",
        );
      const mic = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!alive.current) {
        mic.getTracks().forEach((t) => t.stop());
        return;
      }
      stream.current = mic;
      const mime = [
        "audio/webm;codecs=opus",
        "audio/mp4",
        "audio/ogg;codecs=opus",
      ].find((x) => MediaRecorder.isTypeSupported(x));
      const rec = new MediaRecorder(mic, mime ? { mimeType: mime } : undefined);
      recorder.current = rec;
      const chunks: Blob[] = [];
      let size = 0,
        tooLarge = false;
      rec.ondataavailable = (e) => {
        if (e.data.size) {
          size += e.data.size;
          if (size > 8 * 1024 * 1024) {
            tooLarge = true;
            if (rec.state === "recording") rec.stop();
          } else chunks.push(e.data);
        }
      };
      rec.onerror = () => {
        if (alive.current)
          setError("Recording failed. Please retry or type manually.");
        if (rec.state === "recording") rec.stop();
      };
      rec.onstop = () => {
        mic.getTracks().forEach((t) => t.stop());
        if (timer.current) clearTimeout(timer.current);
        if (!alive.current) return;
        setRecording(false);
        if (tooLarge) {
          setError("Recording exceeded 8 MiB. Try a shorter recording.");
          return;
        }
        void transcribe(new Blob(chunks, { type: rec.mimeType }));
      };
      rec.start(1000);
      setRecording(true);
      timer.current = setTimeout(() => {
        if (rec.state === "recording") rec.stop();
      }, 120000);
    } catch (e) {
      stream.current?.getTracks().forEach((t) => t.stop());
      if (alive.current) setError(careError(e));
    } finally {
      if (alive.current) setBusy(false);
    }
  }
  async function transcribe(blob: Blob) {
    setBusy(true);
    abort.current = new AbortController();
    try {
      const form = new FormData();
      form.set(
        "file",
        blob,
        blob.type.includes("mp4")
          ? "dictation.mp4"
          : blob.type.includes("ogg")
            ? "dictation.ogg"
            : "dictation.webm",
      );
      const result = await apiJson<{ text: string }>(`${base}/transcribe`, {
        method: "POST",
        body: form,
        signal: abort.current.signal,
      });
      if (alive.current) setText(result.text);
    } catch (e) {
      if (alive.current) setError(careError(e));
    } finally {
      if (alive.current) setBusy(false);
    }
  }
  return (
    <div className="care-voice">
      <button
        type="button"
        disabled={disabled || busy || !!text}
        onClick={() => (recording ? recorder.current?.stop() : void start())}
      >
        {recording
          ? "Stop & transcribe"
          : busy
            ? "Transcribing…"
            : `Dictate ${label}`}
      </button>
      {recording && (
        <span role="status"> Recording · stops after 2 minutes</span>
      )}
      {error && <p role="alert">{error}</p>}
      {text && (
        <div>
          <label>
            Review transcript
            <textarea
              aria-label={`Review ${label} transcript`}
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={10000}
            />
          </label>
          <button
            type="button"
            disabled={disabled}
            onClick={() => {
              if (onInsert(text) !== false) setText("");
            }}
          >
            Insert reviewed text
          </button>
          <button type="button" onClick={() => setText("")}>
            Discard transcript
          </button>
        </div>
      )}
      <small>
        Automatic language detection. Audio is sent to OpenAI when you stop.
        Check names, numbers and negations before inserting.
      </small>
    </div>
  );
}
