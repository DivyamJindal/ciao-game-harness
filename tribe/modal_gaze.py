"""
Serve deepgaze_server.py (DeepGaze IIE, predicted gaze) on Modal.
    modal deploy modal_gaze.py   -> https://<user>--agora-gaze-web.us-east.modal.run
"""
import modal

image = (
    modal.Image.debian_slim(python_version="3.11")
    .apt_install("git", "curl")
    .pip_install("torch", "torchvision", "fastapi", "python-multipart", "pillow", "numpy", "scipy",
                 "git+https://github.com/matthias-k/DeepGaze.git", "git+https://github.com/openai/CLIP.git", "einops", "timm", "ftfy", "regex")
    .run_commands(
        "curl -L -o /root/centerbias_mit1003.npy https://github.com/matthias-k/DeepGaze/releases/download/v1.0.0/centerbias_mit1003.npy",
        # bake pretrained weights into the image so cold starts don't download them
        "python -c 'import deepgaze_pytorch; deepgaze_pytorch.DeepGazeIIE(pretrained=True)'",
    )
    .workdir("/root")
    .add_local_file("deepgaze_server.py", "/root/deepgaze_server.py")
)
app = modal.App("agora-gaze", image=image)


@app.function(gpu="T4", scaledown_window=600, timeout=600, secrets=[modal.Secret.from_name("agora-model-token")])
@modal.concurrent(max_inputs=4)
@modal.asgi_app()
def web():
    import sys

    sys.path.insert(0, "/root")
    from deepgaze_server import app as fastapi_app

    return fastapi_app
