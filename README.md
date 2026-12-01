# Employee Management System

A full-stack web application for running day-to-day HR operations. It has two separate portals, **Admin** and **Employee**, and covers employee records, attendance, leave and payroll, with automated email reminders in the background.

**Live demo:** [employee-management-system-dhag.vercel.app](https://employee-management-system-dhag.vercel.app/login)

![Login](docs/images/ui-login.svg)

---

## Table of Contents

1. [Features](#features)
2. [Screenshots](#screenshots)
3. [Tech Stack](#tech-stack)
4. [Architecture](#architecture)
5. [Workflow](#workflow)
6. [Data Model](#data-model)
7. [Business Rules](#business-rules)
8. [Background Automation](#background-automation)
9. [API Reference](#api-reference)
10. [Project Structure](#project-structure)
11. [Getting Started](#getting-started)
12. [Environment Variables](#environment-variables)
13. [Deployment](#deployment)
14. [Known Limitations](#known-limitations)
15. [Team](#team)

---

## Features

**Admin portal**
- Create, edit, filter (by department / status) and delete employees
- Dashboard with total employees, departments, today's attendance and pending leave requests
- Approve or reject leave applications
- Generate monthly payslips for any employee

**Employee portal**
- Personal dashboard: days present this month, pending leaves, latest net salary
- One-button daily clock in / clock out with automatic status and day-type calculation
- Attendance history and stats
- Apply for Sick, Casual or Annual leave and track its status
- View and print own payslips
- Update profile bio and change password

**Platform**
- JWT authentication (7-day tokens) with role-based route guards on both client and server
- Passwords hashed with bcrypt
- Durable background jobs (Inngest) for reminders and auto-checkout
- Transactional email via Nodemailer (Brevo SMTP)
- Deployable to Vercel as a single project (static client plus serverless API)

---

## Screenshots

| Admin dashboard | Employee dashboard |
|---|---|
| ![Admin dashboard](docs/images/ui-admin-dashboard.svg) | ![Employee dashboard](docs/images/ui-employee-dashboard.svg) |

![Attendance](docs/images/ui-attendance.svg)

> **Note:** these are illustrative mock-ups that follow the real layout and labels. To show real screenshots, save PNGs into `docs/screenshots/` (for example `admin-dashboard.png`) and swap the image paths above.

---

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React 19, Vite, React Router 7, Tailwind CSS 4, Axios, Lucide icons, react-hot-toast, date-fns |
| Backend | Node.js (ES modules), Express 5, Mongoose 9 |
| Database | MongoDB (Atlas recommended) |
| Auth | JSON Web Tokens, bcryptjs |
| Background jobs | Inngest (durable sleeps, cron, events) |
| Email | Nodemailer with Brevo SMTP relay |
| Hosting | Vercel |

---

## Architecture

![Architecture](docs/images/architecture.svg)

The React SPA talks to the Express API through a single Axios instance that attaches the JWT as a `Bearer` token on every request. On the server each request passes through:

1. `cors` and `express.json()` (plus `multer().none()` to accept form-data bodies)
2. `protect` middleware, which verifies the JWT and sets `req.user = { userId, role, email }`
3. `protectAdmin` middleware on admin-only routes (returns `403` unless `role === "ADMIN"`)
4. A controller that reads or writes through the Mongoose models

Controllers publish events to Inngest (`employee/check-out`, `leave/pending`). Inngest calls back into `/api/inngest` to run the durable functions, which use the same models and the Nodemailer helper.

---

## Workflow

![Workflow](docs/images/workflow.svg)

### 1. Bootstrap
1. Set `ADMIN_EMAIL` and run `node seed.js` in `server/`. This creates the first admin with the temporary password `admin123`.
2. The admin signs in at `/login/admin` and should change the password straight away under **Settings**.

### 2. Onboarding an employee
1. Admin opens **Employees → Add employee** and fills in name, email, phone, position, department, salary figures, join date and an initial password.
2. The API creates a `User` (role `EMPLOYEE`) and a linked `Employee` document. If the employee insert fails, the user is rolled back.

### 3. Daily attendance
1. The employee signs in at `/login/employee` and opens **Attendance**.
2. First click creates the day's record: **PRESENT**, or **LATE** if after 09:00.
3. The second click records the check-out, working hours and day type.
4. If they forget, Inngest sends a reminder and eventually auto-closes the day (see [Background Automation](#background-automation)).

### 4. Leave
1. Employee submits type, dates and reason. Dates must be in the future.
2. The application is stored as `PENDING` and a `leave/pending` event starts a 24-hour timer.
3. Admin approves or rejects from the **Leave** page. If still pending after 24 hours, the admin is emailed a reminder.

### 5. Payroll
1. Admin picks an employee, month and year and enters basic salary, allowances and deductions.
2. The server computes `netSalary = basicSalary + allowances − deductions` and stores the payslip.
3. The employee sees it under **Payslips** and can open the print view at `/print/payslips/:id`.

### Authentication flow
```
Login form → POST /api/auth/login { email, password, role_type }
          → check role matches portal → bcrypt.compare → sign JWT (7d)
          → client stores token in localStorage
          → every request: Authorization: Bearer <token>
          → on app load: GET /api/auth/session restores the user (or clears an invalid token)
```

---

## Data Model

![ER diagram](docs/images/er-diagram.svg)

| Collection | Purpose | Key fields |
|---|---|---|
| `User` | Login identity | `email` (unique), `password` (hash), `role` |
| `Employee` | HR profile, 1:1 with User | `userId`, name, `position`, `department`, salary fields, `employeeStatus`, `isDeleted` |
| `Attendance` | One record per employee per day | `employeeId + date` (unique index), `checkIn`, `checkOut`, `status`, `workingHours`, `dayType` |
| `LeaveApplication` | Leave requests | `type`, `startDate`, `endDate`, `reason`, `status` |
| `Payslip` | Monthly pay record | `month`, `year`, `basicSalary`, `allowances`, `deductions`, `netSalary` |

Available departments: Engineering, Human Resources, Marketing, Sales, Finance, Operations, IT Support, Customer Success, Product Management, Design.

---

## Business Rules

| Rule | Behaviour |
|---|---|
| Late check-in | Any check-in after 09:00 server time is `LATE` |
| Day type | `≥ 8 h` → `FULL_DAY`, `≥ 6 h` → `Three Quarter Day`, `≥ 4 h` → `HALF_DAY`, otherwise `Short Day` |
| One record per day | Enforced by a unique index on `employeeId + date` |
| Leave dates | Start and end must be after today, and end cannot be before start |
| Net salary | `basicSalary + allowances − deductions` |
| Deactivated accounts | Clock-in, leave application and profile update are blocked when `isDeleted` is true |
| Employee deletion | Cascades to the user account, payslips, leave applications and attendance |
| Payslip access | Admins see all; employees can only open their own (`403` otherwise) |
| Profile edits | Employees can edit only their `bio` |

---

## Background Automation

![Automation timeline](docs/images/automation.svg)

| Function | Trigger | What it does |
|---|---|---|
| `auto-check-out` | Event `employee/check-out` (sent on clock-in) | Waits 9 h. If the employee has not checked out, emails a reminder, waits 1 more hour, then sets check-out to check-in + 4 h with `HALF_DAY` |
| `leave-application-reminder` | Event `leave/pending` | Waits 24 h. If still `PENDING`, emails `ADMIN_EMAIL` |
| `attendance-reminder-cron` | Cron `0 6 * * *` (11:30 IST) | Finds active employees who are neither on approved leave nor checked in, and emails each a reminder |

If Inngest is unreachable, the API logs the error and the clock-in or leave request still succeeds.

---

## API Reference

Base URL: `{server}/api`. Send `Authorization: Bearer <token>` on everything except login.

| Method | Endpoint | Access | Description |
|---|---|---|---|
| POST | `/auth/login` | Public | Body: `email`, `password`, `role_type` (`admin` or `employee`). Returns `{ user, token }` |
| GET | `/auth/session` | Authenticated | Returns the decoded session user |
| POST | `/auth/change-password` | Authenticated | Body: `currentPassword`, `newPassword` |
| GET | `/dashboard` | Authenticated | Role-specific summary stats |
| GET | `/employees` | Admin | List employees. Query: `department`, `status` |
| POST | `/employees` | Admin | Create user and employee |
| PUT | `/employees/:id` | Admin | Update employee and linked user |
| DELETE | `/employees/:id` | Admin | Delete with cascade |
| GET | `/profile` | Authenticated | Own profile (a stub profile for admins) |
| POST | `/profile` | Employee | Update `bio` |
| POST | `/attendance` | Employee | Clock in, or clock out if already clocked in today |
| GET | `/attendance` | Employee | Own history. Query: `limit` (default 30) |
| POST | `/leave` | Employee | Body: `type`, `startDate`, `endDate`, `reason` |
| GET | `/leave` | Authenticated | Admin: all (filter `status`). Employee: own |
| PATCH | `/leave/:id` | Admin | Body: `status` (`APPROVED`, `REJECTED`, `PENDING`) |
| POST | `/payslips` | Admin | Body: `employeeId`, `month`, `year`, `basicSalary`, `allowances`, `deductions` |
| GET | `/payslips` | Authenticated | Admin: all. Employee: own |
| GET | `/payslips/:id` | Owner or Admin | Single payslip with employee details |
| ANY | `/inngest` | Inngest | Webhook endpoint for background functions |

Errors are returned as `{ "error": "message" }` with an appropriate status code (`400`, `401`, `403`, `404`, `500`).

---

## Project Structure

```
├── client/                      # React + Vite frontend
│   └── src/
│       ├── api/axios.js         # Axios instance, base URL, token interceptor
│       ├── context/             # AuthContext (login, logout, session restore)
│       ├── pages/               # Route-level pages
│       │   ├── LoginLanding.jsx, Layout.jsx, Dashboard.jsx
│       │   ├── Employees.jsx, Attendance.jsx, Leave.jsx
│       │   └── Payslips.jsx, PrintPayslips.jsx, Settings.jsx
│       └── components/          # Sidebar, forms, dashboards, attendance/, leave/, payslip/
│
├── server/                      # Express backend
│   ├── config/                  # db.js (MongoDB), nodemailer.js (SMTP)
│   ├── constants/               # departments.js
│   ├── controller/              # auth, employee, attendance, leave, payslip, profile, dashboard
│   ├── inngest/                 # Inngest client and background functions
│   ├── middleware/auth.js       # protect, protectAdmin
│   ├── models/                  # User, Employee, Attendance, LeaveApplication, Payslip
│   ├── routes/                  # Express routers
│   ├── Scripts/                 # cleanupOrphanedData.js
│   ├── seed.js                  # Creates the first admin
│   └── server.js                # App entry point
│
└── vercel.json                  # Routes /api/* to the server, everything else to the client
```

---

## Getting Started

### Prerequisites
- Node.js 18+ and npm
- A MongoDB database (local or Atlas)
- (Optional) A Brevo SMTP account for emails, and an Inngest account or the Inngest dev server for background jobs

### 1. Clone
```bash
git clone <your-repo-url>
cd Employee-Management-System
```

### 2. Backend
```bash
cd server
npm install
```
Create `server/.env` (see [Environment Variables](#environment-variables)), then:
```bash
node seed.js        # creates the admin (email from ADMIN_EMAIL, password: admin123)
npm run server      # dev mode with nodemon, http://localhost:4000
```

### 3. Frontend
```bash
cd client
npm install
npm run dev         # http://localhost:5173
```
Create `client/.env` if your API is not on `http://localhost:4000`:
```
VITE_BASE_URL=http://localhost:4000
```

### 4. (Optional) Background jobs locally
```bash
npx inngest-cli@latest dev -u http://localhost:4000/api/inngest
```

### 5. Sign in
Open the app, choose **Admin Portal**, and sign in with your `ADMIN_EMAIL` and `admin123`. Change the password, then add employees.

---

## Environment Variables

**`server/.env`**

| Variable | Required | Description |
|---|---|---|
| `MONGODB_URL` | Yes | MongoDB connection string |
| `JWT_SECRET` | Yes | Secret used to sign JWTs. Use a long random value |
| `ADMIN_EMAIL` | Yes | Email for the seeded admin and recipient of leave reminders |
| `PORT` | No | API port (default `4000`) |
| `SMTP_USER` | For email | Brevo SMTP login |
| `SMTP_PASS` | For email | Brevo SMTP key |
| `SENDER_EMAIL` | For email | "From" address on outgoing mail |
| `INNGEST_EVENT_KEY`, `INNGEST_SIGNING_KEY` | In production | Provided by Inngest when you connect the app |

**`client/.env`**

| Variable | Description |
|---|---|
| `VITE_BASE_URL` | Backend origin, without `/api` |

---

## Deployment

The repo includes `vercel.json` files for deploying the client (static build) and the server (`@vercel/node`) together:

1. Import the repository into Vercel and add the environment variables above.
2. Set `VITE_BASE_URL` to the deployed origin so the client reaches `/api`.
3. Sync the app in the Inngest dashboard using `https://<your-domain>/api/inngest`.
4. Run `node seed.js` once against the production database to create the admin.

---

## Known Limitations

Things worth knowing before using this in production:

- The seed script uses a fixed temporary password (`admin123`). Change it immediately.
- `CORS` is open to all origins. Restrict it to your frontend domain.
- Employee deletion is a hard delete, even though an `isDeleted` flag exists on the model.
- Leave approval does not yet write `LEAVE` entries into attendance, and there is no leave-balance tracking.
- Late and day-type calculations use the server's local time zone, while the cron job is fixed to IST.
- No automated tests are included yet.

---

## Team

| Name | Role |
|---|---|
| Tokitul | Frontend |
| Sudipta | Frontend |
| Alvee | Backend |
| Soumen | Backend |
