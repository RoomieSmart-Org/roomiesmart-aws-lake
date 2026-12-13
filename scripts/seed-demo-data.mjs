#!/usr/bin/env node
/**
 * RoomieSmart — Realistic Demo Seed Script (Quito, Ecuador)
 * Zero external dependencies — uses native Node.js fetch.
 *
 * Example:
 *   node scripts/seed-demo-data.mjs
 *   BASE_URL=http://34.x.x.x node scripts/seed-demo-data.mjs --email owner@roomiesmart.com --password Roomie@2026!
 */

const DEMO_PROPERTIES = [
  {
    title: 'Suite Ejecutiva La Carolina',
    description:
      'Suite luminosa frente al parque La Carolina, amoblada, fibra óptica y medidor inteligente incluido.',
    price: 680,
    city: 'Quito',
    address: 'Av. Naciones Unidas y Amazonas',
    rooms: 1,
    available: true,
  },
  {
    title: 'Loft Minimalista Cumbayá',
    description:
      'Loft contemporáneo a pasos de Paseo San Francisco, terraza privada y áreas de coworking.',
    price: 540,
    city: 'Quito',
    address: 'Paseo San Francisco',
    rooms: 1,
    available: true,
  },
  {
    title: 'Departamento Parque El Ejido',
    description:
      'Departamento amplio de 2 habitaciones cerca de universidades y estación de metro El Ejido.',
    price: 490,
    city: 'Quito',
    address: 'Av. Patria y 6 de Diciembre',
    rooms: 2,
    available: true,
  },
];

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === '--help' || token === '-h') {
      args.help = true;
      continue;
    }
    if (token.startsWith('--')) {
      const key = token.slice(2);
      const next = argv[i + 1];
      if (!next || next.startsWith('--')) {
        throw new Error(`Falta valor para el argumento --${key}`);
      }
      args[key] = next;
      i += 1;
    }
  }
  return args;
}

function printUsage() {
  console.log(`Uso:
  node scripts/seed-demo-data.mjs [--base-url http://localhost] [--email demo.quito@roomiesmart.com] [--password Roomie@2026!]`);
}

async function apiJson(baseUrl, path, options = {}) {
  const res = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers: {
      Accept: 'application/json',
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(options.headers || {}),
    },
  });
  const contentType = res.headers.get('content-type') || '';
  const body =
    res.status === 204
      ? null
      : contentType.includes('application/json')
        ? await res.json()
        : await res.text();
  return { status: res.status, body };
}

async function graphql(baseUrl, query, variables, token) {
  const res = await apiJson(baseUrl, '/graphql', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify({ query, variables }),
  });
  if (res.status !== 200 || res.body?.errors?.length) {
    throw new Error(
      `GraphQL fallo (${res.status}): ${JSON.stringify(res.body?.errors || res.body)}`
    );
  }
  return res.body.data;
}

async function waitForInvoiceStatus(baseUrl, invoiceId, targetStatuses, token, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  const query = `
    query InvoiceById($id: ID!) {
      invoiceById(id: $id) {
        id
        status
        amount
        compensationReason
      }
    }
  `;
  let last = null;
  while (Date.now() < deadline) {
    const data = await graphql(baseUrl, query, { id: invoiceId }, token);
    last = data.invoiceById;
    if (last && targetStatuses.includes(last.status)) {
      return last;
    }
    await new Promise((r) => setTimeout(r, 400));
  }
  return last;
}

async function ensureLandlordToken(baseUrl, email, password) {
  const reg = await apiJson(baseUrl, '/api/v1/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      email,
      password,
      fullName: 'Propietario Demo Quito',
      role: 'LANDLORD',
    }),
  });

  if (reg.status === 201 && reg.body?.accessToken) {
    return reg.body.accessToken;
  }

  const login = await apiJson(baseUrl, '/api/v1/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
  if (login.status !== 200 || !login.body?.accessToken) {
    throw new Error(
      `No se pudo registrar ni autenticar al usuario ${email} (HTTP ${login.status}): ${JSON.stringify(login.body)}`
    );
  }
  return login.body.accessToken;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    printUsage();
    process.exit(0);
  }

  const baseUrl = (args['base-url'] || process.env.BASE_URL || 'http://localhost').replace(
    /\/+$/,
    ''
  );
  const email = args.email || process.env.SEED_EMAIL || 'demo.quito@roomiesmart.com';
  const password = args.password || process.env.SEED_PASSWORD || 'Roomie@2026!';

  console.log(`Conectando a RoomieSmart en ${baseUrl}...`);
  const token = await ensureLandlordToken(baseUrl, email, password);

  // 1. Create or reuse the 3 Quito properties
  const existingRes = await apiJson(baseUrl, '/api/v1/properties', {
    method: 'GET',
    headers: { Authorization: `Bearer ${token}` },
  });
  if (existingRes.status !== 200 || !Array.isArray(existingRes.body)) {
    throw new Error(`Error listando propiedades (HTTP ${existingRes.status})`);
  }

  const existingByTitle = new Map(existingRes.body.map((p) => [p.title, p]));
  const seededProperties = [];

  for (const prop of DEMO_PROPERTIES) {
    if (existingByTitle.has(prop.title)) {
      seededProperties.push(existingByTitle.get(prop.title));
      continue;
    }
    const created = await apiJson(baseUrl, '/api/v1/properties', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify(prop),
    });
    if (created.status !== 201) {
      throw new Error(
        `Error creando propiedad "${prop.title}" (HTTP ${created.status}): ${JSON.stringify(created.body)}`
      );
    }
    seededProperties.push(created.body);
  }

  const [laCarolina, cumbaya, elEjido] = seededProperties;

  // 2. Register progressive IoT readings (MS-01)
  const now = Date.now();
  const readingsPlan = [
    {
      propertyId: laCarolina.id,
      deviceId: 'esp32-carolina-01',
      meterType: 'ELECTRICITY',
      value: 118.4,
      unit: 'kWh',
      recordedAt: new Date(now - 3 * 3600_000).toISOString(),
    },
    {
      propertyId: laCarolina.id,
      deviceId: 'esp32-carolina-01',
      meterType: 'ELECTRICITY',
      value: 164.2,
      unit: 'kWh',
      recordedAt: new Date(now - 2 * 3600_000).toISOString(),
    },
    {
      propertyId: laCarolina.id,
      deviceId: 'esp32-carolina-01',
      meterType: 'ELECTRICITY',
      value: 228.6,
      unit: 'kWh',
      recordedAt: new Date(now - 1 * 3600_000).toISOString(),
    },
    {
      propertyId: laCarolina.id,
      deviceId: 'esp32-carolina-01',
      meterType: 'ELECTRICITY',
      value: 318.5,
      unit: 'kWh',
      recordedAt: new Date(now - 5 * 60_000).toISOString(),
    },
    {
      propertyId: cumbaya.id,
      deviceId: 'hidro-cumbaya-02',
      meterType: 'WATER',
      value: 14.8,
      unit: 'm3',
      recordedAt: new Date(now - 30 * 60_000).toISOString(),
    },
    {
      propertyId: elEjido.id,
      deviceId: 'esp32-ejido-03',
      meterType: 'ELECTRICITY',
      value: 625.0,
      unit: 'kWh',
      recordedAt: new Date(now - 10 * 60_000).toISOString(),
    },
  ];

  const createdReadings = [];
  for (const r of readingsPlan) {
    const res = await apiJson(baseUrl, '/api/v1/iot/readings', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify(r),
    });
    if (res.status !== 201) {
      throw new Error(
        `Error registrando lectura IoT (HTTP ${res.status}): ${JSON.stringify(res.body)}`
      );
    }
    createdReadings.push(res.body);
  }

  // 3. Emit 3 invoices via /graphql (PAID, CONFIRMED, COMPENSATED)
  const createMutation = `
    mutation CreateInvoice($input: CreateInvoiceInput!) {
      createInvoice(input: $input) {
        id
        status
        amount
      }
    }
  `;
  const payMutation = `
    mutation MarkInvoicePaid($id: ID!) {
      markInvoicePaid(id: $id) {
        id
        status
        amount
      }
    }
  `;

  // Invoice 1: La Carolina -> CONFIRMED -> PAID
  const inv1Create = await graphql(
    baseUrl,
    createMutation,
    {
      input: {
        propertyId: laCarolina.id,
        amount: 680,
        description: 'Renta mensual — Suite La Carolina',
        meterReadingId: `seed-carolina-${now}`,
      },
    },
    token
  );
  const inv1Confirmed = await waitForInvoiceStatus(
    baseUrl,
    inv1Create.createInvoice.id,
    ['CONFIRMED'],
    token
  );
  let inv1Final = inv1Confirmed;
  if (inv1Confirmed?.status === 'CONFIRMED') {
    const paid = await graphql(baseUrl, payMutation, { id: inv1Confirmed.id }, token);
    inv1Final = paid.markInvoicePaid;
  }

  // Invoice 2: Cumbayá -> CONFIRMED (pending payment)
  const inv2Create = await graphql(
    baseUrl,
    createMutation,
    {
      input: {
        propertyId: cumbaya.id,
        amount: 540,
        description: 'Renta mensual — Loft Cumbayá',
        meterReadingId: `seed-cumbaya-${now}`,
      },
    },
    token
  );
  const inv2Final = await waitForInvoiceStatus(
    baseUrl,
    inv2Create.createInvoice.id,
    ['CONFIRMED'],
    token
  );

  // Invoice 3: El Ejido (already has CRITICAL alert + high amount) -> COMPENSATED
  const inv3Create = await graphql(
    baseUrl,
    createMutation,
    {
      input: {
        propertyId: elEjido.id,
        amount: 15000,
        description: 'Cobro observado — Departamento El Ejido',
        meterReadingId: `seed-ejido-${now}`,
      },
    },
    token
  );
  const inv3Final = await waitForInvoiceStatus(
    baseUrl,
    inv3Create.createInvoice.id,
    ['COMPENSATED'],
    token
  );

  console.log('\n=== Seed RoomieSmart (Quito) completado ===');
  console.log(`Usuario Propietario : ${email}`);
  console.log(`Contraseña          : ${password}`);
  console.log('\nPropiedades:');
  for (const p of seededProperties) {
    console.log(`  - ${p.title} (${p.city}, $${p.price}/mes) -> ${p.id}`);
  }
  console.log(`\nLecturas IoT creadas: ${createdReadings.length}`);
  console.log('\nFacturas GraphQL / Saga:');
  for (const inv of [inv1Final, inv2Final, inv3Final]) {
    if (inv) {
      console.log(`  - ${inv.id} | $${inv.amount} | ${inv.status}${inv.compensationReason ? ` (${inv.compensationReason})` : ''}`);
    }
  }
}

main().catch((err) => {
  console.error(`[ERROR SEED] ${err.message}`);
  process.exit(1);
});
