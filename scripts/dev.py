"""Set up, diagnose and run Bachao locally on Linux or Ubuntu WSL 2."""
import argparse
import os
from pathlib import Path
import secrets
import sys

from dev_android import EXPO_URL, Windows, connection_address
from dev_config import (
    Layout, app_checks, backend_checks, backend_environment, dependency_checks,
    expo_environment, package_manager, report, setup, system_checks, validate_data,
)
from dev_runtime import BACKEND, METRO, SERVICES, WEB_ORIGIN, DevError, Result, Runtime

ROOT = Path(__file__).resolve().parents[1]
START = "python3 scripts/dev.py start"


def is_wsl():
    return "microsoft" in os.uname().release.lower() or bool(os.environ.get("WSL_DISTRO_NAME"))


def prerequisites(layout, installing=False):
    blocked = report(system_checks(layout))
    pnpm, result = package_manager(layout)
    result.show("Package manager")
    blocked |= result.blocks
    if not installing:
        blocked |= report(dependency_checks(layout, pnpm))
        blocked |= report(backend_checks(layout))
        blocked |= report(app_checks(layout))
    return pnpm, blocked


def check_windows_web(runtime):
    windows = Windows()
    result = windows.check()
    if result.blocks:
        Result("WARN", result.condition,
               "Open the web URL from an available Linux browser or check WSL localhost forwarding.").show("Windows interoperability")
        return
    result.show("Windows interoperability")
    report(windows.services(runtime, android=False))


def android_device(layout, args, connect=False, windows=None):
    if windows is None:
        windows = Windows()
        result = windows.check()
        result.show("Windows interoperability")
        if result.blocks:
            raise DevError("The Android workflow needs working Windows interoperability.")
    adb = windows.adb()
    Result("PASS", f"Android Debug Bridge {adb.version()}", "No action needed.").show("Windows ADB")
    serial = args.serial or os.environ.get("BACHAO_ANDROID_SERIAL")
    address = getattr(args, "connect", None)
    if connect and address:
        address = connection_address(address)
        adb.connect(address)
        serial = args.serial or address
    serial = adb.select(serial)
    Result("PASS", "a specific authorized device is connected", "No action needed.").show("Android device")
    adb.expo(serial, layout.sdk).show("Expo Go")
    return windows, adb, serial


def doctor(layout, runtime, args):
    print("Bachao Development Doctor")
    _, blocked = prerequisites(layout)
    blocked |= report((service.name, runtime.inspect(service)) for service in SERVICES)
    if not args.android:
        if is_wsl():
            check_windows_web(runtime)
        Result("SKIP", "web target selected", "Pass --android to check Windows ADB and the phone.").show("Android")
        return blocked
    windows = Windows()
    interop = windows.check()
    interop.show("Windows interoperability")
    if interop.blocks:
        Result("SKIP", "Windows interoperability unavailable", "Fix interoperability first.").show("Windows services and ADB")
        return True
    blocked |= report(windows.services(runtime, android=True))
    try:
        _, adb, serial = android_device(layout, args, windows=windows)
        missing = adb.missing_forwards(serial)
        if missing:
            Result("FAIL", "missing " + ", ".join(missing),
                   "Run python3 scripts/dev.py reconnect once both services are healthy.", True).show("Android reverse forwarding")
            return True
        Result("PASS", "both TCP ports map to their matching Windows ports",
               "Run reconnect if wireless debugging drops.").show("Android reverse forwarding")
    except DevError as error:
        Result("FAIL", str(error), "Follow the remediation above and retry doctor --android.", True).show("Android")
        return True
    return blocked


def connect_phone(runtime, phone):
    windows, adb, serial = phone
    if report(windows.services(runtime, android=True)):
        raise DevError("Fix Windows localhost connectivity before restoring phone forwarding.")
    adb.forward(serial)
    adb.launch(serial)
    print(f"Expo Go launch requested at {EXPO_URL} with ports 8000 and 8081 verified.")


def stop_services(runtime):
    failed = False
    for service in reversed(SERVICES):
        try:
            runtime.stop(service)
            print(f"{service.name}: stopped.")
        except DevError as error:
            failed = True
            print(error, file=sys.stderr)
    if failed:
        raise DevError("Some managed services could not be stopped. Run status for details.")


def start_services(layout, runtime, lock_fd, args, restart=False):
    pnpm, blocked = prerequisites(layout)
    if blocked:
        raise DevError("Resolve the prerequisite checks before starting. Run doctor for status.")
    phone = android_device(layout, args, connect=True) if args.android else None
    if restart:
        for service in SERVICES:
            result = runtime.inspect(service)
            if result.condition_kind == "occupied":
                result.show(service.name)
                raise DevError("Resolve the port conflict before restarting.")
        stop_services(runtime)
    # Inspect both ports before starting either service. Repeat inside each readiness
    # probe to catch a race with processes outside this checkout.
    pending = {service for service in SERVICES if runtime.needs_start(service)}
    if args.clear and METRO not in pending:
        raise DevError("Metro is already running. Run python3 scripts/dev.py restart --clear.")
    if (args.smoke or args.sms_draft) and METRO not in pending:
        mode = "--smoke" if args.smoke else "--sms-draft"
        print(f"Metro is already running. To change the preview mode, use python3 scripts/dev.py restart {mode}.")
    keys = validate_data(layout)
    expo = [*pnpm, "run", "web", "--go", "--localhost", "--port", str(METRO.port)]
    if args.clear:
        expo.append("--clear")
    commands = {
        BACKEND: ([str(layout.python), str(layout.root / "scripts/dev_backend.py")], layout.data, backend_environment(keys)),
        METRO: (expo, layout.expo, expo_environment(smoke=args.smoke, sms_draft=args.sms_draft)),
    }
    launched = []
    try:
        for service in SERVICES:
            if service in pending:
                launched.append(service)
                process = runtime.spawn(service, *commands[service], lock_fd, secrets.token_hex(32))
                runtime.wait(service, process)
            else:
                runtime.inspect(service).show(service.name)
        if phone:
            connect_phone(runtime, phone)
        elif is_wsl():
            check_windows_web(runtime)
    except (DevError, OSError, KeyboardInterrupt):
        for service in reversed(launched):
            try:
                runtime.stop(service)
            except DevError as error:
                print(error, file=sys.stderr)
        raise
    print(f"Web: {WEB_ORIGIN}")
    print(f"Health: {BACKEND.url}{BACKEND.endpoint}")
    print(f"Logs: {runtime.logs} (python3 scripts/dev.py logs)")
    if not phone:
        print("For Android, run python3 scripts/dev.py reconnect after pairing your phone.")


def parse_args(argv=None):
    parser = argparse.ArgumentParser(description=__doc__, epilog="Run setup once, then start (web by default).")
    sub = parser.add_subparsers(dest="command", required=True)
    descriptions = {
        "setup": "install pinned project dependencies and create missing local configuration",
        "doctor": "check tools, settings, services and optionally Windows/Android",
        "start": "start the isolated backend and Expo, optionally launching on Android",
        "status": "show managed backend and Metro health",
        "stop": "stop this checkout's managed services",
        "restart": "restart services and preserve all development data",
        "reconnect": "restore phone forwards and reopen Expo Go without restarting services",
        "logs": "show the last lines of managed backend and Metro logs",
    }
    for command, description in descriptions.items():
        subcommand = sub.add_parser(command, help=description, description=description)
        if command in ("start", "doctor", "restart"):
            targets = subcommand.add_mutually_exclusive_group()
            targets.add_argument("--web", action="store_true", help="web only (default)")
            targets.add_argument("--android", action="store_true", help="also check or launch on a physical Android phone")
        if command in ("start", "doctor", "restart", "reconnect"):
            subcommand.add_argument("--serial", metavar="SERIAL", help="select one device from Windows adb devices -l")
        if command in ("start", "restart"):
            preview = subcommand.add_mutually_exclusive_group()
            preview.add_argument("--smoke", action="store_true",
                                    help="use a synthetic SOS location and allow recipient-free SMS test drafts")
            preview.add_argument("--sms-draft", action="store_true",
                                 help="allow recipient-free SMS test drafts using the device location")
            subcommand.add_argument("--clear", action="store_true", help="clear the Metro cache on launch")
        if command in ("start", "restart", "reconnect"):
            subcommand.add_argument("--connect", metavar="IP:PORT", help="current address on the main Wireless debugging screen")
    args = parser.parse_args(argv)
    if args.command in ("start", "restart") and (args.connect or args.serial) and not args.android:
        parser.error("--serial and --connect require --android for start or restart")
    if args.command == "doctor" and args.serial and not args.android:
        parser.error("--serial requires --android for doctor")
    return args


def show_logs(runtime):
    from collections import deque

    for service in SERVICES:
        path = runtime.log(service)
        print(f"--- {path} ---")
        if path.is_file() and not path.is_symlink():
            with path.open(encoding="utf-8", errors="replace") as log:
                print("".join(deque(log, maxlen=40)), end="")
        else:
            print("Log not created yet.")


def main(argv=None):
    args = parse_args(argv)
    layout = Layout(ROOT)
    runtime = Runtime(layout.runtime, layout.expo)
    try:
        with runtime.locked() as lock_fd:
            command = args.command
            if command == "setup":
                pnpm, blocked = prerequisites(layout, installing=True)
                if blocked:
                    raise DevError("Install the missing tools and retry setup.")
                setup(layout, pnpm)
                print(f"Setup complete. Run {START}.")
            elif command == "doctor":
                return int(doctor(layout, runtime, args))
            elif command == "status":
                return int(report((service.name, runtime.inspect(service)) for service in SERVICES))
            elif command == "stop":
                stop_services(runtime)
            elif command in ("start", "restart"):
                start_services(layout, runtime, lock_fd, args, restart=command == "restart")
            elif command == "reconnect":
                validate_data(layout)
                if report((service.name, runtime.inspect(service)) for service in SERVICES):
                    raise DevError(f"Start both services with {START} before reconnecting.")
                connect_phone(runtime, android_device(layout, args, connect=True))
            else:
                show_logs(runtime)
        return 0
    except DevError as error:
        print(f"STOP: {error}", file=sys.stderr)
        return 1
    except (OSError, ValueError):
        print("STOP: Could not read or write the workflow configuration or state. Check checkout permissions and run doctor.", file=sys.stderr)
        return 1
    except KeyboardInterrupt:
        print("Interrupted. Run status to check services.", file=sys.stderr)
        return 130


if __name__ == "__main__":
    sys.exit(main())
