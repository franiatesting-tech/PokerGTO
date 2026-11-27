import { createSolver } from "./solver.js";
self.onmessage = async (e) => {
  try {
    const start = performance.now(),
      s = createSolver(e.data.input),
      target = e.data.iterations || 3000;
    let timeout = false;
    for (let i = 0; i < target; i++) {
      s.step();
      if (i % 100 === 99) {
        self.postMessage({
          type: "progress",
          done: i + 1,
          total: target,
          elapsed: performance.now() - start,
        });
        if (performance.now() - start > 30000) {
          timeout = true;
          break;
        }
      }
    }
    self.postMessage({
      type: "result",
      result: {
        ...s.result(),
        durationMs: performance.now() - start,
        timeout,
        created: new Date().toISOString(),
      },
    });
  } catch (error) {
    self.postMessage({
      type: "error",
      message: String(error.message || error),
    });
  }
};
