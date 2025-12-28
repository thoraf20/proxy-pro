import express from 'express';

const app = express();
const port = process.env.PORT || 3001;
const serverName = process.env.NAME || 'Upstream-1';

app.get('/', (req, res) => {
  console.log(`[${serverName}] Received GET /`);
  res.send({
    server: serverName,
    message: 'Hello from the upstream!',
    headers: req.headers
  });
});

app.get('/health', (req, res) => {
  res.send({ status: 'UP' });
});

app.listen(port, () => {
  console.log(`${serverName} listening on port ${port}`);
});
