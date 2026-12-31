"""コートの表面の画像を作る。実行：python tools/court.py <出力先>　必要：numpy, pillow"""
import sys, numpy as np
from PIL import Image, ImageFilter
rng = np.random.default_rng(3); out = sys.argv[1]
def blur(a, r): # 上下左右がつながるぼかし
    f = np.fft.fft2(a); h, w = a.shape; y = np.fft.fftfreq(h)[:, None]; x = np.fft.fftfreq(w)[None]; return np.real(np.fft.ifft2(f * np.exp(-2 * (np.pi * r) ** 2 * (x * x + y * y))))
def n(shape, r): a = blur(rng.standard_normal(shape), r); return a / a.std()
# 全体：36m x 64m を 1024 x 1820 で。色むら、擦れ、球の跡
W, H, MX, MZ = 1024, 1820, 36, 64; px = W / MX
x = (np.arange(W) / W - .5) * MX; z = (np.arange(H) / H - .5) * MZ; X, Z = np.meshgrid(x, z)
inn = 1 / (1 + np.exp(-((10.97 / 2 + 0) - abs(X)) * 60)) * 1 / (1 + np.exp(-(11.885 - abs(Z)) * 60))
c = np.array([[66, 108, 106]]) * inn[..., None] + np.array([[140, 91, 75]]) * (1 - inn[..., None])
m = 1 + .022 * n((H, W), 60) + .016 * n((H, W), 14) + .012 * n((H, W), 3)
wear = np.exp(-((abs(Z) - 12.3) / .9) ** 2) * np.exp(-(X / 3.4) ** 2); m += wear * (.07 + .03 * n((H, W), 2))
m[:, :] *= 1 - .05 * np.exp(-(Z / .5) ** 2)
marks = np.zeros((H, W))
for _ in range(420):
    zz = rng.choice([-1, 1]) * rng.uniform(2, 11.5); xx = rng.uniform(-4.4, 4.4); L = rng.uniform(.05, .22); k = int((zz / MZ + .5) * H), int((xx / MX + .5) * W); marks[max(0, k[0] - int(L * px)):k[0] + 2, k[1] - 1:k[1] + 1] += rng.uniform(.2, .8)
m -= .06 * np.clip(blur(marks, .8), 0, 1)
Image.fromarray(np.clip(c * m[..., None], 0, 255).astype('u1')).save(f'{out}/court.webp', quality=82, method=6)
# 近くで見える細かい粒。256px が 0.8m
g = 128 + 15 * n((256, 256), .7) + 9 * n((256, 256), 2.2); Image.fromarray(np.clip(g, 0, 255).astype('u1')).convert('RGB').save(f'{out}/grain.webp', quality=70, method=6)
