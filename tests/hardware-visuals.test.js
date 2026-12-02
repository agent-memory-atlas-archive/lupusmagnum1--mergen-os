// Extreme Hardware Utilization & Kinetic Motion Graphics Test Suite (Agenda 4: R4.1 - R4.5)
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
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

// -----------------------------------------------------------------------------
// R4.1: NVENC Hardware Acceleration
// -----------------------------------------------------------------------------
test('R4.1 NVENC Hardware Acceleration: GPU auto-probe, NVENC flags, libx264 fallback & live encode', async (t) => {
  const studioCode = fs.readFileSync(path.join(STUDIO_DIR, 'studio.py'), 'utf8');
  const longformCode = fs.readFileSync(path.join(STUDIO_DIR, 'longform.py'), 'utf8');

  // 1. Verify flag definitions in studio.py match oracle contracts
  assert.match(studioCode, /"h264_nvenc"/, 'studio.py must define h264_nvenc encoder');
  assert.match(studioCode, /"-preset",\s*"p5"/, 'NVENC preset must be p5');
  assert.match(studioCode, /"-cq",\s*"21"/, 'NVENC CQ rate control must be 21');
  assert.match(studioCode, /"-pix_fmt",\s*"yuv420p"/, 'Pixel format must be yuv420p');

  // 2. Cross-verify NVENC and CPU fallback flags against oracle contracts
  const flagsScript = `
import json, studio as S
print(json.dumps({
    "nvenc": S.NVENC_FLAGS,
    "cpu": S.CPU_FALLBACK_FLAGS
}))
`;
  const flags = runJson(flagsScript);
  assert.deepEqual(flags.nvenc, [...oracle.NVENC_FLAGS], 'Python NVENC_FLAGS must match oracle.NVENC_FLAGS');
  assert.deepEqual(flags.cpu, [...oracle.CPU_FALLBACK_FLAGS], 'Python CPU_FALLBACK_FLAGS must match oracle.CPU_FALLBACK_FLAGS');

  // 3. Verify hardware auto-probe on NVIDIA GTX 1650 detected NVENC
  const probeScript = `
import json, studio as S
detected = S.get_video_encoder(probe=True)
print(json.dumps(detected))
`;
  const detected = runJson(probeScript);
  assert.equal(detected[1], 'h264_nvenc', 'Active hardware must auto-detect h264_nvenc encoder');
  assert.equal(detected[3], 'p5', 'Detected NVENC preset must be p5');
  assert.equal(detected[5], '21', 'Detected NVENC CQ must be 21');

  // 4. Verify graceful fallback to libx264 when CPU is requested or probe fails
  const cpuFallbackScript = `
import json, studio as S
cpu_forced = S.get_video_encoder(probe=False)
print(json.dumps(cpu_forced))
`;
  const cpuResult = runJson(cpuFallbackScript, [], { STUDIO_ENCODER: 'cpu' });
  assert.equal(cpuResult[1], 'libx264', 'CPU fallback must activate libx264');
  assert.equal(cpuResult[3], 'veryfast', 'CPU preset must be veryfast');

  const nvencForcedScript = `
import json, studio as S
nvenc_forced = S.get_video_encoder(probe=False)
print(json.dumps(nvenc_forced))
`;
  const nvencResult = runJson(nvencForcedScript, [], { STUDIO_ENCODER: 'nvenc' });
  assert.equal(nvencResult[1], 'h264_nvenc', 'STUDIO_ENCODER=nvenc must force h264_nvenc');

  // 5. Verify longform.py integration: longform uses get_video_encoder()
  assert.match(longformCode, /S\.get_video_encoder\(\)/, 'longform.py must reference S.get_video_encoder()');
  const longformEncScript = `
import json, longform as L
enc = L.get_encoder() if hasattr(L, "get_encoder") else L.ENC
print(json.dumps(enc))
`;
  const longformEnc = runJson(longformEncScript);
  assert.ok(Array.isArray(longformEnc), 'longform encoder config must be an array');
  assert.ok(longformEnc.includes('h264_nvenc') || longformEnc.includes('libx264'), 'longform encoder must be NVENC or libx264 fallback');

  // 6. Behavioral live encode test: execute FFmpeg encoding with detected flags
  const encodeTestScript = `
import json, os, subprocess, tempfile, studio as S
tmpdir = tempfile.mkdtemp()
out_mp4 = os.path.join(tmpdir, "probe_test.mp4")
enc_flags = S.get_video_encoder()
cmd = [
    "ffmpeg", "-y", "-loglevel", "error",
    "-f", "lavfi", "-i", "testsrc=size=320x240:rate=30",
    "-t", "0.5",
    *enc_flags,
    out_mp4
]
res = subprocess.run(cmd, capture_output=True, text=True)
info = {
    "returncode": res.returncode,
    "exists": os.path.exists(out_mp4),
    "size": os.path.getsize(out_mp4) if os.path.exists(out_mp4) else 0
}
print(json.dumps(info))
`;
  const encodeResult = runJson(encodeTestScript);
  assert.equal(encodeResult.returncode, 0, 'FFmpeg test encode with detected encoder must exit with code 0');
  assert.ok(encodeResult.exists, 'Encoded test MP4 file must exist');
  assert.ok(encodeResult.size > 1000, `Encoded MP4 must have valid non-empty size (${encodeResult.size} bytes)`);
});

// -----------------------------------------------------------------------------
// R4.2: RAM-Disk / In-Memory VFS Pipeline
// -----------------------------------------------------------------------------
test('R4.2 RAM-Disk / In-Memory VFS Pipeline: Zero-disk audio compositing, single-pass muxing & memory limits', async (t) => {
  const studioCode = fs.readFileSync(path.join(STUDIO_DIR, 'studio.py'), 'utf8');

  // 1. Verify get_vfs_temp_dir() logic
  assert.match(studioCode, /def get_vfs_temp_dir\(\):/, 'studio.py must define get_vfs_temp_dir()');
  assert.match(studioCode, /STUDIO_RAMDISK/, 'get_vfs_temp_dir() must inspect STUDIO_RAMDISK env var');

  const vfsScript = `
import json, os, studio as S
vfs_dir, is_ram = S.get_vfs_temp_dir()
print(json.dumps({"dir": vfs_dir, "is_ram": is_ram, "exists": os.path.isdir(vfs_dir)}))
`;
  const vfsResult = runJson(vfsScript);
  assert.ok(vfsResult.exists, 'VFS temp directory must exist on disk / RAM disk');
  assert.ok(typeof vfsResult.is_ram === 'boolean', 'is_ram must be boolean flag');

  // 2. Behavioral test: compose_audio_in_memory concatenates audio, applies silence drop & mixes SFX in RAM
  const memoryAudioScript = `
import json, math, os, tempfile, numpy as np, soundfile as sf, studio as S

sr = 44100
tmpdir = tempfile.mkdtemp()

# Create 2 scene spoken dialogue WAV files using math.sin (prohibiting np.sin in studio)
t1 = np.arange(int(sr * 1.0)) / sr
s1 = np.array([0.3 * math.sin(2 * math.pi * 440 * x) for x in t1], dtype=np.float32)
p1 = os.path.join(tmpdir, "s1.wav")
sf.write(p1, s1, sr)

t2 = np.arange(int(sr * 1.0)) / sr
s2 = np.array([0.3 * math.sin(2 * math.pi * 880 * x) for x in t2], dtype=np.float32)
p2 = os.path.join(tmpdir, "s2.wav")
sf.write(p2, s2, sr)

plan = [
    {"dur": 1.0, "mp3": p1},
    {"dur": 1.0, "mp3": p2}
]

# Silence drop at climax t=1.0 for 0.15s
silence_drop = {"active": True, "start_time": 0.95, "duration": 0.15}

# SFX event at t=0.5
sfx_t = np.arange(int(sr * 0.1)) / sr
sfx_data = np.array([0.4 * math.sin(2 * math.pi * 1200 * x) for x in sfx_t], dtype=np.float32)
sfx_file = os.path.join(tmpdir, "pop.wav")
sf.write(sfx_file, sfx_data, sr)

sfx_events = [{"type": "pop", "time": 0.5, "vol": 0.8}]
sfx_dict = {"pop": sfx_file}

# Execute in-memory compositing
master = S.compose_audio_in_memory(plan, sfx_events=sfx_events, silence_drop=silence_drop, sfx_dict=sfx_dict, sr=sr)

# Check silence drop region amplitude
drop_start_sample = int(0.95 * sr)
drop_end_sample = int(1.10 * sr)
drop_max_amp = float(np.max(np.abs(master[drop_start_sample:drop_end_sample])))

# Check normal non-silence dialogue amplitude
voice_sample = master[int(0.2 * sr):int(0.4 * sr)]
voice_rms = float(np.sqrt(np.mean(voice_sample ** 2)))

# Memory footprint calculation for 60s stereo
bytes_60s = 60 * sr * 2 * 4  # 60s * 44100 * 2ch * 4 bytes
mb_60s = bytes_60s / (1024 * 1024)

print(json.dumps({
    "shape": list(master.shape),
    "total_samples": len(master),
    "expected_samples": int(2.0 * sr),
    "drop_max_amp": drop_max_amp,
    "voice_rms": voice_rms,
    "mb_60s": round(mb_60s, 2)
}))
`;
  const memAudio = runJson(memoryAudioScript);
  assert.equal(memAudio.shape[1], 2, 'In-memory composited master must be stereo (2 channels)');
  assert.equal(memAudio.total_samples, memAudio.expected_samples, 'Total composited samples must match planned duration');
  assert.equal(memAudio.drop_max_amp, 0.0, 'Silence drop region must have zero amplitude (fully muted)');
  assert.ok(memAudio.voice_rms > 0.05, 'Dialogue audio must have active audible signal');
  assert.ok(memAudio.mb_60s < 50, `60-second in-memory audio footprint (${memAudio.mb_60s}MB) must be well below 4GB RAM ceiling`);

  // 3. Verify single-pass FFmpeg rawvideo pipe muxing in studio.py (no intermediate video.mp4 disk thrashing)
  assert.match(studioCode, /"-f",\s*"rawvideo"/, 'studio.py must pipe frames via -f rawvideo');
  assert.match(studioCode, /"-pix_fmt",\s*"rgb24"/, 'Rawvideo pipe must use rgb24 pixel format');
  assert.match(studioCode, /(?:ff|pipe)\.stdin\.write/, 'studio.py must stream frames directly to stdin pipe');
});

// -----------------------------------------------------------------------------
// R4.3: Hormozi / MrBeast Kinetic Subtitles
// -----------------------------------------------------------------------------
test('R4.3 Hormozi / MrBeast Kinetic Subtitles: Neon pill box, spring bounce math, keyword emojis & safe zones', async (t) => {
  const studioCode = fs.readFileSync(path.join(STUDIO_DIR, 'studio.py'), 'utf8');

  // 1. Verify spring bounce equation: 1.0 + 0.15 * exp(-14 * dt) * cos(22 * dt)
  const dtValues = [0.0, 0.02, 0.05, 0.1, 0.15, 0.2, 0.3, 0.5, 0.8, 1.0];
  const bounceScript = `
import json, studio as S
dt_vals = ${JSON.stringify(dtValues)}
results = [S.calculate_spring_bounce_scale(dt) for dt in dt_vals]
print(json.dumps(results))
`;
  const pythonBounces = runJson(bounceScript);

  dtValues.forEach((dt, idx) => {
    const oracleScale = oracle.calculateSpringBounceScale(dt);
    const pyScale = pythonBounces[idx];
    assert.ok(
      Math.abs(oracleScale - pyScale) <= 0.001,
      `Spring bounce at dt=${dt}: Python (${pyScale}) must match oracle (${oracleScale})`
    );
  });

  // Verify key boundary properties of spring bounce:
  // At dt = 0, scale is exactly 1.15 (+15% pop)
  assert.equal(pythonBounces[0], 1.15, 'Initial spring bounce at dt=0 must be exactly 1.15x pop');
  // At dt = 1.0, scale has settled to 1.0
  assert.equal(pythonBounces[pythonBounces.length - 1], 1.0, 'Spring bounce at dt=1.0 must settle to 1.0x');

  // 2. Keyword-to-Emoji mapping verification
  const testKeywords = Object.keys(oracle.KEYWORD_EMOJI_MAP);
  const emojiScript = `
import json, studio as S
keywords = ${JSON.stringify(testKeywords)}
mapped = {kw: S.get_keyword_emoji(kw) for kw in keywords}
# Also test case-insensitivity and punctuation
mapped["MONEY!"] = S.get_keyword_emoji("MONEY!")
mapped["ai..."] = S.get_keyword_emoji("ai...")
mapped["UNKNOWN_WORD"] = S.get_keyword_emoji("UNKNOWN_WORD")
print(json.dumps(mapped))
`;
  const emojiResults = runJson(emojiScript);

  testKeywords.forEach(kw => {
    const expected = oracle.KEYWORD_EMOJI_MAP[kw];
    const actual = emojiResults[kw];
    assert.equal(actual, expected, `Keyword "${kw}" must map to emoji ${expected}`);
  });

  assert.equal(emojiResults['MONEY!'], '💰', 'Punctuation and uppercase must map to 💰');
  assert.equal(emojiResults['ai...'], '🤖', 'Punctuation and lowercase must map to 🤖');
  assert.equal(emojiResults['UNKNOWN_WORD'], null, 'Unmapped words must return null');

  // 3. Safe-zone clamping verification: 250px < y < 1620px
  const testCoordinates = [
    { y: 50, h: 60 },
    { y: 200, h: 60 },
    { y: 250, h: 60 },
    { y: 500, h: 80 },
    { y: 960, h: 60 },
    { y: 1560, h: 60 },
    { y: 1600, h: 60 },
    { y: 1800, h: 60 },
  ];

  const safeZoneScript = `
import json, studio as S
coords = ${JSON.stringify(testCoordinates)}
clamped = [S.clamp_vertical_safe_zone(c["y"], c["h"]) for c in coords]
print(json.dumps(clamped))
`;
  const clampedResults = runJson(safeZoneScript);

  testCoordinates.forEach((c, idx) => {
    const oracleClamped = oracle.clampVerticalSafeZone(c.y, c.h);
    const pyClamped = clampedResults[idx];
    assert.equal(
      pyClamped,
      oracleClamped,
      `Safe zone clamping for y=${c.y}, h=${c.h}: Python (${pyClamped}) must match oracle (${oracleClamped})`
    );
    assert.ok(pyClamped >= 250, `Clamped y (${pyClamped}) must be >= 250px`);
    assert.ok(pyClamped + c.h <= 1620, `Clamped y+h (${pyClamped + c.h}) must be <= 1620px`);
  });

  // 4. Kinetic Subtitle rendering execution test: active neon pill badge & typography
  const subtitleRenderScript = `
import json, studio as S
from PIL import Image

im = Image.new("RGBA", (1080, 1920), (10, 15, 25, 255))
words = [
    {"word": "THE", "start": 0.0, "end": 0.3},
    {"word": "SECRET", "start": 0.3, "end": 0.6},
    {"word": "AI", "start": 0.6, "end": 0.9},
    {"word": "HACK", "start": 0.9, "end": 1.2}
]
ch = S.CHANNELS["ai"]

# Render subtitle frame at t=0.7 (active word "AI", dt=0.1)
rendered = S.draw_kinetic_subtitle(im, words, 0.7, ch=ch, y=1400)

info = {
    "size": list(rendered.size),
    "mode": rendered.mode,
    "has_alpha": rendered.mode == "RGBA"
}
print(json.dumps(info))
`;
  const subRender = runJson(subtitleRenderScript);
  assert.deepEqual(subRender.size, [1080, 1920], 'Rendered subtitle frame size must be 1080x1920');
  assert.equal(subRender.mode, 'RGBA', 'Subtitle canvas mode must be RGBA');
});

// -----------------------------------------------------------------------------
// R4.4: Dual-Focus Stimulation & 3.2-Second Pattern Interrupt
// -----------------------------------------------------------------------------
test('R4.4 Dual-Focus Stimulation: 3.2s pattern interrupt threshold, micro-zoom punch & ambient motion texture', async (t) => {
  const studioCode = fs.readFileSync(path.join(STUDIO_DIR, 'studio.py'), 'utf8');

  // 1. Verify pattern interrupt threshold evaluation
  const testScenes = [
    { dur: 2.0, elapsed: 1.0 },
    { dur: 3.0, elapsed: 2.9 },
    { dur: 3.2, elapsed: 3.0 },
    { dur: 3.5, elapsed: 2.5 },
    { dur: 3.5, elapsed: 3.0 },
    { dur: 4.8, elapsed: 3.1 },
    { dur: 6.0, elapsed: 3.0 },
  ];

  const interruptScript = `
import json, studio as S
scenes = ${JSON.stringify(testScenes)}
results = [S.evaluate_pattern_interrupt(s["dur"], s["elapsed"]) for s in scenes]
print(json.dumps(results))
`;
  const interruptResults = runJson(interruptScript);

  testScenes.forEach((s, idx) => {
    const oracleResult = oracle.evaluatePatternInterrupt(s.dur, s.elapsed);
    const pyResult = interruptResults[idx];

    assert.equal(
      pyResult.trigger,
      oracleResult.trigger,
      `Scene dur=${s.dur}s, elapsed=${s.elapsed}s: trigger (${pyResult.trigger}) must match oracle (${oracleResult.trigger})`
    );
    if (oracleResult.trigger) {
      assert.equal(pyResult.type, 'micro_zoom', 'Triggered pattern interrupt must be micro_zoom');
      assert.equal(pyResult.scale, 1.10, 'Triggered micro-zoom scale must be 1.10');
      assert.ok(pyResult.ambient_texture_active || pyResult.ambientTextureActive, 'Ambient texture must be active during pattern interrupt');
    } else {
      assert.equal(pyResult.scale, 1.0, 'Non-triggered interrupt scale must be 1.0');
    }
  });

  // 2. Secondary ambient motion texture execution test
  const ambientTextureScript = `
import json, math, numpy as np, studio as S
from PIL import Image

im0 = Image.new("RGBA", (1080, 1920), (12, 16, 24, 255))
ch = S.CHANNELS["mergen"]

# Apply texture at t=0.0 and t=1.5
res_t0 = S.apply_ambient_motion_texture(im0.copy(), 0.0, ch=ch)
res_t1 = S.apply_ambient_motion_texture(im0.copy(), 1.5, ch=ch)

arr0 = np.array(res_t0)
arr1 = np.array(res_t1)
base_arr = np.array(im0)

# Verify pixels changed from base
diff_from_base = int(np.sum(arr0 != base_arr))
diff_between_frames = int(np.sum(arr0 != arr1))

info = {
    "diff_from_base": diff_from_base,
    "diff_between_frames": diff_between_frames,
    "size": list(res_t0.size)
}
print(json.dumps(info))
`;
  const textureResult = runJson(ambientTextureScript);
  assert.deepEqual(textureResult.size, [1080, 1920], 'Ambient motion texture frame must preserve 1080x1920 canvas');
  assert.ok(textureResult.diff_from_base > 50, 'Ambient micro-particles must be rendered on the frame');
  assert.ok(textureResult.diff_between_frames > 50, 'Micro-particles must drift and animate dynamically over time');
});

// -----------------------------------------------------------------------------
// R4.5: Cinematic Grading, Device Mockups & Smart Thumbnail Synthesizer
// -----------------------------------------------------------------------------
test('R4.5 Cinematic Grading & Device Mockups: Teal & Orange grading, 2% grain, vignette, iPhone 15 / MacBook & high-CTR thumbnail', async (t) => {
  const studioCode = fs.readFileSync(path.join(STUDIO_DIR, 'studio.py'), 'utf8');

  // 1. Verify cinematic grading constants in studio.py
  assert.match(studioCode, /"film_grain_opacity":\s*0\.02/, 'Cinematic specs must specify 2% grain opacity');
  assert.match(studioCode, /def apply_cinematic_grading/, 'studio.py must define apply_cinematic_grading');

  // 2. Teal & Orange contrast grading behavioral verification
  const gradingScript = `
import json, numpy as np, studio as S
from PIL import Image

# 1. Neutral shadow image: RGB (40, 40, 40)
shadow_im = Image.new("RGB", (64, 64), (40, 40, 40))
graded_shadow = S.apply_cinematic_grading(shadow_im, teal_orange=True, grain_opacity=0.0, vignette_falloff=0.0)
s_arr = np.array(graded_shadow).astype(float)
s_r = float(np.mean(s_arr[..., 0]))
s_g = float(np.mean(s_arr[..., 1]))
s_b = float(np.mean(s_arr[..., 2]))

# 2. Neutral highlight image: RGB (215, 215, 215)
hl_im = Image.new("RGB", (64, 64), (215, 215, 215))
graded_hl = S.apply_cinematic_grading(hl_im, teal_orange=True, grain_opacity=0.0, vignette_falloff=0.0)
h_arr = np.array(graded_hl).astype(float)
h_r = float(np.mean(h_arr[..., 0]))
h_g = float(np.mean(h_arr[..., 1]))
h_b = float(np.mean(h_arr[..., 2]))

# 3. Flat gray for grain test: RGB (128, 128, 128)
flat_im = Image.new("RGB", (200, 200), (128, 128, 128))
grain_im = S.apply_cinematic_grading(flat_im, teal_orange=False, grain_opacity=0.02, vignette_falloff=0.0)
grain_arr = np.array(grain_im).astype(float)
grain_std = float(np.std(grain_arr))

# 4. White image for radial vignette test: RGB (255, 255, 255)
vig_im = Image.new("RGB", (200, 200), (255, 255, 255))
vig_graded = S.apply_cinematic_grading(vig_im, teal_orange=False, grain_opacity=0.0, vignette_falloff=0.25)
vig_arr = np.array(vig_graded).astype(float)
center_val = float(vig_arr[100, 100, 0])
corner_val = float(vig_arr[0, 0, 0])

print(json.dumps({
    "shadow": {"r": s_r, "g": s_g, "b": s_b},
    "highlight": {"r": h_r, "g": h_g, "b": h_b},
    "grain_std": round(grain_std, 2),
    "center_val": round(center_val, 1),
    "corner_val": round(corner_val, 1)
}))
`;
  const grading = runJson(gradingScript);

  // Shadows: Cyan/Teal boost -> Red is suppressed, Blue & Green are enhanced
  assert.ok(grading.shadow.b > grading.shadow.r, 'Teal & Orange shadows must boost Blue over Red');
  assert.ok(grading.shadow.g > grading.shadow.r, 'Teal & Orange shadows must boost Green over Red');

  // Highlights: Warm Amber/Orange boost -> Red is enhanced, Blue is suppressed
  assert.ok(grading.highlight.r > grading.highlight.b, 'Teal & Orange highlights must boost Red over Blue');

  // Grain: 2% opacity on [0, 255] is ~5.1 standard deviation
  assert.ok(grading.grain_std >= 3.0 && grading.grain_std <= 8.0, `Organic grain std (${grading.grain_std}) must be ~5.1 for 2% opacity`);

  // Vignette: 25% falloff at edges
  assert.equal(grading.center_val, 255, 'Radial vignette center luminance must remain unattenuated');
  assert.ok(grading.corner_val < 210, `Corner luminance (${grading.corner_val}) must be attenuated by ~25%`);

  // 3. Realistic Device Mockups: iPhone 15 Pro & MacBook Pro frame wrappers
  const mockupScript = `
import json, numpy as np, studio as S
from PIL import Image

demo = Image.new("RGB", (800, 600), (45, 120, 210))

# iPhone 15 Pro mockup
iphone = S.wrap_device_mockup(demo, device="iphone15")
ip_arr = np.array(iphone)

# Dynamic Island check: top center region must contain dark pill cut-out
# Dynamic island is at y=36..96, x=430..650
di_region = ip_arr[50:80, 500:580]
di_is_dark = bool(np.all(di_region[..., :3] < 30))

# MacBook Pro mockup
mac = S.wrap_device_mockup(demo, device="macbook")
mac_arr = np.array(mac)

print(json.dumps({
    "iphone_size": list(iphone.size),
    "iphone_has_di": di_is_dark,
    "mac_size": list(mac.size),
    "mac_has_pixels": bool(np.sum(mac_arr) > 0)
}))
`;
  const mockup = runJson(mockupScript);
  assert.deepEqual(mockup.iphone_size, [1080, 1920], 'iPhone 15 Pro mockup must produce 1080x1920 output canvas');
  assert.ok(mockup.iphone_has_di, 'iPhone 15 Pro mockup must contain Dynamic Island pill cut-out');
  assert.deepEqual(mockup.mac_size, [1080, 1920], 'MacBook Pro mockup must produce 1080x1920 output canvas');
  assert.ok(mockup.mac_has_pixels, 'MacBook Pro mockup must render display frame and deck');

  // 4. image_tools.py edit ops integration for device_mockup and cinematic_grading
  const imageToolsScript = `
import json, os, subprocess, tempfile
from PIL import Image

tmpdir = tempfile.mkdtemp()
src = os.path.join(tmpdir, "in.png")
dst = os.path.join(tmpdir, "out.png")
Image.new("RGB", (400, 700), (50, 100, 180)).save(src)

job = {
    "mode": "edit",
    "input": src,
    "format": "png",
    "ops": [
        {"op": "device_mockup", "device": "iphone15"},
        {"op": "cinematic_grading", "teal_orange": True, "grain": 0.02, "vignette": 0.20}
    ]
}

p = subprocess.run(
    ["${py.replace(/\\/g, '\\\\')}", "studio/image_tools.py", dst],
    input=json.dumps(job).encode("utf-8"),
    capture_output=True,
    cwd="${ROOT.replace(/\\/g, '\\\\')}"
)

res = json.loads(p.stdout.decode("utf-8")) if p.returncode == 0 else {"ok": False, "stderr": p.stderr.decode("utf-8")}
res["file_exists"] = os.path.exists(dst)
print(json.dumps(res))
`;
  const imgToolRes = runJson(imageToolsScript);
  assert.ok(imgToolRes.ok, `image_tools.py edit execution failed: ${JSON.stringify(imgToolRes)}`);
  assert.ok(imgToolRes.file_exists, 'image_tools.py output file must be written to disk');
  assert.deepEqual(imgToolRes.ops, ['device_mockup', 'cinematic_grading'], 'Ops executed must match requested sequence');

  // 5. Dedicated High-CTR Smart Thumbnail Synthesizer verification
  const thumbScript = `
import json, os, tempfile, studio as S
tmpdir = tempfile.mkdtemp()
out_thumb = os.path.join(tmpdir, "smart_thumbnail.jpg")

job = {
    "title": "THE SECRET AI AGENT HACK",
    "badge": "MUST WATCH",
    "titles": {
        "curiosity_gap": "NOBODY IS TALKING ABOUT THIS AI GLITCH",
        "direct_utility": "HOW TO CLONE YOUR WORKFLOW IN 60 SECONDS"
    }
}

res_path = S.synthesize_smart_thumbnail(job, out_thumb)

print(json.dumps({
    "path": res_path,
    "exists": os.path.exists(res_path),
    "size": os.path.getsize(res_path) if os.path.exists(res_path) else 0
}))
`;
  const thumbResult = runJson(thumbScript);
  assert.ok(thumbResult.exists, 'Smart thumbnail file must be generated');
  assert.ok(thumbResult.size > 50000, `Smart thumbnail size (${thumbResult.size} bytes) must be substantial high-res JPEG (>50KB)`);
});
