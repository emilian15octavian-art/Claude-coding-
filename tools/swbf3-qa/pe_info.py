#!/usr/bin/env python3
"""PE facts for an exe/dll, stdlib only: x86 or x64, subsystem, timestamp, imported DLLs + functions, exports.
Use it to check that a hook/proxy DLL matches the game (a 64-bit dll can never load into a 32-bit exe, and a
proxy must export every function the game imports from the dll it replaces).
usage:  python pe_info.py BattlefrontIII.exe [--json] [--compare proxy.dll]"""
import datetime, json, struct, sys

MACHINE = {0x14C: "x86 (32-bit)", 0x8664: "x64 (64-bit)", 0xAA64: "ARM64"}

def parse(path):
    d = open(path, "rb").read()
    if d[:2] != b"MZ": raise ValueError("not a PE file (no MZ)")
    pe = struct.unpack_from("<I", d, 0x3C)[0]
    if d[pe:pe + 4] != b"PE\0\0": raise ValueError("no PE signature")
    machine, nsec, ts = struct.unpack_from("<HHI", d, pe + 4)
    opt_size = struct.unpack_from("<H", d, pe + 20)[0]
    opt = pe + 24
    magic = struct.unpack_from("<H", d, opt)[0]
    is64 = magic == 0x20B
    subsystem = struct.unpack_from("<H", d, opt + 68)[0]
    dd = opt + (112 if is64 else 96)
    exp_rva, _ = struct.unpack_from("<II", d, dd)
    imp_rva, _ = struct.unpack_from("<II", d, dd + 8)
    secs = []
    for i in range(nsec):
        o = opt + opt_size + i * 40
        name = d[o:o + 8].rstrip(b"\0").decode(errors="replace")
        vsize, va, rsize, raw = struct.unpack_from("<IIII", d, o + 8)
        secs.append((name, va, max(vsize, rsize), raw))
    def off(rva):
        for _, va, size, raw in secs:
            if va <= rva < va + size: return rva - va + raw
        return None
    def cstr(o):
        e = d.index(b"\0", o); return d[o:e].decode(errors="replace")
    imports = {}
    if imp_rva and off(imp_rva) is not None:
        o = off(imp_rva)
        while True:
            oft, _, _, name_rva, ft = struct.unpack_from("<IIIII", d, o)
            if not name_rva: break
            dll = cstr(off(name_rva)); funcs = []
            t = off(oft or ft)
            while t is not None:
                v = struct.unpack_from("<Q" if is64 else "<I", d, t)[0]
                if not v: break
                if v >> (63 if is64 else 31): funcs.append(f"#{v & 0xFFFF}")
                else: funcs.append(cstr(off(v & 0x7FFFFFFF) + 2))
                t += 8 if is64 else 4
            imports[dll] = funcs; o += 20
    exports = []
    if exp_rva and off(exp_rva) is not None:
        o = off(exp_rva)
        n_names = struct.unpack_from("<I", d, o + 24)[0]; names_rva = struct.unpack_from("<I", d, o + 32)[0]
        no = off(names_rva)
        for i in range(n_names): exports.append(cstr(off(struct.unpack_from("<I", d, no + 4 * i)[0])))
    return {"file": path, "machine": MACHINE.get(machine, hex(machine)), "pe32plus": is64,
            "subsystem": {2: "GUI", 3: "console"}.get(subsystem, subsystem),
            "built": datetime.datetime.fromtimestamp(ts, datetime.timezone.utc).isoformat(),
            "sections": [s[0] for s in secs], "imports": imports, "exports": exports}

def main():
    if len(sys.argv) < 2: sys.exit(__doc__)
    info = parse(sys.argv[1])
    if "--json" in sys.argv: print(json.dumps(info, indent=1)); return
    print(f"{info['file']}: {info['machine']}, {info['subsystem']}, built {info['built']}")
    print(f"sections: {', '.join(info['sections'])}")
    for dll, fns in info["imports"].items(): print(f"  imports {dll}: {len(fns)} ({', '.join(fns[:6])}{' …' if len(fns) > 6 else ''})")
    if info["exports"]: print(f"  exports: {len(info['exports'])} ({', '.join(info['exports'][:8])}…)")
    if "--compare" in sys.argv:
        other = parse(sys.argv[sys.argv.index("--compare") + 1])
        print(f"\nproxy {other['file']}: {other['machine']}")
        if other["machine"] != info["machine"]: print("  ✖ ARCH MISMATCH: this dll can never load into the exe (ERROR_BAD_EXE_FORMAT, 193)")
        base = other["file"].replace("\\", "/").split("/")[-1].lower()
        need = next((f for k, f in info["imports"].items() if k.lower() == base), [])
        missing = [f for f in need if f not in other["exports"]]
        print(f"  the exe imports {len(need)} function(s) from {base}; missing in proxy: {missing or 'none'}"
              + ("  → 'Entry Point Not Found' at launch" if missing else ""))

if __name__ == "__main__":
    main()
