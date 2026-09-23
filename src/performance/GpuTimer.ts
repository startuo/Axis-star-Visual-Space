interface TimerExtension {
  readonly TIME_ELAPSED_EXT: number;
  readonly GPU_DISJOINT_EXT: number;
}

/** Nonblocking debug instrumentation. No per-frame Query allocation or CPU proxy. */
export class GpuTimer {
  readonly supported: boolean;
  latestMs: number | null = null;
  averageMs: number | null = null;
  samples = 0;
  private readonly extension: TimerExtension | null;
  private readonly queries: WebGLQuery[] = [];
  private readonly pending = new Uint8Array(4);
  private active = -1;
  private disposed = false;

  constructor(private readonly gl: WebGL2RenderingContext) {
    this.extension = gl.getExtension('EXT_disjoint_timer_query_webgl2') as TimerExtension | null;
    if (this.extension) {
      for (let i = 0; i < 4; i++) {
        const query = gl.createQuery();
        if (query) this.queries.push(query);
      }
    }
    this.supported = this.queries.length > 0;
  }

  begin(): void {
    if (!this.supported || this.disposed || this.active >= 0 || this.gl.isContextLost()) return;
    const gl = this.gl;
    const ext = this.extension!;
    const disjoint = Boolean(gl.getParameter(ext.GPU_DISJOINT_EXT));
    // All pending intervals become invalid after a disjoint event, even if their
    // results become available later. State 2 waits for completion without use.
    if (disjoint) {
      this.latestMs = null;
      this.averageMs = null;
      this.samples = 0;
      for (let i = 0; i < this.queries.length; i++) if (this.pending[i]) this.pending[i] = 2;
    }
    let free = -1;
    for (let i = 0; i < this.queries.length; i++) {
      if (this.pending[i] && gl.getQueryParameter(this.queries[i], gl.QUERY_RESULT_AVAILABLE)) {
        if (this.pending[i] === 1 && !disjoint) {
          const ms = Number(gl.getQueryParameter(this.queries[i], gl.QUERY_RESULT)) / 1e6;
          if (Number.isFinite(ms) && ms >= 0) {
            this.latestMs = ms;
            this.averageMs = this.averageMs === null ? ms : this.averageMs + (ms - this.averageMs) * .08;
            this.samples++;
          }
        }
        this.pending[i] = 0;
      }
      if (!this.pending[i] && free < 0) free = i;
    }
    if (disjoint || free < 0 || gl.getQuery(ext.TIME_ELAPSED_EXT, gl.CURRENT_QUERY)) return;
    gl.beginQuery(ext.TIME_ELAPSED_EXT, this.queries[free]);
    this.active = free;
  }

  end(): void {
    if (this.active < 0 || this.disposed) return;
    if (!this.gl.isContextLost()) {
      this.gl.endQuery(this.extension!.TIME_ELAPSED_EXT);
      this.pending[this.active] = 1;
    }
    this.active = -1;
  }

  dispose(): void {
    if (this.disposed) return;
    this.end();
    this.disposed = true;
    for (let i = 0; i < this.queries.length; i++) this.gl.deleteQuery(this.queries[i]);
    this.queries.length = 0;
    this.pending.fill(0);
  }
}
