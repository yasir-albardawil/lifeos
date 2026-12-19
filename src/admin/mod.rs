pub mod dashboard;
pub mod resources;

use crate::models::{AdminPolicy, User};
use halogen::Panel;
use resources::{ActivityResource, BodyMeasurementResource, GoalResource};

pub fn panel() -> Panel<User> {
    Panel::new(AdminPolicy::view_panel)
        .brand_name("LifeOS")
        .renderer::<halogen_react::React>()
        .dashboard::<dashboard::FitnessDashboard>()
        .resource::<ActivityResource>()
        .resource::<BodyMeasurementResource>()
        .resource::<GoalResource>()
}
