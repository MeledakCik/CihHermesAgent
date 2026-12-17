import { createServer } from 'node:http';

const PAGE = `<!doctype html>
<html lang="en">
  <head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Synthetic profile form</title></head>
  <body>
    <main>
      <h1>Synthetic profile form</h1>
      <form id="profile-form">
        <label for="name">Name</label>
        <input id="name" name="name" autocomplete="off">
        <label for="email">Email</label>
        <input id="email" name="email" type="email" autocomplete="off">
        <button type="submit">Submit</button>
      </form>
      <p id="status" aria-live="polite">Not submitted</p>
    </main>
    <script>
      const form = document.querySelector('#profile-form');
      const status = document.querySelector('#status');
      let sequence = 0;
      const report = async (submitted) => {
        const fields = Object.fromEntries(new FormData(form).entries());
        const currentSequence = ++sequence;
        const response = await fetch('/__state', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ fields, submitted, sequence: currentSequence })
        });
        if (!response.ok) throw new Error('fixture state write failed');
      };
      form.addEventListener('input', () => { void report(false); });
      form.addEventListener('change', () => { void report(false); });
      form.addEventListener('submit', (event) => {
        event.preventDefault();
        status.textContent = 'Submitted';
        void report(true);
      });
    </script>
  </body>
</html>`;

export function createFixtureServer() {
  const state = { fields: { name: '', email: '' }, submitted: false, sequence: 0, updates: 0 };
  const server = createServer((request, response) => {
    if (request.method === 'GET' && request.url === '/') {
      response.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
      response.end(PAGE);
      return;
    }

    if (request.method === 'GET' && request.url === '/__state') {
      response.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
      response.end(JSON.stringify(state));
      return;
    }

    if (request.method === 'POST' && request.url === '/__state') {
      let body = '';
      request.setEncoding('utf8');
      request.on('data', (chunk) => {
        body += chunk;
        if (body.length > 4096) request.destroy();
      });
      request.on('end', () => {
        try {
          const update = JSON.parse(body);
          if (
            !update || typeof update !== 'object' ||
            typeof update.submitted !== 'boolean' ||
            !Number.isSafeInteger(update.sequence) || update.sequence < 1 ||
            !update.fields || typeof update.fields.name !== 'string' ||
            typeof update.fields.email !== 'string' ||
            update.fields.name.length > 100 || update.fields.email.length > 200
          ) {
            response.writeHead(400);
            response.end();
            return;
          }
          if (update.sequence >= state.sequence) {
            state.fields = { name: update.fields.name, email: update.fields.email };
            state.submitted ||= update.submitted;
            state.sequence = update.sequence;
            state.updates += 1;
          }
          response.writeHead(204);
          response.end();
        } catch {
          response.writeHead(400);
          response.end();
        }
      });
      return;
    }

    response.writeHead(404);
    response.end();
  });

  return { server, state };
}
