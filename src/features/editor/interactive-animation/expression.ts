export type ExpressionValue = number | boolean

export type ExpressionNode =
  | { type: 'number'; value: number }
  | { type: 'variable'; name: string }
  | { type: 'unary'; operator: '+' | '-'; value: ExpressionNode }
  | { type: 'binary'; operator: '+' | '-' | '*' | '/' | '^' | '<' | '<=' | '>' | '>=' | '==' | '!='; left: ExpressionNode; right: ExpressionNode }
  | { type: 'call'; name: 'si' | 'sin' | 'cos' | 'tan' | 'sqrt' | 'abs' | 'min' | 'max' | 'arrondi' | 'borner'; args: ExpressionNode[] }

export class ExpressionError extends Error {
  readonly position: number
  readonly subject?: string

  constructor(message: string, position = 0, subject?: string) {
    super(message)
    this.name = 'ExpressionError'
    this.position = position
    this.subject = subject
  }
}

type Token = { kind: 'number' | 'identifier' | 'operator' | 'eof'; value: string; position: number }

const MAX_EXPRESSION_LENGTH = 120
const MAX_AST_NODES = 100
const MAX_NESTING = 24
const expressionFunctions = new Set(['si', 'sin', 'cos', 'tan', 'sqrt', 'abs', 'min', 'max', 'arrondi', 'borner'])
export const reservedExpressionNames = expressionFunctions

function tokenize(source: string): Token[] {
  if (typeof source !== 'string' || source.length === 0 || source.length > MAX_EXPRESSION_LENGTH) {
    throw new ExpressionError(`Une expression doit contenir entre 1 et ${MAX_EXPRESSION_LENGTH} caractères.`)
  }

  const tokens: Token[] = []
  let position = 0
  while (position < source.length) {
    const char = source[position]
    if (/\s/.test(char)) { position += 1; continue }

    const remaining = source.slice(position)
    const numberMatch = remaining.match(/^(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?/)
    if (numberMatch) {
      const value = Number(numberMatch[0])
      if (!Number.isFinite(value)) throw new ExpressionError('Le nombre doit être fini.', position)
      tokens.push({ kind: 'number', value: numberMatch[0], position })
      position += numberMatch[0].length
      continue
    }

    const identifierMatch = remaining.match(/^[A-Za-z_][A-Za-z0-9_]*/)
    if (identifierMatch) {
      tokens.push({ kind: 'identifier', value: identifierMatch[0], position })
      position += identifierMatch[0].length
      continue
    }

    const twoCharacterOperator = remaining.match(/^(?:<=|>=|==|!=)/)?.[0]
    if (twoCharacterOperator) {
      tokens.push({ kind: 'operator', value: twoCharacterOperator, position })
      position += twoCharacterOperator.length
      continue
    }
    if ('+-*/^<>() ,'.includes(char)) {
      if (char !== ' ') tokens.push({ kind: 'operator', value: char, position })
      position += 1
      continue
    }
    throw new ExpressionError(`Caractère non autorisé « ${char} ».`, position)
  }
  tokens.push({ kind: 'eof', value: '', position: source.length })
  return tokens
}

class Parser {
  private index = 0
  private nodes = 0
  private nesting = 0
  private readonly tokens: Token[]

  constructor(tokens: Token[]) { this.tokens = tokens }

  parse(): ExpressionNode {
    const expression = this.parseComparison()
    if (this.current().kind !== 'eof') throw new ExpressionError('Élément inattendu après l’expression.', this.current().position)
    return expression
  }

  private current() { return this.tokens[this.index] }

  private take(value?: string) {
    const token = this.current()
    if (value !== undefined && token.value !== value) return null
    this.index += 1
    return token
  }

  private node<T extends ExpressionNode>(value: T): T {
    this.nodes += 1
    if (this.nodes > MAX_AST_NODES) throw new ExpressionError('L’expression contient trop d’éléments.', this.current().position)
    return value
  }

  private enter<T>(parse: () => T): T {
    this.nesting += 1
    if (this.nesting > MAX_NESTING) throw new ExpressionError('L’expression est trop imbriquée.', this.current().position)
    try { return parse() } finally { this.nesting -= 1 }
  }

  private parseComparison(): ExpressionNode {
    let left = this.parseAdditive()
    const operators = new Set(['<', '<=', '>', '>=', '==', '!='])
    if (operators.has(this.current().value)) {
      const operator = this.take()!.value as '<' | '<=' | '>' | '>=' | '==' | '!='
      left = this.node({ type: 'binary', operator, left, right: this.parseAdditive() })
      if (operators.has(this.current().value)) throw new ExpressionError('Les comparaisons en chaîne ne sont pas autorisées.', this.current().position)
    }
    return left
  }

  private parseAdditive(): ExpressionNode {
    let left = this.parseMultiplicative()
    while (this.current().value === '+' || this.current().value === '-') {
      const operator = this.take()!.value as '+' | '-'
      left = this.node({ type: 'binary', operator, left, right: this.parseMultiplicative() })
    }
    return left
  }

  private parseMultiplicative(): ExpressionNode {
    let left = this.parseUnary()
    while (this.current().value === '*' || this.current().value === '/') {
      const operator = this.take()!.value as '*' | '/'
      left = this.node({ type: 'binary', operator, left, right: this.parseUnary() })
    }
    return left
  }

  private parseUnary(): ExpressionNode {
    if (this.current().value === '+' || this.current().value === '-') {
      const operator = this.take()!.value as '+' | '-'
      return this.node({ type: 'unary', operator, value: this.enter(() => this.parseUnary()) })
    }
    return this.parsePower()
  }

  private parsePower(): ExpressionNode {
    const left = this.parsePrimary()
    if (this.take('^')) return this.node({ type: 'binary', operator: '^', left, right: this.enter(() => this.parseUnary()) })
    return left
  }

  private parsePrimary(): ExpressionNode {
    const token = this.current()
    if (token.kind === 'number') {
      this.take()
      return this.node({ type: 'number', value: Number(token.value) })
    }
    if (token.kind === 'identifier') {
      this.take()
      if (!this.take('(')) return this.node({ type: 'variable', name: token.value })
      if (!expressionFunctions.has(token.value)) throw new ExpressionError(`Fonction « ${token.value} » interdite.`, token.position)
      const args: ExpressionNode[] = []
      if (!this.take(')')) {
        do { args.push(this.enter(() => this.parseComparison())) } while (this.take(','))
        if (!this.take(')')) throw new ExpressionError('Parenthèse fermante attendue.', this.current().position)
      }
      this.validateArity(token.value, args.length, token.position)
      return this.node({ type: 'call', name: token.value as Extract<ExpressionNode, { type: 'call' }>['name'], args })
    }
    if (this.take('(')) {
      const expression = this.enter(() => this.parseComparison())
      if (!this.take(')')) throw new ExpressionError('Parenthèse fermante attendue.', this.current().position)
      return expression
    }
    throw new ExpressionError('Nombre, variable ou parenthèse attendu.', token.position)
  }

  private validateArity(name: string, count: number, position: number) {
    const valid = name === 'si' || name === 'borner' ? count === 3
      : name === 'min' || name === 'max' ? count >= 2 && count <= 8
        : name === 'arrondi' ? count === 1 || count === 2
          : count === 1
    if (!valid) throw new ExpressionError(`Nombre d’arguments invalide pour « ${name} ».`, position)
  }
}

export function parseExpression(source: string): ExpressionNode {
  return new Parser(tokenize(source)).parse()
}

export function collectExpressionReferences(node: ExpressionNode, references = new Set<string>()): Set<string> {
  if (node.type === 'variable') references.add(node.name)
  else if (node.type === 'unary') collectExpressionReferences(node.value, references)
  else if (node.type === 'binary') {
    collectExpressionReferences(node.left, references)
    collectExpressionReferences(node.right, references)
  } else if (node.type === 'call') node.args.forEach((argument) => collectExpressionReferences(argument, references))
  return references
}

function asNumber(value: ExpressionValue, position: number): number {
  if (typeof value !== 'number') throw new ExpressionError('Une valeur numérique est requise.', position)
  return value
}

function asCondition(value: ExpressionValue): boolean {
  return typeof value === 'boolean' ? value : value !== 0
}

function finiteResult(value: number, position: number): number {
  if (!Number.isFinite(value)) throw new ExpressionError('Le calcul ne produit pas un nombre fini.', position)
  return Object.is(value, -0) ? 0 : value
}

export function roundSceneNumber(value: number, decimals: number): number {
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > 6) throw new ExpressionError('Le nombre de décimales doit être compris entre 0 et 6.')
  const scale = 10 ** decimals
  const rounded = Math.sign(value) * Math.floor(Math.abs(value) * scale + 0.5) / scale
  return finiteResult(rounded, 0)
}

function evaluateNode(node: ExpressionNode, values: Record<string, ExpressionValue>, depth = 0): ExpressionValue {
  if (depth > MAX_NESTING) throw new ExpressionError('Évaluation trop imbriquée.')
  if (node.type === 'number') return node.value
  if (node.type === 'variable') {
    if (!Object.hasOwn(values, node.name)) throw new ExpressionError(`Référence inconnue « ${node.name} ».`)
    return values[node.name]
  }
  if (node.type === 'unary') {
    const value = asNumber(evaluateNode(node.value, values, depth + 1), 0)
    return finiteResult(node.operator === '-' ? -value : value, 0)
  }
  if (node.type === 'binary') {
    const left = evaluateNode(node.left, values, depth + 1)
    const right = evaluateNode(node.right, values, depth + 1)
    if (node.operator === '==') return left === right
    if (node.operator === '!=') return left !== right
    const a = asNumber(left, 0), b = asNumber(right, 0)
    switch (node.operator) {
      case '+': return finiteResult(a + b, 0)
      case '-': return finiteResult(a - b, 0)
      case '*': return finiteResult(a * b, 0)
      case '/': if (b === 0) throw new ExpressionError('Division par zéro.'); return finiteResult(a / b, 0)
      case '^': return finiteResult(a ** b, 0)
      case '<': return a < b
      case '<=': return a <= b
      case '>': return a > b
      case '>=': return a >= b
    }
  }

  if (node.name === 'si') {
    const condition = evaluateNode(node.args[0], values, depth + 1)
    return evaluateNode(node.args[asCondition(condition) ? 1 : 2], values, depth + 1)
  }
  const args = node.args.map((argument) => asNumber(evaluateNode(argument, values, depth + 1), 0))
  switch (node.name) {
    case 'sin': return finiteResult(Math.sin(args[0]), 0)
    case 'cos': return finiteResult(Math.cos(args[0]), 0)
    case 'tan': return finiteResult(Math.tan(args[0]), 0)
    case 'sqrt': if (args[0] < 0) throw new ExpressionError('La racine carrée exige une valeur positive ou nulle.'); return Math.sqrt(args[0])
    case 'abs': return Math.abs(args[0])
    case 'min': return Math.min(...args)
    case 'max': return Math.max(...args)
    case 'arrondi': return roundSceneNumber(args[0], args[1] ?? 0)
    case 'borner':
      if (args[1] > args[2]) throw new ExpressionError('Les bornes de « borner » sont inversées.')
      return Math.max(args[1], Math.min(args[2], args[0]))
  }
}

export function evaluateExpression(expression: string | ExpressionNode, values: Record<string, ExpressionValue> = {}): ExpressionValue {
  const ast = typeof expression === 'string' ? parseExpression(expression) : expression
  return evaluateNode(ast, values)
}

export function resolveSceneVariables(
  expressions: Record<string, string>,
  controls: Record<string, ExpressionValue> = {},
): Record<string, ExpressionValue> {
  const names = Object.keys(expressions)
  const known = new Set([...names, ...Object.keys(controls)])
  const parsed = new Map<string, ExpressionNode>()
  for (const name of names) {
    if (reservedExpressionNames.has(name)) throw new ExpressionError(`« ${name} » est réservé à une fonction.`)
    parsed.set(name, parseExpression(expressions[name]))
  }

  const dependencies = new Map<string, string[]>()
  for (const name of names) {
    const references = [...collectExpressionReferences(parsed.get(name)!)]
    const unknown = references.find((reference) => !known.has(reference))
    if (unknown) throw new ExpressionError(`Référence inconnue « ${unknown} » dans la variable « ${name} ».`, 0, name)
    dependencies.set(name, references.filter((reference) => parsed.has(reference)))
  }

  const resolved: Record<string, ExpressionValue> = { ...controls }
  const visiting = new Set<string>()
  const complete = new Set<string>()
  function visit(name: string, trail: string[]) {
    if (complete.has(name)) return
    if (visiting.has(name)) throw new ExpressionError(`Cycle entre les variables : ${[...trail, name].join(' → ')}.`, 0, name)
    visiting.add(name)
    for (const dependency of dependencies.get(name) || []) visit(dependency, [...trail, name])
    resolved[name] = evaluateNode(parsed.get(name)!, resolved)
    visiting.delete(name)
    complete.add(name)
  }
  names.forEach((name) => visit(name, []))
  return resolved
}

export function validateExpressionReferences(expression: string, allowedNames: ReadonlySet<string>): string[] {
  const unknown = [...collectExpressionReferences(parseExpression(expression))].filter((name) => !allowedNames.has(name))
  return unknown
}
