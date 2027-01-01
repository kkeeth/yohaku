// Implements docs/contracts/request-handling.md. Clause identifiers (P1, Q8, …)
// in the comments refer to that contract.

import { ContractError } from '../core/contract'
import {
  createRouteTable,
  matchRoute,
  type Route,
  type RouteTable,
} from '../core/router'

/**
 * What hooks leave for the action and the loader. Applications add their
 * properties by declaration merging.
 */
export interface Context {}

export interface PageInput {
  readonly request: Request
  readonly url: URL
  readonly route: Route
  readonly params: Readonly<Record<string, string>>
  readonly context: Context
  /** Headers to add to the response, for example `Set-Cookie`. */
  readonly headers: Headers
}

export type Hook = (
  input: PageInput,
) => Promise<Response | void> | Response | void
export type Loader = (input: PageInput) => unknown
export type Action = (input: PageInput) => unknown

export interface HookEntry {
  readonly under: string
  readonly run: Hook
}

export interface PageModule {
  readonly component: unknown
  readonly loader?: Loader
  readonly action?: Action
}

export interface RenderInput {
  readonly component: unknown
  /** What the loader returned. */
  readonly data: unknown
  /** What the action returned, or `undefined` if none ran. */
  readonly actionData: unknown
}

export interface HandlerOptions {
  readonly table: RouteTable
  readonly hooks?: readonly HookEntry[]
  readonly trustedOrigins?: readonly string[]
  // Ports
  readonly loadPage: (route: Route) => Promise<PageModule>
  readonly render: (input: RenderInput) => Promise<string>
  readonly reportError: (error: unknown, request: Request) => void
}

export interface RedirectOptions {
  readonly status?: 303 | 307 | 308
  /** Set to `true` to leave this site. */
  readonly external?: boolean
}

/** Made only by `invalid()`: the private field cannot be added from outside. */
class Invalid<T> {
  readonly #data: T

  constructor(data: T) {
    this.#data = data
  }

  /** The data inside, or `null` if the value did not come from `invalid()`. */
  static open(value: unknown): { readonly data: unknown } | null {
    return typeof value === 'object' && value !== null && #data in value
      ? { data: (value as Invalid<unknown>).#data }
      : null
  }
}

export type { Invalid }

function violation(clause: string, detail: string): ContractError {
  return new ContractError('request handling', clause, detail)
}

/** The segments of a pattern, with parameter names removed. */
function shapeOf(pattern: string): string[] {
  if (pattern === '/') return []
  return pattern
    .slice(1)
    .split('/')
    .map((segment) => (segment.startsWith('[') ? '[]' : segment))
}

function covers(under: string, route: Route): boolean {
  const shape = shapeOf(route.pattern)
  return shapeOf(under).every((segment, index) => segment === shape[index])
}

/** Checks P1–P4. */
function validate(
  table: RouteTable,
  hooks: readonly HookEntry[],
  trustedOrigins: readonly string[],
): void {
  try {
    matchRoute(table, '/')
  } catch {
    // With "/" as the pathname, only the check of the table can fail.
    throw violation('P1', 'table was not made by createRouteTable')
  }

  for (const { under } of hooks) {
    try {
      createRouteTable([under])
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error)
      throw violation('P2', `hook under "${under}": ${reason}`)
    }
    if (!table.routes.some((route) => covers(under, route))) {
      throw violation('P3', `hook under "${under}" covers no route`)
    }
  }

  for (const origin of trustedOrigins) {
    if (!URL.canParse(origin) || new URL(origin).origin !== origin) {
      throw violation('P4', `trusted origin "${origin}" is not an origin`)
    }
  }
}

/** Safe for any value: `${value}` throws for some objects. */
function describe(value: unknown): string {
  const isObject = typeof value === 'object' && value !== null
  return isObject || typeof value === 'function'
    ? `a value of type ${typeof value}`
    : String(value)
}

function text(status: number, body: string, headers = {}): Response {
  return new Response(body, {
    status,
    headers: { 'Content-Type': 'text/plain; charset=utf-8', ...headers },
  })
}

function isSameSiteProven(
  request: Request,
  url: URL,
  trusted: ReadonlySet<string>,
): boolean {
  const site = request.headers.get('Sec-Fetch-Site')
  if (site === 'same-origin' || site === 'none') return true
  const origin = request.headers.get('Origin')
  return origin !== null && (origin === url.origin || trusted.has(origin))
}

/**
 * Checks P9 and P10. Piping locks the original body at once, so returning the
 * same `Response` again is noticed even before the first body has been sent.
 */
function takeResponse(response: Response, from: string): Response {
  if (response.status === 0) {
    throw violation('P9', `${from} returned a Response with the status 0`)
  }
  if (response.body === null) return response
  if (response.bodyUsed || response.body.locked) {
    throw violation(
      'P10',
      `${from} returned a Response whose body is already used`,
    )
  }
  return new Response(response.body.pipeThrough(new TransformStream()), response)
}

/**
 * Adds the headers from the page functions (Q32, Q33) and drops the body for
 * `HEAD` (Q10). A copy, because some responses have headers that cannot be
 * changed, for example `Response.redirect()`.
 */
function finish(response: Response, extra: Headers, method: string): Response {
  const headers = new Headers(response.headers)
  for (const [name, value] of extra) {
    if (name === 'set-cookie') headers.append(name, value)
    else if (!response.headers.has(name)) headers.set(name, value)
  }
  return new Response(method === 'HEAD' ? null : response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  })
}

export function createHandler(
  options: HandlerOptions,
): (request: Request) => Promise<Response> {
  const { table, loadPage, render, reportError } = options
  // Snapshots, so that what is checked is what is used.
  const hooks = (options.hooks ?? []).map(({ under, run }) => ({ under, run }))
  const trustedOrigins = [...(options.trustedOrigins ?? [])]
  validate(table, hooks, trustedOrigins)
  const trusted = new Set(trustedOrigins)

  /** The answer when no route matches: Q1 to Q4. */
  function answerWithoutRoute({ pathname, search }: URL): Response {
    const shorter = pathname.slice(0, -1)
    const redirects =
      pathname !== '/' &&
      pathname.endsWith('/') &&
      matchRoute(table, shorter) !== null
    return redirects
      ? text(308, 'Permanent Redirect', { Location: shorter + search })
      : notFound()
  }

  async function answer(request: Request, headers: Headers): Promise<Response> {
    const url = new URL(request.url)
    const { method } = request

    const match = matchRoute(table, url.pathname)
    if (match === null) return answerWithoutRoute(url)

    const { route, params } = match
    const page = await loadPage(route)
    const allowed = ['GET', 'HEAD', ...(page.action ? ['POST'] : [])]
    if (!allowed.includes(method)) {
      return text(405, 'Method Not Allowed', { Allow: allowed.join(', ') })
    }
    if (method === 'POST' && !isSameSiteProven(request, url, trusted)) {
      return text(403, 'Forbidden')
    }

    const input: PageInput = {
      request,
      url,
      route,
      params,
      context: {},
      headers,
    }

    for (const { under, run } of hooks) {
      if (!covers(under, route)) continue
      const from = `hook under "${under}"`
      const result: unknown = await run(input)
      if (result instanceof Response) return takeResponse(result, from)
      if (result !== undefined) {
        throw violation('P5', `${from} returned ${describe(result)}`)
      }
    }

    let actionData: unknown
    let status = 200
    if (method === 'POST' && page.action) {
      const from = `action of "${route.pattern}"`
      const result = await page.action(input)
      if (result instanceof Response) return takeResponse(result, from)
      if (result === undefined) {
        throw violation('P6', `${from} returned nothing`)
      }
      const failed = Invalid.open(result)
      actionData = failed ? failed.data : result
      if (failed) status = 422
    }

    const data = await page.loader?.(input)
    if (data instanceof Response) {
      return takeResponse(data, `loader of "${route.pattern}"`)
    }

    const html = await render({ component: page.component, data, actionData })
    return new Response(html, {
      status,
      headers: { 'Content-Type': 'text/html; charset=utf-8' },
    })
  }

  return async (request) => {
    const headers = new Headers()
    try {
      return finish(await answer(request, headers), headers, request.method)
    } catch (error) {
      // I1: a broken log must not take the answer with it. The async function
      // also covers a `reportError` that returns a promise: in Node, a
      // rejection that nobody handles brings the server down.
      void (async () => reportError(error, request))().catch(() => {})
      return finish(text(500, 'Internal Server Error'), headers, request.method)
    }
  }
}

/** Any origin does: it only shows whether a path stays where it is. */
const SOME_ORIGIN = 'http://localhost'

function pathOnThisSite(location: string): string | null {
  if (typeof location !== 'string' || !location.startsWith('/')) return null
  if (!URL.canParse(location, SOME_ORIGIN)) return null
  const url = new URL(location, SOME_ORIGIN)
  if (url.origin !== SOME_ORIGIN || url.pathname.startsWith('//')) return null
  return url.pathname + url.search + url.hash
}

function otherSite(location: string): string | null {
  if (!URL.canParse(location)) return null
  const url = new URL(location)
  return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null
}

export function redirect(
  location: string,
  { status = 303, external = false }: RedirectOptions = {},
): Response {
  const target = external ? otherSite(location) : pathOnThisSite(location)
  if (target === null) {
    throw external
      ? violation('P8', `redirect to "${location}", not an http(s) URL`)
      : violation('P7', `redirect to "${location}", not a path on this site`)
  }
  return new Response(null, { status, headers: { Location: target } })
}

export function notFound(): Response {
  return text(404, 'Not Found')
}

export function invalid<T>(data: T): Invalid<T> {
  return new Invalid(data)
}
