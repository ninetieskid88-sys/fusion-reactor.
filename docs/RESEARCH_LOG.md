# Research log

Newest first. Failures stay in. Levels are defined in REACTOR_SPEC.md.

## 3 January 2027: WarpX tips RH6 too, at a speed between ours and the paper's
**Look-only.** GitHub run 53263593988, 8 pairs, all finished. Saved in `runs/20270103-rh6-in-warpx`. Everything here is in one speed unit, root 2 times the ions' heat speed over half length. In it our engine gives 1.23 to 1.26 for RH6 and 0.59 to 0.61 for RH4.

| Ring and case | From the field | From the density | Middle |
|---|---|---|---|
| RH6, three lots of ions | 0.92 (0.87 to 0.96) | 1.16 (1.13 to 1.20) | **1.04** |
| RH6, finer grid | 1.15 | 1.20 | 1.17 |
| RH6, a quarter of the friction | 1.09 | 1.23 | 1.16 |
| RH6, twice the push | 0.89 | 1.13 | 1.01 |
| RH4, two lots of ions | 0.68 | 0.57 | 0.62 |

- **The method works.** The tipping grew 4 to 5 times out of the noise, smoothly, and twice the push gave the same speed. RH4 comes out at 0.62: 2 to 5% above our engine, 15% below the paper's 0.73, and just under the 0.64 we asked for.
- **By the rule fixed beforehand, this does not settle RH6.** The middle value, 1.04, is 7% above the paper and about 16% below us. The field and the density disagree by more than that gap.
- **A hint towards our number.** A finer grid and less friction each lift RH6 to about 1.17, and bring field and density together. Friction is a cost of the 3D run, not part of the physics, so the calmer runs should be nearer the truth. This was seen after the fact, so it needs its own run.

**Next, both running:** RH6 and RH4 again with the finer grid and the lower friction together, four lots of ions, same reading rule. And the long rings of the second official try with up to 4 million ions, to see if their speeds have settled.

## 2 January 2027: asking a different code about RH6
**Look-only, being run.** `experiment/cross.py` puts ring RH6 into WarpX, whole and in 3D. Our engine's tipping pattern is added, very small, once as it is and once upside down, with the same ions. Half the difference is the tipping. WarpX is free to grow it at its own speed.

**A rough local try worked, but is too noisy to count.** Both codes hold the same ring, to six digits. With only half a million ions the pattern grew at 1.0 (field) and 1.3 (density), and by the end noise was larger than the pattern. Growth over the whole try was steady in neither.

**The reading rule, fixed before the real run:** how much of the starting pattern is in the difference, fitted over the whole run, averaged over three lots of ions, with their spread as the error. RH4, where our engine and the paper roughly agree, is the check on the method. If RH4 does not come out near 0.64 to 0.73, or the spread covers both 0.97 and 1.3, this says nothing about RH6.

## 2 January 2027: the second official try at step 6 missed, 3 of 5
**Verdict: no answer yet.** GitHub run 53227010765, commit a3f17ce, saved in `runs/20270102-blind-rings`. Four published rings never run here before, marks written first.

| Ring | Paper | Ours, real gas outside | Ours, floor outside |
|---|---|---|---|
| long 3.1 | 1.45 | 1.39 (-4%) | 1.61 (+11%) |
| long 1.6 | 0.99 | 0.96 (-4%) | 1.09 (+10%) |
| short 4.7 | 1.31 | 1.30 (0%) | 1.46 (+12%) |
| short 3.1 | 1.20 | 1.23 (+2%) | 1.39 (**+16%**) |

| Mark | Result |
|---|---|
| B1 Long rings, within 15% both ways | Passed |
| B2 Short rings, within 15% both ways | **Missed:** +16% in one of the four |
| B3 Our settings, within 5% | **Missed:** a quarter of the ions slowed the long rings by 17% and 13%. Grid and start moved nothing by more than 3.1% |
| B4 Clean growth | Passed, worst wander 0.9% |
| B5 No energy from nothing | Passed, worst 1.1% |

- **With real gas all four blind speeds land within 4%.** That was not the rule, so it does not turn the miss into a pass. The rule was both ways, and it was set because the paper does not say which ring had which. Real gas also leaves RH4 about 20% low and RH6 about 30% high, so it is not the answer for every ring.
- **B3 says our long rings need more ions than we thought.** The speed climbs with more ions, so the long ring speeds here may still rise, which would spoil the good match with gas.

## 2 January 2027: the paper's coarser set-up does not explain RH6
**Look-only. The 4 of 8 miss stands.** GitHub run 53187886081, 34 of 35 runs (RH6 with 4 million ions ran out of time). Every ring on the paper's 60 by 80 grid with the paper's ion counts. Speeds in our own units.

| Ring | Paper | Gas, 262 and 524 thousand ions | Floor, 262 thousand |
|---|---|---|---|
| RH3 | 1.6 | 1.45, 1.50 | 1.50 |
| RH4 | 0.73 | 0.59, 0.60 | 0.64 |
| RH5 | 0.34 | 0.32, 0.32 | 0.34 |
| RH6 | 0.97 | 1.22, 1.25 | 1.43 |
| RH7 | 2.01 | made energy from nothing | the same |
| RH8 | 0.34 | 0.43, 0.37, ragged | 0.64, ragged |

- **The suspicion is ruled out.** The paper's grid and ion counts do not bring RH6 down to 0.97. Another start moved it by 0.4%.
- **RH6's size is not the cause either.** Nearly a third smaller, it still tips at 1.15.
- **RH7 and RH8 need a finer grid than the paper's in our engine.** On its grid RH7 breaks the energy books every time. That is a weakness of ours.
- **We do not know why RH6 differs.** It could be our engine, or something about that ring the paper does not say, or the paper's number. The next way to tell is a different code: the same ring in WarpX, run twice with opposite nudges, so that the noise cancels when one is taken from the other.

**A second official try is set up,** on four published rings we have never run. Its marks are in PREDICTIONS.md, written first. The best it can say is "partial", because RH6 is unexplained.

## 2 January 2027: RH6's shape is right
**Look-only. The 4 of 8 miss stands.** GitHub runs 53112311179 (the other 13 runs) and 53138360014 (10 of 13; three ran out of time).

**Big rings against the paper's plain-fluid speeds.**

| Shape | s-bar 3 | 6 | 12 | 24 | Paper, plain fluid |
|---|---|---|---|---|---|
| RH6 | 1.70 | 1.95 | 2.05 | not finished | 2.2 |
| RH3 to RH5 | | 1.55 at 7.4 (earlier run) | 1.62 | 1.59, half the ions | 1.8 |
| RH7, RH8 | | | fault, not usable | not finished | 2.54 |

- **RH6 heads for the paper's number, so its shape looks right.** It is still rising with more ions (1.99 to 2.05). The gap is at small size, where ion orbits matter.
- **The RH3 to RH5 shape tops out about 10% low,** which may be why RH4 is 10% low too.
- The RH7 shape at 12 made energy from nothing, by more than twice the whole. That run is thrown out.

**The rest of the thin gas runs.** More gas means slower, for every ring that had more than one amount. RH5 0.32 to 0.33 (paper 0.34). RH4 0.58 to 0.63 (0.73). RH3 1.50 to 1.53 (1.6). RH2 with 2 million ions 1.04 or 1.09 (0.98). These are in our units for RH3 to RH5, likely units for RH2. RH8 with a million ions and no extra gas: 0.32 (0.34).

**RH6 does not care which way it leans:** 1.28 both ways (0.97). Gas at 5, 10, 15% gives 1.36, 1.26, 1.18.

**A clue: RH6 is slower with few ions.** Short runs with 65 thousand ions gave 1.02 on our grid, 1.12 on the paper's coarser one, against 1.28 to 1.31 with a million. Too few ions makes a ring look slower than it is. The paper used 250 to 500 thousand, and says its answers had settled, so this is only a suspicion.

**Next look:** every ring on the paper's own grid with the paper's ion counts, one rule for all, to see if that gives the paper's table.

## 1 January 2027: thin real gas helps the two spinning rings, but it is not the whole answer
**Look-only, half in. The 4 of 8 miss stands.** GitHub run 53112311179, 14 of 27 runs so far. Real gas at 10% of the peak, added everywhere, unless it says otherwise. RH1 to RH5 are in the paper's likely units. The second figure counts the extra gas in the wave speed.

| Ring | Paper | Ours | |
|---|---|---|---|
| RH1, 2 million ions | 1.4 | 1.36 or 1.42 | fits |
| RH2, finer grid, 524 thousand ions | 0.98 | 1.02 or 1.07 | 4 to 9% high. RH1 rose 4% with four times the ions, so this may too |
| RH3 | 1.6 | 1.46 or 1.53 | 4 to 9% low |
| RH4 | 0.73 | 0.58 or 0.61 | 17 to 21% low, worse than with the floor |
| RH6 | 0.97 | 1.26 or 1.33 | still about 30% high |
| RH7, finest grid, 4 million ions, no gas added everywhere | 2.01 | 1.75 | 13% low, 1.86 on the middle grid |

- **No single rule for the outside fits every ring.** Gas suits RH1 and RH2. The floor suits RH3 to RH5. RH6 is far too fast with either. The paper says it used both, and not where.
- **RH7 is clean on finer grids without extra friction,** but the grid still moves it by 6%.

**Read again in the paper.** Its own runs used a 60 by 32 by 80 grid and 250 to 500 thousand ions, and it says better resolution made no significant difference.

**Next look: RH6's shape, or its ions?** The paper also gives each shape's speed as a plain fluid: 1.8 for RH3 to RH5, 2.2 for RH6, 2.54 for RH7 and RH8. Very big rings are nearly that. So the same three shapes are now being run big. A rough try with 131 thousand ions had too few to tell.

## 1 January 2027: no beam holds off every wobble, and a likely reason for RH2
**Look-only.** GitHub runs 53049387147 (184 runs) and 53077875640 (224 runs), all finished.

**The beam question: none of the 27 beams in the second scan held off every wobble, at either size.**
- **The plain tip can be stopped outright.** In the 23.5-orbit ring, ten of the 27 beams brought it below zero. In the first scan, 5% beam at 8.5 times the ions' heat speed gave 0.03, against 0.57 without a beam.
- **But something else then grows, every time.** With a beam that mostly misses the wall, the wobble that goes round twice grows at 1 to 2.4 in the small ring and 1.2 to 3.1 in the big one. The one that goes round three times grows too in most of them.
- The one beam that came close (8% at 10 times the heat speed, temperature 25) left only a slow three-round wobble at 0.08. But its density at the can wall is 35% of its peak, so in a real machine it would hit the wall. It does not count.
- This agrees with Groenewald et al.: a beam put in all at once shakes the ring. They got a steady one by building it up slowly in a full 3D run. **This says nothing against beams built up slowly.**
- Without a beam, the ring also has a slower wobble that goes round twice: 0.25 in the small ring, 0.70 in the big one.

**A likely reason RH2 came out too fast.** The paper describes two ways to keep the outside of the ring from being empty: a 10% floor, or real gas at 10% of the peak added everywhere, used "in some cases". It does not say which rings. We had used the floor for RH1 and RH2. With real gas RH2 drops from 1.14 to 0.99, or 1.04 if the extra gas counts in the wave speed, against 0.98. Changing the floor or the friction does next to nothing. These are short runs with 66 thousand ions, in the paper's likely units, and more ions will raise them a little.
- **Warning to ourselves:** picking the way that fits, ring by ring, would be cheating. Any new marks have to fix one way for all rings before the runs, or score both.

**Next look:** every ring with real gas at 5%, 10% and 15%, RH6 leaning either way, RH7 on finer grids.

## 1 January 2027: hot beams slow the tip, but drive a wobble that goes round twice
**Look-only.** GitHub run 53049387147, first half in: 92 of 184 runs.

**What sort of beam matters most.** Tip rates for a ring the size of RH4, in wave speed over half length. Without a beam: 0.57.
- **Hot, spread-out beams (20 times the ions' heat) slow it:** 5% beam at 6 times the ions' heat speed gives 0.18, and 3% at 8.5 times gives 0.17, with no turning.
- **Cold, tight beams (5 times the heat) make it far worse:** up to 2.8, turning fast.
- **Part of this is units.** A beam also strengthens the field, and so the wave speed. Counted in real time, those two beams slow the tip by about 40%, not 70%. They also make the ring behave smaller, S*/E 4.5 down to 2.7. By the rule of thumb for long rings, exp(-3 E / S*), that alone would take 0.57 to about 0.37. So the beam seems to do more than that, but the rule is a rough one.
- **In the bigger ring (40 orbits) almost every beam so far made things worse.** The best was 0.87 against 0.97.

**Wobbles that go round two or three times are in the engine.** The waves and orbits with exact answers come out right for one, two and three times round: 0.003% and 0.4% at worst.

**The catch.** The 5% hot beam that slowed the tip to 0.18 drives a wobble that goes round twice, at a rate of 1.97 and turning at 3.3 (33 thousand ions, so rough). Without a beam that same wobble dies away. This is the trouble Groenewald et al. describe (docs/PRIOR_WORK.md): a beam put in all at once shakes the ring, and one built up slowly does not. Our engine puts it in all at once and cannot show the slow build-up.

**Next look:** 27 beams at two sizes, each tested against all three kinds at once. The engine now also reports how much beam would be touching the wall.

## 1 January 2027: the second look, the hunt's best rings all tip, and fast beams are in
**Look-only. The 4 of 8 miss stands, and there are no new marks yet, because RH2 and RH6 are not understood.** GitHub run 53002457350, all 33 runs finished.

| Ring | Paper | Ours, best run | Gap |
|---|---|---|---|
| RH1, spinning | 1.4 | 1.84, or 1.49 in the paper's likely units | +6% |
| RH2, spinning | 0.98 | 1.41, or 1.20 in the paper's likely units | +22% |
| RH3, paper's thin gas | 1.6 | 1.55 | -3% |
| RH4, paper's thin gas | 0.73 | 0.66 | -10% |
| RH6, long can | 0.97 | 1.31 | +35% |
| RH7, long can, more friction | 2.01 | 1.72 | -14% |
| RH8, long can, 524 thousand ions | 0.34 | 0.30 | -13% |

"Likely units" is the reading in the entry below, which is not proven. RH3 and RH4 would slow by another 4% in it.

- **The RH7 fault is numerical.** When it strikes, the energy books break by more than the whole energy of the change. A finer grid or five times the friction stops it. Half the time step does not. So 1.72 depends on the friction, and is not a settled answer.
- **RH6:** the long can brought it down from 1.39 to 1.31. The paper's thin gas, in small steps, no longer blows up but gives 1.45, further away.

**The hunt's eight best rings, checked with 262 thousand ions, all still tip at least one way.** The 8-orbit pair that looked nearly steady (0.08 and 0.13) lean over the other way at about 0.29 and 0.17, in swells that never settled to a clean speed. The hunt found no steady ring.

**Fast beam ions are in the engine.** A ring can now hold a fast beam going round inside it, with everything in balance (`shape.beamed`). Splitting a ring's ordinary ions into a pretend beam and the rest changes nothing, to 15 digits, spinning or not.

**First looks at a beam in a ring the size of RH4** (S*/E 4.5 without a beam, near TAE's 4.3), with only 33 thousand ions, so rough:

| Beam ions, share of the plasma's at the ring's heart | Tip rate | Turning | Energy books |
|---|---|---|---|
| none | 0.57 | -0.28 | 0.2% off |
| 2%, 6 times the ions' heat speed | 0.35, still falling | 0.07 | 0.2% off |
| 5%, same speed | 1.01 | 2.38 | 1.0% off |

So a little beam slowed the tip, and more beam drove a fast turning wobble instead. That is the pattern in the papers. `experiment/beams.py` now scans 45 beams at two ring sizes. It follows only once-round-the-ring changes, so it cannot rule out the wobbles that go round two or three times, which are the ones the papers worry about.

## 1 January 2027: all six rings with more ions, and a clue about units that holds up
**Look-only. The 4 of 8 miss stands.** GitHub run 52952187496, finished.

| Ring | Paper | Marked run | Most ions | Paper's thin gas |
|---|---|---|---|---|
| RH3 | 1.6 | 1.47 | 1.55 | not run |
| RH4 | 0.73 | 0.61 | 0.62 | 0.65 |
| RH5 | 0.34 | 0.30 | 0.32 | 0.34 |
| RH6 | 0.97 | 1.24 | 1.39 | blew up in a short test |
| RH7 | 2.01 | 1.64 | blew up | not run |
| RH8 | 0.34 | 0.52 | 0.36 | not run |

- **RH3, RH5 and RH8 come close** once there are enough ions. RH8 at its best was steady to 1%. With fewer ions it was ragged and wrong.
- **RH4 stays about 10% low.** A finer grid and 16 times the ions made no real difference.
- **RH6 stays 43% high, and we do not know why.**
- **RH7 has a fault we have not found.** With 1 million ions or more it was climbing (1.75, then 1.96), then something ragged took over at three times the speed. With 262 thousand ions it stays clean at about 1.5.
- RH6, RH7 and RH8 here still used the can that was too short.

**The units clue.** For RH1 and RH2 the paper's numbers fit if its wave speed is the one where the field's pressure exactly equals the plasma's peak pressure. Nothing was fitted: RH1's spin comes out 0.088 (paper 0.09) and its edge pressure 0.198 (0.19), and RH2's spin 0.556 (0.55). RH2's edge pressure does not fit: 0.219 against 0.17. The paper's own words say "external magnetic field at the midplane", which is not the same thing for short rings, so this is a reading, not a fact. In those units RH1 and RH2 slow by 19% and 15%. **It does not help everywhere:** RH6 to RH8 do not change, and RH3 to RH5 slow by about 4%, which takes them further from the paper.

**Next look:** both spinning rings with up to 2 million ions, the squarer rings in the long can, RH7 with smaller steps, more friction and a finer grid, and the hunt's two slowest rings of each size with 262 thousand ions.

## 1 January 2027: the hunt found nothing solid, two causes ruled out, and ions that spin
**All look-only. Nothing here changes the 4 of 8 miss.**

**The hunt (GitHub run 52932261991).** 938 rings invented at four sizes, 639 of them balanced. Of the 583 with clean books and growth, one tipped slower than 0.1 both ways: an 8-orbit ring at 0.08. The slowest for 11, 16 and 24 orbits were about 0.27, 0.17 and 0.28. **None of these count.** The finer checks of the best rings ran out of time, so not one was checked, and we now know that too few ions makes a ring look steadier than it is.

**Why the tipping test missed, so far (GitHub run 52952187496, still going):**
- **RH5: the thin gas outside.** Treated the way the paper does it (a floor of 10% used only for the electrons), the speed is 0.341, steady to 0.3%. Paper 0.34. Adding real gas everywhere, as the marked run did, gave 0.30.
- **RH4: not the grid.** A finer grid with more ions still gives 0.62 against 0.73. The run with the paper's thin gas is not back yet.
- **RH6: not a lack of ions.** With more ions it settles further away: 1.26, 1.36, 1.39 against 0.97.
- **RH6 to RH8: a real fault in our rings.** The can was so short that its ends squeezed them and set their length. With a long can and the length held, the widths come out at 0.760 and 0.640 without being asked for. The paper has 0.76 and 0.64, and the old rings had 0.765 and 0.646. In short runs this moved the RH6 speed only a few percent, so it is not the main cause.

**Spinning ions are in the engine (`model/tip.c`).** The ions can now turn like a wheel and carry all the current, as in the paper's runs RH1 and RH2. The energy books balance to 0.1% for RH2 and 0.8% for RH1. First speeds, with 131 thousand ions and still rising with more: RH1 1.66 against 1.4, RH2 1.36 against 0.98. Both too fast.

**A clue, not an answer.** For RH1 and RH2 our spin over the magnetic wave speed comes out about 20% above the paper's (0.109 and 0.09, 0.654 and 0.55), with size and width matched. Speeds are quoted in that same wave speed, so if theirs is 20% higher than ours for these rings, part of the gap is only units. That has to be shown from the paper, not assumed.

## 31 December 2026: does a plasma ring tip as fast as published? Missed, 4 of 8
**Verdict: no answer yet.** GitHub run 52929658916, saved as `runs/20261231-1003-github-tip`.

| Test | Result |
|---|---|
| R1 Exact answers | Pass: 0.39%, 0.0002%, 0.17% |
| R2 No ring, no tipping | Pass: rate -0.17 |
| R3 Rings already seen, within 10% | **Missed:** RH3 1.47 against 1.6 (-8%), RH4 0.61 against 0.73 (-17%), RH5 0.30 against 0.34 (-12%) |
| R4 Blind rings, within 15% | **Missed:** RH6 1.24 against 0.97 (+28%), RH7 1.64 against 2.01 (-18%), RH8 0.52 against 0.34 (+54%) |
| R5 Our settings, within 5% | **Missed:** finer grid moved RH6 by -7.4%, and four times the ions moved RH5 by +5.3% |
| R6 Thin gas outside | Pass: +3.4% at most |
| R7 Clean growth, within 5% | **Missed:** RH8 wandered by 15% |
| R8 No energy from nothing | Pass: 1.8% at worst |

**Why the earlier numbers looked better.** The 1.59, 0.70 and 0.34 quoted before came from shorter runs. The growth is quicker early on and settles lower. In the marked runs the same early part again gives 0.71 for RH4 and 0.41 falling to 0.36 for RH5. The marks said to read the last half of a long run, so the settled numbers are the ones that count.

**What it does show.** Every ring tips, and the smaller the ring is in orbits, the slower it tips, as published. The speeds are within a factor of 1.6 of the paper on all six rings. That is not good enough for this project.

The rows for our own ring in that run are not to be used, for the reasons in the entry below.

**Looking for the reason (look-only).** Short runs, one setting changed at a time:
- **Too few ions, for big rings.** A ring twice the size of RH3 should tip at close to the fluid speed, 1.8 in the paper. We got 0.53, 1.13 and 1.54 with 16 thousand, 65 thousand and 262 thousand ions. Friction and a halved time step hardly mattered. So too few ions makes a big ring look steadier than it is.
- **A fault at the centre line.** Ions were spread evenly over the area, which left less than one per cell at the centre of big rings, and the change blew up there. They are now spread evenly along the radius. RH4 over the same early stretch still reads 0.70.
- **Not explained yet: RH4 (17% low) and RH6 (28% high).** Four times the ions moved RH4 by only 1.5%. The paper's own way of treating the thin gas outside lifted RH4 by about 8% early on, and made RH6 blow up. Drawing the RH6 ring more finely moved it by about 3%.

`experiment/settle.py` now runs every ring with 4 and 16 times the ions, to see where the speeds settle. It is not marked and cannot turn the miss into a pass.

**This also puts the ring hunt in doubt.** A ring that looks slow to tip may just have too few ions. No find from the hunt counts until it holds with many more ions.

## 31 December 2026: a script that looks for a ring that does not tip, and a fault it found
**Look-only.** `experiment/hunt.py` invents smooth-edged rings, balances each one, times how fast it tips both ways, and breeds from the slowest. One ring size per computer: 8, 11 (about The dream), 16 and 24 orbits. The best few are run again finer, longer and from two starts. A good score is a lead, not a result.

**A fault with warm electrons.** The first trial rings failed the energy books badly, by up to 17 times. The engine's electron pressure was not a true mirror of how the ions squeeze the electrons, worst at the centre line. It is now, and the books settle as the time step shrinks. Cold-electron rings give the same speeds as before, and those are the only ones in the marked test. **The marked run was started before this fix**, so its unmarked rows for our own ring, which has warm electrons, are not to be trusted.

**Our old ring's edge is too sharp for this engine.** Its edge is thinner than one ion orbit and sheds jagged ripples no grid here can follow. From now on our own rings get smooth edges.

## 31 December 2026: look-only trials, three published rings, round 5: still no clean speed, so a second engine
**Not a result, never marked.** GitHub run 52739525174, 16 runs, one cut off by the time limit and still measured. Numbers in `runs/20261229-ring-looks/round5.json`.

**A harder shove did not help.** The tip pattern starts large, then its growth slows all the way through. For s-bar 7.4 the rate over the three thirds of the run is 2.2, 1.1 and 0.7, against 1.6 published. For 1.9 the last half gives 0.1 to 0.5, against 0.73. For 0.9 there is no steady growth. The harder shove also leaked trapped flux: 28% to 45% was left in the main runs, against 73% with the softer shove. A quarter of the friction changed almost nothing, so friction is not the cause.

**The authors met the same problem.** Their own whole-plasma run showed no growth until late "because of the numerical noise" (page 5002). Their published rates come from following only the change.

**So we built that.** `model/tip.c` follows only the tipping, in seconds to minutes instead of hours. While being built it gave 1.59, 0.70 and 0.34 for the three rings, against 1.6, 0.73 and 0.34. Those were seen while tuning, so they are not a blind test. Marks, with three rings never yet run, are in PREDICTIONS.

**A fault found by the control.** The first version made an even plasma with no ring grow by itself, and more ions made it worse. Smoothing the ion current without smoothing the push in the same way made energy from nothing. The two now match exactly, and the engine keeps energy books.

## 30 December 2026: look-only trials, three published rings, round 4: no match yet
**Not a result, never marked.** GitHub run 52688079938, 16 runs, 13 finished and 3 cut off by the time limit (all measured). Numbers in `runs/20261229-ring-looks/round4.json`.

**We could not get a clean tipping speed.** The shove was gentle and the runs covered only two or three growth times, so the lean never passed about 2% and the signal is mostly noise. Rates below are in speed / half length, and they change with the time window and with which signal is read.

| Ring | Paper | Ours: odd (tip) signal, second half of the run |
|---|---|---|
| s-bar 7.4 | 1.6 | 0.8, finer grid 1.0 |
| s-bar 1.9 | 0.73 | 0.61, bigger step 0.65, finer grid 0.30 (shorter run) |
| s-bar 0.9 | 0.34 | 0.2, more ions 0.2, more smoothing 0.2: no steady growth |

The 1.9 ring looks close, but that signal and window were chosen after seeing the numbers, and the finer grid does not agree. It does not count as a match.

**Losses.** Total energy fell 1% in the big ring, 5 to 6% in the middle one and 7 to 12% in the small one. Trapped flux fell 3 to 25%. Friction is the suspect and is tested next.

**Next, round 5.** A shove six times harder, one case at twice the old shove to check the rate does not depend on it, longer runs, a quarter of the friction, an emptier outside, and the whole once-round pattern saved instead of one number.

## 30 December 2026: look-only trials, the plasma ring in 3D, round 3, and a published answer to aim at
**Not a result, never marked.** GitHub run 52639538785. Every case shoved both ways from the same start; half the difference is the tipping. Numbers in `runs/20261229-ring-looks/round3.json`.

**The false energy is gone.** Total energy now stays within 1.7% at 15 and 22 orbits and 1% at 33. At 11 it falls 4%, or 8% with the stronger smoothing.

**The rate no longer depends on our settings at 22 orbits.** Growth while the lean goes from 0.005 to 0.05:

| Case | Rate | In units of speed / half length |
|---|---|---|
| 33 orbits | 0.039 | 2.4 |
| 22 | 0.046 | 1.9 |
| 22, more ions | 0.040 | 1.7 |
| 22, more smoothing | 0.043 | 1.8 |
| 22, finest grid | 0.045 | 1.9 |
| 15 | 0.029 | 0.8 |
| 11 (about The dream) | 0.024 | 0.5 |
| 11, more smoothing | 0.016 | 0.3 |

Smaller rings tip more slowly for their size, but they all tip. At 11 orbits the answer still depends on the smoothing.

**A published answer to aim at.** Belova, Jardin, Ji, Yamada and Kulsrud, Physics of Plasmas 7, 4996 (2000), https://w3.pppl.gov/~hji/paper/FRC_sim1.pdf . We have now read it. Their table 2 gives tipping rates for rings made the same way as ours: ions at rest, all the current in the electrons.

| Their run | s-bar | Rate, speed / half length |
|---|---|---|
| RH3 | 7.4 | 1.6 (1.8 with no ion orbits at all) |
| RH4 | 1.9 | 0.73 |
| RH5 | 0.9 | 0.34 |

They also give the pressure profile (their equation 23), so the ring can be rebuilt: `shape.princeton()`. With one free number for depth, one for the edge and one for the can length, it matches their length over width, skin over can and edge pressure (3.9, 0.71, 0.30).

**Two readings of ours.** Their orbit size is not spelled out. Their runs RH1 and RH2 list spin and s-bar together, and only an orbit made with the square root of 2T/m fits both (0.83 predicted, 0.83 and 0.83 listed). The square root of T/m would give 1.17. Their electrons are cold, because the ion pressure alone balances the field.

This replaces the rough guide used in rounds 1 and 2, which came from slides and a search summary.

**Next, round 4.** Their three rings in our simulation. The marks will be set against their table.

## 29 December 2026: look-only trials, the plasma ring in 3D, round 2
**Not a result, never marked.** GitHub run 52473663492, all 16 runs in. Same units as round 1. Numbers in `runs/20261229-ring-looks/round2.json`.

**The tipping is real, and friction was hiding it in small rings.**

| Skin radius in ion orbits | Friction | Biggest lean |
|---|---|---|
| 11 (about The dream) | as round 1 | 0.03 |
| 11 | half | 0.09 |
| 11 | a fifth | **0.12** |
| 15 | as round 1 | 0.08 |
| 15 | half | 0.15 |
| 22 | as round 1 | 0.13 to 0.17 |
| 22 | a fifth | 0.23 to 0.24 |
| 33 | as round 1 | 0.13 to 0.15 |

So round 1's hint that small rings may be safe does not hold up.

**How fast.** Lean growth, from 0.008 to 0.06 of the wall field, against Belova's fit. A search summary of the 2000 IAEA paper gives that fit a front number of about 2, which our first reading missed, so the guide is twice what we wrote in round 1. We have not read that page ourselves.

| Orbits | Ours | Guide with the 2 |
|---|---|---|
| 11 | 0.027 (half friction, energy steady), 0.031 (a fifth, and it heated) | 0.039 |
| 15 | 0.019, 0.025 | 0.037 |
| 22 | 0.028 to 0.042, half step 0.032, finest grid 0.030 | 0.031 |
| 33 | 0.035, 0.039 | 0.024 |

The same size as the guide, but not the same trend, and a fainter shove gave a slower rate (0.015) and a bigger one a faster rate (0.063). The rate from single runs is muddied by ripples in the start, so it is not good enough to mark.

**A fault to fix.** With low friction the simulation makes heat from nothing: total energy rose 7 to 30%, worst at 11 orbits. With the old friction it fell 4 to 9%. No run with low friction can count until this is gone.

**Next, round 3.** Every case is shoved both ways from the same start, and half the difference is the tipping alone. A finer kind of smoothing replaces most of the friction: it acts on grid-sized ripples and leaves the ring's field alone.

## 29 December 2026: look-only trials, the plasma ring in 3D, round 1
**Not a result, never marked.** GitHub run 52444412186, `experiment/tilt.py`, 1.5 million ions or more a run, times in 1 / wc at the wall field. The numbers are in `runs/20261229-ring-looks/round1.json`. 10 runs finished and 2 broke at the start because two runs used the file library at once (fixed). The last 4 finished later and are in the file.

**It stays a ring.** No run fell apart by time 200. The skin shrank 5 to 15% and the trapped field faded 21 to 59%. Most of that fading is friction we put in, which is far stronger than a hot plasma's.

**Tipping depends on size, in the direction theory says.** The lean is the sideways field on the axis, as a share of the wall field.

| Skin radius in ion orbits | Biggest lean, with a small shove |
|---|---|
| 7 | 0.01, no growth seen |
| 11 (about The dream) | 0.02 to 0.04, grows a little then stops |
| 22 | 0.13, still leaning at the end |
| 22, finer grid | 0.14 |

At 22 orbits the lean grew at roughly 0.02 to 0.03 a unit of time on the finer grid. Belova's published fit gives 0.015 for our shape by our reading of it. The same order, not a check yet.

**Doubts.** Friction may be hiding the tipping in the small rings, because they fade fastest. With a fifth of the friction, the 11-orbit ring leaned more, 0.065 by time 60, and then the run crashed. So **we cannot say yet that small rings are safe.** At 22 orbits the ripples that go twice round the ring also grow with no shove at all.

**Next.** Round 2: less friction, smaller steps, finer grids, a bigger ring (33 orbits), and other random starts. Then the marks.

## 29 December 2026: can a flow pushed from outside stop the swirls?
**Stage 6, a side question from step 5, on four GitHub computers. Result: passed, 8 of 8. The answer is "supports", in a simple slab.**

- **Prediction:** P1 to P8 in PREDICTIONS.md, locked and pushed before the run. Trials had been seen, so P1 to P5 were expected.
- **Settings:** our own solver, `experiment/swirls.py`, 783 computer-minutes. Strong push: rms shear 0.2. Weak: 0.05. Saved in `runs/20261229-0107-github-push`.
- **Evidence level:** 1, checked against exact theory and against itself.

| Test | Needed | Result | |
|---|---|---|---|
| P1 books balance | Under 0.1% | 0.025% at worst | Pass |
| P2 no push has settled | Under 25% | 4%, 0% and 3% | Pass |
| P3 weak push does nothing | Within 25% | Leak up 9% | Pass |
| P4 strong push, three starts | Leak down 3 times | 45, 45 and 45 times | Pass |
| P5 finer settings | 3 times | 25 to 30 times | Pass |
| P6 wider and narrower bands | 3 times | 27 and 45 times | Pass |
| P7 other tilts | 3 times | 45 and 38 times | Pass |
| P8 with drag on the flows | 3 times | 5.2 times | Pass, with the least to spare |

**Reported, not marked: switched on late.** Pushed only after the swirls were fully grown, the leak fell 11 times.

**Do not quote "45 times".** The leak was still falling when the pushed runs ended (the last two quarters differ by 33 to 78%). The runs that stopped sooner, the finer ones, show 25 to 30. The size of the cut depends on how long you watch and on drag. With drag it had settled, at about 5 times.

**What this does not show.** That a machine could make this flow in its core, what power it would take, or that a plasma spun this hard stays in one piece. The size of flow needed for The dream is very roughly 20 to 40 kV across its radius, from this slab, at a 33 mm temperature slope.

## 29 December 2026: look-only trials, a flow pushed from outside
**Not a result, and never marked.** Round 5 on GitHub (run 52362788526). A steady flat flow is held from outside, and the swirls start faint. Shear is wavenumber squared times rms strength. All 16 runs are now in.

| Shear | Leak at tilt 0.11 (0.17 to 0.20 without a push) | Leak at tilt 0.08 (0.20 to 0.25 without) |
|---|---|---|
| 0.01 to 0.09 | 0.16 to 0.20 | 0.19 to 0.21 |
| 0.16 | 0.014 | 0.056 |
| 0.18 | 0.025 | not run |
| 0.32 | 0.001 | not run |

**There looks to be a threshold between 0.09 and 0.16.** Below it the push does nothing. A strong push in one wide band (strength 8, shear 0.08) failed, while a gentler one in narrow bands (strength 2, shear 0.18) worked, so it is the shear that seems to count.

## 28 December 2026: look-only trials, does the calm state last?
**Not a result, and never marked.** Sixteen runs on GitHub (run 52302930234) with a brake on the flat flows. Drag is per unit of time, slope length over ion speed.

| Drag | From a strong start | From a faint start |
|---|---|---|
| 0.0003 | Calm to the end (time 1500), but the flow is fading | Swirls |
| 0.001 | Calm at first, swirls creeping back by the end | Swirls |
| 0.003 | Swirls back in full by about 1000 | Swirls |
| 0.01 and 0.03 | Swirls back within a few hundred | Swirls |

**The calm state is not kept up by the plasma.** The flow coasts down at about the rate of the drag, and the swirls return once its strength falls from about 10 to about 3 (in units of temperature / charge x orbit / slope). So in a real machine something has to keep pushing the flow. One run on a wider box had books 0.4% out, so it is not relied on.

## 28 December 2026: step 5 re-test, how big are the swirls the plasma makes by itself?
**Stage 6, step 5 of 8, on four GitHub computers. Result: passed, 8 of 8. The answer on big orbits is "kills", for this kind of turbulence.**

- **Prediction:** S1 to S8 in PREDICTIONS.md, every mark and the answer rule the same as in the failed first run. The re-test was declared before it ran, but it was not blind: trials at almost these settings had been seen.
- **Settings:** our own solver, `experiment/swirls.py`, 877 computer-minutes. Saved in `runs/20261228-1126-github-swirls`, with time histories.
- **Evidence level:** 1, checked against exact theory and against itself.

| Test | Limit | Result | |
|---|---|---|---|
| S1 growth of single waves | 1% | Under 0.01% off | Pass |
| S2 books balance | 0.1% | 0.044% out at worst | Pass |
| S3 no temperature slope | Below 0.3 | 0.24 | Pass, not by much |
| S4 very short machine | Below 0.3 | 0.00 | Pass |
| S5 settled | 25% | 9%, 15% and 2% | Pass |
| S6 finer settings agree | Leak 25%, wavenumber 10% | At most 11% (bigger box) and 1.5% | Pass |
| S7 luck | 10% | 2.2% | Pass |
| S8 friction and swirl size | 20% | At most 2.2% | Pass |

**Answer.** Orbit over wavelength came out between 0.065 and 0.082 in every run that counts. "Kills" needed all of them below 0.114. So the swirls repeat every 12 to 15 orbit sizes, and by our own A1 result big orbits do not even halve the leak from swirls that big.

**Reported, not marked: the calm state.** Two strong starts, at tilts 0.08 and 0.11, built flat flows that shut the swirls down. The leak was 0.003, against 0.20 to 0.26. Almost nothing in this model drags on flat flows, so this may not survive in a real plasma. That is tested next.

**What this does not show.** One kind of turbulence, driven by the ion temperature slope, in a straight slab with even density. The real field shape, electron turbulence and other instabilities are not in it. The method also assumes orbits much smaller than the temperature slope, and in The dream they are only 4 to 11 times smaller.

## 28 December 2026: look-only trials for step 5
**Not a result, and never marked.** Three rounds on GitHub, to choose settings after step 5 failed.

- **Round 1** (run 52093061168): the leak runs away on a coarse grid and levels off on a finer one. The swirls make flat flows that hold them in check, and our grid smoothing was braking those flows. The brake is about five times weaker on the finer grid.
- **Round 2** (52112609559, then 52158763756): the first go hit GitHub's time limit and everything was lost. On the second, all 14 runs that worked levelled off, at tilts 0.05 to 0.15. Two strong starts broke down, because the start was too strong for the time step. It also ran about ten times too slowly, because each job used extra threads that fought each other. Fixed.
- **Round 3** (52199094342): see the table. Boxes 63, 94 and 126 orbits wide agree, and so do a finer grid, half the step and finer speeds.

| Tilt, box 94 wide | Leak | Orbit / wavelength |
|---|---|---|
| 0.05 | 0.22 | 0.093 |
| 0.08 | 0.24 | 0.082 |
| 0.11 | 0.20 | 0.073 |
| 0.15 | 0.11 | 0.063 |

**Surprise: there are two states.** Started from faint swirls, the plasma settles into turbulence. Started from strong ones (about three times the settled strength), it builds flat flows some 14 times stronger, which shut the swirls down. The leak was then about 50 times lower at all three tilts tried, and the flat flows had not faded by time 1000. **Caution:** nothing in this model drags on flat flows except a trace of smoothing. A real plasma does drag on them, so the calm state may not last there.

## 27 December 2026: how big are the swirls the plasma makes by itself?
**Stage 6, step 5 of 8, on four GitHub computers. Result: FAILED, 4 of 8. No answer yet.**

- **Prediction:** S1 to S8 in PREDICTIONS.md, locked and pushed before the run.
- **Settings:** our own solver, `experiment/swirls.py`, 161 computer-minutes. Saved in `runs/20261227-0745-github-swirls`.
- **Evidence level:** 0. Nothing here can be relied on beyond the single-wave checks.

| Test | Limit | Result | |
|---|---|---|---|
| S1 growth of single waves | 1% | Under 0.01% off | Pass |
| S2 books balance | 0.1% | 4.3% out at worst, in the bigger box | **Fail** |
| S3 no temperature slope | Below 0.3 | 0.13 | Pass |
| S4 very short machine | Below 0.3 | 0.00 | Pass |
| S5 settled | 25% | 49%, 38% and 2% | **Fail** |
| S6 finer settings agree | 25% and 10% | Leak up to 226% different, wavenumber 22% | **Fail** |
| S7 luck | 10% | 15% | **Fail** |
| S8 friction and swirl size | 20% | At most 8.8% | Pass |

**For the record, not an answer.** The swirls repeated every 8 to 12 orbit sizes.

**What went wrong.** The leak kept climbing to the end instead of levelling off. On the finer grid it levelled off early, at less than half the value, and stayed there. The likely cause is our set-up: energy moves to the finest scales, and the smoothing there was about 20 times weaker than the growth of the waves, so it piled up. The strongest swirls then outran the time step, which broke the books. The trials before the run stopped at time 400, too early to see the climb. We mistook a slow climb for settling.

**What happens next.** Trials with proper smoothing are running. If they settle, a re-test will be declared in PREDICTIONS.md with every mark unchanged.

**Side result, theory only: is The dream too short for these swirls?** Exact single-wave theory says none can grow once (2 pi x slope length / wavelength along the field) passes a limit that depends on electron over ion temperature:

| Electron / ion temperature | 0.33 | 0.5 | 1 | 2 |
|---|---|---|---|---|
| Limit | 0.089 | 0.122 | 0.192 | 0.273 |

The dream assumes equal temperatures, so its limit is 0.192. It is 1.24 m long, with a slope between 22 and 66 mm. If one whole wave has to fit in the machine it sits at 0.11 to 0.33. If half a wave can fit, 0.06 to 0.17. So **it is mostly on the wrong side**, and safe only with the gentlest slope and whole waves. Cooler electrons move the limit in our favour. This uses a straight field, so the real shape could move it either way.

## 27 December 2026: do cross-field waves and a growing instability come out right?
**Stage 6, step 4 of 8, on four GitHub computers. Result: passed, 6 of 6.**

- **Prediction:** G1 to G6 in PREDICTIONS.md, locked and pushed before the run.
- **Settings:** WarpX 26.12, 63 million simulated ions, 251 computer-minutes. Saved in `runs/20261227-0514-github-across`.
- **Evidence level:** 1, reproduces known physics.

| Test | Limit | Result | |
|---|---|---|---|
| G1 pitch of cross-field waves | 1% | 0.12% and 0.15% low | Pass |
| G2 anything unexplained | 8% | 4.2% and 5.6% | Pass |
| G3 growth rate and pitch of the instability | 4% each | 1.7% slow, 2.0% high | Pass |
| G4 control | Must shrink | Ends at 0.60 of its start, against 17.6 times bigger | Pass |
| G5 finer settings | 1% and 4% | At most 0.05% and 0.24% | Pass |
| G6 luck | 0.5% and 3% | 0.05% and 0.30% | Pass |

**Weak spot.** The growth rate is 1.7% slow and the pitch 2% high, and neither is luck, the grid or the step. We have not pinned it down. The likely cause is that other, fading waves are still mixed in when the measuring starts.

## 27 December 2026: can we trust the code that lets the plasma make its own fields?
**Stage 6, first step, on four GitHub computers. Result: passed, 5 of 5. One case only just.**

- **Prediction:** F1 to F5 in PREDICTIONS.md, locked and pushed before the run.
- **Settings:** WarpX 26.12, 118 million simulated ions, 258 computer-minutes. Saved in `runs/20261227-0157-github-fields`.
- **Evidence level:** 1, reproduces known physics.

| Test | Limit | Result | |
|---|---|---|---|
| F1 the ringing follows exact theory | 2% | 0.42%, 0.73% and **1.99%** off, with electrons 3, 5 and 10 times hotter | Pass, the last by a hair |
| F2 the right size | 2% | 0.11%, 0.49% and 1.16% low | Pass |
| F3 control, should not ring | 2% | 0.18% off | Pass |
| F4 finer settings | 2% | Moves 0.17%, 0.79% and 0.22% | Pass |
| F5 luck | 1% | 0.19% | Pass |

**About the 1.99%.** It is not luck, which is ten times smaller. On the finer grid the same case is 1.28% off, so most of it is the grid being too coarse. Another 0.4% is the bump not being infinitely small, measured beforehand. Runs with hot electrons should use the finer grid.

**What it means.** Step 3 of 8 is done: the plasma makes its own electric field, and the answer is right. Waves along the field only. No turbulence yet.

## 27 December 2026: how much of C-2U's electron heat went out of the ends?
**Reading, not a simulation. It weakens the electron verdict below, but does not overturn it.**

- TAE measured the heat each escaping electron and ion pair carried out along the open field at the ends, as a multiple of the electron temperature. The ideal is 5 to 6. **C-2U was about 30. Its successor C-2W got 6 to 8.** Source: Gota et al. 2021, full text.
- So C-2U lost electron heat out of its ends 4 to 5 times faster per particle than it needed to. Our A2 estimate blamed all of its loss on the core, so it was probably too harsh. **We still do not know the split**, because we found no published figure for how much of the total that was.
- C-2W passed 500 eV, 4 times hotter than the data we used. Its authors say the old temperature trend is being reworked with better accounting. We have not found the new version.
- **A2 stays as logged:** "kills, as an estimate", with this known lean. Changing it needs numbers, not hope.

## 26 December 2026: do big ion orbits average out turbulence? The re-test
**Phase 4, question A1, second run, on four GitHub computers. Result: passed, 8 of 8 checks. A1: supported, for made-up waves.**

- **Prediction:** the same W1 to W8 and A1 rule as the first run. The changes (a corrected theory sum and more ions) were declared before it ran. The first run failed 3 of 8 and stays in this log.
- **Settings:** 6.2 million simulated ions, new random numbers, 233 computer-minutes. Saved in `runs/20261226-2259-github-waves`.
- **Evidence level:** 1.

| Test | Limit | Result | |
|---|---|---|---|
| W1 weak waves of one size | 2%, under 1% left | 0.1%, 0.5%, 0.4% low, 0.00% left | Pass |
| W2 hot ions in mixed waves | 2% | Ions 0.1% low and 0.2% high. Heat 0.0% and 0.3% high | Pass |
| W3 steady waves | 2% | 1.03% | Pass |
| W4 against published simulations | One fifth | 0.85, 0.38, 0.21 against 0.85, 0.37, 0.20 | Pass |
| W5 finer settings | 5% | At most 1.6% | Pass |
| W6 the spread is steady | 10% | At most 6.1% | Pass |
| W7 no waves | A ten-thousandth | 3e-11 | Pass |
| W8 give or take from luck | 3% | At most 2.3% | Pass |

How much the heat leak falls when orbits grow from 0.1 to 10 wavelengths (10 supports, under 2 kills):

| Wave strength | Fall | |
|---|---|---|
| 0.3 | 85 times | |
| **1, the main case** | **57.6 times, give or take 1.1** | **Supports** |
| 3 | 29 times | |
| 18 | 9.8 times | Just under the mark: partial, as we predicted |

**What it means.** If the swirls are smaller than the orbits, the ions largely ignore them. In very strong turbulence the help is much weaker.

**The catch, and it is a big one.** The win needs waves about ten times smaller than an orbit. In The dream an ion's orbit is about 6 mm, so that means swirls well under a millimetre. We chose the waves. A real plasma chooses its own, and in most machines the ion-scale ones are bigger than the orbit, where our curve gives little help. That is question A3, and this run says nothing about it. Electrons are A2, below.

## 26 December 2026: do electrons leak the heat anyway?
**Stage 5, question A2. An estimate from published measurements, not a simulation. Result: electrons kill both designs at their present size, by the rule set beforehand. The range is very wide.**

- **Method and marks:** in PREDICTIONS.md, pushed before the code. Not blind: a rough hand sum came first and pointed the same way.
- **Code:** `web/src/research/electrons.ts`, checked in `web/test/electrons.test.ts`.
- **Evidence level:** 0. It rests on stretching measurements far past where they were taken.

How many times too short the electrons hold their heat (under 1 means long enough):

| Way | The dream | Honest try |
|---|---|---|
| **M1** the measured trend | **7.1 times short** | **2.7 times short** |
| **M2** a fixed multiple of the minimum | **11.5 times short** | **26 times short** |
| S1 size only | 152,000 | 7,200 |
| S2 20 times the minimum | 0.36, long enough | 0.81, just long enough |
| S3 trend and field squared | 0.02, long enough | 0.04, long enough |
| **Verdict by M1 and M2** | **Kills, as an estimate** | **Kills, as an estimate, M1 only just** |

**What it means.** If electrons in our machine behave like those in C-2U, The dream cannot hold its heat. It would have to be 2.3 times wider by M1 or 2.8 by M2, a plasma 30 to 37 cm across instead of 13, at the same field, heat and density.

**Reasons to doubt it, both ways.**
- C-2U lost electron heat 640 times faster than the minimum by our sum. A published model fit said about 20 times. Much of C-2U's loss was probably out of the ends, which our sum blames on the core. If 20 is right, The dream passes.
- C-2U ran at 0.1 T. We found no measurement of what a 5 T field does. If it helps as much as theory allows, electrons stop being the problem.
- M1 stretches a trend 250 times past its hottest point.

**Next.** The one number that decides this is how much of C-2U's electron loss was through the core and how much out of the ends. The wider version is worth testing as a new design, written down first.

## 26 December 2026: do big ion orbits average out turbulence? First run
**Phase 4, question A1, on four GitHub computers. Result: failed, 5 of 8 checks. By the rules set beforehand, A1 has no answer yet.**

- **Prediction:** W1 to W8 in PREDICTIONS.md, locked and pushed before the run.
- **Settings:** 1.8 million simulated ions, 64 random waves each, 123 computer-minutes. Saved in `runs/20261226-1345-github-waves`.
- **Evidence level:** 0.

| Test | Limit | Result | |
|---|---|---|---|
| W1 weak waves of one size | 2%, under 1% left | 0.3% high, 0.6% low, 0.2% high, 0.00% left | Pass |
| W2 hot ions in mixed waves | 2% | Ions 0.7% and 1.0% high. Heat 0.9% and **8.8% high** | **Fail** |
| W3 steady waves | 2% | 0.98% | Pass |
| W4 against published simulations | One fifth | 0.85, 0.37, 0.21 against 0.85, 0.37, 0.20 | Pass |
| W5 finer settings | 5% | At most 2.8% | Pass |
| W6 the spread is steady | 10% | **11.4%** at strength 18, orbit 0.1 | **Fail** |
| W7 no waves | A ten-thousandth | 3e-11 | Pass |
| W8 give or take from luck | 3% | **3.8%** at strength 18, no orbit | **Fail** |

**Why it failed.**
- **W2 was mostly our theory sum, not the simulator.** The exact answer for heat was added up too coarsely, and read 6.2% low at orbit 5. A separate calculation showed it. Against the right number the simulator is 2.01% high, give or take 1.45%. That is still over the mark, by a hair, and too noisy to say more.
- **W6 and W8 were too few ions.** Strength 18 got 12,000 ions a point where the others got 40,000. At W6's worst point, the three separate batches put luck alone at about 7%. One point at strength 0.3 was also over W8's mark, at 3.2%.

**For the record, not an answer.** The heat leak fell 60 times at strength 1, 84 times at 0.3, 28 times at 3 and 9.3 times at 18.

**Next.** A re-test with the sum fixed and more ions, declared in PREDICTIONS.md. No mark moves.

## 26 December 2026: does the size of the ion groups matter?
**A closer look at test T6, on four GitHub computers. Result: passed, 3 of 3.**

- **Prediction:** R1 to R3 in PREDICTIONS.md, locked and pushed before the run.
- **Settings:** 1.5 billion simulated ions, new random seed, x = 5, groups of 512 and 1,024. 213 computer-minutes. Saved in `runs/20261226-1311-github-group`.
- **Evidence level:** 1, reproduces known physics.

| Test | Limit | Result | |
|---|---|---|---|
| R1 doubling the group | Under 0.5% | Moves 0.01%, give or take 0.14% | Pass |
| R2 both against the exact answer | Within 1% | 0.23% low and 0.23% low | Pass |
| R3 give or take from luck | Under 0.2% | 0.14% | Pass |

**What it means.** The 0.99% in T6 was mostly luck. Group size does not matter at this level. T6 keeps its original result in the log: this was one separate check, not a second go.

**What went wrong on the way.** The first launch (run 51944937627) had a bug and was cancelled before it gave any result. It was fixed and launched again with the same marks.

## 26 December 2026: the tight tests of the real model
**Phase 2, much stricter marks, on four GitHub computers. Result: passed, 9 of 9.**

- **Prediction:** T1 to T9 in PREDICTIONS.md, locked and pushed before the run.
- **Settings:** 643 million simulated ions in all, 117 computer-minutes on 4-core machines. Saved in `runs/20261226-1152-github-tight`.
- **Evidence level:** 1, reproduces known physics.

| Test | Limit | Result | |
|---|---|---|---|
| T1 one ion circles correctly | 0.05% | 0.031% and 0.021% | Pass |
| T2 energy and momentum kept | 1e-12, 0.05%, 3.8 to 4.2 times | 4e-14, 0.017%, 3.97 times | Pass |
| T3 leak at x = 5, 10, 20, 40 | 1% each | 0.50% low, 0.01% high, 0.39% low, 0.38% low | Pass |
| T4 average of the four | 0.5% | 0.32% low | Pass |
| T5 a second method | 2% | 1.04% low, give or take 1.06% | Pass |
| T6 half the step, double the group | 1% each | Moves 0.37% and 0.99% | Pass, the second only just |
| T7 collisions off | One millionth | Zero | Pass |
| T8 the exact answer is right | 1e-6, 0.01% | 7e-10, 0.0002% | Pass |
| T9 give or take from luck | 0.3% | 0.22% | Pass |

**What it means.** The leak from ions bumping into each other is right to about half a percent. The first re-test's 4.9% gap at x = 5 is explained: it was the textbook formula, the short watch time, the steps and the groups. It does not test turbulence, electrons or fields the plasma makes itself.

**Weak spots.**
- Doubling the group moved the answer 0.99% against a limit of 1%. We expected about 0.1%. The give or take on that comparison is about 0.35%, so luck may explain it, but it is worth a closer look.
- The answers sit slightly low, by 0.3% on average. That was predicted, 0.2 to 0.4%, and comes from the steps and groups not being infinitely fine.
- Method 2 is the noisier check. It agrees within its own give or take.

**What went wrong on the way.** The simulations finished on GitHub, but the marking step there crashed because a library was missing. We downloaded the four result files and marked them on Claude's computer. The marking code and the marks were the ones locked before the run.

## 26 December 2026: the re-test, with time steps 4 times finer
**Phase 2, second run, on GitHub's computer. Result: passed, 6 of 6. It was a narrow pass.**

- **Prediction:** P3b in PREDICTIONS.md, declared before the run. P1, P2, P4, P5 and P6 ran again too.
- **Settings:** 6.3 million simulated ions in all, new random seeds, 102 minutes. Saved on the `cloud-results` branch in `runs/20261226-0807-github-collisions`.
- **Evidence level:** 1, reproduces known physics.

| Test | First run | Re-test | |
|---|---|---|---|
| P1 one ion circles correctly | 0.03% out | 0.03% out | Pass |
| P2 energy and momentum kept | 4e-14 and 0.09% | 4e-14 and 0.07% | Pass |
| P3b leakage at x = 5 | 5.3% low | 4.9% low, give or take 0.8% | Pass, only just |
| P3b leakage at x = 10 | 2.6% low | 1.7% low | Pass |
| P3b leakage at x = 20 | 1.7% low | 0.8% low | Pass |
| P3b leakage at x = 40 | 1.8% low | 0.3% low | Pass |
| P4 a second method agrees | 3.6% low | 2.7% low, give or take 1.4% | Pass |
| P5 finer settings agree | Moves 2.2% | Moves 1.5% | Pass |
| P6 no leak with collisions off | 0.00% | 0.00% | Pass |

**What it means.** The simulator reproduces the known heat leak from ions bumping into each other. It says nothing about turbulence yet, which is the real question.

**Weak spots.**
- At x = 5 the pass is inside the random scatter. Another run with other seeds could land just over 5%.
- We predicted time steps were most of the miss. That fits at x = 20 and 40. At x = 5 finer steps hardly helped, so something else is likely there, in the simulator or in the theory formula. Not explained yet.
- The re-test was chosen after seeing the first result, so it counts for less than passing first time.

## 26 December 2026: does our simulator leak heat the way known physics says?
**Phase 2, first run, on GitHub's computer. Result: not passed. 5 of 6 tests passed.**

- **Prediction:** all of P1 to P6 in PREDICTIONS.md.
- **Settings:** 6.3 million simulated ions in all, 5 random seeds for each main test, 48 minutes on 4 cores. Saved on the `cloud-results` branch in `runs/20261226-0704-github-collisions`.
- **Evidence level:** 0, because it did not pass everything.

| Test | Result | |
|---|---|---|
| P1 one ion circles correctly | 0.03% out | Pass |
| P2 energy and momentum kept | 4e-14 and 0.09% | Pass |
| P3 leakage matches theory | 5.3% low at x = 5, 2.6% low at 10, 1.7% at 20, 1.8% at 40. The limit was 5% | **Fail** |
| P4 a second method agrees | 3.6% low, give or take 1.2% | Pass |
| P5 finer settings agree | Moves at most 2.2% | Pass |
| P6 no leak with collisions off | 0.00% | Pass |

x is how many radians an ion circles between collisions.

**What it means.** Both methods land close to theory, and slightly low. Finer time steps bring the answer up, so time-step error is the likely cause. That is not proven at x = 5.

**What we knew beforehand.** After the predictions were locked and before this run, we tried coarser steps. They came out 4 to 11% low, so we made the steps finer. No physics number was adjusted.

**Next:** test P3b, declared in PREDICTIONS.md before running.

## 26 December 2026: the leakage target in the spec is too easy
**A calculation, not a simulation. Level 0.**

The spec's reference machine must hold its heat for 2.6 s. It worked out the allowed leakage as if the plasma were a long cylinder. A field-reversed plasma is different: its hottest part is a ring partway out, so heat has a shorter way to go.

| | Leakage allowed (m²/s) |
|---|---|
| Spec, treated as a cylinder | 2.9e-4 |
| Field-reversed shape (Hill's vortex) | 7.8e-5 |
| Leak from ions just bumping into each other | 2.9e-4 |

So the reference machine leaks about 3.8 times too fast **with no turbulence at all**. Counting only the ions' share of the leak against all of the plasma's stored heat, it is about 1.25 times too fast. Either way it needs to be larger or have a stronger field than the spec assumed. Very roughly, up to twice the radius.

- **Checked by:** the same code gives the textbook answer for a cylinder within 1%, and doubling the grid changes nothing that matters.
- **Assumes:** leakage is the same everywhere, and the shape is a simple textbook one. The reference also has a pressure too low for this kind of plasma to exist.
- **What it changes:** beating turbulence is not enough at that size. Later phases should start from a larger design.

## 26 December 2026: ions coasting in a calm plasma
**Level 0. A look, not a test.** 100,000 ions, no collisions and no turbulence, in the reference machine. 36% were still inside at the end. The rest started on paths that lead out, because ion orbits are large compared with this plasma. The real density would settle to suit the orbits, which this does not model.

## Note, 29 December 2026: what the control room's "Most realistic" button uses
Not a result. `web/src/physics/best.ts` puts our tested numbers into the control room: live ions, bump leakage (tight tests), swirl leak at the three tested tilts and the 5.16 times cut with a push and drag (run `20261229-0107-github-push`), the exact limit where swirls stop, and electrons as the kinder of M1 and M2. The swirl numbers come from a straight slab with half a wave along the machine, and are often stretched past the tilts and orbit sizes tested; the screen says so. Tipping over is shown from Belova's published fit and is not counted in the power sums. It can rule a design out and never says one works.
