# OCR Lab

Extract English text from images and compare each line with the original. OCR Lab runs on the CPU and doubles as a deployment exercise for Amazon ECR and EC2.

![OCR Lab showing the sample receipt, detected text boxes, and eight extracted lines with confidence scores](images/demo.png)

## Quick start

You need Git and Docker with the Compose plugin. The images build from source on your machine.

```bash
git clone https://github.com/ngocthinh09/ECR-AWS-Lab.git
cd ECR-AWS-Lab
docker compose up --build -d --wait
```

Open [http://localhost:3000](http://localhost:3000). Select **Use sample image**, then **Extract text**. The results should include `MAPLE COFFEE` and `Total: $9.00`. Select a result to highlight its text box, or copy the text or download it as a TXT file.

You can also upload one still JPG, PNG, or WebP image at a time, up to 10 MB and 16 megapixels. The app keeps no upload or result history.

To inspect or stop the stack, run these commands from the repository root.

```bash
docker compose ps
docker compose logs --tail=50 web api
docker compose down
```

## Architecture

```text
Browser → Next.js route handler → FastAPI → RapidOCR
```

The [web service](apps/web/) forwards the image to the [API service](apps/api/). RapidOCR uses the English PP-OCRv6 Small recognizer with ONNX Runtime and returns text, bounding boxes, confidence scores, and inference time. In [Compose](compose.yaml), the API is internal at `http://api:8000` and the web service is available on the host at `127.0.0.1:3000` by default.

## Development

Install Node.js 24, pnpm 12.4.2, and uv. The backend uses Python 3.12, which uv can install when needed.

From the repository root, install the dependencies and start development:

```bash
pnpm install --frozen-lockfile
pnpm dev
```

Turborepo starts the web app on [localhost:3000](http://localhost:3000) and FastAPI on port 8000, with [interactive API docs](http://127.0.0.1:8000/docs). Stop the Compose stack first if it is already using port 3000. Set `OCR_API_URL` when the web app needs to reach a different API address.

```bash
pnpm check
pnpm build
```

## Deploy to AWS

Build and push the two images to private Amazon ECR repositories, then run the same Compose stack on an Ubuntu EC2 instance. The [AWS deployment guide](docs/deploy-aws.md) walks through IAM, ECR, EC2, the repository scripts, and an OCR smoke test.
