# Animal intelligence architecture

Status: domain, workflow and verification gating are **WORKING**. No detection model, computer
vision pipeline, or behaviour-rule engine exists — those remain **NOT IMPLEMENTED**. This
document describes the real state; do not read table/trigger existence as "AI works."

## What is real (migration `017_animals_and_automated_observations.sql`, `020_location_and_evidence_integrity.sql`)

`automated_animal_observations` stores `observation_type` (`estimated_count`,
`activity_estimate`, `unusual_inactivity`, `possible_mortality`, `crowding`,
`unusual_movement`, `welfare_concern`), `value`, `confidence` (0–1), an optional
`local_position` (bounded to the pen's own recorded dimensions, tagged
`method: "external_approximation"`, never claimed as survey precision — enforced by trigger
`validate_detection_local_position`), an optional linked `capture_id` photo, a required
`model_version` string, and a `source` (`crest_sensor`, `camera_vision`, `api`, `import`).
A trigger requires the observation's species to match its area's species and its device (if any)
to belong to that area.

`animal_observation_reviews` is an append-only status ledger enforcing a strict state machine via
trigger `validate_animal_review`: `detected → acknowledged/verified/rejected`,
`acknowledged → verified/rejected`, `verified → resolved`. No other transition is possible at the
database layer, independent of the UI.

`animal_observation_mortality` links an observation to an actual `population_events` mortality
row, and trigger `validate_verified_mortality` refuses the insert unless the observation's latest
review status is `verified` **and** a matching mortality evidence row created by the same actor
already exists. An automated estimate cannot become a mortality record by itself, under any code
path, because the constraint lives in the database, not just in application code.

The population ledger (`population_events`) is never written to by an automated observation
directly — only a human-confirmed mortality event, submitted through the normal evidence path,
can affect it. Automated estimated counts are stored and displayed as a separate figure from the
manually recorded/physically counted population; nothing overwrites the ledger automatically.

## Worker/manager UI

`/monitoring/observations` and `/pens/[id]/observations` surface observations and the
review/verify/reject workflow (`src/server/tasks.ts: areaObservations`).

## What is explicitly NOT implemented

- **No trained computer-vision model.** Nothing in this codebase counts birds or detects
  inactivity from an image. There is no ingestion pipeline that runs inference. **NOT
  IMPLEMENTED.**
- **No camera calibration.** `local_position` is accepted as an input with bounds validation, but
  nothing converts image pixel coordinates to local pen coordinates — that mapping does not
  exist. **NOT IMPLEMENTED** (schema is **ARCHITECTURE READY**).
- **No behaviour-rule engine.** Every species profile's `behaviour.validation` is literally
  `"NOT_VALIDATED"`; there is no species/age/time-of-day rule evaluator. **NOT IMPLEMENTED.**
- Any future simulator used for demos or E2E tests must write through the same
  `source`/`model_version` fields, be clearly labelled `SIMULATED AUTOMATED OBSERVATION`, and must
  never write directly into `population_events`. No such simulator exists in this codebase today.

## Tests

`tests/expansion-database.test.ts` covers: automated estimate does not overwrite the ledger,
possible-mortality requires verification, a rejected observation cannot produce mortality
evidence, and only an explicit verified review plus an explicit mortality submission together
create approved evidence.
