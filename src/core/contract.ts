/**
 * Thrown when a caller breaks a precondition of a contract in
 * `docs/contracts/`.
 */
export class ContractError extends Error {
  /** The identifier of the violated clause, for example `'P1'`. */
  readonly clause: string

  constructor(clause: string, detail: string) {
    super(`${clause}: ${detail}`)
    this.name = 'ContractError'
    this.clause = clause
  }
}
