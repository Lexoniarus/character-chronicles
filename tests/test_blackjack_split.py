"""Split rules, factual settlement and Room landing/speech cancellation."""

import tempfile
import unittest
from dataclasses import replace
from pathlib import Path

from support.games import (
    arranged_game,
    blackjack_cause,
    card,
    pet_with_cause,
)

from aiko_pet.application.settings import PetSettings
from aiko_pet.frontend.games.blackjack_sequence import BlackjackSequence
from aiko_pet.games.blackjack import Phase
from aiko_pet.games.contracts import BlackjackSplitDetails
from aiko_pet.infrastructure.moodlet_cause_codec import (
    decode_moodlet_causes,
    encode_moodlet_cause,
)
from aiko_pet.infrastructure.sqlite.store import SqliteStateStore
from aiko_pet.pet.moodlets import MoodletId, MoodletOutcome
from tools.persistence_test_support import save_test_session
from tools.reaction_test_support import FakeScheduler


def finish(game):
    while game.table.phase is Phase.PLAYER:
        game.stand()
    game.reveal_dealer()
    while game.table.phase is Phase.DEALER:
        game.dealer_step()
    game.settle()


class BlackjackSplitTests(unittest.TestCase):
    def test_dealer_natural_does_not_leak_through_public_phase_before_reveal(self):
        clock, views, speech = FakeScheduler(), [], []
        flow = BlackjackSequence(
            game=arranged_game(card('8'), card('A'), card('9'), card('K')),
            schedule=clock.schedule, cancel=clock.cancel,
            present=lambda table, _: views.append(table), hand=lambda *_: None,
            say=lambda *_: None, animate=lambda _: None,
            dialogue=lambda e: e, manual_next=True,
            narrate=lambda event, done: speech.append((event, done)),
        )
        flow.greet(welcome=False)
        clock.drain()
        self.assertTrue(speech)
        for table in views:
            self.assertEqual(table.phase, Phase.PLAYER)
            self.assertIsNone(table.dealer_total)
            self.assertIsNone(table.result)
            self.assertFalse(any(h.done for h in table.hands))
        flow.close()

    def test_equal_value_faces_split_once_and_one_net_result(self):
        game = arranged_game(
            card("K"), card("9"), card("Q"), card("8"), card("10"), card("7")
        )
        self.assertTrue(game.can_split)
        game.split()
        self.assertFalse(game.can_split)
        with self.assertRaises(ValueError):
            game.split()
        self.assertEqual([h.total for h in game.table.hands], [20, 17])
        self.assertEqual(game.table.active_hand, 0)
        game.stand()
        self.assertEqual(game.table.active_hand, 1)
        self.assertIsNone(game.result_details)
        finish(game)
        self.assertEqual(game.result_details, BlackjackSplitDetails((20, 17), 17))
        self.assertEqual([h.result for h in game.table.hands], ["win", "draw"])
        self.assertEqual((game.score.games, game.score.wins), (1, 1))
        with self.assertRaises(ValueError):
            game.settle()

    def test_aces_receive_one_card_and_split_21_is_ordinary(self):
        game = arranged_game(
            card("A"), card("10"), card("A", "hearts"), card("7"), card("K"), card("9")
        )
        game.split()
        self.assertEqual(game.table.phase, Phase.DEALER)
        self.assertEqual([h.total for h in game.table.hands], [21, 20])
        with self.assertRaises(ValueError):
            game.hit()
        finish(game)
        self.assertIsInstance(game.result_details, BlackjackSplitDetails)
        self.assertEqual(game.score.games, 1)

    def test_hit_prevents_split_and_a_natural_prevents_player_actions(self):
        game = arranged_game(
            card("8"), card("10"), card("8", "hearts"), card("7"), card("2")
        )
        game.hit()
        self.assertFalse(game.can_split)
        with self.assertRaises(ValueError):
            game.split()
        natural = arranged_game(card("8"), card("A"), card("8", "hearts"), card("K"))
        self.assertFalse(natural.can_split)

    def test_split_21_ties_drawn_dealer_21_and_bank_stands_on_soft17(self):
        game = arranged_game(
            card("A"),
            card("2"),
            card("A", "hearts"),
            card("9"),
            card("K"),
            card("10"),
            card("Q"),
        )
        game.split()
        finish(game)
        self.assertEqual([h.result for h in game.table.hands], ["draw", "draw"])
        self.assertEqual(game.score.draws, 1)
        game = arranged_game(
            card("K"), card("A"), card("Q"), card("6"), card("10"), card("8"), card("9")
        )
        game.split()
        finish(game)
        self.assertEqual(len(game.table.dealer), 2)
        self.assertEqual(game.table.dealer_total, 17)

    def test_all_busts_do_not_force_dealer_to_draw(self):
        game = arranged_game(
            card("8"),
            card("2"),
            card("8", "hearts"),
            card("3"),
            card("K"),
            card("Q"),
            card("9"),
            card("10"),
        )
        game.split()
        game.hit()
        self.assertEqual(game.table.active_hand, 1)
        game.hit()
        finish(game)
        self.assertEqual(game.result_details, BlackjackSplitDetails((27, 28), 5))
        self.assertEqual(game.score.losses, 1)

    def test_busted_hand_loses_even_when_dealer_busts(self):
        game = arranged_game(
            card("8"),
            card("9"),
            card("8", "hearts"),
            card("7"),
            card("K"),
            card("Q"),
            card("10"),
            card("J"),
        )
        game.split()
        game.hit()
        finish(game)
        self.assertEqual(game.result_details, BlackjackSplitDetails((28, 18), 26))
        self.assertEqual([h.result for h in game.table.hands], ["loss", "win"])
        self.assertEqual((game.score.games, game.score.draws), (1, 1))

    def test_split_facts_validate_and_roundtrip_without_single_hand_reason(self):
        details = BlackjackSplitDetails((28, 18), 26)
        # Reuse the same valid historical cause, replacing its typed evidence.
        from aiko_pet.games.contracts import BlackjackDecisionReason, BlackjackDetails

        cause = replace(
            blackjack_cause(
                BlackjackDetails(
                    18,
                    18,
                    BlackjackDecisionReason.EQUAL_TOTAL,
                )
            ),
            game_details=details,
            outcome=MoodletOutcome.DRAW,
        )
        encoded = encode_moodlet_cause(cause)
        self.assertEqual(
            decode_moodlet_causes(
                [encoded],
                started=50,
                trigger=50,
                key=MoodletId.SHARED_PLAY,
                baseline=0,
            )[0],
            cause,
        )
        self.assertIsNotNone(pet_with_cause(cause))
        with tempfile.TemporaryDirectory() as folder:
            store = SqliteStateStore(Path(folder) / "split.sqlite3")
            pet = pet_with_cause(cause)
            save_test_session(store, pet, PetSettings())
            self.assertEqual(
                store.load_session(now=pet.updated_at).state.capture_checkpoint(),
                pet.capture_checkpoint(),
            )
        for totals, dealer in (((21,), 17), ((20, 20), 5), ((True, 18), 18)):
            with self.assertRaises(ValueError):
                BlackjackSplitDetails(totals, dealer)

    def test_manual_room_speech_gates_phases_landing_and_next_hand(self):
        clock, views, rounds, speech = FakeScheduler(), [], [], []
        game = arranged_game(
            card("K"), card("9"), card("Q"), card("8"), card("10"), card("7")
        )
        flow = BlackjackSequence(
            game=game,
            schedule=clock.schedule,
            cancel=clock.cancel,
            present=lambda table, _: views.append(table),
            hand=lambda *_: None,
            say=lambda *_: None,
            animate=lambda _: None,
            dialogue=lambda e: e,
            round_event=rounds.append,
            manual_next=True,
            narrate=lambda event, done: speech.append((event, done)),
        )
        flow.greet(welcome=False)
        clock.drain()
        self.assertTrue(flow.busy)
        speech.pop()[1]()
        self.assertFalse(flow.busy)
        flow.split()
        self.assertEqual([h.total for h in views[-1].hands], [10, 10])
        speech.pop()[1]()
        clock.drain()
        self.assertEqual([h.total for h in views[-1].hands], [20, 17])
        self.assertFalse(flow.busy)
        flow.stand()
        speech.pop()[1]()  # stand -> second hand
        self.assertTrue(flow.busy)
        speech.pop()[1]()
        self.assertEqual(views[-1].active_hand, 1)
        flow.stand()
        speech.pop()[1]()  # stand -> reveal
        self.assertIsNone(views[-1].dealer_total)
        speech.pop()[1]()  # reveal -> bank
        clock.drain()
        self.assertEqual(game.score.games, 1)
        self.assertEqual(len(rounds), 2)
        self.assertTrue(flow.busy)
        flow.advance()  # unread result cannot gather
        self.assertFalse(clock.callbacks)
        _, complete = speech.pop()
        complete()
        complete()  # callback once
        self.assertFalse(flow.busy)
        self.assertFalse(clock.callbacks)
        flow.advance()
        clock.drain()
        self.assertEqual(len(rounds), 3)
        _, stale = speech.pop()
        flow.close()
        stale()
        self.assertFalse(clock.callbacks)
        self.assertEqual(len(rounds), 3)
