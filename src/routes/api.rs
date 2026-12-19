use laravel::prelude::*;
use serde_json::json;

pub fn routes(route: &mut Router) {
    route.post("/health/sync", crate::http::handlers::health::sync);
    route.get("/version", async || Json(json!({ "laravel": laravel::VERSION })));
}
