//! Decides which way to move the glow.
//!
//! Each round compares two delays, five seconds either side of a centre. Both click rates start
//! from a flat Beta(1, 1) prior and every view and click updates them. The centre moves when one
//! delay is very likely to be the better one.

use serde::Serialize;

pub const STEP: u32 = 5;
pub const MIN_CENTRE: u32 = 10;
pub const MAX_CENTRE: u32 = 60;
/// Views each delay needs before the centre may move, so a lucky start can't move it.
/// This and CONFIDENCE were chosen with analysis/glow.py: at 95% and 100 views, the centre moved
/// in about 4 of 10 simulated runs of 2,000 views even when the delay made no difference.
pub const MIN_VIEWS: u32 = 200;
pub const CONFIDENCE: f64 = 0.98;
/// Clicks needed before visitors are shown how they compare.
pub const MIN_COMPARISON: u32 = 100;
pub const LAST_RANGE: u32 = 60;

#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Tally {
    pub clicks: u32,
    pub views: u32,
}

#[derive(Debug, PartialEq, Serialize)]
pub struct Belief {
    /// Probability that the later glow gets a higher share of clicks.
    pub late_better: f64,
    /// The centre, pulled towards the likelier winner. This moves with every view and click.
    pub estimate: f64,
    /// Where the next round should be centred, if the answer is clear enough.
    #[serde(skip)]
    pub next_centre: Option<u32>,
}

pub fn delays(centre: u32) -> [u32; 2] {
    [centre - STEP, centre + STEP]
}

/// The start of the five second range that a click falls into.
pub fn range_start(seconds: f64) -> u32 {
    ((seconds / f64::from(STEP)) as u32 * STEP).min(LAST_RANGE)
}

pub fn update(centre: u32, early: Tally, late: Tally) -> Belief {
    let late_better = probability_late_better(early, late);
    let enough = early.views >= MIN_VIEWS && late.views >= MIN_VIEWS;
    let target = if late_better >= CONFIDENCE {
        centre + STEP
    } else if late_better <= 1.0 - CONFIDENCE {
        centre - STEP
    } else {
        centre
    }
    .clamp(MIN_CENTRE, MAX_CENTRE);
    Belief {
        late_better,
        estimate: f64::from(centre) + f64::from(STEP) * (2.0 * late_better - 1.0),
        next_centre: (enough && target != centre).then_some(target),
    }
}

/// Exact P(late > early) for two Beta posteriors with whole number parameters.
fn probability_late_better(early: Tally, late: Tally) -> f64 {
    let posterior = |t: Tally| {
        (
            t.clicks as usize + 1,
            t.views.saturating_sub(t.clicks) as usize + 1,
        )
    };
    let (a1, b1) = posterior(early);
    let (a2, b2) = posterior(late);

    // ln_gamma[n] = ln((n - 1)!)
    let mut ln_gamma = vec![0.0; a1 + b1 + a2 + b2 + 1];
    for n in 2..ln_gamma.len() {
        ln_gamma[n] = ln_gamma[n - 1] + ((n - 1) as f64).ln();
    }
    let ln_beta = |a: usize, b: usize| ln_gamma[a] + ln_gamma[b] - ln_gamma[a + b];

    (0..a2)
        .map(|i| {
            (ln_beta(a1 + i, b1 + b2)
                - ((b2 + i) as f64).ln()
                - ln_beta(1 + i, b2)
                - ln_beta(a1, b1))
            .exp()
        })
        .sum::<f64>()
        .clamp(0.0, 1.0)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn tally(clicks: u32, views: u32) -> Tally {
        Tally { clicks, views }
    }

    /// The same cases are checked by the Python analysis, which works them out another way.
    #[test]
    fn agrees_with_the_shared_cases() {
        #[derive(serde::Deserialize)]
        struct Case {
            early: (u32, u32),
            late: (u32, u32),
            late_better: f64,
        }
        let cases: Vec<Case> =
            serde_json::from_str(include_str!("../fixtures/cases.json")).unwrap();
        assert!(cases.len() > 2);
        for case in cases {
            let got = probability_late_better(
                tally(case.early.0, case.early.1),
                tally(case.late.0, case.late.1),
            );
            assert!(
                (got - case.late_better).abs() < 1e-6,
                "{:?} vs {:?}: {got}",
                case.early,
                case.late
            );
        }
    }

    #[test]
    fn starts_at_thirty_and_each_click_pulls_towards_its_side() {
        let start = update(30, tally(0, 0), tally(0, 0));
        assert!((start.estimate - 30.0).abs() < 1e-9);
        let before = update(30, tally(3, 40), tally(3, 40)).estimate;
        assert!(update(30, tally(4, 40), tally(3, 40)).estimate < before);
        assert!(update(30, tally(3, 40), tally(4, 40)).estimate > before);
    }

    #[test]
    fn moves_only_with_enough_views_and_confidence() {
        assert_eq!(update(30, tally(0, 199), tally(50, 199)).next_centre, None);
        assert_eq!(update(30, tally(10, 200), tally(12, 200)).next_centre, None);
        assert_eq!(
            update(30, tally(5, 200), tally(40, 200)).next_centre,
            Some(35)
        );
        assert_eq!(
            update(30, tally(40, 200), tally(5, 200)).next_centre,
            Some(25)
        );
    }

    #[test]
    fn stays_inside_its_limits() {
        assert_eq!(
            update(MIN_CENTRE, tally(90, 200), tally(5, 200)).next_centre,
            None
        );
        assert_eq!(
            update(MAX_CENTRE, tally(5, 200), tally(90, 200)).next_centre,
            None
        );
    }

    #[test]
    fn copes_with_more_clicks_than_views() {
        let odd = update(30, tally(9, 3), tally(0, 0));
        assert!(odd.late_better.is_finite());
    }

    #[test]
    fn groups_seconds_into_ranges() {
        assert_eq!(range_start(0.0), 0);
        assert_eq!(range_start(24.9), 20);
        assert_eq!(range_start(25.0), 25);
        assert_eq!(range_start(9999.0), 60);
    }
}
