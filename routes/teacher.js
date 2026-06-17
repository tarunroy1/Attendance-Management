const express = require("express");
const router = express.Router();
const db = require("../config/db");
const authMiddleware = require("../middleware/authMiddleware");

// ==================== DASHBOARD & PROFILE ====================

// Get Teacher Profile
router.get("/profile", authMiddleware, async (req, res) => {
  try {
    const teacherId = req.user.id;
    const [teacher] = await db.execute(`SELECT * FROM teachers WHERE id = ?`, [teacherId]);

    if (teacher.length === 0) {
      return res.status(404).json({ message: "Teacher not found" });
    }

    let departmentName = "Not Assigned";
    if (teacher[0].department_id) {
      const [dept] = await db.execute("SELECT name FROM departments WHERE id = ?", [teacher[0].department_id]);
      if (dept.length > 0) departmentName = dept[0].name;
    }

    res.json({
      name: teacher[0].name,
      email: teacher[0].email,
      idcard_no: teacher[0].idcard_no,
      department: departmentName
    });
  } catch (error) {
    console.error("Profile error:", error);
    res.status(500).json({ message: "Server Error" });
  }
});

// Get Teacher Dashboard Data
router.get("/dashboard", authMiddleware, async (req, res) => {
  const teacher_id = req.user.id;

  try {
    const assignmentsSql = "SELECT * FROM teacher_assignments WHERE teacher_id = ?";
    const [assignments] = await db.execute(assignmentsSql, [teacher_id]);

    if (assignments.length === 0) {
      return res.json({
        name: req.user.name,
        stats: { totalClasses: 0, todayAttendance: 0, totalSubjects: 0, totalStudents: 0 },
        assignments: [],
        recentActivity: [{ action: "No classes assigned", class: "Contact administrator", time: "Just now" }],
        attendanceStatus: {},
        editInfo: {}
      });
    }

    const assignmentsWithNames = [];
    let totalStudentsCount = 0;

    for (const assignment of assignments) {
      try {
        const [studentCount] = await db.execute(
          "SELECT COUNT(*) as count FROM students WHERE department_id = ? AND semester_id = ?",
          [assignment.department_id, assignment.semester_id]
        );
        totalStudentsCount += studentCount[0]?.count || 0;

        const [deptResult] = await db.execute("SELECT name FROM departments WHERE id = ?", [assignment.department_id]);
        const department = deptResult[0]?.name || `Department ${assignment.department_id}`;

        const [semResult] = await db.execute("SELECT name FROM semesters WHERE id = ?", [assignment.semester_id]);
        const semester = semResult[0]?.name || `Semester ${assignment.semester_id}`;

        const [subResult] = await db.execute("SELECT name FROM subjects WHERE id = ?", [assignment.subject_id]);
        const subject = subResult[0]?.name || `Subject ${assignment.subject_id}`;

        assignmentsWithNames.push({
          id: assignment.id,
          department: department,
          semester: semester,
          subject: subject,
          time: 'Not scheduled'
        });
      } catch (err) {
        console.error("Error processing assignment:", err);
        assignmentsWithNames.push({
          id: assignment.id,
          department: `Department ${assignment.department_id}`,
          semester: `Semester ${assignment.semester_id}`,
          subject: `Subject ${assignment.subject_id}`,
          time: 'Not scheduled'
        });
      }
    }

    const today = new Date().toISOString().split('T')[0];
    
    let sessions = [];
    try {
      const [sessionsWithDate] = await db.execute(
        `SELECT assignment_id, created_at FROM attendance_sessions WHERE attendance_date = ? AND teacher_id = ?`,
        [today, teacher_id]
      );
      sessions = sessionsWithDate;
    } catch (err) {
      if (err.code === 'ER_BAD_FIELD_ERROR') {
        const [sessionsWithoutDate] = await db.execute(
          `SELECT assignment_id FROM attendance_sessions WHERE attendance_date = ? AND teacher_id = ?`,
          [today, teacher_id]
        );
        sessions = sessionsWithoutDate.map(s => ({ ...s, created_at: new Date() }));
      }
    }

    const attendanceStatus = {};
    const editInfo = {};
    const now = new Date();

    sessions.forEach(session => {
      attendanceStatus[session.assignment_id] = true;
      
      if (session.created_at) {
        const submittedAt = new Date(session.created_at);
        const minutesDiff = (now - submittedAt) / 1000 / 60;
        editInfo[session.assignment_id] = {
          canEdit: minutesDiff <= 10,
          minutesRemaining: Math.max(0, 10 - Math.floor(minutesDiff)),
          submittedAt: session.created_at
        };
      } else {
        editInfo[session.assignment_id] = {
          canEdit: true,
          minutesRemaining: 10
        };
      }
    });

    const subjectIds = assignments.map(a => a.subject_id);
    let todayAttendance = 0;
    if (subjectIds.length > 0) {
      const placeholders = subjectIds.map(() => '?').join(',');
      const attendanceSql = `SELECT COUNT(*) as count FROM attendance WHERE date = ? AND status = 'present' AND subject_id IN (${placeholders})`;
      const [attendanceResult] = await db.execute(attendanceSql, [today, ...subjectIds]);
      todayAttendance = attendanceResult[0]?.count || 0;
    }

    res.json({
      name: req.user.name,
      attendanceStatus,
      editInfo,
      stats: {
        totalClasses: assignmentsWithNames.length,
        todayAttendance: todayAttendance,
        totalSubjects: [...new Set(assignmentsWithNames.map(a => a.subject))].length,
        totalStudents: totalStudentsCount
      },
      assignments: assignmentsWithNames,
      recentActivity: [
        { action: "Classes loaded", class: `${assignmentsWithNames.length} assigned classes`, time: "Just now" },
        { action: "Ready to mark attendance", class: "Click on any class", time: "Recently" }
      ]
    });
  } catch (error) {
    console.error("Dashboard error:", error);
    res.status(500).json({ error: "Database error", message: error.message });
  }
});

// ==================== STUDENTS & ATTENDANCE ====================

// Get Students for Class
router.get("/class/:assignmentId/students", authMiddleware, async (req, res) => {
  const assignmentId = req.params.assignmentId;
  const teacher_id = req.user.id;

  try {
    const verifySql = "SELECT * FROM teacher_assignments WHERE id = ? AND teacher_id = ?";
    const [verifyResults] = await db.execute(verifySql, [assignmentId, teacher_id]);

    if (verifyResults.length === 0) {
      return res.status(403).json({ error: "Access denied - You are not assigned to this class" });
    }

    const assignment = verifyResults[0];
    
    const studentsSql = "SELECT id, idcard_no, name, email FROM students WHERE department_id = ? AND semester_id = ? ORDER BY idcard_no";
    const [students] = await db.execute(studentsSql, [assignment.department_id, assignment.semester_id]);

    let departmentName = `Department ${assignment.department_id}`;
    let semesterName = `Semester ${assignment.semester_id}`;
    let subjectName = `Subject ${assignment.subject_id}`;

    try {
      const [deptResults] = await db.execute("SELECT name FROM departments WHERE id = ?", [assignment.department_id]);
      if (deptResults.length > 0) departmentName = deptResults[0].name;

      const [semResults] = await db.execute("SELECT name FROM semesters WHERE id = ?", [assignment.semester_id]);
      if (semResults.length > 0) semesterName = semResults[0].name;

      const [subResults] = await db.execute("SELECT name FROM subjects WHERE id = ?", [assignment.subject_id]);
      if (subResults.length > 0) subjectName = subResults[0].name;
    } catch (err) {
      console.warn("Could not fetch names:", err.message);
    }

    const studentsWithRollNo = students.map(student => ({
      id: student.id,
      idcard_no: student.idcard_no || 'N/A',
      name: student.name || 'Student',
      email: student.email || 'N/A'
    }));

    res.json({
      assignment: {
        department: departmentName,
        semester: semesterName,
        subject: subjectName
      },
      students: studentsWithRollNo
    });
  } catch (error) {
    console.error("Students error:", error);
    res.status(500).json({ error: "Database error fetching students" });
  }
});

// Get Today's Attendance Summary (Simple counts)
router.get("/attendance/today/:assignmentId", authMiddleware, async (req, res) => {
  const assignmentId = req.params.assignmentId;
  const teacher_id = req.user.id;
  const today = new Date().toISOString().split('T')[0];

  try {
    const [verify] = await db.execute(
      "SELECT subject_id, department_id, semester_id FROM teacher_assignments WHERE id = ? AND teacher_id = ?",
      [assignmentId, teacher_id]
    );

    if (verify.length === 0) {
      return res.status(403).json({ error: "Access denied" });
    }

    const subjectId = verify[0].subject_id;
    const departmentId = verify[0].department_id;
    const semesterId = verify[0].semester_id;

    const [attendanceRecords] = await db.execute(
      `SELECT 
        SUM(CASE WHEN status = 'present' THEN 1 ELSE 0 END) as present,
        SUM(CASE WHEN status = 'absent' THEN 1 ELSE 0 END) as absent,
        SUM(CASE WHEN status = 'late' THEN 1 ELSE 0 END) as late
       FROM attendance 
       WHERE subject_id = ? AND date = ?`,
      [subjectId, today]
    );

    const [totalStudents] = await db.execute(
      "SELECT COUNT(*) as total FROM students WHERE department_id = ? AND semester_id = ?",
      [departmentId, semesterId]
    );

    const [teacher] = await db.execute("SELECT name FROM teachers WHERE id = ?", [teacher_id]);
    const [subject] = await db.execute("SELECT name FROM subjects WHERE id = ?", [subjectId]);
    const [department] = await db.execute("SELECT name FROM departments WHERE id = ?", [departmentId]);
    const [semester] = await db.execute("SELECT name FROM semesters WHERE id = ?", [semesterId]);

    const present = attendanceRecords[0]?.present || 0;
    const absent = attendanceRecords[0]?.absent || 0;
    const late = attendanceRecords[0]?.late || 0;
    const hasAttendance = (present + absent + late) > 0;

    res.json({
      success: true,
      date: today,
      subject: subject[0]?.name || 'N/A',
      department: department[0]?.name || 'N/A',
      semester: semester[0]?.name || 'N/A',
      teacher: teacher[0]?.name || 'N/A',
      present: present,
      absent: absent,
      late: late,
      totalStudents: totalStudents[0]?.total || 0,
      attendanceMarked: hasAttendance,
      markedCount: present + absent + late
    });

  } catch (error) {
    console.error("Error fetching today's attendance:", error);
    res.status(500).json({ error: "Failed to fetch attendance summary" });
  }
});

// Get detailed attendance with student names for today (WITH EDIT INFO)
router.get("/attendance/today/detailed/:assignmentId", authMiddleware, async (req, res) => {
  const assignmentId = req.params.assignmentId;
  const teacher_id = req.user.id;
  const today = new Date().toISOString().split('T')[0];

  try {
    const [verify] = await db.execute(
      "SELECT subject_id, department_id, semester_id FROM teacher_assignments WHERE id = ? AND teacher_id = ?",
      [assignmentId, teacher_id]
    );

    if (verify.length === 0) {
      return res.status(403).json({ error: "Access denied" });
    }

    const subjectId = verify[0].subject_id;
    const departmentId = verify[0].department_id;
    const semesterId = verify[0].semester_id;

    // Check if attendance can be edited
    const [session] = await db.execute(
      `SELECT id, created_at FROM attendance_sessions WHERE assignment_id = ? AND attendance_date = ?`,
      [assignmentId, today]
    );
    
    let canEdit = false;
    let minutesRemaining = 0;
    let isSubmitted = false;
    
    if (session.length > 0) {
      isSubmitted = true;
      const submittedAt = new Date(session[0].created_at);
      const now = new Date();
      const minutesDiff = (now - submittedAt) / 1000 / 60;
      canEdit = minutesDiff <= 10;
      minutesRemaining = Math.max(0, 10 - Math.floor(minutesDiff));
    }

    // Get all students with their attendance status for today
    const [students] = await db.execute(
      `SELECT 
        s.id,
        s.idcard_no as roll_no,
        s.name,
        s.email,
        COALESCE(a.status, 'not_marked') as status,
        CASE WHEN a.status IS NOT NULL THEN 'original' ELSE 'not_marked' END as marked_type
       FROM students s
       LEFT JOIN attendance a ON s.id = a.student_id AND a.subject_id = ? AND a.date = ?
       WHERE s.department_id = ? AND s.semester_id = ?
       ORDER BY s.idcard_no`,
      [subjectId, today, departmentId, semesterId]
    );

    // Get summary counts
    const present = students.filter(s => s.status === 'present').length;
    const absent = students.filter(s => s.status === 'absent').length;
    const late = students.filter(s => s.status === 'late').length;
    const notMarked = students.filter(s => s.status === 'not_marked').length;

    // Get names
    const [teacher] = await db.execute("SELECT name FROM teachers WHERE id = ?", [teacher_id]);
    const [subject] = await db.execute("SELECT name FROM subjects WHERE id = ?", [subjectId]);
    const [department] = await db.execute("SELECT name FROM departments WHERE id = ?", [departmentId]);
    const [semester] = await db.execute("SELECT name FROM semesters WHERE id = ?", [semesterId]);

    res.json({
      success: true,
      date: today,
      subject: subject[0]?.name || 'N/A',
      department: department[0]?.name || 'N/A',
      semester: semester[0]?.name || 'N/A',
      teacher: teacher[0]?.name || 'N/A',
      present: present,
      absent: absent,
      late: late,
      notMarked: notMarked,
      totalStudents: students.length,
      attendanceMarked: (present + absent + late) > 0,
      canEdit: canEdit,
      isSubmitted: isSubmitted,
      minutesRemaining: minutesRemaining,
      students: students
    });

  } catch (error) {
    console.error("Error fetching detailed attendance:", error);
    res.status(500).json({ error: "Failed to fetch attendance details" });
  }
});

// Check if attendance can be edited
router.get("/attendance/can-edit/:assignmentId", authMiddleware, async (req, res) => {
  const assignmentId = req.params.assignmentId;
  const today = new Date().toISOString().split('T')[0];

  try {
    const [session] = await db.execute(
      `SELECT id, created_at FROM attendance_sessions WHERE assignment_id = ? AND attendance_date = ?`,
      [assignmentId, today]
    );

    if (session.length === 0) {
      return res.json({ canEdit: false, submitted: false, canSubmit: true });
    }

    const submittedAt = new Date(session[0].created_at);
    const now = new Date();
    const minutesDiff = (now - submittedAt) / 1000 / 60;
    const canEdit = minutesDiff <= 10;

    res.json({
      canEdit: canEdit,
      submitted: true,
      canSubmit: false,
      minutesRemaining: Math.max(0, 10 - Math.floor(minutesDiff)),
      submittedAt: session[0].created_at
    });
  } catch (error) {
    console.error("Error checking edit status:", error);
    res.status(500).json({ error: "Failed to check attendance status" });
  }
});

// Get existing attendance for editing
router.get("/attendance/existing/:assignmentId", authMiddleware, async (req, res) => {
  const assignmentId = req.params.assignmentId;
  const { date } = req.query;
  const teacher_id = req.user.id;

  try {
    const [verify] = await db.execute(
      "SELECT subject_id FROM teacher_assignments WHERE id = ? AND teacher_id = ?",
      [assignmentId, teacher_id]
    );

    if (verify.length === 0) {
      return res.status(403).json({ error: "Access denied" });
    }

    const subjectId = verify[0].subject_id;
    const attendanceDate = date || new Date().toISOString().split('T')[0];

    const [attendance] = await db.execute(
      "SELECT student_id, status FROM attendance WHERE subject_id = ? AND date = ?",
      [subjectId, attendanceDate]
    );

    res.json(attendance);
  } catch (error) {
    console.error("Error fetching existing attendance:", error);
    res.status(500).json({ error: "Failed to fetch attendance" });
  }
});

// Mark or Update Attendance (Ensures only ONE status per student)
router.post("/attendance", authMiddleware, async (req, res) => {
  const { assignmentId, attendance, date } = req.body;
  const teacher_id = req.user.id;

  if (!assignmentId || !attendance || !Array.isArray(attendance)) {
    return res.status(400).json({ error: "Assignment ID and attendance array are required" });
  }

  try {
    const verifySql = "SELECT department_id, semester_id, subject_id FROM teacher_assignments WHERE id = ? AND teacher_id = ?";
    const [verifyResults] = await db.execute(verifySql, [assignmentId, teacher_id]);

    if (verifyResults.length === 0) {
      return res.status(403).json({ error: "Access denied to this class" });
    }

    const assignment = verifyResults[0];
    const attendanceDate = date || new Date().toISOString().split('T')[0];
    const academic_year = new Date().getFullYear() + '-' + (new Date().getFullYear() + 1);

    // Check if session exists
    const [existingSession] = await db.execute(
      `SELECT id, created_at FROM attendance_sessions WHERE assignment_id = ? AND attendance_date = ?`,
      [assignmentId, attendanceDate]
    );

    const isEdit = existingSession.length > 0;

    if (isEdit) {
      const submittedAt = new Date(existingSession[0].created_at);
      const now = new Date();
      const minutesDiff = (now - submittedAt) / 1000 / 60;
      
      if (minutesDiff > 10) {
        return res.status(403).json({ error: "Edit window has expired (10 minutes only)" });
      }
    }

    const connection = await db.getConnection();

    try {
      await connection.beginTransaction();

      // First, delete ALL existing attendance for this subject and date (ensures clean slate)
      await connection.execute(
        "DELETE FROM attendance WHERE subject_id = ? AND date = ?",
        [assignment.subject_id, attendanceDate]
      );

      // Then insert the new attendance records (each student gets ONE status)
      const values = attendance.map(a => [
        a.studentId, assignment.department_id, assignment.semester_id,
        academic_year, assignment.subject_id, attendanceDate, a.status || 'present'
      ]);

      if (values.length > 0) {
        const insertSql = `INSERT INTO attendance (student_id, department_id, semester_id, academic_year, subject_id, date, status) VALUES ?`;
        await connection.query(insertSql, [values]);
      }

      // Update or create session record
      const presentCount = attendance.filter(a => a.status === 'present').length;
      const absentCount = attendance.filter(a => a.status === 'absent').length;
      const lateCount = attendance.filter(a => a.status === 'late').length;
if (isEdit) {
  await connection.execute(
    `UPDATE attendance_sessions
     SET present_count = ?,
         absent_count = ?,
         late_count = ?
     WHERE assignment_id = ?
     AND attendance_date = ?`,
    [presentCount, absentCount, lateCount, assignmentId, attendanceDate]
  );
}
  
       else {
        await connection.execute(
          `INSERT INTO attendance_sessions (assignment_id, teacher_id, attendance_date, present_count, absent_count, late_count)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [assignmentId, teacher_id, attendanceDate, presentCount, absentCount, lateCount]
        );
      }

      await connection.commit();

      res.json({
        success: true,
        message: isEdit ? "Attendance updated successfully" : "Attendance marked successfully",
        isEdit: isEdit,
        date: attendanceDate,
        presentCount: presentCount,
        absentCount: absentCount,
        lateCount: lateCount
      });
    } catch (transactionError) {
      await connection.rollback();
      throw transactionError;
    } finally {
      connection.release();
    }
  } catch (error) {
    console.error("Attendance error:", error);
    res.status(500).json({ error: "Database error marking attendance" });
  }
});

// ==================== REPORTS ====================

// Generate Attendance Report (FIXED - with proper Department, Semester, Subject and Email)
router.post("/reports/generate", authMiddleware, async (req, res) => {
  const teacher_id = req.user.id;
  const { department, semester, subject, startDate, endDate } = req.body;

  const reportStartDate = startDate || '2020-01-01';
  const reportEndDate = endDate || '2035-12-31';

  try {
    // Get teacher's assignments with proper joins
    let assignmentsSql = `
      SELECT 
        ta.*, 
        d.name as department_name, 
        s.name as subject_name, 
        sem.name as semester_name,
        ta.department_id,
        ta.semester_id,
        ta.subject_id
      FROM teacher_assignments ta
      LEFT JOIN departments d ON ta.department_id = d.id
      LEFT JOIN subjects s ON ta.subject_id = s.id
      LEFT JOIN semesters sem ON ta.semester_id = sem.id
      WHERE ta.teacher_id = ?
    `;

    const assignmentParams = [teacher_id];

    if (department && department !== 'all') {
      assignmentsSql += ' AND d.name = ?';
      assignmentParams.push(department);
    }

    if (semester && semester !== 'all') {
      assignmentsSql += ' AND sem.name = ?';
      assignmentParams.push(semester);
    }

    if (subject && subject !== 'all') {
      assignmentsSql += ' AND s.name = ?';
      assignmentParams.push(subject);
    }

    const [assignments] = await db.execute(assignmentsSql, assignmentParams);
    
    if (assignments.length === 0) {
      return res.json({ 
        summary: { overallPercentage: 0, totalStudents: 0, averagePresent: 0, criticalStudents: 0 }, 
        students: [], 
        alerts: [] 
      });
    }

    // Store assignment info for each student
    const studentMap = new Map();

    for (const assignment of assignments) {
      // Get students for this specific assignment with their department and semester info
      const [classStudents] = await db.execute(
        `SELECT 
          s.id, 
          s.idcard_no, 
          s.name, 
          s.email,
          s.department_id,
          s.semester_id,
          d.name as department_name,
          sem.name as semester_name
         FROM students s
         LEFT JOIN departments d ON s.department_id = d.id
         LEFT JOIN semesters sem ON s.semester_id = sem.id
         WHERE s.department_id = ? AND s.semester_id = ?
         ORDER BY s.idcard_no`,
        [assignment.department_id, assignment.semester_id]
      );

      // For each student, store their assignment context
      for (const student of classStudents) {
  const key = `${student.id}_${assignment.subject_id}`;
        if (!studentMap.has(key)) {
          studentMap.set(key, {
            ...student,
            department_name: student.department_name || assignment.department_name || `Department ${assignment.department_id}`,
            semester_name: student.semester_name || assignment.semester_name || `Semester ${assignment.semester_id}`,
            subject_name: assignment.subject_name || `Subject ${assignment.subject_id}`,
            subject_id: assignment.subject_id
          });
      }
    }
  }
    const students = Array.from(studentMap.values());
    const subjectIds = assignments.map(a => a.subject_id);
    const studentReports = [];
    const alerts = [];

    for (const student of students) {
      const attendanceSql = `
  SELECT status, COUNT(*) as count
  FROM attendance
  WHERE student_id = ?
  AND subject_id = ?
  AND date BETWEEN ? AND ?
  GROUP BY status
`;

const [attendanceRecords] = await db.execute(
  attendanceSql,
  [
    student.id,
    student.subject_id,
    reportStartDate,
    reportEndDate
  ]
); 
       let presentCount = 0, absentCount = 0, lateCount = 0;

      attendanceRecords.forEach(record => {
        if (record.status === 'present') presentCount = record.count;
        if (record.status === 'absent') absentCount = record.count;
        if (record.status === 'late') lateCount = record.count;
      });

      const totalClasses = presentCount + absentCount + lateCount;
      
      // Skip students with no attendance records
      if (totalClasses === 0) {
        // Still add them but with 0% attendance
        studentReports.push({
          id: student.id,
          idcard_no: student.idcard_no || 'N/A',
          name: student.name,
          email: student.email || 'N/A',
          department: student.department_name || 'N/A',
          semester: student.semester_name || 'N/A',
          subject: student.subject_name || 'N/A',
          totalClasses: 0,
          presentCount: 0,
          absentCount: 0,
          lateCount: 0,
          attendancePercentage: 0,
          // status: 'Critical'
          status: 'No Data'
        });
        
        // Add to alerts if email exists
        if (student.email && student.email !== 'N/A' && student.email !== null && student.email.trim() !== '') {
          alerts.push({
            type: 'critical',
            studentName: student.name,
            studentEmail: student.email,
            department: student.department_name || 'N/A',
            semester: student.semester_name || 'N/A',
            subject: student.subject_name || 'All Subjects',
            percentage: 0,
            message: `0% attendance - No classes attended`
          });
        }
        continue;
      }

      const effectiveAttendance = presentCount + (lateCount * 0.8);
      const attendancePercentage = Math.round((effectiveAttendance / totalClasses) * 100);

      let status = 'Good';
      let alertType = null;
      if (attendancePercentage < 70) {
        status = 'Critical';
        alertType = 'critical';
      } else if (attendancePercentage < 75) {
        status = 'Warning';
        alertType = 'warning';
      }

      studentReports.push({
        id: student.id,
        idcard_no: student.idcard_no || 'N/A',
        name: student.name,
        email: student.email || 'N/A',
        department: student.department_name || 'N/A',
        semester: student.semester_name || 'N/A',
        subject: student.subject_name || 'N/A',
        totalClasses, 
        presentCount, 
        absentCount, 
        lateCount,
        attendancePercentage, 
        status
      });

      // Add to alerts if attendance is low AND email exists
if (attendancePercentage < 75) {
  alerts.push({
    type: alertType,
    studentName: student.name,
    studentEmail: student.email || '',
    department: student.department_name || 'N/A',
    semester: student.semester_name || 'N/A',
    subject: student.subject_name || 'All Subjects',
    percentage: attendancePercentage,
    message: `${attendancePercentage}% attendance - Missed ${absentCount} of ${totalClasses} classes`
  });
}
    }

    const totalStudents = studentReports.length;
    const criticalStudents = studentReports.filter(s => s.status === 'Critical').length;
    const averagePresent = totalStudents > 0 ? Math.round(studentReports.reduce((sum, s) => sum + s.presentCount, 0) / totalStudents) : 0;
    const overallPercentage = totalStudents > 0 ? Math.round(studentReports.reduce((sum, s) => sum + s.attendancePercentage, 0) / totalStudents) : 0;

    console.log("Generated alerts count:", alerts.length);
    console.log("Sample alert:", alerts[0]);

    res.json({ 
      summary: { overallPercentage, totalStudents, averagePresent, criticalStudents }, 
      students: studentReports, 
      alerts: alerts.slice(0, 10) 
    });
  } catch (error) {
    console.error("Report generation error:", error);
    res.status(500).json({ error: "Failed to generate report", details: error.message });
  }
});
//
router.get("/academic-years", authMiddleware, async (req, res) => {
  try {
    const [years] = await db.execute(`
      SELECT DISTINCT academic_year
      FROM attendance
      ORDER BY academic_year DESC
    `);

    res.json(years);
  } catch (error) {
    console.error("Academic years error:", error);
    res.status(500).json({
      error: "Failed to fetch academic years"
    });
  }
});
//

module.exports = router;
