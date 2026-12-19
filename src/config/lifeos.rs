use laravel::config::Section;

#[derive(Debug, Clone, Section)]
pub struct LifeOs {
    #[env("LIFEOS_OWNER_EMAIL")]
    pub owner_email: Option<String>,
    #[env("LIFEOS_HEALTH_TOKEN")]
    pub health_token: Option<String>,
}
