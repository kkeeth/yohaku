// Tests for the router contract: docs/contracts/router.md.
// Every test is named after the clause it checks.

import { afterEach, describe, expect, test, vi } from 'vitest'
import { ContractError } from './contract'
import {
  createRouteTable,
  matchRoute,
  type Match,
  type RouteTable,
} from './router'

const PATTERNS = [
  '/',
  '/about',
  '/users/new',
  '/users/[id]',
  '/users/[id]/posts/[postId]',
] as const

const table = createRouteTable(PATTERNS)

/** Every pathname in the contract's test table that matches a route. */
const MATCHING_PATHNAMES = [
  '/',
  '/about',
  '/users/new',
  '/users/42',
  '/users/42/posts/7',
  '/users/a%20b',
  '/users/a%2Fb',
  '/users/%2500',
] as const

const NON_MATCHING_PATHNAMES = [
  '/missing',
  '/users',
  '/users/1/posts',
  '/About',
  '/users/%E0%A4%A',
  '/about/',
  '/users/42/',
  '/users/a%00b',
] as const

const ALL_PATHNAMES = [...MATCHING_PATHNAMES, ...NON_MATCHING_PATHNAMES]

function patternOf(result: Match | null): string | null {
  return result === null ? null : result.route.pattern
}

function segmentsOf(path: string): string[] {
  return path === '/' ? [] : path.slice(1).split('/')
}

function isParameter(segment: string): boolean {
  return segment.startsWith('[') && segment.endsWith(']')
}

function permutations<T>(items: readonly T[]): T[][] {
  if (items.length <= 1) return [[...items]]
  return items.flatMap((item, index) =>
    permutations([...items.slice(0, index), ...items.slice(index + 1)]).map(
      (rest) => [item, ...rest],
    ),
  )
}

function expectContractError(clause: string, call: () => unknown): void {
  let thrown: unknown
  try {
    call()
  } catch (error) {
    thrown = error
  }
  expect(thrown).toBeInstanceOf(ContractError)
  expect((thrown as ContractError).module).toBe('router')
  expect((thrown as ContractError).clause).toBe(clause)
}

function expectViolation(clause: string, patterns: readonly string[]): void {
  expectContractError(clause, () => createRouteTable(patterns))
}

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('createRouteTable', () => {
  describe('preconditions', () => {
    test('P1: a pattern that does not start with "/" is rejected', () => {
      expectViolation('P1', ['about'])
    })

    test('P2: a pattern that ends with "/" is rejected', () => {
      expectViolation('P2', ['/about/'])
    })

    test('P2: the root pattern "/" is accepted', () => {
      expect(() => createRouteTable(['/'])).not.toThrow()
    })

    test('P3: a pattern with an empty segment is rejected', () => {
      expectViolation('P3', ['/users//posts'])
    })

    test('P4: an unclosed bracket is rejected', () => {
      expectViolation('P4', ['/users/[id'])
    })

    test('P4: a bracket around part of a segment is rejected', () => {
      expectViolation('P4', ['/users/user-[id]'])
    })

    test('P5: a parameter name that is not an identifier is rejected', () => {
      expectViolation('P5', ['/users/[1d]'])
    })

    test('P5: the catch-all syntax is rejected', () => {
      expectViolation('P5', ['/docs/[...rest]'])
    })

    test('P6: a parameter name used twice in a pattern is rejected', () => {
      expectViolation('P6', ['/[id]/posts/[id]'])
    })

    test('P7: two patterns with the same shape are rejected', () => {
      expectViolation('P7', ['/users/[id]', '/users/[name]'])
    })

    test('P7: the same pattern twice is rejected', () => {
      expectViolation('P7', ['/about', '/about'])
    })

    test.each([
      ['a null character', '/a\u0000b'],
      ['a line break', '/a\nb'],
      ['U+009F', '/a\u009fb'],
      ['one at the end', '/a\n'],
      ['one in a parameter name', '/[a\tb]'],
    ])('P11: a pattern with %s is rejected', (_name, pattern) => {
      expectViolation('P11', [pattern])
    })

    test('P11: a pattern with a space or a non-ASCII letter is accepted', () => {
      expect(() => createRouteTable(['/a b', '/café'])).not.toThrow()
    })

    test('P11: the error message names the character, which is invisible', () => {
      expect(() => createRouteTable(['/a\u0000b'])).toThrow('U+0000')
    })

    test('P1-P7, P11: the error message names the offending pattern', () => {
      expect(() => createRouteTable(['/', '/users/[1d]'])).toThrow(
        '/users/[1d]',
      )
    })

    // The contract says these checks also run in production. The code has
    // no development-only guard at all; the stub is here so that this test
    // fails if someone wraps the checks in one keyed on NODE_ENV.
    test('P1-P7, P11: violations are reported in production too', () => {
      vi.stubEnv('NODE_ENV', 'production')
      expectViolation('P1', ['about'])
    })
  })

  describe('postconditions', () => {
    test('Q1: the table has exactly one route per input pattern', () => {
      const result = createRouteTable(['/', '/about', '/users/[id]'])
      expect(result.routes).toHaveLength(3)
    })

    test('Q1: an empty list gives an empty table', () => {
      expect(createRouteTable([]).routes).toHaveLength(0)
    })

    test('Q2: each route keeps the pattern it came from', () => {
      const patterns = ['/', '/about', '/users/[id]']
      const result = createRouteTable(patterns)
      expect(result.routes.map((route) => route.pattern).sort()).toEqual(
        [...patterns].sort(),
      )
    })
  })
})

describe('matchRoute', () => {
  describe('preconditions', () => {
    // `pnpm typecheck` checks the first half of this clause: if the compiler
    // accepted the literal, `@ts-expect-error` would itself be an error.
    test('P8: an object literal is rejected, by tsc and at run time', () => {
      // @ts-expect-error P8: only createRouteTable can make a RouteTable.
      expectContractError('P8', () => matchRoute({ routes: [] }, '/'))
    })

    test.each<[string, unknown]>([
      ['an unchecked table', { routes: [{ pattern: 'about' }] }],
      ['a spread copy', { ...table }],
      ['a table read back from JSON', JSON.parse(JSON.stringify(table))],
      ['an object with the same prototype', Object.create(Object.getPrototypeOf(table))],
      ['null', null],
      ['undefined', undefined],
      ['a string', '/about'],
    ])('P8: %s cast to RouteTable is rejected', (_name, value) => {
      expectContractError('P8', () => matchRoute(value as RouteTable, '/about'))
    })

    test('P8: the patterns that were checked are the ones in the table', () => {
      class Shifty extends Array<string> {
        override *[Symbol.iterator](): ArrayIterator<string> {
          yield '/checked'
        }
      }
      const made = createRouteTable(Shifty.of('unchecked'))
      expect(made.routes).toEqual([{ pattern: '/checked' }])
    })

    // Not something to use: this keeps the validation in the constructor
    // (decision 0016). In createRouteTable alone, this would get past it.
    test('P8: the constructor of a table cannot make an unchecked one', () => {
      const Table = table.constructor as new (patterns: string[]) => RouteTable
      expectContractError('P1', () => new Table(['about']))
    })

    test('P8: the error message says what was received', () => {
      expect(() => matchRoute(null as unknown as RouteTable, '/')).toThrow(
        'router P8: table was not made by createRouteTable (received null)',
      )
    })

    test('P9: a pathname that does not start with "/" is rejected', () => {
      expectContractError('P9', () => matchRoute(table, 'about'))
    })

    test('P10: a pathname with a query string is rejected', () => {
      expectContractError('P10', () => matchRoute(table, '/users/42?tab=1'))
    })

    test('P10: a pathname with a fragment is rejected', () => {
      expectContractError('P10', () => matchRoute(table, '/about#team'))
    })

    test('P9, P10: the error message names the pathname', () => {
      expect(() => matchRoute(table, '/users/42?tab=1')).toThrow(
        '/users/42?tab=1',
      )
    })

    // Same reasoning as the production test above.
    test('P8-P10: violations are reported in production too', () => {
      vi.stubEnv('NODE_ENV', 'production')
      expectContractError('P8', () =>
        matchRoute({ ...table } as unknown as RouteTable, '/about'),
      )
      expectContractError('P9', () => matchRoute(table, 'about'))
      expectContractError('P10', () => matchRoute(table, '/about#team'))
    })
  })

  describe('postconditions', () => {
    test.each(['/missing', '/users', '/users/1/posts', '/About'])(
      'Q3: %s matches no route, so the result is null',
      (pathname) => {
        expect(matchRoute(table, pathname)).toBeNull()
      },
    )

    test.each(MATCHING_PATHNAMES)(
      'Q3: %s matches a route, so the result is not null',
      (pathname) => {
        expect(matchRoute(table, pathname)).not.toBeNull()
      },
    )

    test('Q4: "/" gives the route "/" with no params', () => {
      expect(matchRoute(table, '/')).toEqual({
        route: { pattern: '/' },
        params: {},
      })
    })

    test('Q4: "/about" gives the route "/about" with no params', () => {
      expect(matchRoute(table, '/about')).toEqual({
        route: { pattern: '/about' },
        params: {},
      })
    })

    test('Q4: the returned route is one of the table\'s routes', () => {
      for (const pathname of MATCHING_PATHNAMES) {
        const result = matchRoute(table, pathname)
        expect(table.routes).toContain(result?.route)
      }
    })

    test('Q4: a static segment is compared after decoding', () => {
      const cafe = createRouteTable(['/café'])
      expect(patternOf(matchRoute(cafe, '/caf%C3%A9'))).toBe('/café')
    })

    test('Q5: params has exactly the parameter names of the pattern', () => {
      for (const pathname of MATCHING_PATHNAMES) {
        const result = matchRoute(table, pathname)
        const names = segmentsOf(result!.route.pattern)
          .filter(isParameter)
          .map((segment) => segment.slice(1, -1))
        expect(Object.keys(result!.params).sort()).toEqual(names.sort())
      }
    })

    test('Q6: a parameter takes the segment in its position', () => {
      expect(matchRoute(table, '/users/42')).toEqual({
        route: { pattern: '/users/[id]' },
        params: { id: '42' },
      })
    })

    test('Q6: several parameters each take their own segment', () => {
      expect(matchRoute(table, '/users/42/posts/7')).toEqual({
        route: { pattern: '/users/[id]/posts/[postId]' },
        params: { id: '42', postId: '7' },
      })
    })

    test('Q6: a parameter value is decoded', () => {
      expect(matchRoute(table, '/users/a%20b')?.params).toEqual({ id: 'a b' })
    })

    test('Q6: an encoded slash stays inside its segment', () => {
      expect(matchRoute(table, '/users/a%2Fb')).toEqual({
        route: { pattern: '/users/[id]' },
        params: { id: 'a/b' },
      })
    })

    test.each(MATCHING_PATHNAMES)(
      'Q7: substituting params into the pattern gives back %s, decoded',
      (pathname) => {
        const result = matchRoute(table, pathname)!
        const substituted = segmentsOf(result.route.pattern).map((segment) =>
          isParameter(segment) ? result.params[segment.slice(1, -1)] : segment,
        )
        expect(substituted).toEqual(
          segmentsOf(pathname).map(decodeURIComponent),
        )
      },
    )

    test('Q8: a static segment beats a parameter', () => {
      expect(patternOf(matchRoute(table, '/users/new'))).toBe('/users/new')
    })

    test('Q8: the first differing position decides', () => {
      const crossed = createRouteTable(['/[x]/b', '/a/[y]'])
      expect(matchRoute(crossed, '/a/b')).toEqual({
        route: { pattern: '/a/[y]' },
        params: { y: 'b' },
      })
    })

    test('Q9: a pathname that cannot be decoded gives null', () => {
      expect(matchRoute(table, '/users/%E0%A4%A')).toBeNull()
    })

    test.each([
      ['a null character', '/users/a%00b'],
      ['a line break', '/users/a%0D%0Ab'],
      ['a tab', '/users/%09'],
      ['U+001F, the last of the first range', '/users/%1F'],
      ['U+007F, the first of the second range', '/users/%7F'],
      ['U+0085, a line break outside ASCII', '/users/%C2%85'],
      ['U+009F, the last of the second range', '/users/%C2%9F'],
      ['a control character that is not encoded', '/users/a\nb'],
      ['one in the last of several parameters', '/users/42/posts/%00'],
    ])('Q11: %s gives null', (_name, pathname) => {
      expect(matchRoute(table, pathname)).toBeNull()
    })

    test.each([
      ['/users/%20', ' '],
      ['/users/~', '~'],
      ['/users/%C2%A0', '\u00a0'],
      ['/users/%2500', '%00'],
    ])('Q11: %s has no control character, so it matches', (pathname, id) => {
      expect(matchRoute(table, pathname)?.params).toEqual({ id })
    })

    test.each(['/about/', '/users/42/'])(
      'Q10: %s ends with a slash, so the result is null',
      (pathname) => {
        expect(matchRoute(table, pathname)).toBeNull()
      },
    )
  })

  describe('invariants', () => {
    test.each(ALL_PATHNAMES)('I1: two calls with %s give equal results', (pathname) => {
      expect(matchRoute(table, pathname)).toEqual(matchRoute(table, pathname))
    })

    test('I2: the result does not depend on the order of the patterns', () => {
      const expected = ALL_PATHNAMES.map((pathname) =>
        matchRoute(table, pathname),
      )
      for (const shuffled of permutations(PATTERNS)) {
        const shuffledTable = createRouteTable(shuffled)
        const actual = ALL_PATHNAMES.map((pathname) =>
          matchRoute(shuffledTable, pathname),
        )
        expect(actual).toEqual(expected)
      }
    })

    test('I2: the order does not decide between two crossed patterns', () => {
      const reversed = createRouteTable(['/a/[y]', '/[x]/b'])
      expect(patternOf(matchRoute(reversed, '/a/b'))).toBe('/a/[y]')
    })

    test('I3: matching does not modify the table', () => {
      const fresh = createRouteTable(PATTERNS)
      const before: unknown = JSON.parse(JSON.stringify(fresh))
      for (const pathname of ALL_PATHNAMES) matchRoute(fresh, pathname)
      expect(fresh).toEqual(before)
    })

    test('I4: matching does no I/O and reads no clock or random source', () => {
      const fetchSpy = vi.fn()
      vi.stubGlobal('fetch', fetchSpy)
      const now = vi.spyOn(Date, 'now')
      const random = vi.spyOn(Math, 'random')
      for (const pathname of ALL_PATHNAMES) matchRoute(table, pathname)
      expect(fetchSpy).not.toHaveBeenCalled()
      expect(now).not.toHaveBeenCalled()
      expect(random).not.toHaveBeenCalled()
    })
  })
})
