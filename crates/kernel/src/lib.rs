//! The kernel of the screen-sharing plugin.
//!
//! It takes what the device sees and hears as events (frames of a watched window, where the pointer is, when
//! the person speaks) and answers what to keep and what to show for each sentence. It reads no clock, no file and
//! no network: every time is in an event, so the same events give the same answers, on this machine and compiled
//! to WebAssembly alike.

pub mod digest;
pub mod draw;
pub mod encode;
pub mod image;
pub mod scale;
pub mod selftest;
