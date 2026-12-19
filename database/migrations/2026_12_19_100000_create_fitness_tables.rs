use laravel::db::Transaction;
pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema().create("activities", |table| {
        table.id();
        table.date("performed_on");
        table.string("activity_type");
        table.integer("distance_m");
        table.integer("duration_s");
        table.integer("active_calories").nullable();
        table.integer("avg_heart_rate").nullable();
        table.integer("max_heart_rate").nullable();
        table.integer("exertion").nullable();
        table.text("notes").nullable();
        table.timestamps();
        table.index(["performed_on", "activity_type"]);
    }).await?;
    tx.schema().create("body_measurements", |table| {
        table.id();
        table.date("measured_on");
        table.double("weight_kg");
        table.double("waist_cm").nullable();
        table.timestamps();
        table.index(["measured_on"]);
    }).await?;
    tx.schema().create("goals", |table| {
        table.id();
        table.string("name");
        table.integer("target_minutes_per_week");
        table.boolean("active");
        table.timestamps();
    }).await
}
