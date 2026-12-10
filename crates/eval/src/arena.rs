//! Starting an arena from its image and taking it down: what a run writes does not outlive the container.

use std::{
    fs,
    path::Path,
    process::{Child, Command},
    thread,
    time::{Duration, Instant},
};

use crate::{recording::sha256, scenario::Arena};

fn ran(program: &str, args: &[&str]) -> Result<String, String> {
    let output = Command::new(program)
        .args(args)
        .output()
        .map_err(|error| format!("{program}: {error}"))?;
    if output.status.success() {
        Ok(String::from_utf8_lossy(&output.stdout).trim().to_owned())
    } else {
        Err(format!(
            "{program} {}: {}",
            args.first().copied().unwrap_or_default(),
            String::from_utf8_lossy(&output.stderr).trim()
        ))
    }
}

/// Fetches what an arena needs into the work directory, each file checked against its digest.
///
/// A file already there, of the right digest, is left alone.
///
/// # Errors
///
/// When a file cannot be fetched or is not what the arena says it is.
pub fn fetched(arena: &Arena, work: &Path) -> Result<(), String> {
    for wanted in &arena.fetch {
        let at = work.join(&wanted.into);
        if fs::read(&at).is_ok_and(|bytes| sha256(&bytes) == wanted.sha256) {
            continue;
        }
        if let Some(parent) = at.parent() {
            fs::create_dir_all(parent).map_err(|error| format!("{}: {error}", parent.display()))?;
        }
        ran(
            "curl",
            &[
                "-sSL",
                "-m",
                "900",
                "-o",
                &at.to_string_lossy(),
                &wanted.url,
            ],
        )?;
        let found = fs::read(&at)
            .map(|bytes| sha256(&bytes))
            .map_err(|error| format!("{}: {error}", at.display()))?;
        if found != wanted.sha256 {
            return Err(format!(
                "{} is not what the arena says: {found}",
                wanted.into
            ));
        }
    }
    Ok(())
}

/// The server an arena runs beside its container, if it has one. Killing it is the caller's to do.
///
/// # Errors
///
/// When the server cannot be started.
pub fn serving(arena: &Arena, at: &Path, work: &Path) -> Result<Option<Child>, String> {
    let Some(serve) = &arena.serve else {
        return Ok(None);
    };
    let mut command = Command::new("node");
    command
        .arg(at.join("..").join("..").join("render").join("serve.mjs"))
        .arg("--root")
        .arg(at.join(&serve.root))
        .args(["--port", &serve.port.to_string()]);
    if !serve.wopi.is_empty() {
        command.arg("--wopi");
        for name in &serve.wopi {
            command.arg(work.join(name));
        }
    }
    let asked = format!("http://localhost:{}/wopi/files/0", serve.port);
    if ran(
        "curl",
        &[
            "-s",
            "-o",
            "/dev/null",
            "-m",
            "3",
            "-w",
            "%{http_code}",
            &asked,
        ],
    )
    // Nothing listening makes curl itself fail, which is what a free port looks like here.
    .is_ok_and(|code| code != "000")
    {
        return Err(format!(
            "port {} is already answering: another server of an arena is still running",
            serve.port
        ));
    }
    let child = command
        .spawn()
        .map_err(|error| format!("node serve.mjs: {error}"))?;
    let started = Instant::now();
    while started.elapsed() < Duration::from_secs(20) {
        if ran(
            "curl",
            &[
                "-s",
                "-o",
                "/dev/null",
                "-m",
                "5",
                "-w",
                "%{http_code}",
                &asked,
            ],
        )
        .as_deref()
            == Ok("200")
        {
            return Ok(Some(child));
        }
        thread::sleep(Duration::from_millis(500));
    }
    Err(format!(
        "the server of this arena is not answering on port {}: something else may hold it",
        serve.port
    ))
}

/// Runs the arena's prepare script, if it has one: what it writes is what its pages read.
///
/// # Errors
///
/// When the script cannot be run or fails.
pub fn prepared(arena: &Arena, at: &Path, work: &Path) -> Result<String, String> {
    let Some(script) = &arena.prepare else {
        return Ok(String::new());
    };
    let said = ran(
        "node",
        &[
            &at.join(script).to_string_lossy(),
            &work.to_string_lossy(),
            &at.join("site").to_string_lossy(),
        ],
    )?;
    Ok(format!("{said}\n"))
}

/// Removes the container of an arena, if there is one.
///
/// # Errors
///
/// When the container runtime cannot be run.
pub fn down(arena: &Arena) -> Result<(), String> {
    Command::new("docker")
        .args(["rm", "-f", &arena.container])
        .output()
        .map(|_| ())
        .map_err(|error| format!("docker: {error}"))
}

/// Starts an arena afresh from its image and waits until it answers.
///
/// # Errors
///
/// When the container cannot be started, or it does not answer in the time its file gives.
pub fn up(arena: &Arena) -> Result<(), String> {
    down(arena)?;
    let mut args = vec![
        "run",
        "-d",
        "--platform",
        &arena.platform,
        "--name",
        &arena.container,
    ];
    for port in &arena.ports {
        args.extend(["-p", port]);
    }
    let env: Vec<String> = arena
        .env
        .iter()
        .map(|(name, value)| format!("{name}={value}"))
        .collect();
    for pair in &env {
        args.extend(["-e", pair]);
    }
    args.push(&arena.image);
    ran("docker", &args)?;
    let url = format!("{}{}", arena.base_url, arena.ready.path);
    let wanted = arena.ready.status.to_string();
    let started = Instant::now();
    while started.elapsed() < Duration::from_secs(arena.ready.within_seconds) {
        let status = ran(
            "curl",
            &[
                "-s",
                "-o",
                "/dev/null",
                "-m",
                "20",
                "-w",
                "%{http_code}",
                &url,
            ],
        );
        if status.as_deref() == Ok(wanted.as_str()) {
            return Ok(());
        }
        thread::sleep(Duration::from_secs(5));
    }
    Err(format!(
        "{url} did not answer {wanted} within {} seconds",
        arena.ready.within_seconds
    ))
}
