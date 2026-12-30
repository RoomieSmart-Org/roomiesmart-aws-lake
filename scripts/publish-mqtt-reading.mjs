#!/usr/bin/env node
/**
 * RoomieSmart — Native MQTT 3.1.1 CLI Publisher (Zero external dependencies)
 *
 * Publishes a smart-meter telemetry reading over TCP MQTT (:1883) to the exact
 * topic subscribed by ms-01-iot-ingestion (roomiesmart/meters/+/reading).
 *
 * Example:
 *   node scripts/publish-mqtt-reading.mjs \
 *     --property 11111111-1111-1111-1111-111111111111 \
 *     --type ELECTRICITY \
 *     --value 142.5 \
 *     --device esp32-quito-01 \
 *     [--host localhost] [--port 1883] [--user guest] [--pass guest]
 */

import net from 'node:net';

const DEFAULT_UNITS = {
  ELECTRICITY: 'kWh',
  WATER: 'm3',
  TEMPERATURE: 'C',
};

const CONNACK_REASONS = {
  0: 'Connection Accepted',
  1: 'Unacceptable protocol version',
  2: 'Identifier rejected',
  3: 'Server unavailable',
  4: 'Bad username or password',
  5: 'Not authorized',
};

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
  node scripts/publish-mqtt-reading.mjs \\
    --property <UUID> \\
    --type <ELECTRICITY|WATER|TEMPERATURE> \\
    --value <NUMERO> \\
    --device <DEVICE_ID> \\
    [--unit <kWh|m3|C>] \\
    [--host localhost] \\
    [--port 1883] \\
    [--user <MQTT_USERNAME|RABBITMQ_USERNAME|guest>] \\
    [--pass <MQTT_PASSWORD|RABBITMQ_PASSWORD|guest>]`);
}

function encodeUtf8(str) {
  const buf = Buffer.from(str, 'utf8');
  const len = Buffer.alloc(2);
  len.writeUInt16BE(buf.length, 0);
  return Buffer.concat([len, buf]);
}

function encodeRemainingLength(length) {
  const bytes = [];
  let x = length;
  do {
    let encodedByte = x % 128;
    x = Math.floor(x / 128);
    if (x > 0) {
      encodedByte |= 0x80;
    }
    bytes.push(encodedByte);
  } while (x > 0);
  return Buffer.from(bytes);
}

function buildConnectPacket({ clientId, username, password, keepAlive = 30 }) {
  const protocolName = encodeUtf8('MQTT');
  const protocolLevel = Buffer.from([0x04]); // MQTT 3.1.1

  let connectFlags = 0x02; // Clean session
  const payloadParts = [encodeUtf8(clientId)];

  if (username) {
    connectFlags |= 0x80;
    payloadParts.push(encodeUtf8(username));
    if (password !== undefined && password !== null) {
      connectFlags |= 0x40;
      payloadParts.push(encodeUtf8(password));
    }
  }

  const keepAliveBuf = Buffer.alloc(2);
  keepAliveBuf.writeUInt16BE(keepAlive, 0);

  const variableHeader = Buffer.concat([
    protocolName,
    protocolLevel,
    Buffer.from([connectFlags]),
    keepAliveBuf,
  ]);
  const payload = Buffer.concat(payloadParts);
  const body = Buffer.concat([variableHeader, payload]);

  return Buffer.concat([
    Buffer.from([0x10]), // CONNECT
    encodeRemainingLength(body.length),
    body,
  ]);
}

function buildPublishQos0Packet(topic, message) {
  const topicBuf = encodeUtf8(topic);
  const payloadBuf = Buffer.from(message, 'utf8');
  const body = Buffer.concat([topicBuf, payloadBuf]);
  return Buffer.concat([
    Buffer.from([0x30]), // PUBLISH, QoS 0, DUP 0, RETAIN 0
    encodeRemainingLength(body.length),
    body,
  ]);
}

function buildDisconnectPacket() {
  return Buffer.from([0xe0, 0x00]); // DISCONNECT
}

async function publishMqtt({ host, port, username, password, topic, payloadJson }) {
  return new Promise((resolve, reject) => {
    const clientId = `roomiesmart-cli-${process.pid}-${Date.now().toString(36)}`;
    const socket = net.createConnection({ host, port });
    let rxBuffer = Buffer.alloc(0);
    let settled = false;

    const fail = (err) => {
      if (!settled) {
        settled = true;
        socket.destroy();
        reject(err);
      }
    };

    const succeed = () => {
      if (!settled) {
        settled = true;
        resolve();
      }
    };

    socket.setTimeout(8000, () => {
      fail(new Error(`Timeout conectando al broker MQTT en ${host}:${port}`));
    });

    socket.on('error', (err) => {
      fail(new Error(`Error TCP conectando a ${host}:${port}: ${err.message}`));
    });

    socket.on('connect', () => {
      const connectPkt = buildConnectPacket({ clientId, username, password });
      socket.write(connectPkt);
    });

    socket.on('data', (chunk) => {
      rxBuffer = Buffer.concat([rxBuffer, chunk]);
      if (rxBuffer.length < 4) {
        return;
      }

      const packetType = rxBuffer[0];
      const remainingLength = rxBuffer[1];
      const returnCode = rxBuffer[3];

      if (packetType !== 0x20 || remainingLength !== 2) {
        fail(new Error(`Respuesta inesperada del broker MQTT (byte0=0x${packetType.toString(16)})`));
        return;
      }

      if (returnCode !== 0x00) {
        const reason = CONNACK_REASONS[returnCode] || `Code ${returnCode}`;
        fail(new Error(`CONNACK rechazado por el broker MQTT: ${reason}`));
        return;
      }

      const publishPkt = buildPublishQos0Packet(topic, payloadJson);
      const disconnectPkt = buildDisconnectPacket();

      socket.write(Buffer.concat([publishPkt, disconnectPkt]), (writeErr) => {
        if (writeErr) {
          fail(writeErr);
          return;
        }
        socket.end(() => succeed());
      });
    });
  });
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    printUsage();
    process.exit(0);
  }

  const propertyId = args.property;
  const meterType = (args.type || '').toUpperCase();
  const numericValue = Number(args.value);
  const deviceId = args.device || 'esp32-meter-01';
  const host = args.host || process.env.MQTT_HOST || 'localhost';
  const port = Number(args.port || process.env.MQTT_PORT || 1883);
  const username =
    args.user ??
    process.env.MQTT_USERNAME ??
    process.env.RABBITMQ_USERNAME ??
    'guest';
  const password =
    args.pass ??
    process.env.MQTT_PASSWORD ??
    process.env.RABBITMQ_PASSWORD ??
    'guest';

  const uuidRegex =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  if (!propertyId || !uuidRegex.test(propertyId)) {
    printUsage();
    throw new Error('Debes indicar --property con un UUID válido.');
  }
  if (!Object.hasOwn(DEFAULT_UNITS, meterType)) {
    printUsage();
    throw new Error('Debes indicar --type con ELECTRICITY, WATER o TEMPERATURE.');
  }
  if (!Number.isFinite(numericValue)) {
    printUsage();
    throw new Error('Debes indicar --value con un número válido.');
  }
  if (!Number.isInteger(port) || port <= 0 || port > 65535) {
    throw new Error(`Puerto MQTT inválido: ${args.port}`);
  }

  const unit = args.unit || DEFAULT_UNITS[meterType];
  const topic = `roomiesmart/meters/${deviceId}/reading`;
  const payloadObj = {
    propertyId,
    deviceId,
    meterType,
    value: numericValue,
    unit,
    recordedAt: new Date().toISOString(),
  };
  const payloadJson = JSON.stringify(payloadObj);

  await publishMqtt({ host, port, username, password, topic, payloadJson });

  console.log('=== Publicación MQTT 3.1.1 completada ===');
  console.log(`Broker   : tcp://${host}:${port} (usuario: ${username})`);
  console.log(`Tópico   : ${topic}`);
  console.log(`Payload  : ${payloadJson}`);
  console.log('Estado   : CONNACK OK -> PUBLISH QoS 0 enviado -> DISCONNECT limpio');
}

main().catch((err) => {
  console.error(`[ERROR MQTT] ${err.message}`);
  process.exit(1);
});
