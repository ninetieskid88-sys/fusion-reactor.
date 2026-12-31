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
| A2, experiment | Measured electron heat hold time in C-2 and C-2U: about 0.05 ms at 55 eV to 0.24 ms at 126 eV, growing as temperature to the power 1.8, give or take 0.12. Error bars of about two times at the hot end. | Full text, figure 8 | Gota et al. 2017, [Nuclear Fusion 57, 116021](https://sun.ps.uci.edu/zlin/bib/gota17.pdf) |
| A2, experiment | Heat carried out of the ends per electron and ion pair: about 30 electron temperatures in C-2U, 6 to 8 in C-2W, ideal 5 to 6. C-2W ran above 500 eV electrons and 3 keV in all, at 0.1 to 0.3 T. | Full text | Gota et al. 2021, [Nuclear Fusion 61, 106039](https://sun.ps.uci.edu/zlin/bib/gota21.pdf) |
| A2, simulation | A fit to C-2 needed about 20 times classical electron heat conduction and 5 times classical resistance. | Search summary | See the C-2 transport modelling papers; original not yet read |
| A1, experiment | Ion heat diffusivity 1 to 2 times the collisional minimum in C-2. Electron loss dominates. | Full text | Schmitz et al. 2016, [open copy](https://www.osti.gov/pages/servlets/purl/1489285) |
| A1, theory | Spread against wave strength for orbits of 0 to 10 eddy sizes. Our test W4 reproduces it. | Full text, chapter 3 | Hauff 2009, [thesis](https://genecode.org/PAPERS_1/hauff.pdf) |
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

## Does a plasma ring have to tip over? (read 31 December 2026)
From E. Belova's talk to the American Physical Society, October 2005, https://w3.pppl.gov/~ebelova/aps_inv05.pdf :
- Fluid theory predicts strong tipping, **"but not observed in the prolate FRC experiments"** (long rings). The only whole-ring wobble seen in those was the n=2 one, which can be held off with extra coils.
- Long rings tip from the inside, so a close metal wall "has little effect". Big ion orbits help most when S*/E is small.
- **Short, round rings are different.** For length over width about 1.1, a close metal wall plus fast beam ions (3% of the ions, 6 times the magnetic wave speed) stopped both the n=1 tilt and the n=2 mode in their simulations. The n=3 mode was left, and it stopped growing while small. It stayed stable only "as long as it is sustained": when the current was left to fade, it tipped.
- Beams that are too cold or too tightly bunched make things worse.

From Belova et al., Physics of Plasmas 7, 4996 (2000), https://w3.pppl.gov/~hji/paper/FRC_sim1.pdf : spin with shear slows the tilt, but it takes a speed close to the magnetic wave speed, and no ring was made fully stable that way.

**What we take from it.** The hunt already covers short rings and wall distance. Fast beam ions and spin are the next things to add to `model/tip.c`. Their runs RH1 and RH2 (spinning ions, published rates 1.4 and 0.98) can check that addition.

## Fast beam ions really can stop the tip (read 1 January 2027)
Groenewald et al., "Fast ion stabilization of tilt in large radius FRCs", Physics of Plasmas 32 (2025), https://www.osti.gov/servlets/purl/2586639 . The authors are from TAE Technologies, which runs the C-2W ring machine, with Belova from Princeton as a co-author. They used **WarpX with massless fluid electrons, the same free code and model as our step 6**.
- They say it is the first full 3D simulation to show a steady ring above the usual limit. The ring had S*/E = 4.3 (the limit is about 3), was 3 m long and 0.4 m in radius, in 0.09 T, with S* = 16.1. Without beams it tipped and fell apart. With 500 A of 25 keV beams it held for the 250 microseconds they ran.
- **How the beam ions are put in matters.** Dropped in all at once, they shake the plasma and wreck the ring. Built up bit by bit, they stir themselves into a gentler mix that does not.
- Rule they quote for long rings: speed of tipping = fluid speed x exp(-3 E / S*).
- Their real machine has also run steadily with S*/E well above 3.
- Cost: 64 hours on 8 large graphics cards. We cannot repeat that on free computers. Our tipping-only engine can test the first part, whether the beam holds off the tip, but not the slow build-up.
- It says nothing about net power. In their run the ring slowly lost ions and shrank.
