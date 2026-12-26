// Real-world records the control room compares against, each with its source. Checked by hand on the date below.
export interface RealRecord { id: 'frc' | 'any'; label: string; seconds: number; holder: string; when: string; note: string; url: string }
export const CHECKED = '26 Dec 2026'
export const RECORDS: RealRecord[] = [
  { id: 'frc', label: 'Longest steady field-reversed plasma', seconds: 0.04, holder: 'C-2W "Norman", TAE Technologies', when: '2024', note: 'Peer reviewed, Nuclear Fusion. Same kind of machine as this one.', url: 'https://doi.org/10.1088/1741-4326/ad4536' },
  { id: 'any', label: 'Longest plasma in any machine', seconds: 19835, holder: 'HH70, Energy Singularity', when: '11 Dec 2026', note: 'Company claim, not yet peer reviewed. Previous: TRIAM-1M, 18,974 s, 2003.', url: 'https://singularityhub.com/2026/12/21/chinese-fusion-startup-breaks-23-year-old-record-for-longest-plasma-run/' },
]
/** Shown for context. A laser shot and a held plasma cannot be compared directly, so this one is never "broken" here. */
export const GAIN = { label: 'Most fusion energy per unit put in', value: 'Q 4.13', holder: 'National Ignition Facility', when: '7 Apr 2025', note: 'Laser energy on target only. No machine has yet made net electricity.', url: 'https://lasers.llnl.gov/science/achieving-fusion-ignition' }
