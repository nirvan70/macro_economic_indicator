#!/usr/bin/env python3
"""Emit CME FedWatch move probabilities aligned with the FedWatch tool chart.

For each FOMC meeting the headline bar is the probability that the meeting
itself delivers a +25bp hike (step from that meeting's start rate to end
rate). That matches the CME FedWatch meeting chart, not the cumulative
probability of ending in today's +25bp target band after many meetings.

Requires: pip install cme-fedwatch
"""

from __future__ import annotations

import json
import math
import sys

from cme_fedwatch.api import fetch_effr, fetch_target_range, get_settlements
from cme_fedwatch.calc import (
    _implied_averages,
    _next_month,
    _prev_month,
    _solve_rate_curve,
    _step_distribution,
    calculate,
    current_target_range,
)
from cme_fedwatch.fomc import (
    FOMC_MEETINGS,
    get_upcoming_meetings,
    meeting_to_contract_code,
    schedule_horizon,
)


def _target_label(lower: float, upper: float) -> str:
    return f"{lower:.2f}%-{upper:.2f}%"


def move_probs_from_step(step: dict[int, float]) -> dict[str, float]:
    """Classify this meeting's step distribution into hold / +25 / ≥+50 / cut."""
    hold = 0.0
    hike25 = 0.0
    hike50_plus = 0.0
    cut = 0.0
    for moves, p in step.items():
        share = float(p) * 100.0
        if moves <= -1:
            cut += share
        elif moves == 0:
            hold += share
        elif moves == 1:
            hike25 += share
        else:
            hike50_plus += share
    return {
        "hold": round(hold, 1),
        "hike25": round(hike25, 1),
        "hike50Plus": round(hike50_plus, 1),
        "cut": round(cut, 1),
        "anyHike": round(hike25 + hike50_plus, 1),
    }


def cumulative_above_current(
    probabilities: dict[str, float], current_target: str
) -> float:
    """CME methodology: P(hike) = sum of bands above the current target."""
    cur_lo, cur_hi = [float(x) for x in current_target.replace("%", "").split("-")]
    total = 0.0
    for band, raw in probabilities.items():
        lo, hi = [float(x) for x in band.replace("%", "").split("-")]
        if lo >= cur_hi - 1e-9:
            total += float(raw)
    return round(total, 1)


def main() -> int:
    try:
        import cme_fedwatch  # noqa: F401 — presence check
    except ImportError:
        print(
            json.dumps(
                {
                    "ok": False,
                    "error": "cme-fedwatch not installed (pip install cme-fedwatch)",
                }
            )
        )
        return 1

    try:
        settlements = get_settlements()
        meetings_list = get_upcoming_meetings(settlements.trade_date)
        try:
            lower, upper = fetch_target_range()
        except Exception:
            lower, upper = current_target_range(fetch_effr())
        current_target = _target_label(lower, upper)

        averages = _implied_averages(settlements.rows)
        known = FOMC_MEETINGS
        meeting_months = {(m.year, m.month): m for m in known}
        meeting_months.update({(m.year, m.month): m for m in meetings_list})

        months: list[tuple[int, int]] = []
        ym = _prev_month(meetings_list[0].year, meetings_list[0].month)
        last = _next_month(meetings_list[-1].year, meetings_list[-1].month)
        while ym <= last:
            months.append(ym)
            ym = _next_month(*ym)

        horizon = schedule_horizon()
        horizon_month = (horizon.year, horizon.month)
        start, end = _solve_rate_curve(
            averages, meeting_months, months, horizon_month
        )

        cumulative_rows = calculate(
            settlements.rows,
            meetings_list,
            (lower, upper),
            horizon,
        )
        by_date = {row["date"]: row for row in cumulative_rows}
        effr = fetch_effr()
    except Exception as exc:  # noqa: BLE001
        print(json.dumps({"ok": False, "error": str(exc)}))
        return 1

    if not meetings_list:
        print(json.dumps({"ok": False, "error": "no upcoming FOMC priced"}))
        return 1

    outlook = []
    for meeting in meetings_list:
        ym = (meeting.year, meeting.month)
        if ym not in start or ym not in end:
            break
        step = _step_distribution(start[ym], end[ym])
        # Drop mass that is numerically ~0 after float noise.
        step = {
            k: v
            for k, v in step.items()
            if v is not None and not math.isnan(v) and v > 1e-12
        }
        moves = move_probs_from_step(step)
        cum = by_date.get(meeting.isoformat(), {})
        probabilities = cum.get("probabilities") or {}
        outlook.append(
            {
                "period": meeting.isoformat(),
                # CME FedWatch meeting chart: +25bp hike *at this meeting*.
                "value": moves["hike25"],
                "contract": meeting_to_contract_code(meeting),
                "probabilities": probabilities,
                "hold": moves["hold"],
                "hike25": moves["hike25"],
                "hike50Plus": moves["hike50Plus"],
                "cut": moves["cut"],
                "anyHike": moves["anyHike"],
                "cumulativeHike": cumulative_above_current(
                    probabilities, current_target
                )
                if probabilities
                else moves["anyHike"],
                "startRate": round(start[ym], 4),
                "endRate": round(end[ym], 4),
            }
        )

    if not outlook:
        print(json.dumps({"ok": False, "error": "no FOMC meetings priced"}))
        return 1

    first = outlook[0]
    print(
        json.dumps(
            {
                "ok": True,
                "currentTarget": current_target,
                "effr": effr,
                "tradeDate": settlements.trade_date.isoformat(),
                "meetingDate": first["period"],
                "hikeProbability": first["value"],
                "hold": first["hold"],
                "hike25": first["hike25"],
                "hike50Plus": first["hike50Plus"],
                "cut": first["cut"],
                "anyHike": first["anyHike"],
                "outlook": outlook,
                "sourceUrl": "https://www.cmegroup.com/markets/interest-rates/cme-fedwatch-tool.html",
            }
        )
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
