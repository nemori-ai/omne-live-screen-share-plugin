//! Starting an arena from its image and taking it down: what a run writes does not outlive the container.

use std::{
    process::Command,
    thread,
    time::{Duration, Instant},
};

use crate::scenario::Arena;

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
