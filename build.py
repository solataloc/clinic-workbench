# -*- coding: utf-8 -*-
"""
V9 Rev9 单文件工作台 · 组装脚本
--------------------------------------------------
职责：把 src/ 下的分片源码按固定顺序拼成一份**单文件 HTML**（零外链 / UTF-8 / CRLF）。

约定：
  · 分片源码一律用 LF 写（便于编辑与 diff），由本脚本统一转 CRLF 输出
  · 分片顺序由 PARTS 决定，缺一片即报错退出（不静默跳过）
  · 组装后跑结构闸门（script 数 / 外链数 / 体积 / 行数 / 遗留命名空间）

用法：python build.py
"""
import io
import os
import re
import sys
import hashlib

sys.stdout.reconfigure(encoding="utf-8", errors="replace")

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, "src")
OUT = os.path.join(HERE, "医美数字员工_V9_Rev9.html")

# 分片顺序（不可乱）：
#   00 头部 + CSS        → 05 DOM 骨架 + <script> 开标签
#   10 常量 → 20 数据 → 30 核心 → 40/50/60 三台视图 → 70 灵犀 → 80 UI 组件 → 90 启动
PARTS = [
    "00_head.html",
    "05_shell.html",
    "10_const.js",
    "20_data.js",
    "30_core.js",
    "40_consult.js",
    "50_doctor.js",
    "60_director.js",
    "70_lingxi.js",
    "75_patient.js",
    "80_ui.js",
    "85_img.js",
    "90_boot.js",
    "99_tail.html",
]

# 结构闸门（§12 D 类）
GATE = {
    "script_tags": 1,      # 只允许一个 <script>
    "external": 0,         # 零外链：src= / href= / @import / url(http
    "max_bytes": 1600 * 1024,
}

# 遗留命名空间黑名单：产物中出现任一 => 说明旧代码被夹带进来，直接失败
FORBIDDEN = [
    "__V9LX", "__V9B2", "__V9B2X", "__V9SYS", "__V9RESET", "__F7__",
    "window.V8", "V8.PERSIST", "V8.MOCKDB", "v9_mockdb_v1", "MOCKDB.entities",
]


def read_part(name):
    p = os.path.join(SRC, name)
    if not os.path.exists(p):
        raise SystemExit("[MISS] 分片缺失：%s" % name)
    with io.open(p, "r", encoding="utf-8", newline="") as f:
        return f.read()


def to_crlf(text):
    """任何换行统一成 CRLF（先把已存在的 CRLF 归一，避免产生 CR CR LF）。"""
    return text.replace("\r\n", "\n").replace("\r", "\n").replace("\n", "\r\n")


def main():
    chunks = []
    stats = []
    for name in PARTS:
        raw = read_part(name)
        body = to_crlf(raw)
        chunks.append(body)
        stats.append((name, len(raw), raw.count("\n") + (0 if raw.endswith("\n") else 1)))

    out = "".join(chunks)
    data = out.encode("utf-8")

    # ---------- 闸门 ----------
    fails = []
    n_script = len(re.findall(r"<script\b", out))
    if n_script != GATE["script_tags"]:
        fails.append("script 标签数 = %d，期望 %d" % (n_script, GATE["script_tags"]))

    # 静态外壳（剥掉 <script> 内容）必须零外链
    shell = re.sub(r"<script\b[^>]*>.*?</script>", "", out, flags=re.S)
    ext = 0
    ext += len(re.findall(r"\bsrc\s*=", shell))
    ext += len(re.findall(r"\bhref\s*=", shell))
    ext += len(re.findall(r"@import", shell))
    ext += len(re.findall(r"url\(\s*['\"]?", shell))
    if ext != GATE["external"]:
        fails.append("静态外壳外链数 = %d，期望 %d" % (ext, GATE["external"]))

    # 全文件不得出现会被抓取的外部 URL（仅放行 SVG 命名空间声明）
    urls = [u for u in re.findall(r"https?://[^\s\"')]+", out) if not u.startswith("http://www.w3.org/")]
    if urls:
        fails.append("出现外部 URL %d 处：%s" % (len(urls), ", ".join(urls[:3])))

    if len(data) > GATE["max_bytes"]:
        fails.append("体积 %d B 超限 %d B" % (len(data), GATE["max_bytes"]))

    hit = [k for k in FORBIDDEN if k in out]
    if hit:
        fails.append("夹带遗留命名空间：%s" % ", ".join(hit))

    # 关键锚点必须存在（防止分片被误删/顺序错）
    # 灵犀已改悬浮（§3.2）：锚点由 id="lingxi" 换为悬浮头像 id="lxFab"
    for key in ["window.__V9", "id=\"nav\"", "id=\"main\"", "id=\"lxFab\"", "id=\"drawer\""]:
        if key not in out:
            fails.append("缺关键锚点：%s" % key)

    with io.open(OUT, "w", encoding="utf-8", newline="") as f:
        f.write(out)

    # ---------- 报告 ----------
    print("=" * 62)
    for n, esz, nline in stats:
        print("  %-18s %8d B  %5d 行" % (n, esz, nline))
    print("-" * 62)
    print("  产物       : %s" % os.path.basename(OUT))
    print("  体积       : %d B (%.1f KB)" % (len(data), len(data) / 1024.0))
    print("  行数       : %d" % (out.count("\r\n") + 1))
    print("  md5        : %s" % hashlib.md5(data).hexdigest())
    print("  CRLF/LF    : %d / %d" % (out.count("\r\n"), out.count("\n") - out.count("\r\n")))
    print("  script 数  : %d" % n_script)
    print("  外壳外链数 : %d" % ext)
    print("=" * 62)

    if fails:
        print("[FAIL] 结构闸门未通过：")
        for f in fails:
            print("   - " + f)
        return 1
    print("[PASS] 结构闸门全绿")
    return 0


if __name__ == "__main__":
    sys.exit(main())
