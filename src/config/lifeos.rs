use laravel::config::Section;

#[derive(Debug, Clone, Section)]
pub struct LifeOs {
    #[env("LIFEOS_OWNER_EMAIL")]
    pub owner_email: Option<String>,
}
