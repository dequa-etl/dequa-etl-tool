# =============================================================================
# Aegis ETL — Managed RDS PostgreSQL Database
# =============================================================================

# Security group for Database
resource "aws_security_group" "rds_sg" {
  name        = "aegis-rds-sg-${var.environment}"
  description = "Access to RDS PostgreSQL from private subnets"
  vpc_id      = aws_vpc.main.id

  # Allow inbound postgres traffic from private Kubernetes worker subnets
  ingress {
    from_port   = 5432
    to_port     = 5432
    protocol    = "tcp"
    cidr_blocks = aws_subnet.private[*].cidr_block
  }

  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }

  tags = {
    Name = "aegis-rds-sg-${var.environment}"
  }
}

# PostgreSQL Database Instance
resource "aws_db_instance" "postgres" {
  identifier           = "aegis-postgres-${var.environment}"
  allocated_storage    = var.environment == "prod" ? 100 : 20
  max_allocated_storage = var.environment == "prod" ? 500 : 100
  storage_type         = "gp3"
  engine               = "postgres"
  engine_version       = "15.4"
  instance_class       = var.db_instance_class
  
  db_name  = var.db_name
  username = var.db_username
  password = var.db_password

  db_subnet_group_name   = aws_db_subnet_group.db_group.name
  vpc_security_group_ids = [aws_security_group.rds_sg.id]
  
  # High Availability configurations
  multi_az               = var.environment == "prod" ? true : false
  publicly_accessible    = false
  skip_final_snapshot    = var.environment == "prod" ? false : true
  final_snapshot_identifier = "aegis-postgres-final-snapshot-${var.environment}"
  
  # Backups and Maintenance
  backup_retention_period = var.environment == "prod" ? 30 : 7
  backup_window           = "03:00-04:00"
  maintenance_window      = "Sun:04:30-Sun:05:30"
  
  # Security Encryption
  storage_encrypted = true
  deletion_protection = var.environment == "prod" ? true : false

  tags = {
    Name = "aegis-postgres-${var.environment}"
  }
}

# Output variables to be injected into config maps
output "db_host" {
  value       = aws_db_instance.postgres.address
  description = "Endpoint address of the RDS PostgreSQL instance"
}

output "db_port" {
  value       = aws_db_instance.postgres.port
  description = "Connection port of the RDS PostgreSQL instance"
}
