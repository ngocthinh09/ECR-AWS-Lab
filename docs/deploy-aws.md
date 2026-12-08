# Deploy OCR Lab to Amazon EC2 with Amazon ECR

Build the Next.js and FastAPI images on your computer, publish both to private ECR repositories, and run them with Docker Compose on an Ubuntu EC2 instance. The lab uses one AWS account and **US East (N. Virginia), `us-east-1`**. The publishing scripts use this Region and build for `linux/amd64`.

| Where | Identity and purpose |
| --- | --- |
| AWS Console setup | An administrator creates the IAM group, user, and EC2 role. |
| Your computer and the EC2 launch wizard | The lab IAM user creates ECR repositories, publishes images, and launches the instance. |
| Inside EC2 | The instance assumes its IAM role to pull images from ECR. |

You need an AWS account with access to IAM, EC2, and ECR, plus Git, AWS CLI v2, and Docker with Buildx on your computer. The example IAM names are yours to choose. Keep the same role name when creating the role and writing its IAM policy. AWS may charge for the instance, storage, public IPv4 address, and ECR image storage. See [EC2 pricing](https://aws.amazon.com/ec2/pricing/), [VPC pricing](https://aws.amazon.com/vpc/pricing/), and [ECR pricing](https://aws.amazon.com/ecr/pricing/).

## 1. Create the lab IAM user and group

**AWS Console · administrator**

1. Go to **IAM → User groups → Create group** and name it `AIO-MLOps`. Under **Attach permissions policies**, select `AmazonEC2FullAccess` and `AmazonEC2ContainerRegistryFullAccess`, then create the group. These AWS managed policies reproduce the lab setup and give broad access to EC2 and ECR.
2. Go to **IAM → Users → Create user** and use a name such as `ocr-lab-user`. Enable AWS Management Console access, choose the IAM user option if the wizard asks how to provide access, and set an initial password. On **Set permissions**, choose **Add user to group** and select `AIO-MLOps`. Record the IAM user sign-in URL and sign in with the new user when instructed below.
3. To let the user create their own CLI key in the next step, open **IAM → User groups → AIO-MLOps → Permissions → Add permissions → Create inline policy**. In the **JSON** editor, paste the policy below, replacing `ACCOUNT_ID` with your 12-digit AWS account ID. Save it as `AllowOwnAccessKeys`. Keep `${aws:username}` literal so AWS resolves it for each group member. These instructions use the default IAM user path.

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": ["iam:GetUser", "iam:ListAccessKeys", "iam:CreateAccessKey"],
      "Resource": "arn:aws:iam::ACCOUNT_ID:user/${aws:username}"
    }
  ]
}
```

See [Create an IAM user](https://docs.aws.amazon.com/IAM/latest/UserGuide/id_users_create.html) and [Permissions to manage access keys](https://docs.aws.amazon.com/IAM/latest/UserGuide/access-keys_required-permissions.html).

## 2. Configure the AWS CLI on your computer

**AWS Console · lab IAM user**

Sign in as `ocr-lab-user`. In the top-right menu, choose **Security credentials → Access keys → Create access key**. Select **Command Line Interface (CLI)** and follow the prompts. You can leave the optional description blank. Save the secret access key when it is displayed. The console only shows it at creation time. Keep the credentials out of Git and EC2 user data. See [Create your own access key](https://docs.aws.amazon.com/IAM/latest/UserGuide/access-key-self-managed.html).

**Your computer**

```bash
aws configure --profile ocr-lab
export AWS_PROFILE=ocr-lab
aws sts get-caller-identity
```

In `aws configure`, enter the key ID and secret when prompted, set the default Region to `us-east-1`, and use `json` for the output format. The identity check should show your account and an ARN ending in `user/ocr-lab-user` (or the name you chose). If it shows another identity, check the selected profile and any AWS credential environment variables before continuing. Export the profile again if you open a new terminal.

## 3. Create the ECR repositories and publish both images

**Your computer · lab IAM user profile**

```bash
git clone https://github.com/ngocthinh09/ECR-AWS-Lab.git
cd ECR-AWS-Lab

bash scripts/create-private-repository.sh
bash scripts/login-ecr.sh
bash scripts/build-image.sh
bash scripts/describe-ecr-images.sh
```

Run each script from the repository root and check its output before proceeding. Build from committed source so the Git SHA tag identifies the code in the images.

| Script | What to check |
| --- | --- |
| [`create-private-repository.sh`](../scripts/create-private-repository.sh) | Creates private repositories `ocr-web` and `ocr-api` with immutable tags and skips existing repositories. |
| [`login-ecr.sh`](../scripts/login-ecr.sh) | Prints your ECR registry address and Docker reports `Login Succeeded`. |
| [`build-image.sh`](../scripts/build-image.sh) | Prints `Image tag: <short Git SHA>` and builds and pushes both `linux/amd64` images. Check both build outputs for a successful push. |
| [`describe-ecr-images.sh`](../scripts/describe-ecr-images.sh) | Lists image details for both repositories. Verify the build tag appears under `imageTags` for both. |

Record the tag printed by the build script. Use that tag on EC2 even if the Git branch advances before you deploy. ECR may also show untagged manifests or build attestations. You can check the same tag under **ECR → Private repositories → ocr-web or ocr-api → Images**. Immutable tags prevent overwriting an existing tag. Reuse the existing images if both are already published for that commit.

Both repositories in this example show the tag `a599f7d`. Look for the tag printed by your own build in the **Image tags** column of each repository.

![ECR Images tab for the ocr-web repository showing the example tag a599f7d](../images/ecr-ocr-web-image.png)

![ECR Images tab for the ocr-api repository showing the same example tag a599f7d](../images/ecr-ocr-api-image.png)

See [ECR registry authentication](https://docs.aws.amazon.com/AmazonECR/latest/userguide/registry_auth.html) and [ECR tag immutability](https://docs.aws.amazon.com/AmazonECR/latest/userguide/image-tag-mutability.html).

## 4. Create the EC2 role and let the IAM user select it

**AWS Console · administrator**

1. Go to **IAM → Roles → Create role**. Choose **AWS service**, select **EC2** as the use case, and attach `AmazonEC2ContainerRegistryReadOnly`.
2. Name the role `EC2-ECR-Role` and create it. On the role page, verify the **Instance profile ARN** is present and **Trust relationships** allows the `ec2.amazonaws.com` service to assume the role.
3. To launch the instance from the lab IAM user session, open **IAM → User groups → AIO-MLOps → Permissions → Add permissions → Create inline policy**. In the **JSON** editor, paste this policy with your own `ACCOUNT_ID` and save it as `AllowPassEC2ECRRole`. Adjust the role ARN if you chose a different name or path.

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": "iam:PassRole",
      "Resource": "arn:aws:iam::ACCOUNT_ID:role/EC2-ECR-Role",
      "Condition": {
        "StringEquals": {
          "iam:PassedToService": "ec2.amazonaws.com"
        }
      }
    },
    {
      "Effect": "Allow",
      "Action": "iam:ListInstanceProfiles",
      "Resource": "*"
    }
  ]
}
```

`iam:ListInstanceProfiles` populates the Console dropdown. `iam:PassRole` lets group members pass the specified role to EC2. The role's ECR policy is what lets the instance pull images. See [Permissions to attach an IAM role](https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/permission-to-pass-iam-roles.html) and [EC2 instance profiles](https://docs.aws.amazon.com/IAM/latest/UserGuide/id_roles_use_switch-role-ec2_instance-profiles.html).

On the role's **Permissions** tab, verify that the summary shows an instance profile ARN and the permissions list shows `AmazonEC2ContainerRegistryReadOnly`.

![EC2-ECR-Role showing its instance profile ARN and the AmazonEC2ContainerRegistryReadOnly policy](../images/ec2-role-permissions.png)

After completing the IAM setup, the **AIO-MLOps** group shows two managed policies and two inline policies, including `AllowPassEC2ECRRole`.

![AIO-MLOps group showing both managed policies, AllowOwnAccessKeys, and AllowPassEC2ECRRole](../images/aio-mlops-group-permissions.png)

## 5. Launch the Ubuntu instance

**AWS Console · lab IAM user**

Open **EC2 → Instances → Launch instances** in `us-east-1`. Use the following settings.

| Setting | Lab configuration |
| --- | --- |
| **Name** | `ocr-lab` |
| **Application and OS Images** | Ubuntu Server LTS with the **64-bit (x86)** architecture |
| **Instance type** | An x86_64 type such as `t3.small` |
| **Key pair** | Select a key pair you have, or create and download a `.pem` key. Keep it outside the repo, for example at `~/.ssh/ocr-lab.pem`. |
| **Network settings** | Select the default VPC and a public subnet if available. Enable **Auto-assign public IP**. The subnet needs a route to an Internet Gateway for this direct IPv4 setup. |
| **Security group** | Allow inbound **SSH (TCP 22)** from **My IP**. To open the web UI directly from your computer, also add **Custom TCP 3000** from **My IP**. Leave outbound access available for software installation and image pulls. |
| **Advanced details → IAM instance profile** | Select `EC2-ECR-Role`. |
| **Advanced details → User data** | Paste the full contents of [`scripts/init-user-data.sh`](../scripts/init-user-data.sh), including the shebang, as plain text. Leave the base64 checkbox clear. |

The screenshot uses `0.0.0.0/0` for both inbound rules to keep the demo setup simple. That source allows connection attempts from any IPv4 address. Choose **My IP** for SSH and, if enabled, the web port when following this lab.

![EC2 inbound rules for SSH on port 22 and Custom TCP on port 3000 with an example source of 0.0.0.0/0](../images/network-port-setup.png)

Under **Advanced details**, select the instance profile that contains the ECR read role.

![EC2 Advanced details with EC2-ECR-Role selected as the IAM instance profile](../images/EC2-ECR-Role-Advanced-Details.png)

![EC2 User data field containing the bootstrap script with the base64 checkbox clear](../images/user-data.png)

The user data script runs during the first boot. It installs and starts Docker, adds `ubuntu` to the Docker group, and installs AWS CLI v2. Select **Launch instance**, wait for the instance to be running, and copy its **Public IPv4 address** from the instance details. See [Launch an EC2 instance](https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/ec2-launch-instance-wizard.html) and [EC2 user data](https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/user-data.html).

## 6. Connect to EC2 and deploy the images

**Your computer**

Replace `PUBLIC_IP` with the instance's public IPv4 address and adjust the key path if needed.

```bash
chmod 400 ~/.ssh/ocr-lab.pem
ssh -i ~/.ssh/ocr-lab.pem ubuntu@PUBLIC_IP
```

**EC2 shell · `ubuntu`**

```bash
cloud-init status --wait
docker --version
docker compose version
aws --version
aws sts get-caller-identity
```

Expect `status: done` and an STS ARN containing `assumed-role/EC2-ECR-Role/`. If this SSH session opened before user data added `ubuntu` to the Docker group, reconnect before running Docker. The AWS CLI on the instance uses temporary credentials from its instance role.

Clone the repository once. If Git is missing on EC2, install it with `sudo apt-get install -y git` after cloud-init finishes. On later deployments, run `git pull --ff-only` from the checkout before running the script. Replace `IMAGE_TAG` below with the tag you verified in **both** ECR repositories.

```bash
git clone https://github.com/ngocthinh09/ECR-AWS-Lab.git ~/ECR-AWS-Lab
cd ~/ECR-AWS-Lab
./scripts/pull-image.sh IMAGE_TAG
docker compose ps
```

[`pull-image.sh`](../scripts/pull-image.sh) logs in to ECR, points both Compose services at the supplied tag, pulls the images, and starts them with `--no-build --wait`. The API should report healthy and the web service should be up with `0.0.0.0:3000->3000/tcp`. Only the web service publishes a port on the host.

## 7. Verify OCR in the browser

With the TCP 3000 rule in place, open `http://PUBLIC_IP:3000` from your computer. Select **Use sample image**, then **Extract text**. Look for `MAPLE COFFEE` and `Total: $9.00` in the result. See the [demo screenshot](../images/demo.png) for the expected layout.

If you kept only the SSH inbound rule, open another terminal on your computer and forward the web port through SSH:

```bash
ssh -i ~/.ssh/ocr-lab.pem -N -L 3001:127.0.0.1:3000 ubuntu@PUBLIC_IP
```

Keep that session open and visit [http://localhost:3001](http://localhost:3001).

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| IAM role is missing in the launch wizard | Confirm the instance profile exists and the lab user can list profiles. If launch is denied when a role is selected, check `iam:PassRole` against the exact role ARN. |
| The bootstrap fails or Docker is unavailable | On EC2, check `cloud-init status --long` and `sudo tail -n 100 /var/log/cloud-init-output.log`. Check outbound internet access and reconnect after bootstrapping if Docker reports a socket permission error. |
| ECR login or pull returns `AccessDenied` | Run `aws sts get-caller-identity` where the command failed. Check the laptop user's ECR permissions for a push or the EC2 role's ECR permissions for a pull. Confirm that the account and Region match the private repositories. |
| ECR reports a missing repository or tag | Run `bash scripts/describe-ecr-images.sh` on your computer. Confirm the tag exists in both repositories and use that exact value when running the deploy script. |
| Public URL times out | On EC2, check `docker compose ps` and `curl -fsS http://127.0.0.1:3000/ >/dev/null`. If the local request works, check the published host address, the current public IPv4, and the TCP 3000 rule on the instance's security group. |
| Git says local changes would be overwritten | Inspect `git diff HEAD -- scripts/pull-image.sh`. If the change is a local edit or a file mode change you want to preserve, stash it with `git stash push -m "EC2 local pull script" -- scripts/pull-image.sh` and retry `git pull --ff-only`. |

## Clean up

When finished, terminate the lab instance if you no longer need it. Check for any retained EBS volumes or Elastic IPs you allocated for the lab. Delete the two ECR repositories only if you no longer need the images for redeploying. Remove the lab user's CLI access key and any IAM users, groups, roles, security groups, or key pairs you created solely for this exercise.
