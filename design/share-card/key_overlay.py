import numpy as np
from PIL import Image

root = r"C:\Users\Perry\Kaldera\design\share-card"
src = root + r"\share-card-overlay-flat.png"
dst = root + r"\share-card-overlay@2x.png"

rgb = np.asarray(Image.open(src).convert("RGB")).astype(np.float32)
alpha = rgb.max(axis=2)
alpha = np.where(alpha < 3.0, 0.0, alpha)
safe = np.where(alpha[..., None] > 0, alpha[..., None], 1.0)
straight = np.clip(rgb * 255.0 / safe, 0, 255)
out = np.dstack([straight, alpha]).round().astype(np.uint8)
Image.fromarray(out, "RGBA").save(dst)

h = np.bincount(out[..., 3].ravel(), minlength=256)
print("alpha0", int(h[0]), "alpha255", int(h[255]), "total", int(h.sum()))
