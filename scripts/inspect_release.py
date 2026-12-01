"""Read-only credential/artifact inspection; reports paths/hashes, never secret values.

Reports stay in ignored handover/. This is a bounded pattern/exact-value check, not
a guarantee against every possible secret or sensitive document. No network requests.
Use --docker to additionally read existing image configuration/history and frontend files.
"""
from pathlib import Path
import base64
import io
import json
import re
import subprocess
import sys
import tarfile
import zipfile

ROOT = Path(__file__).resolve().parents[1]
PATTERNS = {
    "provider_key": re.compile(rb"(?:sk-(?:proj-|svcacct-)?[A-Za-z0-9_-]{20,}|sb_secret_[A-Za-z0-9_-]{16,}|AIza[A-Za-z0-9_-]{30,})"),
    "private_key": re.compile(rb"-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----"),
    "database_password_url": re.compile(rb"postgres(?:ql)?://[^\s:/]+:[^\s@/]+@"),
}
JWT = re.compile(rb"eyJ[A-Za-z0-9_-]{12,}\.[A-Za-z0-9_-]{12,}\.[A-Za-z0-9_-]{12,}")
PRIVATE_ID_MAP = ROOT / "memory/private-evidence/4.4.4/synthetic-id-map.json"


def current_kinds(data, values):
    found = kinds(data, values)
    # Optional local evidence stays ignored; no original identifier is emitted.
    if PRIVATE_ID_MAP.exists():
        originals = json.loads(PRIVATE_ID_MAP.read_text(encoding="utf-8"))
        if any(value.encode() in data for value in originals):
            found.append("unsanitized_owner_test_identifier")
    return sorted(set(found))


def run(*args):
    result = subprocess.run(args, cwd=ROOT, capture_output=True)
    if result.returncode:
        # Do not propagate arbitrary command output containing configuration.
        raise RuntimeError(f"{args[0]} {args[1]} failed (exit {result.returncode})")
    return result.stdout


def private_values():
    values = []
    for relative in ("backend/.env", "frontend/.env"):
        path = ROOT / relative
        if not path.exists():
            continue
        for line in path.read_text(encoding="utf-8-sig").splitlines():
            if not line.strip() or line.lstrip().startswith("#") or "=" not in line:
                continue
            key, value = line.split("=", 1)
            key, value = key.strip(), value.strip().strip("\"'")
            if value == "MY_GEMINI_API_KEY":
                continue  # Literal historical template placeholder, not a credential.
            if not key.startswith("VITE_") and ("SECRET" in key or key.endswith("_KEY")) and len(value) >= 16:
                values.append(value.encode())
    return values


def kinds(data, values):
    found = [name for name, pattern in PATTERNS.items() if pattern.search(data)]
    if any(value in data for value in values):
        found.append("current_private_credential")
    for match in JWT.finditer(data):
        try:
            segment = match.group().split(b".")[1]
            payload = json.loads(base64.urlsafe_b64decode(segment + b"=" * (-len(segment) % 4)))
            # Public anon project keys are intended for browser use; never treat
            # service_role or authenticated access tokens as public configuration.
            if payload.get("role") != "anon":
                found.append("non_anon_jwt")
        except (ValueError, TypeError):
            found.append("unclassified_jwt")
    return sorted(set(found))


def forbidden(name):
    path = Path(name)
    if path.as_posix().removeprefix("Meri_Comic/") == "backend/evaluation/results/.gitignore":
        return False  # Safe control file only; no evaluation data.
    blocked = {".git", "memory", "venv", ".venv", "node_modules", "runtime", "results",
               "dist", "build", "coverage", "__pycache__", ".pytest_cache", "handover"}
    return (any(p in blocked for p in path.parts) or
            (path.parent.as_posix().removeprefix("Meri_Comic/") == "backend/migrations" and path.name.startswith(("recover_", "reconcile_"))) or
            (path.name.startswith(".env") and path.name != ".env.example") or
            path.suffix.lower() in {".sqlite3", ".sqlite", ".db", ".log", ".zip", ".pyc"})


def scan(values):
    tracked = run("git", "ls-files", "-z").decode().split("\0")[:-1]
    untracked = run("git", "ls-files", "--others", "--exclude-standard", "-z").decode().split("\0")[:-1]
    ignored = run("git", "ls-files", "--others", "--ignored", "--exclude-standard", "--directory", "-z").decode().split("\0")[:-1]
    report = {"branch": run("git", "branch", "--show-current").decode().strip(),
              "head": run("git", "rev-parse", "HEAD").decode().strip(),
              "tracked_count": len(tracked), "untracked_count": len(untracked),
              "ignored_entries": ignored,
              "staged_paths": run("git", "diff", "--cached", "--name-only", "-z").decode().split("\0")[:-1],
              "tracked_forbidden_paths": [n for n in tracked if forbidden(n)],
              "working_findings": []}
    for name in tracked + untracked:
        path = ROOT / name
        if path.is_file():
            found = current_kinds(path.read_bytes(), values)
            if found:
                report["working_findings"].append({"path": name, "kinds": found})
    report["staged_findings"] = []
    report["staged_forbidden_paths"] = []
    for name in report["staged_paths"]:
        if forbidden(name) and name != "backend/evaluation/results/.gitignore":
            report["staged_forbidden_paths"].append(name)
        listed = run("git", "ls-files", "--stage", "--", name)
        if not listed:
            continue  # Staged deletion: no blob to inspect.
        found = current_kinds(run("git", "show", ":" + name), values)
        if found:
            report["staged_findings"].append({"path": name, "kinds": found})
    report["frontend_dist_findings"] = []
    dist = ROOT / "frontend/dist"
    report["frontend_dist_present"] = dist.exists()
    for path in dist.rglob("*") if dist.exists() else ():
        if path.is_file():
            found = kinds(path.read_bytes(), values)
            if found:
                report["frontend_dist_findings"].append({"path": str(path.relative_to(ROOT)), "kinds": found})

    # Inspect every unique reachable Git blob without displaying contents.
    objects = run("git", "rev-list", "--objects", "--all").splitlines()
    object_paths = {}
    for line in objects:
        oid, _, name = line.partition(b" ")
        object_paths[oid.decode()] = name.decode(errors="replace")
    batch = subprocess.Popen(["git", "cat-file", "--batch"], cwd=ROOT, stdin=subprocess.PIPE, stdout=subprocess.PIPE)
    count = 0
    history = []
    forbidden_history = []
    for oid, name in object_paths.items():
        batch.stdin.write(oid.encode() + b"\n")
        batch.stdin.flush()
        header = batch.stdout.readline().split()
        if len(header) != 3:
            raise RuntimeError("Unexpected git object header")
        data = batch.stdout.read(int(header[2]))
        batch.stdout.read(1)
        if header[1] != b"blob":
            continue
        count += 1
        found = kinds(data, values)
        if found or forbidden(name):
            commits = run("git", "log", "--all", "--format=%H", "--find-object=" + oid).decode().splitlines()
            item = {"path": name, "blob": oid, "change_commits": commits, "kinds": found}
            if found:
                history.append(item)
            if forbidden(name):
                forbidden_history.append(item)
    batch.stdin.close()
    batch.wait()
    report.update(history_blob_count=count, history_findings=history, history_forbidden_paths=forbidden_history)
    main_commits = run("git", "rev-list", "main").decode().splitlines()
    report["main_history_commit_count"] = len(main_commits)
    report["main_history_forbidden_paths"] = []
    for commit in main_commits:
        names = run("git", "ls-tree", "-r", "--name-only", commit).decode().splitlines()
        report["main_history_forbidden_paths"].extend({"commit": commit, "path": name} for name in names if forbidden(name))
    archive_path = ROOT / "handover/Meri_Comic_Phase_4_Supervisor_Review.zip"
    if archive_path.exists():
        with zipfile.ZipFile(archive_path) as archive:
            names = archive.namelist()
            report["zip"] = {"entries": len(names), "bytes": archive_path.stat().st_size,
                             "crc_valid": archive.testzip() is None,
                             "forbidden_paths": [n for n in names if forbidden(n)], "findings": []}
            for name in names:
                found = current_kinds(archive.read(name), values)
                if found:
                    report["zip"]["findings"].append({"path": name, "kinds": found})
    return report


def docker_scan(values):
    report = {"image_config_findings": [], "image_history_findings": [], "frontend_findings": []}
    for image in ("meri-comic-backend", "meri-comic-frontend"):
        config = run("docker", "image", "inspect", image)
        found = kinds(config, values)
        if found:
            report["image_config_findings"].append({"image": image, "kinds": found})
        history = run("docker", "image", "history", "--no-trunc", "--format", "{{json .CreatedBy}}", image)
        found = kinds(history, values)
        if found:
            report["image_history_findings"].append({"image": image, "kinds": found})
    container = run("docker", "compose", "ps", "-q", "frontend").decode().strip()
    if not container:
        raise RuntimeError("No running frontend container available for read-only copy")
    files = run("docker", "cp", container + ":/usr/share/nginx/html", "-")
    with tarfile.open(fileobj=io.BytesIO(files)) as archive:
        members = [m for m in archive.getmembers() if m.isfile()]
        report["frontend_file_count"] = len(members)
        for member in members:
            found = kinds(archive.extractfile(member).read(), values)
            if found:
                report["frontend_findings"].append({"path": member.name, "kinds": found})
    return report


if __name__ == "__main__":
    values = private_values()
    if "--docker" in sys.argv:
        try:
            result = docker_scan(values)
        except RuntimeError as error:
            result = {"blocker": str(error)}
        filename = "docker-security-inspection.json"
    else:
        result = scan(values)
        filename = "security-inspection.json"
    destination = ROOT / "handover" / filename
    destination.parent.mkdir(exist_ok=True)
    destination.write_text(json.dumps(result, indent=2), encoding="utf-8")
    if "--docker" in sys.argv:
        print(json.dumps(result, indent=2))
    else:
        print(json.dumps({key: result[key] for key in (
            "branch", "head", "tracked_count", "untracked_count", "staged_paths", "staged_findings", "staged_forbidden_paths",
            "tracked_forbidden_paths", "working_findings", "frontend_dist_findings",
            "history_blob_count", "history_findings", "main_history_commit_count",
            "main_history_forbidden_paths", "zip") if key in result}, indent=2))
        print("Full path-only inspection report retained privately in handover/.")
