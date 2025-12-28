import http from 'http';

export interface UpstreamTarget {
  host: string;
  port: number;
}

export class ReverseProxy {
  private currentIndex = 0;

  constructor(private targets: UpstreamTarget[]) {}

  start(port: number) {
    const server = http.createServer((req, res) => {
      // Round-Robin Selection
      const target = this.targets[this.currentIndex];
      this.currentIndex = (this.currentIndex + 1) % this.targets.length;

      console.log(`[Proxy] Routing to ${target.host}:${target.port} | Path: ${req.url}`);

      const options: http.RequestOptions = {
        hostname: target.host,
        port: target.port,
        path: req.url,
        method: req.method,
        headers: {
          ...req.headers,
          'x-forwarded-for': req.socket.remoteAddress,
          'x-forwarded-host': req.headers.host,
        }
      };

      const proxyReq = http.request(options, (proxyRes) => {
        res.writeHead(proxyRes.statusCode || 200, proxyRes.headers);
        proxyRes.pipe(res, { end: true });
      });

      proxyReq.on('error', (err) => {
        console.error(`[Proxy] Upstream Error (${target.host}:${target.port}): ${err.message}`);
        res.writeHead(502, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Bad Gateway', details: err.message }));
      });

      req.pipe(proxyReq, { end: true });
    });

    server.listen(port, () => {
      console.log(`--- Proxy-Pro: Load Balancer (Round-Robin) ---`);
      console.log(`Proxy listening on port ${port} balancing across ${this.targets.length} targets.`);
    });
  }
}
