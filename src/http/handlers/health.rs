use laravel::db;
use laravel::prelude::*;
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use subtle::ConstantTimeEq;

use crate::config::lifeos::LifeOs;
use crate::models::{User, is_owner};

#[derive(Deserialize, Serialize, laravel::validation::Validate)]
#[serde(deny_unknown_fields)]
struct Sample {
    sample_id: String,
    kind: String,
    started_at: String,
    ended_at: String,
    value: Option<f64>,
    activity: Option<String>,
    duration_s: Option<f64>,
    distance_m: Option<f64>,
    calories: Option<f64>,
    avg_bpm: Option<f64>,
}

#[derive(Deserialize, laravel::validation::Validate)]
#[serde(deny_unknown_fields)]
struct Batch {
    samples: Vec<Sample>,
    deleted: Vec<String>,
}

#[derive(db::FromRow, Serialize)]
struct Stored {
    source: String,
    sample_id: String,
    kind: String,
    started_at: String,
    payload: String,
}

fn response(status: u16, data: Value) -> Response {
    (
        laravel::http::StatusCode::from_u16(status).expect("valid status"),
        [("cache-control", "no-store")],
        Json(data),
    )
        .into_response()
}

fn uuid(id: &str) -> bool {
    id.len() == 36
        && id.bytes().enumerate().all(|(i, b)| {
            if [8, 13, 18, 23].contains(&i) {
                b == b'-'
            } else {
                b.is_ascii_hexdigit() && !b.is_ascii_uppercase()
            }
        })
}

fn date(value: &str) -> bool {
    value.len() == 20 && value.ends_with('Z') && value.parse::<laravel::time::Timestamp>().is_ok()
}

fn number(value: Option<f64>, min: f64, max: f64) -> bool {
    value.is_none_or(|n| n.is_finite() && (min..=max).contains(&n))
}

fn valid(sample: &Sample) -> bool {
    if !uuid(&sample.sample_id)
        || !date(&sample.started_at)
        || !date(&sample.ended_at)
        || sample.started_at > sample.ended_at
    {
        return false;
    }
    match sample.kind.as_str() {
        "workout" => {
            sample.value.is_none()
                && sample
                    .activity
                    .as_deref()
                    .is_some_and(|a| matches!(a, "walk" | "run" | "cycle" | "other"))
                && sample.duration_s.is_some()
                && number(sample.duration_s, 0.0, 604800.0)
                && number(sample.distance_m, 0.0, 2_000_000.0)
                && number(sample.calories, 0.0, 100_000.0)
                && number(sample.avg_bpm, 1.0, 400.0)
        }
        "weight" | "heart_rate" | "resting_heart_rate" => {
            sample.activity.is_none()
                && sample.duration_s.is_none()
                && sample.distance_m.is_none()
                && sample.calories.is_none()
                && sample.avg_bpm.is_none()
                && sample.value.is_some()
                && number(sample.value, 0.01, if sample.kind == "weight" { 1000.0 } else { 400.0 })
        }
        _ => false,
    }
}

fn token_matches(expected: Option<&str>, supplied: Option<&str>) -> bool {
    match (expected, supplied) {
        (Some(a), Some(b)) if a.len() == 64 && b.len() == 64 && a.bytes().all(|x| x.is_ascii_hexdigit()) => {
            bool::from(a.as_bytes().ct_eq(b.as_bytes()))
        }
        _ => false,
    }
}

pub async fn sync(request: Request) -> laravel::Result<Response> {
    let config = laravel::config().section::<LifeOs>().clone();
    if !token_matches(config.health_token.as_deref(), request.bearer_token()) {
        return Ok(response(401, json!({"message": "Unauthorized"})));
    }
    let Some(email) = config.owner_email.clone() else {
        return Ok(response(401, json!({"message": "Unauthorized"})));
    };
    let Some(user) = User::query().filter(User::email.eq(email)).first().await? else {
        return Ok(response(401, json!({"message": "Unauthorized"})));
    };
    if !is_owner(&user) {
        return Ok(response(401, json!({"message": "Unauthorized"})));
    }
    let Ok(batch) = request.parse::<Batch>() else {
        return Ok(response(422, json!({"message": "Invalid health batch"})));
    };
    save(user.id, "healthkit", batch).await
}

pub async fn import(Authenticated(user): Authenticated<User>, request: Request) -> laravel::Result<Response> {
    if !is_owner(&user) {
        return Ok(response(403, json!({"message": "Forbidden"})));
    }
    let Ok(batch) = request.parse::<Batch>() else {
        return Ok(response(422, json!({"message": "Invalid health batch"})));
    };
    if !batch.deleted.is_empty() {
        return Ok(response(422, json!({"message": "Export cannot delete samples"})));
    }
    save(user.id, "export", batch).await
}

async fn save(user_id: u64, source: &str, batch: Batch) -> laravel::Result<Response> {
    if batch.samples.len() + batch.deleted.len() > 500
        || !batch.samples.iter().all(valid)
        || !batch.deleted.iter().all(|id| uuid(id))
    {
        return Ok(response(422, json!({"message": "Invalid health batch"})));
    }
    let received = batch.samples.len();
    let deleted = batch.deleted.len();
    db::transaction(async |tx| {
        for sample in &batch.samples {
            let payload = serde_json::to_string(sample).expect("validated finite sample");
            let (id, kind, start, end) = (
                &sample.sample_id, &sample.kind, &sample.started_at, &sample.ended_at
            );
            db::query!(tx, "INSERT INTO health_samples (user_id, source, sample_id, kind, started_at, ended_at, payload, deleted, created_at, updated_at) VALUES ({user_id}, {source}, {id}, {kind}, {start}, {end}, {payload}, 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP) ON CONFLICT(user_id, source, sample_id) DO NOTHING")
                .update().await?;
        }
        for id in &batch.deleted {
            db::query!(tx, "INSERT INTO health_samples (user_id, source, sample_id, kind, started_at, ended_at, payload, deleted, created_at, updated_at) VALUES ({user_id}, {source}, {id}, '', '', '', NULL, 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP) ON CONFLICT(user_id, source, sample_id) DO UPDATE SET deleted = 1, payload = NULL, kind = '', started_at = '', ended_at = '', updated_at = CURRENT_TIMESTAMP")
                .update().await?;
        }
        Ok(())
    }).await?;
    Ok(response(200, json!({"received": received, "deleted": deleted})))
}

pub async fn index(Authenticated(user): Authenticated<User>) -> laravel::Result<Response> {
    if !is_owner(&user) {
        return Ok(response(403, json!({"message": "Forbidden"})));
    }
    let user_id = user.id;
    // Keep the dashboard bounded; do not send the complete heart-rate history.
    let rows = db::query!("SELECT source, sample_id, kind, started_at, payload FROM (SELECT source, sample_id, kind, started_at, payload, ROW_NUMBER() OVER (PARTITION BY source, kind ORDER BY started_at DESC, id DESC) AS rank FROM health_samples WHERE user_id = {user_id} AND deleted = 0) WHERE rank <= 100 ORDER BY started_at DESC")
        .select_as::<Stored>().await?;
    Ok(response(200, json!({"samples": rows})))
}

pub async fn destroy(Authenticated(user): Authenticated<User>) -> laravel::Result<Response> {
    if !is_owner(&user) {
        return Ok(response(403, json!({"message": "Forbidden"})));
    }
    let user_id = user.id;
    db::query!("DELETE FROM health_samples WHERE user_id = {user_id}")
        .delete()
        .await?;
    Ok(response(200, json!({"deleted": true})))
}
