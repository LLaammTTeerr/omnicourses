import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { seedLabel } from './catalog.js';
import { CATALOG_DECISIONS, CURRICULUM_SEEDS } from './index.js';

const LOADED_SEED_SHA256: Readonly<Record<string, string>> = {
  'APCS 2024': '5a1789853caf263b5080b452faddfeda9882a03fc702dd0942c268b9d577ecc2',
  'APCS 2025': '68c5e3ca5df283ce0d3f242deac8843b2eb2c03b75e796bdf380c33ec3519caa',
  'APCS 2026': 'bf91a9951079173ba17f9ad813cfddc3c53331449be7f20e7165658c91ee02bd',
  'CNTT-TCTA-MMT 2025': '626800777570c4fcafaf1be1d2e45d79dec1261e9b87ef28d875a01be21a76d1',
  'CNTT-TCTA-HTTT 2025': 'e794f3265e5017522e8bc18a8678cd47f25cef9a6cd2ef2d160898f54e43ddbc',
  'CNTT-TCTA-KTPM 2025': '6b25f70ceebe471eaeaea18536a7fd048fdcca74c0d561c7eb6e706814178aaf',
  'CNTT-TCTA-KHMT 2025': 'a2bff2f3040a5ea2bfa498f503deca4e27cb94f570186636c0f081d3b2a846d0',
  'CNTT-TCTA-CNTTHUC 2025': 'f58b2a4d1740e487b08b28a0b23d69b71af855b4687f56de80440d09ffa35777',
  'CNTT-TCTA-TGMT 2025': '059908c15e0903bc44858e7114ca9059b97615e85104e1ffa312074ddb793c67',
  'CNTT-TCTA-ATTT 2025': '677a2c084c4e12b3bbd45af200bd2e7454c6f15cbb9d568fed465808f92c08d5',
  'CNTT-TCTA-KHDL 2025': '546701bde7eadf662062bb6bc77ed1cc2c7226dea20e9fa34858bddb2f2f91be',
  'CNTT-TCTA-CNTTIN 2025': '65d76936a385d6167696a60a072cd9a5e59a398aaabd9f3f7f8a06c7ff995efb',
  'catalog decisions': '88d13f4aeec03f3c698ecabf4ab7e5497fec392f5eb463f76969155329aa3003',
};

const WHAT_TO_DO = 'a database may hold this already: add a migration or enter it in F12, then update the pin. If the cohort is new or no stored value changed, only update the pin';

const seeds: [string, unknown][] = [...CURRICULUM_SEEDS.map((seed): [string, unknown] => [seedLabel(seed), seed]), ['catalog decisions', CATALOG_DECISIONS]];
const sha256Of = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex');

describe('curriculum seeds', () => {
  it.each(seeds)('%s is the data that was pinned, since db:seed never changes what is loaded', (label, seed) => {
    expect(sha256Of(seed), `${label}: ${WHAT_TO_DO}`).toBe(LOADED_SEED_SHA256[label]);
  });

  it('pins no seed that is gone', () => {
    const labels = seeds.map(([label]) => label);
    expect(Object.keys(LOADED_SEED_SHA256).filter((label) => !labels.includes(label))).toEqual([]);
  });
});
