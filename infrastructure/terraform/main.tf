data "aws_caller_identity" "current" {}

# Detach legacy S3 Data Lake resources from Terraform state without destroying them,
# avoiding AWS Academy SCP explicit denies on s3:GetBucketObjectLockConfiguration.
removed {
  from = aws_s3_bucket_public_access_block.datalake
  lifecycle {
    destroy = false
  }
}

removed {
  from = aws_s3_bucket_server_side_encryption_configuration.datalake
  lifecycle {
    destroy = false
  }
}

removed {
  from = aws_s3_bucket_versioning.datalake
  lifecycle {
    destroy = false
  }
}

removed {
  from = aws_s3_bucket.datalake
  lifecycle {
    destroy = false
  }
}
