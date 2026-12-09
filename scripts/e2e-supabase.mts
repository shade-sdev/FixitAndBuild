import { createServer } from 'node:http';

const category = {
  id: '00000000-0000-4000-8000-000000000001',
  slug: 'diy-repairs',
  name: 'DIY Repairs',
  description: 'Practical repair guides.',
  tone: 'diy',
  cover: null,
  sort_order: 1,
};

const server = createServer((req, res) => {
  if (req.url === '/health') {
    res.writeHead(200).end('ok');
    return;
  }

  const table = new URL(req.url ?? '/', 'http://localhost').pathname.split('/').pop();
  const rows = table === 'categories' ? [category] : [];
  res.writeHead(200, {
    'Content-Type': 'application/json',
    'Content-Range': rows.length ? `0-${rows.length - 1}/${rows.length}` : '*/0',
  });
  res.end(req.method === 'HEAD' ? undefined : JSON.stringify(rows));
});

server.listen(55432, '127.0.0.1');
