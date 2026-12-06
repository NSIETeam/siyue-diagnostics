#!/usr/bin/env python3
"""把本地 git 跟踪的文件同步到 GitHub（走 Git Data API，一次提交）。

为什么不用 git push：本机代理对 git 的 fetch 会挂住，也没法先对齐远端历史；
GitHub 那边早期是用 Contents API 逐文件传的，历史与本地不同源。
这个脚本绕开历史，直接比 blob sha：只上传内容真的变了的文件，删掉远端多余的文件。

用法：
  GH_TOKEN=$(gh auth token) python3 scripts/push-github.py --repo NSIETeam/siyue-diagnostics \
      --branch main -m "提交说明"
  # 预演（不上传，只列差异）
  ... --dry-run
"""
import argparse, base64, json, os, subprocess, sys, urllib.error, urllib.request

API = "https://api.github.com"

def call(token, method, path, data=None):
    body = json.dumps(data).encode() if data is not None else None
    r = urllib.request.Request(API + path, data=body, method=method,
        headers={"Authorization": "Bearer " + token,
                 "Accept": "application/vnd.github+json",
                 "User-Agent": "siyue-push", "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(r, timeout=90) as resp:
            return json.load(resp)
    except urllib.error.HTTPError as e:
        sys.exit(f"HTTP {e.code} {method} {path}: {e.read().decode()[:400]}")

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
    a = ap.parse_args()
    token = os.environ.get("GH_TOKEN") or sys.exit("需要 GH_TOKEN")

    head = call(token, "GET", f"/repos/{a.repo}/git/ref/heads/{a.branch}")["object"]["sha"]
    base_tree = call(token, "GET", f"/repos/{a.repo}/git/commits/{head}")["tree"]["sha"]
    tree = call(token, "GET", f"/repos/{a.repo}/git/trees/{base_tree}?recursive=1")["tree"]
    remote = {e["path"]: e["sha"] for e in tree if e["type"] == "blob"}

    local = {}
    for path in git("ls-files").splitlines():
        if os.path.isfile(path):
            local[path] = blob_sha(path)

    changed = [p for p, s in local.items() if remote.get(p) != s]
    removed = [p for p in remote if p not in local]
    print(f"head {head[:8]}  本地 {len(local)}  远端 {len(remote)}")
    print(f"新增/修改 {len(changed)}，删除 {len(removed)}")
    for p in changed[:200]:
        print("  M", p)
    for p in removed[:50]:
        print("  D", p)
    if a.dry_run:
        return
    if not changed and not removed:
        print("没有差异"); return

    entries = []
    for i, path in enumerate(changed, 1):
        data = base64.b64encode(open(path, "rb").read()).decode()
        blob = call(token, "POST", f"/repos/{a.repo}/git/blobs", {"content": data, "encoding": "base64"})
        entries.append({"path": path, "mode": "100644", "type": "blob", "sha": blob["sha"]})
        print(f"  [{i}/{len(changed)}] {path} {blob['sha'][:8]}")
    for path in removed:
        entries.append({"path": path, "mode": "100644", "type": "blob", "sha": None})

    new_tree = call(token, "POST", f"/repos/{a.repo}/git/trees", {"base_tree": base_tree, "tree": entries})
    commit = call(token, "POST", f"/repos/{a.repo}/git/commits",
                  {"message": a.message, "tree": new_tree["sha"], "parents": [head]})
    call(token, "PATCH", f"/repos/{a.repo}/git/refs/heads/{a.branch}", {"sha": commit["sha"], "force": False})
    print("COMMIT", commit["sha"])

if __name__ == "__main__":
    main()
