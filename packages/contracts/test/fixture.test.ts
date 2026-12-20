import { describe, expect, it } from 'vitest';
import { DISTANCES, NEEDS, PERSONAS, POINTS, SHELTERS, SKUS, STOCK } from '../src';

const unique = (xs: readonly (string | number)[]) => new Set(xs).size === xs.length;

describe('fixture integrity', () => {
  it('has unique ids and orders', () => {
    expect(unique(POINTS.map((p) => p.id))).toBe(true);
    expect(unique(POINTS.map((p) => p.order))).toBe(true);
    expect(unique(SHELTERS.map((s) => s.id))).toBe(true);
    expect(unique(SHELTERS.map((s) => s.order))).toBe(true);
    expect(unique(NEEDS.map((n) => n.needId))).toBe(true);
    expect(unique(PERSONAS.map((p) => p.personaId))).toBe(true);
  });

  it('has a complete point x shelter distance matrix of positive numbers', () => {
    for (const p of POINTS) {
      for (const s of SHELTERS) {
        expect(DISTANCES[p.id]?.[s.id]).toBeGreaterThan(0);
      }
    }
  });

  it('has one stock row per point x sku', () => {
    expect(STOCK).toHaveLength(POINTS.length * SKUS.length);
    for (const p of POINTS) {
      for (const sku of SKUS) {
        expect(STOCK.filter((r) => r.pointId === p.id && r.sku === sku)).toHaveLength(1);
      }
    }
  });

  it('has needs that reference existing shelters and skus', () => {
    const shelterIds = new Set(SHELTERS.map((s) => s.id));
    for (const n of NEEDS) {
      expect(shelterIds.has(n.shelterId)).toBe(true);
      expect(SKUS).toContain(n.sku);
    }
  });

  it('uses non-negative integer quantities and conserves stock', () => {
    for (const r of STOCK) {
      const buckets = [r.available, r.reserved, r.inTransit, r.delivered, r.lost, r.receivedTotal];
      expect(buckets.every((q) => Number.isInteger(q) && q >= 0)).toBe(true);
      expect(r.receivedTotal).toBe(r.available + r.reserved + r.inTransit + r.delivered + r.lost);
    }
    for (const n of NEEDS) {
      expect([n.requested, n.delivered, n.committed].every((q) => Number.isInteger(q) && q >= 0)).toBe(true);
    }
  });

  it('has exactly six personas, shelter operators bound to shelters', () => {
    expect(PERSONAS).toHaveLength(6);
    const shelterIds = new Set(SHELTERS.map((s) => s.id));
    for (const p of PERSONAS) {
      if (p.role === 'SHELTER') expect(shelterIds.has(p.shelterId ?? '')).toBe(true);
      else expect(p.shelterId).toBeNull();
    }
  });
});
