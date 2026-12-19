use crate::models::*;
use halogen::form::{DatePicker, Form, Select, TextInput, Textarea, Toggle};
use halogen::table::{Table, TextColumn};

#[halogen::resource(model = Activity, policy = ActivityPolicy, record_title_attribute = Activity::activity_type)]
impl halogen::ResourceHooks for ActivityResource {
    fn form(form: Form<Activity>) -> Form<Activity> {
        form.components((
            DatePicker::new(Activity::performed_on).required(),
            Select::new(Activity::activity_type)
                .options([("walk", "Walking"), ("run", "Running"), ("cycle", "Cycling")])
                .required(),
            TextInput::new(Activity::distance_m)
                .label("Distance (meters)")
                .integer()
                .min_value(1)
                .max_value(1000000)
                .required(),
            TextInput::new(Activity::duration_s)
                .label("Duration (seconds)")
                .integer()
                .min_value(1)
                .max_value(86400)
                .required(),
            TextInput::new(Activity::active_calories)
                .label("Active calories (optional)")
                .integer()
                .min_value(0)
                .max_value(20000),
            TextInput::new(Activity::avg_heart_rate)
                .label("Average HR (bpm)")
                .integer()
                .min_value(1)
                .max_value(300),
            TextInput::new(Activity::max_heart_rate)
                .label("Maximum HR (bpm)")
                .integer()
                .min_value(1)
                .max_value(300),
            TextInput::new(Activity::exertion)
                .label("Perceived exertion (1–10)")
                .integer()
                .min_value(1)
                .max_value(10),
            Textarea::new(Activity::notes).max_length(2000),
        ))
    }
    fn table(table: Table<Activity>) -> Table<Activity> {
        table.columns((
            TextColumn::new(Activity::performed_on).sortable(),
            TextColumn::new(Activity::activity_type).searchable().sortable(),
            TextColumn::computed("distance_km", |a: &Activity| {
                format!("{:.2}", a.distance_m as f64 / 1000.0)
            })
            .label("Distance (km)"),
            TextColumn::computed("duration", |a: &Activity| {
                format!("{}:{:02}", a.duration_s / 60, a.duration_s % 60)
            })
            .label("Duration (min:sec)"),
            TextColumn::computed("pace", |a: &Activity| {
                a.pace_seconds()
                    .map(crate::admin::dashboard::format_pace)
                    .unwrap_or_else(|| "—".into())
            })
            .label("Avg pace"),
            TextColumn::computed("speed", |a: &Activity| {
                a.speed_kmh().map(|v| format!("{v:.2}")).unwrap_or_else(|| "—".into())
            })
            .label("Speed (km/h)"),
            TextColumn::new(Activity::active_calories).label("Active calories"),
            TextColumn::new(Activity::avg_heart_rate).label("Avg HR"),
        ))
    }
}

#[halogen::resource(model = BodyMeasurement, policy = BodyMeasurementPolicy)]
impl halogen::ResourceHooks for BodyMeasurementResource {
    fn form(form: Form<BodyMeasurement>) -> Form<BodyMeasurement> {
        form.components((
            DatePicker::new(BodyMeasurement::measured_on).required(),
            TextInput::new(BodyMeasurement::weight_kg)
                .label("Weight (kg)")
                .numeric()
                .min_value(1.0)
                .max_value(500.0)
                .required(),
            TextInput::new(BodyMeasurement::waist_cm)
                .label("Waist (cm)")
                .numeric()
                .min_value(1.0)
                .max_value(400.0),
        ))
    }
    fn table(table: Table<BodyMeasurement>) -> Table<BodyMeasurement> {
        table.columns((
            TextColumn::new(BodyMeasurement::measured_on).sortable(),
            TextColumn::new(BodyMeasurement::weight_kg)
                .label("Weight (kg)")
                .sortable(),
            TextColumn::new(BodyMeasurement::waist_cm).label("Waist (cm)"),
        ))
    }
}

#[halogen::resource(model = Goal, policy = GoalPolicy, record_title_attribute = Goal::name)]
impl halogen::ResourceHooks for GoalResource {
    fn form(form: Form<Goal>) -> Form<Goal> {
        form.components((
            TextInput::new(Goal::name).required().max_length(120),
            TextInput::new(Goal::target_minutes_per_week)
                .label("Weekly target (minutes)")
                .integer()
                .min_value(1)
                .max_value(10080)
                .required(),
            Toggle::new(Goal::active),
        ))
    }
    fn table(table: Table<Goal>) -> Table<Goal> {
        table.columns((
            TextColumn::new(Goal::name).searchable(),
            TextColumn::new(Goal::target_minutes_per_week).label("Weekly minutes"),
            TextColumn::new(Goal::active),
        ))
    }
}
