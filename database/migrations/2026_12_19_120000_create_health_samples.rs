use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("health_samples", |table| {
            table.id();
            table.foreign_id("user_id").constrained().cascade_on_delete();
            table.string("source");
            table.string("sample_id");
            table.string("kind");
            table.string("started_at");
            table.string("ended_at");
            table.text("payload").nullable();
            table.boolean("deleted");
            table.timestamps();
            table.unique(["user_id", "source", "sample_id"]);
            table.index(["user_id", "source", "deleted", "started_at"]);
        })
        .await
}
