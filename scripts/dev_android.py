"""Windows localhost and serial-scoped Android operations from WSL."""
from email.parser import BytesHeaderParser
import os
from pathlib import Path
import re

from dev_config import captured, output, which
from dev_runtime import BACKEND, DevError, Result, SERVICES, instance_id, verify_http

EXPO_GO = "host.exp.exponent"
EXPO_URL = "exp://127.0.0.1:8081/--/launch"
REVERSE_PORTS = ("tcp:8000", "tcp:8081")
ADB_TIP = "Install Windows Platform-Tools or set BACHAO_ADB to the full Windows adb.exe path."
DEVICE_TIP = ("Unlock the phone, enable Wireless debugging, and use reconnect --connect IP:PORT "
              "with the current address on the main debugging screen.")
WINDOWS_TIP = ("Check Windows localhost access and WSL 2 localhost forwarding. "
               "See the README troubleshooting table.")

DISCOVER_ADB = r'''
$fromPath = Get-Command adb.exe -CommandType Application -ErrorAction SilentlyContinue |
    Select-Object -First 1 -ExpandProperty Source
$candidates = @($fromPath)
foreach ($root in @($env:ANDROID_SDK_ROOT, $env:ANDROID_HOME)) {
    if ($root) { $candidates += Join-Path $root 'platform-tools\adb.exe' }
}
if ($env:LOCALAPPDATA) {
    $candidates += Join-Path $env:LOCALAPPDATA 'Android\Sdk\platform-tools\adb.exe'
}
foreach ($file in $candidates) {
    if ($file -and (Test-Path -LiteralPath $file -PathType Leaf)) {
        [Console]::OutputEncoding = [Text.Encoding]::UTF8
        [Console]::WriteLine($file)
        exit 0
    }
}
exit 1
'''


def windows_path(value):
    if not value:
        return None
    path = output(["wslpath", "-u", value]) if not value.startswith("/") else value
    return path if path and Path(path).is_file() else None


def windows_tool(name, fallback):
    return which(name) or windows_path("C:\\Windows\\System32\\" + fallback)


class Windows:
    def __init__(self):
        self.powershell = windows_tool("powershell.exe", r"WindowsPowerShell\v1.0\powershell.exe")
        self.curl = windows_tool("curl.exe", "curl.exe")

    def check(self):
        if not which("wslpath") or not self.powershell or not self.curl:
            return Result("FAIL", "wslpath, Windows PowerShell or Windows curl.exe is unavailable", WINDOWS_TIP, True)
        actual = output([self.powershell, "-NoProfile", "-NonInteractive", "-Command", "[Console]::WriteLine('interop')"])
        if actual != "interop":
            return Result("FAIL", "Windows PowerShell could not run through WSL interoperability", WINDOWS_TIP, True)
        return Result("PASS", "WSL can execute Windows PowerShell and found curl.exe", "No action needed.")

    def fetch(self, url, headers=None):
        if not self.curl:
            return 0, {}, b""
        timeout = 15 if headers and "expo-platform" in headers else 3
        command = [self.curl, "-q", "--noproxy", "*", "--silent", "--show-error", "--include",
                   "--connect-timeout", "2", "--max-time", str(timeout), "--max-filesize", "8192"]
        for name, value in (headers or {}).items():
            command.extend(("--header", f"{name}: {value}"))
        result = captured([*command, url], timeout=timeout + 2)
        if not result or result.returncode:
            return 0, {}, b""
        head, separator, body = result.stdout.replace("\r\n", "\n").partition("\n\n")
        status, _, headers = head.partition("\n")
        match = re.match(r"HTTP/\S+ (\d{3})", status)
        if not separator or not match:
            return 0, {}, b""
        return int(match[1]), BytesHeaderParser().parsebytes(headers.encode()), body.strip().encode()

    def services(self, runtime, *, android):
        for service in SERVICES:
            token = runtime.token(service)
            if not token or runtime.inspect(service).status != "PASS":
                yield f"Windows {service.name}", Result("FAIL" if android else "SKIP", "managed Linux service is not healthy",
                                                       "Fix the Linux service check first.", android)
                continue
            marker = instance_id(token) if service == BACKEND or android else None
            problem = verify_http(service, self.fetch, marker, project_root=runtime.expo_root)
            if problem:
                yield f"Windows {service.name}", Result("FAIL" if android else "WARN", problem, WINDOWS_TIP, android)
            else:
                yield f"Windows {service.name}", Result("PASS", f"verified Bachao at {service.url}", "No action needed.")

    def adb(self):
        explicit = os.environ.get("BACHAO_ADB")
        if explicit:
            path = windows_path(explicit)
            if path and Path(path).name.lower() == "adb.exe":
                return Adb(path)
            raise DevError("BACHAO_ADB does not point to a Windows adb.exe. " + ADB_TIP)
        on_path = which("adb.exe")
        if on_path:
            return Adb(on_path)
        path = windows_path(output([self.powershell, "-NoProfile", "-NonInteractive", "-Command", DISCOVER_ADB]))
        if not path:
            raise DevError("Windows adb.exe was not found on PATH or in the SDK directories. " + ADB_TIP)
        return Adb(path)


class Adb:
    def __init__(self, executable):
        self.executable = executable

    def run(self, *args, timeout=12):
        result = captured([self.executable, *args], timeout=timeout)
        label = args[2] if args[0] == "-s" else args[0]
        if not result or result.returncode:
            raise DevError(f"Windows ADB {label} failed or timed out. Check adb version, adb devices -l and Wireless debugging.")
        return result.stdout

    def version(self):
        text = self.run("version")
        match = re.search(r"^Android Debug Bridge version (\d+(?:\.\d+)+)", text, re.M)
        if not match:
            raise DevError("adb.exe did not return an Android Debug Bridge version. " + ADB_TIP)
        return match[1]

    def devices(self):
        lines = self.run("devices", "-l").splitlines()
        if not lines or not lines[0].startswith("List of devices attached"):
            raise DevError("Could not parse adb devices -l. Check the installed Windows Platform-Tools.")
        devices = {}
        for line in lines[1:]:
            terms = line.split()
            if len(terms) >= 2:
                devices[terms[0]] = terms[1]
        return devices

    def select(self, requested=None):
        devices = self.devices()
        if not devices:
            raise DevError("No Android device is listed. " + DEVICE_TIP)
        if not requested:
            if len(devices) != 1:
                raise DevError(f"{len(devices)} Android devices are listed. Run adb devices -l and pass --serial SERIAL.")
            requested = next(iter(devices))
        if not re.fullmatch(r"[a-zA-Z0-9\[][a-zA-Z0-9_.:%\[\]-]*", requested):
            raise DevError("The selected ADB serial has an invalid format. Copy it from adb devices -l.")
        state = devices.get(requested)
        if state == "unauthorized":
            raise DevError("Selected device is unauthorized. Accept the debugging prompt, or pair with a six-digit code.")
        if state == "offline":
            raise DevError("Selected device is offline. " + DEVICE_TIP)
        if state != "device":
            raise DevError("Selected device is absent or not ready for debugging. " + DEVICE_TIP)
        return requested

    def connect(self, address):
        result = self.run("connect", address, timeout=15)
        if not result.strip().startswith(("connected to ", "already connected to ")):
            raise DevError("ADB could not connect to that address. " + DEVICE_TIP)

    def expo(self, serial, sdk):
        packages = self.run("-s", serial, "shell", "pm", "list", "packages", EXPO_GO)
        url = f"https://expo.dev/go?device=true&platform=android&sdkVersion={sdk}"
        if f"package:{EXPO_GO}" not in packages.splitlines():
            raise DevError(f"Expo Go is missing. Install a build compatible with Expo SDK {sdk}: {url}")
        package = self.run("-s", serial, "shell", "dumpsys", "package", EXPO_GO)
        version = re.search(r"^\s*versionName=(\d+(?:\.\d+)+)\s*$", package, re.M)
        if sdk == 52 and version and version[1] == "2.32.20":
            return Result("PASS", "Expo Go 2.32.20 is the documented tested build for SDK 52", "No action needed.")
        actual = f"Expo Go {version[1]}" if version else "Expo Go (version unavailable)"
        return Result("WARN", f"{actual}; SDK {sdk} compatibility is unknown",
                      f"Open the development URL to confirm, or install the SDK-specific build: {url}")

    def missing_forwards(self, serial):
        mapping = {}
        for line in self.run("-s", serial, "reverse", "--list").splitlines():
            fields = line.split()
            if not fields:
                continue
            if len(fields) != 3:
                raise DevError("Unexpected ADB reverse list format. Check the installed Windows Platform-Tools.")
            mapping[fields[1]] = fields[2]
        for port in REVERSE_PORTS:
            if port in mapping and mapping[port] != port:
                raise DevError(f"Android reverse mapping {port} conflicts. Inspect adb -s SERIAL reverse --list "
                               "and resolve that mapping on the phone before retrying.")
        return [port for port in REVERSE_PORTS if port not in mapping]

    def forward(self, serial):
        for port in self.missing_forwards(serial):
            self.run("-s", serial, "reverse", "--no-rebind", port, port)
        if self.missing_forwards(serial):
            raise DevError("Android reverse mappings could not be verified. Run reconnect again.")

    def launch(self, serial):
        result = self.run("-s", serial, "shell", "am", "start", "-a", "android.intent.action.VIEW",
                          "-d", EXPO_URL, "-p", EXPO_GO)
        if re.search(r"\b(error|exception|unable to resolve)\b", result, re.I):
            raise DevError(f"Android could not open Expo Go. Open {EXPO_URL} in the compatible app or check adb logcat.")


def connection_address(value):
    match = re.fullmatch(r"(?:[a-zA-Z0-9][a-zA-Z0-9.-]*|\[[0-9a-fA-F:]+\]):(\d{1,5})", value)
    if not match or not 1 <= int(match[1]) <= 65535:
        raise DevError("Use the current Wireless debugging connection address as IP:PORT (IPv6 in brackets).")
    return value
