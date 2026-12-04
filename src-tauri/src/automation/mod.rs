#[cfg(test)]
mod tests;
pub mod types;
use crate::{
    database::Result,
    execution::{with_db, EventSink, ProcessHub, SharedDatabase},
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
        if let Some((id, plan)) = with_db(db, |d| d.schedule_claim(at))? {
            let result = plans.start(
                db.clone(),
                processes.clone(),
                gate.clone(),
                plan,
                emit.clone(),
            );
            with_db(db, |d| d.schedule_dispatched(&id, &result))?;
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
                    if let Ok(mut error) = this.error.lock() {
                        *error = result.err();
                    }
                }
                std::thread::sleep(std::time::Duration::from_secs(1));
            }
        });
    }
}
