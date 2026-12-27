import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const port = Number(process.env.PORT) || 3000;
const distDir = path.join(__dirname, 'dist');

app.use(express.static(distDir));

app.use((req, res) => {
  if (req.method === 'GET' || req.method === 'HEAD') {
    res.sendFile(path.join(distDir, 'index.html'));
    return;
  }
  res.status(404).json({ error: 'Not found' });
});

app.listen(port, '0.0.0.0', () => {
  console.log(`Server listening on http://0.0.0.0:${port}`);
});
