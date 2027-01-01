/** Vite's way to import a file as text. Used by tests that read the source. */
declare module '*?raw' {
  const text: string
  export default text
}
