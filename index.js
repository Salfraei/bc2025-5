const http = require('http');
const fs = require('fs').promises;
const path = require('path');
const { Command } = require('commander');
const superagent = require('superagent');

const program = new Command();

// ====== CLI параметри ======
program
  .requiredOption('-H, --host <type>', 'server host')
  .requiredOption('-p, --port <number>', 'server port')
  .requiredOption('-c, --cache <path>', 'cache directory');

program.parse(process.argv);

const { host, port, cache } = program.opts();

// ====== створення кеш директорії ======
async function ensureCacheDir() {
  try {
    await fs.mkdir(cache, { recursive: true });
  } catch (err) {
    console.error('Error creating cache directory:', err);
    process.exit(1);
  }
}

// ====== отримання шляху до файлу ======
function getFilePath(code) {
  return path.join(cache, `${code}.jpg`);
}

// ====== сервер ======
const server = http.createServer(async (req, res) => {
  const code = req.url.slice(1); // /200 → 200

  if (!code) {
    res.writeHead(400);
    return res.end('Bad Request');
  }

  const filePath = getFilePath(code);

  try {
    // ====== GET ======
    if (req.method === 'GET') {
      try {
        const data = await fs.readFile(filePath);
        res.writeHead(200, { 'Content-Type': 'image/jpeg' });
        return res.end(data);
      } catch {
        // якщо нема в кеші → качаємо
        try {
          const response = await superagent
            .get(`https://http.cat/${code}`)
            .responseType('blob');

          const buffer = response.body;

          await fs.writeFile(filePath, buffer);

          res.writeHead(200, { 'Content-Type': 'image/jpeg' });
          return res.end(buffer);
        } catch {
          res.writeHead(404);
          return res.end('Not Found');
        }
      }
    }

    // ====== PUT ======
    else if (req.method === 'PUT') {
      let body = [];

      req.on('data', chunk => body.push(chunk));

      req.on('end', async () => {
        const buffer = Buffer.concat(body);

        await fs.writeFile(filePath, buffer);

        res.writeHead(201);
        res.end('Created');
      });
    }

    // ====== DELETE ======
    else if (req.method === 'DELETE') {
      try {
        await fs.unlink(filePath);
        res.writeHead(200);
        res.end('Deleted');
      } catch {
        res.writeHead(404);
        res.end('Not Found');
      }
    }

    // ====== інші ======
    else {
      res.writeHead(405);
      res.end('Method Not Allowed');
    }

  } catch (err) {
    console.error(err);
    res.writeHead(500);
    res.end('Server Error');
  }
});

// ====== запуск ======
ensureCacheDir().then(() => {
  server.listen(port, host, () => {
    console.log(`Server running at http://${host}:${port}`);
  });
});