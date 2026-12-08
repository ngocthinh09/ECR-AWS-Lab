#!/bin/bash

export AWS_REGION=us-east-1

if ACCOUNT_ID=$(aws sts get-caller-identity --query Account --output text) && [[ "$ACCOUNT_ID" =~ ^[0-9]{12}$ ]]; then
    export ECR="${ACCOUNT_ID}.dkr.ecr.${AWS_REGION}.amazonaws.com"
    printf 'ECR registry: %s\n' "$ECR"

    (
        set -o pipefail
        aws ecr get-login-password --region "$AWS_REGION" | docker login --username AWS --password-stdin "$ECR"
    )
else
    unset ECR
    echo "Could not determine the AWS account ID. Check your AWS CLI credentials." >&2
fi