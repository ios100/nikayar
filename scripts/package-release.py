"""Stage and archive the portable application and audited source tree."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
import shutil

base = Path(r"D:\nikayar")
source = base / "source"
releases = base / "releases"
portable = releases / "Nikayar-1.0.0-Portable"

def archive(directory, destination, prefix=""):
    with ZipFile(destination, "w", ZIP_DEFLATED, compresslevel=6) as z:
        for file in directory.rglob("*"):
            if not file.is_file():
                continue
            relative = file.relative_to(directory)
            if any(part in {"node_modules", "dist", "target", ".git", "data", "test-results", "__pycache__", "gen"} for part in relative.parts):
                continue
            z.write(file, str(Path(prefix) / relative).replace("\\", "/"))
    with ZipFile(destination) as z:
        bad = z.testzip()
        if bad:
            raise RuntimeError(f"Invalid ZIP member: {bad}")
    print(f"Verified {destination.name}: {destination.stat().st_size} bytes")

if __name__ == "__main__":
    portable.mkdir(parents=True, exist_ok=True)
    shutil.copy2(base / "build/target/release/nikayar.exe", portable / "Nikayar.exe")
    shutil.copytree(base / "tools/webview2", portable / "runtime", dirs_exist_ok=True)
    shutil.copytree(source / "docs", portable / "docs", dirs_exist_ok=True, ignore=shutil.ignore_patterns("PHASES.md", "TESTING.md", "reports"))
    for name in ["README.md", "LICENSE", "THIRD_PARTY_NOTICES.md", "THIRD_PARTY_LICENSES.txt"]:
        shutil.copy2(source / name, portable / name)
    (portable / "Start-Nikayar.cmd").write_text('@echo off\nsetlocal\nset "TEMP=%~dp0data\\temp"\nset "TMP=%~dp0data\\temp"\nif not exist "%TEMP%" mkdir "%TEMP%"\nstart "" "%~dp0Nikayar.exe"\n', encoding="ascii")
    archive(portable, releases / "Nikayar-1.0.0-Portable.zip", portable.name)
