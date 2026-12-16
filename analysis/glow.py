"""Check and report on the glow experiment.

python3 analysis/glow.py simulate
python3 analysis/glow.py report totals.json

Works out the same probabilities as the Rust service by a different route (numerical
integration rather than a closed sum), so a mistake in one shows up against the other.
Needs nothing outside the standard library.
"""

import argparse
import json
import math
import random
from functools import lru_cache
from pathlib import Path

STEP = 5
MIN_VIEWS = 200
CONFIDENCE = 0.98
LIMITS = (10, 60)


@lru_cache(maxsize=200_000)
def late_better(early: tuple[int, int], late: tuple[int, int], slices: int = 2000) -> float:
    """P(late click rate > early click rate), each given as (clicks, views)."""

    def density(clicks: int, views: int) -> list[float]:
        a, b = clicks + 1, max(views - clicks, 0) + 1
        scale = math.lgamma(a + b) - math.lgamma(a) - math.lgamma(b)
        # Midpoints, so neither end of the range asks for log(0).
        points = ((i + 0.5) / slices for i in range(slices))
        return [
            math.exp(scale + (a - 1) * math.log(x) + (b - 1) * math.log1p(-x)) / slices
            for x in points
        ]

    total = below = 0.0
    for e, l in zip(density(*early), density(*late)):
        total += l * (below + e / 2)
        below += e
    return total


def next_centre(centre: int, early: tuple[int, int], late: tuple[int, int]) -> int:
    if min(early[1], late[1]) < MIN_VIEWS:
        return centre
    p = late_better(early, late, 400)
    move = STEP if p >= CONFIDENCE else -STEP if p <= 1 - CONFIDENCE else 0
    return min(max(centre + move, LIMITS[0]), LIMITS[1])


def simulate(rate, views: int, rng: random.Random, check_every: int = 10) -> list[int]:
    """Run one experiment. rate(delay) is the true share of visitors who click."""
    centres = [30]
    tallies = [[0, 0], [0, 0]]
    for n in range(1, views + 1):
        side = rng.randrange(2)
        delay = centres[-1] + (STEP if side else -STEP)
        tallies[side][1] += 1
        tallies[side][0] += rng.random() < rate(delay)
        # The service checks every time. Checking every tenth view is close and far quicker.
        if n % check_every == 0:
            centre = next_centre(centres[-1], tuple(tallies[0]), tuple(tallies[1]))
            if centre != centres[-1]:
                centres.append(centre)
                tallies = [[0, 0], [0, 0]]
    return centres


SCENARIOS = {
    "delay makes no difference (6% click)": lambda d: 0.06,
    "earlier is better (10% at 10 s, 4% at 60 s)": lambda d: 0.10 - 0.0012 * (d - 10),
    "best at 45 s (12% there, less either side)": lambda d: max(0.12 - 0.002 * abs(d - 45), 0.01),
}


def simulate_all(views: int, runs: int, seed: int) -> None:
    for name, rate in SCENARIOS.items():
        rng = random.Random(seed)
        results = [simulate(rate, views, rng) for _ in range(runs)]
        finals = sorted(r[-1] for r in results)
        moved = sum(len(r) > 1 for r in results) / runs
        first = [r[1] for r in results if len(r) > 1]
        print(f"{name}\n  {views} views, {runs} runs: centre moved in {moved:.0%}")
        if first:
            print(f"  first move was earlier in {sum(f < 30 for f in first) / len(first):.0%}")
        low, middle, high = (finals[int(q * (runs - 1))] for q in (0.1, 0.5, 0.9))
        print(f"  final centre: {middle} s in the middle, 80% between {low} and {high} s")


def report(path: Path) -> None:
    """Read rows of round_id, centre, delay, views, clicks, as exported from the database."""
    rounds: dict[int, dict] = {}
    for row in json.loads(path.read_text()):
        entry = rounds.setdefault(row["round_id"], {"centre": row["centre"]})
        entry[row["delay"]] = (row["clicks"], row["views"])
    for number, entry in sorted(rounds.items()):
        centre = entry["centre"]
        early, late = (entry.get(centre + s, (0, 0)) for s in (-STEP, STEP))
        p = late_better(early, late)
        print(f"Round {number}: centre {centre} s")
        for label, delay, (clicks, views) in (
            ("early", centre - STEP, early),
            ("late", centre + STEP, late),
        ):
            print(f"  {label:5} glow at {delay} s: {clicks} clicks from {views} views")
        print(f"  chance the later glow is better: {p:.1%}")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    commands = parser.add_subparsers(dest="command", required=True)
    sim = commands.add_parser("simulate", help="try the rules on made-up visitors")
    sim.add_argument("--views", type=int, default=2000)
    sim.add_argument("--runs", type=int, default=200)
    sim.add_argument("--seed", type=int, default=1)
    commands.add_parser("report", help="summarise real totals").add_argument("file", type=Path)
    args = parser.parse_args()
    if args.command == "simulate":
        simulate_all(args.views, args.runs, args.seed)
    else:
        report(args.file)


if __name__ == "__main__":
    main()
