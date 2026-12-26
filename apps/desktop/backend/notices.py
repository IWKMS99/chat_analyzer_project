"""Collect licences from the actual wheels and Cargo graph bundled for this OS."""

from importlib.metadata import distribution
from pathlib import Path
import json
import re
import subprocess
import sys
import sysconfig

from packaging.requirements import Requirement

ROOT = Path(__file__).resolve().parent
DEST = ROOT.parent / "runtime" / "chat-library"
NAME = re.compile(r"^(licen[cs]e|copyright|authors|copying|notice|thirdpartynotice)", re.I)


def text(path):
    return Path(path).read_text(encoding="utf-8", errors="replace").strip()


def python_notices():
    import av
    from av._core import library_meta

    pending = [
        line for line in text(ROOT / "requirements.txt").splitlines() if line.strip() and not line.startswith("#")
    ]
    collected = {}
    while pending:
        item = Requirement(pending.pop())
        if item.marker and not item.marker.evaluate():
            continue
        dist = distribution(item.name)
        name = dist.metadata["Name"]
        if name in collected:
            continue
        pending.extend(dist.requires or [])
        labels = dist.metadata.get_all("Project-URL", [])
        title = name + " " + dist.version
        body = [title, *labels]
        for file in dist.files or []:
            if NAME.match(file.name) and file.suffix.lower() not in {".py", ".pyc", ".dll", ".pyd", ".so"}:
                path = Path(dist.locate_file(file))
                if path.is_file() and path.stat().st_size < 8_000_000:
                    body.append(text(path))
        collected[name] = "\n".join(dict.fromkeys(body))

    prefix = Path(sys.base_prefix)
    docs = [
        prefix / "LICENSE.txt",
        Path(sysconfig.get_path("stdlib")) / "LICENSE.txt",
        prefix / "share" / "doc" / "python3.11" / "LICENSE.txt",
    ]
    python = next((text(path) for path in docs if path.is_file()), "https://docs.python.org/3.11/license.html")
    parts = [
        text(ROOT.parents[2] / "LICENSE"),
        "Python " + sys.version.split()[0] + "\n" + python,
        "PyAV " + av.__version__ + " · FFmpeg (shared libraries)\n"
        "https://github.com/PyAV-Org/PyAV\nhttps://ffmpeg.org/download.html\n" + json.dumps(library_meta, indent=2),
        "SQLCipher · https://github.com/sqlcipher/sqlcipher\n"
        "CTranslate2 · https://github.com/OpenNMT/CTranslate2\n"
        "Tokenizers · https://github.com/huggingface/tokenizers",
        *(path.stem + "\n" + text(path) for path in sorted((ROOT / "licenses").glob("*.txt"))),
        *(collected[key] for key in sorted(collected)),
    ]
    (DEST / "NOTICES.txt").write_text("\n\n".join(parts) + "\n", encoding="utf-8")


def rust_notices():
    def read(*command):
        return subprocess.check_output(command, text=True, encoding="utf-8", cwd=ROOT.parent / "src-tauri")

    target = next(line.split(": ", 1)[1] for line in read("rustc", "-vV").splitlines() if line.startswith("host: "))
    graph = json.loads(read("cargo", "metadata", "--locked", "--format-version", "1", "--filter-platform", target))
    ids = {entry["id"] for entry in graph["resolve"]["nodes"]}
    docs = {}
    components = []
    for pkg in graph["packages"]:
        if pkg["id"] not in ids or not pkg["source"]:
            continue
        path = Path(pkg["manifest_path"]).parent
        label = pkg["name"] + " " + pkg["version"]
        components.append(
            f"{label} ({pkg['license'] or 'see crate'}) · https://crates.io/crates/{pkg['name']}/{pkg['version']}"
        )
        candidates = sorted(p for p in path.iterdir() if NAME.match(p.name))
        if pkg["license_file"]:
            candidates.append(path / pkg["license_file"])
        for p in set(candidates):
            if p.is_file() and p.stat().st_size < 2_000_000:
                docs.setdefault(text(p), set()).add(label)
    entries = ["Rust · " + target, *components]
    for value in sorted(docs):
        entries.append("\n" + ", ".join(sorted(docs[value])) + "\n" + value)
    (DEST / "NOTICES-RUST.txt").write_text("\n".join(entries) + "\n", encoding="utf-8")


if __name__ == "__main__":
    if sys.argv[1:] == ["--rust"]:
        rust_notices()
    else:
        python_notices()
