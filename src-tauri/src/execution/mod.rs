mod commands;
mod job;
#[cfg(test)]
mod tests;
pub mod types;

use crate::database::{Database, Result};
use portable_pty::{native_pty_system, ChildKiller, MasterPty, PtySize};
use serde_json::{json, Value};
use std::{
    collections::HashMap,
    io::{Read, Write},
    sync::{Arc, Mutex},
    thread,
    time::{Duration, Instant},
};
use types::*;

pub type SharedDatabase = Arc<Mutex<Option<Database>>>;
pub type EventSink = Arc<dyn Fn(RuntimeEvent) + Send + Sync>;
pub fn with_db<T>(db: &SharedDatabase, f: impl FnOnce(&mut Database) -> Result<T>) -> Result<T> {
    let mut lock = db.lock().map_err(|_| "EXEC_DATABASE_LOCK")?;
    f(lock.as_mut().ok_or("EXEC_DATABASE_CLOSED")?)
}
struct Session {
    master: Option<Box<dyn MasterPty + Send>>,
    writer: Option<Box<dyn Write + Send>>,
    killer: Box<dyn ChildKiller + Send + Sync>,
    job: job::ProcessJob,
    cancel: bool,
    failure: Option<String>,
    interactive: bool,
}
#[derive(Clone, Default)]
pub struct ProcessHub {
    sessions: Arc<Mutex<HashMap<String, Session>>>,
    control: Arc<Mutex<()>>,
    active: Arc<std::sync::atomic::AtomicUsize>,
}
impl ProcessHub {
    pub fn guard(&self) -> Result<std::sync::MutexGuard<'_, ()>> {
        self.control.lock().map_err(|_| "EXEC_LOCK".into())
    }
    pub fn active(&self) -> Result<usize> {
        Ok(self.active.load(std::sync::atomic::Ordering::Acquire))
    }
    pub fn shutdown(&self) {
        if let Ok(mut sessions) = self.sessions.lock() {
            for session in sessions.values_mut() {
                session.cancel = true;
                let _ = session.job.terminate();
                let _ = session.killer.kill();
            }
        }
    }
    pub fn request(
        &self,
        db: SharedDatabase,
        request: ExecutionRequest,
        emit: EventSink,
    ) -> Result<Value> {
        match request {
            ExecutionRequest::Record { id } => Ok(json!(with_db(&db, |d| d.execution_run(&id))?)),
            ExecutionRequest::History { cursor } => Ok(json!(
                with_db(&db, |d| d.execution_history(cursor.as_ref()))?
            )),
            ExecutionRequest::Overview => {
                let mut value = with_db(&db, |d| d.execution_overview())?;
                // PATH filesystem checks must not hold the database lock.
                value["capabilities"] = json!(commands::capabilities());
                Ok(value)
            }
            ExecutionRequest::Statistics { days } => with_db(&db, |d| d.execution_statistics(days)),
            ExecutionRequest::Logs { id, after } => {
                Ok(json!(with_db(&db, |d| d.execution_logs(&id, after))?))
            }
            ExecutionRequest::Start(input) => {
                let _guard = self.guard()?;
                Ok(json!({"id":self.start(db,input,emit)?}))
            }
            ExecutionRequest::Cancel { id } => {
                self.cancel(&id)?;
                Ok(Value::Null)
            }
            ExecutionRequest::Write { id, text } => {
                if text.len() > 16384 {
                    return Err("EXEC_INPUT".into());
                }
                let mut sessions = self.sessions.lock().map_err(|_| "EXEC_LOCK")?;
                let session = sessions.get_mut(&id).ok_or("EXEC_FINISHED")?;
                if !session.interactive {
                    return Err("EXEC_INPUT_DISABLED".into());
                }
                let writer = session.writer.as_mut().ok_or("EXEC_INPUT_DISABLED")?;
                writer
                    .write_all(text.as_bytes())
                    .and_then(|_| writer.flush())
                    .map_err(|_| "EXEC_WRITE")?;
                Ok(Value::Null)
            }
            ExecutionRequest::Resize { id, cols, rows } => {
                if !(20..=500).contains(&cols) || !(5..=200).contains(&rows) {
                    return Err("EXEC_SIZE".into());
                }
                let sessions = self.sessions.lock().map_err(|_| "EXEC_LOCK")?;
                if let Some(master) = &sessions.get(&id).ok_or("EXEC_FINISHED")?.master {
                    master
                        .resize(PtySize {
                            rows,
                            cols,
                            pixel_width: 0,
                            pixel_height: 0,
                        })
                        .map_err(|_| "EXEC_RESIZE")?;
                }
                Ok(Value::Null)
            }
        }
    }
    pub fn cancel(&self, id: &str) -> Result<()> {
        let mut sessions = self.sessions.lock().map_err(|_| "EXEC_LOCK")?;
        let session = sessions.get_mut(id).ok_or("EXEC_FINISHED")?;
        session.job.terminate()?;
        session.cancel = true;
        Ok(())
    }
    fn fail(&self, id: &str, message: &str) {
        if let Ok(mut sessions) = self.sessions.lock() {
            if let Some(s) = sessions.get_mut(id) {
                s.failure = Some(message.into());
                let _ = s.job.terminate();
                let _ = s.killer.kill();
            }
        }
    }
    pub fn start(&self, db: SharedDatabase, input: StartInput, emit: EventSink) -> Result<String> {
        let command = commands::command(&input)?;
        let mut sessions = self.sessions.lock().map_err(|_| "EXEC_LOCK")?;
        if self.active()? >= 4 {
            return Err("EXEC_LIMIT".into());
        }
        let id = uuid::Uuid::new_v4().to_string();
        with_db(&db, |d| d.execution_start(&id, &input))?;
        let spawn = (|| {
            let (master, readers, writer, mut child) = if input.kind == "shell" {
                let pair = native_pty_system()
                    .openpty(PtySize {
                        rows: 28,
                        cols: 100,
                        pixel_width: 0,
                        pixel_height: 0,
                    })
                    .map_err(|_| "EXEC_PTY")?;
                let reader = pair.master.try_clone_reader().map_err(|_| "EXEC_PTY")?;
                let writer = pair.master.take_writer().map_err(|_| "EXEC_PTY")?;
                let child = pair
                    .slave
                    .spawn_command(command)
                    .map_err(|_| "EXEC_SPAWN")?;
                drop(pair.slave);
                (Some(pair.master), vec![reader], Some(writer), child)
            } else {
                let mut child = commands::piped(&command)?;
                let readers: Vec<Box<dyn Read + Send>> = vec![
                    Box::new(child.stdout.take().ok_or("EXEC_PIPE")?),
                    Box::new(child.stderr.take().ok_or("EXEC_PIPE")?),
                ];
                (
                    None,
                    readers,
                    None,
                    Box::new(child) as Box<dyn portable_pty::Child + Send + Sync>,
                )
            };
            let attached = child
                .process_id()
                .ok_or("EXEC_PID".to_owned())
                .and_then(job::ProcessJob::attach);
            let job = match attached {
                Ok(job) => job,
                Err(e) => {
                    let _ = child.kill();
                    let _ = child.wait();
                    return Err(e);
                }
            };
            if let Err(e) = with_db(&db, |d| d.execution_pid(&id, child.process_id())) {
                let _ = job.terminate();
                let _ = child.kill();
                return Err(e);
            }
            Ok((master, readers, writer, child, job))
        })();
        let (master, readers, writer, mut child, job) = match spawn {
            Ok(v) => v,
            Err(e) => {
                with_db(&db, |d| {
                    d.execution_finish(&id, "failed", None, Some(&e), 0)
                })?;
                emit(RuntimeEvent {
                    id,
                    kind: RuntimeEventKind::Changed,
                });
                return Err(e);
            }
        };
        sessions.insert(
            id.clone(),
            Session {
                master,
                writer,
                killer: child.clone_killer(),
                job,
                cancel: false,
                failure: None,
                interactive: input.kind == "shell",
            },
        );
        self.active
            .fetch_add(1, std::sync::atomic::Ordering::AcqRel);
        drop(sessions);
        emit(RuntimeEvent {
            id: id.clone(),
            kind: RuntimeEventKind::Changed,
        });
        let mut outputs = vec![];
        let interactive = input.kind == "shell";
        for mut reader in readers {
            let output_id = id.clone();
            let output_db = db.clone();
            let output_hub = self.clone();
            let output_emit = emit.clone();
            outputs.push(thread::spawn(move || {
                let mut buffer = [0u8; 4096];
                let mut pending = Vec::new();
                let mut total = 0;
                let mut lines = String::new();
                loop {
                    match reader.read(&mut buffer) {
                        Ok(0) => {
                            if !lines.is_empty() {
                                with_db(&output_db, |d| {
                                    d.execution_output(&output_id, &redact(&lines))
                                })
                                .map_err(|_| "EXEC_RECORD_FAILED")?;
                            }
                            return Ok::<(), &str>(());
                        }
                        Ok(size) => {
                            total += size;
                            if total > 2 * 1024 * 1024 {
                                output_hub.fail(&output_id, "EXEC_OUTPUT_LIMIT");
                                return Err("EXEC_OUTPUT_LIMIT");
                            }
                            pending.extend_from_slice(&buffer[..size]);
                            let text = decode(&mut pending);
                            // Pipe output waits for a complete line so credential markers cannot
                            // escape filtering when split across read boundaries. PTY prompts must
                            // remain interactive and keep the documented best-effort filtering.
                            let text = if interactive {
                                text
                            } else {
                                lines.push_str(&text);
                                if lines.len() > 65536 {
                                    output_hub.fail(&output_id, "EXEC_LINE_LIMIT");
                                    return Err("EXEC_LINE_LIMIT");
                                }
                                if let Some(end) = lines.rfind('\n') {
                                    lines.drain(..=end).collect::<String>()
                                } else {
                                    String::new()
                                }
                            };
                            if !text.is_empty() {
                                if with_db(&output_db, |d| {
                                    d.execution_output(&output_id, &redact(&text))
                                })
                                .is_err()
                                {
                                    output_hub.fail(&output_id, "EXEC_RECORD_FAILED");
                                    return Err("EXEC_RECORD_FAILED");
                                }
                                output_emit(RuntimeEvent {
                                    id: output_id.clone(),
                                    kind: RuntimeEventKind::Output,
                                });
                            }
                        }
                        Err(_) if interactive => return Ok(()), // ConPTY close ends its stream.
                        Err(_) => return Err("EXEC_READ"),
                    }
                }
            }));
        }
        let hub = self.clone();
        let run_id = id.clone();
        thread::spawn(move || {
            let started = Instant::now();
            let status = loop {
                match child.try_wait() {
                    Ok(Some(status)) => break Ok(status),
                    Err(_) => break Err("EXEC_WAIT"),
                    Ok(None) => {}
                }
                if input.kind != "shell" && started.elapsed().as_secs() >= input.timeout_seconds {
                    hub.fail(&run_id, "EXEC_TIMEOUT");
                }
                thread::sleep(Duration::from_millis(50));
            };
            let session = hub.sessions.lock().ok().and_then(|mut s| s.remove(&run_id));
            let (cancel, failure) = session
                .as_ref()
                .map(|s| (s.cancel, s.failure.clone()))
                .unwrap_or((false, Some("EXEC_LOCK".into())));
            drop(session); // close ConPTY + job before joining the reader
            let mut reader_error = None;
            for output in outputs {
                match output.join() {
                    Ok(Ok(())) => {}
                    Ok(Err(error)) => reader_error = Some(error.to_owned()),
                    Err(_) => reader_error = Some("EXEC_READ".into()),
                }
            }
            let code = status.as_ref().ok().map(|s| s.exit_code());
            let error = failure
                .or(reader_error)
                .or_else(|| status.err().map(str::to_owned));
            let state = if error.is_some() {
                "failed"
            } else if cancel {
                "cancelled"
            } else if code == Some(0) {
                "success"
            } else {
                "failed"
            };
            if with_db(&db, |d| {
                d.execution_finish(
                    &run_id,
                    state,
                    code,
                    error.as_deref(),
                    started.elapsed().as_millis() as i64,
                )
            })
            .is_err()
            {
                emit(RuntimeEvent {
                    id: run_id.clone(),
                    kind: RuntimeEventKind::RecordError,
                });
            }
            hub.active.fetch_sub(1, std::sync::atomic::Ordering::AcqRel);
            emit(RuntimeEvent {
                id: run_id,
                kind: RuntimeEventKind::Changed,
            });
        });
        Ok(id)
    }
}
fn decode(pending: &mut Vec<u8>) -> String {
    match std::str::from_utf8(pending) {
        Ok(s) => {
            let text = s.to_owned();
            pending.clear();
            text
        }
        Err(e) if e.error_len().is_none() => {
            let n = e.valid_up_to();
            let text = String::from_utf8_lossy(&pending[..n]).into_owned();
            pending.drain(..n);
            text
        }
        Err(_) => {
            let text = String::from_utf8_lossy(pending).into_owned();
            pending.clear();
            text
        }
    }
}
fn redact(text: &str) -> String {
    text.split_inclusive('\n')
        .map(|line| {
            let lower = line.to_ascii_lowercase();
            if [
                "api_key=",
                "api_key:",
                "apikey=",
                "authorization:",
                "bearer ",
                "sk-proj-",
                "ghp_",
                "github_pat_",
            ]
            .iter()
            .any(|p| lower.contains(p))
            {
                "[REDACTED]\r\n"
            } else {
                line
            }
        })
        .collect()
}
