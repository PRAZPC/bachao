"""Linux/WSL process ownership and health checks for the local workflow."""
from contextlib import contextmanager, suppress
from dataclasses import dataclass
import hashlib
from http.client import HTTPException
import json
import os
from pathlib import Path
import re
import signal
import subprocess
import sys
from tempfile import NamedTemporaryFile
import time
from urllib.error import HTTPError, URLError
from urllib.parse import quote, urlsplit
from urllib.request import HTTPRedirectHandler, ProxyHandler, Request, build_opener

if sys.platform == "linux":
    import fcntl

LOOPBACK = "127.0.0.1"
INSTANCE_HEADER = "X-Bachao-Dev-Instance"
METRO_PROJECT_HEADER = "X-React-Native-Project-Root"
PROCESS_TOKEN = "BACHAO_DEV_PROCESS_TOKEN"
WEB_ORIGIN = f"http://{LOOPBACK}:8081"


class DevError(Exception):
    """An actionable workflow failure safe to print."""


@dataclass(frozen=True)
class Service:
    name: str
    port: int
    endpoint: str
    startup_timeout: int = 90

    @property
    def url(self):
        return f"http://{LOOPBACK}:{self.port}"


BACKEND = Service("backend", 8000, "/api/health")
# Cold Metro startup can take longer when the checkout is on a Windows mount.
METRO = Service("metro", 8081, "/status", startup_timeout=300)
SERVICES = (BACKEND, METRO)


@dataclass(frozen=True)
class Result:
    status: str
    condition: str
    fix: str
    blocks: bool = False

    def show(self, name):
        effect = "blocks this target" if self.blocks else "does not block this target"
        print(f"[{self.status}] {name}: {self.condition} ({effect}). {self.fix}")


@dataclass(frozen=True)
class ServiceResult(Result):
    condition_kind: str = ""


def private_directory(path):
    path.mkdir(mode=0o700, exist_ok=True)
    if path.is_symlink() or not path.is_dir():
        raise DevError(f"{path} must be a real directory in this checkout.")


def exclusive_write(path, value):
    """Keep user files intact, including broken symlinks."""
    try:
        with path.open("x", encoding="utf-8") as file:
            if os.name == "posix":
                os.fchmod(file.fileno(), 0o600)
            file.write(value)
    except FileExistsError:
        return False
    return True


def check_platform():
    if sys.platform != "linux" or not hasattr(os, "pidfd_open"):
        raise DevError("Run the workflow with Python 3.11+ in Linux or WSL 2.")
    try:
        os.close(os.pidfd_open(os.getpid()))
        Path("/proc/net/tcp").read_bytes()
    except OSError as error:
        raise DevError("This Linux environment must provide pidfds and /proc/net/tcp. Use WSL 2 or a current Linux kernel.") from error


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def linux_http(url, headers=None):
    """Probe loopback directly, with no redirects or proxy environment."""
    request = Request(url, headers=headers or {})
    # Expo can resolve icon and runtime metadata on the first manifest request.
    timeout = 15 if headers and "expo-platform" in headers else 2
    try:
        with build_opener(ProxyHandler({}), NoRedirect()).open(request, timeout=timeout) as response:
            return response.status, response.headers, response.read(8192).strip()
    except HTTPError as error:
        error.close()
        return error.code, {}, b""
    except (URLError, OSError, HTTPException):
        return 0, {}, b""


def backend_health(body):
    try:
        return json.loads(body) == {"status": "ok"}
    except (ValueError, UnicodeError):
        return False


def instance_id(token):
    # Expose an identifier for the HTTP check without exposing the process ownership token.
    return hashlib.sha256(token.encode()).hexdigest()


def verify_http(service, fetch, marker=None, *, project_root=None):
    """Return a service-specific explanation, or None if the expected response arrived."""
    status, headers, body = fetch(service.url + service.endpoint)
    if not status:
        return "no HTTP response at " + service.url + service.endpoint
    if status != 200:
        return f"health endpoint returned HTTP {status}"
    if service == BACKEND:
        if not backend_health(body):
            return "expected the Bachao health JSON"
        if marker is not None and headers.get(INSTANCE_HEADER) != marker:
            return "health returned JSON but the isolated Bachao instance could not be verified"
    else:
        if body != b"packager-status:running":
            return "expected Metro's packager-status:running response"
        if project_root is not None:
            path = str(project_root)
            # The pinned Expo CLI sends a raw path. Newer versions use encodeURI.
            encoded_path = quote(path, safe=";/?:@&=+$,#-_.!~*'()")
            if headers.get(METRO_PROJECT_HEADER) not in (path, encoded_path):
                return "Metro answered but did not identify this checkout's Expo project"
        if marker is not None:
            code, _, manifest = fetch(service.url + "/", {
                "expo-platform": "android", "Accept": "application/expo+json",
            })
            try:
                config = json.loads(manifest)
                instance = config["extra"]["expoClient"]["extra"]["bachaoDevInstance"]
                bundle = urlsplit(config["launchAsset"]["url"])
            except (KeyError, TypeError, AttributeError, ValueError):
                return "Metro answered but did not return the Bachao Expo Go manifest"
            if code != 200 or instance != marker:
                return "Metro answered but its Bachao instance identity could not be verified"
            if bundle.scheme != "http" or bundle.netloc not in (
                f"{LOOPBACK}:{service.port}", f"localhost:{service.port}"
            ):
                return "the Expo Go manifest advertises a bundle outside the expected loopback port"
    return None


def managed_processes(token):
    marker = f"{PROCESS_TOKEN}={token}".encode()
    for proc in Path("/proc").iterdir():
        if not proc.name.isdecimal():
            continue
        try:
            if proc.stat().st_uid == os.getuid() and marker in (proc / "environ").read_bytes().split(b"\0"):
                yield proc
        except (PermissionError, ProcessLookupError, FileNotFoundError):
            continue


def owned_sockets(processes):
    sockets = set()
    for proc in processes:
        try:
            for fd in (proc / "fd").iterdir():
                with suppress(FileNotFoundError, PermissionError, ProcessLookupError):
                    match = re.fullmatch(r"socket:\[(\d+)\]", os.readlink(fd))
                    if match:
                        sockets.add(match[1])
        except (PermissionError, ProcessLookupError, FileNotFoundError):
            continue
    return sockets


def listeners():
    ports = {}
    for name in ("tcp", "tcp6"):
        table = Path("/proc/net", name)
        if not table.exists():
            continue
        for line in table.read_text().splitlines()[1:]:
            fields = line.split()
            if fields[3] == "0A":
                port = int(fields[1].split(":")[1], 16)
                ports.setdefault(port, set()).add(fields[9])
    return ports


def signal_owned(proc, token, sig):
    """Use a pidfd for the signal and recheck the token after opening it."""
    try:
        fd = os.pidfd_open(int(proc.name))
    except ProcessLookupError:
        return
    try:
        marker = f"{PROCESS_TOKEN}={token}".encode()
        if marker in (proc / "environ").read_bytes().split(b"\0"):
            signal.pidfd_send_signal(fd, sig)
    except (ProcessLookupError, FileNotFoundError, PermissionError):
        pass
    finally:
        os.close(fd)


# The bootstrap inherits the controller lock until exec. If the controller is killed
# during spawn, another command can only see the launch record after the child has
# the ownership token in /proc. Service processes do not retain the lock.
EXEC_BOOTSTRAP = (
    "import os, sys; "
    "os.set_inheritable(int(sys.argv[1]), False); "
    "os.execvp(sys.argv[2], sys.argv[2:])"
)


class Runtime:
    def __init__(self, directory, expo_root):
        self.directory = directory
        self.expo_root = expo_root
        self.logs = directory / "logs"

    @contextmanager
    def locked(self):
        check_platform()
        private_directory(self.directory)
        fd = os.open(self.directory / "lock", os.O_RDWR | os.O_CREAT | os.O_NOFOLLOW, 0o600)
        try:
            # A just-launched bootstrap can briefly retain the inherited lock
            # after the controller closes its copy.
            deadline = time.monotonic() + 1
            while True:
                try:
                    fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
                    break
                except BlockingIOError as error:
                    if time.monotonic() >= deadline:
                        raise DevError("Another development command is running. Retry when it finishes.") from error
                    time.sleep(0.05)
            yield fd
        finally:
            os.close(fd)

    def state(self, service):
        return self.directory / f"{service.name}.token"

    def token(self, service):
        path = self.state(service)
        if path.is_symlink():
            raise DevError(f"Invalid {service.name} state symlink. Inspect {path}.")
        try:
            value = path.read_text().strip()
        except FileNotFoundError:
            return None
        if not re.fullmatch(r"[a-f0-9]{64}", value):
            raise DevError(f"Invalid {service.name} state. Inspect {path} before recovering it.")
        return value

    def ownership_token(self, token):
        # A copied state file must not give another checkout ownership.
        return hashlib.sha256(os.fsencode(self.directory) + b"\0" + token.encode()).hexdigest()

    def log(self, service):
        return self.logs / f"{service.name}.log"

    def inspect(self, service):
        token = self.token(service)
        ports = listeners()
        processes = list(managed_processes(self.ownership_token(token))) if token else []
        listening = ports.get(service.port, set())
        sockets = owned_sockets(processes) if processes else set()
        path = self.log(service)
        if listening and not listening <= sockets:
            detail = verify_http(service, linux_http)
            condition = f"port {service.port} is occupied by an unverified process"
            if detail is None:
                condition += "; its HTTP response resembles the expected service"
            return ServiceResult("FAIL", condition, "Release the port from its owning terminal or checkout and retry.", True, "occupied")
        if not processes:
            return ServiceResult("FAIL", "stopped" + (" (stale launch record)" if token else ""),
                                 "Run python3 scripts/dev.py start.", True, "stopped")
        if not listening:
            other = sorted(port for port, inodes in ports.items() if inodes & sockets)
            detail = f"managed listener found on port(s) {', '.join(map(str, other))}" if other else "managed process has no listener"
            return ServiceResult("FAIL", detail, f"Check {path}; try restart after correcting the error.", True)
        if service == METRO:
            problem = verify_http(service, linux_http, project_root=self.expo_root)
        else:
            problem = verify_http(service, linux_http, instance_id(token))
        if problem:
            return ServiceResult("FAIL", problem, f"Check {path}; try restart after correcting the error.", True)
        if service == BACKEND:
            _, headers, _ = linux_http(service.url + service.endpoint, {"Origin": WEB_ORIGIN})
            if headers.get("Access-Control-Allow-Origin") != WEB_ORIGIN:
                return ServiceResult("FAIL", "the backend did not allow the local web origin",
                              f"Check {path} and rerun setup if the backend dependencies are missing.", True)
        return ServiceResult("PASS", f"managed service healthy on {service.url}", f"Log: {path}.")

    def needs_start(self, service):
        result = self.inspect(service)
        if result.status == "PASS":
            return False
        if result.condition_kind == "stopped":
            return True
        result.show(service.name)
        raise DevError(f"Resolve the {service.name} check before starting.")

    def spawn(self, service, command, cwd, env, lock_fd, token):
        private_directory(self.logs)
        log_fd = os.open(self.log(service), os.O_WRONLY | os.O_CREAT | os.O_APPEND | os.O_NOFOLLOW, 0o600)
        try:
            with os.fdopen(log_fd, "ab", buffering=0) as log:
                with NamedTemporaryFile(mode="w", dir=self.directory, delete=False) as state:
                    pending = Path(state.name)
                    try:
                        state.write(token + "\n")
                        state.close()
                        pending.replace(self.state(service))
                    finally:
                        pending.unlink(missing_ok=True)
                log.write(f"\n--- Starting {service.name} ---\n".encode())
                child_env = {**env, PROCESS_TOKEN: self.ownership_token(token),
                             "BACHAO_DEV_INSTANCE": instance_id(token)}
                return subprocess.Popen(
                    [sys.executable, "-c", EXEC_BOOTSTRAP, str(lock_fd), *command],
                    cwd=cwd, env=child_env, stdin=subprocess.DEVNULL, stdout=log,
                    stderr=subprocess.STDOUT, start_new_session=True, pass_fds=(lock_fd,),
                )
        except OSError as error:
            raise DevError(f"Could not launch {service.name}. Check {self.log(service)}.") from error

    def wait(self, service, process, timeout=None):
        deadline = time.monotonic() + (service.startup_timeout if timeout is None else timeout)
        result = None
        while time.monotonic() < deadline and process.poll() is None:
            result = self.inspect(service)
            if result.status == "PASS":
                result.show(service.name)
                return
            if result.condition_kind == "occupied":
                result.show(service.name)
                break
            time.sleep(0.35)
        exit_code = process.poll()
        detail = f"exited with status {exit_code}" if exit_code is not None else "did not become healthy"
        if exit_code is None and result is not None:
            detail += f" ({result.condition})"
        raise DevError(f"{service.name} {detail}. Review {self.log(service)}.")

    def stop(self, service):
        token = self.token(service)
        if token:
            owner = self.ownership_token(token)
            for sig, seconds in ((signal.SIGTERM, 5), (signal.SIGKILL, 2)):
                deadline = time.monotonic() + seconds
                signaled = set()
                while time.monotonic() < deadline:
                    processes = sorted(managed_processes(owner), key=lambda proc: int(proc.name))
                    if not processes:
                        self.state(service).unlink(missing_ok=True)
                        return
                    for proc in processes:
                        if proc not in signaled:
                            signal_owned(proc, owner, sig)
                            signaled.add(proc)
                    time.sleep(0.15)
            raise DevError(f"Managed {service.name} processes are still stopping. Retry stop.")
