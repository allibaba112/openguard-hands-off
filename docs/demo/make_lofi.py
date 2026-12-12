#!/usr/bin/env python3
"""Original lo-fi background track for the Hands Off demo video, synthesised from scratch with numpy.

No samples, loops or third-party audio are used, so there is no licence to check: OpenGuard Labs owns it.
Output: hands-off-lofi.wav (44.1 kHz stereo, ~3:10), quiet enough to sit under a voice-over.
Usage: python3 make_lofi.py [out.wav] [seconds]
"""
import sys, wave
import numpy as np

SR = 44100
BPM = 74
BEAT = 60.0 / BPM
BAR = 4 * BEAT
OUT = sys.argv[1] if len(sys.argv) > 1 else "hands-off-lofi.wav"
SECONDS = float(sys.argv[2]) if len(sys.argv) > 2 else 190.0
rng = np.random.default_rng(1207)  # fixed seed: the same track every time

def midi(n):
    return 440.0 * 2 ** ((n - 69) / 12)

# ii-V-I-vi-ish loop in F major with sevenths and ninths: Gm9, C9sus, Fmaj9, Dm9
CHORDS = [
    [43, 58, 62, 65, 69],
    [48, 58, 62, 65, 67],
    [41, 57, 60, 64, 67],
    [38, 57, 60, 64, 65],
]
MELODY = [  # (bar offset in beats, midi, beats) - a sparse, lazy top line
    (0.5, 74, 1.0), (2.0, 72, 0.5), (2.5, 69, 1.5),
    (4.75, 72, 0.75), (5.5, 70, 1.0), (7.0, 67, 1.0),
    (8.5, 69, 1.5), (10.25, 72, 0.5), (10.75, 76, 1.25),
    (12.5, 74, 1.0), (13.75, 72, 0.75), (14.5, 69, 1.5),
]

n = int(SECONDS * SR)
L = np.zeros(n)
R = np.zeros(n)

def add(buf, start, sig):
    i = int(start * SR)
    if i >= n:
        return
    j = min(n, i + len(sig))
    buf[i:j] += sig[: j - i]

def epiano(f, dur, vel=0.18):
    t = np.arange(int(dur * SR)) / SR
    env = np.exp(-t * 2.2) * (1 - np.exp(-t * 300))
    trem = 1 + 0.08 * np.sin(2 * np.pi * 4.5 * t)
    detune = 1 + 0.0015 * np.sin(2 * np.pi * 0.3 * t)  # tape wobble
    s = np.sin(2 * np.pi * f * detune * t) + 0.35 * np.sin(2 * np.pi * 2 * f * t) * np.exp(-t * 4) + 0.12 * np.sin(2 * np.pi * 3 * f * t) * np.exp(-t * 7)
    return vel * s * env * trem

def bass(f, dur, vel=0.32):
    t = np.arange(int(dur * SR)) / SR
    env = np.exp(-t * 1.5) * (1 - np.exp(-t * 200))
    return vel * (np.sin(2 * np.pi * f * t) + 0.2 * np.sin(2 * np.pi * 2 * f * t)) * env

def kick():
    t = np.arange(int(0.35 * SR)) / SR
    f = 50 + 70 * np.exp(-t * 30)
    return 0.55 * np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 9)

def snare():
    t = np.arange(int(0.25 * SR)) / SR
    noise = rng.standard_normal(len(t))
    noise = np.convolve(noise, np.ones(6) / 6, mode="same")  # soften
    return 0.16 * noise * np.exp(-t * 18) + 0.08 * np.sin(2 * np.pi * 190 * t) * np.exp(-t * 25)

def hat(v=0.05):
    t = np.arange(int(0.06 * SR)) / SR
    noise = rng.standard_normal(len(t))
    noise = noise - np.convolve(noise, np.ones(3) / 3, mode="same")  # crude high-pass
    return v * noise * np.exp(-t * 70)

K, S = kick(), snare()
SWING = 0.09 * BEAT
bars = int(SECONDS / BAR) + 1
for b in range(bars):
    t0 = b * BAR
    ch = CHORDS[b % 4]
    intro = b < 2
    outro = t0 > SECONDS - 2 * BAR
    # chord, slightly strummed, with a re-hit on beat 3.5
    for k, m in enumerate(ch[1:]):
        for hit, dur, v in ((0.0, BAR * 0.9, 0.16), (2.5 * BEAT, BEAT * 1.4, 0.08)):
            sig = epiano(midi(m), dur, v)
            pan = 0.35 + 0.3 * (k / 4)
            add(L, t0 + hit + k * 0.012, sig * (1 - pan))
            add(R, t0 + hit + k * 0.012, sig * pan)
    if not intro:
        for beat_pos, m in ((0, ch[0]), (2.5, ch[0] + 7), (3.25, ch[0] + 12)):
            sig = bass(midi(m), BEAT * 1.4)
            add(L, t0 + beat_pos * BEAT, sig)
            add(R, t0 + beat_pos * BEAT, sig)
    if not intro and not outro:
        for beat_pos in (0, 2.5):
            add(L, t0 + beat_pos * BEAT, K); add(R, t0 + beat_pos * BEAT, K)
        for beat_pos in (1, 3):
            add(L, t0 + beat_pos * BEAT + 0.01, S * 0.9); add(R, t0 + beat_pos * BEAT + 0.01, S)
        for e in range(8):
            off = e * BEAT / 2 + (SWING if e % 2 else 0)
            h = hat(0.045 if e % 2 else 0.06)
            add(L, t0 + off, h * 0.7); add(R, t0 + off, h)
    if b >= 4 and not outro and (b // 4) % 2 == 1:  # melody every other 4-bar phrase
        for off, m, d in MELODY:
            if off < 16 and (b % 4) == int(off // 4):
                sig = epiano(midi(m), d * BEAT + 0.6, 0.11)
                add(L, t0 + (off % 4) * BEAT, sig * 0.55); add(R, t0 + (off % 4) * BEAT, sig * 0.45)

# vinyl crackle and hiss
crackle = np.zeros(n)
pops = rng.integers(0, n, size=int(SECONDS * 7))
crackle[pops] = rng.uniform(-0.25, 0.25, size=len(pops))
crackle = np.convolve(crackle, np.exp(-np.arange(40) / 6), mode="same")
hiss = rng.standard_normal(n) * 0.004
L += crackle * 0.5 + hiss; R += crackle * 0.5 + hiss

def lowpass(x, cutoff=3800):  # one-pole, applied twice: warm, slightly dull "lo-fi" top end
    a = np.exp(-2 * np.pi * cutoff / SR)
    for _ in range(2):
        y = np.empty_like(x); acc = 0.0
        # vectorised IIR via lfilter-free trick would need scipy; a plain loop is fine for a few minutes of audio
        for i in range(len(x)):
            acc = (1 - a) * x[i] + a * acc
            y[i] = acc
        x = y
    return x

try:
    from scipy.signal import lfilter
    def lowpass(x, cutoff=3800):  # noqa: F811
        a = np.exp(-2 * np.pi * cutoff / SR)
        return lfilter([1 - a], [1, -a], lfilter([1 - a], [1, -a], x))
except ImportError:
    pass

L, R = lowpass(L), lowpass(R)
# fade in 3 s, fade out 6 s
fade_in = np.minimum(1, np.arange(n) / (3 * SR))
fade_out = np.minimum(1, (n - np.arange(n)) / (6 * SR))
env = fade_in * fade_out
L *= env; R *= env
peak = max(np.abs(L).max(), np.abs(R).max())
gain = 0.5 / peak  # peak at -6 dBFS; ffmpeg ducks it further under the voice
pcm = (np.stack([L, R], axis=1) * gain * 32767).astype("<i2")
with wave.open(OUT, "wb") as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
print("wrote", OUT, round(SECONDS, 1), "s")
