"""Stage and archive the portable application and audited source tree."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
import shutil
import json
import os
import argparse

source = Path(__file__).resolve().parent.parent
base = Path(os.environ.get("NIKAYAR_BUILD_ROOT", source / ".local-build"))
version = json.loads((source / "package.json").read_text(encoding="utf-8"))["version"]
releases = base / "releases"
portable = releases / f"Nikayar-{version}-Portable"
target = Path(os.environ.get("CARGO_TARGET_DIR", source / "src-tauri/target"))
runtime = Path(os.environ.get("NIKAYAR_WEBVIEW_RUNTIME", base / "tools/webview2"))

def archive(directory, destination, prefix=""):
    with ZipFile(destination, "w", ZIP_DEFLATED, compresslevel=6) as z:
        for file in directory.rglob("*"):
            if not file.is_file():
                continue
            relative = file.relative_to(directory)
            if any(part in {"node_modules", "dist", "target", ".git", ".local-build", "data", "test-results", "__pycache__", "gen"} for part in relative.parts):
                continue
            z.write(file, str(Path(prefix) / relative).replace("\\", "/"))
    with ZipFile(destination) as z:
        bad = z.testzip()
        if bad:
            raise RuntimeError(f"Invalid ZIP member: {bad}")
    print(f"Verified {destination.name}: {destination.stat().st_size} bytes")

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("edition", choices=["portable", "installer", "source", "all"], default="all", nargs="?")
    edition = parser.parse_args().edition
    releases.mkdir(parents=True, exist_ok=True)
    if edition in {"portable", "all"}:
        portable.mkdir(parents=True, exist_ok=True)
        shutil.copy2(target / "release/nikayar.exe", portable / "Nikayar.exe")
        shutil.copytree(runtime, portable / "runtime", dirs_exist_ok=True)
        shutil.copytree(source / "docs", portable / "docs", dirs_exist_ok=True, ignore=shutil.ignore_patterns("PHASES.md", "TESTING.md", "reports"))
        for name in ["README.md", "CHANGELOG.md", "LICENSE", "THIRD_PARTY_NOTICES.md", "THIRD_PARTY_LICENSES.txt"]:
            shutil.copy2(source / name, portable / name)
        (portable / "Start-Nikayar.cmd").write_text('@echo off\nstart "" "%~dp0Nikayar.exe"\n', encoding="ascii")
        archive(portable, releases / f"Nikayar-{version}-Portable.zip", portable.name)
    if edition in {"installer", "all"}:
        installer = releases / f"Nikayar-{version}-Installer"
        installer.mkdir(parents=True, exist_ok=True)
        setup_name = f"Nikayar-{version}-Setup.exe"
        shutil.copy2(releases / setup_name, installer / setup_name)
        shutil.copy2(source / "README.md", installer / "README.md")
        shutil.copy2(source / "CHANGELOG.md", installer / "CHANGELOG.md")
        shutil.copy2(source / "docs/USER_GUIDE.fa.md", installer / "USER_GUIDE.fa.md")
        (installer / "Install-Nikayar.cmd").write_text(f'@echo off\nstart "" /wait "%~dp0{setup_name}" %*\n', encoding="ascii")
        archive(installer, releases / f"Nikayar-{version}-Installer.zip", installer.name)
    if edition in {"source", "all"}:
        archive(source, releases / f"Nikayar-{version}-Source-Docs.zip", f"Nikayar-{version}-Source")
