//! Keeps AIDeskBot from colliding with, or killing, the official screenpipe app
//! (or any other application) on the same machine.

use std::path::Path;
use sysinfo::{PidExt, ProcessExt, SystemExt};

/// Default port of the app-local focus/notification server.
pub const DEFAULT_FOCUS_PORT: u16 = 11735;

/// Focus port of the official app. Never used, even if requested by env.
const OFFICIAL_FOCUS_PORT: u16 = 11435;

/// `SCREENPIPE_FOCUS_PORT` when valid, otherwise [`DEFAULT_FOCUS_PORT`].
pub fn focus_port() -> u16 {
    focus_port_from(std::env::var("SCREENPIPE_FOCUS_PORT").ok().as_deref())
}

fn focus_port_from(value: Option<&str>) -> u16 {
    value
        .and_then(|v| v.parse::<u16>().ok())
        .filter(|port| *port != 0 && *port != OFFICIAL_FOCUS_PORT)
        .unwrap_or(DEFAULT_FOCUS_PORT)
}

/// True only when `pid` runs the same executable file as this process, i.e. a
/// leftover AIDeskBot instance. Unknown or unreadable processes are not ours.
pub fn is_leftover_instance(pid: u32) -> bool {
    let Ok(own) = std::env::current_exe() else {
        return false;
    };
    let pid = sysinfo::Pid::from_u32(pid);
    let mut system = sysinfo::System::new();
    system.refresh_process(pid);
    system
        .process(pid)
        .is_some_and(|process| is_same_file(process.exe(), &own))
}

fn is_same_file(a: &Path, b: &Path) -> bool {
    match (a.canonicalize(), b.canonicalize()) {
        (Ok(a), Ok(b)) => a == b,
        _ => false,
    }
}

/// True when a command line is a Pi RPC process started from `pi_dir`. A bare
/// `pi --mode rpc` is not enough: other applications run the same command.
pub fn is_own_pi_rpc(cmd: &[String], pi_dir: &Path) -> bool {
    let pi_dir = pi_dir.to_string_lossy();
    let is_rpc = cmd.join(" ").contains("--mode rpc");
    is_rpc
        && cmd.iter().any(|arg| {
            arg.strip_prefix(pi_dir.as_ref())
                .is_some_and(|rest| rest.starts_with(['/', '\\']))
        })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn cmd(parts: &[&str]) -> Vec<String> {
        parts.iter().map(|p| p.to_string()).collect()
    }

    #[test]
    fn focus_port_never_resolves_to_the_official_port() {
        assert_eq!(focus_port_from(None), DEFAULT_FOCUS_PORT);
        assert_eq!(focus_port_from(Some("11435")), DEFAULT_FOCUS_PORT);
        assert_eq!(focus_port_from(Some("not-a-port")), DEFAULT_FOCUS_PORT);
        assert_eq!(focus_port_from(Some("11736")), 11736);
    }

    #[test]
    fn own_process_is_a_leftover_candidate_and_others_are_not() {
        assert!(is_leftover_instance(std::process::id()));
        // pid 1 is launchd/init, never this executable.
        assert!(!is_leftover_instance(1));
    }

    #[test]
    fn only_pi_started_from_our_directory_matches() {
        let pi_dir = Path::new("/home/someone/.aideskbot/pi-agent");
        assert!(is_own_pi_rpc(
            &cmd(&[
                "bun",
                "/home/someone/.aideskbot/pi-agent/node_modules/pi/cli.js",
                "--mode",
                "rpc"
            ]),
            pi_dir
        ));
        assert!(!is_own_pi_rpc(
            &cmd(&[
                "bun",
                "/home/someone/.screenpipe/pi-agent/node_modules/pi/cli.js",
                "--mode",
                "rpc"
            ]),
            pi_dir
        ));
        assert!(!is_own_pi_rpc(&cmd(&["pi", "--mode", "rpc"]), pi_dir));
        assert!(!is_own_pi_rpc(
            &cmd(&["cat", "/home/someone/.aideskbot/pi-agent/package.json"]),
            pi_dir
        ));
    }
}
