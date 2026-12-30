CREATE DATABASE IF NOT EXISTS cedo_bookings;
USE cedo_bookings;

CREATE TABLE IF NOT EXISTS users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    full_name VARCHAR(100) NOT NULL,
    email VARCHAR(100) UNIQUE NOT NULL,
    phone VARCHAR(20),
    password_hash VARCHAR(255) NOT NULL,
    role ENUM('customer', 'admin') DEFAULT 'customer',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS laundry_bookings (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT,
    service_type VARCHAR(50) NOT NULL,
    pickup_date DATE NOT NULL,
    address VARCHAR(255),
    notes TEXT,
    status ENUM('Pending', 'Picked Up', 'Washing', 'Ready', 'Delivered') DEFAULT 'Pending',
    total_price DECIMAL(10,2),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS dj_bookings (
    id INT AUTO_INCREMENT PRIMARY KEY,
    client_name VARCHAR(100) NOT NULL,
    phone VARCHAR(20) NOT NULL,
    email VARCHAR(100),
    service_type ENUM('DJ Night', 'DJ + MC', 'Event Organisation') NOT NULL,
    event_date DATE NOT NULL,
    location VARCHAR(150) NOT NULL,
    hours INT,
    expected_crowd INT,
    notes TEXT,
    estimated_price DECIMAL(10,2),
    deposit_paid DECIMAL(10,2) DEFAULT 0,
    status ENUM('Requested', 'Confirmed', 'Deposit Paid', 'Completed', 'Cancelled') DEFAULT 'Requested',
    qr_code LONGTEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);