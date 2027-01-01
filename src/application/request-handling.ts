// The interface of docs/contracts/request-handling.md. Only the types are
// real: the functions throw until the implementation is written.

import type { Route, RouteTable } from '../core/router'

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

class Invalid<T> {
  readonly #data: T

  constructor(data: T) {
    this.#data = data
  }
}

export type { Invalid }

const notWritten = (): never => {
  throw new Error('not written yet')
}

export function createHandler(
  _options: HandlerOptions,
): (request: Request) => Promise<Response> {
  return notWritten()
}

export function redirect(
  _location: string,
  _options?: RedirectOptions,
): Response {
  return notWritten()
}

export function notFound(): Response {
  return notWritten()
}

export function invalid<T>(_data: T): Invalid<T> {
  return notWritten()
}
