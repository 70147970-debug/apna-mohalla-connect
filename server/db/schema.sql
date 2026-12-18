-- Apna Mohalla Connect — MySQL schema
CREATE DATABASE IF NOT EXISTS apna_mohalla CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE apna_mohalla;

-- Each society (mohalla) using the app. A new one starts "pending" until a system
-- administrator verifies the owner's details.
CREATE TABLE IF NOT EXISTS societies (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  name         VARCHAR(150) NOT NULL,
  address      VARCHAR(255),
  registry_no  VARCHAR(100),          -- property / society registration number (owner verification)
  owner_cnic   VARCHAR(20),           -- owner's CNIC (owner verification)
  status       ENUM('pending','active','rejected') NOT NULL DEFAULT 'pending',
  created_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Everyone who can log in. role: resident = Society Member, owner = Society Owner,
-- admin = Society Administrator. is_superadmin marks the system administrator, who
-- verifies new society owners.
CREATE TABLE IF NOT EXISTS users (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  name          VARCHAR(100) NOT NULL,
  email         VARCHAR(150) NOT NULL UNIQUE,
  phone         VARCHAR(20),
  password_hash VARCHAR(255) NOT NULL,
  role          ENUM('admin','resident','owner') NOT NULL DEFAULT 'resident',
  society_id    INT NULL,
  is_superadmin BOOLEAN NOT NULL DEFAULT FALSE,
  block         VARCHAR(20),
  house_no      VARCHAR(20),
  family_members TINYINT UNSIGNED DEFAULT 1,
  status        ENUM('pending','active','inactive') NOT NULL DEFAULT 'pending',
  fcm_token     VARCHAR(512),
  created_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (society_id) REFERENCES societies(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS complaints (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  user_id       INT NOT NULL,
  title         VARCHAR(150) NOT NULL,
  description   TEXT NOT NULL,
  category      ENUM('plumbing','electrical','security','cleanliness','noise','parking','other') NOT NULL DEFAULT 'other',
  priority      ENUM('low','medium','high') NOT NULL DEFAULT 'medium',
  status        ENUM('open','in_progress','resolved','closed') NOT NULL DEFAULT 'open',
  admin_remarks TEXT,
  created_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_complaints_status (status)
);

CREATE TABLE IF NOT EXISTS maintenance_requests (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  user_id        INT NOT NULL,
  title          VARCHAR(150) NOT NULL,
  description    TEXT NOT NULL,
  type           ENUM('plumbing','electrical','carpentry','painting','cleaning','appliance','other') NOT NULL DEFAULT 'other',
  preferred_date DATE,
  scheduled_date DATE,
  assigned_to    VARCHAR(100),
  status         ENUM('pending','scheduled','in_progress','completed','rejected') NOT NULL DEFAULT 'pending',
  admin_remarks  TEXT,
  created_at     TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at     TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_maint_status (status)
);

CREATE TABLE IF NOT EXISTS announcements (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  title       VARCHAR(150) NOT NULL,
  body        TEXT NOT NULL,
  is_pinned   BOOLEAN NOT NULL DEFAULT FALSE,
  society_id  INT NULL,
  created_by  INT,
  expires_at  DATE,
  created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
  FOREIGN KEY (society_id) REFERENCES societies(id) ON DELETE CASCADE
);

-- Community services directory (plumber, electrician, doctor, tutor...)
CREATE TABLE IF NOT EXISTS services (
  id              INT AUTO_INCREMENT PRIMARY KEY,
  name            VARCHAR(100) NOT NULL,
  category        VARCHAR(50) NOT NULL,
  provider_name   VARCHAR(100),
  phone           VARCHAR(20),
  description     TEXT,
  available_hours VARCHAR(100),
  is_active       BOOLEAN NOT NULL DEFAULT TRUE,
  society_id      INT NULL,
  created_at      TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (society_id) REFERENCES societies(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS service_bookings (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  service_id     INT NOT NULL,
  user_id        INT NOT NULL,
  requested_date DATE NOT NULL,
  notes          TEXT,
  status         ENUM('requested','confirmed','completed','cancelled') NOT NULL DEFAULT 'requested',
  created_at     TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (service_id) REFERENCES services(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- In-app notification history (push copies go out through FCM)
CREATE TABLE IF NOT EXISTS notifications (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  user_id    INT NOT NULL,
  title      VARCHAR(150) NOT NULL,
  body       VARCHAR(500),
  link       VARCHAR(200),
  is_read    BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_notif_user (user_id, is_read)
);
