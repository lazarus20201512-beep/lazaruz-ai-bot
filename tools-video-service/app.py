"""MO. AI video helper: resolves a link with yt-dlp and serves the media file.

Only the bot calls it: every request must carry the shared key.
"""
import os, re, time, shutil, subprocess, tempfile
from pathlib import Path
import edge_tts
from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import FileResponse, JSONResponse

KEY = os.environ.get("VIDEO_API_KEY", "")
CACHE = Path(tempfile.gettempdir()) / "mo-video-cache"
CACHE.mkdir(exist_ok=True)
MAX_MB = int(os.environ.get("MAX_MB", "45"))
TTL_SECONDS = 900

app = FastAPI(title="MO. AI video helper")

# Egyptian Arabic first, English second. edge-tts is free and needs no key.
VOICES = {
    "ar": os.environ.get("TTS_VOICE_AR", "ar-EG-SalmaNeural"),
    "ar-m": os.environ.get("TTS_VOICE_AR_M", "ar-EG-ShakirNeural"),
    "en": os.environ.get("TTS_VOICE_EN", "en-US-AriaNeural"),
}


def check(request: Request) -> None:
    if not KEY:
        raise HTTPException(status_code=503, detail="key not configured")
    if request.headers.get("x-api-key") != KEY and request.query_params.get("key") != KEY:
        raise HTTPException(status_code=401, detail="unauthorized")


def clean_cache() -> None:
    now = time.time()
    for item in CACHE.iterdir():
        try:
            if now - item.stat().st_mtime > TTL_SECONDS:
                shutil.rmtree(item) if item.is_dir() else item.unlink()
        except OSError:
            pass


def safe_name(title: str) -> str:
    return re.sub(r"[^A-Za-z0-9_-]+", "-", title)[:60] or "video"


@app.get("/health")
def health() -> dict:
    return {"ok": True, "ytdlp": subprocess.run(["yt-dlp", "--version"], capture_output=True, text=True).stdout.strip()}


@app.get("/tts")
async def tts(text: str, request: Request, lang: str = "ar"):
    """Speaks the text with edge-tts and returns an mp3 the bot forwards as a voice note."""
    check(request)
    if not text.strip():
        raise HTTPException(status_code=400, detail="empty text")
    voice = VOICES.get(lang, VOICES["ar"])
    clean_cache()
    folder = Path(tempfile.mkdtemp(dir=CACHE))
    out_path = folder / "speech.mp3"
    try:
        await edge_tts.Communicate(text[:900], voice).save(str(out_path))
    except Exception as error:  # noqa: BLE001 - the caller only needs the failure
        shutil.rmtree(folder, ignore_errors=True)
        raise HTTPException(status_code=502, detail=f"tts failed: {type(error).__name__}")
    if not out_path.exists() or out_path.stat().st_size < 1000:
        shutil.rmtree(folder, ignore_errors=True)
        raise HTTPException(status_code=502, detail="tts empty")
    return FileResponse(out_path, media_type="audio/mpeg", filename="speech.mp3")


@app.get("/info")
def info(url: str, request: Request) -> JSONResponse:
    check(request)
    if not re.match(r"^https?://", url):
        raise HTTPException(status_code=400, detail="bad url")
    out = subprocess.run(
        ["yt-dlp", "--no-warnings", "--dump-single-json", "--no-playlist", url],
        capture_output=True, text=True, timeout=90,
    )
    if out.returncode != 0:
        reason = (out.stderr or "").strip().splitlines()
        raise HTTPException(status_code=502, detail=(reason[-1][:200] if reason else "extract failed"))
    import json
    data = json.loads(out.stdout)
    return JSONResponse({
        "title": data.get("title"),
        "duration": data.get("duration"),
        "uploader": data.get("uploader"),
        "thumbnail": data.get("thumbnail"),
    })


@app.get("/video")
def video(url: str, request: Request, max_mb: int = MAX_MB):
    check(request)
    if not re.match(r"^https?://", url):
        raise HTTPException(status_code=400, detail="bad url")
    clean_cache()
    folder = Path(tempfile.mkdtemp(dir=CACHE))
    limit = min(max_mb, MAX_MB)
    fmt = f"bv*[height<=480][ext=mp4]+ba[ext=m4a]/b[height<=480]/b[filesize<{limit}M]/b"
    cmd = [
        "yt-dlp", "--no-warnings", "--no-playlist", "-f", fmt,
        "--merge-output-format", "mp4", "-o", str(folder / "%(title).60s.%(ext)s"), url,
    ]
    out = subprocess.run(cmd, capture_output=True, text=True, timeout=240)
    files = [f for f in folder.iterdir() if f.is_file() and f.suffix in (".mp4", ".webm", ".mkv")]
    if out.returncode != 0 or not files:
        shutil.rmtree(folder, ignore_errors=True)
        raise HTTPException(status_code=502, detail="download failed")
    path = max(files, key=lambda f: f.stat().st_size)
    size_mb = path.stat().st_size / (1024 * 1024)
    if size_mb > limit:
        shutil.rmtree(folder, ignore_errors=True)
        raise HTTPException(status_code=413, detail=f"file is {size_mb:.0f} MB, over the {limit} MB limit")
    return JSONResponse({
        "title": path.stem,
        "size_mb": round(size_mb, 1),
        "path": f"/media/{folder.name}/{path.name}",
    })


@app.get("/media/{folder}/{name}")
def media(folder: str, name: str, request: Request):
    check(request)
    path = CACHE / folder / name
    if not path.is_file():
        raise HTTPException(status_code=404, detail="not found")
    return FileResponse(path, media_type="video/mp4", filename=name)
