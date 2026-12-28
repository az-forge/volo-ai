import json
import sys

rows = [json.loads(line) for line in open(sys.argv[1], encoding="utf-8")]
print("| version | scenario | step | RSS GB | peak GB |")
print("|---|---|---|---|---|")
for r in rows:
    extra = f" (mps {r['mps_driver_gb']})" if "mps_driver_gb" in r else ""
    print(f"| {r['label']} | {r['scenario']} | {r['step']} | {r['rss_gb']}{extra} | {r['peak_gb']} |")
