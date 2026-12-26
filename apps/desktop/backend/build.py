"""Freeze the local, stdio-only library engine into Tauri resources."""

from pathlib import Path
import subprocess
import sys

ROOT = Path(__file__).resolve().parent
subprocess.run(
    [
        sys.executable,
        "-m",
        "PyInstaller",
        "--clean",
        "--noconfirm",
        "--onedir",
        "--noupx",
        "--name",
        "chat-library",
        "--distpath",
        str(ROOT.parent / "runtime"),
        "--specpath",
        str(ROOT / "build"),
        "--workpath",
        str(ROOT / "build"),
        "--add-data",
        f"{ROOT / 'models.json'}:.",
        "--collect-data",
        "faster_whisper",
        "--collect-binaries",
        "ctranslate2",
        "--collect-binaries",
        "sqlcipher3",
        "--collect-binaries",
        "onnxruntime",
        "--exclude-module",
        "torch",
        "--exclude-module",
        "scipy",
        "--exclude-module",
        "matplotlib",
        "--exclude-module",
        "pandas",
        "--exclude-module",
        "tensorflow",
        "--exclude-module",
        "IPython",
        "--exclude-module",
        "pytest",
        "--exclude-module",
        "tkinter",
        str(ROOT / "service.py"),
    ],
    check=True,
    cwd=ROOT,
)

subprocess.run([sys.executable, str(ROOT / "notices.py")], check=True, cwd=ROOT)
