# Proxy-Pro: Resilient API Gateway & Load Balancer

A production-grade, high-availability Reverse Proxy and Load Balancer built from scratch in TypeScript. This project demonstrates core distributed systems patterns used by senior engineers to ensure system reliability and fault tolerance.

## Key Features

- **Layer 7 Reverse Proxying:** Efficient request forwarding with full header propagation (`X-Forwarded-For`, `X-Forwarded-Host`).
- **Round-Robin Load Balancing:** Distributes incoming traffic across multiple upstream targets to ensure horizontal scalability.
- **Active Health Monitoring:** Proactive heartbeat checks (`/health`) that automatically remove dead nodes from rotation and re-add them upon recovery.
- **Failover Resilience:** 
  - **Transparent Retries:** Automatically attempts requests on alternative healthy nodes if an upstream failure is detected.
  - **Circuit Breaker Pattern:** Protects struggling services by "opening the circuit" after repeated failures, preventing "Retry Storms" and allowing for recovery cooldowns.

## Architecture

The proxy acts as a "Smart Gateway" between clients and a cluster of upstream servers.

```mermaid
graph TD
    Client[Client Request] --> Proxy[Proxy-Pro Gateway]
    Proxy --> LB{Load Balancer}
    LB -- Round Robin --> S1[Upstream Server 1]
    LB -- Round Robin --> S2[Upstream Server 2]
    LB -- Round Robin --> S3[Upstream Server 3]
    
    Proxy -- Heartbeat --> S1
    Proxy -- Heartbeat --> S2
    Proxy -- Heartbeat --> S3
    
    subgraph Resilience Layer
    LB -- Retry on Fail --> S2
    LB -- Circuit Breaker --> S3
    end
```

## Insights & Patterns

This project covers several "Internal" concepts critical for distributed systems:

- **Idempotency Safety:** Understanding why retries are only performed on idempotent operations (like `GET`) to prevent side-effects.
- **Cascading Failure Prevention:** Using Circuit Breakers to stop a single failing service from dragging down the entire system.
- **Active vs. Passive Monitoring:** Combining proactive heartbeats with reactive error handling for maximum availability.
- **Layer 7 Control:** The power of application-level proxying for routing, header injection, and security.

## Getting Started

### Prerequisites
- Node.js (v18+)
- npm

### Installation
```bash
npm install
```

### Running the Demo
1. **Start Upstream Servers:** Open three terminals and run:
   ```bash
   # Terminal 1
   PORT=3001 NAME='Upstream-1' npx tsx src/upstream.ts
   # Terminal 2
   PORT=3002 NAME='Upstream-2' npx tsx src/upstream.ts
   # Terminal 3
   PORT=3003 NAME='Upstream-3' npx tsx src/upstream.ts
   ```

2. **Start the Proxy:**
   ```bash
   npm run proxy
   ```

3. **Test it:**
   ```bash
   curl http://localhost:8080
   ```
   Kill an upstream server and watch the proxy gracefully redirect traffic and mark the node as DOWN!

---
