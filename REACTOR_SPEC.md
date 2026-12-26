# Home Fusion Reactor Simulator: Build Spec

This project has two equal goals:

1. **Do real research.** Run simulations that genuinely test whether a house-sized fusion reactor could deliver 1 kW of net electricity, and produce results an expert could check.
2. **Make it fun to watch.** Show that research through a browser control room that looks like a real industrial facility. Most attempts will fail, and failing should be spectacular and explain itself.

If the two ever conflict, the research wins. The control room displays results; it never decides them.

The owner is a licensed electrician and hobbyist developer, not a software engineer. Explain decisions in plain English and keep setup steps simple.

## 1. Ground rules

1. **Real numbers only.** Every gauge reads from the physics model. No random numbers dressed up as data.
2. **Known physics only.** Never tune a constant to reach net power. If the reactor can't win at some settings, show that.
3. **Label the pretend parts.** Tag every model in the code and the in-app "How it works" page as `physics`, `simplified` or `visual only`.
4. **Try to break every good result.** Assume a win is a bug until section 11's checks say otherwise.
5. **Visuals follow the data.** Plasma colour, brightness, size, wobble and sound are all driven by simulation state.
6. **Finish and test one phase before starting the next.** Commit after each phase.

## 2. Architecture

Two parts that share one run format:

| Part | Where it runs | Job |
|---|---|---|
| **Control room** | Browser | Fast live model, 3D view, controls, sound, replay |
| **Experiment** | Claude Code cloud for tests, Kaggle GPU for big runs | Detailed Python ion simulation, exports runs to the control room |

- Control room: TypeScript, Vite, Three.js, Web Audio API. Static site with no backend, no accounts and no API keys. Must deploy to Netlify.
- Run the physics in a Web Worker so the picture never stutters.
- Experiment: Python with JAX, so the same code runs on CPU and GPU.
- Repo folders: `/web`, `/experiment`, `/runs`, `/docs`.

## 3. The look

A working industrial research facility at night, not a sci-fi cockpit. Heavy, worn, used, believable.

**Reactor hall**
- Concrete floor with cable trays, painted safety lines, steel gantry, overhead crane
- Reactor in the middle: long cylindrical vacuum vessel, ring magnets with frost on the cryogenic lines, vacuum pumps, capacitor banks, bundled cabling, warning placards
- Practical lighting, light haze, reflections on metal, rotating beacons during alarms

**The window**
- Thick round port with a bolted steel flange and slightly tinted leaded glass. It is the centrepiece of the screen.
- Shows the inside of the vessel: metal wall tiles, the plasma, field lines (toggle), and individual ion orbits (toggle)
- Reflections and faint scratches on the glass. The plasma lights the vessel interior and spills out into the hall.
- Camera presets: control desk, window close-up, hall overview, inside the vessel, top-down cutaway. Smooth moves between them, plus free orbit.

**Plasma**
- Volumetric shader plus GPU particles. A long football shape with closed field lines, matching a field-reversed configuration.
- A real fusion-temperature core gives off mostly X-rays and looks nearly transparent, with the visible glow at the cooler edge. Make this the "True view". Offer a "Diagnostic view" that colours by temperature. State on screen which one is active.
- Turbulence visibly churns, with strength set by the heat leakage value.

**Control panel**
- Physical-looking steel panel: analogue needles with inertia, seven-segment readouts, chunky rotary knobs, guarded toggle switches, illuminated pushbuttons, a key switch, and a large red SCRAM button under a flip cover
- Annunciator panel: a grid of alarm tiles that flash, with working Acknowledge, Reset and Lamp Test buttons
- Strip-chart recorders for the time traces
- Legible first, decorative second. Every control works with mouse, touch and keyboard.

All art and sound must be original, generated in code, or CC0. Record sources in `/docs/CREDITS.md`.

## 4. Dashboard

Show units on everything. Tap any instrument for a plain-English explanation, its formula, and its normal range.

| Group | Readings |
|---|---|
| **Headline** | Net electrical power (big, red when negative), Q (fusion power / heating power), percent of 1 kW goal |
| **Plasma** | Temperature (keV and million deg C), density, stored energy, beta, radius, length |
| **Heat** | Heat hold time, heat leakage, required vs actual hold time |
| **Power in/out** | Fusion, heating, alpha heating, X-ray loss, conduction loss, gross electricity, house load |
| **Machine** | Magnetic field, coil temperature, vacuum pressure, wall temperature, wall load |
| **Radiation** | Neutron rate, tritium used |
| **Clock** | Simulation time and time scale, such as "slowed 2,000x" |

Include a live energy-flow diagram showing where every watt goes, and a small house beside the net power gauge whose lights come on only when net power is truly positive and sustained.

## 5. Controls

| Control | Range | Default |
|---|---|---|
| Magnetic field | 0.5-20 T | 5 T |
| Plasma radius | 2-100 cm | 6.6 cm |
| Plasma length | 0.2-10 m | 1.24 m |
| Beta (plasma pressure / magnetic pressure) | 0.05-1.0 | 0.5 |
| Starting temperature | 0.1-60 keV | 10 keV |
| Heating power | 0-50 MW, log scale (must allow fine control near 1-10 kW) | 1 MW |
| Turbulence multiplier | 0-2 | 1 |
| Impurity level (Zeff) | 1-4 | 1.2 |
| Fuel | D-T, D-D, D-He3 | D-T |

- Before each run show a preview: expected result, main risk, and how the settings differ from the last run.
- When the turbulence multiplier is below 0.1, light an amber **HYPOTHETICAL** lamp. Nobody has achieved that in a reactor-grade plasma.
- Settings lock during a shot except field, heating, fuel feed and SCRAM.
- Startup sequence the player performs: key on, pump down, cool magnets, ramp field, inject gas, form plasma, heat. Include a "Quick start" that skips it.

**Presets**
1. **Honest try:** the defaults
2. **Big iron:** a large machine that reaches high fusion power, showing why real designs are huge
3. **The dream:** 5 T, 6.57 cm radius, 1.238 m long, beta 0.05, 32 keV, Zeff 1.2, turbulence 0, 4.31 kW heating. Nets about 1.16 kW before overheads. HYPOTHETICAL lamp on.
4. **Dirty vacuum:** high impurities, radiative collapse
5. **Send it:** everything at maximum

## 6. Live physics model

A zero-dimensional power balance in a cylinder, stepped through time. SI units unless stated, T in keV.

```text
n       = beta * B^2 / (2*mu0) / (2 * T * 1000 * e)     set at formation
V       = pi * a^2 * L          wall area = 2 * pi * a * L
W       = 3 * n * T * 1000 * e * V
P_fus   = n^2/4 * <sv>(T) * 17.6e6 * e * V              (50/50 D-T)
f_alpha = clamp(1 - (0.27/B)/a, 0, 1)                   crude orbit-loss factor
P_alpha = 0.2 * P_fus * f_alpha
P_brem  = 5.35e-37 * Zeff * n^2 * sqrt(T) * V

rho_i   = m_i * v_t / (e*B)     v_t = sqrt(T*1000*e/m_i)     m_i = 2.5 u
chi_gB  = (rho_i/a) * T*1000 / B
nu_ii   = 4.8e-8 * (n*1e-6) * 17 / sqrt(2.5) / (T*1000)^1.5
chi_cl  = 2 * rho_i^2 * nu_ii
chi     = chi_cl + turbulence * chi_gB
tau     = a^2 / (5.78 * chi)

dW/dt   = P_alpha + P_heat - W/tau - P_brem
P_net   = 0.35 * (P_fus + P_heat) - P_heat/0.6 - P_overhead
```

D-T reactivity (Bosch-Hale, result in m^3/s):

```text
BG = 34.3827   mc2 = 1124656
C1..C7 = 1.17302e-9, 1.51361e-2, 7.51886e-2, 4.60643e-3, 1.35e-2, -1.0675e-4, 1.366e-5
theta = T / (1 - T*(C2 + T*(C4 + T*C6)) / (1 + T*(C3 + T*(C5 + T*C7))))
xi    = (BG^2 / (4*theta))^(1/3)
<sv>  = C1 * theta * sqrt(xi/(mc2*T^3)) * exp(-3*xi) * 1e-6
```

Notes:
- `P_overhead` (pumps, magnet cooling) defaults to 0 and is shown on the panel as "NOT INCLUDED" until the player sets it.
- For D-D and D-He3, look up the published Bosch-Hale coefficients and energy splits, and cite them. Do not guess.
- Use an adaptive or implicit time step. Some cases lose their heat in microseconds.
- After formation, hold n constant unless fuel feed or a leak changes it, and recompute beta. Beta above 1 ends the shot.
- This model was first run for a torus. Using L = 2*pi*R makes the cylinder equivalent. Check whether each assumption holds for a real FRC and list what doesn't in `/docs/ASSUMPTIONS.md`.

**Required unit tests**
- `<sv>(10 keV)` = 1.136e-22 and `<sv>(20 keV)` = 4.330e-22, within 1%
- "The dream" preset at a steady 32 keV: n about 4.9e19 per m^3, tau about 2.6 s, P_fus about 19.5 kW, P_heat about 4.31 kW, P_net about 1.16 kW, each within 5%. "Steady" means P_heat supplies whatever alpha heating doesn't cover.
- Energy is conserved: input minus losses equals the change in stored energy, within 0.1%

## 7. Failures

Every failure gets its own visual, sound, alarm tile and post-mortem. Slow time down for the last moments so the player sees it happen.

| Failure | Trigger | What you see | Tag |
|---|---|---|---|
| **Heat leak fizzle** | Losses exceed heating | Turbulent filaments, plasma dims and shrinks | physics |
| **Radiative collapse** | X-ray loss exceeds heating | Bright edge flash, then darkness from the outside in | physics |
| **Beta limit** | Beta above 1 | Plasma balloons and bursts through the field lines | simplified |
| **Tilt instability** | FRC stability limit; research the S*/E criterion and cite it | Football tips over and hits the wall | simplified |
| **Wall strike** | Plasma touches wall, or wall load above 10 MW/m^2 | Glowing tiles, sparks, molten droplets | simplified |
| **Magnet quench** | Coil temperature or field over its limit | Coil warms, helium vents in a white cloud, field collapses | simplified |
| **Vacuum leak** | Random event, off by default | Pressure rises, plasma changes colour and dies | simplified |
| **High-voltage arc** | Bank overdriven during startup | Blue-white arc across the bus, breakers trip | simplified |
| **SCRAM** | Player hits the button | Clean shutdown, heating off, controlled ramp-down | simplified |

A failed fusion plasma goes out; it does not explode like a bomb. Damage stays inside the machine. Never show a nuclear explosion.

**Post-mortem screen:** what failed, the exact moment, the chart that shows it, one plain-English sentence on why, the number that would have saved it, and a "Try this change" button that loads the suggested settings.

Damage carries over cosmetically between shots (scorched tiles, cracked glass) until the player presses Repair.

## 8. Replay

- Record every run automatically in IndexedDB: settings, random seed, app version, time series and events
- Shot log styled as a facility logbook: shot number, date, result, best Q, peak temperature, notes, star
- Playback with play, pause, scrub, 0.1x to 10x speed, frame step, and event markers on the timeline
- The camera is free during replay, so any run can be watched from any angle
- Compare two runs side by side, or overlay one as a ghost on the charts
- "Clone settings" starts a new experiment from an old one
- Export and import runs as files
- Leaderboards for highest Q, longest hold, closest to 1 kW net, and most spectacular failure. HYPOTHETICAL runs are ranked separately.

## 9. Sound

- Generate with Web Audio where possible. Start muted until the first click, as browsers require.
- **Ambient:** transformer hum at 50 Hz and harmonics (Australian mains), vacuum pumps, cryogenic hiss, ventilation
- **Machine:** relay clunks, contactors, capacitor whine that rises with charge, switch clicks
- **Plasma:** low rumble tied to stored energy, roughness tied to turbulence
- **Failures:** a distinct sound for each
- **Alarms:** warning chime, urgent tone, evacuation horn
- **Voice:** optional browser text-to-speech for the countdown and faults
- Separate volume sliders for ambient, machine, alarms and voice, plus a mute key

## 10. Performance and accessibility

- The owner's PC is not powerful. Provide Low, Medium, High and Ultra, auto-detected and changeable.
- Target 60 fps on Medium with integrated graphics, and at least 30 fps on Low on a recent phone.
- Drop particle count, volumetric steps and reflections before resolution. Never reduce physics accuracy.
- Phone layout: window on top, key gauges below, swipe between panels
- Reduced-flash mode offered before the first run. Never flash faster than 3 times a second in any mode. Alarms use text and shape as well as colour.

## 11. The research programme

### The problem to solve

On a simple power balance, a 5 T plasma 13 cm thick could net about 1 kW if heat leaked at close to the theoretical minimum, a diffusivity of about 3e-4 m^2/s. Typical tokamak leakage is around 1 m^2/s, roughly 3,000 times worse. **The research question is whether anything closes that gap at small size.**

### Questions, in order

| ID | Question | Supports the idea | Kills the idea |
|---|---|---|---|
| **A1** | Do large ion orbits average out turbulence in a small field-reversed configuration (FRC)? | Ion diffusivity falls at least 10x as orbit size / wavelength goes from 0.1 to 10 | Falls less than 2x |
| **A2** | Do electrons leak the heat anyway? Their orbits are tiny, so A1's effect may not help them | Electron loss is also below the target | Electron loss alone exceeds the target |
| **A3** | Does the effect survive when the plasma makes its own turbulence? | A1's trend holds with self-consistent fields | Turbulence grows until the benefit is gone |
| **B1** | Can layers flowing past each other cut the leak, and at what power cost? | Power saved is greater than power spent driving the flow | Costs more than it saves |
| **C1** | Muon-catalysed fusion: what sticking rate and cycle speed would break even? | A target within reach of published measurements | Needs values that measurements rule out |

These thresholds are starting points. Review them against published work, then **lock them in `/docs/PREDICTIONS.md` before running anything**. Later changes are allowed only as dated additions with a reason.

A2 matters most. It is the obvious way for A1 to look like a win and still be useless, so run a cheap version of it early.

### Stages for A

1. **Literature check.** Find what has already been published on FRC transport, including TAE's experiments and gyrokinetic studies. Record sources, and what is already settled, in `/docs/PRIOR_WORK.md`. Don't repeat solved work.
2. **Single orbits.** D and T ions in an analytic FRC field (Hill's vortex) using a Boris pusher. Test that energy and canonical angular momentum are conserved, and that the gyroradius matches theory in a uniform field.
3. **Many ions, calm field.** 100,000+ ions with collisions and no turbulence. Must reproduce the classical diffusivity before going on.
4. **Many ions, imposed turbulence.** Set wavelength, amplitude and frequency. Measure heat diffusivity against orbit size / wavelength. Answers A1 only: because the turbulence is imposed, this **cannot** show that a reactor works.
5. **Electron estimate.** Use the best published model, or a dedicated run, for A2.
6. **Self-consistent fields.** Evaluate WarpX's hybrid solver rather than writing one. Reproduce one of its published test cases first. Hybrid models treat electrons as a fluid, so they can't settle A2. Run scaled-down cases and say what the scaling loses.

### Checks before any claim

- Reproduce a known published or analytic result with the same code
- Halve the time step, double the resolution, double the particles: the answer moves less than 10%
- At least 5 random seeds, reported with error bars
- A control run with the effect switched off
- No constants tuned to the desired answer
- A second, independent method for any surprising result

### Label every result

| Level | Meaning |
|---|---|
| **0 Toy** | Section 6 live model only |
| **1 Indicated** | Detailed sim, passes convergence and control checks |
| **2 Robust** | Also matches a known benchmark and survives an independent method |
| **3 Ready for experts** | Also self-consistent, with electrons, written up with code and data |

Simulation tops out at level 3. Only a physical experiment can prove it, so never use the word "proven". Show the level on every result in the control room.

### The search

Once A1 has a level 1 result, run an automated search over size, field, temperature, beta and orbit size / wavelength for the best net power. Search only inside the range the detailed sims covered. Send the best five candidates back for detailed runs, compare prediction with result, refit, and repeat. Log every candidate, including the failures.

### Running it

- Provide a Kaggle notebook that saves checkpoints and can resume, since sessions are time-limited
- Small tests run in Claude Code cloud. Before each big run, estimate its GPU hours and ask the owner.
- Reference case: 5 T, 6.6 cm radius, 32 keV, 4.9e19 per m^3. Re-derive the target diffusivity for FRC geometry first, as the numbers above came from a torus-equivalent balance.
- Keep `/docs/RESEARCH_LOG.md`: question, prediction, settings, result, level, what it changes, next step
- If an idea dies, say so plainly, show why, and move to the next question. A clear "no" is a real result.
- At level 2 or above, draft a short technical note and a list of public research groups who could check it

### Export to the control room

Add a **Research wall** to the facility: the open questions, their predictions, current status and evidence level, with the runs behind each answer. Each run is a folder in `/runs`:

```text
manifest.json   id, date, question, stage, evidence level, git commit, seed, parameters, units,
                assumptions, convergence result, list of channels
series.bin      Float32 little-endian time series, layout given in the manifest
orbits.bin      up to 2,000 sampled ion paths for display
```

The control room loads these in the same replay viewer, marked **DETAILED SIM** instead of **LIVE MODEL**. Show which quantities the detailed run did not calculate as "not modelled" rather than filling them in.

If the detailed sims reach level 1 or better on diffusivity, offer it as an optional leakage model beside the original, with its valid range shown.

## 12. Build order

| Phase | Deliver | Done when |
|---|---|---|
| **1. Core** | Physics worker, plain gauges, presets | All section 6 tests pass |
| **2. First science** | Literature check, locked predictions, stages 2-3, run export | Classical diffusivity reproduced |
| **3. The window** | Reactor, glass port, plasma, cameras | Real ion paths from phase 2 play inside the vessel |
| **4. Answer A1** | Stage 4, early A2 estimate, Kaggle notebook | A1 answered with error bars, either way |
| **5. Control room** | Panel, hall, annunciator, startup, Research wall | A full shot can be run from the panel alone |
| **6. Failures and sound** | All failures, sounds, post-mortems | Each one can be triggered by a test preset |
| **7. Replay** | Logbook, scrubbing, compare, export | A replayed run matches the original exactly |
| **8. Deeper science** | Stages 5-6, the search, then B1 and C1 | Each question answered or its limit stated |
| **9. Polish** | Phone layout, quality levels | Runs well on the owner's PC and phone |

At the end of each phase:
- Open the app in a browser, take screenshots of every changed view, and fix what looks wrong
- Run all tests
- List anything simplified or unfinished
- Give the owner a short list of what to look at and listen to

**Start with Phase 1.** Before writing code, reply with any problems you see in this spec and a short plan. Ask only questions that would change the build.
