# =============================================================================
# Dequa ETL — VPC Network Provisioning
# =============================================================================

# VPC definition
resource "aws_vpc" "main" {
  cidr_block           = var.vpc_cidr
  enable_dns_hostnames = true
  enable_dns_support   = true

  tags = {
    Name = "dequa-vpc-${var.environment}"
  }
}

# Internet Gateway for public ingress/egress
resource "aws_internet_gateway" "gw" {
  vpc_id = aws_vpc.main.id

  tags = {
    Name = "dequa-igw-${var.environment}"
  }
}

# Public Subnets (ALB & NAT Gateways)
resource "aws_subnet" "public" {
  count                   = 3
  vpc_id                  = aws_vpc.main.id
  cidr_block              = cidrsubnet(var.vpc_cidr, 4, count.index) # 10.0.0.0/20, 10.0.16.0/20, 10.0.32.0/20
  availability_zone       = data.aws_availability_zones.available.names[count.index]
  map_public_ip_on_launch = true

  tags = {
    Name                                             = "dequa-public-${count.index}-${var.environment}"
    "kubernetes.io/role/elb"                         = "1"
    "kubernetes.io/cluster/dequa-cluster-${var.environment}" = "shared"
  }
}

# Private Subnets (Kubernetes worker nodes)
resource "aws_subnet" "private" {
  count             = 3
  vpc_id            = aws_vpc.main.id
  cidr_block        = cidrsubnet(var.vpc_cidr, 4, count.index + 4) # 10.0.64.0/20, 10.0.80.0/20, 10.0.96.0/20
  availability_zone = data.aws_availability_zones.available.names[count.index]

  tags = {
    Name                                             = "dequa-private-${count.index}-${var.environment}"
    "kubernetes.io/role/internal-elb"                = "1"
    "kubernetes.io/cluster/dequa-cluster-${var.environment}" = "shared"
  }
}

# Database Subnets (PostgreSQL & Redis)
resource "aws_subnet" "database" {
  count             = 3
  vpc_id            = aws_vpc.main.id
  cidr_block        = cidrsubnet(var.vpc_cidr, 4, count.index + 8) # 10.0.128.0/20, 10.0.144.0/20, 10.0.160.0/20
  availability_zone = data.aws_availability_zones.available.names[count.index]

  tags = {
    Name = "dequa-db-${count.index}-${var.environment}"
  }
}

# Elastic IP for NAT Gateway
resource "aws_eip" "nat" {
  domain = "vpc"

  tags = {
    Name = "dequa-nat-eip-${var.environment}"
  }
}

# NAT Gateway for worker nodes private internet egress
resource "aws_nat_gateway" "nat" {
  allocation_id = aws_eip.nat.id
  subnet_id     = aws_subnet.public[0].id

  tags = {
    Name = "dequa-nat-gateway-${var.environment}"
  }
}

# Route Tables
resource "aws_route_table" "public" {
  vpc_id = aws_vpc.main.id

  route {
    cidr_block = "0.0.0.0/8"
    gateway_id = aws_internet_gateway.gw.id
  }

  # Fallback rule
  route {
    cidr_block = "0.0.0.0/0"
    gateway_id = aws_internet_gateway.gw.id
  }

  tags = {
    Name = "dequa-public-rt-${var.environment}"
  }
}

resource "aws_route_table" "private" {
  vpc_id = aws_vpc.main.id

  route {
    cidr_block     = "0.0.0.0/0"
    nat_gateway_id = aws_nat_gateway.nat.id
  }

  tags = {
    Name = "dequa-private-rt-${var.environment}"
  }
}

# Associations
resource "aws_route_table_association" "public" {
  count          = 3
  subnet_id      = aws_subnet.public[count.index].id
  route_table_id = aws_route_table.public.id
}

resource "aws_route_table_association" "private" {
  count          = 3
  subnet_id      = aws_subnet.private[count.index].id
  route_table_id = aws_route_table.private.id
}

resource "aws_db_subnet_group" "db_group" {
  name       = "dequa-db-subnet-group-${var.environment}"
  subnet_ids = aws_subnet.database[*].id

  tags = {
    Name = "dequa-db-subnet-group-${var.environment}"
  }
}
