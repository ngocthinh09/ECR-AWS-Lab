# OCR Lab TODO List

## OCR features

- [ ] **Review and edit extracted text.** Flag low-confidence lines for review. Selecting a line should highlight its box on the original image. Let users edit or restore each line, then copy or download the edited text. Keep edits in the browser for the first version.
- [ ] **Process multiple images.** Let users select several images, see progress and errors for each file, and download each result. Start by sending images one at a time through the existing OCR endpoint.
- [ ] **Support multi-page PDFs.** Start with a page limit, show results by page, and offer a combined TXT download. Add background jobs and polling so users can follow longer runs. Consider webhooks when another system needs to receive the results.
- [ ] **Benchmark OCR on EC2.** Use a fixed image set with expected text to measure accuracy, processing time, and memory use. Record the instance type and model settings so runs can be compared. Compare Small and Medium before changing the default model.

## Deployment

- [ ] **Add Nginx to Docker Compose.** Keep the proxy configuration under `deploy/nginx/` and mount it read-only. Publish port 80 through Nginx, proxy to `web:3000`, and keep the web and API ports inside the Compose network on EC2. Remove the EC2 security group's inbound port 3000 rule after verifying the proxy.
- [ ] **Automate image builds and pushes.** Use GitHub Actions and AWS OIDC to build both `linux/amd64` images and push them to ECR under the same Git SHA tag. Verify the tag exists in both repositories before deploying.
- [ ] **Automate EC2 deployment.** Enable AWS Systems Manager on the instance and use Run Command to check out the intended commit and invoke `scripts/pull-image.sh` with the published tag. Validate Nginx configuration with `nginx -t` before reloading. Verify the app through Nginx after deployment and keep the previous commit and image tag handy for rollback.

See the [AWS deployment guide](docs/deploy-aws.md) for the current manual workflow.
