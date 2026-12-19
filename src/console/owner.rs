use crate::config::lifeos::LifeOs;
use crate::models::User;
use halogen::json::{Map, Value};
use laravel::console::{Console, command};
use laravel::model::create;
use laravel::validation::{DatabaseRules, Rule, Rules, ValidationError};

/// Provision the configured LifeOS owner. The password is entered interactively.
#[command("make:halogen-user")]
pub async fn make_halogen_user(
    #[arg(long)] name: Option<String>,
    #[arg(long)] email: Option<String>,
    #[arg(long)] verified: bool,
    console: &mut Console,
) -> laravel::Result<u8> {
    let Some(configured_email) = laravel::config().section::<LifeOs>().owner_email.clone() else {
        console.error("Configure LIFEOS_OWNER_EMAIL in .env first.");
        return Ok(1);
    };
    if configured_email.trim().is_empty() {
        console.error("Configure LIFEOS_OWNER_EMAIL in .env first.");
        return Ok(1);
    }
    if !verified {
        console.error("Pass --verified to provision the owner from this trusted local console.");
        return Ok(1);
    }
    let email = email.unwrap_or_else(|| configured_email.clone());
    if !email.eq_ignore_ascii_case(&configured_email) {
        console.error("Email must match LIFEOS_OWNER_EMAIL.");
        return Ok(1);
    }
    let name = match name {
        Some(name) => name,
        None => console.ask("Name").required(true).await?,
    };
    let password = console.password("Password").required(true).await?;
    if password.chars().count() < 12 {
        console.error("Choose a password that is at least 12 characters.");
        return Ok(1);
    }
    let input = Map::from_iter([
        ("name".to_owned(), Value::from(name.as_str())),
        ("email".to_owned(), Value::from(email.as_str())),
        ("password".to_owned(), Value::from(password.as_str())),
    ]);
    let rules = Rules::new()
        .field("name", [Rule::required()])
        .field("email", (Rule::required(), Rule::email(), Rule::unique(User::email)))
        .field("password", [Rule::required(), Rule::password()]);
    match rules.validate(&input).await {
        Ok(()) => {}
        Err(ValidationError::Invalid(errors)) => {
            for message in errors.errors().values().flatten() {
                console.error(message);
            }
            return Ok(1);
        }
        Err(ValidationError::Failed(error)) => return Err(error),
    }
    create!(User {
        name: &name,
        email: &email,
        password: &password,
        email_verified_at: laravel::now()
    })
    .await?;
    console.success("LifeOS owner created.");
    Ok(0)
}
