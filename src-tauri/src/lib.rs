use serde::Serialize;
use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    Manager, WebviewWindow, WindowEvent,
};

#[derive(Serialize)]
struct DesktopRuntimeInfo {
    platform: &'static str,
    arch: &'static str,
    version: String,
    native_print_supported: bool,
}

#[tauri::command]
fn get_desktop_info(app: tauri::AppHandle) -> DesktopRuntimeInfo {
    DesktopRuntimeInfo {
        platform: std::env::consts::OS,
        arch: std::env::consts::ARCH,
        version: app.package_info().version.to_string(),
        native_print_supported: true,
    }
}

/// Triggers native WebView print directly without browser extension prompts.
/// When configured with silent kiosk printer flags, prints directly to the default thermal/A4 spooler.
#[tauri::command]
fn silent_print(window: WebviewWindow) -> Result<String, String> {
    window.print().map_err(|e| format!("Print spool failed: {}", e))?;
    Ok("Dispatched to OS print spooler".to_string())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(win) = app.get_webview_window("main") {
                let _ = win.show();
                let _ = win.unminimize();
                let _ = win.set_focus();
            }
        }))
        .invoke_handler(tauri::generate_handler![get_desktop_info, silent_print])
        .setup(|app| {
            // Native System Tray Menu
            let open_item = MenuItem::with_id(app, "open", "Open CuraTech Pharmacy", true, None::<&str>)?;
            let quit_item = MenuItem::with_id(app, "quit", "Quit CuraTech", true, None::<&str>)?;
            let tray_menu = Menu::with_items(app, &[&open_item, &quit_item])?;

            if let Some(icon) = app.default_window_icon().cloned() {
                TrayIconBuilder::with_id("curatech-tray")
                    .icon(icon)
                    .tooltip("CuraTech Pharmacy ERP")
                    .menu(&tray_menu)
                    .show_menu_on_left_click(false)
                    .on_menu_event(|app, event| match event.id.as_ref() {
                        "open" => {
                            if let Some(win) = app.get_webview_window("main") {
                                let _ = win.show();
                                let _ = win.unminimize();
                                let _ = win.set_focus();
                            }
                        }
                        "quit" => {
                            app.exit(0);
                        }
                        _ => {}
                    })
                    .on_tray_icon_event(|tray, event| {
                        if let TrayIconEvent::Click {
                            button: MouseButton::Left,
                            button_state: MouseButtonState::Up,
                            ..
                        } = event
                        {
                            if let Some(win) = tray.app_handle().get_webview_window("main") {
                                let _ = win.show();
                                let _ = win.unminimize();
                                let _ = win.set_focus();
                            }
                        }
                    })
                    .build(app)?;
            }

            // Trigger silent non-blocking auto-update check on startup
            let handle = app.handle().clone();
            tauri::async_runtime::spawn(async move {
                use tauri_plugin_updater::UpdaterExt;
                if let Ok(updater) = handle.updater() {
                    if let Ok(Some(update)) = updater.check().await {
                        let _ = update.download_and_install(|_, _| {}, || {}).await;
                    }
                }
            });

            Ok(())
        })
        .on_window_event(|window, event| {
            // Keep background session alive in System Tray when user closes the window
            if let WindowEvent::CloseRequested { api, .. } = event {
                let _ = window.hide();
                api.prevent_close();
            }
        })
        .run(tauri::generate_context!())
        .expect("Failed to start CuraTech Pharmacy Desktop");
}
