"""Virtual-time scheduling for the simulation.

The runner uses one time unit per schedule. Events ready to run are ordered by
time, then ascending priority, then insertion order. Work enqueued by a callback
joins this ordering after the callback returns, even at the current time.
The scheduler makes no random choices. Callers can use their own seeded random
generator to build the schedule or make decisions in callbacks.
"""

from collections.abc import Callable
from heapq import heappop, heappush
from itertools import count
from math import isfinite
from typing import Protocol


Time = int | float


class Scheduler(Protocol):
    """The clock and queue interface used by simulation code."""

    @property
    def now(self) -> Time:
        """Return the current virtual time."""
        ...

    def schedule_at(
        self, time: Time, callback: Callable[[], None], *, priority: int = 0
    ) -> None:
        """Queue a callback at or after the current clock time."""
        ...

    def run_until(self, horizon: Time) -> None:
        """Run work through the inclusive horizon and leave later work queued."""
        ...


class HeapScheduler:
    """Advance the clock by jumping to callbacks and then to the horizon.

    The same-time limit counts all callbacks at an instant, including callbacks
    scheduled during execution. Exceeding it raises with the next callback still
    queued. Set the limit above the largest expected finite burst of events.
    """

    def __init__(self, *, max_events_per_timestamp: int = 100_000) -> None:
        if type(max_events_per_timestamp) is not int or max_events_per_timestamp < 1:
            raise ValueError("max_events_per_timestamp must be a positive integer")
        self._now: Time = 0
        self._queue: list[tuple[Time, int, int, Callable[[], None]]] = []
        self._sequence = count()
        self._max_events_per_timestamp = max_events_per_timestamp
        self._events_at_current_time = 0
        self._running = False

    @property
    def now(self) -> Time:
        return self._now

    def schedule_at(
        self, time: Time, callback: Callable[[], None], *, priority: int = 0
    ) -> None:
        self._validate_time(time)
        if not isinstance(priority, int):
            raise TypeError("priority must be an integer")
        heappush(self._queue, (time, priority, next(self._sequence), callback))

    def run_until(self, horizon: Time) -> None:
        self._validate_time(horizon)
        if self._running:
            raise RuntimeError("Cannot run the scheduler from within a callback")

        self._running = True
        try:
            while self._queue and self._queue[0][0] <= horizon:
                self._advance_clock(self._queue[0][0])
                if self._events_at_current_time >= self._max_events_per_timestamp:
                    raise RuntimeError(
                        f"Exceeded {self._max_events_per_timestamp} callbacks "
                        f"at virtual time {self._now}"
                    )
                _, _, _, callback = heappop(self._queue)
                self._events_at_current_time += 1
                callback()
            self._advance_clock(horizon)
        finally:
            self._running = False

    def _advance_clock(self, time: Time) -> None:
        if time != self._now:
            self._now = time
            self._events_at_current_time = 0

    def _validate_time(self, time: Time) -> None:
        if type(time) not in (int, float) or (
            isinstance(time, float) and not isfinite(time)
        ):
            raise ValueError("Virtual time must be a finite number")
        if time < self._now:
            raise ValueError(
                f"Virtual time {time} is before the current time {self._now}"
            )
