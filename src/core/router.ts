// Implements docs/contracts/router.md. Clause identifiers (P1, Q8, …) in the
// comments refer to that contract.

import { ContractError } from './contract'

export interface Route {
  readonly pattern: string
}

export interface Match {
  readonly route: Route
  readonly params: Readonly<Record<string, string>>
}

const IDENTIFIER = /^[\p{ID_Start}$_][\p{ID_Continue}$\u200c\u200d]*$/u

const CONTROL_CHARACTER = /\p{Cc}/u

/** The pieces between the slashes. `/` has none. */
function segmentsOf(path: string): string[] {
  return path === '/' ? [] : path.slice(1).split('/')
}

function isParameter(segment: string): boolean {
  return segment.startsWith('[') && segment.endsWith(']')
}

function parameterName(segment: string): string {
  return segment.slice(1, -1)
}

/** Checks P1–P6 and P11 for one pattern and returns its shape. */
function validate(pattern: string): string {
  const fail = (clause: string, reason: string): never => {
    throw new ContractError('router', clause, `pattern "${pattern}" ${reason}`)
  }

  // First, so that a line break in a parameter name is not reported as P5.
  const control = CONTROL_CHARACTER.exec(pattern)
  if (control !== null) {
    const code = control[0].charCodeAt(0).toString(16).toUpperCase()
    fail('P11', `contains the control character U+${code.padStart(4, '0')}`)
  }

  if (!pattern.startsWith('/')) fail('P1', 'must start with "/"')
  if (pattern !== '/' && pattern.endsWith('/')) fail('P2', 'must not end with "/"')

  const segments = segmentsOf(pattern)
  if (segments.includes('')) fail('P3', 'contains an empty segment')

  const names = new Set<string>()
  for (const segment of segments) {
    const inner = isParameter(segment) ? parameterName(segment) : segment
    if (inner.includes('[') || inner.includes(']')) {
      fail('P4', 'has a bracket that is not a pair around a whole segment')
    }
    if (!isParameter(segment)) continue
    if (!IDENTIFIER.test(inner)) {
      fail('P5', `has a parameter name that is not an identifier: "${inner}"`)
    }
    if (names.has(inner)) fail('P6', `uses the parameter name "${inner}" twice`)
    names.add(inner)
  }

  return '/' + segments.map((s) => (isParameter(s) ? '[]' : s)).join('/')
}

/**
 * Made only by `createRouteTable`. The private field cannot be added from
 * outside, so it tells a genuine table from any other object (P8). The
 * validation is in the constructor because `table.constructor` is reachable:
 * no instance exists that has not passed P1–P7 and P11. See decision 0016.
 */
class RouteTable {
  readonly #checked = true
  readonly routes: readonly Route[]

  constructor(input: readonly string[]) {
    // One snapshot, so that what is checked is what ends up in the table.
    const patterns = [...input]
    const patternByShape = new Map<string, string>()
    for (const pattern of patterns) {
      const shape = validate(pattern)
      const other = patternByShape.get(shape)
      if (other !== undefined) {
        throw new ContractError(
          'router',
          'P7',
          `pattern "${pattern}" has the same shape as "${other}"`,
        )
      }
      patternByShape.set(shape, pattern)
    }

    this.routes = Object.freeze(
      patterns.map((pattern) => Object.freeze({ pattern })),
    )
    Object.freeze(this)
  }

  static isGenuine(value: unknown): boolean {
    return typeof value === 'object' && value !== null && #checked in value
  }
}

export type { RouteTable }

export function createRouteTable(patterns: readonly string[]): RouteTable {
  return new RouteTable(patterns)
}

function decodeSegments(pathname: string): string[] | null {
  try {
    // Split first, decode second: an encoded slash stays inside its segment.
    return segmentsOf(pathname).map(decodeURIComponent)
  } catch {
    return null
  }
}

interface Candidate {
  readonly match: Match
  /** One character per segment: `0` for static, `1` for a parameter. */
  readonly specificity: string
}

function tryRoute(route: Route, decoded: readonly string[]): Candidate | null {
  const segments = segmentsOf(route.pattern)
  if (segments.length !== decoded.length) return null

  const params: [string, string][] = []
  let specificity = ''
  for (const [index, segment] of segments.entries()) {
    const value = decoded[index] as string
    if (isParameter(segment)) {
      if (value === '') return null
      params.push([parameterName(segment), value])
      specificity += '1'
    } else {
      if (segment !== value) return null
      specificity += '0'
    }
  }

  // Object.fromEntries defines own properties, so a parameter called
  // `__proto__` cannot change the prototype of `params`.
  return { match: { route, params: Object.fromEntries(params) }, specificity }
}

export function matchRoute(table: RouteTable, pathname: string): Match | null {
  // P8, P9 and P10 are checked in production too; see the contract for why.
  if (!RouteTable.isGenuine(table)) {
    const received = table === null ? 'null' : typeof table
    throw new ContractError(
      'router',
      'P8',
      `table was not made by createRouteTable (received ${received})`,
    )
  }
  if (!pathname.startsWith('/')) {
    throw new ContractError(
      'router',
      'P9',
      `pathname "${pathname}" must start with "/"`,
    )
  }
  if (pathname.includes('?') || pathname.includes('#')) {
    throw new ContractError(
      'router',
      'P10',
      `pathname "${pathname}" must not contain "?" or "#"`,
    )
  }

  const decoded = decodeSegments(pathname)
  if (decoded === null) return null // Q9
  if (decoded.some((s) => CONTROL_CHARACTER.test(s))) return null // Q11

  let best: Candidate | null = null
  for (const route of table.routes) {
    const candidate = tryRoute(route, decoded)
    if (candidate === null) continue
    // Q8: all candidates have the same length, so comparing the strings finds
    // the leftmost position where one is static and the other a parameter.
    if (best === null || candidate.specificity < best.specificity) {
      best = candidate
    }
  }
  return best === null ? null : best.match
}
