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

## Start-up and failures (`web/src/physics/hazards.ts`, `web/src/console/plant.ts`)

| What | How it is done | Tag |
|---|---|---|
| Start-up order | Vacuum, then cooling, then power bank, field and gas, as on a real superconducting machine. Hours to weeks are squeezed into about a minute, and "Start up" again skips it. | simplified |
| Vacuum and cooling curves | Shaped to look right. Not a pump or cryogenic model. | simplified |
| Energy in the magnet | B²/2µ₀ times the volume inside the coils (3.75 plasma radii, as drawn). | physics |
| Coil strain | Hoop pull from B²/2µ₀ on a coil half as thick as its radius, against 1,000 MPa for cold steel. Real coils are built up in layers, so the true limit differs. Breaks at about 35 T. | simplified |
| Quench | Coils stop superconducting at 77 K minus 1.5 K per tesla. A straight line standing in for real tape data. | simplified, estimate |
| Wall heating | Heat soaking into thick tungsten, with water cooling limiting the steady case. Melting depth from the energy to heat and melt it. All heat is spread evenly over the area at the plasma edge, which a real machine would not do. A burst plasma lands in 1 ms. | simplified |
| Helium released | 3% of the magnet's energy boils liquid helium, up to 2 tonnes on site, 6 m³ of gas per kg. Share and stock are guesses. | estimate |
| Blast | Sadovsky's formula at 3 m, with a tenth of the magnet's energy as blast. | estimate |
| Window | Breaks at 150 kPa. Hall 2,000 m³, control room 160 m³. A tenth of the gas seeps in if it holds, half if it breaks. | estimate |
| Oxygen | Well-mixed room, 20.9% to start. 19.5% is the usual workplace safety limit. | physics on estimated gas |
| Tritium released | Half the fuel ions in that shot. Fuel stored elsewhere on site is not counted. | physics |
| Cracks spreading before the window breaks | Follow coil strain above 60%. Real glass gives little or no warning. | visual only |
| Smoke, shards, fog, beacons, red flashing, shaking, flicker, sounds, the reflection in the window | For show. | visual only |

### Slowed disasters, warnings and the hot run

| Item | What it does | Tag |
|---|---|---|
| Pace of disasters | Time is slowed so the wall climbs at most 170 K a second as you watch, and 1 mm melts over about 8 seconds. The field past 20 T, the coil tearing and the warming coils are also paced by hand. Temperatures and melted depth are still worked out in the shot's own time. | visual only (pace) |
| Damage forecast before firing | The same shot run ahead of time, with its heat put into the same wall model, plus 60 seconds of holding steady. | simplified |
| Heat leak off | Heat conduction set to nothing. No real machine can do this. The plasma is kept at 98% of the pressure the field can hold and thins as it heats. Never used for records, learning or full auto. | hypothetical |
| Light from circling electrons (synchrotron) | Textbook formula. A smooth join between the cold and the very hot case. No light is taken as reabsorbed, though real plasma would keep much of it in. | simplified |
| Above 100 keV | Fusion rates held level at their 100 keV value. Electron and antimatter pairs, and nuclei breaking up, are described in words but not modelled. Sums stop at 1 TeV. | estimate |
| Ions in the picture | Slow-speed (non-relativistic) paths, sampled at no more than 50 MeV. | simplified |
| Glow of the wall | Colour from the black-body law at the modelled temperature. Brightness squeezed to fit a screen, as a camera would. Differences between tiles are for show. | physics (colour), visual only (rest) |
| Heat reaching you | Black-body heat through a 0.83 m window from 2 m away, three tenths passing the glass. | estimate |
| Neutron dose | 14 MeV neutrons at 3 m with no shielding, 8 Sv taken as deadly. | estimate |
| Space suit | Visor, breath and a 7 hour air clock. | visual only |

A fusion reactor cannot explode like a bomb: the fuel in it is tiny and the reaction stops by itself. The damage shown comes from the magnet and the plasma's heat.
The announcer is a blend of two Kokoro-82M voices (`bf_emma`, `bf_lily`). It does not copy any real person.

## Full auto (`web/src/research/campaign.ts`, `web/scripts/auto.ts`)

The question it asks: at each size, how leaky may the plasma be and still give 1 kW of net electricity?

| What | How it is done | Tag |
|---|---|---|
| Experiments | The same Level 0 live model as a shot from the desk, run to its end without slowing time down. | simplified |
| Leakage score | Heat diffusivity at the resting temperature, divided by what the model gives at turbulence 1. "Normal" is therefore this model's own estimate, not a measurement. | simplified |
| A design counts if | It holds steady, nets at least 1 kW before pumps and cooling, keeps the wall under 10 MW/m² and neutrons under 5 MW/m², and stays under 90% of coil strength. | limits are estimates |
| Allowed range | Beta 0.5 to 0.95, impurity (Zeff) 1.1 or more, starting temperature 2 to 60 keV, 20 T at most. | estimate |
| Sturdy check | 24 copies with every setting up to 3% out. At least 22 must still work. | physics-method |
| Second method | The power balance solved directly at its resting point must agree within 2%. | physics-method |
| House-size | Fits a double garage: 6 m long, and 3 m across the magnet. | estimate |
| Search | One fifth blind guesses, the rest changes to the best design at some size. A seed and the same starting point repeat a batch exactly on one core. | physics-method |

It finds what this model allows, including any loophole in the model. It is not the search described in section 11 of the spec, which has to wait for detailed simulations. Its designs are starting points for those.
Under 10% of normal leakage is marked hypothetical. The history keeps totals for every batch and a sample of its experiments, not every one.

## Phase 2 simulator (`experiment/sim.py`)

| What | How it is done | Tag |
|---|---|---|
| Ion motion | Boris method, a standard that keeps energy exactly in a steady field. | physics-method |
| Collisions | Takizuka and Abe's method: ions pair up at random and deflect each other. Constant Coulomb logarithm. | physics-method |
| Speed of collisions | 5 to 40 radians of circling between collisions. A reactor has tens of millions. | simplified |
| Theory to compare with | Braginskii's formula for ion heat crossing a magnetic field. | published formula |
| Reactor field | Hill's vortex, which does not react to the ions. | simplified |
| Leakage target | Same leakage everywhere in the plasma. | simplified |
| Not included | Electrons, turbulence, electric fields, fusion. | |

The coffee, clipboard, footsteps and pouring are visual only.
