#!/usr/bin/env python3
"""Launch BattlefrontIII.exe, watch it, and record what really happened (Windows only, stdlib + ctypes).
Records: PID, exit code (with the Windows meaning), whether a window appeared, freezes (window not responding
> 8 s, via user32.IsHungAppWindow), the DLLs actually loaded (via tasklist /m), and the wall time.
On crash, freeze or early exit it runs rollback_to_baseline.py (unless --no-rollback) and exits 1.
usage:  python launch_probe.py [GAME_DIR] [--seconds 60] [--args "-windowed"] [--no-rollback]
Writes qa_harness/runs/<UTC time>.json. NOT tested on Windows by its author: verify the first run by eye."""
import argparse, ctypes, datetime, json, os, subprocess, sys, time

KNOWN = {0xC0000005: "ACCESS_VIOLATION (crash)", 0xC0000135: "DLL_NOT_FOUND", 0xC0000139: "ENTRYPOINT_NOT_FOUND ('Entry Point Not Found')",
         0xC000007B: "INVALID_IMAGE_FORMAT (32/64-bit mismatch)", 0xC0000409: "STACK_BUFFER_OVERRUN", 0xC00000FD: "STACK_OVERFLOW", 0xE06D7363: "C++ exception"}

def windows_of(pid):
    u = ctypes.windll.user32; out = []
    @ctypes.WINFUNCTYPE(ctypes.c_bool, ctypes.c_void_p, ctypes.c_void_p)
    def cb(hwnd, _):
        p = ctypes.c_ulong(); u.GetWindowThreadProcessId(hwnd, ctypes.byref(p))
        if p.value == pid and u.IsWindowVisible(hwnd): out.append(hwnd)
        return True
    u.EnumWindows(cb, 0)
    return out

def main():
    if os.name != "nt": sys.exit("launch_probe.py runs on Windows (the game's own OS).")
    ap = argparse.ArgumentParser()
    ap.add_argument("game_dir", nargs="?", default=".")
    ap.add_argument("--seconds", type=int, default=60)
    ap.add_argument("--args", default="")
    ap.add_argument("--freeze", type=float, default=8.0)
    ap.add_argument("--no-rollback", action="store_true")
    a = ap.parse_args()
    root = os.path.abspath(a.game_dir); exe = os.path.join(root, "BattlefrontIII.exe")
    t0 = time.time()
    proc = subprocess.Popen([exe, *a.args.split()], cwd=root)
    rec = {"started": datetime.datetime.now(datetime.timezone.utc).isoformat(), "pid": proc.pid, "args": a.args, "window": False, "freezes": [], "modules": []}
    hung_since = None; u = ctypes.windll.user32
    while time.time() - t0 < a.seconds and proc.poll() is None:
        wins = windows_of(proc.pid)
        if wins: rec["window"] = True
        hung = any(u.IsHungAppWindow(h) for h in wins)
        if hung and hung_since is None: hung_since = time.time()
        if not hung and hung_since is not None: rec["freezes"].append(round(time.time() - hung_since, 1)); hung_since = None
        if hung_since and time.time() - hung_since > a.freeze: rec["freezes"].append(round(time.time() - hung_since, 1)); break
        if not rec["modules"] and time.time() - t0 > 10:
            r = subprocess.run(["tasklist", "/m", "/fi", f"PID eq {proc.pid}", "/fo", "csv", "/nh"], capture_output=True, text=True)
            rec["modules"] = [m.strip() for line in r.stdout.splitlines() for m in line.split('","')[-1].strip('"').split(",") if m.strip()]
        time.sleep(0.5)
    code = proc.poll()
    if code is None: proc.terminate(); rec["result"] = "still running at the end (terminated by the probe)"
    else:
        c = code & 0xFFFFFFFF
        rec["exit_code"] = hex(c); rec["meaning"] = KNOWN.get(c, "normal exit" if c == 0 else "unknown")
        rec["result"] = "exited"
    rec["seconds"] = round(time.time() - t0, 1)
    bad = (code not in (None, 0)) or any(f > a.freeze for f in rec["freezes"]) or (rec["seconds"] < 5 and code is not None)
    rec["verdict"] = "FAIL" if bad else "PASS (process ran, no crash, no freeze > %ss)" % a.freeze
    os.makedirs(os.path.join(root, "qa_harness", "runs"), exist_ok=True)
    path = os.path.join(root, "qa_harness", "runs", datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%dT%H%M%SZ") + ".json")
    json.dump(rec, open(path, "w"), indent=1)
    print(json.dumps(rec, indent=1)); print("saved", path)
    if bad and not a.no_rollback:
        print("FAIL → rolling back"); subprocess.run([sys.executable, os.path.join(os.path.dirname(__file__), "rollback_to_baseline.py"), root])
    sys.exit(1 if bad else 0)

if __name__ == "__main__":
    main()
