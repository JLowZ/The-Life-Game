import { dayCategoryPool, pickVaried, recentMemorySize, rememberIndex } from './messages';

/** Generador pseudoaleatorio con semilla (solo para las pruebas). */
function seeded(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return state / 2147483648;
  };
}

describe('mensajes variados sin repetir (R-39)', () => {
  it('nunca elige un índice reciente', () => {
    expect(pickVaried(10, [0, 1, 2, 3, 4], 0)).toBe(5);
    expect(pickVaried(10, [0, 1, 2, 3, 4], 0.999)).toBe(9);
  });

  it('en una racha larga, ningún mensaje se repite dentro de la memoria (la mitad de la lista)', () => {
    const random = seeded(42);
    const length = 10;
    let recent: number[] = [];
    const shown: number[] = [];
    for (let i = 0; i < 200; i += 1) {
      const index = pickVaried(length, recent, random());
      expect(recent).not.toContain(index);
      shown.push(index);
      recent = rememberIndex(recent, index, length);
    }
    expect(new Set(shown).size).toBe(length); // con el tiempo salen todos
  });

  it('con dos mensajes alterna; con uno siempre ese; con ninguno -1', () => {
    expect(recentMemorySize(2)).toBe(1);
    expect(pickVaried(2, [0], 0)).toBe(1);
    expect(pickVaried(2, [1], 0.9)).toBe(0);
    expect(pickVaried(1, [0], 0.5)).toBe(0);
    expect(pickVaried(0, [], 0.5)).toBe(-1);
  });

  it('el resultado siempre está en el rango, aunque random sea casi 1', () => {
    for (const random of [0, 0.25, 0.5, 0.9999999]) {
      const index = pickVaried(7, [], random);
      expect(index).toBeGreaterThanOrEqual(0);
      expect(index).toBeLessThan(7);
    }
  });
});

describe('categoría del mensaje de apertura (RN-MSG-02)', () => {
  it('sale de los hábitos de hoy; si no hay, de las metas; si no, la general', () => {
    expect(dayCategoryPool(['STUDY', 'READING', 'STUDY'], ['ART'])).toEqual(['READING', 'STUDY']);
    expect(dayCategoryPool([], ['ART'])).toEqual(['ART']);
    expect(dayCategoryPool([], [])).toEqual(['PERSONAL_DEVELOPMENT']);
  });
});
