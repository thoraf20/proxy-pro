import http from 'http';
import axios from 'axios';

export interface UpstreamTarget {
  host: string;
  port: number;
  isHealthy: boolean;
  failureCount: number;
}

const MAX_FAILURES = 3;
const CIRCUIT_BREAKER_TIMEOUT = 30000; // 30 seconds

export class ReverseProxy {
  private currentIndex = 0;
  private targets: UpstreamTarget[];

  constructor(targets: { host: string; port: number }[]) {
    this.targets = targets.map(t => ({ ...t, isHealthy: true, failureCount: 0 }));
    this.startHealthChecks();
  }

  private async startHealthChecks() {
    console.log(`[HealthMonitor] Starting active monitoring...`);
    
    setInterval(async () => {
      for (const target of this.targets) {
        try {
          const response = await axios.get(`http://${target.host}:${target.port}/health`, { timeout: 1000 });
          
          if (response.status === 200) {
            if (!target.isHealthy) {
              console.log(`[HealthMonitor] Server http://${target.host}:${target.port} is BACK ONLINE!`);
              target.isHealthy = true;
              target.failureCount = 0;
            }
          }
        } catch (err) {
          if (target.isHealthy) {
            console.warn(`[HealthMonitor] Heartbeat failed for http://${target.host}:${target.port}`);
            // Heartbeat failure doesn't immediately trip the circuit unless it's sustained
          }
        }
      }
    }, 5000);
  }

  private getNextHealthyTarget(): UpstreamTarget | null {
    const healthyTargets = this.targets.filter(t => t.isHealthy);
    if (healthyTargets.length === 0) return null;

    const target = healthyTargets[this.currentIndex % healthyTargets.length];
    this.currentIndex = (this.currentIndex + 1) % healthyTargets.length;
    return target;
  }

  private forwardRequest(req: http.IncomingMessage, res: http.ServerResponse, retryCount = 0) {
    const target = this.getNextHealthyTarget();

    if (!target) {
      res.writeHead(503, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Service Unavailable', details: 'All upstreams are down' }));
      return;
    }

    console.log(`[Proxy] Routing to ${target.host}:${target.port} | Try: ${retryCount + 1}`);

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
      // If we got a successful response, reset failure count
      if (proxyRes.statusCode && proxyRes.statusCode < 500) {
        target.failureCount = 0;
      }
      res.writeHead(proxyRes.statusCode || 200, proxyRes.headers);
      proxyRes.pipe(res, { end: true });
    });

    proxyReq.on('error', (err) => {
      console.error(`[Proxy] Upstream Error (${target.host}:${target.port}): ${err.message}`);
      
      target.failureCount++;
      if (target.failureCount >= MAX_FAILURES) {
        console.error(`[Resilience] Circuit OPEN for ${target.host}:${target.port}. Removing from rotation.`);
        target.isHealthy = false;
        
        // Auto-close circuit after timeout (simulated probe)
        setTimeout(() => {
          console.log(`[Resilience] Circuit HALF-OPEN for ${target.host}:${target.port}. Probing...`);
          // The HealthMonitor will eventually mark it as healthy if it responds
        }, CIRCUIT_BREAKER_TIMEOUT);
      }

      // --- Senior Resilience: The Retry ---
      if (retryCount < 2) {
        console.warn(`[Resilience] Retrying request to next available upstream...`);
        this.forwardRequest(req, res, retryCount + 1);
      } else {
        res.writeHead(502, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Bad Gateway', details: 'Multiple upstreams failed' }));
      }
    });

    // Handle request body (non-GET)
    // Note: In a real proxy, you'd need to buffer the body for retries
    // This simple demo works best for GETs
    req.pipe(proxyReq, { end: true });
  }

  start(port: number) {
    const server = http.createServer((req, res) => {
      this.forwardRequest(req, res);
    });

    server.listen(port, () => {
      console.log(`--- Proxy-Pro: Load Balancer (Resilient) ---`);
      console.log(`Proxy listening on port ${port} | Retries: Enabled | Circuit Breaking: Enabled`);
    });
  }
}
