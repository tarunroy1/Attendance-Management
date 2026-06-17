-- ============================
-- 1️⃣ Departments
-- ============================
CREATE TABLE IF NOT EXISTS departments (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(50) NOT NULL
);

-- Insert initial departments
INSERT INTO departments (name) VALUES 
('BCA'), ('BBA'), ('HM'), ('IT'), ('MBA');

-- ============================
-- 2️⃣ Semesters
-- ============================
CREATE TABLE IF NOT EXISTS semesters (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(50) NOT NULL,
    department_id INT,
    FOREIGN KEY (department_id) REFERENCES departments(id)
);

-- Example semesters for each department
INSERT INTO semesters (name, department_id) VALUES
('BCA-1', 1), ('BCA-2', 1), ('BCA-3',1), ('BCA-4',1),
('BCA-5',1), ('BCA-6',1), ('BCA-7',1), ('BCA-8',1),
('BBA-1',2), ('BBA-2',2), ('BBA-3',2), ('BBA-4',2),
('BBA-5',2), ('BBA-6',2), ('IT-1',4), ('IT-2',4), ('IT-3',4), ('IT-4',4),
('IT-5',4), ('IT-6',4), ('IT-7',4), ('IT-8',4),
('HM-1',3), ('HM-2',3), ('HM-3',3), ('HM-4',3), ('HM-5',3), ('HM-6',3),
('MBA-1',5), ('MBA-2',5), ('MBA-3',5), ('MBA-4',5);

-- ============================
-- 3️⃣ Students
-- ============================
CREATE TABLE IF NOT EXISTS students (
    id INT AUTO_INCREMENT PRIMARY KEY,
    idcard_no VARCHAR(20) UNIQUE NOT NULL,
    name VARCHAR(100),
    email VARCHAR(100),
    password VARCHAR(255),
    department_id INT,
    semester_id INT,
    FOREIGN KEY (department_id) REFERENCES departments(id),
    FOREIGN KEY (semester_id) REFERENCES semesters(id)
);

-- ============================
-- 4️⃣ Teachers
-- ============================
CREATE TABLE IF NOT EXISTS teachers (
    id INT AUTO_INCREMENT PRIMARY KEY,
    idcard_no VARCHAR(20) UNIQUE NOT NULL,
    name VARCHAR(100),
    email VARCHAR(100),
    password VARCHAR(255),
    department_id INT,
    FOREIGN KEY (department_id) REFERENCES departments(id)
);

-- ============================
-- 5️⃣ Admins
-- ============================
CREATE TABLE IF NOT EXISTS admins (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100),
    email VARCHAR(100) UNIQUE,
    password VARCHAR(255)
);

-- ============================
-- 6️⃣ Subjects
-- ============================
CREATE TABLE IF NOT EXISTS subjects (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100),
    department_id INT,
    semester_id INT,
    FOREIGN KEY (department_id) REFERENCES departments(id),
    FOREIGN KEY (semester_id) REFERENCES semesters(id)
);

-- ============================
-- 7️⃣ Attendance
-- ============================
CREATE TABLE IF NOT EXISTS attendance (
    id INT AUTO_INCREMENT PRIMARY KEY,
    student_id INT,
    subject_id INT,
    date DATE,
    status ENUM('Present','Absent'),
    FOREIGN KEY (student_id) REFERENCES students(id),
    FOREIGN KEY (subject_id) REFERENCES subjects(id)
);
ALTER TABLE teachers ADD COLUMN semester_id INT;
