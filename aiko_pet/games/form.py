"""Private immutable round policy, detached from Pet and from renderer state."""

import hashlib
import random
from dataclasses import dataclass


@dataclass(frozen=True, slots=True)
class RoundProfile:
    quality: float
    seed: int
    lapse: float
    depth: int
    secret_weights: tuple[float, float, float]
    quiz_weights: tuple[float, float, float]

    def rng(self, purpose: str) -> random.Random:
        digest = hashlib.sha256(f"{self.seed}:{purpose}".encode()).digest()
        return random.Random(int.from_bytes(digest, "big"))
