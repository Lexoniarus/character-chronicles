"""Optional Room clock ownership, transactionally paired with pet values."""

DEBUG_SCHEMA = (
    """CREATE TABLE room_debug_clock (
        id INTEGER PRIMARY KEY CHECK(id=1) REFERENCES save_state(id) ON DELETE CASCADE,
        paused INTEGER NOT NULL CHECK(paused IN (0,1)),
        wall REAL NOT NULL CHECK(wall>=0),
        monotonic REAL NOT NULL CHECK(monotonic>=0),
        real_wall REAL NOT NULL CHECK(real_wall>=0)
    )""",
)
