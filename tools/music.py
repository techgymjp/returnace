"""BGMを作る（このゲームのためのオリジナル曲）。実行：python tools/music.py <出力先>　必要：numpy, scipy, ffmpeg
ニ短調、毎分100拍。low は試合中にも鳴る静かな層、top はメニューで重ねる旋律と打楽器。2つは同じ長さの拍でそろう"""
import sys, subprocess, numpy as np
from scipy.signal import butter, sosfilt
out, R, BPM = sys.argv[1], 44100, 100; BAR = 240 / BPM; rng = np.random.default_rng(11)
hz = lambda m: 440 * 2 ** ((m - 69) / 12)
def T(sec): return np.arange(int(sec * R)) / R
def lp(x, f, n=2): return sosfilt(butter(n, f, fs=R, output='sos'), x)
def bp(x, a, b): return sosfilt(butter(2, [a, b], 'band', fs=R, output='sos'), x)
def edge(x, a=.003, b=.03): n, m = int(a * R), int(b * R); x[:n] *= np.linspace(0, 1, n); x[-m:] *= np.linspace(1, 0, m); return x
def bass(m, d=.34):   # 小さい端末でも聞こえるよう、倍音を足した弾く低音
    t = T(d); f = hz(m); return edge((np.sin(6.283 * f * t) + .55 * np.sin(6.283 * 2 * f * t) * np.exp(-t * 7) + .3 * np.sin(6.283 * 3 * f * t) * np.exp(-t * 12) + .12 * np.sin(6.283 * 5 * f * t) * np.exp(-t * 20)) * np.exp(-t * 5))
def pizz(m, d=.7):    # はじく弦
    f = hz(m); n = int(R / f); b = lp(rng.uniform(-1, 1, n + 200), 3800)[200:]; y = np.zeros(int(d * R)); k = len(y) // n
    for i in range(k): y[i * n:(i + 1) * n] = b; b = (.5 * (b + np.roll(b, 1))) * .992
    return edge(lp(y, 2600) * np.exp(-T(d)[:len(y)] * 4.5))
def marimba(m, d=1.1): t = T(d); f = hz(m); return edge(np.sin(6.283 * f * t) * np.exp(-t * 5.5) + .32 * np.sin(6.283 * 3.93 * f * t) * np.exp(-t * 16) + .1 * np.sin(6.283 * 9.5 * f * t) * np.exp(-t * 45))
def pad(ms, d):
    t = T(d); y = sum(np.sin(6.283 * hz(m) * c * t + rng.uniform(0, 6)) * g for m in ms for c, g in ((.998, 1), (1.002, 1), (2.001, .28), (3.003, .1))); e = np.minimum(1, np.minimum(t / .9, (d - t) / .9)); return y * e
def kick(): t = T(.3); return edge(np.sin(6.283 * (48 * t + 4.2 * (1 - np.exp(-t * 32)))) * np.exp(-t * 13), .001)
def snap(): t = T(.16); return edge(bp(rng.standard_normal(len(t)), 900, 3200) * np.exp(-t * 34), .001)
def hat(g=70): t = T(.07); return edge(bp(rng.standard_normal(len(t)), 5500, 11000) * np.exp(-t * g), .001)
def rim(): t = T(.06); return edge((np.sin(6.283 * 1650 * t) + .6 * np.sin(6.283 * 2480 * t)) * np.exp(-t * 90), .0005)

class Loop:   # 輪になった録音帯。はみ出した音は頭へ回るので、つなぎ目がない
    def __init__(s, bars): s.n = int(round(bars * BAR * R)); s.d = np.zeros(s.n); s.w = np.zeros(s.n)
    def put(s, x, bar, beat, g=1, wet=.2): i = int(round((bar * BAR + beat * 60 / BPM) * R)); k = (np.arange(len(x)) + i) % s.n; np.add.at(s.d, k, x * g); np.add.at(s.w, k, x * g * wet)
    def mix(s):
        L = int(1.7 * R); ir = bp(rng.standard_normal(L) * np.exp(-np.arange(L) / R * 3.6), 250, 5000); ir /= np.sqrt((ir ** 2).sum()); return s.d + np.fft.irfft(np.fft.rfft(s.w) * np.fft.rfft(ir, s.n), s.n)
    def save(s, name, rms, rate):
        x = s.mix(); x *= rms / x.std(); x = np.tanh(x * 1.1) / 1.1; h = R // 2; y = np.r_[x[-h:], x, x[:h]]   # 前後0.5秒は余り。再生側で外す
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'f32le', '-ar', str(R), '-ac', '1', '-i', '-', '-ar', '32000', '-b:a', f'{rate}k', f'{out}/{name}.mp3'], input=y.astype('f4').tobytes(), check=True); print(name, 'loop', s.n / R, 's peak %.2f' % abs(x).max())

# 和音：ニ短調 | 同 | 変ロ | ハ | ニ短調 | ヘ | ト短調 | イ（最後は緊張を残して頭へ戻る）
ROOT = [38, 38, 34, 36, 38, 41, 43, 45]; CH = [(62, 65, 69), (62, 65, 69), (62, 65, 70), (60, 64, 67), (62, 65, 69), (60, 65, 69), (62, 67, 70), (61, 64, 69)]
low = Loop(8)
for b in range(8):
    r, c = ROOT[b], CH[b]
    for beat, up, g in ((0, 0, 1), (1.5, 0, .6), (2, 12, .5), (3.5, 7, .55)): low.put(bass(r + up), b, beat, g, .05)
    for i, k in enumerate((0, 1, 2, 1, 0, 2, 1, 2)):   # 8分の刻み。息をひそめるように弱く
        if (b + i) % 8 not in (0, 5): low.put(pizz(c[k]), b, i * .5, .5 if i % 4 else .75, .35)
    low.put(pad((c[0] - 12, c[1], c[2]), BAR + .9), b, 0, .045, .5)
low.save('bgm_low', .12, 48)

# 旋律：問いかけて、待って、鋭く答える。(拍, 音, 強さ)
A = [[(0, 74, 1), (.75, 77, .8), (1.5, 76, .9), (2.5, 69, .7)], [(1, 74, .7), (1.5, 76, .8), (2, 77, 1), (3.5, 81, .8)], [(0, 79, 1), (.75, 77, .8), (1.5, 74, .9), (3, 70, .6)], [(.5, 72, .7), (1, 76, .8), (1.5, 79, 1), (3, 76, .6)],
     [(0, 74, 1), (.75, 77, .8), (1.5, 81, 1), (2.5, 79, .7)], [(1, 77, .8), (1.5, 76, .7), (2, 72, .9), (3.5, 69, .6)], [(0, 70, .8), (.5, 74, .8), (1, 79, 1), (2.5, 77, .7), (3, 74, .7)], [(0, 73, 1), (1, 76, .8), (2, 81, 1)]]
B = [[(0, 81, 1), (1.5, 77, .8), (2, 74, .8)], [(.5, 77, .7), (1, 79, .8), (1.5, 81, 1), (3, 84, .9)], [(0, 82, 1), (1.5, 81, .8), (2, 77, .8), (3.5, 74, .6)], [(.5, 76, .8), (1, 79, .8), (1.5, 84, 1), (3, 79, .7)],
     [(0, 81, 1), (.75, 77, .7), (1.5, 74, .9)], [(0, 72, .7), (.5, 77, .8), (1, 81, 1), (2.5, 84, .9)], [(0, 86, 1), (.75, 82, .8), (1.5, 79, .9), (2.5, 74, .7)], [(0, 76, .8), (.5, 79, .8), (1, 82, .9), (1.5, 85, 1), (3, 81, .7)]]
top = Loop(16)
for b, ph in enumerate(A + B):
    for beat, m, g in ph: top.put(marimba(m), b, beat, g * .8, .4); b >= 8 and top.put(pizz(m - 12), b, beat, g * .5, .3)
    for beat in (0, 2.5) if b % 2 == 0 else (0, 1.75, 2.5): top.put(kick(), b, beat, .95, .03)
    for beat in (1, 3): top.put(snap(), b, beat, .8, .3)
    for i in range(8): top.put(hat(110 if i % 2 == 0 else 45), b, i * .5, .28 if i % 2 else .16, .05)
    if b % 4 == 3: [top.put(rim(), b, x, .3, .4) for x in (2.75, 3.25, 3.75)]
top.save('bgm_top', .12, 56)
