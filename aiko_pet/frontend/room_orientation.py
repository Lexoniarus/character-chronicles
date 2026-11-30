"""One outstanding visible turn; route execution waits for its own acknowledgement."""

import math

from ..application.scene_contracts import SceneTurnRead


class RoomOrientation:
    def __init__(self) -> None:
        self.enabled = False
        self.current: SceneTurnRead | None = None
        self._serial = 0

    def request(self, heading: float, current: float, *, navigation: bool) -> bool:
        if not self.enabled:
            return False
        if self.current is not None:
            return True
        difference = math.atan2(
            math.sin(heading - current), math.cos(heading - current),
        )
        if abs(difference) < math.radians(35):
            return False
        self._serial += 1
        self.current = SceneTurnRead(self._serial, heading, navigation)
        return True

    def complete(self, identity: int) -> float | None:
        if self.current is None or self.current.id != identity:
            return None
        heading = self.current.heading
        self.current = None
        return heading

    def cancel(self) -> None:
        self.current = None
