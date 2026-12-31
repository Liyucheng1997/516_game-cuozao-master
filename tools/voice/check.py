"""用本机 faster-whisper 听写配音，列出和台词差得多的句子；加 fix 参数会删掉它们，再跑 gen.py 就会重配。"""
import difflib, json, os, re, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
ROOT = Path(__file__).resolve().parents[2]; AI = Path(r"F:\我的编程项目\123_AI视频自动化"); OUT = ROOT / "public" / "voice"
os.environ.setdefault("HF_HOME", str(AI / "models" / "huggingface")); os.environ["HF_HUB_OFFLINE"] = "1"; os.environ.setdefault("KMP_DUPLICATE_LIB_OK", "TRUE")

from faster_whisper import WhisperModel
from pypinyin import lazy_pinyin
lines = json.loads(subprocess.run(["node", "-e", "import('./src/game/data.js').then(m=>console.log(JSON.stringify(m.voiceLines())))"], cwd=ROOT, capture_output=True, encoding="utf-8", check=True).stdout)
idx = json.loads((OUT / "index.json").read_text("utf8")); size = sys.argv[1] if len(sys.argv) > 1 else "large-v3"
m = WhisperModel(size, device="cpu", compute_type="int8", cpu_threads=3, num_workers=1); py = lambda s: lazy_pinyin(re.sub(r"[^\u4e00-\u9fff]", "", s))
def job(l):
    seg, _ = m.transcribe(str(OUT / idx[l["id"]]), language="zh", beam_size=1); t = "".join(s.text for s in seg); return l, t, difflib.SequenceMatcher(None, py(l["text"]), py(t)).ratio()
SH = int(os.environ.get("SHARD", 0)); bad = 0; print("开始", SH, flush=True)
with ThreadPoolExecutor(1) as ex:
    for l, t, r in ex.map(job, [l for l in lines[SH::6] if l["id"] in idx and (OUT / idx[l["id"]]).exists()]):
        if r < .72: bad += 1; print(f"{r:.2f} {l['id']}: {l['text']} => {t}", flush=True); ("fix" in sys.argv) and (OUT / idx[l["id"]]).unlink()
print("可疑", bad, "/", len(lines[SH::6]), flush=True)
