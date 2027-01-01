"""観客の音を作る。実行：python tools/sounds.py <録音のフォルダ> <出力先>　必要：numpy, scipy, ffmpeg
録音は Wikimedia Commons の公有・CC0 のもの（出どころは assets/README.md）。重ねて大勢にする"""
import sys, subprocess, numpy as np
from scipy.signal import butter, sosfilt, fftconvolve
src, out, R = sys.argv[1], sys.argv[2], 44100; rng = np.random.default_rng(5)
def load(f): return np.frombuffer(subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', f'{src}/{f}', '-map', 'a:0', '-ac', '1', '-ar', str(R), '-f', 'f32le', '-'], capture_output=True, check=True).stdout, 'f4').astype(float)
def cut(x, a, b, fi=.03, fo=.1): y = x[int(a * R):int(b * R)].copy(); n, m = int(fi * R), int(fo * R); y[:n] *= np.linspace(0, 1, n); y[-m:] *= np.linspace(1, 0, m) ** 2; return y
def pitch(x, k): return np.interp(np.arange(0, len(x) - 1, k), np.arange(len(x)), x)
def add(d, x, t, g=1.0): i = int(t * R); n = min(len(x), len(d) - i); d[i:i + n] += x[:n] * g
def band(x, lo, hi): return sosfilt(butter(2, [lo, hi], 'band', fs=R, output='sos'), x)
def unit(x): return x / (np.sqrt(np.mean(x ** 2)) + 1e-9)
L = int(1.3 * R); ir = rng.standard_normal(L) * np.exp(-np.arange(L) / R * 5.5); ir = band(ir, 200, 4500); ir /= np.sqrt(np.sum(ir ** 2))
def hall(x, w): return x + w * fftconvolve(x, ir)[:len(x)]
def save(name, x, peak=.9, rate=48):
    x = x / np.abs(x).max() * 1.5; x = np.tanh(x); x *= peak / np.abs(x).max()
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'f32le', '-ar', str(R), '-ac', '1', '-i', '-', '-ar', '32000', '-b:a', f'{rate}k', f'{out}/{name}.mp3'], input=x.astype('f4').tobytes(), check=True); print(name, round(len(x) / R, 2), 's')
hur, a1, a2, sa, ohh = [load(f) for f in ('hurray.ogg', 'app1.ogg', 'app2.ogg', 'sander.wav', 'ohh.ogg')]
woo = [unit(band(cut(hur, 6.35, 8.6), 250, 5000)), unit(band(cut(hur, 10.25, 11.25), 250, 5000))]; aah = [unit(band(cut(ohh, .15, 1.9), 180, 5000)), unit(band(cut(ohh, 2.85, 4.2), 180, 5000))]
clap = [unit(band(cut(x, a, b, .25, .8), 250, 9000)) for x, a, b in ((a1, 1.1, 9.5), (a2, 1.7, 8.6), (sa, .5, 5.8))]
# 歓声：声が先に沸き、拍手が追いかける
n = int(4.2 * R); v = np.zeros(n); c = np.zeros(n)
# 声は重ねすぎると雑音に戻る。一人ずつ聞き分けられる数にとどめる
for i, k in enumerate((1.0, 1.12, 1.26, 1.34, 1.5)): add(v, pitch(aah[i % 2], k), .04 * i, .75)
for k, at_, g in ((.84, .05, .8), (1.0, .22, 1.0), (.72, .38, .7), (1.16, .62, .6), (.92, .95, .55), (1.05, 1.5, .4), (.78, 1.9, .35)): add(v, pitch(woo[0 if k < 1.1 else 1], k), at_, g)
for i in range(3): add(c, pitch(clap[i], rng.uniform(.95, 1.06)), .15 + .15 * i, .7)
t = np.arange(n) / R; x = unit(hall(v, .28)) * np.exp(-np.maximum(0, t - 1.1) * 1.1) + unit(hall(c, .15)) * .27 * np.clip(t / .7, 0, 1); save('cheer', x * np.clip((4.2 - t) / 1.6, 0, 1) ** 1.3, rate=64)
# 相手の点：ぱらぱらとした拍手
n = int(2.4 * R); c = np.zeros(n); t = np.arange(n) / R
add(c, clap[2], 0, 1); add(c, pitch(clap[0], 1.06), .1, .6); save('clap', hall(c, .3) * np.clip((2.4 - t) / 1.5, 0, 1) ** 1.3)
# 惜しい：「おおー」
n = int(1.9 * R); v = np.zeros(n); t = np.arange(n) / R
for i, k in enumerate((.84, .93, 1.0, 1.1, 1.2)): add(v, pitch(aah[i % 2], k), .03 * i, 1)
save('ooh', hall(v, .25) * np.clip((1.9 - t) / .8, 0, 1))
# 会場の空気：大勢の声を細かく崩し、言葉にも一人の声にも聞こえない低い響きだけを残す。輪にする（前後の余りは再生側で外す）
def wash(x, n, N=int(.9 * R)):  # 音色だけを取り、並びと位相を捨てる
    w = np.hanning(N); h = N // 4; y = np.zeros(n); A = np.mean([np.abs(np.fft.rfft(x[i:i + N] * w)) for i in range(0, len(x) - N, h)], axis=0); A = np.convolve(A, np.ones(60) / 60, 'same')
    for i in range(0, n, h): y[(np.arange(N) + i) % n] += np.fft.irfft(A * np.exp(2j * np.pi * rng.random(len(A))), N) * w
    return y
n = int(8 * R)
m = unit(wash(cut(a1, 11.2, 17.1, .1, .1), n)); f = np.fft.rfftfreq(n, 1 / R); m = np.fft.irfft(np.fft.rfft(m) / (1 + (f / 420) ** 4) * (f > 70), n)
save('murmur', np.r_[m[-R // 2:], m, m[:R // 2]], .5)
