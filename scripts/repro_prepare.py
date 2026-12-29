"""Run prepare_model omnivoice against a sidecar and print every line."""
import json, os, subprocess, sys, tempfile, threading, time
exe = sys.argv[1]
data = tempfile.mkdtemp(prefix="repro-")
env = dict(os.environ, TTS_MCP_DATA_DIR=data, TTS_MCP_TRACEBACK_AFTER="240")
p = subprocess.Popen([exe], stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, env=env, text=True, bufsize=1)
start = time.time()
done = []
def pump():
    n = 0
    for line in p.stdout:
        n += 1
        if '"p1"' in line and '"event"' not in line: done.append(line)
        if '"event"' in line and n % 50 and '"progress": 1' not in line and '"phase": "verify"' not in line:
            if n > 40: continue
        print(f"[{time.time()-start:7.1f}] {line.rstrip()[:400]}", flush=True)
threading.Thread(target=pump, daemon=True).start()
p.stdin.write(json.dumps({"id": "p1", "type": "prepare_model", "provider": "omnivoice"}) + "\n"); p.stdin.flush()
deadline = start + float(sys.argv[2] if len(sys.argv) > 2 else 900)
while time.time() < deadline and p.poll() is None:
    time.sleep(5)
    for root, _, files in os.walk(data):
        for f in files:
            fp = os.path.join(root, f)
            try: sz = os.path.getsize(fp)
            except OSError: continue
            if sz > 10_000_000: print(f"[{time.time()-start:7.1f}] file {fp[len(data):]} {sz}", flush=True)
    if done: print("REPLY", done[0]); break
print("elapsed", time.time() - start)
p.stdin.close(); time.sleep(3); p.kill()
