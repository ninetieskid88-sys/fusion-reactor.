# What is real, what is simplified, what is only for show

Everything here is evidence **Level 0 (toy)**. Nothing in it shows that a small reactor would work.

## Physics
- Fusion rates: Bosch and Hale (1992) fits, checked against the NRL Formulary.
- X-ray (bremsstrahlung) loss and energy bookkeeping. Energy balances to within 0.1% on all presets.
- Ion paths: 20,000 D-T test ions, Boris method, in a fixed field-reversed (Hill's vortex) field. Same seed, same paths, so replays match the live shot.

## Simplified
- **Heat leakage** is one formula scaled by the TURBULENCE knob. This is the open research question, not an answer. The formula gives about 560 m²/s at small size, against about 1 m²/s typical of tokamaks.
- One temperature for ions and electrons. Uniform plasma. Impurities radiate but do not dilute the fuel.
- **Fuel is assumed topped up and helium ash removed for free.** Without that, no long hold is possible. "The dream" would burn all its fuel in about a minute.
- No instabilities (tilt, rotation), no pulsed heating, no wall damage. Pumps, magnets and cooling power are left out of net electricity.
- The ions do not collide, do not feel each other or turbulence, and do not affect the power model. The power model sets their temperature, field and size. An ion that crosses the edge counts as lost.
- The Hill's vortex field needs plasma pressure close to magnetic pressure (beta about 0.5 or more). "Big iron" (0.02) and "The dream" (0.05) are below that, so neither could be a real field-reversed plasma.
- Switches act at once. The field ramp runs on the operator's clock.

## Records and celebrations
- Records are held in `web/src/research/records.ts` with sources. The 19,835 s record is a company claim without peer review.
- Passing one means the *live model* was held longer. A model that can be fast-forwarded passes a time record easily, so the banner always says "live model".
- Laser fusion gain (NIF, Q 4.13) is shown for context and never counted as beaten.

## Learning
- After each shot it fits hold time against field, radius, temperature and turbulence, from the recorded results only. It then predicts the next shot and logs how far off it was.
- For now it learns how the live model behaves, not how nature does. It will mean more once Phase 2 simulations supply the results.
- "Suggest next shot" never changes turbulence, impurity or fuel, and keeps beta at 0.5 or more.
- New papers never change the physics by themselves. A paper that seems to beat a record is flagged, and a person accepts or ignores it.

## Visual only
- The pink glow is artwork, driven by the model's temperature. The GLOW key hides it. The dots are the simulated ions.
- Vessel, robot, confetti and sound. The plasma is always drawn 0.4 units wide, with its true length-to-width ratio up to 10.5 to 1.

## Sound and voice (for show only)

- Every room sound is made in code (`web/src/console/sound.ts`). Hum, roar and alarm loudness follow the live model or the replay, but nothing you hear is a measurement. A real plasma cannot be heard from a control room.
- The guide's voice is computer generated with Kokoro-82M (Apache 2.0 licence), voice `af_heart`. The words are in `web/src/guide/script.json` and the clips in `web/src/guide/voice/`. If a line is changed, its clip must be recorded again.
