"""Create and inspect a source-only ZIP, including untracked/ignored source."""
from pathlib import Path
import hashlib
import re
import zipfile

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "handover" / "Meri_Comic_Phase_4_Supervisor_Review.zip"
TREES = ("frontend/src", "frontend/public", "backend/app", "backend/tests",
         "backend/migrations", "backend/maintenance-examples", "backend/evaluation/scripts", "backend/evaluation/schemas",
         "backend/evaluation/prompts", "docs", "scripts")
FILES = ("README.md", "compose.yaml", ".gitignore",
         "frontend/Dockerfile", "frontend/.dockerignore", "frontend/nginx.conf",
         "frontend/.env.example", "frontend/.gitignore", "frontend/README.md",
         "frontend/package.json", "frontend/package-lock.json", "frontend/bun.lock", "frontend/index.html",
         "frontend/tsconfig.json", "frontend/vite.config.ts", "frontend/metadata.json",
         "backend/Dockerfile", "backend/.dockerignore", "backend/docker-start.py",
         "backend/.env.example", "backend/.gitignore", "backend/README.md",
         "backend/requirements.txt", "backend/requirements-dev.txt",
         "backend/evaluation/__init__.py", "backend/evaluation/README.md")
SUFFIXES = {".py", ".ts", ".tsx", ".js", ".jsx", ".css", ".html", ".json",
            ".md", ".sql", ".svg", ".png", ".jpg", ".jpeg", ".webp", ".ico",
            ".woff", ".woff2", ".ttf", ".txt", ".example"}
BLOCKED = {"__pycache__", "node_modules", "runtime", "results", "venv", ".venv",
           ".git", ".pytest_cache", "dist", "coverage", "memory"}
# Additional fail-closed check; never print matched content.
SECRET = re.compile(rb"(?:sk-(?:proj-|svcacct-)?[A-Za-z0-9_-]{20,}|sb_secret_[A-Za-z0-9_-]{16,}|eyJ[A-Za-z0-9_-]{12,}\.[A-Za-z0-9_-]{12,}\.[A-Za-z0-9_-]{12,}|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----)")


def permitted(path):
    relative = path.relative_to(ROOT)
    return (not any(part in BLOCKED for part in relative.parts)
            and not (relative.parent.as_posix() == "backend/migrations" and path.name.startswith(("recover_", "reconcile_")))
            and (not path.name.startswith(".env") or path.name == ".env.example")
            and not path.is_symlink())


def main():
    selected = set()
    for filename in FILES:
        path = ROOT / filename
        if not path.is_file():
            raise SystemExit(f"Required handover file missing: {filename}")
        selected.add(path)
    for directory in TREES:
        base = ROOT / directory
        if base.exists():
            selected.update(p for p in base.rglob("*") if p.is_file() and p.suffix.lower() in SUFFIXES and permitted(p))
    payloads = {}
    for path in sorted(selected):
        if not permitted(path):
            raise SystemExit("Unsafe handover path rejected")
        payload = path.read_bytes()
        if SECRET.search(payload):
            raise SystemExit(f"Credential-like content requires private review: {path.relative_to(ROOT).as_posix()}")
        payloads["Meri_Comic/" + path.relative_to(ROOT).as_posix()] = payload
    manifest = "".join(f"{hashlib.sha256(data).hexdigest()}  {name}\n" for name, data in payloads.items())
    payloads["Meri_Comic/HANDOVER_SHA256.txt"] = manifest.encode()
    OUTPUT.parent.mkdir(exist_ok=True)
    if OUTPUT.exists():
        raise SystemExit("Archive already exists; move it aside before rebuilding (no overwrite).")
    with zipfile.ZipFile(OUTPUT, "x", compression=zipfile.ZIP_DEFLATED) as archive:
        for name, payload in payloads.items():
            info = zipfile.ZipInfo(name, date_time=(2026, 12, 1, 0, 0, 0))
            info.compress_type = zipfile.ZIP_DEFLATED
            info.external_attr = 0o100644 << 16
            archive.writestr(info, payload)
    with zipfile.ZipFile(OUTPUT) as archive:
        if archive.testzip() is not None or set(archive.namelist()) != set(payloads):
            raise SystemExit("Archive inspection failed")
        for name, payload in payloads.items():
            if archive.read(name) != payload:
                raise SystemExit("Archive content verification failed")
    print(f"Inspected {len(payloads)} entries: {OUTPUT}")
    print(f"SHA256: {hashlib.sha256(OUTPUT.read_bytes()).hexdigest()}")
    print("Excluded real environment files, runtime/evaluation results, history, memory, caches and local dependencies.")


if __name__ == "__main__":
    main()
