"""Regression coverage for the isolated local development command."""
from contextlib import redirect_stdout
import io
import json
import os
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import MagicMock, Mock, call, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import dev
import dev_android as android
import dev_config as config
import dev_runtime as runtime
from dev_runtime import BACKEND, METRO, DevError, Result, Runtime

REPO = Path(__file__).resolve().parents[2]
READY = runtime.ServiceResult("PASS", "expected service is healthy", "No action needed.")


class Fixture(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory(prefix="Bachao checkout ")
        self.addCleanup(temp.cleanup)
        self.layout = config.Layout(Path(temp.name))
        self.layout.backend.mkdir()
        self.layout.expo.mkdir(parents=True)
        self.layout.runtime.mkdir()
        (self.layout.backend / "template").mkdir()
        for name in ("package.json", "pnpm-workspace.yaml"):
            (self.layout.workspace / name).write_bytes((REPO / "frontend/app" / name).read_bytes())
        (self.layout.expo / ".env.template").write_bytes(
            (REPO / "frontend/app/apps/expo-app/.env.template").read_bytes()
        )
        env = patch.dict(os.environ, {}, clear=True)
        env.start()
        self.addCleanup(env.stop)


class ConfigurationTests(Fixture):
    def test_missing_system_tools_and_unsupported_versions(self):
        with patch.object(config, "which", return_value=None):
            self.assertEqual([name for name, check in config.system_checks(self.layout) if check.blocks],
                             ["git", "python3", "node"])
        with patch.object(config, "which", side_effect=lambda name: "/tools/" + name), patch.object(
            config, "output", side_effect=["git version 2.45.0", "Python 3.10.12", "v16.20.0"]
        ):
            self.assertEqual([check.status for _, check in config.system_checks(self.layout)],
                             ["PASS", "FAIL", "FAIL"])

    def test_missing_local_project_dependencies(self):
        with patch.object(config, "which", return_value=None):
            checks = dict(config.dependency_checks(self.layout, []))
        self.assertTrue(checks["Python virtual environment"].blocks)
        self.assertEqual(checks["Backend dependencies"].status, "SKIP")
        self.assertTrue(checks["Expo CLI and frontend dependencies"].blocks)

    def test_only_the_pinned_package_manager_is_accepted(self):
        with patch.object(config, "which", return_value=None):
            self.assertTrue(config.package_manager(self.layout)[1].blocks)
        with patch.object(config, "which", side_effect=lambda name: "/tools/" + name), patch.object(
            config, "output", return_value="10.1.0"
        ):
            command, check = config.package_manager(self.layout)
            self.assertFalse(command)
            self.assertIn("10.1.0", check.condition)
        with patch.object(config, "which", side_effect=lambda name: "/tools/" + name), patch.object(
            config, "output", side_effect=["", "9.12.0"]
        ):
            self.assertEqual(config.package_manager(self.layout)[0], ["/tools/pnpm"])

    def test_fresh_setup_preserves_environment_data_and_secrets(self):
        existing = self.layout.backend / ".env"
        existing.write_text("DATABASE_URL=keep-this-file\n")
        original = self.layout.backend / "bachao.db"
        original.write_bytes(b"original data")
        self.assertTrue(dict(config.app_checks(self.layout))["App .env"].blocks)
        with patch.object(config, "install") as install:
            config.setup(self.layout, ["/tools/corepack", "pnpm@9.12.0"])
        self.assertIn(["/tools/corepack", "pnpm@9.12.0", "install", "--frozen-lockfile"],
                      [args.args[0] for args in install.call_args_list])
        self.assertIn([str(self.layout.python), "-I", "-m", "pip", "install", "-r", "requirements.txt"],
                      [args.args[0] for args in install.call_args_list])
        keys = config.validate_data(self.layout)
        path = self.layout.expo / ".env"
        self.assertIn("EXPO_PUBLIC_API_URL=http://127.0.0.1:8000", path.read_text())
        path.write_text("# existing developer file\n")
        database = self.layout.data / "bachao.db"
        database.write_bytes(b"SQLite format 3\0preserved fixture")
        config.initialize_config(self.layout)
        self.assertEqual(keys, config.validate_data(self.layout))
        self.assertEqual(path.read_text(), "# existing developer file\n")
        self.assertEqual(original.read_bytes(), b"original data")
        self.assertEqual(existing.read_text(), "DATABASE_URL=keep-this-file\n")
        self.assertTrue(database.read_bytes().endswith(b"preserved fixture"))

    def test_setup_repairs_existing_virtual_environment_without_pip(self):
        python = self.layout.python
        python.parent.mkdir(parents=True)
        python.touch()
        local_data = python.parents[1] / "existing-package"
        local_data.touch()
        pnpm = ["/tools/corepack", "pnpm@9.12.0"]
        for pip_version in ("", "pip 25.1.1"):
            with self.subTest(pip_version=pip_version), patch.object(
                config, "output", side_effect=[str(python.parents[1]), pip_version]
            ), patch.object(config, "install") as install:
                config.setup(self.layout, pnpm)
            commands = [args.args[0] for args in install.call_args_list]
            expected = [[str(python), "-I", "-m", "pip", "install", "-r", "requirements.txt"],
                        [*pnpm, "install", "--frozen-lockfile"]]
            if not pip_version:
                expected.insert(0, [str(python), "-I", "-m", "ensurepip", "--upgrade"])
            self.assertEqual(commands, expected)
            self.assertTrue(local_data.is_file())

    def test_setup_refuses_a_system_python_in_the_virtual_environment_path(self):
        python = self.layout.python
        python.parent.mkdir(parents=True)
        python.touch()
        with patch.object(config, "output", return_value=""), patch.object(config, "install") as install:
            with self.assertRaisesRegex(DevError, "does not use backend/venv"):
                config.setup(self.layout, ["/tools/corepack", "pnpm@9.12.0"])
            install.assert_not_called()

    def test_rejects_external_invalid_and_conflicting_app_config(self):
        config.initialize_config(self.layout)
        (self.layout.expo / ".env.local").write_text(
            "EXPO_PUBLIC_API_URL=https://private:token@prod.example\n"
            "EXPO_PUBLIC_WS_URL=not-a-url\nEXPO_PUBLIC_API_PREFIX=/wrong\n"
            "EXPO_PUBLIC_SMS_FORWARDING_RECEIVER=5550100000\n"
        )
        checks = dict(config.app_checks(self.layout))
        for key in list(config.APP_ENV)[:3]:
            self.assertTrue(checks[key].blocks)
        self.assertEqual(checks["EXPO_PUBLIC_SMS_FORWARDING_RECEIVER"].status, "WARN")
        text = io.StringIO()
        with redirect_stdout(text):
            config.report(checks.items())
        for private in ("5550100000", "private:token", "prod.example"):
            self.assertNotIn(private, text.getvalue())
        (self.layout.expo / ".env.local").unlink()
        os.environ["EXPO_PUBLIC_API_URL"] = "http://localhost:8000"
        self.assertIn("conflicting", dict(config.app_checks(self.layout))["EXPO_PUBLIC_API_URL"].condition)
        os.environ["EXPO_PUBLIC_API_URL"] = "https://production.example"
        os.environ["EXPO_PUBLIC_SMS_FORWARDING_RECEIVER"] = "5550100000"
        os.environ["EXPO_PUBLIC_SUPABASE_ANON_KEY"] = "inherited"
        os.environ["EXPO_NO_CLIENT_ENV_VARS"] = "1"
        os.environ["EXPO_PUBLIC_BACHAO_LOCAL_SMOKE"] = "1"
        env = config.expo_environment()
        self.assertEqual({key: env[key] for key in config.APP_ENV}, config.APP_ENV)
        self.assertNotIn("EXPO_PUBLIC_SUPABASE_ANON_KEY", env)
        self.assertNotIn("EXPO_NO_CLIENT_ENV_VARS", env)
        self.assertEqual(env["EXPO_NO_DOTENV"], "1")
        self.assertEqual(env["EXPO_PUBLIC_BACHAO_LOCAL_SMOKE"], "0")
        self.assertEqual(config.expo_environment(smoke=True)["EXPO_PUBLIC_BACHAO_LOCAL_SMOKE"], "1")
        self.assertTrue(dev.parse_args(["restart", "--smoke"]).smoke)
        self.assertEqual(env["EXPO_PUBLIC_BACHAO_LOCAL_SMS_DRAFT"], "0")
        draft_env = config.expo_environment(sms_draft=True)
        self.assertEqual(draft_env["EXPO_PUBLIC_BACHAO_LOCAL_SMS_DRAFT"], "1")
        self.assertEqual(draft_env["EXPO_PUBLIC_BACHAO_LOCAL_SMOKE"], "0")
        self.assertTrue(dev.parse_args(["restart", "--sms-draft"]).sms_draft)

    def test_backend_secrets_and_database_are_independent_of_shell(self):
        os.environ.update(database_url="postgres://secret@prod.example", SECRET_KEY="manual-secret",
                          SMS_INGRESS_SECRET="gateway-secret", BACHAO_DEV_OTP="0", PYTHONPATH="/different/checkout")
        config.initialize_config(self.layout)
        keys = config.validate_data(self.layout)
        env = config.backend_environment(keys)
        self.assertEqual(env["DATABASE_URL"], "sqlite:///./bachao.db")
        self.assertEqual(env["BACHAO_DEV_OTP"], "1")
        self.assertNotIn("PYTHONPATH", env)
        self.assertNotIn("database_url", env)
        out = io.StringIO()
        with redirect_stdout(out):
            self.assertFalse(config.report(config.backend_checks(self.layout)))
        for value in list(keys.values()) + ["manual-secret", "gateway-secret", "secret@prod.example"]:
            self.assertNotIn(value, out.getvalue())

    def test_bad_database_and_placeholder_keys_block_start(self):
        config.initialize_config(self.layout)
        path = self.layout.data / "bachao.db"
        path.write_text("not SQLite")
        with self.assertRaisesRegex(DevError, "not SQLite"):
            config.validate_data(self.layout)
        path.unlink()
        path.touch()
        (self.layout.data / "secrets.json").write_text(json.dumps({"SECRET_KEY": "change-me"}))
        with self.assertRaisesRegex(DevError, "placeholder"):
            config.validate_data(self.layout)

    def test_hard_linked_database_is_rejected(self):
        config.initialize_config(self.layout)
        source = self.layout.backend / "bachao.db"
        source.write_bytes(b"SQLite format 3\0")
        os.link(source, self.layout.data / "bachao.db")
        with self.assertRaisesRegex(DevError, "Unsafe"):
            config.validate_data(self.layout)


class HealthTests(Fixture):
    def setUp(self):
        super().setUp()
        self.managed = Runtime(self.layout.runtime, self.layout.expo)
        self.token = "a" * 64
        self.mark = runtime.instance_id(self.token)

    def test_generic_http_200_and_wrong_health_are_rejected(self):
        for body in (b'OK', b'{"status":"bad"}', b'{"status":"ok","service":"other"}'):
            with self.subTest(body=body):
                self.assertIsNotNone(runtime.verify_http(BACKEND, lambda _: (200, {}, body), self.mark))
        with self.assertRaisesRegex(DevError, "Resolve"), redirect_stdout(io.StringIO()):
            with patch.object(runtime, "listeners", return_value={8000: {"unrelated"}}), patch.object(
                runtime, "linux_http", return_value=(200, {}, b'{"status":"ok"}')
            ):
                self.managed.needs_start(BACKEND)

    def test_identified_backend_and_metro_responses(self):
        def fetch(url, request_headers=None):
            headers = {runtime.INSTANCE_HEADER: self.mark}
            if url.endswith(BACKEND.endpoint):
                return 200, headers, b'{"status":"ok"}'
            if url.endswith(METRO.endpoint):
                return 200, headers, b"packager-status:running"
            self.assertEqual(request_headers["expo-platform"], "android")
            manifest = {
                "extra": {"expoClient": {"extra": {"bachaoDevInstance": self.mark}}},
                "launchAsset": {"url": METRO.url + "/index.bundle"},
            }
            return 200, {}, json.dumps(manifest).encode()
        for service in runtime.SERVICES:
            self.assertIsNone(runtime.verify_http(service, fetch, self.mark))
            self.assertIn("identity" if service == METRO else "isolated", runtime.verify_http(service, fetch, "wrong"))

    def test_web_metro_health_checks_the_project_root_without_loading_an_android_manifest(self):
        fetch = Mock(return_value=(200, {runtime.METRO_PROJECT_HEADER: str(self.layout.expo)},
                                   b"packager-status:running"))
        self.assertIsNone(runtime.verify_http(METRO, fetch, project_root=self.layout.expo))
        fetch.assert_called_once_with(METRO.url + METRO.endpoint)
        self.assertIn("did not identify", runtime.verify_http(METRO, fetch, project_root=self.layout.root))

    def test_web_metro_health_accepts_an_encoded_project_path(self):
        project = "/mnt/d/Bachao app +100%/frontend/app/apps/expo-app"
        encoded = "/mnt/d/Bachao%20app%20+100%25/frontend/app/apps/expo-app"
        fetch = Mock(return_value=(200, {runtime.METRO_PROJECT_HEADER: encoded},
                                   b"packager-status:running"))
        self.assertIsNone(runtime.verify_http(METRO, fetch, project_root=project))
        self.assertIn("did not identify", runtime.verify_http(METRO, fetch, project_root=project + "-other"))

    def test_managed_metro_rejects_nonlocal_launch_asset(self):
        def fetch(url, headers=None):
            if url.endswith(METRO.endpoint):
                return 200, {}, b"packager-status:running"
            manifest = {
                "extra": {"expoClient": {"extra": {"bachaoDevInstance": self.mark}}},
                "launchAsset": {"url": "http://127.0.0.1:8082/index.bundle"},
            }
            return 200, {}, json.dumps(manifest).encode()
        self.assertIn("outside the expected loopback port", runtime.verify_http(METRO, fetch, self.mark))

    def test_stopped_stale_wrong_port_and_unrelated_metro(self):
        self.managed.state(METRO).write_text(self.token)
        with patch.object(runtime, "managed_processes", return_value=[]), patch.object(
            runtime, "listeners", return_value={}
        ):
            self.assertIn("stale", self.managed.inspect(METRO).condition)
            self.assertTrue(self.managed.needs_start(METRO))
        with patch.object(runtime, "managed_processes", return_value=[Path("/proc/101")]), patch.object(
            runtime, "owned_sockets", return_value={"own"}
        ), patch.object(runtime, "listeners", return_value={8082: {"own"}, 8081: {"other"}}), patch.object(
            runtime, "linux_http", return_value=(200, {}, b"packager-status:running")
        ):
            self.assertIn("unverified", self.managed.inspect(METRO).condition)
        with patch.object(runtime, "managed_processes", return_value=[Path("/proc/101")]), patch.object(
            runtime, "owned_sockets", return_value={"own"}
        ), patch.object(runtime, "listeners", return_value={8082: {"own"}}):
            self.assertIn("8082", self.managed.inspect(METRO).condition)

    def test_timeouts_and_early_exit_return_actionable_error(self):
        for service in runtime.SERVICES:
            with self.subTest(service=service), patch.object(self.managed, "inspect", return_value=runtime.ServiceResult(
                "FAIL", "managed process has no listener", "Check logs.", True
            )), patch.object(runtime.time, "sleep"):
                process = Mock()
                process.poll.return_value = None
                with patch.object(runtime.time, "monotonic", side_effect=[0, 0, 2]):
                    with self.assertRaisesRegex(DevError, rf"{service.name} did not become healthy.*{service.name}.log"):
                        self.managed.wait(service, process, timeout=1)
                process.poll.return_value = 17
                with self.assertRaisesRegex(DevError, "status 17"):
                    self.managed.wait(service, process, timeout=1)


class LifecycleTests(Fixture):
    def setUp(self):
        super().setUp()
        self.runtime = MagicMock(spec=Runtime(self.layout.runtime, self.layout.expo))
        self.runtime.inspect.return_value = READY
        self.args = dev.parse_args(["start", "--web"])
        config.initialize_config(self.layout)

    def invoke(self, restart=False):
        with patch.object(dev, "is_wsl", return_value=False), patch.object(
            dev, "prerequisites", return_value=(["pnpm"], False)
        ), patch.object(dev, "android_device") as adb, redirect_stdout(io.StringIO()):
            dev.start_services(self.layout, self.runtime, 4, self.args, restart=restart)
            adb.assert_not_called()

    def test_start_order_repeated_start_and_restart_keeps_data(self):
        self.runtime.needs_start.side_effect = [True, True]
        self.invoke()
        calls = [record for record in self.runtime.mock_calls if record[0] in ("spawn", "wait")]
        self.assertEqual([(record[0], record.args[0]) for record in calls],
                         [("spawn", BACKEND), ("wait", BACKEND), ("spawn", METRO), ("wait", METRO)])
        self.assertEqual(self.runtime.spawn.call_args_list[0].args[2], self.layout.data)
        self.assertIn("web", self.runtime.spawn.call_args_list[1].args[1])
        self.runtime.reset_mock()
        self.runtime.needs_start.side_effect = [False, False]
        self.invoke()
        self.runtime.spawn.assert_not_called()
        data = self.layout.data / "bachao.db"
        data.write_bytes(b"SQLite format 3\0keep this")
        self.runtime.needs_start.side_effect = [True, True]
        self.invoke(restart=True)
        self.assertEqual(self.runtime.stop.call_args_list, [call(METRO), call(BACKEND)])
        self.assertTrue(data.read_bytes().endswith(b"keep this"))

    def test_conflict_prevents_any_service_start(self):
        for conflict in ([DevError("port 8000 occupied")], [True, DevError("port 8081 occupied")]):
            with self.subTest(conflict=conflict):
                self.runtime.needs_start.side_effect = conflict
                with self.assertRaisesRegex(DevError, "occupied"):
                    self.invoke()
                self.runtime.spawn.assert_not_called()

    def test_signal_rechecks_token_after_opening_pidfd(self):
        process = self.layout.runtime / "12345"
        process.mkdir()
        environ = process / "environ"
        environ.write_bytes(b"BACHAO_DEV_PROCESS_TOKEN=different\0")
        with patch.object(runtime.os, "pidfd_open", create=True, return_value=42), patch.object(
            runtime.os, "close"
        ), patch.object(runtime.signal, "pidfd_send_signal", create=True) as send:
            runtime.signal_owned(process, "original", runtime.signal.SIGTERM)
            send.assert_not_called()
            environ.write_bytes(b"BACHAO_DEV_PROCESS_TOKEN=original\0")
            runtime.signal_owned(process, "original", runtime.signal.SIGTERM)
            send.assert_called_once_with(42, runtime.signal.SIGTERM)

    def test_interrupt_cleans_up_only_this_launch(self):
        self.runtime.needs_start.side_effect = [False, True]
        self.runtime.wait.side_effect = KeyboardInterrupt
        with self.assertRaises(KeyboardInterrupt):
            self.invoke()
        self.runtime.stop.assert_called_once_with(METRO)

    def test_failed_metro_cleanup_keeps_preexisting_backend(self):
        for preexisting in (True, False):
            with self.subTest(preexisting=preexisting):
                self.runtime.reset_mock()
                self.runtime.needs_start.side_effect = [not preexisting, True]
                self.runtime.wait.side_effect = ([None] if not preexisting else []) + [DevError("Metro failed")]
                with self.assertRaisesRegex(DevError, "Metro failed"):
                    self.invoke()
                expected = [call(METRO)] if preexisting else [call(METRO), call(BACKEND)]
                self.assertEqual(self.runtime.stop.call_args_list, expected)

    @unittest.skipUnless(sys.platform == "linux", "requires Linux /proc and pidfds")
    def test_real_owned_process_stop_lock_and_copied_state(self):
        one = Runtime(self.layout.runtime, self.layout.expo)
        second = self.layout.root / "other"
        second.mkdir()
        two = Runtime(second, self.layout.expo)
        child_command = [sys.executable, "-c", "import time; time.sleep(60)"]
        with one.locked() as fd:
            with self.assertRaisesRegex(DevError, "Another development command"):
                with one.locked():
                    pass
            child = one.spawn(BACKEND, child_command, self.layout.root, os.environ, fd, "1" * 64)
            self.addCleanup(child.wait, timeout=5)
            self.addCleanup(child.kill)
        try:
            two.state(BACKEND).write_bytes(one.state(BACKEND).read_bytes())
            with two.locked():
                two.stop(BACKEND)
            self.assertIsNone(child.poll())
            with one.locked():
                one.stop(BACKEND)
                one.stop(BACKEND)
            self.assertIsNotNone(child.wait(timeout=5))
        finally:
            if child.poll() is None:
                child.kill()


class FakeAdb(android.Adb):
    def __init__(self):
        self.calls = []
        self.listed = ""
        self.packages = f"package:{android.EXPO_GO}\n"
        self.installed = "2.32.20"
        self.forwards = {}
        self.connected = []

    def run(self, *args, **kwargs):
        self.calls.append(args)
        if args == ("devices", "-l"):
            return "List of devices attached\n" + self.listed + "".join(f"{s} device\n" for s in self.connected)
        if args[0] == "connect":
            self.connected.append(args[1])
            return "connected to " + args[1]
        if args[2:] == ("reverse", "--list"):
            return "".join(f"host {source} {dest}\n" for source, dest in self.forwards.items())
        if args[2:4] == ("reverse", "--no-rebind"):
            self.forwards[args[4]] = args[5]
            return ""
        if "pm" in args:
            return self.packages
        if "dumpsys" in args:
            return "    versionName=" + self.installed
        return "Starting: Intent"


class AndroidTests(unittest.TestCase):
    def setUp(self):
        self.adb = FakeAdb()

    def test_windows_tools_and_missing_adb(self):
        with patch.object(android, "which", return_value=None), patch.object(android, "windows_path", return_value=None):
            windows = android.Windows()
            self.assertTrue(windows.check().blocks)
            windows.powershell = "powershell.exe"
            with patch.object(android, "output", return_value=""), self.assertRaisesRegex(DevError, "not found"):
                windows.adb()

    def test_only_selected_authorized_device_can_be_used(self):
        for listed, reason in [
            ("", "No Android"), ("one unauthorized\n", "unauthorized"), ("one offline\n", "offline"),
            ("one device\ntwo device\n", "--serial"),
        ]:
            self.adb.listed = listed
            with self.subTest(listed=listed), self.assertRaisesRegex(DevError, reason):
                self.adb.select()
        self.assertEqual(self.adb.select("two"), "two")
        with self.assertRaisesRegex(DevError, "absent"):
            self.adb.select("some-other-phone")

    def test_expo_go_not_installed_and_unknown_version(self):
        self.adb.packages = ""
        with self.assertRaisesRegex(DevError, r"missing.*sdkVersion=52"):
            self.adb.expo("one", 52)
        self.adb.packages = f"package:{android.EXPO_GO}"
        self.assertEqual(self.adb.expo("one", 52).status, "PASS")
        for version in ("2.34.0", ""):
            self.adb.installed = version
            result = self.adb.expo("one", 52)
            self.assertEqual(result.status, "WARN")
            self.assertIn("sdkVersion=52", result.fix)

    def test_forwarding_is_scoped_idempotent_and_conflicts_are_intact(self):
        self.adb.forwards["tcp:9000"] = "tcp:9001"
        self.adb.forwards["tcp:8000"] = "tcp:1234"
        with self.assertRaisesRegex(DevError, "conflicts"):
            self.adb.forward("phone")
        self.assertEqual(self.adb.calls, [("-s", "phone", "reverse", "--list")])
        del self.adb.forwards["tcp:8000"]
        self.adb.forward("phone")
        updates = [record for record in self.adb.calls if "--no-rebind" in record]
        self.assertEqual(updates, [("-s", "phone", "reverse", "--no-rebind", p, p) for p in android.REVERSE_PORTS])
        self.adb.calls.clear()
        self.adb.forward("phone")
        self.assertTrue(all("--list" in record for record in self.adb.calls))
        self.assertEqual(self.adb.forwards["tcp:9000"], "tcp:9001")
        self.adb.launch("phone")
        self.assertIn("exp://127.0.0.1:8081/--/launch", self.adb.calls[-1])
        self.assertEqual(self.adb.calls[-1][:3], ("-s", "phone", "shell"))

    def test_connection_address_change_ignores_stale_configured_serial(self):
        layout = Mock(sdk=52)
        windows = Mock()
        windows.check.return_value = READY
        windows.adb.return_value = self.adb
        self.adb.version = Mock(return_value="1.0.41")
        self.adb.listed = "192.0.2.1:37000 offline\n"
        with patch.object(dev, "Windows", return_value=windows), patch.dict(
            os.environ, {"BACHAO_ANDROID_SERIAL": "192.0.2.1:37000"}
        ), redirect_stdout(io.StringIO()):
            args = dev.parse_args(["reconnect", "--connect", "192.0.2.1:38000"])
            _, _, selection = dev.android_device(layout, args, connect=True)
        self.assertEqual(selection, "192.0.2.1:38000")

    def test_windows_failure_does_not_change_any_reverse_mapping(self):
        for service in runtime.SERVICES:
            with self.subTest(service=service):
                windows = Mock()
                windows.services.return_value = [(service.name, Result("FAIL", "no HTTP response", "Fix Windows.", True))]
                with redirect_stdout(io.StringIO()), self.assertRaisesRegex(DevError, "Windows localhost"):
                    dev.connect_phone(Mock(), (windows, self.adb, "phone"))
                self.assertEqual(self.adb.calls, [])

    def test_windows_web_readiness_checks_both_managed_services(self):
        token = "a" * 64
        project = Path("/checkout/frontend/app/apps/expo-app")
        managed = Mock(expo_root=project)
        managed.token.return_value = token
        managed.inspect.return_value = READY
        responses = [
            (200, {runtime.INSTANCE_HEADER: runtime.instance_id(token)}, b'{"status":"ok"}'),
            (200, {runtime.METRO_PROJECT_HEADER: str(project)}, b"packager-status:running"),
        ]
        with patch.object(android, "windows_tool", return_value=None):
            windows = android.Windows()
        with patch.object(windows, "fetch", side_effect=responses) as fetch:
            results = list(windows.services(managed, android=False))
        self.assertEqual([check.status for _, check in results], ["PASS", "PASS"])
        self.assertEqual(fetch.call_args_list, [call(BACKEND.url + BACKEND.endpoint),
                                                call(METRO.url + METRO.endpoint)])

    def test_windows_http_is_validated_and_native_failures_surface(self):
        with patch.object(android, "windows_tool", return_value=None):
            windows = android.Windows()
        windows.curl = "curl.exe"
        for newline in ("\n", "\r\n"):
            response = newline.join(("HTTP/1.1 200 OK", "X-Bachao-Dev-Instance: abc", "", '{"status":"ok"}', ""))
            with self.subTest(newline=newline), patch.object(
                android, "captured", return_value=subprocess.CompletedProcess([], 0, response, "")
            ):
                self.assertIsNone(runtime.verify_http(BACKEND, windows.fetch, "abc"))
        with patch.object(android, "captured", return_value=subprocess.CompletedProcess([], 1, "", "secret")):
            with self.assertRaisesRegex(DevError, "ADB connect failed") as error:
                android.Adb("adb.exe").connect("192.0.2.1:38000")
            self.assertNotIn("secret", str(error.exception))


if __name__ == "__main__":
    unittest.main()
