"""
Serve tribe_server.py (Meta TRIBE v2, CC BY-NC) on a Modal GPU.
    modal deploy modal_app.py      -> prints https://<user>--agora-tribe-web.modal.run
Needs the Modal secret "huggingface" (HF_TOKEN with meta-llama/Llama-3.2-3B access).
"""
import modal

image = (
    modal.Image.debian_slim(python_version="3.11")
    .apt_install("git", "ffmpeg")
    .pip_install(
        "uv",
        "tribev2[plotting] @ git+https://github.com/facebookresearch/tribev2.git",
        "exca<=0.5.25",
        "fastapi",
        "python-multipart",
    )
    .run_commands("python -c \"from nilearn import datasets as d; d.fetch_atlas_surf_destrieux(); d.fetch_surf_fsaverage('fsaverage5')\"")
    .env({"HF_HOME": "/cache/hf", "TRIBE_CACHE": "/cache/tribe"})
    .add_local_file("tribe_server.py", "/root/tribe_server.py")
)

cache = modal.Volume.from_name("tribe-cache", create_if_missing=True)
app = modal.App("agora-tribe", image=image)


# ponytail: L40S (48GB) to dodge the 16-24GB OOMs reported upstream; drop to A10G if it fits.
@app.function(
    gpu="L40S",
    volumes={"/cache": cache},
    secrets=[modal.Secret.from_name("huggingface"), modal.Secret.from_name("agora-model-token")],
    timeout=1800,
    scaledown_window=600,
)
@modal.concurrent(max_inputs=1)
@modal.asgi_app()
def web():
    import sys

    sys.path.insert(0, "/root")
    from tribe_server import app as fastapi_app

    return fastapi_app
