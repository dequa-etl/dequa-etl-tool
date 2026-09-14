DROP TABLE IF EXISTS dim_customers CASCADE;
CREATE TABLE dim_customers (
    customer_id SERIAL PRIMARY KEY,
    full_name VARCHAR(100),
    email VARCHAR(120),
    phone VARCHAR(30),
    ssn VARCHAR(20),
    credit_card_mask VARCHAR(30),
    country VARCHAR(50),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO dim_customers (full_name, email, phone, ssn, credit_card_mask, country) VALUES
('Alice Johnson', 'alice.johnson@example.com', '+1-555-0101', '123-45-6789', '4111-XXXX-XXXX-1111', 'United States'),
('Bob Smith', 'bob.smith@techcorp.io', '+1-555-0102', '987-65-4321', '5500-XXXX-XXXX-2222', 'Canada'),
('Carlos Rodriguez', 'carlos.r@solutions.es', '+34-91-123456', '555-12-3456', '3782-XXXXXX-0005', 'Spain'),
('Diana Prince', 'diana.prince@amazon.co.uk', '+44-20-7946-0958', '333-22-1111', '4000-XXXX-XXXX-9999', 'United Kingdom'),
('Ethan Hunt', 'ethan.hunt@imf.gov', '+1-555-0199', '999-00-1122', '6011-XXXX-XXXX-4444', 'United States');

DROP TABLE IF EXISTS raw_orders CASCADE;
CREATE TABLE raw_orders (
    order_id INT PRIMARY KEY,
    customer_id INT,
    order_status VARCHAR(50),
    total_amount NUMERIC(10, 2),
    currency VARCHAR(10),
    order_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO raw_orders (order_id, customer_id, order_status, total_amount, currency) VALUES
(1001, 1, 'COMPLETED', 149.99, 'USD'),
(1002, 2, 'PROCESSING', 89.50, 'USD'),
(1003, 3, 'COMPLETED', 299.00, 'EUR'),
(1004, 4, 'CANCELLED', 45.00, 'GBP'),
(1005, 5, 'COMPLETED', 1250.00, 'USD'),
(1006, 1, 'COMPLETED', 75.25, 'USD');

DROP TABLE IF EXISTS staging_orders CASCADE;
CREATE TABLE staging_orders (
    order_id INT PRIMARY KEY,
    customer_id INT,
    order_status VARCHAR(50),
    total_amount NUMERIC(10, 2),
    currency VARCHAR(10),
    order_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO staging_orders (order_id, customer_id, order_status, total_amount, currency) VALUES
(1001, 1, 'COMPLETED', 149.99, 'USD'),
(1002, 2, 'PROCESSING', 85.00, 'USD'),
(1003, 3, 'COMPLETED', 299.00, 'EUR'),
(1004, 4, 'CANCELLED', 45.00, 'GBP'),
(1006, 1, 'PENDING', 75.25, 'USD');

DROP TABLE IF EXISTS bronze_sales CASCADE;
CREATE TABLE bronze_sales (
    id INT PRIMARY KEY,
    amount NUMERIC(10, 2),
    date DATE DEFAULT CURRENT_DATE
);
INSERT INTO bronze_sales (id, amount, date) VALUES
(1, 150.00, CURRENT_DATE),
(2, 250.50, CURRENT_DATE),
(3, 400.00, CURRENT_DATE);

DROP TABLE IF EXISTS gold_sales_agg CASCADE;
CREATE TABLE gold_sales_agg (
    id INT PRIMARY KEY,
    total_amount NUMERIC(10, 2),
    date DATE DEFAULT CURRENT_DATE
);
INSERT INTO gold_sales_agg (id, total_amount, date) VALUES
(1, 150.00, CURRENT_DATE),
(2, 250.50, CURRENT_DATE),
(3, 400.00, CURRENT_DATE);

