import { ReverseProxy } from './proxy';
// We'll run the upstream in a separate process or just use this main to start it.
// For simplicity in the demo, let's just start the proxy here.

const targets = [
  { host: 'localhost', port: 3001 },
  { host: 'localhost', port: 3002 },
  { host: 'localhost', port: 3003 },
];

const proxy = new ReverseProxy(targets);
proxy.start(8080);
