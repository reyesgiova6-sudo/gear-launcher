#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;
use std::process::{Command, Stdio};
use base64::engine::general_purpose::STANDARD as BASE64;
use base64::Engine;

#[cfg(windows)]
use std::os::windows::process::CommandExt;

const CREATE_NO_WINDOW: u32 = 0x0800_0000;

#[derive(Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
struct Settings {
    #[serde(default)]
    data_dir: String,
}

#[derive(Deserialize, Clone)]
struct Loader {
    #[serde(rename = "type")]
    kind: String,
    #[serde(default)]
    version: Option<String>,
}

#[derive(Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
struct Instance {
    id: String,
    name: String,
    mc_version: String,
    loader: Loader,
    ram_mb: u32,
    emoji: String,
    color: String,
    #[serde(default)]
    group: Option<String>,
    #[serde(default)]
    icon: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Config {
    #[serde(default)]
    instances: Vec<Instance>,
    settings: Settings,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct InstanceDto {
    id: String,
    name: String,
    mc_version: String,
    loader_type: String,
    loader_version: Option<String>,
    ram_mb: u32,
    emoji: String,
    color: String,
    group: Option<String>,
    icon: Option<String>,
    folder: String,
    data_root: String,
}

#[derive(Deserialize)]
struct LaunchPlan {
    java: String,
    args: Vec<String>,
    cwd: String,
}

fn app_dir() -> PathBuf {
    dirs::data_dir()
        .unwrap_or_else(|| PathBuf::from("."))
        .join("GEAR")
}

fn read_config() -> Result<Config, String> {
    let path = app_dir().join("config.json");
    let text = fs::read_to_string(&path)
        .map_err(|error| format!("No se pudo leer {}: {error}", path.display()))?;
    serde_json::from_str(&text).map_err(|error| format!("config.json inválido: {error}"))
}

fn content_root(config: &Config) -> PathBuf {
    let dir = config.settings.data_dir.trim();
    if dir.is_empty() {
        app_dir()
    } else {
        PathBuf::from(dir)
    }
}

struct Runner {
    exe: PathBuf,
    prefix: Vec<String>,
    cwd: PathBuf,
}

fn find_runner() -> Result<Runner, String> {
    // En desarrollo usamos el Electron del repositorio (tiene el exportador de plan).
    let repo = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../..");
    let dev_electron = repo.join("node_modules").join("electron").join("dist").join("electron.exe");
    if dev_electron.exists() {
        return Ok(Runner {
            exe: dev_electron,
            prefix: vec![repo.to_string_lossy().to_string()],
            cwd: repo,
        });
    }

    let mut candidates: Vec<PathBuf> = Vec::new();
    if let Ok(local) = std::env::var("LOCALAPPDATA") {
        candidates.push(PathBuf::from(&local).join("Programs").join("GEAR").join("GEAR.exe"));
    }
    if let Ok(program_files) = std::env::var("PROGRAMFILES") {
        candidates.push(PathBuf::from(&program_files).join("GEAR").join("GEAR.exe"));
    }
    if let Ok(program_files_x86) = std::env::var("PROGRAMFILES(X86)") {
        candidates.push(PathBuf::from(&program_files_x86).join("GEAR").join("GEAR.exe"));
    }
    let exe = candidates
        .into_iter()
        .find(|path| path.exists())
        .ok_or_else(|| {
            "No se encontró GEAR.exe instalado. El PoC usa el motor de GEAR 1.x para preparar el lanzamiento.".to_string()
        })?;
    Ok(Runner {
        exe,
        prefix: Vec::new(),
        cwd: app_dir(),
    })
}

#[tauri::command]
fn get_instances() -> Result<Vec<InstanceDto>, String> {
    let config = read_config()?;
    let root = content_root(&config);
    Ok(config
        .instances
        .into_iter()
        .map(|instance| {
            let folder = root.join("instances").join(&instance.id);
            InstanceDto {
                id: instance.id,
                name: instance.name,
                mc_version: instance.mc_version,
                loader_type: instance.loader.kind,
                loader_version: instance.loader.version,
                ram_mb: instance.ram_mb,
                emoji: instance.emoji,
                color: instance.color,
                group: instance.group,
                icon: instance.icon,
                folder: folder.to_string_lossy().to_string(),
                data_root: root.to_string_lossy().to_string(),
            }
        })
        .collect())
}

#[tauri::command]
fn app_info() -> serde_json::Value {
    serde_json::json!({
        "name": "GEAR Rust (PoC)",
        "tauri": "2",
        "rust": env!("CARGO_PKG_VERSION"),
        "dataRoot": app_dir().to_string_lossy(),
    })
}

#[tauri::command]
fn get_hero_image(id: String) -> Result<Option<String>, String> {
    let config = read_config()?;
    let root = content_root(&config);
    let dir = root.join("instances").join(&id).join("screenshots");
    let entries = match fs::read_dir(&dir) {
        Ok(entries) => entries,
        Err(_) => return Ok(None),
    };

    let mut newest: Option<(std::time::SystemTime, PathBuf, String)> = None;
    for entry in entries.flatten() {
        let path = entry.path();
        if !path.is_file() {
            continue;
        }
        let name = path
            .file_name()
            .map(|value| value.to_string_lossy().to_lowercase())
            .unwrap_or_default();
        let mime = if name.ends_with(".png") {
            "image/png"
        } else if name.ends_with(".jpg") || name.ends_with(".jpeg") {
            "image/jpeg"
        } else {
            continue;
        };
        let modified = entry
            .metadata()
            .and_then(|meta| meta.modified())
            .unwrap_or(std::time::UNIX_EPOCH);
        if newest.as_ref().map(|(time, _, _)| modified > *time).unwrap_or(true) {
            newest = Some((modified, path, mime.to_string()));
        }
    }

    let Some((_, path, mime)) = newest else {
        return Ok(None);
    };
    let bytes = fs::read(&path).map_err(|error| error.to_string())?;
    if bytes.len() > 6 * 1024 * 1024 {
        return Ok(None);
    }
    Ok(Some(format!("data:{mime};base64,{}", BASE64.encode(bytes))))
}

#[tauri::command]
fn open_folder(path: String) -> Result<(), String> {
    let mut command = Command::new("explorer.exe");
    command.arg(path);
    #[cfg(windows)]
    command.creation_flags(CREATE_NO_WINDOW);
    command
        .spawn()
        .map(|_| ())
        .map_err(|error| format!("No se pudo abrir la carpeta: {error}"))
}

#[tauri::command]
fn launch_instance(id: String) -> Result<String, String> {
    let runner = find_runner()?;
    let plan_path = app_dir().join("launch-plan.json");
    let _ = fs::remove_file(&plan_path);

    let status = Command::new(&runner.exe)
        .args(&runner.prefix)
        .arg(format!("--export-launch-plan={id}"))
        .current_dir(&runner.cwd)
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .status()
        .map_err(|error| format!("No se pudo ejecutar GEAR: {error}"))?;
    if !status.success() {
        return Err("GEAR no pudo preparar el lanzamiento. Abre GEAR 1.x una vez y comprueba la instancia.".to_string());
    }

    let text = fs::read_to_string(&plan_path)
        .map_err(|error| format!("No se generó el plan de lanzamiento: {error}"))?;
    let plan: LaunchPlan =
        serde_json::from_str(&text).map_err(|error| format!("Plan inválido: {error}"))?;
    // El plan contiene el token de acceso: no se conserva en disco.
    let _ = fs::remove_file(&plan_path);

    let mut command = Command::new(&plan.java);
    command
        .args(&plan.args)
        .current_dir(&plan.cwd)
        .stdout(Stdio::null())
        .stderr(Stdio::null());
    #[cfg(windows)]
    command.creation_flags(CREATE_NO_WINDOW);
    let child = command
        .spawn()
        .map_err(|error| format!("No se pudo iniciar Java: {error}"))?;

    Ok(format!("Minecraft lanzado desde Rust · PID {}", child.id()))
}

#[tauri::command]
fn window_minimize(window: tauri::Window) {
    let _ = window.minimize();
}

#[tauri::command]
fn window_toggle_maximize(window: tauri::Window) {
    if window.is_maximized().unwrap_or(false) {
        let _ = window.unmaximize();
    } else {
        let _ = window.maximize();
    }
}

#[tauri::command]
fn window_close(window: tauri::Window) {
    let _ = window.close();
}

fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            get_instances,
            get_hero_image,
            app_info,
            open_folder,
            launch_instance,
            window_minimize,
            window_toggle_maximize,
            window_close
        ])
        .run(tauri::generate_context!())
        .expect("error al iniciar GEAR Rust");
}
