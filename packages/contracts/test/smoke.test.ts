import { expect, it } from 'vitest';
import { CONTRACTS_READY } from '../src';

it('exports the package entry', () => expect(CONTRACTS_READY).toBe(true));
