"""DeepGaze IIE predicted-gaze service for static graphics/ads.

Setup (CPU, Mac or GPU):
  pip install torch torchvision fastapi uvicorn python-multipart pillow numpy scipy \
      "git+https://github.com/matthias-k/DeepGaze.git"
  curl -LO https://github.com/matthias-k/DeepGaze/releases/download/v1.0.0/centerbias_mit1003.npy
  uvicorn deepgaze_server:app --port 8001

POST /gaze  (multipart: file=<image>, optional regions='[{"name":"logo","x":0.1,"y":0.1,"w":0.2,"h":0.1}]')
-> { heatmap_png (base64), top_points, regions: [{name, share}], entropy, focus }
Label in UI as "predicted gaze (DeepGaze IIE, MIT1003-trained)", not brain response or purchase intent.
"""
import base64, io, json, os

import numpy as np
import torch
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from PIL import Image
from scipy.ndimage import zoom
from scipy.special import logsumexp

import deepgaze_pytorch

DEVICE = "cuda" if torch.cuda.is_available() else "mps" if torch.backends.mps.is_available() else "cpu"
model = deepgaze_pytorch.DeepGazeIIE(pretrained=True).to(DEVICE).eval()
CENTERBIAS = np.load("centerbias_mit1003.npy")  # 1024x1024 log-density template
MAX_SIDE = 1024  # ponytail: downscale big images for speed; heatmap is upsampled back for display

app = FastAPI()
MAX_BYTES = 8 * 2**20  # also re-checked after read (chunked uploads have no content-length)

@app.middleware("http")
async def guard(request, call_next):
    """Bearer token on everything but /health (fail closed if unset), plus an upload size cap."""
    import hmac
    from fastapi.responses import JSONResponse

    if request.url.path != "/health":
        tok = os.environ.get("MODEL_SERVICE_TOKEN", "")
        got = request.headers.get("authorization", "")
        if not tok or not hmac.compare_digest(got.encode(), f"Bearer {tok}".encode()):
            return JSONResponse({"error": "unauthorized"}, status_code=401)
        if int(request.headers.get("content-length") or 0) > MAX_BYTES:
            return JSONResponse({"error": f"upload too large (max {MAX_BYTES // 2**20} MB)"}, status_code=413)
    return await call_next(request)



def predict(img: Image.Image) -> np.ndarray:
    img = img.convert("RGB")
    s = min(1.0, MAX_SIDE / max(img.size))
    if s < 1:
        img = img.resize((int(img.width * s), int(img.height * s)))
    arr = np.asarray(img, dtype=np.float32)
    h, w = arr.shape[:2]
    cb = zoom(CENTERBIAS, (h / CENTERBIAS.shape[0], w / CENTERBIAS.shape[1]), order=0, mode="nearest")
    cb -= logsumexp(cb)
    x = torch.tensor(arr.transpose(2, 0, 1)[None], device=DEVICE)
    c = torch.tensor(cb[None], device=DEVICE)
    with torch.no_grad():
        logd = model(x, c)[0, 0].cpu().numpy()
    p = np.exp(logd - logsumexp(logd))
    return p / p.sum()  # fixation probability per pixel, sums to 1


def heatmap_png(p: np.ndarray) -> str:
    v = p / p.max()
    rgba = np.zeros((*v.shape, 4), dtype=np.uint8)  # warm overlay: red/yellow, alpha by density
    rgba[..., 0] = 255
    rgba[..., 1] = (v * 200).astype(np.uint8)
    rgba[..., 3] = (np.clip(v, 0, 1) ** 0.6 * 200).astype(np.uint8)
    buf = io.BytesIO()
    Image.fromarray(rgba, "RGBA").save(buf, "PNG")
    return base64.b64encode(buf.getvalue()).decode()


@app.post("/gaze")
async def gaze(file: UploadFile = File(...), regions: str = Form("[]")):
    data = await file.read()
    if len(data) > MAX_BYTES:
        raise HTTPException(413, "upload too large")
    p = predict(Image.open(io.BytesIO(data)))
    h, w = p.shape
    flat = p.ravel()
    entropy = float(-(flat[flat > 0] * np.log(flat[flat > 0])).sum() / np.log(flat.size))  # 0 focused .. 1 scattered
    top = []  # 5 distinct hotspots: greedy peaks at least 8% of the image apart
    for i in np.argsort(flat)[::-1][:20000]:
        x, y = float(i % w) / w, float(i // w) / h
        if all((x - t["x"]) ** 2 + (y - t["y"]) ** 2 > 0.08 ** 2 for t in top):
            top.append({"x": round(x, 3), "y": round(y, 3)})
            if len(top) == 5:
                break
    out = []
    for r in json.loads(regions):  # normalised boxes, e.g. logo / product / CTA
        x0, y0 = int(r["x"] * w), int(r["y"] * h)
        x1, y1 = int((r["x"] + r["w"]) * w), int((r["y"] + r["h"]) * h)
        out.append({"name": r["name"], "share": round(float(p[y0:y1, x0:x1].sum()), 3)})
    return {
        "heatmap_png": heatmap_png(p),
        "top_points": top,
        "regions": out,  # share of predicted fixations landing in each region
        "entropy": round(entropy, 3),
        "focus": round(1 - entropy, 3),  # higher = attention concentrated
        "device": DEVICE,
        "model": "DeepGaze IIE (predicted gaze, not brain response)",
    }


@app.get("/health")
def health():
    return {"ok": True, "device": DEVICE}
