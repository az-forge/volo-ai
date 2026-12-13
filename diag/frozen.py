"""Temporary diagnostic: drive the released sidecar over its JSONL protocol."""
import json, os, subprocess, sys, threading, queue, time
exe, data_dir = sys.argv[1], sys.argv[2]
env = dict(os.environ, TTS_MCP_DATA_DIR=data_dir, TTS_MCP_APP_VERSION="0.3.0")
log = open(os.path.join(data_dir, "sidecar-stderr.log"), "wb")
p = subprocess.Popen([exe], stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=log, env=env, text=True, bufsize=1)
q = queue.Queue()
threading.Thread(target=lambda: [q.put(l) for l in p.stdout], daemon=True).start()
def ask(req, timeout=1800):
    p.stdin.write(json.dumps(req) + "\n"); p.stdin.flush()
    end = time.time() + timeout
    while time.time() < end:
        try:
            line = q.get(timeout=5)
        except queue.Empty:
            continue
        msg = json.loads(line)
        if msg.get("id") == req["id"] and msg.get("event") is None:
            print(req["type"], "->", json.dumps(msg)[:1500], flush=True); return msg
        if msg.get("event") == "progress" and msg.get("phase") in {"metadata","audio","transcribe","download"}:
            print("  progress", msg.get("phase"), flush=True)
    print(req["type"], "-> TIMEOUT", flush=True)
ask({"id": "0", "type": "prepare_model", "provider": "omnivoice"}, timeout=3000)
ask({"id": "1", "type": "status"})
ask({"id": "2", "type": "synthesize", "provider": "omnivoice", "text": "Hello there, this is a short test.", "language": "en", "format": "wav", "steps": 8})
ref = os.environ.get("DIAG_REF_AUDIO")
if ref:
    # voice=file without ref_text makes OmniVoice transcribe the reference with Whisper.
    ask({"id": "3", "type": "synthesize", "provider": "omnivoice", "voice": "file", "ref_audio": ref, "text": "This uses the cloned voice.", "language": "en", "format": "wav", "steps": 8})
for i, url in enumerate(sys.argv[3:]):
    ask({"id": f"t{i}", "type": "transcribe_video", "url": url, "source": "whisper"})
d = ask({"id": "9", "type": "get_diagnostics"})
p.stdin.close(); p.wait(timeout=60)
