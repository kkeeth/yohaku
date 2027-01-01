/**
 * Thrown when a caller breaks a precondition of a contract in
 * `docs/contracts/`.
 */
export class ContractError extends Error {
  /** The contract the clause belongs to, for example `'router'`. */
  readonly module: string
  /** The identifier of the violated clause, for example `'P1'`. */
  readonly clause: string

  constructor(module: string, clause: string, detail: string) {
    super(`${module} ${clause}: ${detail}`)
    this.name = 'ContractError'
    this.module = module
    this.clause = clause
  }
}
