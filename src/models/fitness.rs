use laravel::auth::policy;
use laravel::model::model;
use laravel::time::{Timestamp, civil::Date};

use super::User;
use crate::config::lifeos::LifeOs;

pub fn is_owner(user: &User) -> bool {
    laravel::config()
        .section::<LifeOs>()
        .owner_email
        .as_ref()
        .is_some_and(|email| !email.is_empty() && email.eq_ignore_ascii_case(&user.email))
        && user.email_verified_at.is_some()
}

#[model]
pub struct Activity {
    pub id: u64,
    pub performed_on: Date,
    pub activity_type: String,
    pub distance_m: i32,
    pub duration_s: i32,
    pub active_calories: Option<i32>,
    pub avg_heart_rate: Option<i32>,
    pub max_heart_rate: Option<i32>,
    pub exertion: Option<i32>,
    pub notes: Option<String>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

impl Activity {
    pub fn speed_kmh(&self) -> Option<f64> {
        (self.duration_s > 0).then(|| self.distance_m as f64 * 3.6 / self.duration_s as f64)
    }
    pub fn pace_seconds(&self) -> Option<f64> {
        (self.distance_m > 0 && self.duration_s > 0).then(|| self.duration_s as f64 * 1000.0 / self.distance_m as f64)
    }
}

#[model]
pub struct BodyMeasurement {
    pub id: u64,
    pub measured_on: Date,
    pub weight_kg: f64,
    pub waist_cm: Option<f64>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

#[model]
pub struct Goal {
    pub id: u64,
    pub name: String,
    pub target_minutes_per_week: i32,
    pub active: bool,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

macro_rules! owner_policy {
    ($policy:ident, $record:ty) => {
        pub struct $policy;
        #[policy]
        impl $policy {
            pub fn view_any(user: &User) -> bool {
                is_owner(user)
            }
            pub fn view(user: &User, _record: &$record) -> bool {
                is_owner(user)
            }
            pub fn create(user: &User) -> bool {
                is_owner(user)
            }
            pub fn update(user: &User, _record: &$record) -> bool {
                is_owner(user)
            }
            pub fn delete(user: &User, _record: &$record) -> bool {
                is_owner(user)
            }
        }
    };
}
owner_policy!(ActivityPolicy, Activity);
owner_policy!(BodyMeasurementPolicy, BodyMeasurement);
owner_policy!(GoalPolicy, Goal);

pub struct AdminPolicy;
#[policy]
impl AdminPolicy {
    pub fn view_panel(user: &User) -> bool {
        is_owner(user)
    }
}
