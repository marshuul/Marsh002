import { serve } from "@hono/node-server";
import { createApp } from "./app.js";
import { resolveDataDir } from "./paths.js";
import { openRuntime, setRuntime } from "./runtime.js";

export interface StartOptions {
  dataDir?: string;
  host?: string;
  /** Use 0 to let the OS pick a free port. */
  port?: number;
  accessToken?: string | undefined;
  webRoot?: string | undefined;
  allowedOrigins?: string[];
  allowedHosts?: string[];
}

export interface RunningServer {
  url: string;
  port: number;
  dataDir: string;
  close(): Promise<void>;
}

/** Starts the local server. Shared by the CLI entry point and the desktop app. */
export function startServer(options: StartOptions = {}): Promise<RunningServer> {
  const dataDir = options.dataDir ?? resolveDataDir();
  const runtime = openRuntime(dataDir);
  setRuntime(runtime);
  const app = createApp({
    accessToken: options.accessToken,
    webRoot: options.webRoot,
    security: {
      allowedOrigins: options.allowedOrigins ?? [],
      allowedHosts: options.allowedHosts ?? [],
    },
  });
  const host = options.host ?? "127.0.0.1";

  return new Promise((resolve, reject) => {
    const server = serve(
      { fetch: app.fetch, hostname: host, port: options.port ?? 4317 },
      (info) => {
        resolve({
          url: `http://${host === "0.0.0.0" ? "127.0.0.1" : host}:${info.port}`,
          port: info.port,
          dataDir,
          close: () =>
            new Promise<void>((done) => {
              server.close(() => {
                runtime.store.close();
                setRuntime(undefined);
                done();
              });
            }),
        });
      },
    );
    server.once("error", (error) => {
      runtime.store.close();
      setRuntime(undefined);
      reject(error);
    });
  });
}
