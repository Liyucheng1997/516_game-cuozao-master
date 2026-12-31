"""用本机 F5-TTS 生成客人对白。用 123_AI视频自动化\\tools\\f5-tts-env\\python.exe 运行；只补缺的或文字改过的句子。"""
import hashlib, json, os, subprocess, sys, tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
ROOT = Path(__file__).resolve().parents[2]; AI = Path(r"F:\我的编程项目\123_AI视频自动化"); OUT = ROOT / "public" / "voice"
sys.path.insert(0, str(AI)); os.chdir(AI)
lines = json.loads(subprocess.run(["node", "-e", "import('./src/game/data.js').then(m=>console.log(JSON.stringify(m.voiceLines())))"], cwd=ROOT, capture_output=True, encoding="utf-8", check=True).stdout)
from src import tts_f5 as F  # noqa
import soundfile as sf
idx_p = OUT / "index.json"; idx = json.loads(idx_p.read_text("utf8")) if idx_p.exists() else {}
def job(l):
    h = hashlib.sha1(f"{l['ref']}|{l['rate']}|{l['text']}".encode()).hexdigest()[:10]; name = f"{l['id']}.{h}.mp3"; p = OUT / name
    if not p.exists():
        ref, txt = F._CUSTOM_VOICES[l["ref"]]
        wav, sr = F._synth_one(l["text"].replace("……", "，"), str(ref), txt)
        with tempfile.TemporaryDirectory() as d:
            w = Path(d) / "a.wav"; sf.write(w, wav, sr); r = l["rate"]
            subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(w), "-af", f"rubberband=pitch={r}:tempo={1 + (r - 1) * .35:.3f},loudnorm=I=-17:TP=-1.5", "-ar", "32000", "-ac", "1", "-b:a", "56k", str(p)], check=True)
    return l["id"], name
F._get_model(); done = 0
with ThreadPoolExecutor(4) as ex:
    for i, n in ex.map(job, lines):
        idx[i] = n; done += 1
        if done % 20 == 0: idx_p.write_text(json.dumps(idx, ensure_ascii=False), "utf8"); print(done, "/", len(lines), flush=True)
keep = {l["id"] for l in lines}; idx = {k: v for k, v in idx.items() if k in keep}
for f in OUT.glob("*.mp3"):
    if f.name not in idx.values(): f.unlink()
idx_p.write_text(json.dumps(idx, ensure_ascii=False), "utf8"); print("完成", len(idx))
