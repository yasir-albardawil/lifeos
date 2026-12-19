use app::admin::dashboard::format_pace;
use app::models::{Activity, User, is_owner};
use laravel::model::create;
use laravel::testing::prelude::*;

#[test]
fn pace_rounds_to_valid_minutes_and_seconds() {
    assert_eq!(format_pace(720.0), "12:00 min/km");
    assert_eq!(format_pace(719.8), "12:00 min/km");
}

#[laravel::test]
async fn synthetic_activity_persists_and_calculates_metrics(_app: Application) -> laravel::Result<()> {
    let activity = create!(Activity {
        performed_on: laravel::time::today(),
        activity_type: "walk",
        distance_m: 5000,
        duration_s: 3600,
        active_calories: None::<i32>,
        avg_heart_rate: None::<i32>,
        max_heart_rate: None::<i32>,
        exertion: None::<i32>,
        notes: None::<String>,
    })
    .await?;
    assert_eq!(activity.pace_seconds(), Some(720.0));
    assert_eq!(activity.speed_kmh(), Some(5.0));
    assert_eq!(activity.avg_heart_rate, None);
    Ok(())
}

#[laravel::test]
async fn only_configured_verified_owner_is_allowed(_app: Application) -> laravel::Result<()> {
    let owner = create!(User {
        name: "Test owner",
        email: "owner@example.test",
        email_verified_at: laravel::now(),
        password: "test-only-password",
    })
    .await?;
    let other = User::factory().create().await?;
    assert!(is_owner(&owner));
    assert!(!is_owner(&other));
    Ok(())
}

#[laravel::test]
fn fitness_panel_boots(_app: Application) {
    halogen::testing::assert_panel_boots(&app::admin::panel());
}

#[laravel::test]
async fn dashboard_requires_sign_in(app: Application) {
    app.get("/admin").await.assert_redirect_to("/admin/login");
}
