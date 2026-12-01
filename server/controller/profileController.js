import Employee from "../models/Employee.js";

// Get Profile
// GET /api/profile

export const getProfile = async (req, res) => {
    try {
        const session = req.user;
        const employe = await Employee.findOne({ userId: session.userId });
        if (!employe) {
            return res.json({
                firstName: "Admin",
                lastName: "",
                email: session.email,
                position: "Administrator",
                isAdmin: true,
            });
        }
        return res.json(employe);

    } catch (error) {
        return res.status(500).json({ error: "Failed to fetch profile" });
    }
};

// Update Profile
// PUT /api/profile

export const updateProfile = async (req, res) => {
    try {
        const session = req.user;
        const employee = await Employee.findOne({ userId: session.userId });

        if (!employee) {
            return res.status(404).json({ error: "Employee not found" });
        }

        if (employee.isDeleted) {
            return res.status(400).json({ error: "Your account is deactivated. You cannot update your profile" });
        }
        await Employee.findByIdAndUpdate(employee._id, { bio: req.body.bio });

        return res.json({ success: true });

    } catch (error) {
        return res.status(500).json({ error: "Failed to update profile" });
    }
};