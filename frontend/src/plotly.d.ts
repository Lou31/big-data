declare module 'plotly.js-dist-min' {
  interface Plotly {
    react(element: HTMLElement, data: unknown[], layout: unknown, config?: unknown): Promise<unknown>;
    purge(element: HTMLElement): void;
  }
  const plotly: Plotly;
  export default plotly;
}
