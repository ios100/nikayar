"""Collect locally available license notices for the locked dependencies."""
from pathlib import Path
import json
import tomllib

root = Path(__file__).resolve().parent.parent
registry = Path(r"D:\nikayar\tools\cargo\registry\src\index.crates.io-1949cf8c6b5b557f")
out = ["NIKAYAR — THIRD-PARTY LICENSE TEXTS\n", "Generated from installed npm packages and locked Rust crates.\n"]

def collect(directory, label):
    if not directory.is_dir():
        return
    for file in sorted(directory.iterdir()):
        if file.is_file() and (file.name.upper().startswith(("LICENSE", "COPYING", "OFL", "UNLICENSE"))):
            try:
                content = file.read_text(encoding="utf-8", errors="replace")
                out.append(f"\n{'='*78}\n{label} — {file.name}\n{'='*78}\n{content}\n")
            except OSError:
                pass

lock = json.loads((root / "package-lock.json").read_text(encoding="utf-8"))
for name, package in lock.get("packages", {}).items():
    if name:
        collect(root / name, f"npm: {name.removeprefix('node_modules/')} {package.get('version', '')} ({package.get('license', 'see package')})")
for package in tomllib.loads((root / "src-tauri/Cargo.lock").read_text(encoding="utf-8"))["package"]:
    collect(registry / f"{package['name']}-{package['version']}", f"Rust: {package['name']} {package['version']}")
(root / "THIRD_PARTY_LICENSES.txt").write_text("\n".join(out), encoding="utf-8")
print(f"Collected {len(out)-2} license files")
