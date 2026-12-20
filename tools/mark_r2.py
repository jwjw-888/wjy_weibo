#!/usr/bin/env python3
"""把 archive 报告里「已上传」或「已存在」的图，从 posts.json 拿掉 r2:false，「查看原图」就改连 R2。
用法（在 repo 根目录）：
  python3 tools/mark_r2.py                      # 读 tools/archive_report.json
  python3 tools/mark_r2.py <报告档>              # 指定报告档
之后执行：python3 tools/bundle.py && python3 tools/en/build.py（确认 missing 0），再提交推送。
失败的图保留 r2:false，不会被改。
"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
POSTS = ROOT / "public" / "data" / "posts.json"
report_path = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "tools" / "archive_report.json"
rep = json.loads(report_path.read_text(encoding="utf-8"))
ok = set(rep.get("uploaded", [])) | set(rep.get("skipped", []))

raw = POSTS.read_text(encoding="utf-8")
d = json.loads(raw)
posts = d["posts"] if isinstance(d, dict) else d
n = 0
for p in posts:
    for x in p.get("pics", []):
        if x.get("src") in ok and x.get("r2") is False:
            del x["r2"]
            n += 1
POSTS.write_text(json.dumps(d, ensure_ascii=False, indent=2) + ("\n" if raw.endswith("\n") else ""), encoding="utf-8")
print(f"报告内已存进 R2 的图：{len(ok)}；本次拿掉 r2:false：{n}；失败留待下次：{len(rep.get('failed', []))}")
