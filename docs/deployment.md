
# Cloud Deployment (AWS Elastic Beanstalk)

The application ships with a Dockerfile, making it straightforward to deploy on a managed container service. The walkthrough below targets **AWS Elastic Beanstalk**, using a single-instance environment that fits within the AWS Free Tier (t2.micro or t3.micro) as long as you stay within the 750 free hours each month.

## Prerequisites

- AWS account with permissions for ECR (Elastic Container Registry), Elastic Beanstalk, and IAM
- AWS CLI v2 configured with your credentials (`aws configure`)
- Docker installed locally
- A unique image name for the Sudoku service (e.g., `sudoku-app`)
- Elastic Beanstalk CLI (`pip install awsebcli`) – optional but recommended

## Pre-deployment Checklist

Before pushing a new image, run through the following local checks:

- `npm test` to ensure unit and E2E suites pass.
- `npm run docker:build` to build the production image.
- `docker run -d --rm -p 3000:3000 sudoku-app` and `curl http://localhost:3000/api/puzzle` to smoke-test the container.
- `docker stop <container-id>` to clean up the container afterwards.

## 1. Build the Container Image

```bash
docker build -t sudoku-app .
```

## 2. Create (or Reuse) an ECR Repository

```bash
aws ecr create-repository --repository-name sudoku-app --region <aws-region>
```

Note the repository URI in the response, e.g. `<account-id>.dkr.ecr.<aws-region>.amazonaws.com/sudoku-app`.

## 3. Authenticate Docker to ECR

```bash
aws ecr get-login-password --region <aws-region>   | docker login --username AWS --password-stdin <account-id>.dkr.ecr.<aws-region>.amazonaws.com
```

Replace the account ID and region with your own values.

## 4. Tag and Push the Image...

```bash
IMAGE_URI=<account-id>.dkr.ecr.<aws-region>.amazonaws.com/sudoku-app:latest

docker tag sudoku-app:latest "$IMAGE_URI"
docker push "$IMAGE_URI"
```


### Skipping ECR (bundle the Docker project)

If you prefer to keep everything within Elastic Beanstalk, create a ZIP that contains `Dockerfile`, `.dockerignore`, and the `src/`, `public/`, `data/`, and `package*.json` files. Upload it to S3 and use it as the application version source bundle. Elastic Beanstalk will build the container image on the EC2 instance using your Dockerfile, which avoids the need for a separate ECR image.

## 5. Create an Elastic Beanstalk Environment

### Option A – Using the Elastic Beanstalk CLI

```bash
eb init --platform "Docker" --region <aws-region>
# Select "Existing application" or create a new one (e.g. sudoku-app)

eb create sudoku-app-env --single --instance_type t2.micro --envvars PORT=3000,IMAGE_URI=$IMAGE_URI
```

Place a file `.ebextensions/options.config` with the following content to point the environment to the ECR image:

```yaml
option_settings:
  aws:elasticbeanstalk:container:docker:
    Image: ${IMAGE_URI}
```

Deploy updates with `eb deploy`.

### Option B – Using the AWS Console

1. Open Elastic Beanstalk → “Create environment”.
2. Choose “Web server environment” → Platform “Docker”.
3. Under “Application code”, select “Upload your code”, then “Provide more options” → “Dockerrun.aws.json (v1)”.
4. Upload a file with: 

   ```json
   {
     "Image": {
       "Name": "<account-id>.dkr.ecr.<aws-region>.amazonaws.com/sudoku-app:latest",
       "Update": "true"
     },
     "Ports": [
       { "ContainerPort": "3000" }
     ]
   }
   ```

5. Under “Capacity”, choose “Single instance” and pick `t2.micro` (or `t3.micro` if eligible) to stay within free tier.
6. Create/assign the Elastic Beanstalk service role and instance profile when prompted (default names: `aws-elasticbeanstalk-service-role` and `aws-elasticbeanstalk-ec2-role`).

## 6. Validate the Deployment

- Wait for the environment health to show **Green**.
- Open the Elastic Beanstalk URL (e.g., `http://sudoku-app-env.eba-xyz.us-east-1.elasticbeanstalk.com`).
- You should see the Sudoku interface and server-side validation in action.

## Environment Variables and Configuration

- `PORT` defaults to `3000`. Beanstalk forwards traffic from port 80 to the container port for you.
- `NODE_ENV` is set to `production` in the container entrypoint.

## Updating the Service

- Rebuild and push a new image tag to ECR.
- Deploy via `eb deploy` (CLI) or “Deploy” in the Elastic Beanstalk console.

## Cost-Safe Practices

- Keep the environment set to “Single instance” (t2.micro/t3.micro) to remain in the free tier (750 hours/month).
- Shut down or terminate the environment when not in use: `eb terminate sudoku-app-env` or via the console.
- Set up AWS Budgets alerts to be notified of unexpected charges.

## Cleaning Up

- `eb terminate sudoku-app-env`
- `aws ecr delete-repository --repository-name sudoku-app --force`
- Remove IAM roles if they were created exclusively for this project.

## Alternative Targets

The same container image can run on AWS Fargate (ECS) or any Linux host with Docker. Adapt the push/deploy steps as needed if you choose another free-tier-friendly platform.
