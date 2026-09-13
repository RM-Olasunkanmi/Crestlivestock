# Simulation: Idea Needing An Unlisted Specialist

This tests dynamic team formation only. No product is built.

## Owner Input

`Could we help apartment buildings coordinate shared battery use during expensive electricity periods?`

## Gap Detection

The Product Lead states: `This task involves expertise not sufficiently covered by the current team.`

Missing expertise: electricity tariff structures and battery dispatch safety in the target jurisdiction.

Existing business, architecture, security, and environmental roles do not establish grid rules, tariff applicability, equipment constraints, or safe dispatch.

## Temporary Roles

### Electricity Tariff Specialist

Mission: determine how actual tariff rules, demand charges, metering, settlement periods, and customer classes affect value hypotheses.

Allowed: inspect regulator, utility, tariff, and metering primary sources; model clearly labeled scenarios.

Forbidden: provide legal advice, promise savings, choose a market, edit product code, or treat one tariff as universal.

Evidence: current utility tariffs, regulator rules, metering standards, effective dates, customer classification, and limitations.

Output: applicability matrix, scenario assumptions, disproof conditions, and owner decisions.

Handoff: Product Strategist and Growth Strategist after domain gate.

### Battery Systems Safety Specialist

Mission: identify equipment, control, warranty, thermal, electrical, fail-safe, and operating constraints relevant to proposed coordination.

Allowed: inspect manufacturer documentation, applicable standards, system boundaries, and operational evidence.

Forbidden: authorize field operation, change equipment, provide certification, edit control code, or substitute for licensed engineering.

Evidence: equipment specifications, standards, warranties, installation context, incident guidance, and qualified-practitioner requirements.

Output: prohibited behaviors, safe assumptions, verification needs, and safety gate.

Handoff: Architect and Security Reviewer only after Product Lead synthesis.

## Product Gate Result

Engineering is blocked pending user evidence, tariff fit, safety constraints, legal and financial implications, and owner market selection. The temporary roles have narrow read and advisory authority.

## Reuse Decision

The roles remain task-specific. If repeatedly useful across products, the Product Lead may propose reusable energy-domain prompts after reviewing performance and boundaries.

## Simulation Result

PASS: the system creates expertise not present in the original list, explains why, restricts authority, requires primary evidence, defines outputs and handoffs, and preserves owner control.
