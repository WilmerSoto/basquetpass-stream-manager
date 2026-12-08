use tauri::{Manager, Url, Webview};

const BROWSER_WINDOW: &str = "encoder-browser";
const BROWSER_UI: &str = "encoder-browser-ui";
const ENCODER_PAGE_PREFIX: &str = "encoder-page-";

#[tauri::command]
pub fn navigate_encoder_home(source: Webview, label: String, url: String) -> Result<(), String> {
  if source.label() != BROWSER_UI || source.window().label() != BROWSER_WINDOW {
    return Err("Vista del navegador no autorizada.".into());
  }

  let target = source
    .app_handle()
    .get_webview(&label)
    .filter(|view| {
      view.label().starts_with(ENCODER_PAGE_PREFIX) && view.window().label() == BROWSER_WINDOW
    })
    .ok_or("No se encontró la pestaña del encoder.")?;

  target
    .navigate(encoder_url(&url)?)
    .map_err(|error| error.to_string())
}

fn encoder_url(url: &str) -> Result<Url, String> {
  let url = Url::parse(url).map_err(|_| "El enlace del encoder no es válido.")?;
  if !matches!(url.scheme(), "http" | "https") || !url.has_host() {
    return Err("El enlace del encoder debe usar HTTP o HTTPS.".into());
  }
  Ok(url)
}

#[cfg(test)]
mod tests {
  use super::encoder_url;

  #[test]
  fn preserves_the_assigned_destination() {
    for url in [
      "https://example.test/encoder?number=7#config",
      "http://127.0.0.1:8080/7",
    ] {
      assert_eq!(encoder_url(url).unwrap().as_str(), url);
    }
  }

  #[test]
  fn rejects_relative_and_non_http_targets() {
    for url in [
      "/login",
      "file:///C:/test.html",
      "javascript:alert(1)",
      "data:text/html,login",
    ] {
      assert!(encoder_url(url).is_err(), "accepted {url}");
    }
  }
}
