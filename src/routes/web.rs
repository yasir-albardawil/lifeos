use laravel::prelude::*;

use crate::http::handlers::welcome;

pub fn routes(route: &mut Router) {
    route.get("/", welcome::show);
    route
        .get("/health/samples", crate::http::handlers::health::index)
        .middleware(laravel::auth::Authenticate);
    route
        .post("/health/import", crate::http::handlers::health::import)
        .middleware(laravel::auth::Authenticate);
    route
        .delete("/health/samples", crate::http::handlers::health::destroy)
        .middleware(laravel::auth::Authenticate);

    route.fallback(async || laravel::abort(404));
}
