"""BGMを作る（このゲームのためのオリジナル曲）。実行：python tools/music.py <出力先>　必要：numpy, scipy, ffmpeg
ニ短調、毎分135拍。low は試合中にも鳴る低音の刻み、top は旋律、和音の打ち込み、太鼓。2つは同じ長さの拍でそろう"""
import sys, subprocess, numpy as np
from scipy.signal import butter, sosfilt
out, R, BPM = sys.argv[1], 44100, 135; BAR = 240 / BPM; rng = np.random.default_rng(11)
hz = lambda m: 440 * 2 ** ((m - 69) / 12)
def T(sec): return np.arange(int(sec * R)) / R
def lp(x, f, n=2): return sosfilt(butter(n, f, fs=R, output='sos'), x)
def bp(x, a, b): return sosfilt(butter(2, [a, b], 'band', fs=R, output='sos'), x)
def edge(x, a=.003, b=.03): n, m = int(a * R), int(b * R); x[:n] *= np.linspace(0, 1, n); x[-m:] *= np.linspace(1, 0, m); return x
def saw(f, t, n=24): return sum(np.sin(6.283 * f * k * t + k * .7) / k for k in range(1, n) if f * k < 9000)
def drive(x, k): return np.tanh(x * k) / np.tanh(k)
def bass(m, d=.2):    # 歪ませた低音。小さい端末でも倍音で聞こえる
    t = T(d); f = hz(m); y = lp(saw(f, t), 2200) * np.exp(-t * 7) + .15 * np.sin(6.283 * f * t) * np.exp(-t * 5); return edge(drive(y, 2.2), .002, .02)
def chug(m, d=.15):   # 手で弦を押さえた、短い刻み
    t = T(d); y = saw(hz(m), t) + saw(hz(m + 7) * 1.002, t) * .8; return edge(bp(drive(y, 4), 240, 3200) * np.exp(-t * 15), .001, .02)
def stab(ms, d=.5):   # 金管のような、和音の打ち込み
    t = T(d); y = sum(saw(hz(m) * c, t, 18) for m in ms for c in (.996, 1, 1.004)) / len(ms) / 2; w = np.exp(-t * 9); return edge((lp(y, 4200) * w + lp(y, 1300) * (1 - w)) * np.exp(-t * 3.4), .006, .06)
def lead(m, d, prev=None):   # 主旋律。少し滑り込み、伸ばす音は揺らす
    t = T(d + .08); f = hz(m) * (1 if prev is None else 2 ** ((prev - m) / 12 * np.exp(-t * 60))) * (1 + .006 * np.sin(6.283 * 5.6 * t) * np.clip((t - .18) * 5, 0, 1))
    ph = 2 * np.pi * np.cumsum(f) / R; y = sum((np.sin(k * ph * 1.003) + np.sin(k * ph * .997) + .5 * np.sin(k * ph / 2)) / k for k in range(1, 15) if hz(m) * k < 8500); return edge(lp(drive(y, .9), 4800) * (.75 + .25 * np.exp(-t * 9)), .006, .07)
def kick(): t = T(.28); return edge(drive(np.sin(6.283 * (50 * t + 5 * (1 - np.exp(-t * 36)))) * np.exp(-t * 11), 1.8) + .25 * bp(rng.standard_normal(len(t)), 2000, 5000) * np.exp(-t * 200), .0008)
def snare(): t = T(.24); return edge(bp(rng.standard_normal(len(t)), 1200, 8000) * np.exp(-t * 20) + .8 * np.sin(6.283 * (185 * t + 2 * (1 - np.exp(-t * 50)))) * np.exp(-t * 24), .0008)
def tom(m): t = T(.42); f = hz(m); return edge(np.sin(6.283 * (f * t + 1.6 * (1 - np.exp(-t * 26)))) * np.exp(-t * 8) + .12 * bp(rng.standard_normal(len(t)), 500, 3000) * np.exp(-t * 60), .001)
def hat(g=75): t = T(.09); return edge(bp(rng.standard_normal(len(t)), 6000, 12000) * np.exp(-t * g), .001)
def crash(): t = T(1.9); return edge(bp(rng.standard_normal(len(t)), 3500, 11000) * np.exp(-t * 2.6), .002, .2)

class Loop:   # 輪になった録音帯。はみ出した音は頭へ回るので、つなぎ目がない
    def __init__(s, bars): s.n = int(round(bars * BAR * R)); s.d = np.zeros(s.n); s.w = np.zeros(s.n)
    def put(s, x, bar, beat, g=1, wet=.2): i = int(round((bar * BAR + beat * 60 / BPM) * R)); k = (np.arange(len(x)) + i) % s.n; np.add.at(s.d, k, x * g); np.add.at(s.w, k, x * g * wet)
    def mix(s):
        L = int(1.7 * R); ir = bp(rng.standard_normal(L) * np.exp(-np.arange(L) / R * 5.5), 250, 5000); ir /= np.sqrt((ir ** 2).sum()); return s.d + np.fft.irfft(np.fft.rfft(s.w) * np.fft.rfft(ir, s.n), s.n)
    def save(s, name, rms, rate):
        x = s.mix(); x *= rms / x.std(); x = np.tanh(x * 1.5) / 1.5; h = R // 2; y = np.r_[x[-h:], x, x[:h]]   # 前後0.5秒は余り。再生側で外す
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'f32le', '-ar', str(R), '-ac', '1', '-i', '-', '-ar', '32000', '-b:a', f'{rate}k', f'{out}/{name}.mp3'], input=y.astype('f4').tobytes(), check=True); print(name, 'loop', s.n / R, 's peak %.2f' % abs(x).max())

# 和音：ニ短調 | 変ロ | ハ | ニ短調 | ヘ | 変ロ | ト短調 | イ（駆け上がって頭へ戻る）
ROOT = [38, 34, 36, 38, 41, 34, 43, 45]; CH = [(62, 65, 69), (62, 65, 70), (60, 64, 67), (62, 65, 69), (60, 65, 69), (62, 65, 70), (62, 67, 70), (61, 64, 69)]
ACC = (0, 3, 6, 8, 11, 14)   # 16分で数えた強い拍。3・3・2で前へ転がす
low = Loop(8)
for b in range(8):
    r = ROOT[b]
    for i in range(16):
        a = i in ACC; low.put(bass(r + (12 if i in (6, 14) else 0)), b, i / 4, .8 if a else .4, .03)
        if i % 2 == 0 or a: low.put(chug(r + 24), b, i / 4, 1.5 if a else .7, .12)
    for i in range(8): low.put(hat(120), b, i * .5, .10 if i % 2 else .05, .05)
low.save('bgm_low', .15, 56)

# 主旋律 (拍, 音, 長さ)。前半は問いと答え、後半は上へ突き抜ける
A = [[(0, 74, .7), (.75, 74, .5), (1.5, 77, .5), (2, 81, 1.4), (3.5, 79, .4)], [(0, 77, .7), (.75, 74, .7), (1.5, 70, .5), (2, 74, 1.8)], [(0, 72, .7), (.75, 72, .5), (1.5, 76, .5), (2, 79, 1.4), (3.5, 77, .4)], [(0, 76, .7), (.75, 77, .7), (1.5, 74, 2)],
     [(0, 77, .7), (.75, 77, .5), (1.5, 81, .5), (2, 84, 1.4), (3.5, 82, .4)], [(0, 81, .7), (.75, 77, .7), (1.5, 74, .5), (2, 77, 1.8)], [(0, 79, .7), (.75, 82, .7), (1.5, 86, 1), (2.5, 84, .5), (3, 82, .9)], [(0, 81, 1.4), (1.5, 85, .5), (2, 88, 1.8)]]
B = [[(0, 86, 1.4), (1.5, 84, .5), (2, 81, 1), (3, 77, .5), (3.5, 79, .4)], [(0, 82, 1.4), (1.5, 81, .5), (2, 77, 1), (3, 74, .9)], [(0, 84, 1.4), (1.5, 82, .5), (2, 79, 1), (3, 76, .5), (3.5, 77, .4)], [(0, 81, 2.2), (2.5, 81, .4), (3, 84, .4), (3.5, 85, .4)],
     [(0, 86, 1.4), (1.5, 84, .5), (2, 89, 1.4), (3.5, 88, .4)], [(0, 86, .7), (.75, 82, .7), (1.5, 86, 2)], [(0, 82, .5), (.5, 84, .5), (1, 86, .7), (1.75, 88, .7), (2.5, 91, 1.3)], [(0, 88, 1.9), (2, 85, .5), (2.5, 81, .5), (3, 79, .5), (3.5, 76, .4)]]
top = Loop(16); prev = None
for b, ph in enumerate(A + B):
    c = CH[b % 8]
    for beat, m, d in ph: top.put(lead(m, d * 60 / BPM, prev), b, beat, .42, .35); prev = m
    for i in ACC: top.put(stab(tuple(x for x in c) + (c[0] - 12,), .5 if i in (0, 8) else .26), b, i / 4, .55 if i in (0, 8) else .38, .25)
    fill = b % 4 == 3
    for beat in (0, 1, 2, 3, 3.5) if not fill else (0, 1, 2): top.put(kick(), b, beat, 1.25, .02)
    for beat in (1, 3) if not fill else (1,): top.put(snare(), b, beat, .8, .2)
    for i in range(8): top.put(hat(38 if i % 2 else 110), b, i * .5, .3 if i % 2 else .15, .05)
    if fill: [top.put(tom(m), b, 2 + k / 4, .75 + .05 * k, .25) for k, m in enumerate((57, 57, 53, 53, 50, 50, 45, 45))]; [top.put(snare(), b, 3 + k / 4, .35 + .15 * k, .2) for k in range(4)]
    if b % 8 == 0: top.put(crash(), b, 0, .5, .2)
top.save('bgm_top', .17, 64)
