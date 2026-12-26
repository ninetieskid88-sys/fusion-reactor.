# What is already known

Checked 26 December 2026. "Abstract" means only the published abstract was read. "Search summary" means only a search engine's summary of the source was seen, so check the paper before relying on it.

## In plain English
- **The ion half of the idea already has support.** In TAE's C-2 machine, ion-scale turbulence was missing or strongly reduced in the core, "mainly due to the large FRC ion orbits", and ions held heat at close to the best possible rate.
- **The electrons look like the real problem.** The same team reports electron heat loss well above the minimum. That is question A2, and it deserves more effort than A1.
- **Big orbits do not automatically beat turbulence.** Theory work finds the benefit can be small until the orbit is larger than the eddies, and then grows only slowly with energy.
- **Edge turbulence can leak inwards**, so a calm core alone does not settle A3.
- **Nobody found here has shown any of this at house size and fusion temperature.**

## Sources

| Topic | What it says | Read | Source |
|---|---|---|---|
| A1, experiment | Ion-scale fluctuations absent or strongly suppressed in the FRC core, mainly due to large ion orbits. Near-classical ion heat confinement. Turbulence in the edge layer above a critical pressure gradient. | Abstract | Schmitz et al. 2016, [Nature Communications](https://doi.org/10.1038/ncomms13860) |
| A1, simulation | First gyrokinetic FRC simulations: core ion-scale drift waves stabilised by the large ion gyroradius. Edge unstable at ion and electron scales. | Abstract | Fulton et al. 2016, [Physics of Plasmas](https://doi.org/10.1063/1.4930289) |
| A1, theory | For fast ions, averaging over the orbit is not valid under rather generic conditions. Electrostatic diffusivity falls only as 1/energy. | Abstract | Hauff et al. 2009, [Physical Review Letters](https://doi.org/10.1103/physrevlett.102.075004) |
| A1, theory | Diffusivity can be larger than expected while the gyroradius stays below the turbulence correlation length. | Abstract | Hauff and Jenko 2007, [Physics of Plasmas](https://doi.org/10.1063/1.2768025) |
| A2, experiment | Near-classical ions but anomalous electron heat loss in C-2. Electron confinement improves as electrons get hotter, unlike tokamaks. | Search summary | Schmitz, [UCLA slides](https://www.physics.uci.edu/Tajima-Symposium-Presentations/Schmitz.pdf); [C-2 to C-2W scaling](https://meetings-archive.aps.org/dpp/2019/up10/125/) |
| A3, simulation | Instabilities grow in the edge and spread into the core, where they are damped. Core fluctuations are lower than edge ones, matching experiment. | Abstract | Lau et al. 2019, [Nuclear Fusion](https://doi.org/10.1088/1741-4326/ab1578) |
| B1, simulation | In the edge layer, self-made sheared flows cut turbulence to a very low level. Collisions weaken them. | Abstract | 2021, [Nuclear Fusion](https://doi.org/10.1088/1741-4326/ac3023) |
| Stability | FRCs are observed stable for S*/E below about 3 to 4. The tilt mode stays linearly unstable even for large orbits. | Search summary | Belova et al., [PPPL-3773](http://www.pppl.gov/pub_report//2003/PPPL-3773.pdf) |
| Orbits | In long FRCs with large orbits, many ion paths are regular, not chaotic. | Abstract | Belova et al. 2003, [Physics of Plasmas](https://doi.org/10.1063/1.1568118) |
| Small FRCs | Princeton's small FRC aims for classical confinement. No result confirming it was found. | Search summary | Cohen et al. 2007, [PRL](https://w3.pppl.gov/ppst/docs/cohen2007prl.pdf) |
| Overview | Transport and scaling to larger machines remain open questions. | Abstract | Steinhauer 2011, [Physics of Plasmas](https://doi.org/10.1063/1.3613680) |

## Methods we rely on (from general knowledge, not re-read)
- Collisions between ions: Takizuka and Abe, *J. Comput. Phys.* 25, 205 (1977).
- Theory being reproduced: Braginskii, *Reviews of Plasma Physics* 1 (1965), as given in the NRL Plasma Formulary.
- Pushing ions: Boris (1970).

## What this changes
1. Do not spend big computer time re-proving that large orbits calm ion turbulence in an FRC core. Stage 4 should measure **how fast** the benefit grows, and where it stops.
2. Bring A2 forward. If electrons alone miss the target, a win on A1 is worth nothing.
