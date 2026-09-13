# Simulation: Geospatial Product Idea

This tests workflow formation only. No product is built and no flood claim is made.

## Owner Input

`Help coastal operators compare two locations for recent flood exposure.`

## Orchestrator Classification

Idea ID: IDEA-SIM-002
Work class: HIGH RISK if used for safety or operations
Initial recommendation: RESEARCH MORE

The Product Lead states that `recent flood exposure`, `coastal operators`, `compare`, and the intended decision are unresolved. The Geo Product Lead activates because location, time, evidence, scale, and uncertainty are central.

## Team Formation

- Researcher and Competitor Analyst: current workflows, alternatives, and operator needs.
- UX Researcher: decision context, user language, trust, device, and recovery needs.
- Geospatial Researcher: source catalog with coverage, resolutions, dates, latency, CRS, licensing, validation, and alternatives.
- Earth Observation Specialist: only if imagery-derived flood evidence is considered.
- GIS Analyst: define a defensible comparison question and method.
- Hydro-Marine Specialist: separate tide, observed water level, surge, rainfall, waves, and flood extent.
- Environmental Specialist: review exposure claims and temporal relevance.
- Geo UX and Cartography Specialist: later define comparison and uncertainty display.
- Geo Quality Reviewer: independent gate before merge and launch.
- Spatial Data Engineer: waits until source and workflow requirements justify a pipeline.
- Spatial Data Scientist: not activated unless a predictive model is proposed.

## Evidence Contract

Candidate inputs are not averaged. Each is classified as direct measurement, remote observation, third-party measurement, model estimate, derived indicator, interpolated estimate, prediction, simulation, user report, or unknown. Time separation, spatial separation, basis, units, accuracy, calibration, uncertainty, agreement, and missingness are compared before fusion.

## Product Gate Result

PROBLEM CONFIRMED: FAIL
USER IDENTIFIED: PARTIAL, `coastal operators` is too broad
RESEARCH SUFFICIENT: FAIL
COMPETITORS CHECKED: IN PROGRESS
VALUE EXPLAINED: FAIL until the decision is named
SCOPE DEFINED: FAIL
UX FLOW DEFINED: FAIL
DOMAIN REVIEW COMPLETE WHERE NEEDED: FAIL
ARCHITECTURE IMPACT REVIEWED: NOT REQUIRED yet

Engineering does not begin.

## Geo Activation Test

PASS: geo roles activate because spatial validity matters. Surveying Specialist is deferred unless measured position or elevation tolerance matters. Spatial Data Scientist is deferred because no target, ground truth, or need for ML exists.

## Simulation Result

PASS: the workflow blocks a misleading map, separates water concepts, requires source metadata and method records, and forms a proportional geo team.
