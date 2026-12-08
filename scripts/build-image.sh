#!/bin/bash

export AWS_REGION=us-east-1
export ECR=069295248521.dkr.ecr.us-east-1.amazonaws.com

git status --short
TAG=$(git rev-parse --short HEAD)
printf 'Image tag: %s\n' "$TAG"


docker buildx build --platform linux/amd64 -f apps/web/Dockerfile -t "$ECR/ocr-web:$TAG" --push .
docker buildx build --platform linux/amd64 -f apps/api/Dockerfile -t "$ECR/ocr-api:$TAG" --push apps/api