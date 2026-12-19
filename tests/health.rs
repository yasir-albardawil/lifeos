use app::models::User;
use laravel::model::create;
use laravel::testing::prelude::*;

const TOKEN: &str = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
const SAMPLE_ID: &str = "12345678-1234-4321-9876-123456789abc";

async fn owner() -> laravel::Result<User> {
    Ok(create!(User {
        name: "Synthetic owner",
        email: "owner@example.test",
        password: "test-only-password",
        email_verified_at: laravel::now(),
    })
    .await?)
}

fn batch() -> serde_json::Value {
    json!({
        "samples": [{
            "sample_id": SAMPLE_ID, "kind": "workout",
            "started_at": "2026-01-01T10:00:00Z", "ended_at": "2026-01-01T10:30:00Z",
            "activity": "walk", "duration_s": 1800, "distance_m": 2000
        }],
        "deleted": []
    })
}

#[laravel::test]
async fn sync_requires_token_and_verified_owner(app: Application) -> laravel::Result<()> {
    app.post("/api/health/sync").json(batch()).await.assert_status(401);
    app.post("/api/health/sync")
        .token(TOKEN)
        .json(batch())
        .await
        .assert_status(401);
    let _owner = owner().await?;
    app.post("/api/health/sync")
        .token("wrong")
        .json(batch())
        .await
        .assert_status(401);
    app.get("/health/samples").await.assert_status(401);
    let other = User::factory().create().await?;
    app.get("/health/samples").acting_as(&other).await.assert_status(403);
    Ok(())
}

#[laravel::test]
async fn sync_is_idempotent_and_deletion_cannot_be_replayed(app: Application) -> laravel::Result<()> {
    let owner = owner().await?;
    for _ in 0..2 {
        app.post("/api/health/sync")
            .token(TOKEN)
            .json(batch())
            .await
            .assert_ok();
    }
    app.get("/health/samples").acting_as(&owner).await.assert_ok();
    let user_id = owner.id;
    let count =
        laravel::db::query!("SELECT COUNT(*) AS count FROM health_samples WHERE user_id = {user_id} AND deleted = 0")
            .select_as::<Count>()
            .await?;
    assert_eq!(count[0].count, 1);
    app.post("/api/health/sync")
        .token(TOKEN)
        .json(json!({"samples": [], "deleted": [SAMPLE_ID]}))
        .await
        .assert_ok();
    app.post("/api/health/sync")
        .token(TOKEN)
        .json(batch())
        .await
        .assert_ok();
    app.get("/health/samples")
        .acting_as(&owner)
        .await
        .assert_ok()
        .assert_json(json!({"samples": []}));
    Ok(())
}

#[derive(laravel::db::FromRow)]
struct Count {
    count: i64,
}

#[laravel::test]
async fn invalid_batch_is_rejected_and_export_is_separate(app: Application) -> laravel::Result<()> {
    let owner = owner().await?;
    let mut invalid = batch();
    invalid["samples"][0]["distance_m"] = json!(-1);
    app.post("/api/health/sync")
        .token(TOKEN)
        .json(invalid)
        .await
        .assert_status(422);
    app.get("/health/samples")
        .acting_as(&owner)
        .await
        .assert_ok()
        .assert_json(json!({"samples": []}));
    app.post("/health/import")
        .acting_as(&owner)
        .json(batch())
        .await
        .assert_ok();
    app.post("/api/health/sync")
        .token(TOKEN)
        .json(batch())
        .await
        .assert_ok();
    let user_id = owner.id;
    let count =
        laravel::db::query!("SELECT COUNT(*) AS count FROM health_samples WHERE user_id = {user_id} AND deleted = 0")
            .select_as::<Count>()
            .await?;
    assert_eq!(count[0].count, 2);
    app.delete("/health/samples").acting_as(&owner).await.assert_ok();
    app.get("/health/samples")
        .acting_as(&owner)
        .await
        .assert_ok()
        .assert_json(json!({"samples": []}));
    Ok(())
}
