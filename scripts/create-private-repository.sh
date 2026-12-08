#!/bin/bash
set -euo pipefail

region=us-east-1

for repo in ocr-web ocr-api; do
    if result=$(aws ecr describe-repositories --region "$region" --repository-names "$repo" 2>&1); then
        printf 'Repository %s already exists.\n' "$repo"
        continue
    fi

    if [[ "$result" != *RepositoryNotFoundException* ]]; then
        printf 'Could not check repository %s: %s\n' "$repo" "$result" >&2
        exit 1
    fi

    if result=$(aws ecr create-repository --region "$region" --repository-name "$repo" --image-tag-mutability IMMUTABLE 2>&1); then
        printf 'Created %s with immutable tags.\n' "$repo"
    elif [[ "$result" == *RepositoryAlreadyExistsException* ]]; then
        printf 'Repository %s already exists.\n' "$repo"
    else
        printf 'Could not create repository %s: %s\n' "$repo" "$result" >&2
        exit 1
    fi
done
