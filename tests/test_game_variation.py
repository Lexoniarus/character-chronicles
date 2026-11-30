"""Profiled opponents stay legal; public rule settings own actual limits."""

import unittest
from collections import Counter
from threading import Event

from aiko_pet.application.game_context import profile_for
from aiko_pet.games.connect_four import Board, choose_column
from aiko_pet.games.mastermind import MastermindSession
from aiko_pet.games.preferences import MastermindRules
from aiko_pet.games.quiz import QuizSession
from aiko_pet.games.quiz_catalogue import QuizCatalogue
from aiko_pet.games.tic_tac_toe import TicTacToe


class GameVariationTests(unittest.TestCase):
    def test_mastermind_attempt_limits_and_duplicate_guess_feedback(self):
        for attempts in (8, 10, 12):
            game = MastermindSession(
                lambda: ("red", "blue", "green", "yellow"),
                rules=MastermindRules(False, attempts),
            )
            for i in range(attempts):
                guess = game.submit(("red",) * 4)
                self.assertEqual(
                    (guess.feedback.exact, guess.feedback.misplaced), (1, 0)
                )
                self.assertEqual(
                    game.view.result, "loss" if i == attempts - 1 else None
                )

    def test_secret_profiles_change_families_but_never_violate_rules(self):
        mixed = []
        for quality in (0.15, 0.85):
            families = Counter()
            for seed in range(80):
                game = MastermindSession(
                    profile_factory=lambda: profile_for(quality, seed)
                )
                for _ in range(game.rules.attempts):
                    if game.view.result:
                        break
                    game.submit(("red",) * 4)
                code = game.code_view(4)
                families[tuple(sorted(Counter(code).values()))] += 1
            mixed.append(families[(1, 1, 2)])
        self.assertGreater(mixed[1], mixed[0])
        for seed in range(30):
            game = MastermindSession(
                rules=MastermindRules(False, 8),
                profile_factory=lambda: profile_for(0.8, seed),
            )
            for _ in range(8):
                game.submit(("red",) * 4)
            self.assertEqual(len(set(game.code_view(4))), 4)

    def test_connect_four_is_fallible_even_with_high_form_and_respects_cancel(self):
        board = Board(cells=(0,) * 35 + (2, 2, 2, 0, 1, 1, 0), turn=2)
        self.assertEqual(choose_column(board, Event()), 3)
        moves = {
            choose_column(board, Event(), profile=profile_for(0.85, seed))
            for seed in range(100)
        }
        self.assertIn(3, moves)
        self.assertGreater(len(moves), 1)
        self.assertTrue(moves <= set(board.legal_columns))
        cancelled = Event()
        cancelled.set()
        with self.assertRaises(InterruptedError):
            choose_column(board, cancelled, profile=profile_for(0.15, 1))

    def test_tic_tac_toe_profile_is_captured_once_per_round(self):
        profiles = []

        def reserve():
            profiles.append(len(profiles))
            return profile_for(0.15, len(profiles))

        game = TicTacToe(profile_factory=reserve)
        game.play(0)
        game.aiko_move()
        self.assertEqual(len(profiles), 1)
        self.assertEqual(sum(bool(c) for c in game.board.cells), 2)

    def test_quiz_length_and_profiled_mixture_are_real_round_rules(self):
        catalogue = QuizCatalogue.load()
        for count in (5, 10, 20):
            game = QuizSession(
                catalogue,
                question_count=count,
                profile_factory=lambda: profile_for(0.5, 12),
            )
            self.assertEqual(len({q.id for q in game.questions}), count)
            for index in range(count):
                self.assertFalse(game.finished)
                game.answer(game.current.correct_answer_id)
                if index + 1 < count:
                    game.advance()
            self.assertTrue(game.finished)
            self.assertEqual(game.correct, count)
            self.assertEqual(game.rounds_completed, 1)

    def test_quiz_form_changes_selection_without_revealing_answers(self):
        catalogue = QuizCatalogue.load()
        easy_counts = []
        for quality in (0.15, 0.85):
            total = 0
            for seed in range(25):
                game = QuizSession(
                    catalogue,
                    question_count=20,
                    profile_factory=lambda: profile_for(quality, seed),
                )
                total += sum(q.difficulty == "easy" for q in game.questions)
            easy_counts.append(total)
        self.assertGreater(easy_counts[0], easy_counts[1])
