import { describe, expect, it } from 'vitest';
import {
  DEFAULT_CATALOG,
  NO_SUBSTRATE_ID,
  cloneCatalog,
  createBlankDesign,
  getSubstrate,
  hasSubstrateBed,
} from '../data/catalog';
import {
  calculateQuote,
  clampPlacement,
  describeAquascape,
  formatLitres,
  formatMoney,
  formatPriceShort,
  roundMoney,
  tankFootprintArea,
  tankLitres,
  quoteByCategory,
} from './pricing';

function catalog() {
  return cloneCatalog(DEFAULT_CATALOG);
}

describe('pricing basics', () => {
  it('calculates litres and footprint area from centimetres', () => {
    expect(tankLitres(60, 30, 35)).toBe(63);
    expect(tankLitres(30, 30, 30)).toBe(27);
    expect(tankLitres(120, 45, 50)).toBe(270);
    expect(tankFootprintArea(60, 30)).toBeCloseTo(0.18, 10);
    expect(tankFootprintArea(120, 45)).toBeCloseTo(0.54, 10);
  });

  it('rounds money to cents without floating point noise', () => {
    expect(roundMoney(1.005)).toBe(1.01);
    expect(roundMoney(0.18 * 120)).toBe(21.6);
    expect(roundMoney(199.19999999999996)).toBe(199.2);
    expect(roundMoney(Number.NaN)).toBe(0);
  });

  it('formats litres as whole numbers when possible', () => {
    expect(formatLitres(63)).toBe('63 L');
    expect(formatLitres(27.25)).toBe('27.3 L');
    expect(formatLitres(12)).toBe('12 L');
  });

  it('formats money with an editable currency symbol', () => {
    expect(formatMoney(1234.5, 'S$')).toBe('S$1,234.50');
    expect(formatMoney(0, 'S$')).toBe('S$0.00');
    expect(formatMoney(12, 'US$')).toBe('US$12.00');
    expect(formatPriceShort(68, 'S$')).toBe('S$68');
    expect(formatPriceShort(4.5, 'S$')).toBe('S$4.50');
  });

  it('clamps placement inside the glass with a 2 cm margin', () => {
    const design = createBlankDesign();
    expect(clampPlacement(design, 0, 0)).toEqual({ x: 0, z: 0 });
    expect(clampPlacement(design, 100, -100)).toEqual({ x: 28, z: -13 });
    expect(clampPlacement(design, -100, 100)).toEqual({ x: -28, z: 13 });
  });
});

describe('quote calculation', () => {
  it('prices a blank 60 cm tank with every default option and delivery', () => {
    const design = createBlankDesign();
    const quote = calculateQuote(design, catalog());
    const byCategory = quoteByCategory(quote);

    // Tank: 48 + 63 L × 2.40 = 199.20
    // Cabinet: 60 cm × 5.50 = 330.00; light 68; rimless 0; midnight 0
    expect(byCategory.tank).toBe(199.2 + 330 + 68);
    // Substrate: 0.18 m² × 120 = 21.60
    expect(byCategory.substrate).toBe(21.6);
    expect(byCategory.hardscape).toBe(0);
    expect(byCategory.plants).toBe(0);
    expect(byCategory.decor).toBe(0);
    expect(byCategory.livestock).toBe(0);
    expect(byCategory.fees).toBe(45);
    expect(quote.total).toBe(663.8);
    expect(quote.litres).toBe(63);
    expect(quote.areaM2).toBe(0.18);
    expect(quote.itemCount).toBe(0);
    expect(quote.liveCount).toBe(0);
  });

  it('shows the tank dimensions, volume and substrate area method in the lines', () => {
    const quote = calculateQuote(createBlankDesign(), catalog());
    const lines = quote.groups.flatMap((group) => group.lines);
    expect(lines.find((line) => line.id === 'tank')).toMatchObject({
      label: '60 cm Classic glass tank',
      detail: '60 × 30 × 35 cm · 63 L',
      amount: 199.2,
    });
    expect(lines.find((line) => line.id === 'tank-support')).toMatchObject({
      label: 'Cabinet',
      detail: '60 cm × S$5.50/cm',
      amount: 330,
    });
    expect(lines.find((line) => line.id === 'substrate')).toMatchObject({
      label: 'Aqua Soil substrate',
      detail: '0.18 m² × S$120.00/m² · 4 cm bed',
      amount: 21.6,
    });
  });

  it('prices a custom tank from its volume and clamps nothing silently', () => {
    const design = createBlankDesign();
    design.tank = {
      length: 75,
      width: 40,
      height: 40,
      glassId: 'blackSilicone',
      supportId: 'stand',
      lightingId: 'pro',
      backgroundId: 'frost',
    };
    const quote = calculateQuote(design, catalog());
    const byCategory = quoteByCategory(quote);
    // Volume: 75 × 40 × 40 / 1000 = 120 L → 48 + 288 = 336
    // Stand: 75 × 2.2 = 165; glass 18; light 128; background 18
    const tank = 336 + 165 + 18 + 128 + 18;
    expect(quote.litres).toBe(120);
    expect(byCategory.tank).toBe(tank);
    // Area: 0.75 × 0.40 = 0.30 m²; 0.30 × 120 = 36
    expect(byCategory.substrate).toBe(36);
    expect(quote.groups[0].lines[0].label).toBe('Custom glass tank');
    expect(quote.total).toBe(tank + 36 + 45);
  });

  it('changes the tank price when dimensions change', () => {
    const design = createBlankDesign();
    const base = calculateQuote(design, catalog()).total;
    design.tank.length = 90;
    design.tank.width = 40;
    design.tank.height = 45;
    const bigger = calculateQuote(design, catalog());
    expect(bigger.litres).toBe(162);
    expect(bigger.total).toBeGreaterThan(base);
    expect(bigger.groups[0].lines[0].label).toBe('90 cm Panorama glass tank');
  });

  it('prices substrate by area for each substrate option', () => {
    const design = createBlankDesign();
    design.tank.length = 120;
    design.tank.width = 45;
    design.tank.height = 50;
    design.substrate.substrateId = 'gravel';
    const quote = calculateQuote(design, catalog());
    // 1.20 × 0.45 = 0.54 m²; 0.54 × 70 = 37.80
    expect(quote.areaM2).toBe(0.54);
    expect(quoteByCategory(quote).substrate).toBe(37.8);
  });

  it('aggregates duplicate placed items and includes every category', () => {
    const design = createBlankDesign();
    design.items = [
      { id: 'a', catalogId: 'seiryu-stone', x: -10, z: 0, rotation: 0, scale: 1 },
      { id: 'b', catalogId: 'seiryu-stone', x: 10, z: 0, rotation: 45, scale: 1 },
      { id: 'c', catalogId: 'dragon-stone', x: 0, z: 0, rotation: 0, scale: 1 },
      { id: 'd', catalogId: 'rotala-green', x: -20, z: -5, rotation: 0, scale: 1 },
      { id: 'e', catalogId: 'rotala-green', x: -15, z: -5, rotation: 20, scale: 0.8 },
      { id: 'f', catalogId: 'rotala-green', x: -10, z: -5, rotation: 40, scale: 1.2 },
      { id: 'g', catalogId: 'ceramic-amphora', x: 5, z: 5, rotation: 0, scale: 1 },
      { id: 'h', catalogId: 'does-not-exist', x: 0, z: 0, rotation: 0, scale: 1 },
      // Livestock ids are never priced as placed items.
      { id: 'i', catalogId: 'neon-tetra', x: 0, z: 0, rotation: 0, scale: 1 },
    ];
    const quote = calculateQuote(design, catalog());
    const byCategory = quoteByCategory(quote);
    expect(byCategory.hardscape).toBe(2 * 24 + 28); // 76
    expect(byCategory.plants).toBe(3 * 18); // 54
    expect(byCategory.decor).toBe(32);
    expect(quote.itemCount).toBe(7);
    const hardscapeLines = quote.groups.find((group) => group.key === 'hardscape')?.lines ?? [];
    expect(hardscapeLines.find((line) => line.id === 'item-seiryu-stone')).toMatchObject({
      label: 'Seiryu Stone × 2',
      detail: '2 × S$24.00 each',
      amount: 48,
    });
    expect(hardscapeLines.map((line) => line.id)).toEqual(['item-seiryu-stone', 'item-dragon-stone']);
    expect(quote.groups.flatMap((group) => group.lines).some((line) => line.id.includes('does-not-exist'))).toBe(false);
  });

  it('prices fish and clean-up crew per creature and skips zero counts', () => {
    const design = createBlankDesign();
    design.fish = { 'neon-tetra': 8, 'sunset-guppy': 2, 'silver-angelfish': 0 };
    design.crew = { 'cherry-shrimp': 5, 'nerite-snail': 1, otocinclus: 2 };
    const quote = calculateQuote(design, catalog());
    // 8 × 4.50 = 36; 2 × 6 = 12; 5 × 4 = 20; 1 × 4.50 = 4.50; 2 × 7.50 = 15
    expect(quoteByCategory(quote).livestock).toBe(36 + 12 + 20 + 4.5 + 15);
    expect(quote.liveCount).toBe(18);
    const lines = quote.groups.find((group) => group.key === 'livestock')?.lines ?? [];
    expect(lines).toHaveLength(5);
    expect(lines.find((line) => line.id === 'live-neon-tetra')).toMatchObject({ detail: '8 × S$4.50 each', amount: 36 });
    expect(lines.some((line) => line.id === 'live-silver-angelfish')).toBe(false);
  });

  it('includes labour and delivery only when toggled and priced', () => {
    const c = catalog();
    c.labourFee = 80;
    c.deliveryFee = 30;
    const design = createBlankDesign();
    const base = calculateQuote(design, c);
    expect(quoteByCategory(base).fees).toBe(30);

    design.includeDelivery = false;
    design.includeLabour = true;
    const labourOnly = calculateQuote(design, c);
    expect(quoteByCategory(labourOnly).fees).toBe(80);
    const feeLines = labourOnly.groups.find((group) => group.key === 'fees')?.lines ?? [];
    expect(feeLines.map((line) => line.id)).toEqual(['fee-labour']);

    // A zero fee is never shown, even when its toggle is on.
    c.labourFee = 0;
    design.includeDelivery = true;
    const deliveryOnly = calculateQuote(design, c);
    expect(deliveryOnly.groups.find((group) => group.key === 'fees')?.lines.map((line) => line.id)).toEqual([
      'fee-delivery',
    ]);
  });

  it('has no fees group when fees are off or zero', () => {
    const c = catalog();
    c.deliveryFee = 0;
    const design = createBlankDesign();
    const quote = calculateQuote(design, c);
    expect(quote.groups.some((group) => group.key === 'fees')).toBe(false);
    expect(quote.total).toBe(618.8);
  });

  it('updates every total when catalog prices change', () => {
    const design = createBlankDesign();
    design.items = [{ id: 'a', catalogId: 'seiryu-stone', x: 0, z: 0, rotation: 0, scale: 1 }];
    const c = catalog();
    const before = calculateQuote(design, c);
    c.tank.pricePerLitre = 3;
    c.glass = c.glass.map((option) => (option.id === 'rimless' ? { ...option, price: 25 } : option));
    c.supports = c.supports.map((option) => (option.id === 'cabinet' ? { ...option, pricePerCm: 6 } : option));
    c.substrates = c.substrates.map((option) =>
      option.id === 'soil' ? { ...option, pricePerM2: 150 } : option,
    );
    c.items = c.items.map((item) => (item.id === 'seiryu-stone' ? { ...item, price: 30 } : item));
    c.deliveryFee = 60;
    const after = calculateQuote(design, c);
    // Tank 48 + 63×3 = 237; cabinet 360; glass 25; light 68; substrate 27; stone 30; delivery 60
    expect(after.total).toBe(237 + 360 + 25 + 68 + 27 + 30 + 60);
    // Difference: tank +37.80, cabinet +30, glass +25, substrate +5.40, stone +6, delivery +15.
    expect(after.total - before.total).toBeCloseTo(119.2, 2);
  });

  it('keeps group sums and the grand total consistent to the cent', () => {
    const c = catalog();
    c.currency = 'RM';
    c.tank.pricePerLitre = 2.3333;
    c.substrates = c.substrates.map((option) => ({ ...option, pricePerM2: 99.99 }));
    const design = createBlankDesign();
    design.tank = {
      length: 47,
      width: 33,
      height: 29,
      glassId: 'blackSilicone',
      supportId: 'cabinet',
      lightingId: 'clip',
      backgroundId: 'ocean',
    };
    design.items = Array.from({ length: 7 }, (_, index) => ({
      id: `i${index}`,
      catalogId: 'monte-carlo',
      x: index,
      z: 0,
      rotation: 0,
      scale: 1,
    }));
    design.fish = { 'neon-tetra': 3 };
    c.labourFee = 0.1;
    c.deliveryFee = 0.2;
    design.includeLabour = true;
    design.includeDelivery = true;
    const quote = calculateQuote(design, c);
    const sumOfLines = roundMoney(
      quote.groups.flatMap((group) => group.lines).reduce((sum, line) => sum + line.amount, 0),
    );
    const sumOfGroups = roundMoney(quote.groups.reduce((sum, group) => sum + group.amount, 0));
    expect(quote.total).toBe(sumOfLines);
    expect(quote.total).toBe(sumOfGroups);
    expect(quote.total).toBe(quoteByCategory(quote).tank + quoteByCategory(quote).substrate + quoteByCategory(quote).hardscape + quoteByCategory(quote).plants + quoteByCategory(quote).decor + quoteByCategory(quote).livestock + quoteByCategory(quote).fees);
    for (const line of quote.groups.flatMap((group) => group.lines)) {
      expect(Number.isInteger(Math.round(line.amount * 100))).toBe(true);
    }
  });

  it('removes the substrate line and cost when the substrate is none', () => {
    const design = createBlankDesign();
    const full = calculateQuote(design, catalog());
    design.substrate.substrateId = NO_SUBSTRATE_ID;
    const bare = calculateQuote(design, catalog());
    expect(hasSubstrateBed(design)).toBe(false);
    expect(getSubstrate(catalog(), 'none').id).toBe(NO_SUBSTRATE_ID);
    expect(getSubstrate(catalog(), 'deleted-bed').id).toBe(NO_SUBSTRATE_ID);
    expect(quoteByCategory(bare).substrate).toBe(0);
    expect(bare.groups.some((group) => group.key === 'substrate')).toBe(false);
    expect(bare.total).toBeCloseTo(full.total - 21.6, 2);
    expect(describeAquascape(design, catalog()).join('\n')).toMatch(/no substrate|bare glass/i);
  });

  it('builds a readable scene description for the AI prompt', () => {
    const design = createBlankDesign();
    design.items = [
      { id: 'a', catalogId: 'spider-driftwood', x: -20, z: -8, rotation: 0, scale: 1 },
      { id: 'b', catalogId: 'rotala-green', x: 22, z: 8, rotation: 0, scale: 1 },
    ];
    design.fish = { 'neon-tetra': 6 };
    design.crew = { 'cherry-shrimp': 3 };
    const lines = describeAquascape(design, catalog());
    const text = lines.join('\n');
    expect(text).toContain('60 cm wide × 30 cm deep × 35 cm tall (63 L)');
    expect(text).toContain('Hardscape: Spider Driftwood ×1 (left-back)');
    expect(text).toContain('Plants: Rotala Green ×1 (right-front)');
    expect(text).toContain('Fish (visual only): 6 × Neon Tetra');
    expect(text).toContain('Clean-up crew (visual only): 3 × Red Cherry Shrimp');
  });
});
