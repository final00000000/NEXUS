use super::types::StartInput;
use portable_pty::CommandBuilder;
use std::path::{Path, PathBuf};

fn find(name: &str) -> Option<PathBuf> {
    std::env::var_os("PATH")
        .into_iter()
        .flat_map(|p| std::env::split_paths(&p).collect::<Vec<_>>())
        .map(|p| p.join(name))
        .find(|p| p.is_file())
}
pub fn shell() -> Option<PathBuf> {
    find("pwsh.exe")
        .or_else(|| find("powershell.exe"))
        .or_else(|| {
            std::env::var_os("SystemRoot")
                .map(|p| PathBuf::from(p).join("System32/WindowsPowerShell/v1.0/powershell.exe"))
                .filter(|p| p.is_file())
        })
}
fn cli(kind: &str) -> Option<(PathBuf, Vec<String>)> {
    if let Some(exe) = find(&format!("{kind}.exe")) {
        return Some((exe, vec![]));
    }
    let base = std::env::var_os("APPDATA")
        .map(PathBuf::from)?
        .join("npm/node_modules");
    let candidates = match kind {
        "codex" => vec![base.join("@openai/codex/bin/codex.js")],
        "gemini" => vec![
            base.join("@google/gemini-cli/bundle/gemini.js"),
            base.join("@google/gemini-cli/dist/index.js"),
        ],
        _ => return None,
    };
    let script = candidates.into_iter().find(|p| p.is_file())?;
    Some((find("node.exe")?, vec![script.to_string_lossy().into()]))
}
pub fn capabilities() -> serde_json::Value {
    serde_json::json!({"shell":shell().is_some(),"codex":cli("codex").is_some(),"gemini":cli("gemini").is_some(),"maxProcesses":4})
}
pub fn validate(input: &StartInput) -> Result<(), String> {
    if input.title.trim().is_empty()
        || input.title.chars().count() > 120
        || input.prompt.chars().count() > 8000
        || input.prompt.contains('\0')
        || !(1..=86400).contains(&input.timeout_seconds)
    {
        return Err("EXEC_INPUT".into());
    }
    if !["shell", "command", "codex", "gemini"].contains(&input.kind.as_str()) {
        return Err("EXEC_KIND".into());
    }
    let path = Path::new(&input.cwd);
    if !path.is_absolute() || !path.is_dir() || input.cwd.starts_with("\\\\") {
        return Err("EXEC_DIRECTORY".into());
    }
    if input.kind != "shell" && input.prompt.trim().is_empty() {
        return Err("EXEC_INPUT".into());
    }
    Ok(())
}
pub fn command(input: &StartInput) -> Result<CommandBuilder, String> {
    validate(input)?;
    let mut cmd = if ["shell", "command"].contains(&input.kind.as_str()) {
        let mut cmd = CommandBuilder::new(shell().ok_or("EXEC_NOT_INSTALLED")?);
        cmd.arg("-NoLogo");
        if input.kind == "command" {
            cmd.args(["-NoProfile", "-NonInteractive", "-Command", &input.prompt]);
        }
        cmd
    } else {
        let (exe, args) = cli(&input.kind).ok_or("EXEC_NOT_INSTALLED")?;
        let mut cmd = CommandBuilder::new(exe);
        cmd.args(args);
        if input.kind == "codex" {
            cmd.args([
                "exec",
                "--sandbox",
                "read-only",
                "--color",
                "never",
                "--skip-git-repo-check",
                &input.prompt,
            ]);
        } else {
            cmd.args([
                "--approval-mode",
                "plan",
                "--output-format",
                "text",
                "--prompt",
                &input.prompt,
            ]);
        }
        cmd
    };
    cmd.cwd(&input.cwd);
    cmd.env("TERM", "xterm-256color");
    Ok(cmd)
}
pub fn piped(command: &CommandBuilder) -> Result<std::process::Child, String> {
    use std::process::{Command, Stdio};
    let args = command.get_argv();
    let mut cmd = Command::new(&args[0]);
    cmd.args(&args[1..])
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    if let Some(cwd) = command.get_cwd() {
        cmd.current_dir(cwd);
    }
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x08000000);
    }
    cmd.spawn().map_err(|_| "EXEC_SPAWN".into())
}
