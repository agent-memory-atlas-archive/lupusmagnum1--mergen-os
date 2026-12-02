// Adversarial Verification Test Suite: Audio & Hardware (Agenda 1 & Agenda 4)
// Verified by Challenger 1 (Empirical Challenger)
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const cp = require('child_process');

const ROOT = path.join(__dirname, '..');
const STUDIO_DIR = path.join(ROOT, 'studio');
const py = require('../services/core/paths').venvPy('studio');
const oracle = require('./e2e/oracle-contracts');

function runPy(code, args = [], envExtra = {}) {
  const result = cp.execFileSync(py, ['-B', '-c', code, ...args], {
    cwd: STUDIO_DIR,
    encoding: 'utf8',
    env: { ...process.env, PYTHONIOENCODING: 'utf-8', ...envExtra }
  });
  return result.trim();
}

function runJson(code, args = [], envExtra = {}) {
  const out = runPy(code, args, envExtra);
  try {
    return JSON.parse(out);
  } catch (err) {
    throw new Error(`Failed to parse JSON from Python output:\n${out}\nError: ${err.message}`);
  }
}

// =============================================================================
// Task 1: Extreme Audio Durations (0.1s Micro-Durations to 600s Long Scenes)
// =============================================================================
test('Adversarial 1: Extreme Audio Durations (0.05s-0.1s to 600s scenes)', async (t) => {
  const testScript = `
import studio as S, tempfile, os, json, time, numpy as np, soundfile as sf

tmpdir = tempfile.mkdtemp()
sr = 44100

results = {}

# 1. Micro-durations: master_voice on 0.05s, 0.1s, 0.2s
micro_durs = [0.05, 0.1, 0.2]
for dur in micro_durs:
    raw_p = os.path.join(tmpdir, f"raw_{dur}.wav")
    out_p = os.path.join(tmpdir, f"master_{dur}.wav")
    t_axis = np.arange(int(sr * dur)) / sr
    sig = 0.5 * np.sin(2 * np.pi * 440 * t_axis)
    sf.write(raw_p, sig, sr)
    res_path = S.master_voice(raw_p, out_p)
    out_data, out_sr = sf.read(out_p)
    results[f"master_voice_{dur}s"] = {
        "ok": os.path.exists(out_p),
        "samples": len(out_data),
        "expected_samples": int(sr * dur),
        "finite": bool(np.all(np.isfinite(out_data)))
    }

# 2. Micro-durations: mix_audio_master on 0.1s and 0.5s with sidechain and loudnorm
for dur in [0.1, 0.5]:
    dia_p = os.path.join(tmpdir, f"dia_{dur}.wav")
    mus_p = os.path.join(tmpdir, f"mus_{dur}.wav")
    out_p = os.path.join(tmpdir, f"mix_{dur}.wav")
    t_axis = np.arange(int(sr * dur)) / sr
    sf.write(dia_p, 0.5 * np.sin(2 * np.pi * 440 * t_axis), sr)
    sf.write(mus_p, 0.3 * np.sin(2 * np.pi * 220 * t_axis), sr)
    S.mix_audio_master(dia_p, mus_p, [], out_p)
    mix_data, _ = sf.read(out_p)
    results[f"mix_audio_master_{dur}s"] = {
        "ok": os.path.exists(out_p),
        "samples": len(mix_data),
        "expected_samples": int(sr * dur),
        "finite": bool(np.all(np.isfinite(mix_data)))
    }

# 3. Macro-durations: compose_audio_in_memory on 600s plan (10 x 60s)
plan_600 = [{"dur": 60.0} for _ in range(10)]
s_t = time.perf_counter()
master_600 = S.compose_audio_in_memory(plan_600, silence_drop=(300.0, 0.15))
e_t = time.perf_counter()
results["compose_600s"] = {
    "shape": list(master_600.shape),
    "samples": len(master_600),
    "expected_samples": 600 * sr,
    "ram_mb": round(master_600.nbytes / (1024 * 1024), 2),
    "elapsed_sec": round(e_t - s_t, 4),
    "finite": bool(np.all(np.isfinite(master_600)))
}

# 4. Macro-durations: scrub_dead_air on 600s audio with 1500 words
words_600 = []
curr = 0.2
for i in range(1500):
    words_600.append({"t": round(curr, 3), "d": 0.25, "w": f"w{i}"})
    curr += 0.25 + 0.15 # 0.40s step
p_600 = os.path.join(tmpdir, "audio_600.wav")
audio_dummy = np.zeros(int(sr * 600.0), dtype=np.float32)
sf.write(p_600, audio_dummy, sr)
s_t = time.perf_counter()
_, adj_600, scrubbed_dur = S.scrub_dead_air(p_600, words_600, max_pause=0.14, target_pause=0.06)
e_t = time.perf_counter()
results["scrub_600s"] = {
    "orig_words": len(words_600),
    "adj_words": len(adj_600),
    "scrubbed_dur": round(scrubbed_dur, 2),
    "elapsed_sec": round(e_t - s_t, 4)
}

import shutil
shutil.rmtree(tmpdir, ignore_errors=True)
print(json.dumps(results))
`;

  const res = runJson(testScript);

  // Micro-duration asserts
  assert.equal(res['master_voice_0.05s'].ok, true);
  assert.equal(res['master_voice_0.05s'].samples, 2205);
  assert.equal(res['master_voice_0.05s'].finite, true);

  assert.equal(res['master_voice_0.1s'].ok, true);
  assert.equal(res['master_voice_0.1s'].samples, 4410);
  assert.equal(res['master_voice_0.1s'].finite, true);

  assert.equal(res['mix_audio_master_0.1s'].ok, true);
  assert.equal(res['mix_audio_master_0.1s'].samples, 4410);
  assert.equal(res['mix_audio_master_0.1s'].finite, true);

  // Macro-duration asserts
  assert.equal(res.compose_600s.samples, 600 * 44100);
  assert.equal(res.compose_600s.shape[1], 2); // stereo
  assert.ok(res.compose_600s.ram_mb < 250, '600s audio RAM footprint must be <= 250MB');
  assert.ok(res.compose_600s.elapsed_sec < 2.0, '600s audio compositing must execute under 2 seconds');

  assert.equal(res.scrub_600s.adj_words, 1500);
  assert.ok(res.scrub_600s.scrubbed_dur < 600.0);
  assert.ok(res.scrub_600s.elapsed_sec < 5.0, 'Scrubbing 1500 words must complete under 5 seconds');
});

// =============================================================================
// Task 2: Silence Drop Boundaries (Climax at 0, Last Scene, Missing, Out-of-Bounds)
// =============================================================================
test('Adversarial 2: Silence Drop Boundaries (Scene 0, Last Scene, Missing, Out-of-Bounds)', async (t) => {
  const testScript = `
import studio as S, tempfile, os, json, numpy as np, soundfile as sf

tmpdir = tempfile.mkdtemp()
sr = 44100
dur = 4.0
sig = np.ones(int(sr * dur), dtype=np.float32)
p_wav = os.path.join(tmpdir, "test_tone.wav")
sf.write(p_wav, sig, sr)

results = {}

# 1. Climax at scene 0
scenes_0 = [{"say": "Immediate punchline", "climax": True}, {"say": "Followup"}]
plan_0 = [{"dur": 2.0}, {"dur": 2.0}]
t_0, idx_0 = S.detect_climax_time(scenes_0, plan_0)
res_drop_0 = S.inject_silence_drop({"dialogue": p_wav}, climax_time=t_0, drop_dur=0.15)
data_0, _ = sf.read(res_drop_0["dialogue"])
results["climax_scene_0"] = {
    "t_climax": t_0,
    "idx": idx_0,
    "zeros_muted": int(len(data_0) - np.count_nonzero(data_0)),
    "no_crash": True
}

# 2. Climax at last scene
scenes_last = [{"say": "Setup"}, {"say": "Punchline at end", "climax": True}]
plan_last = [{"dur": 2.0}, {"dur": 2.0}]
t_last, idx_last = S.detect_climax_time(scenes_last, plan_last)
res_drop_last = S.inject_silence_drop({"dialogue": p_wav}, climax_time=t_last, drop_dur=0.15)
data_last, _ = sf.read(res_drop_last["dialogue"])
results["climax_scene_last"] = {
    "t_climax": t_last,
    "idx": idx_last,
    "zeros_muted": int(len(data_last) - np.count_nonzero(data_last)),
    "expected_muted": int(0.15 * sr)
}

# 3. Missing climax fallback on 4 scenes (penultimate), 2 scenes, 1 scene, 0 scenes
t_4, idx_4 = S.detect_climax_time([{"s": 1}, {"s": 2}, {"s": 3}, {"s": 4}], [{"dur": 1}, {"dur": 1}, {"dur": 1}, {"dur": 1}])
t_2, idx_2 = S.detect_climax_time([{"s": 1}, {"s": 2}], [{"dur": 1}, {"dur": 1}])
t_1, idx_1 = S.detect_climax_time([{"s": 1}], [{"dur": 1}])
t_empty, idx_empty = S.detect_climax_time([], [])
results["missing_climax_fallbacks"] = {
    "idx_4": idx_4, "t_4": t_4,
    "idx_2": idx_2, "t_2": t_2,
    "idx_1": idx_1, "t_1": t_1,
    "idx_empty": idx_empty, "t_empty": t_empty
}

# 4. Out-of-bounds timestamps: climax < drop_dur (e.g. 0.05s) and climax > dur (e.g. 999.0s)
res_short = S.inject_silence_drop({"dialogue": p_wav}, climax_time=0.05, drop_dur=0.15)
data_short, _ = sf.read(res_short["dialogue"])

res_past = S.inject_silence_drop({"dialogue": p_wav}, climax_time=999.0, drop_dur=0.15)
data_past, _ = sf.read(res_past["dialogue"])

results["out_of_bounds"] = {
    "short_muted_samples": int(len(data_short) - np.count_nonzero(data_short)),
    "short_expected_samples": int(0.05 * sr),
    "past_muted_samples": int(len(data_past) - np.count_nonzero(data_past))
}

import shutil
shutil.rmtree(tmpdir, ignore_errors=True)
print(json.dumps(results))
`;

  const res = runJson(testScript);

  // Climax at Scene 0
  assert.equal(res.climax_scene_0.t_climax, 0.0);
  assert.equal(res.climax_scene_0.idx, 0);
  assert.equal(res.climax_scene_0.zeros_muted, 0, 'Climax at t=0 must not mute audio before start');

  // Climax at Last Scene
  assert.equal(res.climax_scene_last.t_climax, 2.0);
  assert.equal(res.climax_scene_last.idx, 1);
  assert.equal(res.climax_scene_last.zeros_muted, res.climax_scene_last.expected_muted);

  // Missing Climax Fallbacks
  assert.equal(res.missing_climax_fallbacks.idx_4, 2, 'Fallback for 4 scenes must be penultimate scene (index 2)');
  assert.equal(res.missing_climax_fallbacks.idx_2, 1, 'Fallback for 2 scenes must be scene index 1');
  assert.equal(res.missing_climax_fallbacks.idx_1, 0, 'Fallback for 1 scene must be scene index 0');
  assert.equal(res.missing_climax_fallbacks.idx_empty, 0, 'Fallback for empty scenes must be 0');

  // Out of bounds
  assert.equal(res.out_of_bounds.short_muted_samples, res.out_of_bounds.short_expected_samples);
  assert.equal(res.out_of_bounds.past_muted_samples, 0, 'Climax past audio length must not mute anything');
});

// =============================================================================
// Task 3: Dead-Air Scrubber with Rapid Stutter Speech and Dense Dialogue
// =============================================================================
test('Adversarial 3: Dead-Air Scrubber with Rapid Stutter & Dense Dialogue', async (t) => {
  const testScript = `
import studio as S, tempfile, os, json, numpy as np, soundfile as sf

tmpdir = tempfile.mkdtemp()
sr = 44100

def make_bursts(words, total_dur):
    audio = np.zeros(int(sr * total_dur), dtype=np.float32)
    for w in words:
        s = int(w['t'] * sr)
        e = int((w['t'] + w['d']) * sr)
        if e > s and s < len(audio):
            t = np.arange(min(len(audio), e) - s) / sr
            audio[s:min(len(audio), e)] = 0.5 * np.sin(2 * np.pi * 440 * t)
    p = os.path.join(tmpdir, f"b_{len(words)}_{int(total_dur*1000)}.wav")
    sf.write(p, audio, sr)
    return p

results = {}

# 1. Rapid stutter speech: 50 syllables, gaps = 0.04s (<= 0.14s) -> ZERO gaps cut
stutter_words = []
curr = 0.05
for i in range(50):
    stutter_words.append({"t": round(curr, 4), "d": 0.04, "w": f"st{i}"})
    curr += 0.04 + 0.04
p_stutter = make_bursts(stutter_words, curr + 0.05)
_, adj_stutter, dur_stutter = S.scrub_dead_air(p_stutter, stutter_words, max_pause=0.14, target_pause=0.06)
results["stutter"] = {
    "orig_words": len(stutter_words),
    "adj_words": len(adj_stutter),
    "orig_dur": round(curr + 0.05, 3),
    "scrubbed_dur": round(dur_stutter, 3),
    "dur_preserved": abs(dur_stutter - (curr + 0.05)) < 0.01
}

# 2. Dense dialogue with gaps = 0.25s (> 0.14s) -> All 49 inter-word gaps scrubbed to 0.06s
dense_words = []
curr = 0.05
for i in range(50):
    dense_words.append({"t": round(curr, 4), "d": 0.10, "w": f"w{i}"})
    curr += 0.10 + 0.25
p_dense = make_bursts(dense_words, curr + 0.05)
_, adj_dense, dur_dense = S.scrub_dead_air(p_dense, dense_words, max_pause=0.14, target_pause=0.06)
results["dense"] = {
    "orig_dur": round(curr + 0.05, 3),
    "scrubbed_dur": round(dur_dense, 3),
    "gap_reduction": round((curr + 0.05) - dur_dense, 3)
}

# 3. Exact threshold boundary: 0.139s vs 0.141s
b_words = [
    {"t": 0.05, "d": 0.10, "w": "first"},
    {"t": 0.05 + 0.10 + 0.139, "d": 0.10, "w": "second"},
    {"t": 0.05 + 0.10 + 0.139 + 0.10 + 0.141, "d": 0.10, "w": "third"}
]
p_bound = make_bursts(b_words, 1.2)
_, adj_bound, dur_bound = S.scrub_dead_air(p_bound, b_words, max_pause=0.14, target_pause=0.06)
gap_1_2 = adj_bound[1]["t"] - (adj_bound[0]["t"] + adj_bound[0]["d"])
gap_2_3 = adj_bound[2]["t"] - (adj_bound[1]["t"] + adj_bound[1]["d"])
results["boundary"] = {
    "gap_1_2": round(gap_1_2, 4),
    "gap_2_3": round(gap_2_3, 4)
}

# 4. Overlapping speech (gap < 0) and empty words
p_ov = make_bursts([{"t": 0.1, "d": 0.5, "w": "a"}, {"t": 0.4, "d": 0.5, "w": "b"}], 1.2)
_, adj_ov, dur_ov = S.scrub_dead_air(p_ov, [{"t": 0.1, "d": 0.5, "w": "a"}, {"t": 0.4, "d": 0.5, "w": "b"}], max_pause=0.14, target_pause=0.06)
results["overlap"] = {
    "adj_words": len(adj_ov),
    "dur": round(dur_ov, 3)
}

import shutil
shutil.rmtree(tmpdir, ignore_errors=True)
print(json.dumps(results))
`;

  const res = runJson(testScript);

  // Stutter speech must preserve original duration without distortion
  assert.equal(res.stutter.adj_words, 50);
  assert.equal(res.stutter.dur_preserved, true, 'Rapid stutter speech with gaps <= 140ms must not be scrubbed');

  // Dense dialogue with gaps > 140ms must be scrubbed
  assert.ok(res.dense.gap_reduction > 9.0, 'Dense dialogue with 49 gaps must be reduced by > 9 seconds');

  // Threshold boundary verification
  assert.equal(res.boundary.gap_1_2, 0.139, 'Sub-threshold gap (0.139s) must be preserved exactly');
  assert.equal(res.boundary.gap_2_3, 0.06, 'Super-threshold gap (0.141s) must be scrubbed to 0.06s');

  // Overlap handling
  assert.equal(res.overlap.adj_words, 2);
});

// =============================================================================
// Task 4: Spring Bounce Math Stability across Extreme Intervals
// =============================================================================
test('Adversarial 4: Spring Bounce Math Stability across Extreme Intervals (dt in [-1, 0, 0.001, 10, 100])', async (t) => {
  const testScript = `
import studio as S, json

dt_values = [-100, -1, -0.001, 0, 0.0001, 0.001, 0.01, 0.05, 0.1, 0.2, 0.5, 1.0, 10, 100, 1000]
results = {str(dt): S.calculate_spring_bounce(dt) for dt in dt_values}

# Check pathological inputs
try:
    results["inf_exception"] = False
    S.calculate_spring_bounce(float("inf"))
except ValueError:
    results["inf_exception"] = True

import math
results["nan_is_nan"] = math.isnan(S.calculate_spring_bounce(float("nan")))

print(json.dumps(results))
`;

  const res = runJson(testScript);

  // Negative values must be clamped to exactly 1.0
  assert.equal(res['-100'], 1.0);
  assert.equal(res['-1'], 1.0);
  assert.equal(res['-0.001'], 1.0);

  // Exact dt=0 must be 1.15
  assert.equal(res['0'], 1.15);

  // Small intervals (smooth decay)
  assert.equal(res['0.0001'], 1.1498);
  assert.equal(res['0.001'], 1.1479);
  assert.equal(res['0.01'], 1.1273);

  // Undershoot and oscillation
  assert.ok(res['0.1'] < 1.0, 'Spring bounce must exhibit damped undershoot below 1.0 around dt=0.1');

  // Settled intervals (dt >= 0.5) must settle to exactly 1.0
  assert.equal(res['0.5'], 1.0);
  assert.equal(res['1.0'], 1.0);
  assert.equal(res['10'], 1.0);
  assert.equal(res['100'], 1.0);
  assert.equal(res['1000'], 1.0);

  // Boundary exceptions
  assert.equal(res.inf_exception, true, 'math.cos(inf) safely raises ValueError');
  assert.equal(res.nan_is_nan, true, 'NaN safely produces NaN without unhandled crash');
});

// =============================================================================
// Task 5: Safe Zone Clamping with Off-Screen Elements (y in [-500, 0, 1000, 2000, 5000])
// =============================================================================
test('Adversarial 5: Safe Zone Clamping with Off-Screen Elements (y in [-500, 0, 1000, 2000, 5000])', async (t) => {
  const testScript = `
import studio as S, json

y_test = [-500, 0, 250, 500, 1000, 1500, 1560, 1620, 2000, 5000]
h_test = [0, 60, 110, 500]

clamped_table = {}
for h in h_test:
    clamped_table[str(h)] = {str(y): S.clamp_vertical_safe_zone(y, h) for y in y_test}

print(json.dumps(clamped_table))
`;

  const res = runJson(testScript);

  // For standard subtitle height h=60:
  // Safe bounds are safe_top=250, safe_bottom=1620.
  // max_y = 1620 - 60 = 1560.
  assert.equal(res['60']['-500'], 250, 'Extreme negative y=-500 must clamp to safe_top (250)');
  assert.equal(res['60']['0'], 250, 'y=0 must clamp to safe_top (250)');
  assert.equal(res['60']['250'], 250, 'y=250 must remain at safe_top (250)');
  assert.equal(res['60']['1000'], 1000, 'y=1000 (valid range) must remain 1000');
  assert.equal(res['60']['1560'], 1560, 'y=1560 must remain at safe_bottom - h');
  assert.equal(res['60']['1620'], 1560, 'y=1620 must clamp to 1560 (safe_bottom - h)');
  assert.equal(res['60']['2000'], 1560, 'y=2000 must clamp to 1560');
  assert.equal(res['60']['5000'], 1560, 'y=5000 must clamp to 1560');

  // Verify that for all valid h <= 1370, top >= 250 and bottom <= 1620
  for (const h of [0, 60, 110, 500]) {
    for (const y of [-500, 0, 250, 500, 1000, 1500, 1560, 1620, 2000, 5000]) {
      const clamped = res[String(h)][String(y)];
      assert.ok(clamped >= 250, `Clamped y (${clamped}) must be >= safe_top (250) for h=${h}, y=${y}`);
      assert.ok(clamped + h <= 1620, `Clamped bottom (${clamped + h}) must be <= safe_bottom (1620) for h=${h}, y=${y}`);
    }
  }
});

// =============================================================================
// Task 6: NVENC Hardware Encoder Invocation and Fallback Behavior
// =============================================================================
test('Adversarial 6: NVENC Hardware Encoder Invocation, Fallback & 9:16 Render', async (t) => {
  const testScript = `
import studio as S, os, subprocess, tempfile, json

results = {}

# 1. Hardware probe on active system (GTX 1650)
S._DETECTED_ENCODER = None
os.environ.pop("STUDIO_ENCODER", None)
probe_flags = S.get_video_encoder(probe=True)
results["probe_flags"] = probe_flags
results["is_nvenc"] = (probe_flags[1] == "h264_nvenc")

# 2. Forced CPU fallback
os.environ["STUDIO_ENCODER"] = "cpu"
cpu_flags = S.get_video_encoder(probe=True)
results["cpu_flags"] = cpu_flags
results["is_cpu_fallback"] = (cpu_flags[1] == "libx264")

# 3. Forced NVENC override
os.environ["STUDIO_ENCODER"] = "nvenc"
nvenc_flags = S.get_video_encoder(probe=True)
results["forced_nvenc_flags"] = nvenc_flags

# 4. Unknown encoder environment variable falls through safely
os.environ["STUDIO_ENCODER"] = "unknown_gpu_accelerator"
S._DETECTED_ENCODER = None
fallback_probe = S.get_video_encoder(probe=True)
results["unknown_env_codec"] = fallback_probe[1]

# 5. Live FFmpeg vertical 9:16 (1080x1920) encode using probe encoder
os.environ.pop("STUDIO_ENCODER", None)
S._DETECTED_ENCODER = None
enc_flags = S.get_video_encoder(probe=True)

tmpdir = tempfile.mkdtemp()
out_mp4 = os.path.join(tmpdir, "adv_render_9_16.mp4")
cmd = [
    "ffmpeg", "-y", "-loglevel", "error",
    "-f", "lavfi", "-i", "testsrc=size=1080x1920:rate=30",
    "-t", "0.5",
    *enc_flags,
    out_mp4
]
res = subprocess.run(cmd, capture_output=True, text=True)
results["live_encode_rc"] = res.returncode
results["file_exists"] = os.path.exists(out_mp4)
results["file_size"] = os.path.getsize(out_mp4) if os.path.exists(out_mp4) else 0

if results["file_exists"]:
    probe_cmd = ["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=codec_name,width,height", "-of", "json", out_mp4]
    p_res = subprocess.run(probe_cmd, capture_output=True, text=True)
    probe_info = json.loads(p_res.stdout)
    results["probe_stream"] = probe_info.get("streams", [{}])[0]

import shutil
shutil.rmtree(tmpdir, ignore_errors=True)
print(json.dumps(results))
`;

  const res = runJson(testScript);

  // Hardware probe asserts
  assert.equal(res.is_nvenc, true, 'Hardware auto-probe must detect h264_nvenc on NVIDIA GTX 1650');
  assert.deepEqual(res.probe_flags, ['-c:v', 'h264_nvenc', '-preset', 'p5', '-cq', '21', '-pix_fmt', 'yuv420p']);

  // CPU fallback asserts
  assert.equal(res.is_cpu_fallback, true, 'STUDIO_ENCODER=cpu must activate libx264 fallback');
  assert.deepEqual(res.cpu_flags, ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p']);

  // Forced NVENC asserts
  assert.equal(res.forced_nvenc_flags[1], 'h264_nvenc');

  // Unknown env variable fallthrough
  assert.equal(res.unknown_env_codec, 'h264_nvenc', 'Unknown STUDIO_ENCODER must fall back to hardware probe');

  // Live 9:16 vertical render asserts
  assert.equal(res.live_encode_rc, 0, 'Vertical 9:16 NVENC render must succeed with exit code 0');
  assert.equal(res.file_exists, true, 'Rendered vertical MP4 must exist');
  assert.ok(res.file_size > 5000, `Rendered MP4 file size must be non-trivial (${res.file_size} bytes)`);
  assert.equal(res.probe_stream.codec_name, 'h264');
  assert.equal(res.probe_stream.width, 1080);
  assert.equal(res.probe_stream.height, 1920);
});
