#[cfg(test)]
mod tests;
pub mod types;
use crate::{
    database::Result,
    execution::{
        types::{RuntimeEvent, RuntimeEventKind},
        with_db, EventSink, ProcessHub, SharedDatabase,
    },
    model_runtime::RuntimeGate,
    orchestration::PlanHub,
};
use std::sync::{
    atomic::{AtomicBool, Ordering},
    Arc, Mutex,
};
#[derive(Clone, Default)]
pub struct Scheduler {
    stop: Arc<AtomicBool>,
    pub error: Arc<Mutex<Option<String>>>,
}
impl Scheduler {
    pub fn stop(&self) {
        self.stop.store(true, Ordering::Release);
    }
    pub fn tick(
        db: &SharedDatabase,
        processes: &ProcessHub,
        plans: &PlanHub,
        gate: &RuntimeGate,
        emit: &EventSink,
        at: chrono::DateTime<chrono::Utc>,
    ) -> Result<()> {
        let _control = processes.guard()?;
        if plans.active() || gate.is_active() {
            return Ok(());
        }
        let (claim, changed) = with_db(db, |d| d.schedule_claim_with_changes(at))?;
        if changed {
            emit(RuntimeEvent {
                id: String::new(),
                kind: RuntimeEventKind::Schedule,
            });
        }
        if let Some((id, plan)) = claim {
            let result = plans.start(
                db.clone(),
                processes.clone(),
                gate.clone(),
                plan,
                emit.clone(),
            );
            with_db(db, |d| d.schedule_dispatched(&id, &result))?;
            emit(RuntimeEvent {
                id,
                kind: RuntimeEventKind::Schedule,
            });
        }
        Ok(())
    }
    pub fn start(
        &self,
        db: SharedDatabase,
        processes: ProcessHub,
        plans: PlanHub,
        gate: RuntimeGate,
        emit: EventSink,
    ) {
        let this = self.clone();
        std::thread::spawn(move || {
            while !this.stop.load(Ordering::Acquire) {
                // Lazy initialization remains owned by the normal app/recovery flow.
                if db.lock().is_ok_and(|d| d.is_some()) {
                    let result =
                        Self::tick(&db, &processes, &plans, &gate, &emit, chrono::Utc::now());
                    let changed = if let Ok(mut error) = this.error.lock() {
                        let next = result.err();
                        let changed = *error != next;
                        *error = next;
                        changed
                    } else {
                        false
                    };
                    if changed {
                        emit(RuntimeEvent {
                            id: String::new(),
                            kind: RuntimeEventKind::Schedule,
                        });
                    }
                }
                std::thread::sleep(std::time::Duration::from_secs(1));
            }
        });
    }
}
