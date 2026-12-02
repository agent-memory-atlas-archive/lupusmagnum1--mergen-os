# -*- coding: utf-8 -*-
"""
Mergen OS — Bluetooth-Safe Dual-Channel WASAPI Loopback Meeting Audio Sidecar
Captures:
  1. Active default WASAPI Loopback output (BT Hands-Free HFP / A2DP / Speakers) -> speaker="Karşı Taraf"
  2. Active default WASAPI Microphone input                                       -> speaker=MERGEN_SPEAKER_NAME (default "Ben")
Auto-recovers when Windows switches Bluetooth profile (A2DP <-> HFP) mid-call.
Streams local Faster-Whisper transcriptions to Mergen OS (/api/meeting/feed).
"""
import argparse
import json
import os
import queue
import signal
import sys
import threading
import time
import urllib.request

import numpy as np

try:
    import pyaudiowpatch as pyaudio
except ImportError:
    print(json.dumps({"ok": False, "error": "pyaudiowpatch_missing"}), flush=True)
    sys.exit(2)

STOP_EVENT = threading.Event()


def resample_to_16k(mono: np.ndarray, src_rate: int) -> np.ndarray:
    if src_rate == 16000 or mono.size == 0:
        return mono.astype(np.float32, copy=False)
    dst_len = max(1, int(round(mono.size * 16000.0 / float(src_rate))))
    x_old = np.linspace(0.0, 1.0, num=mono.size, endpoint=False)
    x_new = np.linspace(0.0, 1.0, num=dst_len, endpoint=False)
    return np.interp(x_new, x_old, mono).astype(np.float32)


def post_transcript(base_url: str, session_id: str, speaker: str, text: str):
    payload = json.dumps({
        "sessionId": session_id,
        "speaker": speaker,
        "text": text,
    }).encode("utf-8")
    req = urllib.request.Request(
        f"{base_url.rstrip('/')}/api/meeting/feed",
        data=payload,
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=8) as resp:
            return resp.status
    except Exception as e:
        print(f"[meeting_audio] feed error ({speaker}): {e}", file=sys.stderr, flush=True)
        return 0


def capture_worker(mode: str, speaker: str, out_q: queue.Queue, rms_thresh: float):
    """
    mode='loopback' -> default WASAPI output loopback (handles BT HFP & A2DP!)
    mode='mic'      -> default WASAPI microphone input
    Automatically rebinds if Bluetooth headset switches profile mid-call.
    """
    while not STOP_EVENT.is_set():
        pa = pyaudio.PyAudio()
        stream = None
        try:
            if mode == "loopback":
                dev = pa.get_default_wasapi_loopback()
            else:
                wasapi = pa.get_host_api_info_by_type(pyaudio.paWASAPI)
                dev = pa.get_device_info_by_index(wasapi["defaultInputDevice"])

            rate = int(dev.get("defaultSampleRate", 16000))
            channels = max(1, int(dev.get("maxInputChannels", 1)))
            chunk = max(256, int(rate * 0.1))  # 100ms frames
            print(
                f"[meeting_audio] {mode} bound -> {dev.get('name')} ({rate}Hz, {channels}ch)",
                flush=True,
            )

            stream = pa.open(
                format=pyaudio.paFloat32,
                channels=channels,
                rate=rate,
                input=True,
                input_device_index=int(dev["index"]),
                frames_per_buffer=chunk,
            )

            buf = []
            speaking = False
            silence_frames = 0
            max_frames = 80  # ~8s max utterance chunk
            min_frames = 10  # ~1.0s min speech
            silence_limit = 9  # ~0.9s silence to flush

            while not STOP_EVENT.is_set():
                raw = stream.read(chunk, exception_on_overflow=False)
                arr = np.frombuffer(raw, dtype=np.float32)
                if channels > 1:
                    arr = arr.reshape(-1, channels).mean(axis=1)
                rms = float(np.sqrt(np.mean(arr * arr))) if arr.size else 0.0

                if rms >= rms_thresh:
                    speaking = True
                    silence_frames = 0
                    buf.append(arr)
                elif speaking:
                    buf.append(arr)
                    silence_frames += 1

                if speaking and (silence_frames >= silence_limit or len(buf) >= max_frames):
                    if len(buf) >= min_frames:
                        audio_16k = resample_to_16k(np.concatenate(buf), rate)
                        try:
                            out_q.put_nowait((speaker, audio_16k))
                        except queue.Full:
                            pass
                    buf.clear()
                    speaking = False
                    silence_frames = 0

        except Exception as e:
            if not STOP_EVENT.is_set():
                print(
                    f"[meeting_audio] {mode} device reset ({e}), rebinding in 1.2s...",
                    file=sys.stderr,
                    flush=True,
                )
                time.sleep(1.2)
        finally:
            try:
                if stream is not None:
                    stream.stop_stream()
                    stream.close()
            except Exception:
                pass
            try:
                pa.terminate()
            except Exception:
                pass


def transcribe_loop(out_q: queue.Queue, base_url: str, session_id: str, model_size: str, lang: str):
    from faster_whisper import WhisperModel

    print(f"[meeting_audio] loading faster-whisper ({model_size})...", flush=True)
    model = WhisperModel(model_size, device="cpu", compute_type="int8")
    print("[meeting_audio] whisper ready.", flush=True)

    whisper_lang = None if not lang or lang == "auto" else lang

    while not STOP_EVENT.is_set():
        try:
            speaker, audio_16k = out_q.get(timeout=0.5)
        except queue.Empty:
            continue

        try:
            segments, _ = model.transcribe(
                audio_16k,
                language=whisper_lang,
                beam_size=1,
                vad_filter=True,
                condition_on_previous_text=False,
            )
            text = " ".join(seg.text.strip() for seg in segments if seg.text).strip()
            # Filter tiny Whisper hallucinations on silence
            if len(text) < 3 or text.lower() in {"thank you.", "you", "thanks for watching.", "altyazı m.k."}:
                continue
            print(f"[{speaker}] {text}", flush=True)
            post_transcript(base_url, session_id, speaker, text)
        except Exception as e:
            print(f"[meeting_audio] transcribe error: {e}", file=sys.stderr, flush=True)


def list_devices():
    pa = pyaudio.PyAudio()
    out = {"loopback": None, "mic": None}
    try:
        lb = pa.get_default_wasapi_loopback()
        out["loopback"] = {"name": lb.get("name"), "rate": lb.get("defaultSampleRate"), "channels": lb.get("maxInputChannels")}
    except Exception as e:
        out["loopback_error"] = str(e)
    try:
        wasapi = pa.get_host_api_info_by_type(pyaudio.paWASAPI)
        mic = pa.get_device_info_by_index(wasapi["defaultInputDevice"])
        out["mic"] = {"name": mic.get("name"), "rate": mic.get("defaultSampleRate"), "channels": mic.get("maxInputChannels")}
    except Exception as e:
        out["mic_error"] = str(e)
    pa.terminate()
    print(json.dumps(out, ensure_ascii=False, indent=2), flush=True)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--list-devices", action="store_true")
    ap.add_argument("--url", default="http://127.0.0.1:3000")
    ap.add_argument("--session-id", default="")
    ap.add_argument("--lang", default="auto")
    ap.add_argument("--model", default=os.environ.get("MERGEN_WHISPER_MODEL", "base"))
    args = ap.parse_args()

    if args.list_devices:
        list_devices()
        return

    def _sig(*_):
        STOP_EVENT.set()

    signal.signal(signal.SIGINT, _sig)
    signal.signal(signal.SIGTERM, _sig)

    q = queue.Queue(maxsize=24)
    t_lb = threading.Thread(target=capture_worker, args=("loopback", "Karşı Taraf", q, 0.008), daemon=True)
    self_speaker = os.environ.get("MERGEN_SPEAKER_NAME", "Ben").strip() or "Ben"
    t_mic = threading.Thread(target=capture_worker, args=("mic", self_speaker, q, 0.012), daemon=True)
    t_lb.start()
    t_mic.start()

    try:
        transcribe_loop(q, args.url, args.session_id, args.model, args.lang)
    finally:
        STOP_EVENT.set()


if __name__ == "__main__":
    main()
