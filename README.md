# OCR Lab

Extract English text from images. The browser uploads an image to Next.js, a Route Handler forwards it to FastAPI, and RapidOCR runs PP-OCRv6 on the CPU with ONNX Runtime.

## Run locally

Install Node.js 24, pnpm 12.4.2, and uv. The backend uses Python 3.12, which uv can install if needed.

```bash
pnpm install --frozen-lockfile
pnpm dev
```

Open [localhost:3000](http://localhost:3000). Choose or drop a JPG, PNG, or WebP image, or select **Use sample image** to load the sample receipt. Then select **Extract text**. The API accepts one still image at a time, up to 10 MB and 16 megapixels. You can copy the extracted text or download it as a TXT file.

The backend runs at [127.0.0.1:8000](http://127.0.0.1:8000), with [API documentation](http://127.0.0.1:8000/docs) at `/docs`. Set `OCR_API_URL` if the backend runs elsewhere. The API returns text, coordinates, confidence scores, and OCR time in the same response. The app keeps no history of uploads or results.

The recognizer uses PP-OCRv6 Medium with the English language setting. Confidence scores come from the model. Compare the result with the original image when accuracy matters.

```bash
pnpm check
pnpm build
```

`pnpm build` checks the production build of the Next.js app. Both services include Dockerfiles, and the root of the repo has the Compose configuration.

## Docker and EC2

`apps/web/Dockerfile` uses the repository root as its build context. `apps/api/Dockerfile` uses `apps/api`. Compose runs two images and connects to FastAPI through the `api` service name. By default, the frontend binds to the host's loopback interface.

Once the images are in ECR and the EC2 host is authenticated to the registry with an IAM role that can pull them, set the image tags in an `.env` file on EC2.

```env
OCR_WEB_IMAGE=ACCOUNT.dkr.ecr.REGION.amazonaws.com/ocr-web:TAG
OCR_API_IMAGE=ACCOUNT.dkr.ecr.REGION.amazonaws.com/ocr-api:TAG
```

```bash
docker compose pull
docker compose up -d --no-build
```

To access the lab over SSH, run `ssh -L 3000:127.0.0.1:3000 ec2-user@HOST` on your local machine, using the SSH username for your AMI. Then open [localhost:3000](http://localhost:3000).
