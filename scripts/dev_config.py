"""Prerequisites and process-local configuration for Bachao development."""
from dataclasses import dataclass
import json
import os
from pathlib import Path
import re
import secrets
import shutil
import subprocess
import sys
from urllib.parse import urlsplit

from dev_runtime import DevError, Result, exclusive_write, private_directory


@dataclass(frozen=True)
class Layout:
    root: Path

    def __post_init__(self):
        object.__setattr__(self, "root", self.root.resolve())

    @property
    def backend(self):
        return self.root / "backend"

    @property
    def workspace(self):
        return self.root / "frontend" / "app"

    @property
    def expo(self):
        return self.workspace / "apps" / "expo-app"

    @property
    def runtime(self):
        return self.root / ".bachao-dev"

    @property
    def data(self):
        return self.runtime / "data"

    @property
    def python(self):
        return self.backend / "venv" / "bin" / "python"

    @property
    def pin(self):
        return json.loads((self.workspace / "package.json").read_text())["packageManager"]

    @property
    def node_minimum(self):
        requirement = json.loads((self.workspace / "package.json").read_text())["engines"]["node"]
        match = re.fullmatch(r">=(\d+(?:\.\d+){0,2})", requirement)
        if not match:
            raise DevError("Update the development command for the workspace's new Node.js version requirement.")
        return tuple(map(int, match[1].split(".")))

    @property
    def sdk(self):
        catalog = (self.workspace / "pnpm-workspace.yaml").read_text()
        match = re.search(r'^  ["\']?expo["\']?:\s*["\']?[~^]?(\d+)\.', catalog, re.M)
        if not match:
            raise DevError("Couldn't read the Expo SDK from the workspace catalog.")
        return tuple(map(int, match[1].split(".")))


SETUP = "Run python3 scripts/dev.py setup."
APP_ENV = {
    "EXPO_PUBLIC_API_URL": "http://127.0.0.1:8000",
    "EXPO_PUBLIC_API_PREFIX": "/api",
    "EXPO_PUBLIC_WS_URL": "ws://127.0.0.1:8000",
    "EXPO_PUBLIC_SMS_FORWARDING_RECEIVER": "",
}
BACKEND_ENV = {
    "API_PREFIX": "/api",
    "DEBUG": "True",
    "ALLOWED_ORIGINS": "http://127.0.0.1:8081,http://localhost:8081",
    "DATABASE_URL": "sqlite:///./bachao.db",
    "ALGORITHM": "HS256",
    "ACCESS_TOKEN_EXPIRE_MINUTES": "1440",
    "EXPOSE_ERROR_DETAILS": "False",
    "BACHAO_DEV_OTP": "1",
}
SECRET_NAMES = ("SECRET_KEY", "SMS_INGRESS_SECRET")
TOOL_TIPS = {
    "git": "Install Git in Linux/WSL.",
    "python3": "Install Python 3.11+ and its venv package in Linux/WSL.",
    "node": "Install a supported Node.js release in Linux/WSL.",
}


def captured(args, cwd=None, timeout=12):
    try:
        return subprocess.run(args, cwd=cwd, capture_output=True, text=True, errors="replace",
                              timeout=timeout, check=False)
    except (OSError, subprocess.TimeoutExpired):
        return None


def output(args, cwd=None):
    result = captured(args, cwd=cwd)
    return result.stdout.strip() if result and result.returncode == 0 else ""


def which(name):
    return shutil.which(name)


def system_checks(layout):
    for name, test, requirement in (
        ("git", ["--version"], r"git version (\d+(?:\.\d+)+)"),
        ("python3", ["--version"], r"Python (\d+(?:\.\d+)+)"),
        ("node", ["--version"], r"v(\d+(?:\.\d+)+)"),
    ):
        executable = which(name)
        match = re.match(requirement, output([executable, *test])) if executable else None
        if not match:
            yield name, Result("FAIL", "missing or not runnable in Linux/WSL", TOOL_TIPS[name], True)
            continue
        version = match[1]
        parts = tuple(map(int, version.split(".")))
        if name == "python3" and parts[:2] < (3, 11):
            yield name, Result("FAIL", f"found {version}; the workflow needs Python 3.11+", TOOL_TIPS[name], True)
        elif name == "node" and parts < layout.node_minimum:
            yield name, Result("FAIL", f"found {version}; the workspace requires Node >= {'.'.join(map(str, layout.node_minimum))}", TOOL_TIPS[name], True)
        else:
            yield name, Result("PASS", f"found {version}", "No action needed.")


def package_manager(layout):
    name, version = layout.pin.split("@", 1)
    corepack = which("corepack")
    direct = which(name)
    observed = None
    for command in ([corepack, layout.pin] if corepack else [], [direct] if direct else []):
        if command:
            actual = output([*command, "--version"], layout.workspace)
            if actual == version:
                return command, Result("PASS", f"{name} {version} via {Path(command[0]).name}", "No action needed.")
            if re.fullmatch(r"\d+(\.\d+)+", actual):
                observed = actual
    tip = f"Install Corepack for your Node release or put {name} {version} on your Linux PATH."
    detail = f"found {name} {observed}; expected {version}" if observed else f"neither Corepack nor direct {name} supplied {version}"
    return [], Result("FAIL", detail, tip, True)


def dependency_checks(layout, pnpm):
    version = output([str(layout.python), "--version"]) if layout.python.is_file() else ""
    if not re.fullmatch(r"Python \d+(\.\d+)+", version):
        yield "Python virtual environment", Result("FAIL", "backend/venv/bin/python is missing or unusable", SETUP, True)
        yield "Backend dependencies", Result("SKIP", "virtual environment unavailable", SETUP)
    else:
        yield "Python virtual environment", Result("PASS", version, "No action needed.")
        requirements = layout.backend / "requirements.txt"
        script = (
            "import importlib.metadata as m, pathlib, sys\n"
            "wanted = [line.strip().split('==') for line in pathlib.Path(sys.argv[1]).read_text().splitlines() "
            "if line.strip() and not line.lstrip().startswith('#')]\n"
            "for name, version in wanted:\n"
            "    try:\n"
            "        if m.version(name) != version: print(name)\n"
            "    except m.PackageNotFoundError: print(name)\n"
        )
        result = captured([str(layout.python), "-I", "-c", script, str(requirements)])
        if result and result.returncode == 0 and not result.stdout.strip():
            yield "Backend dependencies", Result("PASS", "installed versions match requirements.txt", "No action needed.")
        else:
            names = result.stdout.split() if result else []
            safe_names = [name for name in names if re.fullmatch(r"[\w.-]+", name)]
            detail = ", ".join(safe_names[:5]) if safe_names else "unable to verify installed versions"
            yield "Backend dependencies", Result("FAIL", f"missing or unpinned dependencies: {detail}", SETUP, True)
    version = output(["node", "-p", "require('expo/package.json').version"], layout.expo) if which("node") else ""
    cli = output([*pnpm, "exec", "expo", "--version"], layout.expo) if pnpm and version else ""
    if re.fullmatch(rf"{layout.sdk}\.\d+\.\d+", version) and re.fullmatch(r"\d+(\.\d+)+", cli):
        yield "Expo CLI and frontend dependencies", Result("PASS", f"workspace Expo {version}, CLI {cli}", "No action needed.")
    else:
        yield "Expo CLI and frontend dependencies", Result("FAIL", f"workspace Expo SDK {layout.sdk} or its CLI is missing", SETUP, True)


def report(checks):
    blocked = False
    for name, result in checks:
        result.show(name)
        blocked |= result.blocks
    return blocked


def expo_environment(*, smoke=False, sms_draft=False):
    env = {key: value for key, value in os.environ.items()
           if not key.startswith(("EXPO_", "REACT_NATIVE_", "BACHAO_DEV_"))
           and key not in ("CI", "NODE_OPTIONS", "NODE_PATH", "RCT_METRO_PORT")}
    return {**env, **APP_ENV, "EXPO_PUBLIC_BACHAO_LOCAL_SMOKE": "1" if smoke else "0",
            "EXPO_PUBLIC_BACHAO_LOCAL_SMS_DRAFT": "1" if sms_draft or smoke else "0",
            "EXPO_NO_DOTENV": "1", "EXPO_NO_TELEMETRY": "1", "EXPO_OFFLINE": "1",
            "NODE_ENV": "development", "BABEL_ENV": "development", "BROWSER": "none"}


def dotenv_values(path, names):
    if not path.is_file():
        return []
    matches = []
    for line in path.read_text(encoding="utf-8-sig").splitlines():
        match = re.match(r"\s*(?:export\s+)?(\w+)\s*=\s*(.*)", line)
        if match and match[1].upper() in names:
            value = re.split(r"\s+#", match[2], maxsplit=1)[0].strip()
            if len(value) >= 2 and value[0] in ("'", '"') and value[-1] == value[0]:
                value = value[1:-1]
            matches.append((match[1].upper(), value))
    return matches


def local_endpoint(value, scheme):
    try:
        parts = urlsplit(value)
        return (parts.scheme == scheme and parts.hostname in ("localhost", "127.0.0.1")
                and parts.port == 8000 and not parts.username and not parts.password
                and parts.path in ("", "/") and not parts.query and not parts.fragment
                and parts.netloc in ("127.0.0.1:8000", "localhost:8000"))
    except ValueError:
        return False


def app_checks(layout):
    paths = [layout.expo / name for name in (".env", ".env.local", ".env.development", ".env.development.local")]
    if not paths[0].is_file():
        yield "App .env", Result("FAIL", "missing from the Expo app", SETUP, True)
    configured = [(key, value, path.name) for path in paths for key, value in dotenv_values(path, APP_ENV)]
    configured += [(key, os.environ[key], "shell") for key in APP_ENV if key in os.environ]
    rules = {
        "EXPO_PUBLIC_API_URL": (lambda v: local_endpoint(v, "http"), "http://127.0.0.1:8000"),
        "EXPO_PUBLIC_WS_URL": (lambda v: local_endpoint(v, "ws"), "ws://127.0.0.1:8000"),
        "EXPO_PUBLIC_API_PREFIX": (lambda v: v == "/api", "/api"),
        "EXPO_PUBLIC_SMS_FORWARDING_RECEIVER": (lambda v: not v, "empty"),
    }
    for key, (valid, expected) in rules.items():
        values = [(value, source) for name, value, source in configured if name == key]
        bad_sources = sorted({source for value, source in values if not valid(value)})
        if bad_sources and key != "EXPO_PUBLIC_SMS_FORWARDING_RECEIVER":
            yield key, Result("FAIL", f"non-local or invalid value in {', '.join(bad_sources)}",
                              f"Set {expected} in the app dotenv files or unset the shell variable.", True)
        elif bad_sources:
            yield key, Result("WARN", f"configured recipient in {', '.join(bad_sources)} is disabled; effective value is empty",
                              "Use --sms-draft for a recipient-free draft with device location. Clear the configured recipient for manual local runs.")
        elif len(values) > 1:
            issue = "conflicting" if len({value for value, _ in values}) > 1 else "duplicate"
            yield key, Result("WARN", f"{issue} definitions found; effective value is {expected}",
                              "Keep one definition in the app .env and remove stale shell overrides.")
        else:
            yield key, Result("PASS", f"effective value is {expected}", "Expo dotenv is disabled for this workflow.")


def validate_data(layout):
    data = layout.data
    if data.is_symlink() or not data.is_dir() or not os.access(data, os.W_OK | os.X_OK):
        raise DevError("The dedicated data directory is missing, linked, or not writable. Check .bachao-dev/data and rerun setup.")
    if os.path.lexists(data / ".env"):
        raise DevError("Unexpected .bachao-dev/data/.env. Keep it outside the runtime directory and rerun doctor.")
    for name in ("bachao.db", "bachao.db-journal", "bachao.db-shm", "bachao.db-wal", "secrets.json"):
        path = data / name
        if os.path.lexists(path) and (path.is_symlink() or not path.is_file() or
                                      path.stat().st_nlink != 1 or not os.access(path, os.W_OK)):
            raise DevError(f"Unsafe or unwritable .bachao-dev/data/{name}. Check that it is a private regular file.")
    uploads = data / "uploads"
    if os.path.lexists(uploads) and (uploads.is_symlink() or not uploads.is_dir() or
                                     not os.access(uploads, os.W_OK | os.X_OK)):
        raise DevError("The isolated uploads directory is linked or unwritable. Check .bachao-dev/data/uploads.")
    if any(path.is_symlink() for path in uploads.rglob("*")):
        raise DevError("An isolated upload path is a symlink. Keep all test uploads inside .bachao-dev/data/uploads.")
    database = data / "bachao.db"
    if database.exists() and database.stat().st_size:
        with database.open("rb") as file:
            if file.read(16) != b"SQLite format 3\0":
                raise DevError("The dedicated bachao.db is not SQLite. Inspect it before starting; your data was retained.")
    try:
        keys = json.loads((data / "secrets.json").read_text())
    except (ValueError, OSError) as error:
        raise DevError("Missing or invalid local signing configuration. Check .bachao-dev/data/secrets.json and run setup if missing.") from error
    if not isinstance(keys, dict) or any(
        not isinstance(keys.get(key), str) or not re.fullmatch(r"[A-Za-z0-9_-]{43}", keys[key])
        for key in SECRET_NAMES
    ) or keys[SECRET_NAMES[0]] == keys[SECRET_NAMES[1]]:
        raise DevError("Missing, placeholder, or invalid local secrets. Move the invalid secrets.json aside and rerun setup.")
    return {key: keys[key] for key in SECRET_NAMES}


def backend_environment(keys):
    managed = set(BACKEND_ENV) | set(SECRET_NAMES)
    env = {key: value for key, value in os.environ.items()
           if key.upper() not in managed and not key.startswith(("PYTHON", "UVICORN_", "BACHAO_DEV_"))}
    return {**env, **BACKEND_ENV, **keys, "PYTHONNOUSERSITE": "1", "PYTHONUNBUFFERED": "1"}


def backend_checks(layout):
    names = set(BACKEND_ENV) | set(SECRET_NAMES)
    values = dotenv_values(layout.backend / ".env", names)
    values += [(key.upper(), value) for key, value in os.environ.items() if key.upper() in names]
    for key in sorted({name for name, _ in values}):
        found = [value for name, value in values if key == name]
        if len(found) > 1:
            yield f"Manual backend {key}", Result("WARN", "multiple definitions are ignored by the managed backend",
                                                 "Review backend/.env and shell variables before a manual run.")
        if key in SECRET_NAMES and any(len(value) < 32 or value.startswith(("change-me", "your-secret")) for value in found):
            yield f"Manual backend {key}", Result("WARN", "a missing or placeholder secret is configured for manual runs",
                                                 "Use securely generated secrets if starting the backend manually.")
        if key == "DATABASE_URL" and any(not value.startswith("sqlite:///") for value in found):
            yield "Manual backend DATABASE_URL", Result("WARN", "external or invalid database configuration is ignored",
                                                        "Use the managed workflow for isolated SQLite.")
    try:
        validate_data(layout)
    except (DevError, OSError, UnicodeError) as error:
        detail = str(error) if isinstance(error, DevError) else "could not read dedicated data/configuration"
        yield "Backend isolation", Result("FAIL", detail, SETUP, True)
        return
    yield "Backend isolation", Result("PASS", "dedicated SQLite and uploads in .bachao-dev/data; local secrets present",
                                      "backend/.env and database shell settings are superseded.")
    yield "Backend settings", Result("PASS", "effective API prefix /api, local CORS, development OTP and hidden error details",
                                     "These settings apply to the managed backend.")


def initialize_config(layout):
    private_directory(layout.data)
    exclusive_write(layout.data / "secrets.json",
                    json.dumps({key: secrets.token_urlsafe(32) for key in SECRET_NAMES}) + "\n")
    exclusive_write(layout.expo / ".env", (layout.expo / ".env.template").read_text())
    validate_data(layout)


def install(args, directory, label, timeout):
    try:
        subprocess.run(args, cwd=directory, check=True, timeout=timeout)
    except subprocess.CalledProcessError as error:
        raise DevError(f"{label} failed (exit {error.returncode}); review the installer output above.") from error
    except subprocess.TimeoutExpired as error:
        raise DevError(f"{label} exceeded {timeout} seconds. Check registry connectivity and retry setup.") from error
    except OSError as error:
        raise DevError(f"Could not run {label}. Check executable permissions and tool installation.") from error


def setup(layout, pnpm):
    venv = layout.python.parents[1]
    python = str(layout.python)
    if not layout.python.is_file():
        if os.path.lexists(venv):
            raise DevError("backend/venv exists without a Linux Python interpreter. Move the incomplete venv aside and retry setup.")
        install(["python3", "-m", "venv", str(venv)], layout.backend, "venv creation (install python3-venv if missing)", 120)
    else:
        prefix = output([python, "-I", "-c",
                         "import sys; print(sys.prefix) if sys.prefix != sys.base_prefix else None"])
        if not prefix or Path(prefix).resolve() != venv.resolve():
            raise DevError("backend/venv/bin/python does not use backend/venv. Move the incomplete venv aside and retry setup.")
        if not output([python, "-I", "-m", "pip", "--version"]):
            install([python, "-I", "-m", "ensurepip", "--upgrade"], layout.backend,
                    "pip recovery in backend/venv (install the matching Python venv package if ensurepip is unavailable)", 120)
    install([python, "-I", "-m", "pip", "install", "-r", "requirements.txt"],
            layout.backend, "backend dependency installation", 600)
    install([*pnpm, "install", "--frozen-lockfile"], layout.workspace, "frozen pnpm installation", 900)
    initialize_config(layout)
