import { inngest } from "../inngest/index.js";
import Employee from "../models/Employee.js"
import LeaveApplication from "../models/LeaveApplication.js"

// Create leave
// POST /api/leaves
export const createLeave = async (req, res) => {
    try {
        const session = req.user;
        const employee = await Employee.findOne({ userId: session.userId })
        if (!employee) return res.status(404).json({ error: "Employee not found" });
        if (employee.isDeleted) {
            return res.status(403).json({
                error: "Your account is deactivated. You cannot apply for leave.",
            })
        }

        const { type, startDate, endDate, reason } = req.body;

        if (!type || !startDate || !endDate || !reason) {
            return res.status(400).json({ error: "Missing fields" });
        }

        const start = new Date(startDate);
        const end = new Date(endDate);
        if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
            return res.status(400).json({ error: "Invalid leave dates" });
        }

        const now = new Date();
        const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
        const todayUTC = new Date(`${todayStr}T00:00:00.000Z`);
        if (start <= todayUTC || end <= todayUTC) {
            return res.status(400).json({ error: "Leave dates must be in the future" });
        }

        if (end < start) {
            return res.status(400).json({ error: "End date cannot be before start date" });
        }

        const leave = await LeaveApplication.create({
            employeeId: employee._id,
            type,
            startDate: start,
            endDate: end,
            reason,
            status: "PENDING",
        })

        try {
            await inngest.send({
                name: "leave/pending",
                data: {
                    leaveApplicationId: leave._id,
                }
            });
        } catch (inngestError) {
            console.error("Failed to enqueue leave reminder:", inngestError);
        }
        return res.json({ success: true, data: leave })

    } catch (error) {
        return res.status(500).json({ error: "Failed" });
    }
}

// Get leaves
// GET /api/leaves
export const getLeave = async (req, res) => {
    try {
        const session = req.user;
        const isAdmin = session.role == "ADMIN";
        if (isAdmin) {
            const status = req.query.status;
            const where = status ? { status } : {};
            const leaves = await LeaveApplication.find(where).populate("employeeId").sort({ createdAt: -1 });
            const data = leaves
                // Skip leave applications whose employee no longer exists (deleted employee)
                .filter((l) => l.employeeId)
                .map((l) => {
                    const obj = l.toObject();
                    return {
                        ...obj,
                        id: obj._id.toString(),
                        employee: obj.employeeId,
                        employeeId: obj.employeeId?._id?.toString(),
                    };
                })
            return res.json({ data })
        } else {
            const employee = await Employee.findOne({
                userId: session.userId,
            }).lean();
            if (!employee) return res.status(404).json({ error: "Not found" });

            const leaves = await LeaveApplication.find({
                employeeId: employee._id
            }).sort({ createdAt: -1 });
            return res.json({
                data: leaves,
                employee: { ...employee, id: employee._id.toString() }
            })
        }
    } catch (error) {
        return res.status(500).json({ error: "Failed" });
    }
}

// Update leaves
// PATCH /api/leaves/:id
export const updateLeaveStatus = async (req, res) => {
    try {
        
        const { status } = req.body;

        if (!["APPROVED", "REJECTED", "PENDING"].includes(status)) {
            return res.status(400).json({ error: "Invalid status" });
        }

        const leave = await LeaveApplication.findByIdAndUpdate(req.params.id, {status}, {returnDocument: "after"});
        if (!leave) {
            return res.status(404).json({ error: "Leave application not found" });
        }
        return res.json({success: true, data: leave})

    } catch (error) {
        return res.status(500).json({ error: "Failed" });
    }
}