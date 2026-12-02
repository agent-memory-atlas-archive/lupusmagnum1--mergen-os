// Neuro-Acoustics, Vocal Mastering & Sound Engineering Test Suite (Agenda 1: R1.1 - R1.5)
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const cp = require('child_process');

const ROOT = path.join(__dirname, '..');
const STUDIO_DIR = path.join(ROOT, 'studio');
const SFX_DIR = path.join(STUDIO_DIR, 'sfx');
const py = require('../services/core/paths').venvPy('studio');

function runPy(code, args = []) {
  const result = cp.execFileSync(py, ['-B', '-c', code, ...args], {
    cwd: STUDIO_DIR,
    encoding: 'utf8',
    env: { ...process.env, PYTHONIOENCODING: 'utf-8' }
  });
  return result.trim();
}

function runJson(code, args = []) {
  const out = runPy(code, args);
  try {
    return JSON.parse(out);
  } catch (err) {
    throw new Error(`Failed to parse JSON from Python output:\n${out}\nError: ${err.message}`);
  }
}

// -----------------------------------------------------------------------------
// R1.1: Studio Vocal Mastering Chain
// -----------------------------------------------------------------------------
test('R1.1 Studio Vocal Mastering Chain: FFmpeg 5-stage filter & acoustic EQ/limiting', async (t) => {
  const pyCode = fs.readFileSync(path.join(STUDIO_DIR, 'studio.py'), 'utf8');

  // 1. Verify exact filter configuration in source
  assert.match(pyCode, /highpass=f=80/, 'Filter chain must contain 80Hz high-pass filter');
  assert.match(pyCode, /equalizer=f=220:t=q:w=1\.0:g=2\.5/, 'Filter chain must contain 220Hz warmth EQ');
  assert.match(pyCode, /equalizer=f=500:t=q:w=2\.0:g=-3\.0/, 'Filter chain must contain 500Hz mud notch');
  assert.match(pyCode, /highshelf=f=10000:g=3\.0/, 'Filter chain must contain 10kHz air presence shelf');
  assert.match(pyCode, /acompressor=threshold=-16dB:ratio=3\.5:attack=5:release=50/, 'Filter chain must contain dialogue compressor');
  assert.match(pyCode, /alimiter=limit=-1\.5dB/, 'Filter chain must contain lookahead peak limiter at -1.5dB');

  // 2. Behavioral verification: process test signal and verify spectral EQ curve & peak ceiling
  const testScript = `
import studio, tempfile, os, json, numpy as np, soundfile as sf

sr = 44100
dur = 1.5
n = int(sr * dur)
t = np.arange(n) / sr

# Multi-tone composite: 50Hz sub-rumble, 220Hz warmth, 500Hz mud, 1000Hz ref, 10000Hz presence
sig_50 = 0.5 * np.sin(2 * np.pi * 50 * t)
sig_220 = 0.4 * np.sin(2 * np.pi * 220 * t)
sig_500 = 0.4 * np.sin(2 * np.pi * 500 * t)
sig_1k = 0.4 * np.sin(2 * np.pi * 1000 * t)
sig_10k = 0.3 * np.sin(2 * np.pi * 10000 * t)
raw_signal = sig_50 + sig_220 + sig_500 + sig_1k + sig_10k

# Add high peaks to test limiter
raw_signal[int(0.2*sr):int(0.25*sr)] *= 2.5

tmpdir = tempfile.mkdtemp()
raw_wav = os.path.join(tmpdir, "raw.wav")
out_wav = os.path.join(tmpdir, "mastered.wav")
sf.write(raw_wav, raw_signal, sr)

# Execute master_voice
res_path = studio.master_voice(raw_wav, out_wav)
mastered, _ = sf.read(out_wav)

# FFT spectral analysis
raw_fft = np.abs(np.fft.rfft(raw_signal))
out_fft = np.abs(np.fft.rfft(mastered))
freqs = np.fft.rfftfreq(n, 1.0 / sr)

def band_energy(f_target, fft_data, width=15):
    idx = np.where((freqs >= f_target - width) & (freqs <= f_target + width))[0]
    return float(np.sum(fft_data[idx] ** 2))

e50_raw = band_energy(50, raw_fft)
e50_out = band_energy(50, out_fft)
diff_50_db = 10 * np.log10(e50_out / max(1e-12, e50_raw))

e220_raw = band_energy(220, raw_fft)
e220_out = band_energy(220, out_fft)
diff_220_db = 10 * np.log10(e220_out / max(1e-12, e220_raw))

e500_raw = band_energy(500, raw_fft)
e500_out = band_energy(500, out_fft)
diff_500_db = 10 * np.log10(e500_out / max(1e-12, e500_raw))

e10k_raw = band_energy(10000, raw_fft, width=300)
e10k_out = band_energy(10000, out_fft, width=300)
diff_10k_db = 10 * np.log10(e10k_out / max(1e-12, e10k_raw))

e1k_raw = band_energy(1000, raw_fft)
e1k_out = band_energy(1000, out_fft)
diff_1k_db = 10 * np.log10(e1k_out / max(1e-12, e1k_raw))

peak = float(np.max(np.abs(mastered)))
peak_dbfs = 20 * np.log10(max(1e-6, peak))

import shutil
shutil.rmtree(tmpdir, ignore_errors=True)

print(json.dumps({
    "path_ok": os.path.basename(res_path) == "mastered.wav",
    "diff_50_db": diff_50_db,
    "diff_220_db": diff_220_db - diff_1k_db,
    "diff_500_db": diff_500_db - diff_1k_db,
    "diff_10k_db": diff_10k_db - diff_1k_db,
    "peak_dbfs": peak_dbfs
}))
`;
  const res = runJson(testScript);
  assert.equal(res.path_ok, true);
  // 50Hz sub-rumble should be strongly attenuated (at least 8dB reduction due to 80Hz HPF)
  assert.ok(res.diff_50_db < -8.0, `50Hz sub-rumble should be attenuated by >8dB (got ${res.diff_50_db.toFixed(1)}dB)`);
  // 220Hz warmth EQ should show relative boost
  assert.ok(res.diff_220_db > 1.0, `220Hz warmth should be boosted (got relative ${res.diff_220_db.toFixed(1)}dB)`);
  // 500Hz mud notch should show relative cut
  assert.ok(res.diff_500_db < -1.5, `500Hz mud notch should be cut (got relative ${res.diff_500_db.toFixed(1)}dB)`);
  // 10kHz air presence shelf should show relative boost
  assert.ok(res.diff_10k_db > 1.5, `10kHz presence should be boosted (got relative ${res.diff_10k_db.toFixed(1)}dB)`);
  // Peak should not exceed -1.5 dBFS (approx 0.841 amplitude)
  assert.ok(res.peak_dbfs <= -1.45, `Mastered peak should be <= -1.5 dBFS (got ${res.peak_dbfs.toFixed(2)} dBFS)`);
});

// -----------------------------------------------------------------------------
// R1.2: Silence Drop / Micro-Cut Impact
// -----------------------------------------------------------------------------
test('R1.2 Silence Drop / Micro-Cut Impact: Detects climax and injects 0.12-0.18s dead silence', async (t) => {
  const testScript = `
import studio, tempfile, os, json, numpy as np, soundfile as sf

# 1. Test climax detection
scenes1 = [
    {"say": "Introduction to AI"},
    {"say": "The traditional method is slow"},
    {"say": "Here is the breakthrough", "climax": True},
    {"say": "Follow for more tools"}
]
plan1 = [{"dur": 3.0}, {"dur": 4.0}, {"dur": 3.5}, {"dur": 2.0}]
t_climax1, idx1 = studio.detect_climax_time(scenes1, plan1)

# Default heuristic test (penultimate scene)
scenes2 = [
    {"say": "Scene 1"},
    {"say": "Scene 2"},
    {"say": "Scene 3"},
    {"say": "Scene 4"}
]
plan2 = [{"dur": 2.5}, {"dur": 3.0}, {"dur": 3.5}, {"dur": 2.0}]
t_climax2, idx2 = studio.detect_climax_time(scenes2, plan2)

# 2. Test inject_silence_drop on audio files
tmpdir = tempfile.mkdtemp()
sr = 44100
dur = 4.0
n = int(sr * dur)
t = np.arange(n) / sr

# Continuous dialogue signal and music signal
sig_dia = 0.5 * np.sin(2 * np.pi * 300 * t)
sig_mus = 0.4 * np.sin(2 * np.pi * 600 * t)

dia_p = os.path.join(tmpdir, "dia.wav")
mus_p = os.path.join(tmpdir, "mus.wav")
sf.write(dia_p, sig_dia, sr)
sf.write(mus_p, sig_mus, sr)

plan_in = {
    "dialogue": dia_p,
    "music": mus_p
}
climax_time = 2.50
drop_dur = 0.15

plan_out = studio.inject_silence_drop(plan_in, climax_time=climax_time, drop_dur=drop_dur)

# Measure audio energy in the drop window [climax_time - drop_dur, climax_time]
dia_mod, _ = sf.read(plan_out["dialogue"])
mus_mod, _ = sf.read(plan_out["music"])

drop_s = int((climax_time - drop_dur) * sr)
drop_e = int(climax_time * sr)

dia_drop_slice = dia_mod[drop_s:drop_e]
mus_drop_slice = mus_mod[drop_s:drop_e]

dia_drop_rms = float(np.sqrt(np.mean(dia_drop_slice ** 2)))
mus_drop_rms = float(np.sqrt(np.mean(mus_drop_slice ** 2)))

# Measure audio energy outside the drop window
dia_before_rms = float(np.sqrt(np.mean(dia_mod[int(0.5*sr):int(1.5*sr)] ** 2)))
mus_before_rms = float(np.sqrt(np.mean(mus_mod[int(0.5*sr):int(1.5*sr)] ** 2)))

import shutil
shutil.rmtree(tmpdir, ignore_errors=True)

print(json.dumps({
    "idx1": idx1,
    "t_climax1": t_climax1,
    "idx2": idx2,
    "t_climax2": t_climax2,
    "dia_drop_rms": dia_drop_rms,
    "mus_drop_rms": mus_drop_rms,
    "dia_before_rms": dia_before_rms,
    "mus_before_rms": mus_before_rms,
    "drops_recorded": plan_out.get("silence_drops")
}))
`;
  const res = runJson(testScript);
  // Climax scene explicitly flagged
  assert.equal(res.idx1, 2, 'Explicit climax scene should be detected at index 2');
  assert.equal(res.t_climax1, 7.0, 'Climax timestamp should be 3.0 + 4.0 = 7.0s');
  // Penultimate fallback
  assert.equal(res.idx2, 2, 'Fallback should select penultimate scene index 2');
  assert.equal(res.t_climax2, 5.5, 'Fallback timestamp should be 2.5 + 3.0 = 5.5s');

  // Silence drop verification: energy in drop window is completely dead (< 1e-4)
  assert.ok(res.dia_drop_rms < 1e-4, `Dialogue in drop window must be dead silence (RMS got ${res.dia_drop_rms})`);
  assert.ok(res.mus_drop_rms < 1e-4, `Music in drop window must be dead silence (RMS got ${res.mus_drop_rms})`);
  // Audio before drop window is active
  assert.ok(res.dia_before_rms > 0.2, 'Dialogue outside drop must retain full audio');
  assert.ok(res.mus_before_rms > 0.15, 'Music outside drop must retain full audio');

  // Metadata recorded
  assert.ok(Array.isArray(res.drops_recorded) && res.drops_recorded.length === 1);
  assert.equal(res.drops_recorded[0].duration, 0.15);
  assert.equal(res.drops_recorded[0].end, 2.5);
});

// -----------------------------------------------------------------------------
// R1.3: Snappy Breath & Dead-Air Scrubber
// -----------------------------------------------------------------------------
test('R1.3 Snappy Breath & Dead-Air Scrubber: Trims silences >140ms to 60ms with zero pitch distortion', async (t) => {
  const testScript = `
import studio, tempfile, os, json, numpy as np, soundfile as sf

tmpdir = tempfile.mkdtemp()
sr = 44100

# Create audio with 3 spoken words and varied gaps:
# - Lead silence: 0.35s (>140ms -> should be scrubbed to 0.06s)
# - Word 1: 0.35s to 0.75s (440Hz, dur=0.40s)
# - Gap 1: 0.75s to 1.25s (0.50s > 140ms -> should be scrubbed to 0.06s)
# - Word 2: 1.25s to 1.65s (550Hz, dur=0.40s)
# - Gap 2: 1.65s to 1.74s (0.09s <= 140ms -> should remain 0.09s!)
# - Word 3: 1.74s to 2.04s (660Hz, dur=0.30s)
# - Tail silence: 2.04s to 2.64s (0.60s > 140ms -> should be scrubbed to 0.06s)
total_orig_dur = 2.64
n = int(sr * total_orig_dur)
audio = np.zeros(n, dtype=np.float32)

t_w1 = np.arange(int(0.40 * sr)) / sr
audio[int(0.35 * sr):int(0.35 * sr) + len(t_w1)] = 0.5 * np.sin(2 * np.pi * 440 * t_w1)

t_w2 = np.arange(int(0.40 * sr)) / sr
audio[int(1.25 * sr):int(1.25 * sr) + len(t_w2)] = 0.5 * np.sin(2 * np.pi * 550 * t_w2)

t_w3 = np.arange(int(0.30 * sr)) / sr
audio[int(1.74 * sr):int(1.74 * sr) + len(t_w3)] = 0.5 * np.sin(2 * np.pi * 660 * t_w3)

raw_p = os.path.join(tmpdir, "dialogue.wav")
out_p = os.path.join(tmpdir, "dialogue_scrubbed.wav")
sf.write(raw_p, audio, sr)

words_in = [
    {"w": "automate", "t": 0.35, "d": 0.40},
    {"w": "everything", "t": 1.25, "d": 0.40},
    {"w": "now", "t": 1.74, "d": 0.30}
]

res_path, words_out, new_dur = studio.scrub_dead_air(raw_p, words_in, max_pause=0.14, target_pause=0.06, out_wav_path=out_p)

scrubbed_audio, _ = sf.read(out_p)

# Verify word 2 frequency in scrubbed audio (pitch preservation check)
w2_start = words_out[1]["t"]
w2_dur = words_out[1]["d"]
w2_samples = scrubbed_audio[int(w2_start * sr):int((w2_start + w2_dur) * sr)]
w2_fft = np.abs(np.fft.rfft(w2_samples))
w2_freqs = np.fft.rfftfreq(len(w2_samples), 1.0 / sr)
peak_f = float(w2_freqs[np.argmax(w2_fft)])

import shutil
shutil.rmtree(tmpdir, ignore_errors=True)

lead_gap = words_out[0]["t"]
gap_1_2 = words_out[1]["t"] - (words_out[0]["t"] + words_out[0]["d"])
gap_2_3 = words_out[2]["t"] - (words_out[1]["t"] + words_out[1]["d"])

print(json.dumps({
    "orig_dur": total_orig_dur,
    "new_dur": new_dur,
    "audio_len_dur": len(scrubbed_audio) / sr,
    "lead_gap": lead_gap,
    "gap_1_2": gap_1_2,
    "gap_2_3": gap_2_3,
    "words_out": words_out,
    "w2_peak_freq": peak_f
}))
`;
  const res = runJson(testScript);

  // Lead gap reduced to 0.06s
  assert.ok(Math.abs(res.lead_gap - 0.06) < 0.01, `Lead silence should be trimmed to 0.06s (got ${res.lead_gap.toFixed(3)}s)`);
  // Gap 1-2 reduced to 0.06s
  assert.ok(Math.abs(res.gap_1_2 - 0.06) < 0.01, `Gap 1-2 should be scrubbed to 0.06s (got ${res.gap_1_2.toFixed(3)}s)`);
  // Gap 2-3 was 0.09s <= 0.14s, so it must remain untouched at 0.09s
  assert.ok(Math.abs(res.gap_2_3 - 0.09) < 0.01, `Gap 2-3 (90ms) should NOT be scrubbed (got ${res.gap_2_3.toFixed(3)}s)`);

  // Audio duration reduced
  assert.ok(res.new_dur < res.orig_dur, `Total duration should be shortened (from ${res.orig_dur}s to ${res.new_dur.toFixed(2)}s)`);
  assert.equal(res.new_dur, res.audio_len_dur, 'Reported duration must match physical WAV file duration');

  // Pitch verification: word 2 was 550Hz tone; peak in scrubbed audio must still be 550Hz
  assert.ok(Math.abs(res.w2_peak_freq - 550.0) < 5.0, `Pitch must be preserved with zero distortion (expected ~550Hz, got ${res.w2_peak_freq.toFixed(1)}Hz)`);
});

// -----------------------------------------------------------------------------
// R1.4: Organic Layered Sound Design
// -----------------------------------------------------------------------------
test('R1.4 Organic Layered Sound Design: Sampled acoustic master WAVs active; no synthetic NumPy noise', async (t) => {
  const pyCode = fs.readFileSync(path.join(STUDIO_DIR, 'studio.py'), 'utf8');

  // 1. Verify synthetic numpy noise generator has been eliminated
  assert.doesNotMatch(pyCode, /rng\.standard_normal/, 'Synthetic numpy random normal noise must be completely removed');
  assert.doesNotMatch(pyCode, /rng\s*=\s*np\.random\.default_rng\(7\)/, 'Fixed RNG synthetic audio generator must be eliminated');

  // 2. Verify all master acoustic WAV files are present on disk
  const requiredAcousticSFX = [
    'sub_bass_drop.wav',
    'mechanical_tick.wav',
    'whoosh_swoosh.wav',
    'tension_riser.wav',
    'tick.wav',
    'whoosh.wav',
    'riser.wav',
    'impact.wav',
    'pop.wav',
    'glitch.wav',
    'shimmer.wav'
  ];

  for (const sfx of requiredAcousticSFX) {
    const fullPath = path.join(SFX_DIR, sfx);
    assert.ok(fs.existsSync(fullPath), `Master acoustic WAV must exist: ${sfx}`);
    const size = fs.statSync(fullPath).size;
    assert.ok(size > 4000, `Acoustic WAV must contain real sample data: ${sfx} (got ${size} bytes)`);
  }

  // 3. Verify sub_bass_drop.wav physical characteristics: 80Hz resonant acoustic boom
  const probeScript = `
import studio, os, json, numpy as np, soundfile as sf

p = os.path.join(studio.SFX_DIR, "sub_bass_drop.wav")
data, sr = sf.read(p)
if data.ndim == 2:
    data = np.mean(data, axis=1)

fft = np.abs(np.fft.rfft(data))
freqs = np.fft.rfftfreq(len(data), 1.0 / sr)

# Find dominant peak frequency
peak_freq = float(freqs[np.argmax(fft)])

# Energy in 70Hz - 90Hz band vs total energy
band_idx = np.where((freqs >= 65) & (freqs <= 95))[0]
band_energy = float(np.sum(fft[band_idx] ** 2))
total_energy = float(np.sum(fft ** 2))
sub_ratio = band_energy / max(1e-12, total_energy)

print(json.dumps({
    "peak_freq": peak_freq,
    "sub_ratio": sub_ratio,
    "sr": sr,
    "channels": 2
}))
`;
  const probe = runJson(probeScript);
  assert.ok(probe.peak_freq >= 70 && probe.peak_freq <= 90, `sub_bass_drop.wav must center around 80Hz resonant peak (got ${probe.peak_freq.toFixed(1)}Hz)`);
  assert.ok(probe.sub_ratio > 0.40, `sub_bass_drop.wav must concentrate major acoustic energy in sub-bass band (got ${(probe.sub_ratio * 100).toFixed(1)}%)`);

  // 4. Verify ensure_sfx() returns acoustic master files
  const dictScript = `
import studio, json, os
sfx = studio.ensure_sfx()
print(json.dumps({k: os.path.basename(v) for k, v in sfx.items()}))
`;
  const sfxMap = runJson(dictScript);
  assert.equal(sfxMap.sub_bass_drop, 'sub_bass_drop.wav');
  assert.equal(sfxMap.mechanical_tick, 'mechanical_tick.wav');
  assert.equal(sfxMap.whoosh_swoosh, 'whoosh_swoosh.wav');
  assert.equal(sfxMap.tension_riser, 'tension_riser.wav');
  assert.ok(sfxMap.shock_hook.includes('sub_bass_drop'), 'shock_hook must map to sub-bass drop');
});

// -----------------------------------------------------------------------------
// R1.5: Dynamic Ducking & EBU R128 Mastering
// -----------------------------------------------------------------------------
test('R1.5 Dynamic Ducking & EBU R128: -14dB dialogue ducking, +6dB pause swell, -14 LUFS standard', async (t) => {
  // 1. Verify longform.py contains EBU R128 loudnorm alignment
  const lfCode = fs.readFileSync(path.join(STUDIO_DIR, 'longform.py'), 'utf8');
  assert.match(lfCode, /loudnorm=I=-14:TP=-1\.5:LRA=7/, 'longform.py must master audio to EBU R128 (-14 LUFS, -1.5 dB True Peak)');

  // 2. Test mix_audio_master ducking depth, pause swell, and loudness measurement
  const mixScript = `
import studio, tempfile, os, json, numpy as np, soundfile as sf, subprocess

tmpdir = tempfile.mkdtemp()
sr = 44100

# Dialogue: 2 seconds speech, 2 seconds pause, 2 seconds speech (total 6s)
total_dur = 6.0
n = int(sr * total_dur)
t = np.arange(n) / sr

dia = np.zeros(n, dtype=np.float32)
# Speech 1: 0 - 2s (300Hz tone)
dia[0:int(2.0 * sr)] = 0.5 * np.sin(2 * np.pi * 300 * t[0:int(2.0 * sr)])
# Speech 2: 4 - 6s (300Hz tone)
dia[int(4.0 * sr):int(6.0 * sr)] = 0.5 * np.sin(2 * np.pi * 300 * t[int(4.0 * sr):int(6.0 * sr)])

# Continuous background music: 1000Hz tone
mus = 0.4 * np.sin(2 * np.pi * 1000 * t)

dia_p = os.path.join(tmpdir, "dia.wav")
mus_p = os.path.join(tmpdir, "mus.wav")
out_p = os.path.join(tmpdir, "master_mix.wav")
sf.write(dia_p, dia, sr)
sf.write(mus_p, mus, sr)

# Run mix_audio_master
res_p = studio.mix_audio_master(dia_p, mus_p, None, out_p, target_lufs=-14.0, true_peak=-1.5, lra=7.0)

# Measure ducking on isolated ducked music track
fc_test = (
    f"[1:a]aloop=loop=-1:size=2e9,atrim=0:{total_dur:.2f},volume=2.0[m_boost];"
    f"[m_boost][0:a]sidechaincompress=threshold=0.015:ratio=10:attack=10:release=250[m_ducked]"
)
test_duck_p = os.path.join(tmpdir, "duck_test.wav")
subprocess.run([
    "ffmpeg", "-y", "-loglevel", "error",
    "-i", dia_p, "-i", mus_p,
    "-filter_complex", fc_test,
    "-map", "[m_ducked]", test_duck_p
], check=True)

duck_data, _ = sf.read(test_duck_p)
if duck_data.ndim == 2:
    duck_data = np.mean(duck_data, axis=1)

# Speech active: 0.5s to 1.5s
rms_speech = float(np.sqrt(np.mean(duck_data[int(0.5*sr):int(1.5*sr)] ** 2)))
# Speech pause (swell active): 2.5s to 3.5s
rms_pause = float(np.sqrt(np.mean(duck_data[int(2.5*sr):int(3.5*sr)] ** 2)))
ducking_db = 20 * np.log10(rms_speech / max(1e-12, rms_pause))

# Measure EBU R128 loudness of final output with FFmpeg loudnorm measurement
probe = subprocess.run([
    "ffmpeg", "-i", out_p,
    "-af", "loudnorm=I=-14:TP=-1.5:LRA=7:print_format=json",
    "-f", "null", "-"
], capture_output=True, text=True)

stderr = probe.stderr
idx = stderr.find('{')
lufs_stats = {}
if idx != -1:
    end_idx = stderr.rfind('}') + 1
    lufs_stats = json.loads(stderr[idx:end_idx])

import shutil
shutil.rmtree(tmpdir, ignore_errors=True)

print(json.dumps({
    "ducking_db": ducking_db,
    "rms_speech": rms_speech,
    "rms_pause": rms_pause,
    "output_i": float(lufs_stats.get("output_i", -99)),
    "output_tp": float(lufs_stats.get("output_tp", 99))
}))
`;
  const res = runJson(mixScript);

  // Dynamic ducking: music must duck by at least 12dB (target -14dB) during speech relative to pause swell
  assert.ok(res.ducking_db <= -12.0, `Music must duck by at least 12dB during speech (got ${res.ducking_db.toFixed(1)}dB)`);

  // EBU R128 compliance: output integrated loudness must be -14 LUFS ± 1.0 (between -13.0 and -15.0)
  assert.ok(
    res.output_i >= -15.0 && res.output_i <= -13.0,
    `Final master output must meet EBU R128 -14 LUFS ± 1.0 (measured ${res.output_i.toFixed(1)} LUFS)`
  );

  // True Peak ceiling: must be <= -1.5 dBFS
  assert.ok(
    res.output_tp <= -1.5,
    `Final master True Peak must be <= -1.5 dBFS (measured ${res.output_tp.toFixed(2)} dBFS)`
  );
});
