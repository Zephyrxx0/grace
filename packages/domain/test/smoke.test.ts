import { expect, it } from 'vitest';
import { DOMAIN_READY } from '../src';

it('exports the package entry', () => expect(DOMAIN_READY).toBe(true));
