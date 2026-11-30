"""Private game preferences/form memory, attached to the existing save owner."""

GAME_SCHEMA = (
    """CREATE TABLE game_preferences (
        id INTEGER PRIMARY KEY REFERENCES save_state(id) ON DELETE CASCADE CHECK(id=1),
        mastermind_duplicates INTEGER NOT NULL CHECK(mastermind_duplicates IN (0,1)),
        mastermind_attempts INTEGER NOT NULL CHECK(mastermind_attempts IN (8,10,12)),
        quiz_questions INTEGER NOT NULL CHECK(quiz_questions IN (5,10,20))
    )""",
    """CREATE TABLE game_form_days (
        game_id TEXT PRIMARY KEY CHECK(game_id IN ('rock_paper_scissors','tic_tac_toe',
            'blackjack','connect_four','mastermind','quiz')),
        state_id INTEGER NOT NULL REFERENCES save_state(id) ON DELETE CASCADE
            CHECK(state_id=1),
        day TEXT NOT NULL, seed TEXT NOT NULL CHECK(length(seed)=32),
        counter INTEGER NOT NULL CHECK(counter>=0),
        last_form REAL NOT NULL CHECK(last_form BETWEEN 0.15 AND 0.85)
    )""",
)
