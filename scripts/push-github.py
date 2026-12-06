#!/usr/bin/env python3
"""把本地 git 跟踪的文件同步到 GitHub（走 Git Data API，一次提交）。

为什么不用 git push：本机代理对 git 的 fetch 会挂住，也没法先对齐远端历史；
GitHub 那边早期是用 Contents API 逐文件传的，历史与本地不同源。
这个脚本绕开历史，直接比 blob sha：只上传内容真的变了的文件，删掉远端多余的文件。

两个工程上的细节：
  1. blob 并发上传（默认 10 路），4000+ 文件也能几分钟传完；
  2. tree 分批链式提交（每批 500 条），避免单次请求体过大被拒。

用法：
  GH_TOKEN=$(gh auth token) python3 scripts/push-github.py --repo NSIETeam/siyue-diagnostics \
      --branch main -m "提交说明"
  # 预演（不上传，只列差异）
  ... --dry-run
"""
import argparse
import base64
import json
import os
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed

API = "https://api.github.com"


def call(token, method, path, data=None, retries=4):
    body = json.dumps(data).encode() if data is not None else None
    for attempt in range(retries):
        r = urllib.request.Request(API + path, data=body, method=method,
            headers={"Authorization": "Bearer " + token,
                     "Accept": "application/vnd.github+json",
                     "User-Agent": "siyue-push", "Content-Type": "application/json"})
        try:
            with urllib.request.urlopen(r, timeout=120) as resp:
                return json.load(resp)
        except urllib.error.HTTPError as e:
            detail = e.read().decode()[:400]
            # 限流：等到窗口重置再试
            if e.code in (403, 429) and "rate limit" in detail.lower():
                reset = int(e.headers.get("X-RateLimit-Reset") or time.time() + 60)
                wait = max(5, reset - int(time.time()) + 2)
                print(f"  限流，等待 {wait}s ...", flush=True)
                time.sleep(min(wait, 120))
                continue
            if e.code in (502, 503, 504) and attempt < retries - 1:
                time.sleep(2 * (attempt + 1))
                continue
            raise RuntimeError(f"HTTP {e.code} {method} {path}: {detail}")
        except urllib.error.URLError as e:
            if attempt < retries - 1:
                time.sleep(2 * (attempt + 1))
                continue
            raise RuntimeError(f"网络错误 {method} {path}: {e}")
    raise RuntimeError(f"重试耗尽 {method} {path}")


def git(*args, binary=False):
    out = subprocess.run(["git", *args], capture_output=True, check=True).stdout
    return out if binary else out.decode().strip()


def blob_sha(path):
    return git("hash-object", path)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--repo", required=True)
    ap.add_argument("--branch", default="main")
    ap.add_argument("-m", "--message", required=True)
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--workers", type=int, default=10, help="blob 并发数")
    ap.add_argument("--batch", type=int, default=500, help="每批 tree 条目数")
    a = ap.parse_args()
    token = os.environ.get("GH_TOKEN") or sys.exit("需要 GH_TOKEN")

    head = call(token, "GET", f"/repos/{a.repo}/git/ref/heads/{a.branch}")["object"]["sha"]
    base_tree = call(token, "GET", f"/repos/{a.repo}/git/commits/{head}")["tree"]["sha"]
    tree = call(token, "GET", f"/repos/{a.repo}/git/trees/{base_tree}?recursive=1")["tree"]
    remote = {e["path"]: e["sha"] for e in tree if e["type"] == "blob"}

    local = {}
    # 直接读 index 里的 blob sha（git ls-files -s），比逐个 hash-object 快两个数量级
    for line in git("ls-files", "-s").splitlines():
        meta, _, path = line.partition("\t")
        parts = meta.split()
        if len(parts) < 2:
            continue
        mode, sha = parts[0], parts[1]
        if mode == "160000":  # submodule
            continue
        if os.path.isfile(path):
            local[path] = sha

    dirty = git("status", "--porcelain", "--untracked-files=no")
    if dirty:
        print("注意：存在未提交的改动，index 与工作区可能不一致（建议先 commit）")

    changed = [p for p, s in local.items() if remote.get(p) != s]
    removed = [p for p in remote if p not in local]
    print(f"head {head[:8]}  本地 {len(local)}  远端 {len(remote)}")
    print(f"新增/修改 {len(changed)}，删除 {len(removed)}")
    for p in changed[:200]:
        print("  M", p)
    if len(changed) > 200:
        print(f"  ... 其余 {len(changed) - 200} 个略")
    for p in removed[:50]:
        print("  D", p)
    if a.dry_run:
        return
    if not changed and not removed:
        print("没有差异")
        return

    # --- 并发上传 blob ---
    shas = {}
    lock = threading.Lock()
    done = [0]
    t0 = time.time()

    def upload(path):
        data = base64.b64encode(open(path, "rb").read()).decode()
        blob = call(token, "POST", f"/repos/{a.repo}/git/blobs",
                    {"content": data, "encoding": "base64"})
        with lock:
            shas[path] = blob["sha"]
            done[0] += 1
            if done[0] % 200 == 0 or done[0] == len(changed):
                print(f"  blob {done[0]}/{len(changed)}  {time.time()-t0:.0f}s", flush=True)
        return path

    if changed:
        with ThreadPoolExecutor(max_workers=a.workers) as ex:
            futures = [ex.submit(upload, p) for p in changed]
            for f in as_completed(futures):
                f.result()

    entries = [{"path": p, "mode": "100644", "type": "blob", "sha": shas[p]} for p in changed]
    entries += [{"path": p, "mode": "100644", "type": "blob", "sha": None} for p in removed]

    # --- 分批建 tree，链式以上一棵为 base ---
    chunk = max(1, a.batch)
    cur = base_tree
    total = len(entries)
    for i in range(0, total, chunk):
        part = entries[i:i + chunk]
        cur = call(token, "POST", f"/repos/{a.repo}/git/trees",
                   {"base_tree": cur, "tree": part})["sha"]
        print(f"  tree {min(i+chunk, total)}/{total}", flush=True)

    commit = call(token, "POST", f"/repos/{a.repo}/git/commits",
                  {"message": a.message, "tree": cur, "parents": [head]})
    call(token, "PATCH", f"/repos/{a.repo}/git/refs/heads/{a.branch}",
         {"sha": commit["sha"], "force": False})
    print("COMMIT", commit["sha"])


if __name__ == "__main__":
    main()
