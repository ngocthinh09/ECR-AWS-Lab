#!/bin/bash

export AWS_REGION=us-east-1
export ACCOUNT_ID="$(aws sts get-caller-identity --query Account --output text)"
export ECR="${ACCOUNT_ID}.dkr.ecr.${AWS_REGION}.amazonaws.com"

git status --short
TAG=$(git rev-parse --short HEAD)
printf 'Image tag: %s\n' "$TAG"


docker buildx build --platform linux/amd64 -f apps/web/Dockerfile -t "$ECR/ocr-web:$TAG" --push .
docker buildx build --platform linux/amd64 -f apps/api/Dockerfile -t "$ECR/ocr-api:$TAG" --push apps/api