#!/bin/bash

set -euo pipefail

if [[ $# -ne 1 || -z $1 ]]; then
  echo "Usage: bash scripts/pull-image.sh <image-tag>" >&2
  exit 1
fi

export TAG="$1"
export AWS_REGION="${AWS_REGION:-us-east-1}"
export ACCOUNT_ID="$(aws sts get-caller-identity --query Account --output text)"
export ECR="$ACCOUNT_ID.dkr.ecr.$AWS_REGION.amazonaws.com"
export OCR_WEB_IMAGE="$ECR/ocr-web:$TAG"
export OCR_API_IMAGE="$ECR/ocr-api:$TAG"
export OCR_BIND_ADDRESS="0.0.0.0"

cd "$(dirname "${BASH_SOURCE[0]}")/.."

aws ecr get-login-password --region "$AWS_REGION" | docker login --username AWS --password-stdin "$ECR"

docker compose pull
docker compose up -d --no-build --wait