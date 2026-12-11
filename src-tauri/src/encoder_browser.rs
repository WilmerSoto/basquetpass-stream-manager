use tauri::Url;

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
