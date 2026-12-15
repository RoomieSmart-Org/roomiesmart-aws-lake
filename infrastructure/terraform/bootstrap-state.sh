#!/usr/bin/env bash
set -euo pipefail

REGION="${AWS_REGION:-us-east-1}"
AWS_ACCOUNT_ID="$(aws sts get-caller-identity --query Account --output text)"
BUCKET_NAME="roomiesmart-tfstate-${AWS_ACCOUNT_ID}"

echo "Verificando bucket de estado remoto Terraform: ${BUCKET_NAME} (${REGION})..."

if aws s3api head-bucket --bucket "${BUCKET_NAME}" >/dev/null 2>&1; then
  echo "El bucket ${BUCKET_NAME} ya existe. Asegurando configuracion de seguridad..."
else
  echo "Creando bucket ${BUCKET_NAME} en ${REGION}..."
  if [ "${REGION}" = "us-east-1" ]; then
    aws s3api create-bucket \
      --bucket "${BUCKET_NAME}" \
      --region "${REGION}"
  else
    aws s3api create-bucket \
      --bucket "${BUCKET_NAME}" \
      --region "${REGION}" \
      --create-bucket-configuration "LocationConstraint=${REGION}"
  fi
fi

echo "Activando versionado en ${BUCKET_NAME}..."
aws s3api put-bucket-versioning \
  --bucket "${BUCKET_NAME}" \
  --versioning-configuration Status=Enabled

echo "Activando cifrado SSE-S3 (AES256) en ${BUCKET_NAME}..."
aws s3api put-bucket-encryption \
  --bucket "${BUCKET_NAME}" \
  --server-side-encryption-configuration '{"Rules":[{"ApplyServerSideEncryptionByDefault":{"SSEAlgorithm":"AES256"}}]}'

echo "Bloqueando acceso publico en ${BUCKET_NAME}..."
aws s3api put-public-access-block \
  --bucket "${BUCKET_NAME}" \
  --public-access-block-configuration BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true

echo ""
echo "=================================================================="
echo "Backend remoto S3 listo: s3://${BUCKET_NAME}"
echo "=================================================================="
echo ""
echo "Inicializar Terraform para QA:"
echo "  terraform init -reconfigure \\"
echo "    -backend-config=\"bucket=${BUCKET_NAME}\" \\"
echo "    -backend-config=\"key=roomiesmart/qa/terraform.tfstate\" \\"
echo "    -backend-config=\"region=${REGION}\""
echo "  terraform plan -var-file=qa.tfvars"
echo ""
echo "Inicializar Terraform para PROD:"
echo "  terraform init -reconfigure \\"
echo "    -backend-config=\"bucket=${BUCKET_NAME}\" \\"
echo "    -backend-config=\"key=roomiesmart/prod/terraform.tfstate\" \\"
echo "    -backend-config=\"region=${REGION}\""
echo "  terraform plan -var-file=prod.tfvars"
echo ""
