import test from 'node:test';
import assert from 'node:assert/strict';

const BASE_URL = (process.env.BASE_URL || 'http://localhost').replace(/\/+$/, '');
const JAEGER_URL = (process.env.JAEGER_URL || 'http://localhost:16686').replace(/\/+$/, '');
const RUN_ID = `${Date.now()}-${Math.floor(Math.random() * 100000)}`;
const VALID_PASSWORD = 'Roomie@2026!';

const landlordEmail = `landlord.func.${RUN_ID}@roomiesmart.test`;
const tenantEmail = `tenant.func.${RUN_ID}@roomiesmart.test`;

let landlordToken = '';
let landlordUserId = '';
let tenantToken = '';
let createdPropertyId = '';
let sagaPropertyId = '';

async function apiRequest(path, options = {}) {
  const response = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers: {
      Accept: 'application/json',
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(options.headers || {}),
    },
  });

  const contentType = response.headers.get('content-type') || '';
  const body =
    response.status === 204
      ? null
      : contentType.includes('application/json')
        ? await response.json()
        : await response.text();

  return { status: response.status, body };
}

async function graphqlRequest(query, variables, token) {
  return apiRequest('/graphql', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify({ query, variables }),
  });
}

async function waitForInvoiceStatus(invoiceId, expectedStatus, token, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  const query = `
    query InvoiceById($id: ID!) {
      invoiceById(id: $id) {
        id
        propertyId
        userId
        amount
        status
        compensationReason
      }
    }
  `;
  let lastInvoice = null;
  while (Date.now() < deadline) {
    const res = await graphqlRequest(query, { id: invoiceId }, token);
    assert.equal(res.status, 200);
    assert.ok(!res.body.errors, `GraphQL errors: ${JSON.stringify(res.body.errors)}`);
    lastInvoice = res.body.data?.invoiceById;
    if (lastInvoice && lastInvoice.status === expectedStatus) {
      return lastInvoice;
    }
    await new Promise((resolve) => setTimeout(resolve, 400));
  }
  return lastInvoice;
}

test('1. Health & disponibilidad del Nginx Gateway y los 4 microservicios', async () => {
  const frontendRes = await fetch(`${BASE_URL}/`);
  assert.equal(frontendRes.status, 200, 'El gateway Nginx debe servir el frontend en /');
  const html = await frontendRes.text();
  assert.match(html, /RoomieSmart/i);

  const authPing = await apiRequest('/api/v1/auth/ping');
  assert.equal(authPing.status, 200);
  assert.equal(authPing.body.service, 'ms-03-identity-auth');
  assert.equal(authPing.body.status, 'UP');

  const propPing = await apiRequest('/api/v1/properties/ping');
  assert.equal(propPing.status, 200);
  assert.equal(propPing.body.service, 'ms-04-property-catalog');
  assert.equal(propPing.body.status, 'UP');

  const billingPing = await apiRequest('/api/v1/billing/ping');
  assert.equal(billingPing.status, 200);
  assert.equal(billingPing.body.service, 'ms-05-billing');
  assert.equal(billingPing.body.status, 'UP');

  const iotPing = await apiRequest('/api/v1/iot/ping');
  assert.equal(iotPing.status, 200);
  assert.equal(iotPing.body.service, 'ms-01-iot-ingestion');
  assert.equal(iotPing.body.status, 'UP');
});

test('2. Registro, login y validacion JWT de PROPIETARIO (LANDLORD)', async () => {
  const registerRes = await apiRequest('/api/v1/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      email: landlordEmail,
      password: VALID_PASSWORD,
      fullName: 'Propietario QA Functional',
      role: 'LANDLORD',
    }),
  });

  assert.equal(registerRes.status, 201);
  assert.ok(registerRes.body.accessToken, 'Debe retornar accessToken');
  assert.equal(registerRes.body.tokenType, 'Bearer');

  const loginRes = await apiRequest('/api/v1/auth/login', {
    method: 'POST',
    body: JSON.stringify({
      email: landlordEmail,
      password: VALID_PASSWORD,
    }),
  });

  assert.equal(loginRes.status, 200);
  assert.ok(loginRes.body.accessToken);
  landlordToken = loginRes.body.accessToken;

  const validateRes = await apiRequest('/api/v1/auth/validate', {
    method: 'GET',
    headers: { Authorization: `Bearer ${landlordToken}` },
  });

  assert.equal(validateRes.status, 200);
  assert.equal(validateRes.body.valid, true);
  assert.equal(validateRes.body.email, landlordEmail);
  assert.equal(validateRes.body.role, 'LANDLORD');
  assert.ok(validateRes.body.userId);
  landlordUserId = validateRes.body.userId;
});

test('3. Creacion y consulta de propiedad por PROPIETARIO (201/200)', async () => {
  assert.ok(landlordToken, 'Se requiere token de propietario');

  const createRes = await apiRequest('/api/v1/properties', {
    method: 'POST',
    headers: { Authorization: `Bearer ${landlordToken}` },
    body: JSON.stringify({
      title: `Apartamento QA ${RUN_ID}`,
      description: 'Propiedad creada en prueba funcional automatizada',
      price: 1250.5,
      city: 'Quito',
      address: 'Av. Amazonas N34-120',
      rooms: 2,
      available: true,
    }),
  });

  assert.equal(createRes.status, 201);
  assert.ok(createRes.body.id);
  assert.equal(createRes.body.ownerId, landlordUserId);
  assert.equal(createRes.body.city, 'Quito');
  assert.equal(createRes.body.available, true);
  createdPropertyId = createRes.body.id;

  const getByIdRes = await apiRequest(`/api/v1/properties/${createdPropertyId}`);
  assert.equal(getByIdRes.status, 200);
  assert.equal(getByIdRes.body.id, createdPropertyId);
  assert.equal(getByIdRes.body.title, `Apartamento QA ${RUN_ID}`);

  const listRes = await apiRequest('/api/v1/properties?city=Quito&maxPrice=1500');
  assert.equal(listRes.status, 200);
  assert.ok(Array.isArray(listRes.body));
  assert.ok(
    listRes.body.some((p) => p.id === createdPropertyId),
    'La propiedad creada debe aparecer al filtrar por ciudad y precio maximo'
  );
});

test('4. Registro/login de INQUILINO (TENANT) y verificacion RBAC (403 Forbidden)', async () => {
  const registerRes = await apiRequest('/api/v1/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      email: tenantEmail,
      password: VALID_PASSWORD,
      fullName: 'Inquilino QA Functional',
      role: 'TENANT',
    }),
  });
  assert.equal(registerRes.status, 201);

  const loginRes = await apiRequest('/api/v1/auth/login', {
    method: 'POST',
    body: JSON.stringify({
      email: tenantEmail,
      password: VALID_PASSWORD,
    }),
  });
  assert.equal(loginRes.status, 200);
  tenantToken = loginRes.body.accessToken;
  assert.ok(tenantToken);

  const listAsTenant = await apiRequest('/api/v1/properties', {
    headers: { Authorization: `Bearer ${tenantToken}` },
  });
  assert.equal(listAsTenant.status, 200);

  const forbiddenCreate = await apiRequest('/api/v1/properties', {
    method: 'POST',
    headers: { Authorization: `Bearer ${tenantToken}` },
    body: JSON.stringify({
      title: 'Intento no autorizado',
      description: 'Debe ser bloqueado por RBAC',
      price: 900,
      city: 'Bogota',
      address: 'Calle 100 #15-20',
      rooms: 1,
      available: true,
    }),
  });

  assert.equal(forbiddenCreate.status, 403);
  assert.equal(forbiddenCreate.body.error, 'FORBIDDEN_OPERATION');
  assert.match(forbiddenCreate.body.message, /Solo los propietarios/i);

  if (createdPropertyId) {
    const forbiddenDelete = await apiRequest(`/api/v1/properties/${createdPropertyId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${tenantToken}` },
    });
    assert.equal(forbiddenDelete.status, 403);

    const ownerDelete = await apiRequest(`/api/v1/properties/${createdPropertyId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${landlordToken}` },
    });
    assert.equal(ownerDelete.status, 204);
  }
});

test('5. Login con credenciales invalidas debe retornar 401 Unauthorized', async () => {
  const wrongPasswordRes = await apiRequest('/api/v1/auth/login', {
    method: 'POST',
    body: JSON.stringify({
      email: landlordEmail,
      password: 'WrongPassword@999',
    }),
  });

  assert.equal(wrongPasswordRes.status, 401);
  assert.equal(wrongPasswordRes.body.error, 'INVALID_CREDENTIALS');

  const unknownUserRes = await apiRequest('/api/v1/auth/login', {
    method: 'POST',
    body: JSON.stringify({
      email: `nonexistent.${RUN_ID}@roomiesmart.test`,
      password: VALID_PASSWORD,
    }),
  });

  assert.equal(unknownUserRes.status, 401);
  assert.equal(unknownUserRes.body.error, 'INVALID_CREDENTIALS');
});

test('6. MS-01 Ingesta IoT REST (/api/v1/iot/readings) y consulta por propiedad', async () => {
  assert.ok(landlordToken, 'Se requiere token de propietario');

  const propRes = await apiRequest('/api/v1/properties', {
    method: 'POST',
    headers: { Authorization: `Bearer ${landlordToken}` },
    body: JSON.stringify({
      title: `Suite Smart Meter ${RUN_ID}`,
      description: 'Propiedad para validacion IoT + Billing GraphQL + Saga',
      price: 850.0,
      city: 'Quito',
      address: 'Av. Shyris N40-100',
      rooms: 1,
      available: true,
    }),
  });
  assert.equal(propRes.status, 201);
  sagaPropertyId = propRes.body.id;

  const readingRes = await apiRequest('/api/v1/iot/readings', {
    method: 'POST',
    headers: { Authorization: `Bearer ${landlordToken}` },
    body: JSON.stringify({
      propertyId: sagaPropertyId,
      deviceId: `meter-elec-${RUN_ID}`,
      meterType: 'ELECTRICITY',
      value: 145.25,
      unit: 'kWh',
    }),
  });

  assert.equal(readingRes.status, 201);
  assert.equal(readingRes.body.propertyId, sagaPropertyId);
  assert.equal(readingRes.body.alertLevel, 'NORMAL');

  const byPropRes = await apiRequest(`/api/v1/iot/readings/property/${sagaPropertyId}`, {
    headers: { Authorization: `Bearer ${landlordToken}` },
  });
  assert.equal(byPropRes.status, 200);
  assert.ok(Array.isArray(byPropRes.body));
  assert.ok(byPropRes.body.some((r) => r.id === readingRes.body.id));
});

test('7. MS-05 GraphQL (/graphql) + Saga camino feliz (PENDING -> CONFIRMED)', async () => {
  assert.ok(sagaPropertyId, 'Se requiere propiedad creada para Saga');

  const mutation = `
    mutation CreateInvoice($input: CreateInvoiceInput!) {
      createInvoice(input: $input) {
        id
        propertyId
        userId
        amount
        status
      }
    }
  `;

  const createRes = await graphqlRequest(
    mutation,
    {
      input: {
        propertyId: sagaPropertyId,
        amount: 450.0,
        description: `Renta mensual ${RUN_ID}`,
        meterReadingId: `reading-ok-${RUN_ID}`,
      },
    },
    landlordToken
  );

  assert.equal(createRes.status, 200);
  assert.ok(!createRes.body.errors, `GraphQL errors: ${JSON.stringify(createRes.body.errors)}`);
  const created = createRes.body.data.createInvoice;
  assert.ok(created.id);
  assert.ok(['PENDING', 'CONFIRMED'].includes(created.status));

  const confirmed = await waitForInvoiceStatus(created.id, 'CONFIRMED', landlordToken);
  assert.equal(confirmed?.status, 'CONFIRMED', 'La Saga debe transicionar la factura a CONFIRMED');
});

test('8. MS-05 + MS-01 Saga camino de compensacion (PENDING -> COMPENSATED) y alerta CRITICAL IoT', async () => {
  assert.ok(sagaPropertyId, 'Se requiere propiedad creada para Saga');

  const mutation = `
    mutation CreateInvoice($input: CreateInvoiceInput!) {
      createInvoice(input: $input) {
        id
        status
      }
    }
  `;

  // Monto > 10000 dispara rechazo iot.meter.rejected desde ms-01 y compensacion en ms-05
  const createOverLimit = await graphqlRequest(
    mutation,
    {
      input: {
        propertyId: sagaPropertyId,
        amount: 15000.0,
        description: `Factura anomala ${RUN_ID}`,
        meterReadingId: `reading-high-${RUN_ID}`,
      },
    },
    landlordToken
  );

  assert.equal(createOverLimit.status, 200);
  assert.ok(!createOverLimit.body.errors, `GraphQL errors: ${JSON.stringify(createOverLimit.body.errors)}`);
  const invoiceId = createOverLimit.body.data.createInvoice.id;

  const compensated = await waitForInvoiceStatus(invoiceId, 'COMPENSATED', landlordToken);
  assert.equal(compensated?.status, 'COMPENSATED', 'La Saga debe compensar la factura a COMPENSATED');
  assert.ok(
    compensated?.compensationReason && compensated.compensationReason.length > 0,
    'La compensacion debe registrar compensationReason'
  );

  // Ingesta de lectura CRITICAL en MS-01 y verificacion en /api/v1/iot/alerts
  const criticalRes = await apiRequest('/api/v1/iot/readings', {
    method: 'POST',
    headers: { Authorization: `Bearer ${landlordToken}` },
    body: JSON.stringify({
      propertyId: sagaPropertyId,
      deviceId: `meter-crit-${RUN_ID}`,
      meterType: 'ELECTRICITY',
      value: 680.0,
      unit: 'kWh',
    }),
  });
  assert.equal(criticalRes.status, 201);
  assert.equal(criticalRes.body.alertLevel, 'CRITICAL');

  const alertsRes = await apiRequest('/api/v1/iot/alerts', {
    headers: { Authorization: `Bearer ${landlordToken}` },
  });
  assert.equal(alertsRes.status, 200);
  assert.ok(alertsRes.body.some((a) => a.id === criticalRes.body.id && a.alertLevel === 'CRITICAL'));

  // Limpieza de propiedad de prueba
  await apiRequest(`/api/v1/properties/${sagaPropertyId}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${landlordToken}` },
  });
});

test('9. Actuator/CircuitBreakers (MS-05), Keycloak OpenID Realm y Jaeger /api/services', async () => {
  const cbRes = await apiRequest('/api/v1/billing/actuator/circuitbreakers');
  assert.equal(cbRes.status, 200);
  assert.ok(cbRes.body && typeof cbRes.body.circuitBreakers === 'object', 'Debe exponer circuitBreakers');
  assert.ok(
    cbRes.body.circuitBreakers.propertyCatalog,
    'El circuit breaker propertyCatalog debe estar registrado en Resilience4j'
  );

  const kcRes = await apiRequest('/auth/realms/roomiesmart/.well-known/openid-configuration');
  assert.equal(kcRes.status, 200);
  assert.match(kcRes.body.issuer, /\/realms\/roomiesmart/);
  assert.ok(kcRes.body.token_endpoint, 'Keycloak debe exponer token_endpoint');
  assert.ok(kcRes.body.jwks_uri, 'Keycloak debe exponer jwks_uri');

  const jaegerRes = await fetch(`${JAEGER_URL}/api/services`, {
    headers: { Accept: 'application/json' },
  });
  assert.equal(jaegerRes.status, 200);
  const jaegerBody = await jaegerRes.json();
  assert.ok(Array.isArray(jaegerBody.data), 'Jaeger debe responder listado de servicios en data[]');
  const expectedServices = [
    'ms-03-identity-auth',
    'ms-04-property-catalog',
    'ms-05-billing',
    'ms-01-iot-ingestion',
  ];
  assert.ok(
    jaegerBody.data.some((svc) => expectedServices.includes(svc)),
    `Jaeger debe registrar al menos un microservicio OTel. Recibido: ${JSON.stringify(jaegerBody.data)}`
  );
});
