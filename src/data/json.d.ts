/** Type the bundled JSON as unknown; zod decides what it actually is. */
declare module '*.json' {
  const value: unknown;
  export default value;
}
