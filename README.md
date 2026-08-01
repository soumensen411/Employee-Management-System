# Employee Management System

A full-stack employee management system with separate **Admin** and **Employee** dashboards, supporting attendance tracking, leave applications, and payslip generation.

---

## Live Links

- **Live Link:** [employee-management-system-dhag.vercel.app](https://employee-management-system-dhag.vercel.app/login)

---

## Features

- **Role-based access** — Admin and Employee roles with distinct dashboards and permissions
- **Employee management** — Admins can create, update, and remove employee records
- **Attendance** — Employees can clock in; admins and employees can view attendance history
- **Leave management** — Employees submit leave requests; admins approve or reject them
- **Payslips** — Admins generate payslips; employees can view and print their own
- **Authentication** — JWT-based login sessions with password change support
- **Profile management** — Employees can view and update their profile

---

## Project Structure

```
├── client/                  # React + Vite frontend
│   └── src/
│       ├── api/             # Axios instance (backend base URL config)
│       ├── components/      # Reusable UI components (payslip, leave, attendance)
│       ├── context/         # React context providers
│       └── pages/           # Route-level pages (Dashboard, Employees, Leave, Payslips, etc.)
│
└── server/                  # Express backend
    ├── config/              # DB connection setup
    ├── constants/            # Shared constants (e.g. departments)
    ├── controller/           # Route handlers / business logic
    ├── middleware/           # Auth middleware (protect, protectAdmin)
    ├── models/                # Mongoose schemas (User, Employee, Attendance, LeaveApplication, Payslip)
    ├── routes/                # Express routers
    ├── scripts/               # One-off maintenance scripts
    └── server.js               # App entry point
```

---

## Team

| Name | Role |
|---|---|
| Tokitul | Frontend |
| Sudipta | Frontend |
| Alvee | Backend |
| Soumen | Backend |
