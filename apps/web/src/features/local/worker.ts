import { LocalEngine, type Request } from "./engine";

const engine = new LocalEngine();
let pending = Promise.resolve();

// A query sent during File.text() must wait for the corresponding load.
self.onmessage = ({ data }: MessageEvent<Request>) => {
  pending = pending.then(async () => {
    self.postMessage(await engine.handle(data));
  });
};
