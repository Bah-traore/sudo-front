/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { evaluateExpression, ExpressionError, parseExpression, resolveSceneVariables } from './expression'

interface ExpressionVector {
  expression: string
  variables: Record<string, number | boolean>
  expected: number | boolean
  tolerance?: number
}

const vectors = JSON.parse(readFileSync(new URL('./expressions.vectors.json', import.meta.url), 'utf8')) as { vectors: ExpressionVector[] }

describe('parseur d’expressions portable', () => {
  it.each(vectors.vectors)('$expression', ({ expression, variables, expected, tolerance }) => {
    const actual = evaluateExpression(expression, variables)
    if (typeof expected === 'number' && typeof actual === 'number') {
      expect(Math.abs(actual - expected)).toBeLessThanOrEqual(tolerance ?? 0)
    } else {
      expect(actual).toBe(expected)
    }
  })

  it('rejette le code, les propriétés et les appels inconnus', () => {
    for (const value of ['eval(1)', 'window.location', 'x; alert(1)', 'foo(2)']) {
      expect(() => parseExpression(value)).toThrow(ExpressionError)
    }
  })

  it('rejette division par zéro et racines hors domaine', () => {
    expect(() => evaluateExpression('1 / 0')).toThrow('Division par zéro')
    expect(() => evaluateExpression('sqrt(-1)')).toThrow('racine carrée')
  })

  it('résout les dépendances et refuse les références inconnues ou les cycles', () => {
    expect(resolveSceneVariables({ double: 'curseur * 2', hauteur: 'double + 3' }, { curseur: 4 })).toEqual({ curseur: 4, double: 8, hauteur: 11 })
    expect(() => resolveSceneVariables({ a: 'b + 1' })).toThrow('Référence inconnue')
    expect(() => resolveSceneVariables({ a: 'b + 1', b: 'a + 1' })).toThrow('Cycle entre les variables')
  })
})
