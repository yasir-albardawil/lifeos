use crate::models::{Activity, BodyMeasurement, Goal, User};
use halogen::widgets::{ChartWidget, Context, Dataset, Stat, StatsOverviewWidget, Widget, Widgets};
use halogen::{Dashboard, PanelPage};
use laravel::time::{Dates, ToSpan};

pub struct FitnessDashboard;
impl PanelPage for FitnessDashboard {
    type User = User;
    const SLUG: &'static str = "";
}
impl Dashboard for FitnessDashboard {
    type Filters = ();
    fn widgets(widgets: Widgets<User>) -> Widgets<User> {
        widgets
            .add::<Overview>()
            .add::<DistanceChart>()
            .add::<PaceChart>()
            .add::<WeightChart>()
            .add::<HeartRateChart>()
            .add::<MinutesChart>()
    }
}

#[derive(Widget)]
pub struct Overview;
impl Widget for Overview {
    type User = User;
    type Filters = ();
    type Content = StatsOverviewWidget;
    async fn content(_context: &Context<'_, Self>) -> laravel::Result<Self::Content> {
        let now = laravel::now();
        let today = now.date();
        let week = now.minus(6.days()).date();
        let month = now.minus(29.days()).date();
        let records = Activity::query()
            .filter(Activity::performed_on.ge(month) & Activity::performed_on.le(today))
            .get()
            .await?;
        let recent: Vec<_> = records.iter().filter(|a| a.performed_on >= week).collect();
        let mins: f64 = recent.iter().map(|a| a.duration_s as f64 / 60.0).sum();
        let km: f64 = records.iter().map(|a| a.distance_m as f64 / 1000.0).sum();
        let target = Goal::query()
            .filter(Goal::active.eq(true))
            .latest(Goal::id)
            .first()
            .await?;
        let weight = BodyMeasurement::query()
            .latest(BodyMeasurement::measured_on)
            .first()
            .await?;
        let walks: Vec<_> = recent.iter().filter(|a| a.activity_type == "walk").collect();
        let distance: f64 = walks.iter().map(|a| a.distance_m as f64).sum();
        let duration: f64 = walks.iter().map(|a| a.duration_s as f64).sum();
        let pace = if distance > 0.0 {
            format_pace(duration * 1000.0 / distance)
        } else {
            "—".into()
        };
        let speed = if duration > 0.0 {
            format!("{:.2} km/h", distance * 3.6 / duration)
        } else {
            "—".into()
        };
        Ok(StatsOverviewWidget::new([
            Stat::new("Activity · last 7 days", format!("{mins:.0} min"))
                .description(format!("{} sessions", recent.len())),
            Stat::new("Distance · last 30 days", format!("{km:.2} km")),
            Stat::new("Walking pace · last 7 days", pace),
            Stat::new("Walking speed · last 7 days", speed),
            Stat::new(
                "Latest weight",
                weight
                    .map(|w| format!("{:.1} kg", w.weight_kg))
                    .unwrap_or_else(|| "—".into()),
            ),
            Stat::new(
                "Weekly goal",
                target
                    .map(|g| format!("{:.0} / {} min", mins, g.target_minutes_per_week))
                    .unwrap_or_else(|| "No active goal".into()),
            ),
        ]))
    }
}
pub fn format_pace(seconds: f64) -> String {
    let seconds = seconds.round() as u64;
    format!("{}:{:02} min/km", seconds / 60, seconds % 60)
}

async fn recent_activities() -> laravel::Result<Vec<Activity>> {
    Ok(Activity::query()
        .order_by(Activity::performed_on.asc())
        .order_by(Activity::id.asc())
        .get()
        .await?)
}

#[derive(Widget)]
pub struct DistanceChart;
impl Widget for DistanceChart {
    type User = User;
    type Filters = ();
    type Content = ChartWidget;
    const HEADING: Option<&'static str> = Some("Session distance (km)");
    async fn content(_context: &Context<'_, Self>) -> laravel::Result<ChartWidget> {
        let mut rows = recent_activities().await?;
        if rows.len() > 30 {
            rows.drain(..rows.len() - 30);
        }
        Ok(ChartWidget::bar()
            .labels(rows.iter().map(|a| a.performed_on.to_string()))
            .dataset(Dataset::new(
                "Distance (km)",
                rows.iter().map(|a| a.distance_m as f64 / 1000.0),
            )))
    }
}

#[derive(Widget)]
pub struct PaceChart;
impl Widget for PaceChart {
    type User = User;
    type Filters = ();
    type Content = ChartWidget;
    const HEADING: Option<&'static str> = Some("Walking pace (min/km)");
    const DESCRIPTION: Option<&'static str> = Some("Lower pace means greater speed, not necessarily better health.");
    async fn content(_context: &Context<'_, Self>) -> laravel::Result<ChartWidget> {
        let mut rows: Vec<_> = recent_activities()
            .await?
            .into_iter()
            .filter(|a| a.activity_type == "walk" && a.pace_seconds().is_some())
            .collect();
        if rows.len() > 30 {
            rows.drain(..rows.len() - 30);
        }
        Ok(ChartWidget::line()
            .labels(rows.iter().map(|a| a.performed_on.to_string()))
            .dataset(Dataset::new(
                "Minutes / km",
                rows.iter().map(|a| a.pace_seconds().unwrap_or_default() / 60.0),
            )))
    }
}

#[derive(Widget)]
pub struct WeightChart;
impl Widget for WeightChart {
    type User = User;
    type Filters = ();
    type Content = ChartWidget;
    const HEADING: Option<&'static str> = Some("Weight trend (kg)");
    async fn content(_context: &Context<'_, Self>) -> laravel::Result<ChartWidget> {
        let mut rows = BodyMeasurement::query()
            .order_by(BodyMeasurement::measured_on.asc())
            .get()
            .await?;
        if rows.len() > 30 {
            rows.drain(..rows.len() - 30);
        }
        Ok(ChartWidget::line()
            .labels(rows.iter().map(|a| a.measured_on.to_string()))
            .dataset(Dataset::new("Weight (kg)", rows.iter().map(|a| a.weight_kg))))
    }
}

#[derive(Widget)]
pub struct HeartRateChart;
impl Widget for HeartRateChart {
    type User = User;
    type Filters = ();
    type Content = ChartWidget;
    const HEADING: Option<&'static str> = Some("Recorded average heart rate (bpm)");
    const DESCRIPTION: Option<&'static str> = Some("Walking sessions with a recorded average heart rate only.");
    async fn content(_context: &Context<'_, Self>) -> laravel::Result<ChartWidget> {
        let mut rows: Vec<_> = recent_activities()
            .await?
            .into_iter()
            .filter(|a| a.activity_type == "walk" && a.avg_heart_rate.is_some())
            .collect();
        if rows.len() > 30 {
            rows.drain(..rows.len() - 30);
        }
        Ok(ChartWidget::line()
            .labels(rows.iter().map(|a| a.performed_on.to_string()))
            .dataset(Dataset::new(
                "Average bpm",
                rows.iter().filter_map(|a| a.avg_heart_rate.map(f64::from)),
            )))
    }
}

#[derive(Widget)]
pub struct MinutesChart;
impl Widget for MinutesChart {
    type User = User;
    type Filters = ();
    type Content = ChartWidget;
    const HEADING: Option<&'static str> = Some("Activity minutes · last 7 days");
    async fn content(_context: &Context<'_, Self>) -> laravel::Result<ChartWidget> {
        let now = laravel::now();
        let days: Vec<_> = (0..7).rev().map(|offset| now.minus(offset.days()).date()).collect();
        let records = Activity::query()
            .filter(Activity::performed_on.ge(days[0]) & Activity::performed_on.le(days[6]))
            .get()
            .await?;
        Ok(ChartWidget::bar()
            .labels(days.iter().map(ToString::to_string))
            .dataset(Dataset::new(
                "Minutes",
                days.iter().map(|d| {
                    records
                        .iter()
                        .filter(|a| a.performed_on == *d)
                        .map(|a| f64::from(a.duration_s) / 60.0)
                        .sum()
                }),
            )))
    }
}
