#!/bin/bash
set -euo pipefail

for repo in ocr-web ocr-api; do
    printf '\n=== %s (us-east-1) ===\n' "$repo"
    aws ecr describe-images --region us-east-1 --repository-name "$repo" --no-cli-pager
done
