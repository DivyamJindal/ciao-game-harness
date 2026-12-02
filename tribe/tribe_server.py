"""
Agora creative lab: TRIBE v2 (Meta FAIR, CC BY-NC 4.0) brain-response predictions as a tiny HTTP service.

Run on a CUDA GPU box (>=24 GB VRAM, e.g. Azure Standard_NC24ads_A100_v4):
    uvicorn tribe_server:app --host 0.0.0.0 --port 8000

POST /analyze  (multipart: file=<video .mp4|.mov|.webm>)  -> JSON:
  { seconds, regions: {name: [per-second response]}, overall: [...], peaks: [...], dips: [...],
    reading: [plain-language lines], brain_png: base64 PNG of the average response, caveat }
Responses are the model's prediction for an AVERAGE brain, on the fsaverage5 cortex — not a measure of liking or purchase intent.
"""
import base64, io, os, tempfile, time

import numpy as np
from fastapi import FastAPI, File, UploadFile
from fastapi.middleware.cors import CORSMiddleware

app = FastAPI(title="Agora TRIBE v2 service")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])

_model = None


def model():
    global _model
    if _model is None:
        from tribev2.demo_utils import TribeModel  # heavy import, lazy

        _model = TribeModel.from_pretrained("facebook/tribev2", cache_folder=os.environ.get("TRIBE_CACHE", "./cache"))
    return _model


# Plain-language groups of HCP-MMP1 regions (cortical only).
GROUPS = {
    "Visual (what the eye processes)": ["V1", "V2", "V3", "V4"],
    "Motion": ["MT", "MST"],
    "Faces & people": ["FFC", "PeEc"],
    "Language & speech": ["44", "45", "STSdp", "STSda", "TPOJ1"],
    "Sound": ["A1", "LBelt", "MBelt"],
}


def roi_curves(preds: np.ndarray) -> dict:
    """Average predicted response per region group, per second. Falls back to whole-cortex if helpers are missing."""
    out = {}
    try:
        from tribev2.utils import get_hcp_roi_indices  # type: ignore

        for name, rois in GROUPS.items():
            idx = []
            for r in rois:
                try:
                    idx.extend(list(get_hcp_roi_indices(r)))
                except Exception:
                    pass
            if idx:
                out[name] = preds[:, np.array(sorted(set(idx)))].mean(axis=1)
    except Exception:
        pass
    return out


def zs(x: np.ndarray) -> np.ndarray:
    s = x.std()
    return (x - x.mean()) / (s if s > 1e-9 else 1.0)


def brain_png(preds: np.ndarray) -> str | None:
    try:
        from tribev2.plotting import PlotBrain
        import matplotlib

        matplotlib.use("Agg")
        import matplotlib.pyplot as plt

        PlotBrain(mesh="fsaverage5").plot_timesteps(preds.mean(axis=0, keepdims=True), cmap="fire", norm_percentile=99)
        buf = io.BytesIO()
        plt.gcf().savefig(buf, format="png", dpi=110, bbox_inches="tight", transparent=True)
        plt.close("all")
        return base64.b64encode(buf.getvalue()).decode()
    except Exception:
        return None


@app.get("/health")
def health():
    import torch

    return {"ok": True, "cuda": torch.cuda.is_available(), "loaded": _model is not None}


@app.post("/analyze")
async def analyze(file: UploadFile = File(...)):
    t0 = time.time()
    suffix = os.path.splitext(file.filename or "clip.mp4")[1] or ".mp4"
    with tempfile.NamedTemporaryFile(suffix=suffix, delete=False) as f:
        f.write(await file.read())
        path = f.name
    m = model()
    df = m.get_events_dataframe(video_path=path)
    preds, _segments = m.predict(events=df)  # (seconds, 20484)
    preds = np.asarray(preds, dtype=np.float32)
    regions = {k: zs(v).round(3).tolist() for k, v in roi_curves(preds).items()}
    overall = zs(np.abs(preds).mean(axis=1))
    secs = len(overall)
    peaks = [int(i) for i in np.argsort(-overall)[:3]]
    dips = [int(i) for i in np.argsort(overall)[:3]]
    reading = [
        f"Strongest predicted response at {', '.join(f'{p}s' for p in sorted(peaks))}: those moments drive the most cortical activity.",
        f"Weakest at {', '.join(f'{d}s' for d in sorted(dips))}: candidates to cut or tighten.",
    ]
    for name, curve in regions.items():
        c = np.array(curve)
        top = int(c.argmax())
        reading.append(f"{name}: peaks at {top}s.")
    return {
        "seconds": secs,
        "regions": regions,
        "overall": overall.round(3).tolist(),
        "peaks": peaks,
        "dips": dips,
        "reading": reading,
        "brain_png": brain_png(preds),
        "caveat": "Predicted average-brain cortical response from Meta TRIBE v2 (CC BY-NC). It shows what the video engages, not whether people like it or will buy.",
        "ms": int((time.time() - t0) * 1000),
    }
