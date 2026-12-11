import http from 'k6/http';
import { check, sleep } from 'k6';

const BASE_URL = (__ENV.BASE_URL || 'http://localhost').replace(/\/+$/, '');
const SUMMARY_PATH = __ENV.SUMMARY_PATH || 'tests/load/summary.json';
const LOAD_PASSWORD = 'Roomie@2026!';

export const options = {
  stages: [
    { duration: '10s', target: 5 },
    { duration: '20s', target: 15 },
    { duration: '10s', target: 0 },
  ],
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<1500'],
  },
};

export function setup() {
  const runId = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  const email = `load.landlord.${runId}@roomiesmart.test`;

  const registerRes = http.post(
    `${BASE_URL}/api/v1/auth/register`,
    JSON.stringify({
      email,
      password: LOAD_PASSWORD,
      fullName: 'Load Test Landlord',
      role: 'LANDLORD',
    }),
    {
      headers: { 'Content-Type': 'application/json' },
      tags: { endpoint: 'setup_register' },
    }
  );

  check(registerRes, {
    'setup register status is 201': (r) => r.status === 201,
  });

  const accessToken = registerRes.json('accessToken');

  if (accessToken) {
    http.post(
      `${BASE_URL}/api/v1/properties`,
      JSON.stringify({
        title: `Departamento Load ${runId}`,
        description: 'Semilla inicial para pruebas de carga k6',
        price: 1100,
        city: 'Bogota',
        address: 'Carrera 15 #90-20',
        rooms: 2,
        available: true,
      }),
      {
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        tags: { endpoint: 'setup_seed_property' },
      }
    );
  }

  return { email, password: LOAD_PASSWORD, accessToken };
}

export default function (data) {
  const authHeaders = {
    Authorization: `Bearer ${data.accessToken}`,
    Accept: 'application/json',
  };

  // 1. Consulta general del catalogo de propiedades
  const listRes = http.get(`${BASE_URL}/api/v1/properties`, {
    headers: authHeaders,
    tags: { endpoint: 'list_properties' },
  });
  check(listRes, {
    'list properties status 200': (r) => r.status === 200,
  });

  // 2. Consulta filtrada por ciudad y precio maximo
  const filterRes = http.get(
    `${BASE_URL}/api/v1/properties?city=Bogota&maxPrice=2000`,
    {
      headers: authHeaders,
      tags: { endpoint: 'filter_properties' },
    }
  );
  check(filterRes, {
    'filter properties status 200': (r) => r.status === 200,
  });

  // 3. Validacion de sesion JWT en MS-03
  const validateRes = http.get(`${BASE_URL}/api/v1/auth/validate`, {
    headers: authHeaders,
    tags: { endpoint: 'validate_token' },
  });
  check(validateRes, {
    'validate token status 200': (r) => r.status === 200,
  });

  // 4. Flujo de login realista (1 de cada 5 iteraciones por VU para reflejar sesiones reales)
  if (__ITER % 5 === 0) {
    const loginRes = http.post(
      `${BASE_URL}/api/v1/auth/login`,
      JSON.stringify({
        email: data.email,
        password: data.password,
      }),
      {
        headers: { 'Content-Type': 'application/json' },
        tags: { endpoint: 'login' },
      }
    );
    check(loginRes, {
      'login status 200': (r) => r.status === 200,
      'login returns accessToken': (r) => Boolean(r.json('accessToken')),
    });
  }

  sleep(0.5);
}

export function handleSummary(data) {
  return {
    [SUMMARY_PATH]: JSON.stringify(data, null, 2),
  };
}
