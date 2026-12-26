// The range of every control. Shared by the desk and by the part that suggests the next shot.
export const LIMITS: Record<'B' | 'radius' | 'heat' | 'turbulence' | 'length' | 'beta' | 'T0' | 'zeff', [number, number, boolean]> = { // min, max, log scale
  B: [0.5, 20, false], radius: [0.02, 1, true], heat: [100, 50e6, true], turbulence: [0, 2, false], length: [0.2, 10, true], beta: [0.05, 1, false], T0: [0.1, 60, true], zeff: [1, 4, false] }
export type Knob = keyof typeof LIMITS
export const toDial = (k: Knob, v: number) => { const [a, b, l] = LIMITS[k]; return Math.min(1, Math.max(0, l ? Math.log(v / a) / Math.log(b / a) : (v - a) / (b - a))) }
export const fromDial = (k: Knob, f: number) => { const [a, b, l] = LIMITS[k]; f = Math.min(1, Math.max(0, f)); return l ? a * (b / a) ** f : a + (b - a) * f }
