# Remote Terraform state stored in Amazon S3 per AWS account/environment.
# Bucket, key, and region are injected dynamically via -backend-config:
#   terraform init -reconfigure \
#     -backend-config="bucket=roomiesmart-tfstate-<ACCOUNT_ID>" \
#     -backend-config="key=roomiesmart/<qa|prod>/terraform.tfstate" \
#     -backend-config="region=us-east-1"
# The state bucket is provisioned externally via bootstrap-state.sh (AWS CLI)
# and is intentionally NOT managed as an aws_s3_bucket resource in Terraform
# to avoid AWS Academy SCP denies on S3 bucket configuration reads.
terraform {
  backend "s3" {
    encrypt = true
  }
}
