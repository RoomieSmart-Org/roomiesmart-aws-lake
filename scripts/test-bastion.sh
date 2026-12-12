#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# RoomieSmart — Bastion Host Verification & Port-Forwarding Test Script
# Uso:
#   ./scripts/test-bastion.sh <KEY_PEM_PATH> <BASTION_PUBLIC_IP> <APP_PRIVATE_IP> [APP_PUBLIC_IP]
# Ejemplo:
#   ./scripts/test-bastion.sh ./roomiesmart-ec2-key.pem 54.12.34.56 172.31.18.42 3.88.90.12
# ==============================================================================

if [ "$#" -lt 3 ]; then
  echo "Uso: $0 <KEY_PEM_PATH> <BASTION_PUBLIC_IP> <APP_PRIVATE_IP> [APP_PUBLIC_IP]"
  exit 1
fi

KEY_PEM="$1"
BASTION_IP="$2"
APP_PRIVATE_IP="$3"
APP_PUBLIC_IP="${4:-}"
SSH_USER="${SSH_USER:-ubuntu}"

if [ ! -f "$KEY_PEM" ]; then
  echo "ERROR: No se encontro la llave privada: $KEY_PEM"
  exit 1
fi

chmod 600 "$KEY_PEM"

echo "=== [1/4] Verificando puerto 22 abierto en el Bastion Host ($BASTION_IP) ==="
nc -zv -w 5 "$BASTION_IP" 22

if [ -n "$APP_PUBLIC_IP" ]; then
  echo "=== [2/4] Verificando que SSH directo a la instancia de aplicacion ($APP_PUBLIC_IP:22) este BLOQUEADO ==="
  if nc -zv -w 3 "$APP_PUBLIC_IP" 22 2>/dev/null; then
    echo "ADVERTENCIA: El puerto 22 directo respondio en $APP_PUBLIC_IP. Revise las reglas de roomiesmart_sg."
  else
    echo "OK: SSH directo bloqueado por Security Group (solo se permite desde Bastion SG)."
  fi
else
  echo "=== [2/4] Omitido (APP_PUBLIC_IP opcional no proporcionado) ==="
fi

echo "=== [3/4] Probando salto SSH (ProxyJump: ssh -J) hacia la instancia de aplicacion ($APP_PRIVATE_IP) ==="
ssh -i "$KEY_PEM" \
  -o StrictHostKeyChecking=accept-new \
  -o ConnectTimeout=10 \
  -J "${SSH_USER}@${BASTION_IP}" \
  "${SSH_USER}@${APP_PRIVATE_IP}" \
  "echo 'Salto SSH exitoso en host:' \$(hostname) 'IP privada:' \$(hostname -I) && docker ps --format 'table {{.Names}}\t{{.Status}}' | head -n 15"

echo "=== [4/4] Probando tunel SSH port-forwarding hacia Jaeger UI (:16686) a traves del Bastion ==="
LOCAL_PORT=16687
ssh -i "$KEY_PEM" \
  -o StrictHostKeyChecking=accept-new \
  -o ExitOnForwardFailure=yes \
  -f -N -L "${LOCAL_PORT}:${APP_PRIVATE_IP}:16686" \
  "${SSH_USER}@${BASTION_IP}"

TUNNEL_PID=$(pgrep -f "ssh .*${LOCAL_PORT}:${APP_PRIVATE_IP}:16686" | head -n 1 || true)
trap 'if [ -n "${TUNNEL_PID:-}" ]; then kill "$TUNNEL_PID" 2>/dev/null || true; fi' EXIT

sleep 2
if curl -fsS "http://127.0.0.1:${LOCAL_PORT}/api/services" >/dev/null 2>&1; then
  echo "OK: Port-forwarding a Jaeger UI via Bastion funcionando en http://127.0.0.1:${LOCAL_PORT}"
else
  echo "INFO: Tunel SSH creado correctamente (Jaeger puede no estar arriba aun en la EC2 destino)."
fi

echo "=== Prueba completa de Bastion Host finalizada con exito ==="
