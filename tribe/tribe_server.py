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
from fastapi import FastAPI, File, HTTPException, UploadFile

app = FastAPI(title="Agora TRIBE v2 service")
MAX_BYTES = 60 * 2**20  # also re-checked after read (chunked uploads have no content-length)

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


_model = None


def model():
    global _model
    if _model is None:
        from tribev2.demo_utils import TribeModel  # heavy import, lazy

        _model = TribeModel.from_pretrained("facebook/tribev2", cache_folder=os.environ.get("TRIBE_CACHE", "./cache"))
    return _model


# Plain-language groups of Destrieux atlas labels (fsaverage5, cortical only).
# ponytail: Destrieux instead of HCP-MMP1, since MNE's HCP path pulls a 1.5GB sample dataset at runtime.
GROUPS = {
    "Visual (what the eye processes)": ["S_calcarine", "G_cuneus", "Pole_occipital", "G_oc-temp_med-Lingual", "G_occipital_sup"],
    "Motion": ["S_oc_middle_and_Lunatus", "G_occipital_middle"],
    "Faces & people": ["G_oc-temp_lat-fusifor"],
    "Language & speech": ["G_front_inf-Opercular_part", "G_front_inf-Triangul_part", "S_temporal_sup", "G_temporal_middle"],
    "Sound": ["G_temp_sup-G_T_transv", "S_temporal_transverse", "G_temp_sup-Plan_tempo"],
}


def roi_curves(preds: np.ndarray) -> dict:
    """Average predicted response per region group, per second (left+right hemispheres)."""
    from nilearn import datasets

    atlas = datasets.fetch_atlas_surf_destrieux()
    labels = [l.decode() if isinstance(l, bytes) else str(l) for l in atlas["labels"]]
    lab = np.concatenate([atlas["map_left"], atlas["map_right"]])  # 20484, same order as preds
    out = {}
    for name, names in GROUPS.items():
        ids = [labels.index(n) for n in names if n in labels]
        mask = np.isin(lab, ids)
        if mask.any():
            out[name] = preds[:, mask].mean(axis=1)
    return out


def zs(x: np.ndarray) -> np.ndarray:
    s = x.std()
    return (x - x.mean()) / (s if s > 1e-9 else 1.0)


def brain_png(preds: np.ndarray) -> str | None:
    """Average response on the inflated cortex, both hemispheres, matplotlib only (pyvista segfaults headless)."""
    try:
        import matplotlib

        matplotlib.use("Agg")
        import matplotlib.pyplot as plt
        from nilearn import datasets, plotting

        fs = datasets.fetch_surf_fsaverage("fsaverage5")
        m = preds.mean(axis=0)
        fig, axes = plt.subplots(1, 2, subplot_kw={"projection": "3d"}, figsize=(8, 3.5))
        for ax, hemi, data in ((axes[0], "left", m[:10242]), (axes[1], "right", m[10242:])):
            plotting.plot_surf_stat_map(fs[f"infl_{hemi}"], data, hemi=hemi, view="lateral", bg_map=fs[f"sulc_{hemi}"],
                                        cmap="hot", colorbar=False, axes=ax, figure=fig, engine="matplotlib")
        buf = io.BytesIO()
        fig.savefig(buf, format="png", dpi=110, bbox_inches="tight", transparent=True)
        plt.close("all")
        return base64.b64encode(buf.getvalue()).decode()
    except Exception as e:
        print("brain_png failed:", e)
        return None


def brain_frames(preds: np.ndarray, width_in: float = 3.6) -> list[str]:
    """One small transparent PNG per second, same colour scale across frames so intensities are comparable."""
    import matplotlib

    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    from nilearn import datasets, plotting

    fs = datasets.fetch_surf_fsaverage("fsaverage5")
    vmax = float(np.percentile(np.abs(preds), 99))
    frames = []
    for t in range(preds.shape[0]):
        try:
            fig, axes = plt.subplots(1, 2, subplot_kw={"projection": "3d"}, figsize=(width_in, width_in * 0.45))
            for ax, hemi, data in ((axes[0], "left", preds[t, :10242]), (axes[1], "right", preds[t, 10242:])):
                plotting.plot_surf_stat_map(fs[f"infl_{hemi}"], data, hemi=hemi, view="lateral", bg_map=fs[f"sulc_{hemi}"],
                                            cmap="hot", colorbar=False, vmax=vmax, axes=ax, figure=fig, engine="matplotlib")
            buf = io.BytesIO()
            fig.savefig(buf, format="png", dpi=100, bbox_inches="tight", transparent=True)
            frames.append(base64.b64encode(buf.getvalue()).decode())
        except Exception as e:
            print("frame", t, "failed:", e)
            frames.append("")
        finally:
            plt.close("all")
    return frames


@app.get("/health")
def health():
    import torch

    return {"ok": True, "cuda": torch.cuda.is_available(), "loaded": _model is not None}


@app.post("/analyze")
async def analyze(file: UploadFile = File(...)):
    t0 = time.time()
    suffix = os.path.splitext(file.filename or "clip.mp4")[1] or ".mp4"
    with tempfile.NamedTemporaryFile(suffix=suffix, delete=False) as f:
        data = await file.read()
        if len(data) > MAX_BYTES:
            raise HTTPException(413, "upload too large")
        f.write(data)
        path = f.name
    m = model()
    df = m.get_events_dataframe(video_path=path)
    preds, _segments = m.predict(events=df)  # (seconds, 20484)
    preds = np.asarray(preds, dtype=np.float32)
    try:
        regions = {k: zs(v).round(3).tolist() for k, v in roi_curves(preds).items()}
    except Exception as e:
        print("roi_curves failed:", e)
        regions = {}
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
        "brain_frames": brain_frames(preds),
        "caveat": "Predicted average-brain cortical response from Meta TRIBE v2 (CC BY-NC). It shows what the video engages, not whether people like it or will buy.",
        "ms": int((time.time() - t0) * 1000),
    }
