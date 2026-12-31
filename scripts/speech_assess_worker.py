#!/usr/bin/env python3
"""Standalone persistent local loopback speech assessment & verbatim ASR worker for IELTS Folio.

Dual local speech engines (100% offline at runtime, CPU-friendly, zero ffmpeg runtime dependency):
  - Engine A (Known-text Pronunciation Assessment): `pronunciada` 2.0 (Apache-2.0 ONNX + numpy)
    with calibrated en-GB / en-US IPA support, adaptive noise/silence pre-gate, and minimal-pair
    phoneme contrast diagnostics.
  - Engine B (Free-Speech Verbatim ASR): supports both `faster-whisper` (small.en / distil-small.en
    INT8 CPU) and `onnx-asr` (`nemo-parakeet-tdt-0.6b-v2` INT8 ONNX), with automatic fallback,
    per-word timestamps, hesitation pause detection, filler preservation, and net/gross WPM.

Security & Isolation:
  - Strictly binds loopback (`127.0.0.1` / `localhost` / `::1`); refuses non-loopback hosts.
  - Optional shared bearer token via `FOLIO_SPEECH_WORKER_TOKEN` (constant-time verification).
  - Forces all HuggingFace / XDG / model caches to `FOLIO_SPEECH_CACHE_DIR` (defaulting under
    `W:\\conda\\envs\\folio-asr\\models_cache` or `<sys.prefix>/models_cache`, never `C:\\Users\\...\\.cache`).
  - Offline-first at runtime (`HF_HUB_OFFLINE=1`, `local_files_only=True`); downloads weights ONLY
    when explicitly invoked with `--download-models`.
  - Clean auto-shutdown on `--parent-pid` exit, `--idle-timeout`, `POST /shutdown`, or SIGINT/SIGTERM.

Usage:
  W:\\conda\\envs\\folio-asr\\python.exe scripts\\speech_assess_worker.py --port 0
  W:\\conda\\envs\\folio-asr\\python.exe scripts\\speech_assess_worker.py --self-test
  W:\\conda\\envs\\folio-asr\\python.exe scripts\\speech_assess_worker.py --download-models
"""

from __future__ import annotations

import argparse
import base64
import ctypes
from email.parser import BytesParser
from email.policy import default as email_policy_default
from functools import lru_cache
import hashlib
import hmac
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import io
import json
import math
import os
from pathlib import Path
import re
import signal
import socket
import struct
import sys
import threading
import time
from typing import Any
import urllib.parse
import wave

import numpy as np

# ---------------------------------------------------------------------------
# Cache & Offline Environment Setup (MUST happen before ML library imports)
# ---------------------------------------------------------------------------

SCRIPT_DIR = Path(__file__).resolve().parent
ROOT_DIR = SCRIPT_DIR.parent
TARGET_SR = 16000
MAX_AUDIO_BYTES = 40 * 1024 * 1024  # 40 MiB cap per request (handles up to 180s 48kHz stereo PCM16)
MAX_AUDIO_SECONDS = 180.0           # 3-minute safety cap
PARAKEET_MAX_SINGLE_CHUNK_SEC = 31.0
PARAKEET_TARGET_CHUNK_SEC = 25.0
PARAKEET_MIN_CHUNK_SEC = 16.0
DEFAULT_ASR_ENGINE = "auto"         # Resolved empirically below; supports 'parakeet' & 'faster-whisper'
DEFAULT_ASR_PREFERENCE = ("parakeet", "faster-whisper")  # Empirical winner: Parakeet INT8 (3.5-17x faster, 0% WER)

ALLOWED_LOOPBACK_HOSTS = frozenset({"127.0.0.1", "localhost", "::1"})


def resolve_default_cache_dir(explicit: str | None = None) -> Path:
    """Resolve model cache directory strictly avoiding C:\\Users\\...\\.cache."""
    if explicit and str(explicit).strip():
        return Path(str(explicit).strip()).resolve()
    env_dir = os.environ.get("FOLIO_SPEECH_CACHE_DIR", "").strip()
    if env_dir:
        return Path(env_dir).resolve()
    prefix_cache = Path(sys.prefix) / "models_cache"
    # Prefer the conda env's own drive (e.g. W:\conda\envs\folio-asr\models_cache)
    if str(prefix_cache).upper().startswith("W:") or prefix_cache.exists():
        return prefix_cache
    known_w_cache = Path(r"W:\conda\envs\folio-asr\models_cache")
    if known_w_cache.parent.exists():
        return known_w_cache
    return (ROOT_DIR / ".cache" / "speech-models").resolve()


def configure_offline_cache_env(cache_dir: Path, *, allow_network: bool = False) -> None:
    """Direct all HF / XDG / XET caches under `cache_dir` and enforce offline mode by default."""
    cache_dir.mkdir(parents=True, exist_ok=True)
    hf_home = cache_dir / "hf"
    os.environ["HF_HOME"] = str(hf_home)
    os.environ["HUGGINGFACE_HUB_CACHE"] = str(hf_home / "hub")
    os.environ["HF_XET_CACHE"] = str(hf_home / "xet")
    os.environ["XDG_CACHE_HOME"] = str(cache_dir / "xdg")
    if not allow_network:
        os.environ["HF_HUB_OFFLINE"] = "1"
        os.environ["TRANSFORMERS_OFFLINE"] = "1"
    else:
        os.environ.pop("HF_HUB_OFFLINE", None)
        os.environ.pop("TRANSFORMERS_OFFLINE", None)


# ---------------------------------------------------------------------------
# Pure Python + NumPy WAV Decoder & Polyphase Resampler (ZERO ffmpeg!)
# ---------------------------------------------------------------------------

@lru_cache(maxsize=16)
def _kaiser_lowpass(up: int, down: int, beta: float = 5.0) -> tuple[np.ndarray, int]:
    """Kaiser-windowed FIR anti-aliasing lowpass filter matching scipy.signal.resample_poly."""
    max_rate = max(up, down)
    f_c = 1.0 / max_rate
    half_len = 10 * max_rate
    numtaps = 2 * half_len + 1
    m = np.arange(0, numtaps, dtype=np.float64) - (0.5 * (numtaps - 1))
    h = f_c * np.sinc(f_c * m)
    h *= np.kaiser(numtaps, beta)
    s = float(np.sum(h))
    if s != 0.0:
        h /= s
    h.flags.writeable = False
    return h, half_len


def resample_audio_poly(samples: np.ndarray, orig_sr: int, target_sr: int = TARGET_SR) -> np.ndarray:
    """Pure-NumPy polyphase anti-aliased resampling to `target_sr` Hz float32 mono."""
    x = np.asarray(samples, dtype=np.float32)
    if x.ndim != 1:
        raise ValueError("resample_audio_poly expects 1-D mono samples")
    if len(x) == 0 or orig_sr == target_sr:
        return x.copy()
    if orig_sr <= 0 or target_sr <= 0:
        raise ValueError(f"invalid sample rate: {orig_sr} -> {target_sr}")

    g = math.gcd(int(orig_sr), int(target_sr))
    up = int(target_sr) // g
    down = int(orig_sr) // g

    # Guard against huge prime ratios (e.g. 44101 Hz): fall back to clean linear interpolation
    if max(up, down) > 640:
        n_out = max(1, int(round(len(x) * (target_sr / float(orig_sr)))))
        t_in = np.linspace(0.0, 1.0, len(x), endpoint=False, dtype=np.float64)
        t_out = np.linspace(0.0, 1.0, n_out, endpoint=False, dtype=np.float64)
        return np.interp(t_out, t_in, x.astype(np.float64)).astype(np.float32)

    n_in = len(x)
    n_out = -(-n_in * up // down)
    h, half_len = _kaiser_lowpass(up, down)
    h_scaled = h * up
    n_pre_pad = down - (half_len % down)
    n_pre_remove = (half_len + n_pre_pad) // down
    hp = np.concatenate([np.zeros(n_pre_pad, dtype=np.float64), h_scaled])
    k_taps = -(-len(hp) // up)
    hp = np.concatenate([hp, np.zeros(k_taps * up - len(hp), dtype=np.float64)])

    b_max = ((n_out - 1 + n_pre_remove) * down) // up
    xs = np.zeros(max(k_taps + n_in, b_max + k_taps + 1), dtype=np.float64)
    xs[k_taps : k_taps + n_in] = x.astype(np.float64)

    y = np.empty(n_out, dtype=np.float64)
    for i0 in range(min(up, n_out)):
        m0 = (i0 + n_pre_remove) * down
        r, b0 = m0 % up, m0 // up
        taps = hp[r::up][:k_taps][::-1]
        cnt = len(range(i0, n_out, up))
        win = np.lib.stride_tricks.as_strided(
            xs[b0 + 1 :],
            shape=(cnt, k_taps),
            strides=(xs.strides[0] * down, xs.strides[0]),
            writeable=False,
        )
        y[i0::up] = win @ taps
    return np.clip(y, -1.0, 1.0).astype(np.float32)


def _decode_ieee_float_or_extensible_wav(raw: bytes) -> tuple[np.ndarray, int]:
    """Parse RIFF/WAVE bytes directly to support PCM (8/16/24/32-bit), IEEE float32/64, and EXTENSIBLE."""
    if len(raw) < 44 or raw[0:4] != b"RIFF" or raw[8:12] != b"WAVE":
        raise ValueError("invalid WAV header (expected RIFF/WAVE)")

    pos = 12
    fmt_tag: int | None = None
    channels: int = 0
    sample_rate: int = 0
    bits_per_sample: int = 0
    data_chunk: bytes | None = None

    while pos + 8 <= len(raw):
        cid = raw[pos : pos + 4]
        csz = struct.unpack_from("<I", raw, pos + 4)[0]
        pos += 8
        chunk = raw[pos : pos + csz]
        pos += csz + (csz & 1)  # RIFF word-alignment padding

        if cid == b"fmt ":
            if len(chunk) < 16:
                raise ValueError("truncated WAV fmt chunk")
            fmt_tag, channels, sample_rate, _, _, bits_per_sample = struct.unpack_from("<HHIIHH", chunk, 0)
            if fmt_tag == 0xFFFE and len(chunk) >= 40:
                sub_tag = struct.unpack_from("<H", chunk, 24)[0]
                fmt_tag = sub_tag
        elif cid == b"data":
            data_chunk = chunk
            break

    if fmt_tag is None or data_chunk is None or channels <= 0 or sample_rate <= 0:
        raise ValueError("WAV missing fmt or data chunk")

    if fmt_tag == 1:  # PCM
        if bits_per_sample == 8:
            arr = (np.frombuffer(data_chunk, dtype=np.uint8).astype(np.float32) - 128.0) / 128.0
        elif bits_per_sample == 16:
            usable = len(data_chunk) - (len(data_chunk) % 2)
            arr = np.frombuffer(data_chunk[:usable], dtype="<i2").astype(np.float32) / 32768.0
        elif bits_per_sample == 24:
            usable = len(data_chunk) - (len(data_chunk) % 3)
            b = np.frombuffer(data_chunk[:usable], dtype=np.uint8).reshape(-1, 3)
            signed = (
                b[:, 0].astype(np.int32)
                | (b[:, 1].astype(np.int32) << 8)
                | (b[:, 2].astype(np.int32) << 16)
            )
            signed = np.where(signed >= 0x800000, signed - 0x1000000, signed)
            arr = signed.astype(np.float32) / 8388608.0
        elif bits_per_sample == 32:
            usable = len(data_chunk) - (len(data_chunk) % 4)
            arr = np.frombuffer(data_chunk[:usable], dtype="<i4").astype(np.float32) / 2147483648.0
        else:
            raise ValueError(f"unsupported PCM bit depth: {bits_per_sample}")
    elif fmt_tag == 3:  # IEEE Float
        if bits_per_sample == 32:
            usable = len(data_chunk) - (len(data_chunk) % 4)
            arr = np.frombuffer(data_chunk[:usable], dtype="<f4").astype(np.float32)
        elif bits_per_sample == 64:
            usable = len(data_chunk) - (len(data_chunk) % 8)
            arr = np.frombuffer(data_chunk[:usable], dtype="<f8").astype(np.float32)
        else:
            raise ValueError(f"unsupported IEEE float bit depth: {bits_per_sample}")
    else:
        raise ValueError(f"unsupported WAV format tag: {fmt_tag} (send PCM or IEEE float WAV)")

    if channels > 1:
        usable_frames = (len(arr) // channels) * channels
        arr = arr[:usable_frames].reshape(-1, channels).mean(axis=1)

    arr = np.nan_to_num(arr, nan=0.0, posinf=1.0, neginf=-1.0)
    arr = np.clip(arr, -1.0, 1.0).astype(np.float32, copy=False)
    return arr, int(sample_rate)


def decode_wav_bytes_to_16k_mono(raw: bytes) -> tuple[np.ndarray, int, float]:
    """Decode WAV bytes (stdlib `wave` fast-path + RIFF fallback) to 16kHz mono float32.

    Returns: (samples_16k_float32, orig_sample_rate, duration_sec)
    """
    if not raw:
        raise ValueError("empty audio payload")
    if len(raw) > MAX_AUDIO_BYTES:
        raise ValueError(f"audio payload exceeds limit ({MAX_AUDIO_BYTES // (1024 * 1024)} MiB)")

    samples: np.ndarray
    sr: int
    try:
        with wave.open(io.BytesIO(raw), "rb") as wf:
            ch = wf.getnchannels()
            sw = wf.getsampwidth()
            sr = wf.getframerate()
            n_frames = wf.getnframes()
            if ch <= 0 or sr <= 0:
                raise ValueError("invalid WAV channel count or sample rate")
            frames = wf.readframes(n_frames)
        if sw == 1:
            arr = (np.frombuffer(frames, dtype=np.uint8).astype(np.float32) - 128.0) / 128.0
        elif sw == 2:
            usable = len(frames) - (len(frames) % 2)
            arr = np.frombuffer(frames[:usable], dtype="<i2").astype(np.float32) / 32768.0
        elif sw == 3:
            usable = len(frames) - (len(frames) % 3)
            b = np.frombuffer(frames[:usable], dtype=np.uint8).reshape(-1, 3)
            signed = (
                b[:, 0].astype(np.int32)
                | (b[:, 1].astype(np.int32) << 8)
                | (b[:, 2].astype(np.int32) << 16)
            )
            signed = np.where(signed >= 0x800000, signed - 0x1000000, signed)
            arr = signed.astype(np.float32) / 8388608.0
        elif sw == 4:
            usable = len(frames) - (len(frames) % 4)
            arr = np.frombuffer(frames[:usable], dtype="<i4").astype(np.float32) / 2147483648.0
        else:
            raise ValueError(f"unsupported WAV sample width: {sw}")
        if ch > 1:
            usable = (len(arr) // ch) * ch
            arr = arr[:usable].reshape(-1, ch).mean(axis=1)
        samples = np.clip(np.nan_to_num(arr, nan=0.0, posinf=1.0, neginf=-1.0), -1.0, 1.0).astype(np.float32)
    except (wave.Error, EOFError):
        samples, sr = _decode_ieee_float_or_extensible_wav(raw)

    if len(samples) == 0:
        raise ValueError("WAV contains zero audio samples")

    duration_sec = len(samples) / float(sr)
    if duration_sec > MAX_AUDIO_SECONDS:
        raise ValueError(f"audio duration {duration_sec:.1f}s exceeds {MAX_AUDIO_SECONDS:.0f}s limit")

    if sr != TARGET_SR:
        samples = resample_audio_poly(samples, sr, TARGET_SR)
    return samples, sr, float(len(samples) / float(TARGET_SR))


def encode_pcm16_wav(samples: np.ndarray, sr: int = TARGET_SR) -> bytes:
    """Helper for self-test / synthesis: encode float32 [-1, 1] mono array as 16-bit PCM WAV bytes."""
    pcm = np.clip(np.asarray(samples, dtype=np.float32), -1.0, 1.0)
    pcm16 = (pcm * 32767.0).astype("<i2")
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        wf.writeframes(pcm16.tobytes())
    return buf.getvalue()


# ---------------------------------------------------------------------------
# Adaptive Noise-Floor & Speech-Energy Sanity Gate
# ---------------------------------------------------------------------------

def analyze_speech_gate(wav: np.ndarray, sr: int = TARGET_SR) -> dict[str, Any]:
    """Adaptive noise-floor, spectral-flux, vocal-band, and speech-energy sanity gate.

    Rejects digital silence, steady fan/AC noise, pink/white noise, and pure tonal hum BEFORE
    neural models run, while accurately passing both tightly-trimmed single words (0.25s) and
    long continuous IELTS Part 2 responses (30-120s).
    """
    x = np.asarray(wav, dtype=np.float32)
    duration_sec = float(len(x) / float(sr)) if sr > 0 else 0.0
    if len(x) < int(sr * 0.05):
        return {
            "speechDetected": False,
            "reason": "too_short",
            "durationSec": round(duration_sec, 3),
            "activeSpeechSec": 0.0,
            "speechPct": 0,
            "peakDb": -100.0,
            "rmsDb": -100.0,
            "noiseFloorDb": -100.0,
            "snrDb": 0.0,
            "vocalRatio": 0.0,
            "spectralFlatness": 1.0,
            "spectralFluxP75": 0.0,
            "spectralFluxP90": 0.0,
            "acousticPauses": [],
            "acousticMaxSilenceSec": 0.0,
        }

    # Remove DC offset
    x = x - float(np.mean(x))
    peak = float(np.max(np.abs(x)))
    rms = float(np.sqrt(np.mean(x * x)))
    eps = 1e-10
    peak_db = 20.0 * math.log10(max(peak, eps))
    rms_db = 20.0 * math.log10(max(rms, eps))

    if peak_db < -48.0 or rms_db < -60.0:
        return {
            "speechDetected": False,
            "reason": "silence",
            "durationSec": round(duration_sec, 3),
            "activeSpeechSec": 0.0,
            "speechPct": 0,
            "peakDb": round(peak_db, 1),
            "rmsDb": round(rms_db, 1),
            "noiseFloorDb": round(rms_db, 1),
            "snrDb": 0.0,
            "vocalRatio": 0.0,
            "spectralFlatness": 1.0,
            "spectralFluxP75": 0.0,
            "spectralFluxP90": 0.0,
            "acousticPauses": [],
            "acousticMaxSilenceSec": 0.0,
        }

    frame_len = int(sr * 0.025)  # 25 ms = 400 samples
    hop = int(sr * 0.010)        # 10 ms = 160 samples
    n_fft = 512
    n_frames = max(1, 1 + (len(x) - frame_len) // hop)
    if len(x) < frame_len:
        padded = np.pad(x, (0, frame_len - len(x)))
        frames = padded[None, :]
        n_frames = 1
    else:
        strides = (x.strides[0] * hop, x.strides[0])
        frames = np.lib.stride_tricks.as_strided(x, shape=(n_frames, frame_len), strides=strides)

    frame_rms = np.sqrt(np.mean(frames * frames, axis=1) + 1e-12)
    frame_db = 20.0 * np.log10(np.maximum(frame_rms, eps))

    # Spectral analysis per frame (pure NumPy rfft)
    win = np.hanning(frame_len).astype(np.float32)
    spec = np.abs(np.fft.rfft(frames * win[None, :], n=n_fft, axis=1))
    power = spec * spec + 1e-12
    freqs = np.fft.rfftfreq(n_fft, d=1.0 / sr)

    vocal_mask = (freqs >= 250.0) & (freqs <= 3800.0)
    total_pow = np.sum(power, axis=1)
    vocal_pow = np.sum(power[:, vocal_mask], axis=1)
    vocal_ratio = vocal_pow / np.maximum(total_pow, 1e-12)

    # Spectral flatness (Wiener entropy) over 100..6500 Hz
    band_mask = (freqs >= 100.0) & (freqs <= 6500.0)
    band_pow = power[:, band_mask]
    geo_mean = np.exp(np.mean(np.log(band_pow), axis=1))
    arith_mean = np.mean(band_pow, axis=1)
    flatness = geo_mean / np.maximum(arith_mean, 1e-12)

    # Normalized spectral flux across consecutive frames (speech has strong consonant/vowel transitions;
    # stationary fan noise, white noise, and pure hum have very low spectral flux!)
    mag_norm = spec / np.maximum(np.sum(spec, axis=1, keepdims=True), 1e-9)
    if n_frames > 1:
        flux = np.sum(np.abs(np.diff(mag_norm, axis=0)), axis=1)
        flux_p75 = float(np.percentile(flux, 75))
        flux_p90 = float(np.percentile(flux, 90))
    else:
        flux_p75 = 0.0
        flux_p90 = 0.0

    # Adaptive floor & dynamic range
    noise_floor_db = float(np.percentile(frame_db, 15))
    speech_p95_db = float(np.percentile(frame_db, 95))
    snr_db = max(0.0, speech_p95_db - noise_floor_db)
    db_iqr = float(np.percentile(frame_db, 85) - np.percentile(frame_db, 25))

    # Active speech threshold adapts to both quiet pauses and tightly-trimmed speech
    if snr_db >= 10.0:
        energy_thr = max(-52.0, min(speech_p95_db - 28.0, noise_floor_db + 7.5))
    else:
        # Tightly trimmed clip or stationary noise; rely on spectral & dynamic-range checks below
        energy_thr = max(-50.0, speech_p95_db - 22.0)

    active_mask = (frame_db >= energy_thr) & (vocal_ratio >= 0.25) & (flatness <= 0.62)

    # Morphological closing: bridge tiny <=100ms stop-consonant closures inside words
    if n_frames > 10:
        closed = active_mask.copy()
        gap_run = 0
        gap_start = -1
        for i in range(n_frames):
            if not closed[i]:
                if gap_start < 0:
                    gap_start = i
                gap_run += 1
            else:
                if gap_start > 0 and 0 < gap_run <= 10:
                    closed[gap_start:i] = True
                gap_run = 0
                gap_start = -1
        active_mask = closed

    active_frames = int(np.sum(active_mask))
    active_speech_sec = active_frames * (hop / float(sr))

    # Evaluate spectral stats over active frames (or whole clip if none)
    sel = active_mask if active_frames >= 3 else np.ones(n_frames, dtype=bool)
    mean_vocal = float(np.mean(vocal_ratio[sel]))
    mean_flat = float(np.mean(flatness[sel]))
    # Tonal hum check: single narrow spectral peak dominating >62% of power with flat envelope
    peak_bin_ratio = float(np.mean(np.max(power[sel], axis=1) / np.maximum(total_pow[sel], 1e-12)))

    # Stationary noise / hum / fan-rumble / white-noise rejection logic.
    # Empirically: stationary fan/white/pink/hum has snr_db <= 4 dB and db_iqr <= 3 dB,
    # while even tightly-trimmed single words (0.33s) have snr_db >= 11 dB and vocal >= 0.54.
    reason = "ok"
    speech_detected = True

    if active_speech_sec < 0.08:
        speech_detected = False
        reason = "no_speech_energy"
    elif peak_bin_ratio > 0.62 and snr_db < 10.0:
        speech_detected = False
        reason = "tonal_hum"
    elif mean_flat > 0.50 and snr_db < 14.0:
        speech_detected = False
        reason = "broadband_noise"
    elif mean_vocal < 0.36 and snr_db < 10.0:
        speech_detected = False
        reason = "low_freq_rumble"
    elif snr_db < 7.5 and db_iqr < 5.0:
        speech_detected = False
        reason = "stationary_noise"

    # Extract internal acoustic pauses (gaps >= 0.40s strictly between first and last active frame)
    acoustic_pauses: list[dict[str, float]] = []
    acoustic_max_sil = 0.0
    if speech_detected and active_frames >= 5:
        active_idx = np.where(active_mask)[0]
        first_a, last_a = int(active_idx[0]), int(active_idx[-1])
        run_start = -1
        for i in range(first_a, last_a + 1):
            if not active_mask[i]:
                if run_start < 0:
                    run_start = i
            elif run_start >= 0:
                dur = (i - run_start) * (hop / float(sr))
                if dur >= 0.40:
                    st_s = round(run_start * (hop / float(sr)), 3)
                    en_s = round(i * (hop / float(sr)), 3)
                    acoustic_pauses.append({"start": st_s, "end": en_s, "dur": round(dur, 3)})
                    if dur > acoustic_max_sil:
                        acoustic_max_sil = dur
                run_start = -1

    speech_pct = int(round(100.0 * min(1.0, active_speech_sec / max(duration_sec, 0.01)))) if speech_detected else 0
    return {
        "speechDetected": speech_detected,
        "reason": reason,
        "durationSec": round(duration_sec, 3),
        "activeSpeechSec": round(active_speech_sec if speech_detected else 0.0, 3),
        "speechPct": speech_pct,
        "peakDb": round(peak_db, 1),
        "rmsDb": round(rms_db, 1),
        "noiseFloorDb": round(noise_floor_db, 1),
        "snrDb": round(snr_db, 1),
        "vocalRatio": round(mean_vocal, 3),
        "spectralFlatness": round(mean_flat, 3),
        "spectralFluxP75": round(flux_p75, 3),
        "spectralFluxP90": round(flux_p90, 3),
        "acousticPauses": acoustic_pauses,
        "acousticMaxSilenceSec": round(acoustic_max_sil, 3),
    }


# ---------------------------------------------------------------------------
# Engine A: Known-Text Pronunciation Assessment (`pronunciada 2.0`)
# ---------------------------------------------------------------------------

# High-frequency IELTS UK-vs-US lexical splits (standard British RP / SSB IPA).
# Used automatically when accent == 'en-GB' and no caller targetIpa is passed.
UK_LEXICAL_IPA_OVERRIDES: dict[str, str] = {
    "schedule": "ˈʃedjuːl",
    "scheduled": "ˈʃedjuːld",
    "scheduling": "ˈʃedjuːlɪŋ",
    "schedules": "ˈʃedjuːlz",
    "leisure": "ˈleʒə",
    "vitamin": "ˈvɪtəmɪn",
    "vitamins": "ˈvɪtəmɪnz",
    "privacy": "ˈprɪvəsi",
    "advertisement": "ədˈvɜːtɪsmənt",
    "advertisements": "ədˈvɜːtɪsmənts",
    "mobile": "ˈməʊbaɪl",
    "vase": "vɑːz",
    "garage": "ˈɡærɑːʒ",
    "clerk": "klɑːk",
    "either": "ˈaɪðə",
    "neither": "ˈnaɪðə",
    "route": "ruːt",
    "tomato": "təˈmɑːtəʊ",
    "tomatoes": "təˈmɑːtəʊz",
    "aluminium": "ˌæljəˈmɪniəm",
    "inquiry": "ɪnˈkwaɪəri",
    "herb": "hɜːb",
    "herbs": "hɜːbz",
    "controversy": "ˈkɒntrəvɜːsi",
    "laboratory": "ləˈbɒrətri",
    "process": "ˈprəʊses",
    "status": "ˈsteɪtəs",
    "lever": "ˈliːvə",
    "zebra": "ˈzebrə",
    "dynasty": "ˈdɪnəsti",
    "missile": "ˈmɪsaɪl",
    "agile": "ˈædʒaɪl",
    "fertile": "ˈfɜːtaɪl",
    "hostile": "ˈhɒstaɪl",
    "fragile": "ˈfrædʒaɪl",
    "futile": "ˈfjuːtaɪl",
    "yogurt": "ˈjɒɡət",
    "yoghurt": "ˈjɒɡət",
    "ballet": "ˈbæleɪ",
    "brochure": "ˈbrəʊʃə",
    "debris": "ˈdebriː",
    "lieutenant": "lefˈtenənt",
    "borough": "ˈbʌrə",
    "thorough": "ˈθʌrə",
    "patron": "ˈpeɪtrən",
    "epoch": "ˈiːpɒk",
    "beta": "ˈbiːtə",
    "omega": "ˈəʊmɪɡə",
    "simultaneous": "ˌsɪmlˈteɪniəs",
    "simultaneously": "ˌsɪmlˈteɪniəsli",
    "anti": "ˈænti",
    "semi": "ˈsemi",
}

# Allophone pairs that represent normal UK/US dialectal or positional variation rather than learner errors
BENIGN_ALLOPHONE_PAIRS: frozenset[tuple[str, str]] = frozenset(
    {
        ("ɑ", "ɔ"), ("ɔ", "ɑ"),
        ("ə", "ɜ˞"), ("ɜ˞", "ə"),
        ("l", "l̴"), ("l̴", "l"),
        ("t", "ɾ"), ("ɾ", "t"),
        ("d", "ɾ"), ("ɾ", "d"),
        ("ɑ", "ɒ"), ("ɒ", "ɑ"),
        ("ɔ", "ɒ"), ("ɒ", "ɔ"),
        ("ʌ", "ə"), ("ə", "ʌ"),
    }
)

# Concise learner-friendly pronunciation tips (Chinese, IELTS-focused)
CONTRAST_TIPS: dict[tuple[str, str], str] = {
    ("ɪ", "i"): "短元音 /ɪ/ 读得偏像长元音 /iː/（如 bit vs beat），舌位略降、口型更放松短促",
    ("i", "ɪ"): "长元音 /iː/ 偏短像 /ɪ/（如 beat vs bit），嘴角略向两侧展开并拉稳元音",
    ("ʊ", "u"): "短元音 /ʊ/ 偏像 /uː/（如 full vs fool），双唇不必过度撮圆",
    ("u", "ʊ"): "长元音 /uː/ 偏短像 /ʊ/，注意双唇收圆并保持足够音长",
    ("æ", "ɛ"): "梅花音 /æ/ 开口偏小像 /e/（如 bad vs bed），下巴明显放低、舌尖抵下齿",
    ("ɛ", "æ"): "短元音 /e/ 开口偏大像 /æ/，收小开口度、保持干脆",
    ("θ", "s"): "清咬舌音 /θ/ 读成了 /s/，舌尖需轻触上齿背送气",
    ("θ", "f"): "清咬舌音 /θ/ 读成了 /f/，改用舌尖轻抵上齿而非下唇",
    ("θ", "t"): "清咬舌音 /θ/ 读成了 /t/，舌尖轻伸至上下齿间持续摩擦送气",
    ("ð", "z"): "浊咬舌音 /ð/ 读成了 /z/，舌尖轻触上齿背并振动声带",
    ("ð", "d"): "浊咬舌音 /ð/ 读成了 /d/，不要完全堵死气流，保持轻微摩擦",
    ("ɹ", "l"): "卷舌近音 /r/ 与边音 /l/ 混淆，发 /r/ 时舌尖后卷且不触碰上齿龈",
    ("l", "ɹ"): "边音 /l/ 偏向 /r/，发 /l/ 时舌尖需明确抵住上齿龈",
    ("v", "w"): "唇齿音 /v/ 读成了 /w/，上齿轻咬下唇内侧并振动声带",
    ("w", "v"): "半元音 /w/ 读成了 /v/，双唇收圆前突，牙齿不要碰下唇",
    ("v", "f"): "浊辅音 /v/ 清化成了 /f/，发声时注意声带振动",
    ("ŋ", "n"): "后鼻音 /ŋ/ 读成了前鼻音 /n/，舌后部抬起贴软腭、舌尖放平",
    ("n", "ŋ"): "前鼻音 /n/ 读成了 /ŋ/，舌尖抵住上齿龈再鼻腔出气",
    ("ʃ", "s"): "卷舌擦音 /ʃ/ 偏向 /s/，双唇略微前突、舌叶抬向硬腭",
    ("ʒ", "dʒ"): "浊擦音 /ʒ/（如 leisure）保持气流顺滑摩擦，避免读成重塞擦音",
    ("tʃ", "ʃ"): "塞擦音 /tʃ/ 缺少起首爆破感，先舌尖轻抵再迅速释放",
    ("dʒ", "ʒ"): "浊塞擦音 /dʒ/ 缺少起首成阻，先成阻再轻柔释放",
    ("eɪ", "ɛ"): "双元音 /eɪ/ 滑动不足，注意从 /e/ 平滑滑向 /ɪ/",
    ("oʊ", "ɔ"): "双元音 /əʊ/ 滑动不足，收尾双唇顺势收圆滑向 /ʊ/",
    ("aɪ", "ɑ"): "双元音 /aɪ/ 滑动不够饱满，注意清晰过渡到 /ɪ/",
    ("aʊ", "ɑ"): "双元音 /aʊ/ 结尾双唇要自然收圆滑向 /ʊ/",
}

DISPLAY_IPA_MAP: dict[str, str] = {
    "i": "iː",
    "u": "uː",
    "ɑ": "ɑː",
    "ɔ": "ɔː",
    "ɜ˞": "ɜː",
    "ɹ": "r",
    "l̴": "l",
    "oʊ": "əʊ",
}


CALIBRATED_EN_PHONES: frozenset[str] = frozenset(
    {
        "aɪ", "aʊ", "b", "d", "dʒ", "eɪ", "f", "g", "h", "i", "j", "k", "l", "l̴",
        "m", "n", "oʊ", "p", "s", "t", "tʃ", "u", "v", "w", "z", "æ", "ð", "ŋ",
        "ɑ", "ɔ", "ɔɪ", "ə", "ɛ", "ɜ˞", "ɪ", "ɹ", "ʃ", "ʊ", "ʒ", "θ",
    }
)

_EN_SIMPLE_VOWELS = "iɪuʊɛæɑɔəa"


def _select_ipa_variant(raw_ipa: str, accent: str = "en-GB") -> str:
    """Pick the best single pronunciation variant from dictionary strings like 'bæθ.bɑ:θ' or 'dæns. dɑ:ns'."""
    s = str(raw_ipa or "").strip()
    if not s:
        return ""
    s = re.sub(r"^[/\[\s]+|[/\]\s]+$", "", s)
    # Split on semicolon / comma first (drop foreign/editorial notes after ';')
    parts = [p.strip() for p in re.split(r"[;,]", s) if p.strip()]
    if not parts:
        return ""
    # Filter out non-IPA editorial notes (e.g. "(?@)", CJK comments, partial suffixes starting with "-")
    clean_parts = [
        p for p in parts
        if not p.startswith("-") and not p.startswith("(") and not re.search(r"[\u4e00-\u9fff?@]", p)
    ]
    s = clean_parts[0] if clean_parts else parts[0]

    # Split spaced variant separator like "dæns. dɑ:ns" or "puә. pɒ:"
    variants: list[str]
    if ". " in s:
        variants = [v.strip() for v in s.split(". ") if v.strip()]
    elif "." in s and "'" not in s and "ˈ" not in s and " " not in s:
        # Handle unspaced ECDICT BATH-split variants like "bæθ.bɑ:θ"
        dot_parts = [v.strip() for v in s.split(".") if v.strip()]
        if (
            len(dot_parts) == 2
            and len(dot_parts[0]) >= 2
            and len(dot_parts[1]) >= 2
            and dot_parts[0][0] == dot_parts[1][0]
            and dot_parts[0][-1] == dot_parts[1][-1]
        ):
            variants = dot_parts
        else:
            variants = [s]
    else:
        variants = [s]

    if len(variants) >= 2 and accent.lower().startswith("en-gb"):
        v0, v1 = variants[0], variants[1]
        # ECDICT puts US BATH /æ/ first and UK /ɑ:/ second (e.g. "bæθ.bɑ:θ", "dæns. dɑ:ns")
        if "æ" in v0 and ("ɑ:" in v1 or "ɑː" in v1):
            return v1
    return variants[0]


def _is_dj_ecdict_ipa(s: str) -> bool:
    """Detect legacy DJ / ECDICT phonetic notation (i=/ɪ/, i:=/iː/, ei=/eɪ/, ә:=/ɜː/, ɒ:=/ɔː/, єә=/eə/)."""
    if re.search(r"[\u04d9\u0454:]", s):
        return True
    # Modern Oxford/Cambridge IPA uses ɪ/ʊ/ɜ; DJ omits ɪ/ʊ and writes ei/ai/au/ɒi/ɔi/əu/ou or closed-syllable i/u
    if not re.search(r"[ɪʊɜ]", s):
        if re.search(r"(?:ei|ai|au|ɒi|ɔi|əu|ou)", s):
            return True
        if re.search(r"[iu](?![ː:\s]|$)(?=[bcdfghjklmnpqrstvwxyzðθʃʒŋɡ])", s):
            return True
    return False


def _separate_non_diphthong_vowels(word_ipa: str) -> str:
    """Insert syllable breaks '.' between adjacent vowels that are NOT one of the 5 tied English diphthongs.

    Prevents `pronunciada.text.generic._syllables(merge_vowels=True)` from fusing centering diphthongs
    or hiatus sequences (`ɪə`, `ɛə`, `ʊə`, `iə`, `uə`, `ie͡ɪ`, `a͡ɪə`) into uncalibrated phones.
    """
    # Tokenize into tied units (X͡Y), r-colored ɜ˞, optional groups (...), or single chars
    toks = re.findall(r".\u0361.|ɜ˞|\([^)]*\)|.", word_ipa)
    out: list[str] = []

    def is_vowel_tok(t: str) -> bool:
        if not t or t.startswith("("):
            return False
        if t == "ɜ˞":
            return True
        if "\u0361" in t:
            return t[0] in _EN_SIMPLE_VOWELS or t[-1] in _EN_SIMPLE_VOWELS
        return len(t) == 1 and t in _EN_SIMPLE_VOWELS

    for t in toks:
        if out and is_vowel_tok(out[-1]) and is_vowel_tok(t):
            out.append(".")
        out.append(t)
    return "".join(out)


def sanitize_raw_ipa_for_universal(raw_ipa: str, accent: str = "en-GB") -> str:
    """Clean Oxford/ECDICT IPA for `pronunciada`'s universal `lang='ipa'` tier without forcing US rhotics."""
    s = _select_ipa_variant(raw_ipa, accent=accent)
    if not s:
        return ""
    is_dj = _is_dj_ecdict_ipa(s)
    # Repair known ECDICT mojibake sequences
    s = re.sub(r"\\+:", "ɜː", s)
    s = (
        s.replace("\u04d9", "ə")
        .replace("\u01dd", "ə")
        .replace("\u0454", "ɛ")
        .replace("\u03b5", "ɛ")
        .replace(":", "ː")
        .replace("ɡ", "g")
        .replace("'", "ˈ")
        .replace("\u2019", "ˈ")
        .replace("\u02ca", "ˈ")
    )
    if accent.lower().startswith("en-gb"):
        s = re.sub(r"\([rɹ]\)", "", s)
    else:
        s = re.sub(r"\(([rɹ])\)", "ɹ", s)

    if is_dj:
        s = s.replace("əː", "ɜː").replace("ɒː", "ɔː")
        s = s.replace("iː", "\x01").replace("uː", "\x02")
        for src, dst in (
            ("ei", "eɪ"), ("ai", "aɪ"), ("au", "aʊ"),
            ("ɒi", "ɔɪ"), ("ɔi", "ɔɪ"), ("əu", "əʊ"), ("ou", "oʊ"),
        ):
            s = s.replace(src, dst)
        # Convert DJ short i/u before consonants (including across stress/syllable marks ˈ ˌ .)
        # or in centering iə/uə -> ɪ/ʊ, keeping happy-vowel word-final i.
        words_dj = s.split()
        conv_words: list[str] = []
        for wd in words_dj:
            wd = re.sub(r"i(?=[ˈˌ.]*[bcdfghjklmnpqrstvwxyzðθʃʒŋgə])", "ɪ", wd)
            wd = re.sub(r"u(?=[ˈˌ.]*[bcdfghjklmnpqrstvwxyzðθʃʒŋgə])", "ʊ", wd)
            conv_words.append(wd)
        s = " ".join(conv_words)
        s = s.replace("\x01", "iː").replace("\x02", "uː")

    s = re.sub(r"(^|\s)\.", r"\1ˌ", s)
    s = s.replace("r", "ɹ")
    s = re.sub(r"\s+", " ", s).strip()
    return s


def sanitize_target_ipa_for_en_core(raw_ipa: str, accent: str = "en-GB") -> str:
    """Normalize Oxford/Cambridge/ECDICT IPA into `pronunciada`'s 40 calibrated English ZIPA symbols."""
    s = sanitize_raw_ipa_for_universal(raw_ipa, accent=accent)
    if not s:
        return ""
    # Reject obvious corrupt dictionary mojibake so caller falls back cleanly to English G2P
    if re.search(r"[\^\\?@\u4e00-\u9fff]", s):
        return ""

    # Centering diphthongs eə -> ɛə
    s = s.replace("eə", "ɛə")
    # Tie affricates and the 5 calibrated English diphthongs so generic.py groups each into 1 phone
    for src, dst in (
        ("tʃ", "t\u0361ʃ"),
        ("dʒ", "d\u0361ʒ"),
        ("eɪ", "e\u0361ɪ"),
        ("aɪ", "a\u0361ɪ"),
        ("ɔɪ", "ɔ\u0361ɪ"),
        ("aʊ", "a\u0361ʊ"),
        ("əʊ", "o\u0361ʊ"),
        ("oʊ", "o\u0361ʊ"),
    ):
        s = s.replace(src, dst)
    # Un-tied e -> ɛ
    s = re.sub(r"e(?!\u0361)", "ɛ", s)
    # NURSE ɜː / ɜ / ɝ / ɚ -> ɜ˞ (en.json calibrated inventory uses ɜ˞)
    s = s.replace("ɝ", "ɜ˞").replace("ɚ", "ɜ˞")
    s = re.sub(r"ɜː?(?!˞)", "ɜ˞", s)
    # STRUT ʌ -> ə (en.json calibrated inventory folds ʌ into ə)
    s = s.replace("ʌ", "ə")
    # LOT ɒ -> ɑ (we attach ɔ as acceptable alt below)
    s = s.replace("ɒ", "ɑ")
    # Strip ː (calibrated English inventory differentiates by quality, not length mark)
    s = s.replace("ː", "")
    # Prevent generic.py from fusing adjacent non-diphthong vowels (e.g. ɪə, ɛə, ʊə, i.eɪ)
    s = " ".join(_separate_non_diphthong_vowels(w) for w in s.split())
    s = re.sub(r"\s+", " ", s).strip()
    return s


def _target_uses_calibrated_en_phones(target: dict[str, Any]) -> bool:
    """Ensure every phone in an IPA-built English target belongs to `pronunciada`'s 40-phone calibrated set."""
    if any(str(w).startswith("ipa_dropped:") for w in (target.get("warnings") or [])):
        return False
    words = target.get("words") or []
    if not words:
        return False
    for w in words:
        syls = w.get("syllables") or []
        if not syls:
            return False
        for syl in syls:
            for p in syl.get("phones") or []:
                if p.get("ipa") not in CALIBRATED_EN_PHONES:
                    return False
    return True


def _enrich_en_target_allophones(target: dict[str, Any]) -> dict[str, Any]:
    """Attach standard UK/US calibrated allophone alternatives inside `pronunciada`'s 40-phone set."""
    for w in target.get("words") or []:
        syls = w.get("syllables") or []
        for syl in syls:
            is_unstressed = syl.get("stress") == 0 and len(syls) > 1
            for p in syl.get("phones") or []:
                ipa = p.get("ipa", "")
                alts = p.setdefault("alts", [])
                existing = {a[0] for a in alts if a}
                if ipa == "ɑ" and "ɔ" not in existing:
                    alts.append(["ɔ", -0.4])
                elif ipa == "ɔ" and "ɑ" not in existing:
                    alts.append(["ɑ", -0.7])
                elif ipa == "l" and "l̴" not in existing:
                    alts.append(["l̴", -0.7])
                elif ipa == "ɜ˞" and "ə" not in existing:
                    alts.append(["ə", -0.5])
                elif ipa == "ə" and "ɜ˞" not in existing:
                    alts.append(["ɜ˞", -0.9])
                elif ipa == "t" and "ɾ" not in existing:
                    alts.append(["ɾ", -1.4])
                elif is_unstressed and ipa == "ɪ":
                    # Standard English weak-vowel neutralization in unstressed syllables (celebrate, responsible)
                    if "ə" not in existing:
                        alts.append(["ə", -0.4])
                    if "i" not in existing:
                        alts.append(["i", -0.7])
                elif is_unstressed and ipa == "ə" and "ɪ" not in existing:
                    alts.append(["ɪ", -0.7])
                elif is_unstressed and ipa == "u":
                    # Unstressed weak /u/ in hiatus (e.g. individual, actually, usually)
                    if "ʊ" not in existing:
                        alts.append(["ʊ", -0.5])
                    if "ə" not in existing:
                        alts.append(["ə", -0.7])
                elif is_unstressed and ipa == "ʊ":
                    # Unstressed weak /ʊ/ in polysyllables (e.g. particular, influence, sanctuary)
                    if "u" not in existing:
                        alts.append(["u", -0.5])
                    if "ə" not in existing:
                        alts.append(["ə", -0.6])
    return target


def _lpc_formants(frame: np.ndarray, sr: int = TARGET_SR, order: int = 14) -> list[float]:
    """Estimate lowest 3 vocal-tract formant frequencies (Hz) via pure-NumPy autocorrelation LPC."""
    x = np.asarray(frame, dtype=np.float64)
    if len(x) < 160:
        return []
    x = x - float(np.mean(x))
    x = np.append(x[0], x[1:] - 0.97 * x[:-1])
    x = x * np.hamming(len(x))
    r = np.correlate(x, x, mode="full")[len(x) - 1 : len(x) + order]
    if r[0] < 1e-10:
        return []
    idx = np.abs(np.arange(order)[:, None] - np.arange(order)[None, :])
    try:
        a = np.linalg.solve(r[idx] + np.eye(order) * 1e-8, -r[1 : order + 1])
    except Exception:
        return []
    roots = np.roots(np.concatenate([[1.0], a]))
    roots = roots[np.imag(roots) >= 0.01]
    if len(roots) == 0:
        return []
    angles = np.arctan2(np.imag(roots), np.real(roots))
    freqs = angles * (sr / (2.0 * np.pi))
    bws = -0.5 * (sr / (2.0 * np.pi)) * np.log(np.maximum(np.abs(roots), 1e-9))
    return sorted([float(f) for f, bw in zip(freqs, bws) if 180.0 < f < 4500.0 and bw < 520.0])[:3]


def _estimate_speaker_vtl_scale(pcm: np.ndarray, sr: int = TARGET_SR) -> float:
    """Estimate vocal-tract length normalization factor from median voiced F3 (female-equivalent 2850 Hz)."""
    frame_len = int(sr * 0.030)
    hop = int(sr * 0.020)
    if len(pcm) < frame_len:
        return 1.0
    n_f = 1 + (len(pcm) - frame_len) // hop
    if n_f <= 0:
        return 1.0
    rms = np.array(
        [float(np.sqrt(np.mean(pcm[i * hop : i * hop + frame_len] ** 2))) for i in range(n_f)],
        dtype=np.float64,
    )
    max_r = float(np.max(rms)) if len(rms) else 0.0
    if max_r < 1e-6:
        return 1.0
    thr = max_r * 0.35
    f3s: list[float] = []
    step = max(1, n_f // 12)
    for i in range(0, n_f, step):
        if rms[i] >= thr:
            fs = _lpc_formants(pcm[i * hop : i * hop + frame_len], sr=sr)
            if len(fs) >= 3 and 2150.0 <= fs[2] <= 3550.0:
                f3s.append(fs[2])
    if not f3s:
        return 1.0
    return float(max(0.85, min(1.32, 2850.0 / float(np.median(f3s)))))


def _is_uk_fronted_goat_segment(pcm: np.ndarray, t0: float, t1: float, sr: int = TARGET_SR) -> bool:
    """Verify acoustically that a vowel segment is British fronted GOAT [əʉ]/[əʊ] rather than PRICE [aɪ] or FACE [eɪ].

    Modern RP / SSB fronts GOAT /əʊ/ toward [əʉ], which `pronunciada`'s US English acoustic adapter often
    maps to `aɪ` or `eɪ`. Speaker-normalized onset/offset formants cleanly separate British fronted GOAT
    (mid onset F1, central F2, close rounded offset F1) from genuine PRICE (open low onset F1 + large F2
    glide + open offset) and FACE (front high F2 onset/offset).
    """
    i0 = max(0, int(t0 * sr))
    i1 = min(len(pcm), int(t1 * sr))
    seg = pcm[i0:i1]
    if len(seg) < 400:
        c = (i0 + i1) // 2
        seg = pcm[max(0, c - 360) : min(len(pcm), c + 360)]
    if len(seg) < 256:
        return False
    scale = _estimate_speaker_vtl_scale(pcm, sr=sr)
    n = len(seg)
    f_on = _lpc_formants(seg[: max(256, int(n * 0.48))], sr=sr)
    f_off = _lpc_formants(seg[min(n - 256, int(n * 0.52)) :], sr=sr)
    if len(f_on) < 2 or len(f_off) < 2:
        return False
    f1_on, f2_on = f_on[0] * scale, f_on[1] * scale
    f1_off, f2_off = f_off[0] * scale, f_off[1] * scale
    df2 = f2_off - f2_on

    is_price = (
        (f1_off >= 615.0)
        or (f1_on >= 900.0 and df2 >= 520.0)
        or (f1_on >= 860.0 and f1_off >= 565.0 and df2 >= 420.0)
    )
    is_face = (f2_on >= 2130.0) or (f2_off >= 2370.0 and f2_on >= 1980.0)
    return (not is_price) and (not is_face) and (f1_off <= 610.0)


def _format_display_ipa(phone_ipa: str, accent: str) -> str:
    if accent.lower().startswith("en-gb"):
        return DISPLAY_IPA_MAP.get(phone_ipa, phone_ipa)
    if phone_ipa == "oʊ":
        return "oʊ"
    return DISPLAY_IPA_MAP.get(phone_ipa, phone_ipa)


class PronunciationEngine:
    """Lazy-loaded, thread-safe wrapper around `pronunciada 2.0`."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._loaded = False
        self._available = False
        self._version = "2.0"
        self._last_error: str | None = None
        self._pronunciada: Any = None
        self._phones_for: Any = None
        self._phones_from_ipa: Any = None
        self._score_phones: Any = None

        try:
            import importlib.util
            self._available = importlib.util.find_spec("pronunciada") is not None
        except Exception:
            self._available = False

    @property
    def available(self) -> bool:
        return self._available

    @property
    def loaded(self) -> bool:
        return self._loaded

    @property
    def name(self) -> str:
        return f"pronunciada-{self._version}"

    @property
    def last_error(self) -> str | None:
        return self._last_error

    def ensure_loaded(self) -> None:
        if self._loaded:
            return
        with self._lock:
            if self._loaded:
                return
            try:
                import pronunciada
                from pronunciada.core import get_scorer, phones_for, phones_from_ipa, score_phones

                self._pronunciada = pronunciada
                self._version = str(getattr(pronunciada, "__version__", "2.0"))
                self._phones_for = phones_for
                self._phones_from_ipa = phones_from_ipa
                self._score_phones = score_phones
                # Warm up the singleton English scorer so subsequent calls are ~75ms
                get_scorer("en")
                self._loaded = True
                self._available = True
                self._last_error = None
            except Exception as exc:
                self._last_error = f"pronunciada load failed: {exc}"
                raise

    def _build_target_for_en_gb(self, text: str, target_ipa: str | None, accent: str) -> tuple[dict[str, Any] | None, str]:
        """Build a calibrated `pronunciada` target dict respecting `en-GB` IPA when provided or known."""
        is_gb = accent.lower().startswith("en-gb")
        clean_text = re.sub(r"[*_`~]+", "", str(text or ""))
        clean_text = re.sub(r"\s+", " ", clean_text).strip()

        # Case 1: Caller explicitly provided targetIpa
        if target_ipa and str(target_ipa).strip():
            raw_ipa_str = str(target_ipa).strip()
            is_dj = _is_dj_ecdict_ipa(_select_ipa_variant(raw_ipa_str, accent=accent))
            zipa_str = sanitize_target_ipa_for_en_core(raw_ipa_str, accent=accent)
            if zipa_str:
                try:
                    ipa_words = [w for w in zipa_str.split() if w]
                    text_words = re.findall(r"[A-Za-z0-9]+(?:['’\-][A-Za-z0-9]+)*", clean_text)
                    # Also align hyphenated compounds (e.g. "well-known" with "ˌwel ˈnəʊn")
                    aligned_words = text_words
                    if text_words and len(ipa_words) != len(text_words):
                        split_hyph = re.findall(r"[A-Za-z0-9]+(?:['’][A-Za-z0-9]+)*", clean_text)
                        if len(ipa_words) == len(split_hyph):
                            aligned_words = split_hyph
                    # Use calibrated English core if word counts align (or single word / no text)
                    if not aligned_words or len(ipa_words) == len(aligned_words):
                        # When accent=en-GB and caller passed legacy ECDICT IPA (which encodes US pronunciations
                        # for schedule/leisure/vitamin/privacy), upgrade known UK-split words to UK RP IPA!
                        if is_gb and is_dj and aligned_words:
                            upgraded_ipa_words = list(ipa_words)
                            for idx_w, orig_w in enumerate(aligned_words):
                                uk_ov = UK_LEXICAL_IPA_OVERRIDES.get(orig_w.lower())
                                if uk_ov:
                                    uk_zipa = sanitize_target_ipa_for_en_core(uk_ov, accent=accent)
                                    if uk_zipa and " " not in uk_zipa:
                                        upgraded_ipa_words[idx_w] = uk_zipa
                            zipa_str = " ".join(upgraded_ipa_words)

                        tgt = self._phones_from_ipa(zipa_str, text=" ".join(aligned_words) or zipa_str, lang="en")
                        if _target_uses_calibrated_en_phones(tgt):
                            # Restore original orthography on each word so UI displays clean words
                            if aligned_words and len(tgt.get("words") or []) == len(aligned_words):
                                for w_obj, orig_w in zip(tgt["words"], aligned_words):
                                    w_obj["text"] = orig_w
                            return _enrich_en_target_allophones(tgt), "uk-ipa" if is_gb else "ipa-en"
                except Exception:
                    pass

        # Case 2: Standard English G2P enriched with UK lexical overrides (e.g. schedule, leisure, vitamin)
        if not clean_text:
            return None, "ipa"

        tgt = self._phones_for(clean_text, "en")
        if not (tgt.get("words") or []):
            raise ValueError("targetText contains no scorable English words")
        if is_gb:
            replaced_any = False
            for w_obj in tgt.get("words") or []:
                norm_w = re.sub(r"^[^a-zA-Z]+|[^a-zA-Z]+$", "", str(w_obj.get("text") or "")).lower()
                uk_ipa = UK_LEXICAL_IPA_OVERRIDES.get(norm_w)
                if uk_ipa:
                    try:
                        uk_sub = self._phones_from_ipa(
                            sanitize_target_ipa_for_en_core(uk_ipa, accent=accent),
                            text=w_obj.get("text") or norm_w,
                            lang="en",
                        )
                        _enrich_en_target_allophones(uk_sub)
                        if uk_sub.get("words"):
                            uk_syls = uk_sub["words"][0].get("syllables") or []
                            if uk_syls:
                                w_obj["syllables"] = uk_syls
                                replaced_any = True
                    except Exception:
                        pass
            if replaced_any:
                return _enrich_en_target_allophones(tgt), "en-gb-lex"
            return _enrich_en_target_allophones(tgt), "en"
        return tgt, "en"

    def assess(
        self,
        wav_16k: np.ndarray,
        target_text: str,
        *,
        accent: str = "en-GB",
        target_ipa: str | None = None,
        mode: str = "word",
        use_raw_ipa: bool = False,
    ) -> dict[str, Any]:
        """Run adaptive noise gate + `pronunciada` assessment + minimal-pair contrast diagnostics."""
        t0 = time.perf_counter()
        gate = analyze_speech_gate(wav_16k, TARGET_SR)
        clean_text = re.sub(r"[*_`~]+", "", str(target_text or ""))
        clean_text = re.sub(r"\s+", " ", clean_text).strip()
        norm_accent = "en-US" if str(accent or "").lower().startswith("en-us") else "en-GB"
        norm_mode = mode if mode in ("word", "phrase", "sentence") else (
            "word" if len(clean_text.split()) <= 1 else ("phrase" if len(clean_text.split()) <= 6 else "sentence")
        )

        # Validate that we have scorable English text or IPA before running audio/neural gates
        if not use_raw_ipa and clean_text and not target_ipa and not re.search(r"[A-Za-z0-9]", clean_text):
            raise ValueError("targetText contains no scorable English words")

        # Gate 1: Reject pure silence / fan noise / white noise / tonal hum immediately (<3 ms!)
        if not gate["speechDetected"]:
            reason = gate["reason"]
            tip_map = {
                "silence": "录音音量过低或为空白，请靠近麦克风清晰朗读",
                "too_short": "录音时长过短，请完整读出目标内容后再松开",
                "tonal_hum": "仅检测到持续电流/嗡鸣声，未识别到人声",
                "broadband_noise": "背景白噪声偏强且未检测到有效人声，请移至安静处重试",
                "low_freq_rumble": "仅检测到环境低频风噪/风扇声，未检测到清晰人声",
                "stationary_noise": "仅检测到平稳环境噪音，未检测到有效人声",
                "no_speech_energy": "未检测到清晰人声，请提高音量重新朗读",
            }
            return {
                "ok": True,
                "engine": self.name,
                "targetMode": "gate-rejected",
                "accent": norm_accent,
                "mode": norm_mode,
                "score": 0,
                "suggestedRating": 1,
                "verdictLabel": "未检测到有效人声",
                "verdictCls": "is-bad",
                "speechDetected": False,
                "durationSec": gate["durationSec"],
                "activeSpeechSec": 0.0,
                "completeness": 0.0,
                "words": [],
                "weakPhones": [],
                "tips": [tip_map.get(reason, "未检测到有效人声，请重新录音")],
                "audioIssues": [reason],
                "warnings": [f"speech gate rejected audio: {reason}"],
                "latencyMs": int(round((time.perf_counter() - t0) * 1000)),
            }

        self.ensure_loaded()

        uk_goat_calibrated_phones: set[tuple[int, int]] = set()
        with self._lock:
            target_mode = "en"
            if use_raw_ipa or (not clean_text and target_ipa):
                ipa_prompt = sanitize_raw_ipa_for_universal(target_ipa or "", accent=norm_accent) or str(target_ipa or "").strip()
                res = self._pronunciada.score((wav_16k, TARGET_SR), ipa_prompt, lang="ipa")
                target_mode = "ipa"
            else:
                tgt, target_mode = self._build_target_for_en_gb(clean_text, target_ipa, norm_accent)
                if tgt is not None:
                    res = self._score_phones(wav_16k, TARGET_SR, tgt, "en")
                    # British GOAT /əʊ/ acoustic calibration: Modern RP/SSB fronts /əʊ/ -> [əʉ],
                    # which US-trained acoustic adapters often misclassify as `aɪ` or `eɪ`.
                    # Validate via speaker-normalized formants before adding targeted GOAT alt
                    # so genuine PRICE/FACE substitutions (e.g. rise vs rose, mate vs moat) stay rejected!
                    if norm_accent == "en-GB":
                        tgt_words = tgt.get("words") or []
                        goat_patched = False
                        for wi, wo in enumerate(res.words or []):
                            if wi >= len(tgt_words):
                                break
                            w_phones = list(wo.phones or [])
                            other_probs = [float(p.prob) for p in w_phones if p.ipa != "oʊ"]
                            if other_probs and (sum(other_probs) / len(other_probs)) < 0.42:
                                continue
                            tgt_flat = [
                                p
                                for sy in (tgt_words[wi].get("syllables") or [])
                                for p in (sy.get("phones") or [])
                            ]
                            for pi, po in enumerate(w_phones):
                                if po.ipa != "oʊ" or float(po.prob) >= 0.65 or pi >= len(tgt_flat):
                                    continue
                                try:
                                    c_go = res.contrast(wi, pi)
                                except Exception:
                                    c_go = None
                                rival = str(c_go.get("against") or "") if isinstance(c_go, dict) else ""
                                if rival in ("aɪ", "eɪ") and _is_uk_fronted_goat_segment(
                                    wav_16k, float(po.start), float(po.end), TARGET_SR
                                ):
                                    alts = tgt_flat[pi].setdefault("alts", [])
                                    existing_alts = {a[0] for a in alts if a}
                                    if rival not in existing_alts:
                                        alts.append([rival, -1.5])
                                    uk_goat_calibrated_phones.add((wi, pi))
                                    goat_patched = True
                        if goat_patched:
                            res = self._score_phones(wav_16k, TARGET_SR, tgt, "en")
                else:
                    res = self._pronunciada.score((wav_16k, TARGET_SR), clean_text, lang="en")
                    target_mode = "en"

        audio_info = res.audio or {}
        audio_issues = list(audio_info.get("issues") or [])
        warnings = list(res.warnings or [])

        # Gate 2: Pronunciada's own acoustic "not_heard" detector.
        # Distinguish truly weak/silent audio vs clear speech that simply did not match the target text.
        if "not_heard" in audio_issues:
            has_strong_speech = (
                gate["snrDb"] >= 10.0 and gate["rmsDb"] >= -40.0 and gate["activeSpeechSec"] >= 0.20
            )
            if not has_strong_speech:
                return {
                    "ok": True,
                    "engine": self.name,
                    "targetMode": target_mode,
                    "accent": norm_accent,
                    "mode": norm_mode,
                    "score": 0,
                    "suggestedRating": 1,
                    "verdictLabel": "未检测到有效人声",
                    "verdictCls": "is-bad",
                    "speechDetected": False,
                    "durationSec": gate["durationSec"],
                    "activeSpeechSec": 0.0,
                    "completeness": 0.0,
                    "words": [],
                    "weakPhones": [],
                    "tips": ["未听到清晰的目标语音，请靠近麦克风放慢语速重读"],
                    "audioIssues": audio_issues,
                    "warnings": warnings,
                    "latencyMs": int(round((time.perf_counter() - t0) * 1000)),
                }

        # Analyze word-level & phone-level scores + minimal-pair contrast()
        words_out: list[dict[str, Any]] = []
        weak_phones: list[dict[str, Any]] = []
        tips: list[str] = []
        seen_tips: set[str] = set()
        contrast_penalties: list[float] = []
        omitted_words: list[str] = []

        for wi, w in enumerate(res.words or []):
            w_text = str(w.text or "")
            phones_out: list[dict[str, Any]] = []
            w_phone_scores: list[float] = []
            w_contrast_hit = False

            # Map phone index -> syllable stress_expected via time overlap (for weak-vowel reduction guard)
            phone_stress: dict[int, int | None] = {}
            w_syls = list(w.syllables or [])
            if len(w_syls) > 1:
                for pi_s, p_s in enumerate(w.phones or []):
                    p_mid = 0.5 * (float(p_s.start) + float(p_s.end))
                    for syl_r in w_syls:
                        if float(syl_r.start) - 0.01 <= p_mid <= float(syl_r.end) + 0.01:
                            phone_stress[pi_s] = getattr(syl_r, "stress_expected", None)
                            break

            for pi, p in enumerate(w.phones or []):
                p_prob = float(p.prob)
                p_score_raw = p_prob
                heard_as: str | None = None
                contrast_prob: float | None = None

                # Run lightweight cached contrast() whenever a phone isn't rock-solid
                if p_prob < 0.78:
                    try:
                        c = res.contrast(wi, pi)
                    except Exception:
                        c = None
                    if isinstance(c, dict):
                        c_prob = float(c.get("prob", 1.0))
                        c_margin = float(c.get("margin", 0.0))
                        c_against = str(c.get("against") or "")
                        pair = (p.ipa, c_against)
                        # Guard 1: ignore benign allophone pairs
                        # Guard 2: ignore weak-vowel neutralization (ɪ <-> ə/i, u <-> ʊ/ə) in unstressed
                        # syllables of multi-syllable words (e.g. celebrate, responsible, curious, individual)
                        is_weak_vowel_reduction = (
                            len(w_syls) > 1
                            and phone_stress.get(pi) != 1
                            and pair in (
                                ("ɪ", "ə"), ("ə", "ɪ"), ("ɪ", "i"), ("i", "ɪ"),
                                ("u", "ə"), ("u", "ʊ"), ("ʊ", "ə"), ("ʊ", "u"),
                            )
                        )
                        is_uk_goat_fronting = (
                            (wi, pi) in uk_goat_calibrated_phones
                            and p.ipa == "oʊ"
                            and c_against in ("aɪ", "eɪ")
                        )
                        is_high_impact = pair in CONTRAST_TIPS
                        # Require strong evidence for non-high-impact pairs so rare phones (e.g. ʒ vs ʃ
                        # on native 'leisure' with p_prob=0.59) aren't falsely flagged as errors.
                        passes_threshold = (
                            (is_high_impact and c_prob < 0.30 and c_margin < -1.5)
                            or ((not is_high_impact) and p_prob < 0.45 and c_prob < 0.18 and c_margin < -2.5)
                        )
                        if (
                            c_against
                            and c_against != p.ipa
                            and pair not in BENIGN_ALLOPHONE_PAIRS
                            and not is_weak_vowel_reduction
                            and not is_uk_goat_fronting
                            and passes_threshold
                        ):
                            heard_as = c_against
                            contrast_prob = round(c_prob, 3)
                            # Sharp penalty for genuine minimal-pair substitution (e.g. bit vs beat)
                            p_score_raw = min(p_prob, 0.25 + 0.55 * c_prob)
                            w_contrast_hit = True
                            contrast_penalties.append(1.0 - p_score_raw)

                p_int = int(round(max(0.0, min(1.0, p_score_raw)) * 100))
                p_status = "ok" if p_int >= 75 else ("warn" if p_int >= 50 else "bad")
                disp_ipa = _format_display_ipa(p.ipa, norm_accent)
                p_entry: dict[str, Any] = {
                    "ipa": disp_ipa,
                    "score": p_int,
                    "status": p_status,
                }
                if heard_as:
                    p_entry["heardAs"] = _format_display_ipa(heard_as, norm_accent)
                    p_entry["contrastProb"] = contrast_prob
                phones_out.append(p_entry)
                w_phone_scores.append(p_int / 100.0)

                if p_int < 70 or heard_as:
                    wp: dict[str, Any] = {
                        "word": w_text,
                        "ipa": disp_ipa,
                        "score": p_int,
                        "status": p_status,
                    }
                    if heard_as:
                        wp["heardAs"] = _format_display_ipa(heard_as, norm_accent)
                        wp["contrastProb"] = contrast_prob
                    weak_phones.append(wp)

                    if heard_as and (p.ipa, heard_as) in CONTRAST_TIPS:
                        tip_msg = f"“{w_text}”：{CONTRAST_TIPS[(p.ipa, heard_as)]}"
                        if tip_msg not in seen_tips:
                            seen_tips.add(tip_msg)
                            tips.append(tip_msg)

            # Compute word score combining pronunciada w.prob + phone penalties + omission
            w_prob = float(w.prob)
            min_p = min(w_phone_scores) if w_phone_scores else w_prob
            mean_p = float(sum(w_phone_scores) / len(w_phone_scores)) if w_phone_scores else w_prob

            if w.omitted:
                w_comb = min(w_prob * 0.4, 0.20)
                omitted_words.append(w_text)
            elif w_contrast_hit:
                # Minimal-pair error must visibly lower word score into warn/bad range
                w_comb = min(w_prob, 0.45 * min_p + 0.35 * mean_p + 0.20 * w_prob)
            else:
                w_comb = 0.55 * w_prob + 0.30 * mean_p + 0.15 * min_p

            w_int = int(round(max(0.0, min(1.0, w_comb)) * 100))
            w_status = "ok" if w_int >= 75 else ("warn" if w_int >= 50 else "bad")
            words_out.append(
                {
                    "word": w_text,
                    "score": w_int,
                    "status": w_status,
                    "start": round(float(w.start), 3),
                    "end": round(float(w.end), 3),
                    "omitted": bool(w.omitted),
                    "phones": phones_out,
                }
            )

        # Overall calibrated 0-100 score
        comp = float(res.completeness) if res.completeness is not None else 1.0
        sent_prob = float(res.prob)
        reg_total = res.scores.get("total")
        word_scores_norm = [w["score"] / 100.0 for w in words_out]
        mean_word = float(sum(word_scores_norm) / len(word_scores_norm)) if word_scores_norm else sent_prob

        # Strong wrong-word / mismatch guard
        if sent_prob < 0.08:
            # Clearly wrong word or completely mismatched utterance
            overall_f = min(sent_prob * 2.0, 0.22) * (0.5 + 0.5 * comp)
        else:
            if reg_total is not None:
                # Scale speechocean762 regression (native ~0.86-0.93) cleanly onto 0..1 while respecting sent_prob & word scores
                reg_scaled = min(1.0, float(reg_total) / 0.90)
                base_f = 0.45 * mean_word + 0.35 * sent_prob + 0.20 * reg_scaled
            else:
                base_f = 0.55 * mean_word + 0.45 * sent_prob
            # Apply completeness & contrast penalties
            if contrast_penalties:
                max_pen = max(contrast_penalties)
                # For short single-word targets, a clear minimal-pair swap caps score around 55-68
                if len(words_out) <= 2:
                    base_f = min(base_f, max(0.35, 0.72 - 0.35 * max_pen))
                else:
                    base_f *= max(0.65, 1.0 - 0.20 * min(1.0, sum(contrast_penalties) / max(1, len(words_out))))
            overall_f = base_f * (0.35 + 0.65 * comp)

        score_int = int(round(max(0.0, min(100.0, overall_f * 100.0))))

        # Sort weak phones worst-first & cap to top 6 for crisp UI chips
        weak_phones.sort(key=lambda item: item["score"])
        weak_phones = weak_phones[:6]

        # Build concise verdict & actionable tips
        if omitted_words:
            om_tip = f"检测到漏读或吞音词：{'、'.join(omitted_words[:3])}，注意词尾完整收音"
            if om_tip not in seen_tips:
                seen_tips.add(om_tip)
                tips.append(om_tip)

        if sent_prob < 0.08 or score_int < 35:
            suggested_rating = 1
            verdict_cls = "is-bad"
            verdict_label = "内容与目标发音不匹配" if sent_prob < 0.12 else "发音偏差较大，建议跟读重练"
            if not tips:
                tips.append("录音内容与目标短语差异较大，建议先听一遍英式原声再慢速跟读")
        elif score_int < 75:
            suggested_rating = 2
            verdict_cls = "is-warn"
            verdict_label = "基本可懂，个别音素待打磨" if weak_phones else "整体尚可，清晰度可再提升"
            if not tips and weak_phones:
                top_wp = weak_phones[0]
                tips.append(f"重点打磨 “{top_wp['word']}” 中的 /{top_wp['ipa']}/ 音素（当前 {top_wp['score']} 分）")
        else:
            suggested_rating = 3
            verdict_cls = "is-good"
            verdict_label = "发音自然清晰" if score_int >= 86 else "发音清晰准确"
            if not tips:
                tips.append("核心音素饱满清晰，可直接进入下一张或提速复述巩固肌肉记忆")

        # Keep tips concise (max 3)
        tips = tips[:3]

        return {
            "ok": True,
            "engine": self.name,
            "targetMode": target_mode,
            "accent": norm_accent,
            "mode": norm_mode,
            "score": score_int,
            "suggestedRating": suggested_rating,
            "verdictLabel": verdict_label,
            "verdictCls": verdict_cls,
            "speechDetected": True,
            "durationSec": gate["durationSec"],
            "activeSpeechSec": gate["activeSpeechSec"],
            "completeness": round(comp, 3),
            "words": words_out,
            "weakPhones": weak_phones,
            "tips": tips,
            "audioIssues": audio_issues,
            "warnings": warnings,
            "latencyMs": int(round((time.perf_counter() - t0) * 1000)),
        }


# ---------------------------------------------------------------------------
# Engine B: Free-Speech Verbatim ASR (`faster-whisper` & `onnx-asr` Parakeet)
# ---------------------------------------------------------------------------

FILLER_WORDS = frozenset(
    {"um", "uh", "er", "erm", "ah", "uhm", "hmm", "hm", "mm", "mhm", "uh-huh", "mm-hmm", "eh"}
)
VERBATIM_DISFLUENCY_PROMPT = (
    "Um, uh, er, erm, ah, hmm, well, like, you know, I mean, honestly, actually."
)


def _normalize_token_word(w: str) -> str:
    return re.sub(r"^[^a-zA-Z0-9']+|[^a-zA-Z0-9']+$", "", w).lower()


def _parse_bool(val: Any, default: bool = False) -> bool:
    """Safely parse booleans from JSON, query strings, headers, and multipart fields."""
    if val is None:
        return default
    if isinstance(val, bool):
        return val
    if isinstance(val, (int, float)):
        return bool(val)
    s = str(val).strip().lower()
    if s in ("1", "true", "yes", "on", "y"):
        return True
    if s in ("0", "false", "no", "off", "n", ""):
        return False
    return default


def _split_audio_at_silences(
    wav_16k: np.ndarray,
    sr: int = TARGET_SR,
    *,
    target_chunk_sec: float = PARAKEET_TARGET_CHUNK_SEC,
    min_chunk_sec: float = PARAKEET_MIN_CHUNK_SEC,
    max_chunk_sec: float = PARAKEET_MAX_SINGLE_CHUNK_SEC,
) -> list[tuple[float, np.ndarray]]:
    """Split long audio (>36s) into ~28s chunks at lowest-energy inter-sentence silence valleys.

    Prevents FastConformer O(T^2) attention latency & ONNX Runtime CPU arena RAM blowup
    (2.5-3.8 GB on 120-180s IELTS Part 2 monologues) while avoiding mid-word cuts.
    """
    n = len(wav_16k)
    max_samples = int(max_chunk_sec * sr)
    if n <= max_samples:
        return [(0.0, wav_16k)]

    hop = int(sr * 0.010)  # 10 ms resolution
    n_frames = n // hop
    if n_frames < 10:
        return [(0.0, wav_16k)]

    trimmed = wav_16k[: n_frames * hop].reshape(n_frames, hop)
    frame_rms = np.sqrt(np.mean(trimmed * trimmed, axis=1) + 1e-12)
    # 150 ms moving average highlights sustained pauses rather than 20 ms stop-consonant closures
    k = 15
    kernel = np.ones(k, dtype=np.float32) / float(k)
    smooth_rms = np.convolve(frame_rms, kernel, mode="same")
    smooth_db = 20.0 * np.log10(np.maximum(smooth_rms, 1e-6))

    min_f = int(min_chunk_sec * 100)
    target_f = int(target_chunk_sec * 100)
    max_f = int(max_chunk_sec * 100)

    chunks: list[tuple[float, np.ndarray]] = []
    cur_f = 0
    while n_frames - cur_f > max_f:
        lo = cur_f + min_f
        hi = min(n_frames - 1, cur_f + max_f)
        win_db = smooth_db[lo : hi + 1]
        # Prefer deepest silence; mild distance penalty breaks ties toward target_chunk_sec (~28s)
        idx_rel = np.arange(len(win_db), dtype=np.float32)
        dist_sec = (idx_rel - float(target_f - min_f)) / 100.0
        score = win_db + 0.35 * (dist_sec * dist_sec)
        best_f = lo + int(np.argmin(score))
        chunks.append((cur_f * hop / float(sr), wav_16k[cur_f * hop : best_f * hop]))
        cur_f = best_f

    rem_start = cur_f * hop
    if rem_start < n:
        # Merge tiny trailing sliver (<1.5s) into previous chunk if safely within ceiling
        if chunks and (n - rem_start) < int(1.5 * sr):
            prev_off, prev_wav = chunks[-1]
            if (len(prev_wav) + (n - rem_start)) <= int((max_chunk_sec + 3.0) * sr):
                chunks[-1] = (prev_off, np.concatenate([prev_wav, wav_16k[rem_start:]]))
                return chunks
        chunks.append((rem_start / float(sr), wav_16k[rem_start:]))
    return chunks


def _reconstruct_clean_text_without_fillers(words: list[dict[str, Any]]) -> str:
    """Rebuild fluent transcript with filler words removed, preserving sentence punctuation & capitalization."""
    kept: list[str] = []
    capitalize_next = True
    for item in words:
        w_str = str(item.get("w") or "").strip()
        if not w_str:
            continue
        norm = _normalize_token_word(w_str)
        if norm in FILLER_WORDS:
            # If the filler carried terminal sentence punctuation (e.g. "I think, uh."), transfer it cleanly
            end_m = re.search(r"([.!?]+)$", w_str)
            if end_m and kept:
                kept[-1] = re.sub(r"[,;:]+$", "", kept[-1]) + end_m.group(1)
                capitalize_next = True
            elif not kept or kept[-1].endswith((".", "!", "?")):
                capitalize_next = True
            continue
        tok = w_str
        if capitalize_next:
            # Capitalize first alphabetic character
            m_alpha = re.search(r"[a-zA-Z]", tok)
            if m_alpha:
                i = m_alpha.start()
                tok = tok[:i] + tok[i].upper() + tok[i + 1 :]
            capitalize_next = False
        kept.append(tok)
        if tok.endswith((".", "!", "?")):
            capitalize_next = True

    text = " ".join(kept)
    text = re.sub(r"\s+([,.;:!?])", r"\1", text)
    text = re.sub(r"([,;:]){2,}", r"\1", text)
    text = re.sub(r"^[,\s;:]+", "", text).strip()
    return text


def _build_asr_metrics(
    words: list[dict[str, Any]],
    raw_text: str,
    gate: dict[str, Any],
    *,
    preserve_disfluencies: bool = True,
) -> dict[str, Any]:
    """Compute pauses, hesitationPauses, maxSilenceSec, fillers, netWpm, grossWpm."""
    duration_sec = float(gate["durationSec"])
    active_speech_sec = float(gate["activeSpeechSec"])

    if not words and not raw_text.strip():
        return {
            "text": "",
            "rawText": "",
            "speechDetected": False,
            "words": [],
            "durationSec": round(duration_sec, 3),
            "activeSpeechSec": 0.0,
            "pauses": [],
            "hesitationPauses": 0,
            "maxSilenceSec": 0.0,
            "fillers": [],
            "fillerCount": 0,
            "netWpm": 0.0,
            "grossWpm": 0.0,
            "wordCount": 0,
        }

    fillers: list[dict[str, Any]] = []
    non_filler_tokens: list[str] = []

    for item in words:
        w_str = str(item.get("w") or "").strip()
        if not w_str:
            continue
        norm = _normalize_token_word(w_str)
        if norm in FILLER_WORDS:
            fillers.append(
                {
                    "word": norm,
                    "start": round(float(item["start"]), 3),
                    "end": round(float(item["end"]), 3),
                }
            )
        elif norm:
            non_filler_tokens.append(norm)

    # Combine physical acoustic pauses (exact waveform silence, immune to TDT emission lag)
    # with inter-word timestamp gaps, clipped strictly to the recognized spoken span so leading/trailing
    # mic clicks or breaths before/after speech are NEVER counted as hesitation pauses!
    ts_pauses: list[dict[str, float]] = []
    for i in range(len(words) - 1):
        prev_end = float(words[i]["end"])
        next_start = float(words[i + 1]["start"])
        gap = next_start - prev_end
        if gap >= 0.40:
            ts_pauses.append({"start": round(prev_end, 3), "end": round(next_start, 3), "dur": round(gap, 3)})

    raw_ac_pauses = list(gate.get("acousticPauses") or [])
    if words:
        speech_start = float(words[0]["start"])
        speech_end = float(words[-1]["end"])
        ac_pauses = [
            ap for ap in raw_ac_pauses
            if float(ap["start"]) >= speech_start - 0.08 and float(ap["end"]) <= speech_end + 0.08
        ]
    else:
        ac_pauses = []

    # Prefer physical acoustic pauses inside the spoken span (10ms precision), merging any
    # non-overlapping timestamp pauses >= 0.45s if acoustic VAD missed a soft-noise pause.
    if ac_pauses:
        pauses = list(ac_pauses)
        for tp in ts_pauses:
            if tp["dur"] >= 0.45 and not any(
                not (tp["end"] < ap["start"] - 0.15 or tp["start"] > ap["end"] + 0.15) for ap in pauses
            ):
                pauses.append(tp)
        pauses.sort(key=lambda item: item["start"])
    else:
        pauses = ts_pauses

    hesitation_pauses = 0
    max_silence = 0.0
    for p in pauses:
        dur_p = float(p["dur"])
        if dur_p > max_silence:
            max_silence = dur_p
        # Find nearest preceding word to distinguish sentence-boundary pause vs mid-clause hesitation
        prev_word = ""
        for wd in words:
            if float(wd["start"]) <= float(p["start"]) + 0.15:
                prev_word = str(wd["w"]).strip()
            else:
                break
        is_sent_end = prev_word.endswith((".", "!", "?"))
        if (is_sent_end and dur_p >= 0.95) or ((not is_sent_end) and dur_p >= 0.70):
            hesitation_pauses += 1

    # Refine active_speech_sec cleanly against recognized speech span (excluding leading/trailing clicks)
    if words:
        span_sec = max(0.05, float(words[-1]["end"]) - float(words[0]["start"]))
        pause_sum = sum(p["dur"] for p in pauses)
        est_active = max(0.1, span_sec - pause_sum)
        if active_speech_sec <= 0.0 or active_speech_sec > span_sec + 0.35:
            active_speech_sec = est_active

    total_words = len(non_filler_tokens) + (len(fillers) if preserve_disfluencies else 0)
    gross_wpm = round((len(non_filler_tokens) / max(duration_sec, 0.25)) * 60.0, 1) if non_filler_tokens else 0.0
    net_wpm = round((len(non_filler_tokens) / max(active_speech_sec, 0.25)) * 60.0, 1) if non_filler_tokens else 0.0
    # Clamp sanity ceiling for ultra-short 1-word utterances
    gross_wpm = min(gross_wpm, 320.0)
    net_wpm = min(net_wpm, 340.0)

    if preserve_disfluencies:
        final_text = raw_text
    else:
        final_text = _reconstruct_clean_text_without_fillers(words)

    return {
        "text": final_text,
        "rawText": raw_text,
        "speechDetected": True,
        "words": words,
        "durationSec": round(duration_sec, 3),
        "activeSpeechSec": round(active_speech_sec, 3),
        "pauses": pauses,
        "hesitationPauses": hesitation_pauses,
        "maxSilenceSec": round(max_silence, 3),
        "fillers": fillers,
        "fillerCount": len(fillers),
        "netWpm": net_wpm,
        "grossWpm": gross_wpm,
        "wordCount": total_words,
    }


def _reconstruct_parakeet_words(ts_res: Any, audio_dur: float) -> list[dict[str, Any]]:
    """Convert SentencePiece token timestamps from `onnx-asr` Parakeet into monotonic word-level timings."""
    tokens = list(getattr(ts_res, "tokens", None) or [])
    timestamps = list(getattr(ts_res, "timestamps", None) or [])
    logprobs = list(getattr(ts_res, "logprobs", None) or [])

    if not tokens or not timestamps:
        # Fallback: split text evenly if timestamps absent
        raw_words = str(getattr(ts_res, "text", "") or "").split()
        if not raw_words:
            return []
        step = audio_dur / max(1, len(raw_words))
        return [
            {"w": w, "start": round(i * step, 3), "end": round((i + 1) * step, 3), "prob": 0.9}
            for i, w in enumerate(raw_words)
        ]

    n = min(len(tokens), len(timestamps))
    words: list[dict[str, Any]] = []
    cur_text = ""
    cur_start: float | None = None
    cur_end: float = 0.0
    cur_lps: list[float] = []

    def flush(next_start: float | None) -> None:
        nonlocal cur_text, cur_start, cur_end, cur_lps
        w_clean = cur_text.strip()
        if w_clean and cur_start is not None:
            st = max(0.0, min(audio_dur, cur_start))
            if words and st < words[-1]["end"]:
                st = words[-1]["end"]
            est_end = max(st, cur_end + 0.08)
            if next_start is not None:
                ns = max(st, min(audio_dur, next_start))
                est_end = min(ns, max(st, cur_end + 0.16))
                # Never extend past next_start (guarantees zero overlapping timestamps)
                if ns >= st + 0.04:
                    est_end = max(st + 0.04, est_end)
                else:
                    est_end = ns
            else:
                est_end = min(audio_dur, max(st + 0.04, est_end))
            prob = float(math.exp(sum(cur_lps) / len(cur_lps))) if cur_lps else 0.9
            words.append(
                {
                    "w": w_clean,
                    "start": round(st, 3),
                    "end": round(max(st, min(audio_dur, est_end)), 3),
                    "prob": round(max(0.0, min(1.0, prob)), 3),
                }
            )
        cur_text = ""
        cur_start = None
        cur_end = 0.0
        cur_lps = []

    pending_word_break = False
    for i in range(n):
        tok = str(tokens[i])
        t_i = float(timestamps[i])
        lp_i = float(logprobs[i]) if i < len(logprobs) and logprobs[i] is not None else -0.1
        starts_new = tok.startswith("▁") or tok.startswith(" ")
        ends_break = tok.endswith("▁") or tok.endswith(" ")
        piece = tok.strip("▁ ")
        if not piece:
            # Standalone space token MUST still mark a word boundary for the next token!
            pending_word_break = True
            continue
        # Attach orphan standalone punctuation to current or preceding word rather than creating empty word slots
        if re.fullmatch(r"[,.;:!?]+", piece):
            if cur_text:
                cur_text += piece
                cur_end = max(cur_end, t_i)
            elif words:
                words[-1]["w"] += piece
            pending_word_break = True
            continue
        if (starts_new or pending_word_break) and cur_text:
            flush(t_i)
        pending_word_break = ends_break
        if cur_start is None:
            cur_start = t_i
        cur_text += piece
        cur_end = max(cur_end, t_i)
        cur_lps.append(lp_i)

    flush(None)
    return words


class AsrEngineManager:
    """Lazy-loaded, thread-safe dual-engine local ASR manager (`faster-whisper` + `onnx-asr` Parakeet)."""

    def __init__(
        self,
        cache_dir: Path,
        preferred_engine: str = DEFAULT_ASR_ENGINE,
        whisper_model_name: str = "small.en",
        cpu_threads: int | None = None,
    ) -> None:
        self.cache_dir = cache_dir
        self.preferred_engine = preferred_engine
        self.whisper_model_name = whisper_model_name
        self.cpu_threads = cpu_threads or min(6, max(2, (os.cpu_count() or 4) // 2))
        self._lock = threading.Lock()
        self._loaded_models: dict[str, Any] = {}
        self._active_engine_label: str | None = None
        self._last_error: str | None = None

    def _parakeet_dir(self) -> Path:
        return self.cache_dir / "parakeet-tdt-0.6b-v2-int8"

    def _whisper_dir(self, variant: str | None = None) -> Path:
        v = variant or self.whisper_model_name
        return self.cache_dir / f"faster-whisper-{v}"

    def _has_parakeet_files(self) -> bool:
        d = self._parakeet_dir()
        return (
            d.is_dir()
            and (d / "encoder-model.int8.onnx").is_file()
            and (d / "decoder_joint-model.int8.onnx").is_file()
            and (d / "vocab.txt").is_file()
        )

    def _has_whisper_files(self, variant: str | None = None) -> bool:
        d = self._whisper_dir(variant)
        return d.is_dir() and (d / "model.bin").is_file() and (d / "config.json").is_file()

    def available_engines(self) -> list[str]:
        out: list[str] = []
        if self._has_whisper_files("small.en") or self._has_whisper_files("distil-small.en"):
            out.append("faster-whisper")
        if self._has_parakeet_files():
            out.append("parakeet")
        return out

    def resolve_engine(self, requested: str | None = None) -> str:
        req = (requested or self.preferred_engine or "auto").strip().lower()
        avail = self.available_engines()
        if req in ("parakeet", "onnx-asr", "nemo-parakeet-tdt-0.6b-v2"):
            if "parakeet" in avail:
                return "parakeet"
            raise RuntimeError(f"parakeet model not cached in {self._parakeet_dir()} (run --download-models)")
        if req in ("faster-whisper", "whisper", "small.en", "distil-small.en"):
            if "faster-whisper" in avail:
                return "faster-whisper"
            raise RuntimeError(f"faster-whisper model not cached in {self._whisper_dir()} (run --download-models)")
        # Auto selection follows empirically verified default priority
        for cand in DEFAULT_ASR_PREFERENCE:
            if cand in avail:
                return cand
        raise RuntimeError(f"no cached local ASR model found under {self.cache_dir} (run --download-models)")

    @property
    def loaded(self) -> bool:
        return bool(self._loaded_models)

    @property
    def active_name(self) -> str:
        if self._active_engine_label:
            return self._active_engine_label
        try:
            eng = self.resolve_engine()
            return self._label_for(eng)
        except Exception:
            return "unconfigured"

    def _label_for(self, eng: str) -> str:
        if eng == "parakeet":
            return "onnx-asr:nemo-parakeet-tdt-0.6b-v2-int8"
        variant = self.whisper_model_name if self._has_whisper_files(self.whisper_model_name) else "distil-small.en"
        return f"faster-whisper:{variant}-int8-cpu"

    @property
    def last_error(self) -> str | None:
        return self._last_error

    def _ensure_engine_loaded(self, eng: str) -> Any:
        if eng in self._loaded_models:
            return self._loaded_models[eng]
        with self._lock:
            if eng in self._loaded_models:
                return self._loaded_models[eng]
            try:
                if eng == "parakeet":
                    import onnx_asr
                    import onnxruntime as ort

                    so = ort.SessionOptions()
                    so.intra_op_num_threads = self.cpu_threads
                    so.inter_op_num_threads = 1
                    model = onnx_asr.load_model(
                        "nemo-parakeet-tdt-0.6b-v2",
                        path=str(self._parakeet_dir()),
                        quantization="int8",
                        sess_options=so,
                        providers=["CPUExecutionProvider"],
                    ).with_timestamps()
                    self._loaded_models[eng] = model
                    self._active_engine_label = self._label_for(eng)
                    self._last_error = None
                    return model
                else:
                    from faster_whisper import WhisperModel

                    variant = self.whisper_model_name
                    if not self._has_whisper_files(variant):
                        variant = "distil-small.en"
                    mdir = self._whisper_dir(variant)
                    model = WhisperModel(
                        str(mdir),
                        device="cpu",
                        compute_type="int8",
                        cpu_threads=self.cpu_threads,
                        local_files_only=True,
                    )
                    self._loaded_models[eng] = model
                    self._active_engine_label = f"faster-whisper:{variant}-int8-cpu"
                    self._last_error = None
                    return model
            except Exception as exc:
                self._last_error = f"ASR engine {eng} load failed: {exc}"
                raise

    def preload(self, requested: str | None = None) -> None:
        eng = self.resolve_engine(requested)
        self._ensure_engine_loaded(eng)

    def transcribe(
        self,
        wav_16k: np.ndarray,
        *,
        accent: str = "en-GB",
        prompt: str | None = None,
        target_phrases: list[str] | None = None,
        preserve_disfluencies: bool = True,
        engine: str | None = None,
    ) -> dict[str, Any]:
        t0 = time.perf_counter()
        gate = analyze_speech_gate(wav_16k, TARGET_SR)

        # Gate pure silence / fan noise so Whisper / Parakeet NEVER hallucinate ("Thank you.", etc.)
        if not gate["speechDetected"]:
            eng_label = self.active_name
            return {
                "ok": True,
                "engine": eng_label,
                "text": "",
                "rawText": "",
                "speechDetected": False,
                "words": [],
                "durationSec": gate["durationSec"],
                "activeSpeechSec": 0.0,
                "pauses": [],
                "hesitationPauses": 0,
                "maxSilenceSec": 0.0,
                "fillers": [],
                "fillerCount": 0,
                "netWpm": 0.0,
                "grossWpm": 0.0,
                "latencyMs": int(round((time.perf_counter() - t0) * 1000)),
            }

        eng = self.resolve_engine(engine)
        model = self._ensure_engine_loaded(eng)

        with self._lock:
            if eng == "parakeet":
                chunks = _split_audio_at_silences(wav_16k, TARGET_SR)
                all_texts: list[str] = []
                words = []
                total_dur = float(gate["durationSec"])
                for off_sec, chunk_wav in chunks:
                    if len(chunk_wav) < int(TARGET_SR * 0.05):
                        continue
                    # Skip pure-silence chunks without running neural encoder
                    if float(np.max(np.abs(chunk_wav))) < 1e-4:
                        continue
                    ts_res = model.recognize(chunk_wav, sample_rate=TARGET_SR)
                    c_text = str(getattr(ts_res, "text", "") or "").strip()
                    c_dur = len(chunk_wav) / float(TARGET_SR)
                    c_words = _reconstruct_parakeet_words(ts_res, c_dur)
                    if c_text:
                        all_texts.append(c_text)
                    for wd in c_words:
                        st = round(min(total_dur, off_sec + float(wd["start"])), 3)
                        en = round(min(total_dur, max(st, off_sec + float(wd["end"]))), 3)
                        if words and st < words[-1]["end"]:
                            st = words[-1]["end"]
                            en = max(st, en)
                        words.append({"w": wd["w"], "start": st, "end": en, "prob": wd["prob"]})
                raw_text = " ".join(all_texts).strip()
                engine_label = self._label_for("parakeet")
            else:
                # Build compact verbatim prompt preserving um/uh/er + optional target phrases
                prompt_parts: list[str] = []
                if preserve_disfluencies:
                    prompt_parts.append(VERBATIM_DISFLUENCY_PROMPT)
                if prompt and str(prompt).strip():
                    prompt_parts.append(str(prompt).strip()[:160])
                if target_phrases:
                    phrases_clean = [str(p).strip() for p in target_phrases if str(p).strip()][:8]
                    if phrases_clean:
                        prompt_parts.append("Key phrases: " + ", ".join(phrases_clean) + ".")
                init_prompt = " ".join(prompt_parts).strip() or None

                segs_iter, _ = model.transcribe(
                    wav_16k,
                    language="en",
                    beam_size=1,
                    vad_filter=False,
                    word_timestamps=True,
                    initial_prompt=init_prompt,
                    condition_on_previous_text=False,
                )
                segs = list(segs_iter)
                raw_text = " ".join(s.text.strip() for s in segs if s.text and s.text.strip()).strip()
                words = []
                for seg in segs:
                    for wd in seg.words or []:
                        w_txt = str(wd.word or "").strip()
                        if not w_txt:
                            continue
                        words.append(
                            {
                                "w": w_txt,
                                "start": round(float(wd.start), 3),
                                "end": round(float(wd.end), 3),
                                "prob": round(float(wd.probability), 3),
                            }
                        )
                engine_label = self._active_engine_label or self._label_for("faster-whisper")

        metrics = _build_asr_metrics(
            words,
            raw_text,
            gate,
            preserve_disfluencies=preserve_disfluencies,
        )
        return {
            "ok": True,
            "engine": engine_label,
            "text": metrics["text"],
            "rawText": metrics["rawText"],
            "speechDetected": metrics["speechDetected"],
            "words": metrics["words"],
            "durationSec": metrics["durationSec"],
            "activeSpeechSec": metrics["activeSpeechSec"],
            "pauses": metrics["pauses"],
            "hesitationPauses": metrics["hesitationPauses"],
            "maxSilenceSec": metrics["maxSilenceSec"],
            "fillers": metrics["fillers"],
            "fillerCount": metrics["fillerCount"],
            "netWpm": metrics["netWpm"],
            "grossWpm": metrics["grossWpm"],
            "latencyMs": int(round((time.perf_counter() - t0) * 1000)),
        }


# ---------------------------------------------------------------------------
# Explicit Model Downloader (ONLY invoked via `--download-models`)
# ---------------------------------------------------------------------------

def download_models_to_cache(cache_dir: Path, which: str = "parakeet") -> None:
    """Download required local ASR weights directly into `cache_dir` (never to C:)."""
    configure_offline_cache_env(cache_dir, allow_network=True)
    import httpx2

    if which in ("faster-whisper", "all"):
        dst = cache_dir / "faster-whisper-small.en"
        dst.mkdir(parents=True, exist_ok=True)
        repo = "Systran/faster-whisper-small.en"
        files = ["config.json", "model.bin", "tokenizer.json", "vocabulary.txt"]
        print(f"[download] {repo} -> {dst}", flush=True)
        with httpx2.Client(follow_redirects=True, timeout=60.0) as client:
            for fn in files:
                out = dst / fn
                if out.is_file() and out.stat().st_size > 0:
                    print(f"  [skip] {fn} already present", flush=True)
                    continue
                tmp = dst / (fn + ".part")
                url = f"https://modelscope.cn/models/{repo}/resolve/master/{fn}"
                with client.stream("GET", url) as resp:
                    resp.raise_for_status()
                    with open(tmp, "wb") as f:
                        for chunk in resp.iter_bytes(chunk_size=512 * 1024):
                            f.write(chunk)
                tmp.replace(out)
                print(f"  [ok] {fn} ({out.stat().st_size / 1024 / 1024:.2f} MB)", flush=True)

    if which in ("parakeet", "all"):
        dst = cache_dir / "parakeet-tdt-0.6b-v2-int8"
        dst.mkdir(parents=True, exist_ok=True)
        base_url = "https://hf-mirror.com/istupakov/parakeet-tdt-0.6b-v2-onnx/resolve/main"
        files = ["config.json", "vocab.txt", "nemo128.onnx", "decoder_joint-model.int8.onnx", "encoder-model.int8.onnx"]
        print(f"[download] parakeet-tdt-0.6b-v2-int8 -> {dst}", flush=True)
        with httpx2.Client(follow_redirects=True, timeout=120.0) as client:
            for fn in files:
                out = dst / fn
                if out.is_file() and out.stat().st_size > 0:
                    print(f"  [skip] {fn} already present", flush=True)
                    continue
                tmp = dst / (fn + ".part")
                with client.stream("GET", f"{base_url}/{fn}") as resp:
                    resp.raise_for_status()
                    with open(tmp, "wb") as f:
                        for chunk in resp.iter_bytes(chunk_size=512 * 1024):
                            f.write(chunk)
                tmp.replace(out)
                print(f"  [ok] {fn} ({out.stat().st_size / 1024 / 1024:.2f} MB)", flush=True)


# ---------------------------------------------------------------------------
# Parent Process Liveness & Idle Watchdog
# ---------------------------------------------------------------------------

def _is_pid_alive(pid: int) -> bool:
    if pid <= 0:
        return False
    if os.name == "nt":
        SYNCHRONIZE = 0x00100000
        PROCESS_QUERY_LIMITED_INFORMATION = 0x1000
        STILL_ACTIVE = 259
        kernel32 = ctypes.windll.kernel32
        handle = kernel32.OpenProcess(SYNCHRONIZE | PROCESS_QUERY_LIMITED_INFORMATION, False, int(pid))
        if not handle:
            return False
        try:
            code = ctypes.c_ulong()
            if kernel32.GetExitCodeProcess(handle, ctypes.byref(code)):
                return code.value == STILL_ACTIVE
            return False
        finally:
            kernel32.CloseHandle(handle)
    try:
        os.kill(pid, 0)
        return True
    except OSError:
        return False


# ---------------------------------------------------------------------------
# Persistent Loopback HTTP Server
# ---------------------------------------------------------------------------

class SpeechWorkerServer(ThreadingHTTPServer):
    allow_reuse_address = True
    daemon_threads = True

    def __init__(
        self,
        server_address: tuple[str, int],
        assess_engine: PronunciationEngine,
        asr_manager: AsrEngineManager,
        *,
        cache_dir: Path,
        token: str | None = None,
        idle_timeout: float = 0.0,
    ) -> None:
        self.assess_engine = assess_engine
        self.asr_manager = asr_manager
        self.cache_dir = cache_dir
        self.token = token or ""
        self.idle_timeout = max(0.0, float(idle_timeout))
        self.last_activity_ts = time.monotonic()
        self.started_ts = time.monotonic()
        self._activity_lock = threading.Lock()
        self.address_family = socket.AF_INET6 if ":" in str(server_address[0]) else socket.AF_INET
        super().__init__(server_address, SpeechWorkerHandler)

    def touch_activity(self) -> None:
        with self._activity_lock:
            self.last_activity_ts = time.monotonic()


def _parse_multipart(content_type: str, body: bytes) -> tuple[bytes | None, dict[str, Any]]:
    """Parse multipart/form-data using Python stdlib email parser (Python 3.10-3.13 safe, no cgi)."""
    header_bytes = f"Content-Type: {content_type}\r\nMIME-Version: 1.0\r\n\r\n".encode("latin-1")
    msg = BytesParser(policy=email_policy_default).parsebytes(header_bytes + body)
    if not msg.is_multipart():
        raise ValueError("invalid multipart/form-data body")
    audio_bytes: bytes | None = None
    meta: dict[str, Any] = {}
    for part in msg.iter_parts():
        name = part.get_param("name", header="content-disposition")
        if not name:
            continue
        payload = part.get_payload(decode=True) or b""
        if name in ("audio", "file", "wav"):
            audio_bytes = payload
        elif name == "meta":
            try:
                parsed = json.loads(payload.decode("utf-8"))
                if isinstance(parsed, dict):
                    meta.update(parsed)
            except Exception as exc:
                raise ValueError(f"invalid JSON in multipart 'meta' field: {exc}") from exc
        else:
            val_str = payload.decode("utf-8", errors="replace").strip()
            if name == "targetPhrases":
                try:
                    meta[name] = json.loads(val_str)
                except Exception:
                    meta[name] = [s.strip() for s in val_str.split(",") if s.strip()]
            elif name in ("preserveDisfluencies", "useRawIpa"):
                meta[name] = _parse_bool(val_str, default=(name == "preserveDisfluencies"))
            else:
                meta[name] = val_str
    return audio_bytes, meta


class SpeechWorkerHandler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, format: str, *args: Any) -> None:  # noqa: A002
        # Keep stdout clean for machine-readable JSON readiness banner; log errors to stderr only
        if os.environ.get("FOLIO_SPEECH_DEBUG", "").strip() in ("1", "true"):
            sys.stderr.write(f"[speech-worker] {self.address_string()} - {format % args}\n")

    def _send_json(self, status: int, payload: dict[str, Any]) -> None:
        raw = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("Connection", "close")
        self.end_headers()
        self.wfile.write(raw)

    def _check_auth(self) -> bool:
        srv: SpeechWorkerServer = self.server  # type: ignore[assignment]
        if not srv.token:
            return True
        auth = self.headers.get("Authorization", "")
        cand = ""
        if auth.startswith("Bearer "):
            cand = auth[7:].strip()
        elif self.headers.get("X-Folio-Token"):
            cand = self.headers.get("X-Folio-Token", "").strip()
        if not cand or not hmac.compare_digest(cand, srv.token):
            self._send_json(HTTPStatus.UNAUTHORIZED, {"ok": False, "error": "unauthorized"})
            return False
        return True

    def _read_body_and_meta(self) -> tuple[bytes, dict[str, Any]]:
        parsed_url = urllib.parse.urlsplit(self.path)
        qs = urllib.parse.parse_qs(parsed_url.query, keep_blank_values=False)
        meta: dict[str, Any] = {}
        for k, vals in qs.items():
            if not vals:
                continue
            if k == "targetPhrases":
                meta[k] = [v.strip() for v in vals if v.strip()]
            elif k in ("preserveDisfluencies", "useRawIpa"):
                meta[k] = _parse_bool(vals[-1], default=(k == "preserveDisfluencies"))
            else:
                meta[k] = vals[-1]

        # Optional X-Folio-Meta header (JSON or base64-encoded JSON)
        x_meta = self.headers.get("X-Folio-Meta", "").strip()
        if x_meta:
            try:
                if x_meta.startswith("{"):
                    parsed = json.loads(x_meta)
                else:
                    parsed = json.loads(base64.b64decode(x_meta).decode("utf-8"))
                if isinstance(parsed, dict):
                    meta.update(parsed)
            except Exception as exc:
                raise ValueError(f"invalid X-Folio-Meta header: {exc}") from exc

        length_hdr = self.headers.get("Content-Length")
        if length_hdr is None:
            raise ValueError("missing Content-Length header")
        try:
            length = int(length_hdr)
        except ValueError as exc:
            raise ValueError("invalid Content-Length header") from exc
        if length <= 0:
            raise ValueError("empty request body")
        if length > MAX_AUDIO_BYTES + 2 * 1024 * 1024:
            raise ValueError("request body too large")

        body = self.rfile.read(length)
        ctype = (self.headers.get("Content-Type") or "").strip()
        ctype_low = ctype.lower()

        if ctype_low.startswith("application/json"):
            obj = json.loads(body.decode("utf-8"))
            if not isinstance(obj, dict):
                raise ValueError("JSON body must be an object")
            b64 = obj.get("audioBase64") or obj.get("audio")
            if not isinstance(b64, str) or not b64.strip():
                raise ValueError("missing audioBase64 in JSON payload")
            if "," in b64 and b64.startswith("data:"):
                b64 = b64.split(",", 1)[1]
            audio_bytes = base64.b64decode(b64)
            for k, v in obj.items():
                if k not in ("audioBase64", "audio"):
                    meta[k] = v
            return audio_bytes, meta

        if ctype_low.startswith("multipart/form-data"):
            audio_bytes, mp_meta = _parse_multipart(ctype, body)
            meta.update(mp_meta)
            if not audio_bytes:
                raise ValueError("missing 'audio' part in multipart/form-data")
            return audio_bytes, meta

        # Raw WAV bytes (audio/wav, audio/x-wav, application/octet-stream)
        return body, meta

    def do_GET(self) -> None:  # noqa: N802
        srv: SpeechWorkerServer = self.server  # type: ignore[assignment]
        if not self._check_auth():
            return
        path = urllib.parse.urlsplit(self.path).path.rstrip("/") or "/"
        if path == "/health":
            avail_asr = srv.asr_manager.available_engines()
            assess_ok = srv.assess_engine.available
            asr_ok = bool(avail_asr)
            last_err = srv.assess_engine.last_error or srv.asr_manager.last_error
            self._send_json(
                HTTPStatus.OK,
                {
                    "ok": True,
                    "ready": bool(assess_ok or asr_ok),
                    "engines": {
                        "assess": srv.assess_engine.name if assess_ok else None,
                        "asr": srv.asr_manager.active_name if asr_ok else None,
                        "assessAvailable": assess_ok,
                        "asrAvailable": asr_ok,
                        "asrCandidates": avail_asr,
                    },
                    "modelsLoaded": {
                        "assess": srv.assess_engine.loaded,
                        "asr": srv.asr_manager.loaded,
                    },
                    "cacheDir": str(srv.cache_dir),
                    "device": "cpu",
                    "uptimeSec": round(time.monotonic() - srv.started_ts, 1),
                    "lastError": last_err,
                },
            )
            return
        self._send_json(HTTPStatus.NOT_FOUND, {"ok": False, "error": "not_found"})

    def do_POST(self) -> None:  # noqa: N802
        srv: SpeechWorkerServer = self.server  # type: ignore[assignment]
        srv.touch_activity()
        if not self._check_auth():
            return
        path = urllib.parse.urlsplit(self.path).path.rstrip("/") or "/"

        if path == "/shutdown":
            self._send_json(HTTPStatus.OK, {"ok": True, "stopping": True})
            threading.Thread(target=srv.shutdown, daemon=True).start()
            return

        if path == "/assess":
            try:
                wav_bytes, meta = self._read_body_and_meta()
                target_text = str(meta.get("targetText") or meta.get("text") or "").strip()
                target_ipa = meta.get("targetIpa") or meta.get("ipa")
                if not target_text and not target_ipa:
                    raise ValueError("missing targetText (or targetIpa)")
                accent = str(meta.get("accent") or "en-GB").strip()
                mode = str(meta.get("mode") or "word").strip().lower()
                use_raw_ipa = _parse_bool(meta.get("useRawIpa"), default=False)
                wav_16k, _, _ = decode_wav_bytes_to_16k_mono(wav_bytes)
                result = srv.assess_engine.assess(
                    wav_16k,
                    target_text,
                    accent=accent,
                    target_ipa=str(target_ipa) if target_ipa else None,
                    mode=mode,
                    use_raw_ipa=use_raw_ipa,
                )
                self._send_json(HTTPStatus.OK, result)
            except ValueError as exc:
                self._send_json(HTTPStatus.BAD_REQUEST, {"ok": False, "error": str(exc)})
            except Exception as exc:
                self._send_json(HTTPStatus.INTERNAL_SERVER_ERROR, {"ok": False, "error": str(exc)})
            return

        if path == "/asr":
            try:
                wav_bytes, meta = self._read_body_and_meta()
                accent = str(meta.get("accent") or "en-GB").strip()
                prompt = meta.get("prompt")
                target_phrases = meta.get("targetPhrases")
                if isinstance(target_phrases, str):
                    target_phrases = [s.strip() for s in target_phrases.split(",") if s.strip()]
                preserve_disfluencies = _parse_bool(meta.get("preserveDisfluencies"), default=True)
                req_engine = meta.get("engine")
                wav_16k, _, _ = decode_wav_bytes_to_16k_mono(wav_bytes)
                result = srv.asr_manager.transcribe(
                    wav_16k,
                    accent=accent,
                    prompt=str(prompt) if prompt else None,
                    target_phrases=list(target_phrases) if isinstance(target_phrases, list) else None,
                    preserve_disfluencies=preserve_disfluencies,
                    engine=str(req_engine) if req_engine else None,
                )
                self._send_json(HTTPStatus.OK, result)
            except ValueError as exc:
                self._send_json(HTTPStatus.BAD_REQUEST, {"ok": False, "error": str(exc)})
            except Exception as exc:
                self._send_json(HTTPStatus.INTERNAL_SERVER_ERROR, {"ok": False, "error": str(exc)})
            return

        self._send_json(HTTPStatus.NOT_FOUND, {"ok": False, "error": "not_found"})


# ---------------------------------------------------------------------------
# Built-in End-to-End Self-Test (`--self-test`)
# ---------------------------------------------------------------------------

def _make_fan_noise(sec: float, rms: float, seed: int = 42) -> np.ndarray:
    rng = np.random.default_rng(seed)
    n = int(TARGET_SR * sec)
    white = rng.standard_normal(n).astype(np.float32)
    # Vectorized 1-pole low-pass via FFT weighting (fast, pure numpy)
    freqs = np.fft.rfftfreq(n, d=1.0 / TARGET_SR)
    spec = np.fft.rfft(white)
    spec *= 1.0 / (1.0 + (freqs / 260.0) ** 1.5)
    out = np.fft.irfft(spec, n=n).astype(np.float32)
    out = out / (float(np.sqrt(np.mean(out * out))) + 1e-9) * rms
    return np.clip(out, -1.0, 1.0)


def _decode_mp3_for_selftest(mp3_path: Path) -> np.ndarray | None:
    """Self-test only helper to decode repo en-GB MP3s via local ffmpeg if present."""
    import shutil
    import subprocess

    candidates = [
        Path(r"W:\conda\envs\Em\Library\bin\ffmpeg.exe"),
        Path(shutil.which("ffmpeg") or ""),
    ]
    ffmpeg = next((p for p in candidates if p and p.is_file()), None)
    if not ffmpeg:
        return None
    cmd = [str(ffmpeg), "-v", "error", "-i", str(mp3_path), "-ac", "1", "-ar", "16000", "-f", "f32le", "pipe:1"]
    out = subprocess.check_output(cmd)
    return np.frombuffer(out, dtype=np.float32).copy()


def _find_repo_en_gb_mp3(text: str) -> Path | None:
    """Locate a cached en-GB MP3 in dist/personal/audio/en-GB using IELTS Folio's FNV-1a hash."""
    audio_gb = ROOT_DIR / "dist" / "personal" / "audio" / "en-GB"
    if not audio_gb.is_dir():
        return None
    s = re.sub(r"[^a-z0-9'\s]", " ", text.lower())
    norm_key = re.sub(r"\s+", " ", s).strip()

    def fnv1a32(val: str) -> str:
        h = 0x811C9DC5
        for ch in val:
            h ^= ord(ch)
            h = (h * 0x01000193) & 0xFFFFFFFF
        return f"{h:08x}"

    h = fnv1a32(norm_key) + fnv1a32("~" + norm_key)[:4]
    p = audio_gb / h[:2] / f"{h}.mp3"
    return p if p.is_file() else None


def run_self_test(cache_dir: Path, asr_engine: str = DEFAULT_ASR_ENGINE) -> int:
    """Run comprehensive end-to-end tests: gate, WAV resampling, Engine A, Engine B, and loopback HTTP."""
    import urllib.request

    print("=== IELTS Folio Speech Worker Self-Test ===", flush=True)
    print(f"Python   : {sys.executable}", flush=True)
    print(f"CacheDir : {cache_dir}", flush=True)

    assess = PronunciationEngine()
    asr = AsrEngineManager(cache_dir=cache_dir, preferred_engine=asr_engine)
    failures: list[str] = []

    def check(cond: bool, msg: str) -> None:
        status = "PASS" if cond else "FAIL"
        print(f"  [{status}] {msg}", flush=True)
        if not cond:
            failures.append(msg)

    # 1. Pure-NumPy WAV decoding & 48kHz stereo -> 16kHz mono resampling test
    t_48 = np.arange(int(48000 * 0.5), dtype=np.float32) / 48000.0
    sig_48 = 0.25 * np.sin(2.0 * np.pi * 440.0 * t_48)
    buf_48 = io.BytesIO()
    with wave.open(buf_48, "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(48000)
        stereo = np.stack([sig_48, sig_48], axis=1).reshape(-1)
        wf.writeframes((stereo * 32767.0).astype("<i2").tobytes())
    dec_16k, orig_sr, dec_dur = decode_wav_bytes_to_16k_mono(buf_48.getvalue())
    check(orig_sr == 48000 and abs(len(dec_16k) - 8000) <= 4 and abs(dec_dur - 0.5) < 0.01,
          f"WAV 48kHz stereo -> 16kHz mono polyphase resample (len={len(dec_16k)}, dur={dec_dur:.3f}s)")

    # 2. Adaptive noise & silence gate tests (Engine A & Engine B)
    rng = np.random.default_rng(7)
    silence = np.zeros(TARGET_SR * 2, dtype=np.float32)
    fan_quiet = _make_fan_noise(1.5, 0.018)
    fan_loud = _make_fan_noise(1.5, 0.12)
    white_loud = (rng.standard_normal(int(TARGET_SR * 1.5)) * 0.10).astype(np.float32)
    hum_200 = (0.14 * np.sin(2.0 * np.pi * 200.0 * np.arange(int(TARGET_SR * 1.5)) / TARGET_SR)).astype(np.float32)

    print("\n--- Noise & Silence Rejection (/assess) ---", flush=True)
    for label, clip in (
        ("silence_2s", silence),
        ("fan_noise_-35dB", fan_quiet),
        ("fan_noise_-18dB", fan_loud),
        ("white_noise_-20dB", white_loud),
        ("hum_200Hz_-20dB", hum_200),
    ):
        r = assess.assess(clip, "routine", accent="en-GB")
        check(
            r["ok"] and (not r["speechDetected"]) and r["score"] == 0 and r["suggestedRating"] == 1 and r["verdictCls"] == "is-bad",
            f"{label:20s} -> score={r['score']} speechDetected={r['speechDetected']} verdict={r['verdictCls']} ({r['latencyMs']}ms)",
        )

    # 3. Real native en-GB pronunciation assessment + UK IPA + minimal pair + wrong word
    print("\n--- Real en-GB Audio Assessment (/assess) ---", flush=True)
    sample_clips: dict[str, np.ndarray] = {}
    for phrase in (
        "routine",
        "leisure",
        "celebrate",
        "schedule",
        "bit",
        "beat",
        "at the end of the day",
        "hopeful",
        "cope",
        "process",
        "on one's own",
        "rise",
        "mate",
    ):
        mp3 = _find_repo_en_gb_mp3(phrase)
        if mp3:
            pcm = _decode_mp3_for_selftest(mp3)
            if pcm is not None:
                sample_clips[phrase] = pcm

    if sample_clips:
        for phrase, ipa in (
            ("routine", "ruːˈtiːn"),
            ("leisure", "ˈleʒə"),
            ("celebrate", "ˈselɪbreɪt"),
            ("schedule", "ˈʃedjuːl"),
            ("at the end of the day", "æt ðə end əv ðə deɪ"),
        ):
            if phrase not in sample_clips:
                continue
            r = assess.assess(sample_clips[phrase], phrase, accent="en-GB", target_ipa=ipa)
            check(
                r["ok"] and r["speechDetected"] and r["score"] >= 75 and r["suggestedRating"] == 3 and r["verdictCls"] == "is-good",
                f"en-GB clean '{phrase}' (uk-ipa) -> score={r['score']} rating={r['suggestedRating']} ({r['latencyMs']}ms)",
            )

        # Verify raw lang="ipa" path explicitly
        if "routine" in sample_clips:
            r_raw_ipa = assess.assess(sample_clips["routine"], "routine", accent="en-GB", target_ipa="ruːˈtiːn", use_raw_ipa=True)
            check(
                r_raw_ipa["ok"] and r_raw_ipa["targetMode"] == "ipa" and r_raw_ipa["score"] >= 75,
                f"en-GB clean 'routine' (raw lang='ipa') -> score={r_raw_ipa['score']} mode={r_raw_ipa['targetMode']} ({r_raw_ipa['latencyMs']}ms)",
            )

        # Schedule WITHOUT targetIpa (verifies built-in UK lexical override!)
        if "schedule" in sample_clips:
            r_sch = assess.assess(sample_clips["schedule"], "schedule", accent="en-GB")
            check(
                r_sch["ok"] and r_sch["score"] >= 80 and r_sch["suggestedRating"] == 3,
                f"en-GB clean 'schedule' (auto UK override) -> score={r_sch['score']} mode={r_sch['targetMode']} ({r_sch['latencyMs']}ms)",
            )

        # Wrong-word mismatch: leisure audio evaluated against routine!
        if "leisure" in sample_clips:
            r_wrong = assess.assess(sample_clips["leisure"], "routine", accent="en-GB")
            check(
                r_wrong["ok"] and r_wrong["score"] <= 25 and r_wrong["suggestedRating"] == 1 and r_wrong["verdictCls"] == "is-bad",
                f"wrong-word ('leisure' vs 'routine') -> score={r_wrong['score']} rating={r_wrong['suggestedRating']} ({r_wrong['latencyMs']}ms)",
            )

        # Minimal-pair confusion: beat audio evaluated against bit!
        if "beat" in sample_clips:
            r_mp = assess.assess(sample_clips["beat"], "bit", accent="en-GB")
            has_vowel_diag = any(wp.get("ipa") == "ɪ" and wp.get("heardAs") in ("iː", "i") for wp in r_mp["weakPhones"])
            check(
                r_mp["ok"] and r_mp["score"] < 75 and r_mp["suggestedRating"] <= 2 and has_vowel_diag,
                f"minimal-pair ('beat' vs 'bit') -> score={r_mp['score']} rating={r_mp['suggestedRating']} weak={r_mp['weakPhones']} tips={r_mp['tips']}",
            )

        # ECDICT DJ-style dictionary IPA regression checks (e.g. 'bit' vs 'bi:t', "'selibreit", "'skedʒuәl")
        if "bit" in sample_clips and "beat" in sample_clips:
            r_ec_bit = assess.assess(sample_clips["bit"], "bit", accent="en-GB", target_ipa="bit")
            r_ec_inv = assess.assess(sample_clips["beat"], "bit", accent="en-GB", target_ipa="bit")
            check(
                r_ec_bit["score"] >= 85 and r_ec_inv["score"] < 70,
                f"ECDICT DJ IPA non-inversion ('bit'={r_ec_bit['score']}, 'beat' vs 'bit'={r_ec_inv['score']})",
            )
        if "celebrate" in sample_clips:
            r_ec_cel = assess.assess(sample_clips["celebrate"], "celebrate", accent="en-GB", target_ipa="'selibreit")
            check(
                r_ec_cel["score"] >= 85 and r_ec_cel["suggestedRating"] == 3,
                f"ECDICT DJ IPA 'celebrate' ('selibreit) -> score={r_ec_cel['score']} mode={r_ec_cel['targetMode']}",
            )
        if "schedule" in sample_clips:
            r_ec_sch = assess.assess(sample_clips["schedule"], "schedule", accent="en-GB", target_ipa="'skedʒuәl")
            check(
                r_ec_sch["score"] >= 85 and r_ec_sch["suggestedRating"] == 3,
                f"ECDICT US->UK override 'schedule' ('skedʒuәl) -> score={r_ec_sch['score']} mode={r_ec_sch['targetMode']}",
            )

        # British GOAT /əʊ/ acoustic calibration checks (native en-GB >= 75, genuine PRICE/FACE swaps still rejected!)
        for goat_w, goat_ipa in (
            ("hopeful", "ˈhəʊpfʊl"),
            ("cope", "kəʊp"),
            ("process", "ˈprəʊses"),
            ("on one's own", None),
        ):
            if goat_w not in sample_clips:
                continue
            r_goat = assess.assess(sample_clips[goat_w], goat_w, accent="en-GB", target_ipa=goat_ipa)
            check(
                r_goat["ok"] and r_goat["score"] >= 75 and r_goat["suggestedRating"] == 3,
                f"en-GB GOAT '{goat_w}' -> score={r_goat['score']} rating={r_goat['suggestedRating']} ({r_goat['latencyMs']}ms)",
            )
        if "rise" in sample_clips:
            r_goat_neg1 = assess.assess(sample_clips["rise"], "rose", accent="en-GB")
            check(
                r_goat_neg1["ok"] and r_goat_neg1["score"] < 50 and r_goat_neg1["suggestedRating"] <= 2,
                f"GOAT minimal-pair guard ('rise' vs 'rose') -> score={r_goat_neg1['score']} rating={r_goat_neg1['suggestedRating']}",
            )
        if "mate" in sample_clips:
            r_goat_neg2 = assess.assess(sample_clips["mate"], "moat", accent="en-GB")
            check(
                r_goat_neg2["ok"] and r_goat_neg2["score"] < 50 and r_goat_neg2["suggestedRating"] <= 2,
                f"GOAT minimal-pair guard ('mate' vs 'moat') -> score={r_goat_neg2['score']} rating={r_goat_neg2['suggestedRating']}",
            )
    else:
        print("  [SKIP] No local dist/personal/audio/en-GB MP3s or ffmpeg found for real-audio checks", flush=True)

    # 4. Loopback HTTP end-to-end test (/health, auth 401/200, /assess, /asr, /shutdown)
    print("\n--- Loopback HTTP End-to-End Test ---", flush=True)
    test_token = "selftest-token-" + hashlib.sha256(str(time.time()).encode()).hexdigest()[:16]
    srv = SpeechWorkerServer(("127.0.0.1", 0), assess, asr, cache_dir=cache_dir, token=test_token)
    port = srv.server_address[1]
    srv_thread = threading.Thread(target=srv.serve_forever, daemon=True)
    srv_thread.start()
    base_url = f"http://127.0.0.1:{port}"
    try:
        # 4a. Unauthenticated request must return 401
        got_401 = False
        try:
            urllib.request.urlopen(f"{base_url}/health", timeout=5)
        except urllib.error.HTTPError as he:
            got_401 = he.code == 401
        check(got_401, "Unauthenticated GET /health rejected with HTTP 401")

        # 4b. Authenticated GET /health
        req = urllib.request.Request(f"{base_url}/health", headers={"Authorization": f"Bearer {test_token}"})
        with urllib.request.urlopen(req, timeout=10) as resp:
            health = json.loads(resp.read().decode("utf-8"))
        check(
            health.get("ok") is True and health.get("ready") is True and "assess" in health.get("engines", {}),
            f"Authenticated GET /health -> engines={health.get('engines')} cacheDir={health.get('cacheDir')}",
        )

        # 4c. Authenticated POST /assess (raw WAV + query params)
        test_wav_pcm = sample_clips.get("routine", fan_loud)
        test_wav_bytes = encode_pcm16_wav(test_wav_pcm, TARGET_SR)
        req_a = urllib.request.Request(
            f"{base_url}/assess?targetText=routine&accent=en-GB&mode=word",
            data=test_wav_bytes,
            method="POST",
            headers={"Authorization": f"Bearer {test_token}", "Content-Type": "audio/wav"},
        )
        with urllib.request.urlopen(req_a, timeout=30) as resp:
            assess_http = json.loads(resp.read().decode("utf-8"))
        check(
            assess_http.get("ok") is True and "score" in assess_http and "words" in assess_http,
            f"HTTP POST /assess (audio/wav) -> score={assess_http.get('score')} verdict={assess_http.get('verdictLabel')} ({assess_http.get('latencyMs')}ms)",
        )

        # 4d. Authenticated POST /asr (JSON base64 on real phrase if available, plus silence anti-hallucination!)
        if asr.available_engines():
            sil_b64 = base64.b64encode(encode_pcm16_wav(fan_loud, TARGET_SR)).decode("ascii")
            req_sil = urllib.request.Request(
                f"{base_url}/asr",
                data=json.dumps({"audioBase64": sil_b64, "preserveDisfluencies": True}).encode("utf-8"),
                method="POST",
                headers={"Authorization": f"Bearer {test_token}", "Content-Type": "application/json"},
            )
            with urllib.request.urlopen(req_sil, timeout=30) as resp:
                asr_sil = json.loads(resp.read().decode("utf-8"))
            check(
                asr_sil.get("ok") is True and asr_sil.get("text") == "" and asr_sil.get("speechDetected") is False,
                f"HTTP POST /asr (fan noise) anti-hallucination -> text={asr_sil.get('text')!r} ({asr_sil.get('latencyMs')}ms)",
            )

            asr_clip = sample_clips.get("at the end of the day")
            if asr_clip is not None:
                # Stitch two copies with a 1.1s pause to verify pause & WPM extraction end-to-end
                gap = np.zeros(int(TARGET_SR * 1.1), dtype=np.float32)
                stitched = np.concatenate([asr_clip, gap, asr_clip])
                st_b64 = base64.b64encode(encode_pcm16_wav(stitched, TARGET_SR)).decode("ascii")
                req_asr = urllib.request.Request(
                    f"{base_url}/asr",
                    data=json.dumps(
                        {"audioBase64": st_b64, "accent": "en-GB", "preserveDisfluencies": True}
                    ).encode("utf-8"),
                    method="POST",
                    headers={"Authorization": f"Bearer {test_token}", "Content-Type": "application/json"},
                )
                with urllib.request.urlopen(req_asr, timeout=60) as resp:
                    asr_http = json.loads(resp.read().decode("utf-8"))
                txt_low = str(asr_http.get("text") or "").lower()
                check(
                    asr_http.get("ok") is True
                    and "end of the day" in txt_low
                    and len(asr_http.get("words") or []) >= 8
                    and float(asr_http.get("maxSilenceSec") or 0.0) >= 0.8
                    and int(asr_http.get("hesitationPauses") or 0) >= 1
                    and float(asr_http.get("netWpm") or 0.0) > 20.0,
                    f"HTTP POST /asr ({asr_http.get('engine')}) -> text={asr_http.get('text')!r} "
                    f"maxSil={asr_http.get('maxSilenceSec')}s hesPauses={asr_http.get('hesitationPauses')} "
                    f"netWpm={asr_http.get('netWpm')} grossWpm={asr_http.get('grossWpm')} ({asr_http.get('latencyMs')}ms)",
                )
        else:
            print("  [SKIP] No cached local ASR engine found under cacheDir", flush=True)
    finally:
        srv.shutdown()
        srv.server_close()
        srv_thread.join(timeout=3.0)

    print(f"\n=== Self-Test Result: {'ALL PASSED' if not failures else f'{len(failures)} FAILED'} ===", flush=True)
    return 0 if not failures else 1


# ---------------------------------------------------------------------------
# Main Entrypoint
# ---------------------------------------------------------------------------

def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="IELTS Folio local loopback speech assessment & ASR worker")
    parser.add_argument("--host", default="127.0.0.1", help="Loopback bind host (default: 127.0.0.1)")
    parser.add_argument("--port", type=int, default=0, help="Port to listen on (0 = ephemeral free port)")
    parser.add_argument("--cache-dir", default=None, help="Model cache directory (default: FOLIO_SPEECH_CACHE_DIR or W:\\conda\\envs\\folio-asr\\models_cache)")
    parser.add_argument("--token", default=None, help="Shared bearer token (default: FOLIO_SPEECH_WORKER_TOKEN env var)")
    parser.add_argument("--asr-engine", default=DEFAULT_ASR_ENGINE, choices=["auto", "faster-whisper", "parakeet"], help="Preferred local ASR backend")
    parser.add_argument("--whisper-model", default="small.en", choices=["small.en", "distil-small.en"], help="Faster-Whisper model variant")
    parser.add_argument("--threads", type=int, default=None, help="CPU threads for ONNX/CTranslate2")
    parser.add_argument("--preload", default="none", choices=["none", "assess", "asr", "all"], help="Eagerly preload engines before serving")
    parser.add_argument("--parent-pid", type=int, default=0, help="Auto-shutdown cleanly if parent PID exits")
    parser.add_argument("--idle-timeout", type=float, default=0.0, help="Auto-shutdown after N idle seconds (0 = disabled)")
    parser.add_argument("--download-models", nargs="?", const="parakeet", choices=["faster-whisper", "parakeet", "all"], help="Explicitly download local ASR model weights into cacheDir and exit")
    parser.add_argument("--self-test", action="store_true", help="Run end-to-end self-test suite and exit")
    args = parser.parse_args(argv)

    cache_dir = resolve_default_cache_dir(args.cache_dir)

    if args.download_models:
        download_models_to_cache(cache_dir, args.download_models)
        return 0

    # Enforce offline cache routing strictly before loading models
    configure_offline_cache_env(cache_dir, allow_network=False)

    if args.self_test:
        return run_self_test(cache_dir, asr_engine=args.asr_engine)

    host = str(args.host or "127.0.0.1").strip()
    if host not in ALLOWED_LOOPBACK_HOSTS:
        sys.stderr.write(f"Refusing non-loopback host {host!r}; speech worker is strictly loopback-only.\n")
        return 2
    if args.port == 8765:
        sys.stderr.write("Refusing port 8765 (reserved for IELTS Folio exam server).\n")
        return 2

    token = args.token if args.token is not None else os.environ.get("FOLIO_SPEECH_WORKER_TOKEN", "").strip()
    assess_engine = PronunciationEngine()
    asr_manager = AsrEngineManager(
        cache_dir=cache_dir,
        preferred_engine=args.asr_engine,
        whisper_model_name=args.whisper_model,
        cpu_threads=args.threads,
    )

    if args.preload in ("assess", "all"):
        assess_engine.ensure_loaded()
    if args.preload in ("asr", "all"):
        asr_manager.preload()

    srv = SpeechWorkerServer(
        (host, int(args.port)),
        assess_engine,
        asr_manager,
        cache_dir=cache_dir,
        token=token,
        idle_timeout=args.idle_timeout,
    )
    bound_host, bound_port = srv.server_address[:2]

    stop_event = threading.Event()

    def _request_shutdown(*_a: Any) -> None:
        if not stop_event.is_set():
            stop_event.set()
            threading.Thread(target=srv.shutdown, daemon=True).start()

    signal.signal(signal.SIGINT, _request_shutdown)
    if hasattr(signal, "SIGTERM"):
        signal.signal(signal.SIGTERM, _request_shutdown)

    # Resolve parent PID watchdog target: explicit --parent-pid wins, else FOLIO_PARENT_PID env fallback
    parent_pid = int(args.parent_pid or 0)
    if parent_pid <= 0:
        env_ppid = os.environ.get("FOLIO_PARENT_PID", "").strip()
        if env_ppid:
            try:
                parsed_ppid = int(env_ppid)
                if parsed_ppid > 0:
                    parent_pid = parsed_ppid
            except ValueError:
                pass

    # Watchdog thread for parent-PID exit and idle timeout
    if parent_pid > 0 or args.idle_timeout > 0.0:
        def _watchdog() -> None:
            while not stop_event.wait(1.5):
                if parent_pid > 0 and not _is_pid_alive(parent_pid):
                    _request_shutdown()
                    return
                if args.idle_timeout > 0.0:
                    with srv._activity_lock:
                        idle_for = time.monotonic() - srv.last_activity_ts
                    if idle_for >= args.idle_timeout:
                        _request_shutdown()
                        return

        threading.Thread(target=_watchdog, daemon=True).start()

    # Machine-readable readiness line for parent launcher (Stage 2 start_exam_server.py)
    banner = {
        "event": "ready",
        "host": bound_host,
        "port": bound_port,
        "pid": os.getpid(),
        "parentPid": parent_pid,
        "idleTimeoutSec": float(args.idle_timeout),
        "cacheDir": str(cache_dir),
        "authRequired": bool(token),
        "engines": {
            "assess": assess_engine.name if assess_engine.available else None,
            "asr": asr_manager.active_name if asr_manager.available_engines() else None,
            "asrCandidates": asr_manager.available_engines(),
        },
    }
    print(json.dumps(banner, ensure_ascii=False), flush=True)

    try:
        srv.serve_forever(poll_interval=0.5)
    finally:
        stop_event.set()
        srv.server_close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
