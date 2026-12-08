fn main() {
  let attributes = tauri_build::Attributes::new()
    .app_manifest(tauri_build::AppManifest::new().commands(&["navigate_encoder_home"]));
  tauri_build::try_build(attributes).expect("failed to build Tauri permissions");
}
