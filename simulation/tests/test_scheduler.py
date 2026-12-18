import unittest
from random import Random

from simulation.scheduler import HeapScheduler, Scheduler, Time


class HeapSchedulerTests(unittest.TestCase):
    def test_clock_jumps_to_each_callback_and_then_to_horizon(self):
        scheduler: Scheduler = HeapScheduler()
        times = []
        scheduler.schedule_at(8.5, lambda: times.append(scheduler.now))
        scheduler.schedule_at(2, lambda: times.append(scheduler.now))

        scheduler.run_until(10**12)

        self.assertEqual(times, [2, 8.5])
        self.assertEqual(scheduler.now, 10**12)

    def test_same_time_callbacks_use_priority_then_insertion_order(self):
        scheduler = HeapScheduler()
        calls = []
        scheduler.schedule_at(5, lambda: calls.append("first normal"))
        scheduler.schedule_at(5, lambda: calls.append("late"), priority=2)
        scheduler.schedule_at(5, lambda: calls.append("early"), priority=-1)
        scheduler.schedule_at(5, lambda: calls.append("second normal"))

        scheduler.run_until(5)

        self.assertEqual(calls, ["early", "first normal", "second normal", "late"])

    def test_horizon_includes_callbacks_added_at_the_horizon(self):
        scheduler = HeapScheduler()
        calls = []

        def at_horizon():
            calls.append("parent")
            scheduler.schedule_at(
                scheduler.now, lambda: calls.append("child"), priority=-1
            )

        scheduler.schedule_at(10, at_horizon)
        scheduler.schedule_at(10, lambda: calls.append("peer"))
        scheduler.schedule_at(11, lambda: calls.append("later"))

        scheduler.run_until(10)
        self.assertEqual(calls, ["parent", "child", "peer"])
        scheduler.run_until(11)
        self.assertEqual(calls, ["parent", "child", "peer", "later"])

    def test_callbacks_and_horizons_cannot_be_in_the_past(self):
        scheduler = HeapScheduler()
        scheduler.run_until(4)

        with self.assertRaisesRegex(ValueError, "before the current time"):
            scheduler.schedule_at(3, lambda: None)
        with self.assertRaisesRegex(ValueError, "before the current time"):
            scheduler.run_until(3)
        self.assertEqual(scheduler.now, 4)

    def test_rejects_nonfinite_callbacks_and_horizons(self):
        scheduler = HeapScheduler()
        for invalid in (float("inf"), float("-inf"), float("nan")):
            with self.subTest(time=invalid):
                with self.assertRaisesRegex(ValueError, "finite"):
                    scheduler.schedule_at(invalid, lambda: None)
                with self.assertRaisesRegex(ValueError, "finite"):
                    scheduler.run_until(invalid)
        self.assertEqual(scheduler.now, 0)

    def test_same_time_self_scheduling_stops_at_the_limit(self):
        scheduler = HeapScheduler(max_events_per_timestamp=3)
        times = []

        def repeat():
            times.append(scheduler.now)
            scheduler.schedule_at(scheduler.now, repeat)

        scheduler.schedule_at(1, repeat)

        with self.assertRaisesRegex(
            RuntimeError, "Exceeded 3 callbacks at virtual time 1"
        ):
            scheduler.run_until(2)
        self.assertEqual(times, [1, 1, 1])
        self.assertEqual(scheduler.now, 1)

        with self.assertRaisesRegex(RuntimeError, "Exceeded 3 callbacks"):
            scheduler.run_until(2)
        self.assertEqual(times, [1, 1, 1])

    def test_same_time_limit_resets_when_the_clock_advances(self):
        scheduler = HeapScheduler(max_events_per_timestamp=1)
        times = []
        for time in (0, 1, 2):
            scheduler.schedule_at(time, lambda: times.append(scheduler.now))

        scheduler.run_until(2)

        self.assertEqual(times, [0, 1, 2])

    def test_callback_cannot_run_the_scheduler_recursively(self):
        scheduler = HeapScheduler()
        times = []

        def reenter():
            with self.assertRaisesRegex(RuntimeError, "within a callback"):
                scheduler.run_until(8)
            times.append(scheduler.now)

        scheduler.schedule_at(1, reenter)
        scheduler.run_until(2)

        self.assertEqual(times, [1])
        self.assertEqual(scheduler.now, 2)

    def test_seeded_callback_trace_is_reproducible_across_fresh_runs(self):
        def trace(seed: int) -> list[tuple[Time, int]]:
            scheduler = HeapScheduler()
            random = Random(seed)
            events = []

            def record():
                events.append((scheduler.now, random.randrange(100)))

            for _ in range(12):
                scheduler.schedule_at(random.randrange(5), record)
            scheduler.run_until(5)
            return events

        first = trace(7)
        self.assertEqual(len(first), 12)
        self.assertNotEqual(first, trace(23))
        self.assertEqual(first, trace(7))
