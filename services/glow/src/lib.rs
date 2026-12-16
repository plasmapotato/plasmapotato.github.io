//! Counts views and clicks for the glow experiment, as anonymous totals.
//!
//! GET  /experiment  the two delays being compared now
//! GET  /version     the commit this was built from
//! POST /view        a page load reached the moment of the earlier glow
//! POST /click       the first click on a contact button
//!
//! Nothing here reads, stores or logs an IP address, a cookie or a user agent.

pub mod model;

use model::{Belief, LAST_RANGE, MIN_COMPARISON, STEP, Tally, delays, range_start, update};
use serde::{Deserialize, Serialize, de::DeserializeOwned};
use worker::{Context, D1Database, Env, Headers, Method, Request, Response, Result, event};

#[derive(Deserialize)]
struct Round {
    id: u32,
    centre: u32,
}

#[derive(Serialize)]
struct Experiment {
    round: u32,
    centre: u32,
    delays: [u32; 2],
    #[serde(flatten)]
    belief: Belief,
}

#[derive(Deserialize)]
struct View {
    round: u32,
    delay: u32,
}

#[derive(Deserialize)]
#[serde(rename_all = "lowercase")]
enum Channel {
    Email,
    Phone,
}

#[derive(Deserialize)]
struct Click {
    round: u32,
    delay: u32,
    channel: Channel,
    seconds: f64,
}

/// Everyone's clicks for one delay, from 0-5 seconds up to 60 or more.
#[derive(Serialize)]
struct Comparison {
    ranges: Vec<u32>,
    yours: usize,
}

#[event(fetch)]
async fn fetch(mut request: Request, env: Env, _: Context) -> Result<Response> {
    let allowed = env.var("ALLOWED_ORIGIN")?.to_string();
    let origin = request.headers().get("Origin")?;
    let from_site = origin.as_deref() == Some(allowed.as_str());
    let db = env.d1("DB")?;

    let response = match (request.method(), request.path().as_str()) {
        (Method::Get, "/version") => Response::ok(env.var("COMMIT")?.to_string())?,
        (Method::Get, "/experiment") => Response::from_json(&current(&db).await?)?,
        (Method::Post, "/view" | "/click") if !from_site => Response::error("Wrong origin", 403)?,
        (Method::Post, "/view") => match body::<View>(&mut request).await {
            Some(view) => count_view(&db, view).await?,
            None => Response::error("Bad request", 400)?,
        },
        (Method::Post, "/click") => match body::<Click>(&mut request).await {
            Some(click) => count_click(&db, click).await?,
            None => Response::error("Bad request", 400)?,
        },
        _ => Response::error("Not found", 404)?,
    };

    let headers = Headers::new();
    if let Some(kind) = response.headers().get("Content-Type")? {
        headers.set("Content-Type", &kind)?;
    }
    headers.set("Access-Control-Allow-Origin", &allowed)?;
    headers.set("Cache-Control", "no-store")?;
    headers.set("Vary", "Origin")?;
    Ok(response.with_headers(headers))
}

async fn body<T: DeserializeOwned>(request: &mut Request) -> Option<T> {
    let text = request.text().await.ok()?;
    if text.len() > 200 {
        return None;
    }
    serde_json::from_str(&text).ok()
}

async fn latest_round(db: &D1Database) -> Result<Round> {
    db.prepare("SELECT id, centre FROM rounds ORDER BY id DESC LIMIT 1")
        .first(None)
        .await?
        .ok_or_else(|| "The database has no rounds. Run the migrations.".into())
}

async fn believe(db: &D1Database, round: &Round) -> Result<Belief> {
    #[derive(Deserialize)]
    struct Row {
        delay: u32,
        views: u32,
        clicks: u32,
    }
    let [early, late] = delays(round.centre);
    // Clicks before the earlier glow can't have been caused by it, so they don't count here.
    let rows: Vec<Row> = db
        .prepare(
            "SELECT delay, total AS views,
               (SELECT COALESCE(SUM(c.total), 0) FROM clicks c
                WHERE c.round_id = v.round_id AND c.delay = v.delay AND c.from_second >= ?2) AS clicks
             FROM views v WHERE round_id = ?1",
        )
        .bind(&[round.id.into(), early.into()])?
        .all()
        .await?
        .results()?;
    let tally = |delay| {
        rows.iter()
            .find(|row| row.delay == delay)
            .map(|row| Tally {
                clicks: row.clicks,
                views: row.views,
            })
            .unwrap_or_default()
    };
    Ok(update(round.centre, tally(early), tally(late)))
}

async fn current(db: &D1Database) -> Result<Experiment> {
    let round = latest_round(db).await?;
    Ok(Experiment {
        round: round.id,
        centre: round.centre,
        delays: delays(round.centre),
        belief: believe(db, &round).await?,
    })
}

/// Starts the next round if the latest one now has a clear answer.
async fn maybe_move(db: &D1Database) -> Result<()> {
    let round = latest_round(db).await?;
    if let Some(centre) = believe(db, &round).await?.next_centre {
        // Two requests can decide this at once. They agree on the id, so only one row is added.
        db.prepare("INSERT OR IGNORE INTO rounds (id, centre) VALUES (?1, ?2)")
            .bind(&[(round.id + 1).into(), centre.into()])?
            .run()
            .await?;
    }
    Ok(())
}

async fn is_real(db: &D1Database, round: u32, delay: u32) -> Result<bool> {
    let round: Option<Round> = db
        .prepare("SELECT id, centre FROM rounds WHERE id = ?1")
        .bind(&[round.into()])?
        .first(None)
        .await?;
    Ok(round.is_some_and(|round| delays(round.centre).contains(&delay)))
}

async fn count_view(db: &D1Database, view: View) -> Result<Response> {
    if !is_real(db, view.round, view.delay).await? {
        return Response::error("No such round", 400);
    }
    db.prepare(
        "INSERT INTO views (round_id, delay, total) VALUES (?1, ?2, 1)
         ON CONFLICT DO UPDATE SET total = total + 1",
    )
    .bind(&[view.round.into(), view.delay.into()])?
    .run()
    .await?;
    maybe_move(db).await?;
    Response::empty()
}

async fn count_click(db: &D1Database, click: Click) -> Result<Response> {
    if click.seconds < 0.0 || !is_real(db, click.round, click.delay).await? {
        return Response::error("No such round", 400);
    }
    let range = range_start(click.seconds);
    let channel = match click.channel {
        Channel::Email => "email",
        Channel::Phone => "phone",
    };
    db.prepare(
        "INSERT INTO clicks (round_id, delay, channel, from_second, total) VALUES (?1, ?2, ?3, ?4, 1)
         ON CONFLICT DO UPDATE SET total = total + 1",
    )
    .bind(&[
        click.round.into(),
        click.delay.into(),
        channel.into(),
        range.into(),
    ])?
    .run()
    .await?;
    maybe_move(db).await?;
    Response::from_json(&compare(db, click.delay, range).await?)
}

/// None until there are enough clicks for the comparison to mean something.
async fn compare(db: &D1Database, delay: u32, yours: u32) -> Result<Option<Comparison>> {
    #[derive(Deserialize)]
    struct Row {
        from_second: u32,
        total: u32,
    }
    let rows: Vec<Row> = db
        .prepare(
            "SELECT from_second, SUM(total) AS total FROM clicks WHERE delay = ?1 GROUP BY from_second",
        )
        .bind(&[delay.into()])?
        .all()
        .await?
        .results()?;
    let mut ranges = vec![0; (LAST_RANGE / STEP + 1) as usize];
    for row in rows {
        ranges[(row.from_second / STEP) as usize] = row.total;
    }
    Ok(
        (ranges.iter().sum::<u32>() >= MIN_COMPARISON).then_some(Comparison {
            ranges,
            yours: (yours / STEP) as usize,
        }),
    )
}
