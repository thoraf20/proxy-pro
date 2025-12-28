import http from 'http';
import axios from 'axios';

export interface UpstreamTarget {
  host: string;
  port: number;
  isHealthy: boolean;
}

export class ReverseProxy {
  private currentIndex = 0;
  private targets: UpstreamTarget[];

  constructor(targets: { host: string; port: number }[]) {
    // Initialize targets with a health status
    this.targets = targets.map(t => ({ ...t, isHealthy: true }));
    this.startHealthChecks();
  }

  private async startHealthChecks() {
    console.log(`[HealthMonitor] Starting active monitoring...`);
    
    setInterval(async () => {
      for (const target of this.targets) {
        try {
          // Send a heartbeat request to the /health endpoint
          const response = await axios.get(`http://${target.host}:${target.port}/health`, { timeout: 1000 });
          
          if (response.status === 200 && !target.isHealthy) {
            console.log(`[HealthMonitor] Server http://${target.host}:${target.port} is BACK ONLINE!`);
            target.isHealthy = true;
          }
        } catch (err) {
          if (target.isHealthy) {
            console.warn(`[HealthMonitor] Server http://${target.host}:${target.port} is DOWN! Removing from rotation.`);
            target.isHealthy = false;
          }
        }
      }
    }, 5000); // Check every 5 seconds
  }

  private getNextHealthyTarget(): UpstreamTarget | null {
    const healthyTargets = this.targets.filter(t => t.isHealthy);
    if (healthyTargets.length === 0) return null;

    const target = healthyTargets[this.currentIndex % healthyTargets.length];
    this.currentIndex = (this.currentIndex + 1) % healthyTargets.length;
    return target;
  }

  start(port: number) {
    const server = http.createServer((req, res) => {
      const target = this.getNextHealthyTarget();

      if (!target) {
        console.error(`[Proxy] No healthy upstreams available!`);
        res.writeHead(503, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Service Unavailable', details: 'All upstreams are down' }));
        return;
      }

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
        // If it was already healthy, the monitor will catch it on the next loop,
        // but we can proactively mark it as unhealthy here too.
        target.isHealthy = false;
        res.writeHead(502, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Bad Gateway', details: err.message }));
      });

      req.pipe(proxyReq, { end: true });
    });

    server.listen(port, () => {
      console.log(`--- Proxy-Pro: Load Balancer (Active Health Monitoring) ---`);
      console.log(`Proxy listening on port ${port} monitoring ${this.targets.length} targets.`);
    });
  }
}
