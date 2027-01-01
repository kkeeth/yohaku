// Tests for the request-handling contract: docs/contracts/request-handling.md.
// Every test is named after the clause it checks.

import { afterEach, describe, expect, test, vi } from 'vitest'
import { ContractError } from '../core/contract'
import { createRouteTable, type Route, type RouteTable } from '../core/router'
import {
  createHandler,
  invalid,
  notFound,
  redirect,
  type HandlerOptions,
  type Hook,
  type HookEntry,
  type PageInput,
  type PageModule,
  type RenderInput,
} from './request-handling'
import source from './request-handling.ts?raw'

declare module './request-handling' {
  interface Context {
    user?: string
  }
}

const SITE = 'https://example.com'

const PATTERNS = [
  '/',
  '/about',
  '/login',
  '/admin/users',
  '/administrator',
  '/orders/[id]',
] as const

type Pattern = (typeof PATTERNS)[number]

const table = createRouteTable(PATTERNS)

/** What a page does when a test does not say otherwise. */
const DEFAULT_PAGES: Partial<Record<Pattern, Partial<PageModule>>> = {
  '/login': { action: () => ({ saved: true }) },
}

interface Setup extends Partial<Omit<HandlerOptions, 'render'>> {
  pages?: Partial<Record<Pattern, Partial<PageModule>>>
  render?: (input: RenderInput) => string | Promise<string>
}

/** A handler for the pages above, and a record of what it did. */
function setup({ pages, loadPage, render, reportError, ...rest }: Setup = {}) {
  /** The steps that started, in order. */
  const steps: string[] = []
  const rendered: RenderInput[] = []
  const reported: [unknown, Request][] = []

  const step =
    <Args extends unknown[], Result>(
      name: string,
      run: (...args: Args) => Result,
    ) =>
    (...args: Args): Result => {
      steps.push(name)
      return run(...args)
    }

  const handle = createHandler({
    table,
    ...rest,
    hooks: (rest.hooks ?? []).map(({ under, run }) => ({
      under,
      run: step('hook', run),
    })),
    loadPage: step(
      'loadPage',
      loadPage ??
        (async (route: Route) => {
          const pattern = route.pattern as Pattern
          const page = { ...DEFAULT_PAGES[pattern], ...pages?.[pattern] }
          return {
            component: pattern,
            loader: step('loader', page.loader ?? (() => undefined)),
            ...(page.action && { action: step('action', page.action) }),
          }
        }),
    ),
    render: step('render', async (input: RenderInput) => {
      rendered.push(input)
      return render ? render(input) : `<h1>${String(input.component)}</h1>`
    }),
    reportError: (error, request) => {
      reported.push([error, request])
      return reportError?.(error, request)
    },
  })

  return {
    steps,
    rendered,
    reported,
    /** Sends a request. A `POST` comes from this site unless stated. */
    send: (method: string, path: string, headers?: Record<string, string>) =>
      handle(
        new Request(SITE + path, {
          method,
          headers:
            headers ??
            (method === 'POST' ? { 'Sec-Fetch-Site': 'same-origin' } : {}),
        }),
      ),
    handle,
  }
}

/** Long enough for anything that was wrongly not waited for to run. */
const pause = () => new Promise<void>((resolve) => setTimeout(resolve, 5))

const letThrough: Hook = () => undefined

function guard(run: Hook, under = '/admin'): HookEntry {
  return { under, run }
}

function expectContractError(clause: string, call: () => unknown): void {
  let thrown: unknown
  try {
    call()
  } catch (error) {
    thrown = error
  }
  expectIsContractError(clause, thrown)
}

function expectIsContractError(clause: string, error: unknown): void {
  expect(error).toBeInstanceOf(ContractError)
  expect((error as ContractError).module).toBe('request handling')
  expect((error as ContractError).clause).toBe(clause)
}

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('createHandler: preconditions', () => {
  test('P1: a copy of a table is rejected', () => {
    const copy = { ...table } as unknown as RouteTable
    expectContractError('P1', () => setup({ table: copy }))
  })

  test.each(['admin', '/admin/', '/admin//users', '/[1d]', ''])(
    'P2: a hook under "%s" is rejected, since it is not a valid pattern',
    (under) => {
      expectContractError('P2', () =>
        setup({ hooks: [guard(letThrough, under)] }),
      )
    },
  )

  test.each(['/amdin', '/admin/users/new', '/[section]/users'])(
    'P3: a hook under "%s" is rejected, since it covers no route',
    (under) => {
      expectContractError('P3', () =>
        setup({ hooks: [guard(letThrough, under)] }),
      )
    },
  )

  test.each<[string, string, Setup]>([
    ['P2', 'admin', { hooks: [guard(letThrough, 'admin')] }],
    ['P3', '/amdin', { hooks: [guard(letThrough, '/amdin')] }],
    ['P4', 'example.com', { trustedOrigins: ['example.com'] }],
  ])('%s: the error message names the offending value', (_p, value, options) => {
    expect(() => setup(options)).toThrow(`"${value}"`)
  })

  test.each([
    'https://example.com/',
    'https://example.com/path',
    'example.com',
    'https://EXAMPLE.com',
    'https://example.com:443',
    '*',
    'null',
  ])('P4: "%s" is rejected as a trusted origin', (origin) => {
    expectContractError('P4', () => setup({ trustedOrigins: [origin] }))
  })

  test('P1-P4: valid options are accepted', () => {
    expect(() =>
      setup({
        hooks: ['/', '/admin', '/admin/users', '/orders/[other]'].map((under) =>
          guard(letThrough, under),
        ),
        trustedOrigins: ['https://pay.example.com', 'http://localhost:3000'],
      }),
    ).not.toThrow()
  })

  // The code has no development-only guard; the stub makes this test fail if
  // someone wraps the checks in one (decision 0015).
  test('P1-P4: violations are reported in production too', () => {
    vi.stubEnv('NODE_ENV', 'production')
    const copy = { ...table } as unknown as RouteTable
    expectContractError('P1', () => setup({ table: copy }))
    expectContractError('P2', () =>
      setup({ hooks: [guard(letThrough, 'admin')] }),
    )
    expectContractError('P3', () =>
      setup({ hooks: [guard(letThrough, '/amdin')] }),
    )
    expectContractError('P4', () => setup({ trustedOrigins: ['example.com'] }))
  })
})

describe('the handler: preconditions', () => {
  test.each([false, true, null, 'ok', {}])(
    'P5: a hook that returns %s is an error and stops the request',
    async (value) => {
      const { send, steps, reported } = setup({
        hooks: [guard((() => value) as unknown as Hook)],
      })
      expect((await send('GET', '/admin/users')).status).toBe(500)
      expect(steps).toEqual(['loadPage', 'hook'])
      expectIsContractError('P5', reported[0]?.[0])
    },
  )

  test('P6: an action that returns nothing is an error', async () => {
    const { send, steps, reported } = setup({
      pages: { '/login': { action: async () => {} } },
    })
    expect((await send('POST', '/login')).status).toBe(500)
    expect(steps).toEqual(['loadPage', 'action'])
    expectIsContractError('P6', reported[0]?.[0])
  })

  test.each(['hook', 'action', 'loader'] as const)(
    'P9: a Response with the status 0 from the %s is an error',
    async (stage) => {
      const fail = () => Response.error()
      const { send, steps, reported } = setup({
        hooks: [guard(stage === 'hook' ? fail : letThrough, '/')],
        pages: {
          '/login': {
            action: stage === 'action' ? fail : () => ({}),
            ...(stage === 'loader' && { loader: fail }),
          },
        },
      })
      expect((await send('POST', '/login')).status).toBe(500)
      expect(steps.at(-1)).toBe(stage)
      expectIsContractError('P9', reported[0]?.[0])
    },
  )

  test.each([
    ['GET', 'GET'],
    ['GET', 'HEAD'],
    ['HEAD', 'GET'],
  ])(
    'P10: one Response for a %s and a %s at the same time is an error',
    async (...methods) => {
      const shared = new Response('text')
      const { send, reported } = setup({
        pages: { '/about': { loader: () => shared } },
      })
      const responses = await Promise.all(
        methods.map((method) => send(method, '/about')),
      )
      expect(responses.map(({ status }) => status)).toEqual([200, 500])
      expect(await responses[0]?.text()).toBe(
        methods[0] === 'GET' ? 'text' : '',
      )
      expect(reported).toHaveLength(1)
      expectIsContractError('P10', reported[0]?.[0])
    },
  )

  test('P10: a Response whose body has been read is an error', async () => {
    const { send, reported } = setup({
      pages: {
        '/about': {
          loader: async () => {
            const response = new Response('text')
            await response.text()
            return response
          },
        },
      },
    })
    expect((await send('GET', '/about')).status).toBe(500)
    expectIsContractError('P10', reported[0]?.[0])
  })

  test('P10: a Response without a body can be returned again', async () => {
    const shared = redirect('/')
    const { send } = setup({ pages: { '/login': { action: () => shared } } })
    expect((await send('POST', '/login')).status).toBe(303)
    expect((await send('POST', '/login')).status).toBe(303)
  })

  test('P5, P6, P9, P10: violations are reported in production too', async () => {
    vi.stubEnv('NODE_ENV', 'production')
    const loader = setup({
      pages: { '/about': { loader: () => Response.error() } },
    })
    expect((await loader.send('GET', '/about')).status).toBe(500)
    expectIsContractError('P9', loader.reported[0]?.[0])
    const shared = new Response('text')
    const twice = setup({ pages: { '/about': { loader: () => shared } } })
    await twice.send('GET', '/about')
    await twice.send('GET', '/about')
    expectIsContractError('P10', twice.reported[0]?.[0])
    const hook = setup({ hooks: [guard((() => false) as unknown as Hook)] })
    expect((await hook.send('GET', '/admin/users')).status).toBe(500)
    const action = setup({ pages: { '/login': { action: () => undefined } } })
    expect((await action.send('POST', '/login')).status).toBe(500)
  })
})

describe('which page', () => {
  test.each([
    ['GET', '/missing'],
    ['POST', '/missing'],
    ['GET', '/missing/'],
    ['GET', '/orders//42'],
    ['GET', '/about//'],
  ])('Q1: %s %s matches no route, so the status is 404', async (method, path) => {
    expect((await setup().send(method, path)).status).toBe(404)
  })

  test.each([
    ['GET', '/about/?a=1', '/about?a=1'],
    ['GET', '/about/', '/about'],
    ['GET', '/orders/a%2Fb/', '/orders/a%2Fb'],
    ['POST', '/login/', '/login'],
  ])('Q2, Q3: %s %s gives a 308 to %s', async (method, path, location) => {
    const response = await setup().send(method, path)
    expect(response.status).toBe(308)
    expect(response.headers.get('Location')).toBe(location)
  })

  test('Q2: "/" is not redirected', async () => {
    expect((await setup().send('GET', '/')).status).toBe(200)
  })

  test.each(['//evil.com/', '/\\evil.com/', '///evil.com/'])(
    'Q4: GET %s does not lead to another site',
    async (path) => {
      const response = await setup().send('GET', path)
      expect(response.status).toBe(404)
      expect(response.headers.get('Location')).toBeNull()
    },
  )
})

describe('loading the page', () => {
  test.each([
    ['GET', '/about'],
    ['POST', '/about'],
    ['POST', '/login'],
  ])('Q5: %s %s calls loadPage exactly once', async (method, path) => {
    const { send, steps } = setup()
    await send(method, path)
    expect(steps.filter((step) => step === 'loadPage')).toHaveLength(1)
  })

  test('Q5: loadPage receives the matched route', async () => {
    const loadPage = vi.fn(async () => ({ component: 'page' }))
    await setup({ loadPage }).send('GET', '/orders/42')
    expect(loadPage).toHaveBeenCalledWith({ pattern: '/orders/[id]' })
  })

  test.each(['/missing', '/about/'])(
    'Q6: GET %s does not call loadPage',
    async (path) => {
      const { send, steps } = setup()
      await send('GET', path)
      expect(steps).toEqual([])
    },
  )
})

describe('method', () => {
  test.each([
    ['POST', '/about', ['GET', 'HEAD']],
    ['DELETE', '/login', ['GET', 'HEAD', 'POST']],
    ['OPTIONS', '/about', ['GET', 'HEAD']],
  ])(
    'Q7, Q8: %s %s gives a 405 that lists the methods',
    async (method, path, allowed) => {
      const response = await setup().send(method, path)
      expect(response.status).toBe(405)
      const allow = response.headers.get('Allow') ?? ''
      expect(allow.split(', ').sort()).toEqual(allowed)
    },
  )

  test.each(['/about', '/missing', '/about/'])(
    'Q9, Q10: HEAD %s has the status and headers of GET, and no body',
    async (path) => {
      const { send } = setup()
      const get = await send('GET', path)
      const head = await send('HEAD', path)
      expect(head.status).toBe(get.status)
      expect([...head.headers]).toEqual([...get.headers])
      expect(await head.text()).toBe('')
    },
  )

  test('Q10: a Response from a loader loses its body on HEAD', async () => {
    const { send } = setup({
      pages: { '/about': { loader: () => new Response('text') } },
    })
    expect(await (await send('GET', '/about')).text()).toBe('text')
    expect(await (await send('HEAD', '/about')).text()).toBe('')
  })
})

describe('where a post comes from', () => {
  test.each<[string, Record<string, string>]>([
    ['Sec-Fetch-Site: cross-site', { 'Sec-Fetch-Site': 'cross-site' }],
    ['Sec-Fetch-Site: same-site', { 'Sec-Fetch-Site': 'same-site' }],
    ['the Origin of another site', { Origin: 'https://evil.com' }],
    ['this host over http as Origin', { Origin: 'http://example.com' }],
    ['a longer host as Origin', { Origin: 'https://example.com.evil.com' }],
    ['Origin: null', { Origin: 'null' }],
    ['neither header', {}],
  ])('Q11: POST /login with %s is refused', async (_name, headers) => {
    const { send, steps } = setup()
    expect((await send('POST', '/login', headers)).status).toBe(403)
    expect(steps).toEqual(['loadPage'])
  })

  test.each<[string, Record<string, string>]>([
    ['Sec-Fetch-Site: same-origin', { 'Sec-Fetch-Site': 'same-origin' }],
    ['Sec-Fetch-Site: none', { 'Sec-Fetch-Site': 'none' }],
    ['only the Origin of this site', { Origin: SITE }],
    ['a trusted Origin', { Origin: 'https://pay.example.com' }],
    [
      'a trusted Origin and Sec-Fetch-Site: cross-site',
      { Origin: 'https://pay.example.com', 'Sec-Fetch-Site': 'cross-site' },
    ],
  ])('Q11: POST /login with %s runs the action', async (_name, headers) => {
    const { send, steps } = setup({
      trustedOrigins: ['https://pay.example.com'],
    })
    expect((await send('POST', '/login', headers)).status).toBe(200)
    expect(steps).toContain('action')
  })

  test('Q11: a GET from another site is not checked', async () => {
    const response = await setup().send('GET', '/login', {
      'Sec-Fetch-Site': 'cross-site',
    })
    expect(response.status).toBe(200)
  })
})

describe('hooks', () => {
  test('Q12: hooks run in order, each after the one before', async () => {
    const log: string[] = []
    const { send } = setup({
      hooks: [
        guard(async () => {
          log.push('first starts')
          await pause()
          log.push('first ends')
        }, '/'),
        guard(() => void log.push('second'), '/admin'),
        guard(() => void log.push('third'), '/'),
      ],
    })
    await send('GET', '/admin/users')
    expect(log).toEqual(['first starts', 'first ends', 'second', 'third'])
  })

  test.each<[string, string, boolean]>([
    ['/admin', '/administrator', false],
    ['/admin', '/about', false],
    ['/admin', '/admin/users', true],
    ['/admin/users', '/admin/users', true],
    ['/orders/[other]', '/orders/42', true],
    ['/', '/', true],
    ['/', '/about', true],
  ])(
    'Q13: whether a hook under %s runs for GET %s: %s',
    async (under, path, runs) => {
      const { send, steps } = setup({ hooks: [guard(letThrough, under)] })
      await send('GET', path)
      expect(steps.includes('hook')).toBe(runs)
    },
  )

  test('Q13: a hook under a parameter does not run for a static route', async () => {
    const { handle, steps } = setup({
      table: createRouteTable(['/orders/new', '/orders/[id]']),
      hooks: [guard(letThrough, '/orders/[id]')],
    })
    await handle(new Request(`${SITE}/orders/new`))
    expect(steps).not.toContain('hook')
    await handle(new Request(`${SITE}/orders/42`))
    expect(steps).toContain('hook')
  })

  test.each(['/admin/users', '/%61dmin/users', '/admin/%75sers'])(
    'Q14, Q15: GET %s does not get past the hook',
    async (path) => {
      const { send, steps } = setup({
        hooks: [guard(() => redirect('/login'))],
      })
      const response = await send('GET', path)
      expect(response.status).toBe(303)
      expect(response.headers.get('Location')).toBe('/login')
      expect(steps).toEqual(['loadPage', 'hook'])
    },
  )

  test('Q14: nothing starts before a slow hook has finished', async () => {
    const { send, steps } = setup({
      hooks: [
        guard(async () => {
          await pause()
          steps.push('hook ends')
        }, '/'),
      ],
    })
    await send('POST', '/login')
    expect(steps).toEqual([
      'loadPage',
      'hook',
      'hook ends',
      'action',
      'loader',
      'render',
    ])
  })

  test('Q16: no hook runs after one has answered', async () => {
    const second = vi.fn(letThrough)
    const { send } = setup({
      hooks: [guard(() => redirect('/login')), guard(second)],
    })
    expect((await send('GET', '/admin/users')).status).toBe(303)
    expect(second).not.toHaveBeenCalled()
  })

  test.each<[number, string, string, Record<string, string>?]>([
    [404, 'GET', '/missing'],
    [308, 'GET', '/login/'],
    [405, 'DELETE', '/login'],
    [403, 'POST', '/login', { 'Sec-Fetch-Site': 'cross-site' }],
  ])(
    'Q17: no page function runs for a %i',
    async (status, method, path, headers) => {
      const { send, steps } = setup({ hooks: [guard(letThrough, '/')] })
      expect((await send(method, path, headers)).status).toBe(status)
      expect(steps.filter((step) => step !== 'loadPage')).toEqual([])
    },
  )
})

describe('action and loader', () => {
  test.each([
    ['POST', 1],
    ['GET', 0],
    ['HEAD', 0],
  ])('Q18, Q19: on %s the action runs %i time(s)', async (method, times) => {
    const { send, steps } = setup()
    expect((await send(method, '/login')).status).toBe(200)
    expect(steps.filter((step) => step === 'action')).toHaveLength(times)
  })

  test('Q20, Q21: a Response from the action is the answer', async () => {
    const { send, steps } = setup({
      pages: { '/login': { action: async () => redirect('/') } },
    })
    const response = await send('POST', '/login')
    expect(response.status).toBe(303)
    expect(response.headers.get('Location')).toBe('/')
    expect(steps).toEqual(['loadPage', 'action'])
  })

  test.each([
    ['GET', ['loadPage', 'loader', 'render']],
    ['POST', ['loadPage', 'action', 'loader', 'render']],
  ])(
    'Q22: on %s the loader runs once, after what comes before it',
    async (method, expected) => {
      const { send, steps } = setup()
      await send(method, '/login')
      expect(steps).toEqual(expected)
    },
  )

  test('Q22: the loader starts after a slow action has finished', async () => {
    let saved = 'old'
    const { send, rendered } = setup({
      pages: {
        '/login': {
          action: async () => {
            await pause()
            saved = 'new'
            return {}
          },
          loader: () => saved,
        },
      },
    })
    await send('POST', '/login')
    expect(rendered[0]?.data).toBe('new')
  })

  test('Q23, Q24: a Response from the loader is the answer', async () => {
    const { send, steps } = setup({
      pages: { '/about': { loader: async () => notFound() } },
    })
    expect((await send('GET', '/about')).status).toBe(404)
    expect(steps).toEqual(['loadPage', 'loader'])
  })

  test('Q25: render receives the page and what the loader returned', async () => {
    const data = { orders: [1, 2] }
    const { send, rendered } = setup({
      pages: { '/about': { loader: async () => data } },
    })
    await send('GET', '/about')
    expect(rendered).toEqual([
      { component: '/about', data, actionData: undefined },
    ])
  })

  test('Q25: a page without a loader is rendered without data', async () => {
    const { send, rendered } = setup({
      loadPage: async () => ({ component: 'page' }),
    })
    expect((await send('GET', '/about')).status).toBe(200)
    expect(rendered[0]?.data).toBeUndefined()
  })

  test('Q26, Q27: data from an action is rendered with status 200', async () => {
    const { send, rendered } = setup({
      pages: {
        '/login': { action: () => ({ saved: true }), loader: () => 'data' },
      },
    })
    expect((await send('POST', '/login')).status).toBe(200)
    expect(rendered[0]).toMatchObject({
      data: 'data',
      actionData: { saved: true },
    })
  })

  test('Q26, Q27: invalid data is rendered with status 422', async () => {
    const { send, rendered } = setup({
      pages: {
        '/login': {
          action: () => invalid({ message: 'Name is required' }),
          loader: () => 'data',
        },
      },
    })
    expect((await send('POST', '/login')).status).toBe(422)
    expect(rendered[0]?.data).toBe('data')
    expect(rendered[0]?.actionData).toEqual({ message: 'Name is required' })
  })

  test('Q27: an object that looks like invalid() is ordinary data', async () => {
    const lookalike = { ...invalid('x'), data: 'x' }
    const { send } = setup({
      pages: { '/login': { action: () => lookalike } },
    })
    expect((await send('POST', '/login')).status).toBe(200)
  })

  test('Q27, Q28, Q29: GET /about gives 200 and the rendered HTML', async () => {
    const response = await setup().send('GET', '/about')
    expect(response.status).toBe(200)
    expect(await response.text()).toBe('<h1>/about</h1>')
    expect(response.headers.get('Content-Type')).toBe(
      'text/html; charset=utf-8',
    )
  })
})

describe('input', () => {
  test('Q30: all page functions receive the same context', async () => {
    const seen: unknown[] = []
    const { send } = setup({
      hooks: [
        guard(({ context }) => {
          context.user = 'ada'
          seen.push(context)
        }, '/'),
      ],
      pages: {
        '/login': {
          action: ({ context }) => seen.push(context),
          loader: ({ context }) => seen.push(context),
        },
      },
    })
    await send('POST', '/login')
    expect(seen).toHaveLength(3)
    expect(new Set(seen).size).toBe(1)
    expect(seen[0]).toEqual({ user: 'ada' })
  })

  test('Q31: route and params are the result of matchRoute', async () => {
    const inputs: PageInput[] = []
    const { send } = setup({
      hooks: [guard((input) => void inputs.push(input), '/')],
      pages: { '/orders/[id]': { loader: (input) => inputs.push(input) } },
    })
    await send('GET', '/orders/a%20b?x=1')
    expect(inputs).toHaveLength(2)
    for (const input of inputs) {
      expect(input.route).toEqual({ pattern: '/orders/[id]' })
      expect(input.params).toEqual({ id: 'a b' })
      expect(input.url.href).toBe(`${SITE}/orders/a%20b?x=1`)
      expect(input.request.url).toBe(input.url.href)
    }
  })

  const addCookie: Hook = ({ headers }) => headers.append('Set-Cookie', 'a=1')

  test('Q32: a cookie from a hook joins the ones of a Response', async () => {
    const { send } = setup({
      hooks: [guard(addCookie, '/')],
      pages: {
        '/login': {
          action: () => {
            const response = redirect('/')
            response.headers.append('Set-Cookie', 'b=2')
            return response
          },
        },
      },
    })
    const response = await send('POST', '/login')
    expect(response.status).toBe(303)
    expect(response.headers.getSetCookie().sort()).toEqual(['a=1', 'b=2'])
  })

  test('Q32: a cookie is added to a Response with fixed headers', async () => {
    const { send } = setup({
      hooks: [guard(addCookie, '/')],
      pages: {
        '/about': { loader: () => Response.redirect('https://example.org/') },
      },
    })
    const response = await send('GET', '/about')
    expect(response.status).toBe(302)
    expect(response.headers.getSetCookie()).toEqual(['a=1'])
  })

  test('Q32: two cookies on a rendered page both arrive', async () => {
    const { send } = setup({
      hooks: [guard(addCookie, '/')],
      pages: {
        '/about': {
          loader: ({ headers }) => headers.append('Set-Cookie', 'b=2'),
        },
      },
    })
    const response = await send('GET', '/about')
    expect(response.headers.getSetCookie()).toEqual(['a=1', 'b=2'])
  })

  test('Q32, Q33: headers are kept when a later step throws', async () => {
    const { send } = setup({
      hooks: [
        guard(addCookie, '/'),
        guard(({ headers }) => headers.set('X-Trace', '7'), '/'),
      ],
      pages: { '/about': { loader: () => Promise.reject(new Error('no')) } },
    })
    const response = await send('GET', '/about')
    expect(response.status).toBe(500)
    expect(response.headers.getSetCookie()).toEqual(['a=1'])
    expect(response.headers.get('X-Trace')).toBe('7')
  })

  test('Q33: a header of the Response wins over one from a hook', async () => {
    const { send } = setup({
      hooks: [
        guard(({ headers }) => {
          headers.set('Cache-Control', 'no-store')
          headers.set('X-Trace', '7')
        }, '/'),
      ],
      pages: {
        '/about': {
          loader: () =>
            new Response('', { headers: { 'Cache-Control': 'public' } }),
        },
      },
    })
    const response = await send('GET', '/about')
    expect(response.headers.get('Cache-Control')).toBe('public')
    expect(response.headers.get('X-Trace')).toBe('7')
  })

  test('Q29, Q33: a hook cannot change the type of a rendered page', async () => {
    const { send } = setup({
      hooks: [
        guard(({ headers }) => headers.set('Content-Type', 'text/plain'), '/'),
      ],
    })
    expect((await send('GET', '/about')).headers.get('Content-Type')).toBe(
      'text/html; charset=utf-8',
    )
  })
})

describe('errors', () => {
  const STAGES = ['loadPage', 'hook', 'action', 'loader', 'render'] as const
  type Stage = (typeof STAGES)[number]

  /** A handler in which one stage of `POST /login` throws. */
  function failingAt(stage: Stage, thrown: unknown) {
    const fail = () => {
      throw thrown
    }
    return setup({
      hooks: [guard(stage === 'hook' ? fail : letThrough, '/')],
      pages: {
        '/login': {
          action: stage === 'action' ? fail : () => ({}),
          ...(stage === 'loader' && { loader: fail }),
        },
      },
      ...(stage === 'loadPage' && { loadPage: fail }),
      ...(stage === 'render' && { render: fail }),
    })
  }

  test.each(STAGES)(
    'Q34, Q35, Q37: %s throws: 500, nothing later runs, reported once',
    async (stage) => {
      const error = new Error('secret')
      const { handle, steps, reported } = failingAt(stage, error)
      const request = new Request(`${SITE}/login`, {
        method: 'POST',
        headers: { 'Sec-Fetch-Site': 'same-origin' },
      })
      expect((await handle(request)).status).toBe(500)
      expect(steps).toEqual(STAGES.slice(0, STAGES.indexOf(stage) + 1))
      expect(reported).toHaveLength(1)
      expect(reported[0]?.[0]).toBe(error)
      expect(reported[0]?.[1]).toBe(request)
    },
  )

  test('Q34: loadPage throws before the method is looked at', async () => {
    const { send } = failingAt('loadPage', new Error('no'))
    expect((await send('DELETE', '/login')).status).toBe(500)
  })

  test('Q34: a thrown Response is an error, not an answer', async () => {
    const thrown = redirect('/')
    const { send, reported } = failingAt('loader', thrown)
    const response = await send('POST', '/login')
    expect(response.status).toBe(500)
    expect(response.headers.get('Location')).toBeNull()
    expect(reported[0]?.[0]).toBe(thrown)
  })

  test('Q36: the body of a 500 does not depend on what was thrown', async () => {
    const bodies = new Set<string>()
    for (const stage of STAGES) {
      for (const thrown of [new Error('secret'), 'secret', undefined]) {
        const response = await failingAt(stage, thrown).send('POST', '/login')
        expect(response.status).toBe(500)
        bodies.add(await response.text())
      }
    }
    expect(bodies.size).toBe(1)
    expect([...bodies][0]).not.toContain('secret')
  })
})

describe('redirect', () => {
  test.each([
    'https://evil.com',
    'https://example.com/orders',
    '//evil.com',
    '///evil.com',
    '/\\evil.com',
    '/\t/evil.com',
    '/.//evil.com',
    '/a/..//evil.com',
    ' //evil.com',
    'javascript:alert(1)',
    'about',
    '?a=1',
    '',
  ])('P7: %j is rejected, since it is not a path on this site', (location) => {
    expectContractError('P7', () => redirect(location))
  })

  test('P7: a value that is not a string is rejected', () => {
    // What `form.get('next')` gives when the field is missing.
    expectContractError('P7', () => redirect(null as unknown as string))
  })

  test('P7: a link cannot choose another site', async () => {
    const { send, reported } = setup({
      pages: {
        '/login': {
          action: ({ url }) => redirect(url.searchParams.get('next') ?? '/'),
        },
      },
    })
    const response = await send('POST', '/login?next=https://evil.com')
    expect(response.status).toBe(500)
    expect(response.headers.get('Location')).toBeNull()
    expectIsContractError('P7', reported[0]?.[0])
  })

  test.each(['javascript:alert(1)', 'data:text/html,x', '/a', '//evil.com', ''])(
    'P8: %j is rejected with external: true',
    (location) => {
      expectContractError('P8', () => redirect(location, { external: true }))
    },
  )

  test('P7, P8: the error message names the offending value', () => {
    expect(() => redirect('//evil.com')).toThrow('"//evil.com"')
    expect(() => redirect('/a', { external: true })).toThrow('"/a"')
  })

  test('P7, P8: violations are reported in production too', () => {
    vi.stubEnv('NODE_ENV', 'production')
    expectContractError('P7', () => redirect('//evil.com'))
    expectContractError('P8', () => redirect('/a', { external: true }))
  })

  test.each([
    ['/', '/'],
    ['/a?b=1#c', '/a?b=1#c'],
    ['/a?next=https://example.org//x', '/a?next=https://example.org//x'],
    ['/café', '/caf%C3%A9'],
    ['/a%2Fb', '/a%2Fb'],
  ])('Q38: redirect(%j) has the Location %s', (location, expected) => {
    expect(redirect(location).headers.get('Location')).toBe(expected)
  })

  test.each(['https://example.org/', 'http://localhost:3000/a?b=1'])(
    'Q38: redirect(%j) with external: true leads there',
    (location) => {
      const response = redirect(location, { external: true })
      expect(response.headers.get('Location')).toBe(location)
    },
  )

  test('Q39: the status is 303, or the one given', () => {
    expect(redirect('/a').status).toBe(303)
    expect(redirect('/a', { status: 307 }).status).toBe(307)
    expect(redirect('/a', { status: 308 }).status).toBe(308)
  })
})

describe('notFound', () => {
  test('Q40: it has the status and body of a page that is missing', async () => {
    const missing = await setup().send('GET', '/missing')
    const response = notFound()
    expect(response.status).toBe(missing.status)
    expect(await response.text()).toBe(await missing.text())
  })
})

describe('invariants', () => {
  test('I1: there is an answer even when reportError throws', async () => {
    const { send } = setup({
      pages: { '/about': { loader: () => Promise.reject(new Error('no')) } },
      reportError: () => {
        throw new Error('the log is full')
      },
    })
    expect((await send('GET', '/about')).status).toBe(500)
  })

  test('I1: a reportError that rejects does no harm either', async () => {
    const { send } = setup({
      pages: { '/about': { loader: () => Promise.reject(new Error('no')) } },
      // Vitest fails the run on an unhandled rejection.
      reportError: async () => {
        throw new Error('the log is full')
      },
    })
    expect((await send('GET', '/about')).status).toBe(500)
    await pause()
  })

  test('I2: two requests at the same time do not see each other', async () => {
    const { send } = setup({
      hooks: [
        guard(async ({ request, context, headers }) => {
          const user = request.headers.get('Cookie') ?? ''
          context.user = user
          headers.set('X-User', user)
          await pause()
        }, '/'),
      ],
      pages: {
        '/orders/[id]': {
          loader: async ({ params, context }) => {
            await pause()
            return `${context.user} ${params.id}`
          },
        },
      },
      render: ({ data }) => String(data),
    })
    const [ada, bob] = await Promise.all([
      send('GET', '/orders/1', { Cookie: 'ada' }),
      send('GET', '/orders/2', { Cookie: 'bob' }),
    ])
    expect(await ada?.text()).toBe('ada 1')
    expect(ada?.headers.get('X-User')).toBe('ada')
    expect(await bob?.text()).toBe('bob 2')
    expect(bob?.headers.get('X-User')).toBe('bob')
  })

  test('I2: context, headers and params are new for each request', async () => {
    const inputs: PageInput[] = []
    const { send } = setup({
      pages: { '/orders/[id]': { loader: (input) => inputs.push(input) } },
    })
    await send('GET', '/orders/1')
    await send('GET', '/orders/1')
    const [first, second] = inputs as [PageInput, PageInput]
    expect(first.context).not.toBe(second.context)
    expect(first.headers).not.toBe(second.headers)
    expect(first.params).not.toBe(second.params)
  })

  test('I3: the module imports nothing but the core', () => {
    const imported = [...source.matchAll(/\bfrom\s+['"](.+?)['"]/g)]
    expect(imported.length).toBeGreaterThan(0)
    for (const [, path] of imported) expect(path).toMatch(/^\.\.\/core\//)
    expect(source).not.toMatch(/\bimport\s*\(|\brequire\s*\(|\bfetch\s*\(/)
    expect(source).not.toMatch(/\bprocess\.|\bconsole\./)
  })
})
