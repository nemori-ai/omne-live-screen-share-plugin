//! The command line of the benchmark.

use std::{env, fs, process::ExitCode};

use screen_kernel::selftest;

const USAGE: &str = "usage: screen-eval picture-digests <frame.png>...";

#[expect(
    clippy::print_stdout,
    clippy::print_stderr,
    reason = "a command line prints what it found"
)]
fn main() -> ExitCode {
    let args: Vec<String> = env::args().skip(1).collect();
    let Some(("picture-digests", frames)) =
        args.split_first().map(|(name, rest)| (name.as_str(), rest))
    else {
        eprintln!("{USAGE}");
        return ExitCode::from(2);
    };
    for path in frames {
        match fs::read(path) {
            Ok(png) => print!("{}", selftest::picture_digests(&png)),
            Err(error) => {
                eprintln!("{path}: {error}");
                return ExitCode::FAILURE;
            }
        }
    }
    ExitCode::SUCCESS
}
